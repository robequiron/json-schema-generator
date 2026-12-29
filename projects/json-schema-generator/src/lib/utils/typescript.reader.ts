import type * as TypeScript from 'typescript';

import { JsgField, JsgItemType } from '../models/field.model';
import { TypeScriptApi, TypeScriptDeclaration, TypeScriptImport } from '../models/typescript-import.model';
import { createId } from './id.utils';
import { buildPendingKeywords, findPendingFields } from './pending-type.utils';

/** Lo que dice un tipo de TypeScript sobre un campo. */
type FieldContent = Partial<JsgField> & Pick<JsgField, 'type'>;

const ANY_CONTENT: FieldContent = { type: 'custom' };
const LIST_TYPES = ['Array', 'ReadonlyArray', 'Set', 'ReadonlySet'];
const DICTIONARY_TYPES = ['Record', 'Map', 'ReadonlyMap'];
/** Tipos que solo cambian las propiedades de otro. */
const DERIVED_TYPES = ['Partial', 'Required', 'Readonly', 'Pick', 'Omit'];
/** Tipos de algo que se ejecuta o avisa, y no de un dato. */
const FUNCTION_TYPES = ['Function', 'EventEmitter', 'Observable', 'Subject', 'BehaviorSubject'];

/** Carga el compilador de TypeScript. Ocupa mucho, así que no va con el resto de la librería. */
export async function loadTypeScript(): Promise<TypeScriptApi> {
  const loadedModule = (await import('typescript')) as TypeScriptApi & { default?: TypeScriptApi };
  return loadedModule.default ?? loadedModule;
}

/** Lee clases, interfaces, tipos y enums de un texto de TypeScript y los convierte en campos. */
export class TypeScriptReader {
  // 3. Variables públicas
  /** Clases, interfaces y tipos de objeto que se pueden importar. Primero, los que no usa ningún otro. */
  public readonly typeNames: string[];
  /** Línea del primer error del texto, o null si está bien escrito. */
  public readonly errorLine: number | null;

  // 4. Variables privadas
  private readonly declarations = new Map<string, TypeScriptDeclaration>();
  /** Definiciones que ya hay en el esquema. */
  private definitions: JsgField[] = [];
  private newDefinitions: JsgField[] = [];
  private missingBases = new Set<string>();
  /** Tipos que se están leyendo, para no entrar en bucle si uno se usa a sí mismo. */
  private readonly openNames = new Set<string>();

  constructor(
    private readonly api: TypeScriptApi,
    text: string,
  ) {
    const { diagnostics } = api.transpileModule(text, { reportDiagnostics: true });
    const firstError = diagnostics?.find((diagnostic) => diagnostic.category === api.DiagnosticCategory.Error);
    const source = api.createSourceFile('pegado.ts', text, api.ScriptTarget.Latest, true);
    this.errorLine = firstError ? source.getLineAndCharacterOfPosition(firstError.start ?? 0).line + 1 : null;
    this.collectDeclarations(source);
    this.typeNames = this.listTypeNames();
  }

  /**
   * Convierte una clase, interfaz o tipo. `usedNames` son las propiedades que ya hay donde se van a poner, y
   * `definitions`, las definiciones del esquema: si una se llama como un tipo, se usa.
   */
  read(typeName: string, usedNames: string[] = [], definitions: JsgField[] = []): TypeScriptImport {
    this.definitions = definitions;
    this.newDefinitions = [];
    this.missingBases = new Set();
    this.openNames.clear();
    const allFields = this.readNamedMembers(typeName);
    const fields = allFields.filter((field) => !usedNames.includes(field.name));
    const newDefinitions = this.keepUsedDefinitions(fields);
    return {
      fields,
      definitions: newDefinitions,
      pendingFields: findPendingFields([...fields, ...newDefinitions]),
      repeatedNames: allFields.filter((field) => usedNames.includes(field.name)).map((field) => field.name),
      missingBases: [...this.missingBases],
    };
  }

  private collectDeclarations(source: TypeScript.SourceFile): void {
    const visit = (node: TypeScript.Node): void => {
      const { api } = this;
      if (
        (api.isClassDeclaration(node) ||
          api.isInterfaceDeclaration(node) ||
          api.isTypeAliasDeclaration(node) ||
          api.isEnumDeclaration(node)) &&
        node.name &&
        !this.declarations.has(node.name.text)
      ) {
        this.declarations.set(node.name.text, node);
      } else if (api.isModuleDeclaration(node) || api.isModuleBlock(node)) {
        api.forEachChild(node, visit);
      }
    };
    this.api.forEachChild(source, visit);
  }

  private listTypeNames(): string[] {
    const names = [...this.declarations.keys()].filter((name) => this.isObjectType(name));
    const isUsed = (name: string) =>
      [...this.declarations].some(([otherName, declaration]) => otherName !== name && this.mentions(declaration, name));
    return [...names.filter((name) => !isUsed(name)), ...names.filter(isUsed)];
  }

  private mentions(node: TypeScript.Node, name: string): boolean {
    return (
      (this.api.isIdentifier(node) && node.text === name) ||
      Boolean(this.api.forEachChild(node, (child) => this.mentions(child, name) || undefined))
    );
  }

  /** Un `type` es de objeto si describe propiedades, y no un texto, una lista o una unión. */
  private isObjectType(name: string): boolean {
    const declaration = this.declarations.get(name);
    if (!declaration || this.api.isEnumDeclaration(declaration)) {
      return false;
    }
    if (!this.api.isTypeAliasDeclaration(declaration)) {
      return true;
    }
    const { type } = declaration;
    return (
      this.api.isTypeLiteralNode(type) ||
      this.api.isIntersectionTypeNode(type) ||
      (this.api.isTypeReferenceNode(type) && DERIVED_TYPES.includes(type.typeName.getText()))
    );
  }

  /** Propiedades de una clase, interfaz o tipo del texto, con las que hereda. */
  private readNamedMembers(name: string): JsgField[] {
    const declaration = this.declarations.get(name);
    if (!declaration || this.api.isEnumDeclaration(declaration) || this.openNames.has(`propiedades de ${name}`)) {
      return [];
    }
    this.openNames.add(`propiedades de ${name}`);
    const fields = this.api.isTypeAliasDeclaration(declaration)
      ? this.readObjectMembers(declaration.type) ?? []
      : mergeFields([...this.readInheritedMembers(declaration), ...this.readMembers(declaration.members)]);
    this.openNames.delete(`propiedades de ${name}`);
    return fields;
  }

  private readInheritedMembers(declaration: TypeScript.ClassDeclaration | TypeScript.InterfaceDeclaration): JsgField[] {
    const bases = (declaration.heritageClauses ?? [])
      .filter((clause) => clause.token === this.api.SyntaxKind.ExtendsKeyword)
      .flatMap((clause) => [...clause.types]);
    return bases.flatMap((base) => this.readBaseMembers(base.expression.getText(), base.typeArguments, base));
  }

  private readBaseMembers(
    name: string,
    typeArguments: readonly TypeScript.TypeNode[] | undefined,
    node: TypeScript.Node,
  ): JsgField[] {
    const fields = DERIVED_TYPES.includes(name)
      ? this.readDerivedMembers(name, typeArguments)
      : this.isObjectType(name)
      ? this.readNamedMembers(name)
      : null;
    if (fields === null) {
      this.missingBases.add(node.getText());
    }
    return fields ?? [];
  }

  /** Propiedades de un tipo escrito en el sitio, o null si no se conocen. */
  private readObjectMembers(node: TypeScript.TypeNode | undefined): JsgField[] | null {
    const { api } = this;
    if (!node) {
      return null;
    }
    if (api.isParenthesizedTypeNode(node)) {
      return this.readObjectMembers(node.type);
    }
    if (api.isTypeLiteralNode(node)) {
      return this.readMembers(node.members);
    }
    if (api.isIntersectionTypeNode(node)) {
      return mergeFields(
        node.types.flatMap((part) => {
          const fields = this.readObjectMembers(part);
          if (fields === null) {
            this.missingBases.add(part.getText());
          }
          return fields ?? [];
        }),
      );
    }
    if (api.isTypeReferenceNode(node)) {
      const name = node.typeName.getText();
      return DERIVED_TYPES.includes(name) && !this.declarations.has(name)
        ? this.readDerivedMembers(name, node.typeArguments)
        : this.isObjectType(name)
        ? this.readNamedMembers(name)
        : null;
    }
    return null;
  }

  /** Propiedades de `Partial<…>`, `Omit<…>` y similares. */
  private readDerivedMembers(
    name: string,
    typeArguments: readonly TypeScript.TypeNode[] | undefined,
  ): JsgField[] | null {
    const fields = this.readObjectMembers(typeArguments?.[0]);
    if (fields === null || name === 'Readonly') {
      return fields;
    }
    if (name === 'Partial' || name === 'Required') {
      return fields.map((field) => ({ ...field, required: name === 'Required' }));
    }
    const keys = this.readContent(typeArguments?.[1])?.enumValues ?? [];
    return fields.filter((field) => keys.includes(field.name) === (name === 'Pick'));
  }

  private readMembers(members: readonly TypeScript.Node[]): JsgField[] {
    const { api } = this;
    return mergeFields(
      members.flatMap((member) => {
        if (api.isPropertyDeclaration(member) || api.isPropertySignature(member)) {
          return this.readMember(member) ?? [];
        }
        // `constructor(public nombre: string)` también declara una propiedad.
        return api.isConstructorDeclaration(member)
          ? member.parameters
              .filter((parameter) => api.isParameterPropertyDeclaration(parameter, member))
              .flatMap((parameter) => this.readMember(parameter) ?? [])
          : [];
      }),
    );
  }

  /** Campo de una propiedad, o null si no es un dato público: es privada, estática o una función. */
  private readMember(
    member: TypeScript.PropertyDeclaration | TypeScript.PropertySignature | TypeScript.ParameterDeclaration,
  ): JsgField | null {
    const { api } = this;
    const hiddenFlags = api.ModifierFlags.Private | api.ModifierFlags.Protected | api.ModifierFlags.Static;
    const { name } = member;
    const isNamed = api.isIdentifier(name) || api.isStringLiteral(name) || api.isNumericLiteral(name);
    if (!isNamed || (api.getCombinedModifierFlags(member) & hiddenFlags) !== 0) {
      return null;
    }
    const initializer = api.isPropertySignature(member) ? undefined : member.initializer;
    const valueContent = initializer && this.readValue(initializer);
    const content = member.type ? this.readContent(member.type) : valueContent === undefined ? ANY_CONTENT : valueContent;
    if (content === null) {
      return null;
    }
    const hasDefault = valueContent?.default !== undefined && valueContent.type === content.type;
    return {
      id: createId(),
      name: name.text,
      required: !member.questionToken && !hasDefault && !this.admitsEmpty(member.type),
      description: this.readDescription(member),
      children: [],
      ...content,
      ...(hasDefault ? { default: valueContent?.default } : {}),
      ...(api.getJSDocDeprecatedTag(member) ? { deprecated: true } : {}),
    };
  }

  private readDescription(node: TypeScript.Node): string {
    const comments = node.getChildren().filter(this.api.isJSDoc);
    const text = comments.map((comment) => this.api.getTextOfJSDocComment(comment.comment) ?? '').join(' ');
    return text.replace(/\s+/g, ' ').trim();
  }

  private isEmptyType(node: TypeScript.TypeNode): boolean {
    const { SyntaxKind } = this.api;
    return (
      [SyntaxKind.UndefinedKeyword, SyntaxKind.VoidKeyword, SyntaxKind.NeverKeyword].includes(node.kind) ||
      (this.api.isLiteralTypeNode(node) && node.literal.kind === SyntaxKind.NullKeyword)
    );
  }

  /** Admite `undefined` o `null`: el campo puede faltar. */
  private admitsEmpty(node: TypeScript.TypeNode | undefined): boolean {
    return node !== undefined && this.api.isUnionTypeNode(node) && node.types.some((part) => this.isEmptyType(part));
  }

  /** Contenido del campo según su tipo, o null si es una función. */
  private readContent(node: TypeScript.TypeNode | undefined): FieldContent | null {
    const { api } = this;
    if (!node) {
      return ANY_CONTENT;
    }
    switch (node.kind) {
      case api.SyntaxKind.StringKeyword:
      case api.SyntaxKind.TemplateLiteralType:
        return { type: 'string' };
      case api.SyntaxKind.NumberKeyword:
        return { type: 'number' };
      case api.SyntaxKind.BigIntKeyword:
        return { type: 'integer' };
      case api.SyntaxKind.BooleanKeyword:
        return { type: 'boolean' };
      case api.SyntaxKind.ObjectKeyword:
        return { type: 'object' };
      case api.SyntaxKind.FunctionType:
      case api.SyntaxKind.ConstructorType:
        return null;
    }
    if (api.isParenthesizedTypeNode(node)) {
      return this.readContent(node.type);
    }
    if (api.isTypeOperatorNode(node) && node.operator === api.SyntaxKind.ReadonlyKeyword) {
      return this.readContent(node.type);
    }
    if (api.isArrayTypeNode(node)) {
      return this.readList(node.elementType);
    }
    if (api.isTupleTypeNode(node)) {
      return { type: 'array', itemType: 'custom' };
    }
    if (api.isLiteralTypeNode(node)) {
      return this.readLiteral(node.literal);
    }
    if (api.isUnionTypeNode(node)) {
      return this.readUnion(node);
    }
    if (api.isTypeLiteralNode(node)) {
      return { type: 'object', children: this.readMembers(node.members), ...this.readIndex(node.members) };
    }
    if (api.isIntersectionTypeNode(node)) {
      return { type: 'object', children: this.readObjectMembers(node) ?? [] };
    }
    return api.isTypeReferenceNode(node)
      ? this.readReference(node.typeName.getText(), node.typeArguments, node)
      : ANY_CONTENT;
  }

  /** Un valor concreto es una lista de un solo valor permitido. */
  private readLiteral(literal: TypeScript.Node): FieldContent {
    const { default: value, type } = this.readValue(literal) ?? ANY_CONTENT;
    return typeof value === 'string' || typeof value === 'number' ? { type, enumValues: [value] } : { type };
  }

  private readUnion(node: TypeScript.UnionTypeNode): FieldContent | null {
    const parts = node.types.filter((part) => !this.isEmptyType(part));
    const options: JsgField[] = [];
    for (const part of parts) {
      const content = this.readContent(part);
      if (content === null) {
        continue;
      }
      if (content.type === 'custom') {
        return ANY_CONTENT;
      }
      const sameOption = options.find((option) => option.type === content.type && isScalar(content));
      if (sameOption) {
        const bothValues = [...(sameOption.enumValues ?? []), ...(content.enumValues ?? [])];
        const areClosed = sameOption.enumValues !== undefined && content.enumValues !== undefined;
        sameOption.enumValues = areClosed ? [...new Set(bothValues)] : undefined;
        sameOption.format = sameOption.format === content.format ? sameOption.format : undefined;
      } else if (content.type === 'oneOf') {
        options.push(...(content.children ?? []));
      } else {
        options.push(createOptionFrom(content, isScalar(content) ? '' : part.getText().replace(/\s+/g, ' ')));
      }
    }
    if (options.length <= 1) {
      const { id, name, required, description, ...content } = options[0] ?? { ...ANY_CONTENT };
      return parts.length > 0 && options.length === 0 ? null : (content as FieldContent);
    }
    return { type: 'oneOf', children: options };
  }

  private readList(elementNode: TypeScript.TypeNode | undefined): FieldContent {
    const content = this.readContent(elementNode) ?? ANY_CONTENT;
    if (content.type === 'array') {
      return { type: 'array', itemType: 'oneOf', children: [createOptionFrom(content, '')] };
    }
    const { type, enumValues, format, ...otherContent } = content;
    const itemKeywords = { ...(enumValues ? { enum: enumValues } : {}), ...(format ? { format } : {}) };
    return {
      ...otherContent,
      type: 'array',
      itemType: type as JsgItemType,
      ...(Object.keys(itemKeywords).length > 0 ? { itemKeywords } : {}),
    };
  }

  /** Objeto con claves libres, como `Record<string, number>`. */
  private readDictionary(valueNode: TypeScript.TypeNode | undefined): FieldContent {
    const type = this.readContent(valueNode)?.type;
    return type === 'string' || type === 'number' || type === 'integer' || type === 'boolean'
      ? { type: 'object', extraProperties: type }
      : { type: 'object' };
  }

  private readIndex(members: readonly TypeScript.Node[]): Partial<JsgField> {
    const index = members.find(this.api.isIndexSignatureDeclaration);
    return index ? { extraProperties: this.readDictionary(index.type).extraProperties } : {};
  }

  /** Tipo con nombre: del texto, de una definición que ya existe, de TypeScript o, si no se conoce, un objeto provisional. */
  private readReference(
    fullName: string,
    typeArguments: readonly TypeScript.TypeNode[] | undefined,
    node: TypeScript.Node,
  ): FieldContent | null {
    const nameParts = fullName.split('.');
    const parentDeclaration = this.declarations.get(nameParts[nameParts.length - 2]);
    // `Estado.Abierto` como tipo: solo admite ese valor del enum. Otro nombre con puntos es de un namespace.
    if (parentDeclaration && this.api.isEnumDeclaration(parentDeclaration)) {
      const { type, default: value } = this.readEnumValue(parentDeclaration, nameParts[nameParts.length - 1]);
      return { type, enumValues: value === undefined ? undefined : [value as string | number] };
    }
    const name = nameParts[nameParts.length - 1];
    if (this.isTypeParameter(name, node)) {
      return ANY_CONTENT;
    }
    const declaration = this.declarations.get(name);
    if (declaration && this.api.isEnumDeclaration(declaration)) {
      return this.readEnum(declaration);
    }
    if (declaration && this.api.isTypeAliasDeclaration(declaration) && !this.isObjectType(name)) {
      return this.readAlias(name, declaration);
    }
    const existingDefinition = [...this.definitions, ...this.newDefinitions].find((definition) => definition.name === name);
    if (existingDefinition || declaration) {
      return { type: 'ref', definitionId: (existingDefinition ?? this.addDefinition(name)).id };
    }
    return this.readKnownType(name, typeArguments);
  }

  private readKnownType(name: string, typeArguments: readonly TypeScript.TypeNode[] | undefined): FieldContent | null {
    if (LIST_TYPES.includes(name)) {
      return { ...this.readList(typeArguments?.[0]), ...(name.endsWith('Set') ? { uniqueItems: true } : {}) };
    }
    if (DICTIONARY_TYPES.includes(name)) {
      return this.readDictionary(typeArguments?.[1]);
    }
    if (name === 'NonNullable' || name === 'Readonly') {
      return this.readContent(typeArguments?.[0]);
    }
    if (FUNCTION_TYPES.includes(name)) {
      return null;
    }
    const children = DERIVED_TYPES.includes(name) ? this.readDerivedMembers(name, typeArguments) : null;
    if (children) {
      return { type: 'object', children };
    }
    switch (name) {
      case 'Date':
        return { type: 'string', format: 'date-time' };
      case 'String':
        return { type: 'string' };
      case 'Number':
        return { type: 'number' };
      case 'Boolean':
        return { type: 'boolean' };
      case 'Object':
        return { type: 'object' };
    }
    const pendingName = DERIVED_TYPES.includes(name) ? typeArguments?.[0]?.getText() ?? name : name;
    return { type: 'object', otherKeywords: buildPendingKeywords(pendingName) };
  }

  /** `T` en `class Lista<T>`: puede ser cualquier cosa. */
  private isTypeParameter(name: string, node: TypeScript.Node): boolean {
    for (let parent = node.parent; parent; parent = parent.parent) {
      const { typeParameters } = parent as Partial<TypeScript.InterfaceDeclaration>;
      if (typeParameters?.some((parameter) => parameter.name.text === name)) {
        return true;
      }
    }
    return false;
  }

  private readAlias(name: string, declaration: TypeScript.TypeAliasDeclaration): FieldContent | null {
    if (this.openNames.has(name)) {
      return ANY_CONTENT;
    }
    this.openNames.add(name);
    const content = this.readContent(declaration.type);
    this.openNames.delete(name);
    return content;
  }

  /** Crea la definición de otra clase del texto. Se añade antes de leerla, porque puede usarse a sí misma. */
  private addDefinition(name: string): JsgField {
    const declaration = this.declarations.get(name)!;
    const definition: JsgField = {
      id: createId(),
      name,
      type: 'object',
      required: false,
      description: this.readDescription(declaration),
      children: [],
    };
    this.newDefinitions.push(definition);
    // Lo que se está leyendo es otra cosa: la definición tiene que salir entera.
    const openNames = [...this.openNames];
    this.openNames.clear();
    definition.children = this.readNamedMembers(name);
    openNames.forEach((openName) => this.openNames.add(openName));
    if (!this.api.isTypeAliasDeclaration(declaration)) {
      Object.assign(definition, this.readIndex(declaration.members));
    } else if (this.api.isTypeLiteralNode((declaration as TypeScript.TypeAliasDeclaration).type)) {
      const { type } = declaration as TypeScript.TypeAliasDeclaration;
      Object.assign(definition, this.readIndex((type as TypeScript.TypeLiteralNode).members));
    }
    return definition;
  }

  private readEnum(declaration: TypeScript.EnumDeclaration): FieldContent {
    let nextValue = 0;
    const values = declaration.members.map((member) => {
      const value = member.initializer ? this.readValue(member.initializer)?.default : nextValue;
      nextValue = typeof value === 'number' ? value + 1 : nextValue;
      return value;
    });
    if (values.length > 0 && values.every((value): value is string => typeof value === 'string')) {
      return { type: 'string', enumValues: values };
    }
    return values.length > 0 && values.every((value): value is number => typeof value === 'number')
      ? { type: 'number', enumValues: values }
      : ANY_CONTENT;
  }

  /** Tipo y valor de lo que se asigna a una propiedad, o null si es una función. */
  private readValue(node: TypeScript.Node): FieldContent | null {
    const { api } = this;
    if (api.isStringLiteral(node) || api.isNoSubstitutionTemplateLiteral(node)) {
      return { type: 'string', default: node.text };
    }
    if (api.isNumericLiteral(node)) {
      return { type: 'number', default: Number(node.text) };
    }
    if (api.isPrefixUnaryExpression(node) && api.isNumericLiteral(node.operand)) {
      const isNegative = node.operator === api.SyntaxKind.MinusToken;
      return { type: 'number', default: (isNegative ? -1 : 1) * Number(node.operand.text) };
    }
    if (node.kind === api.SyntaxKind.TrueKeyword || node.kind === api.SyntaxKind.FalseKeyword) {
      return { type: 'boolean', default: node.kind === api.SyntaxKind.TrueKeyword };
    }
    if (api.isArrowFunction(node) || api.isFunctionExpression(node)) {
      return null;
    }
    if (api.isParenthesizedExpression(node)) {
      return this.readValue(node.expression);
    }
    if (api.isAsExpression(node)) {
      return node.type.getText() === 'const' ? this.readValue(node.expression) : this.readContent(node.type);
    }
    if (api.isArrayLiteralExpression(node)) {
      return { type: 'array', itemType: 'custom' };
    }
    if (api.isObjectLiteralExpression(node)) {
      return { type: 'object' };
    }
    if (api.isPropertyAccessExpression(node)) {
      const declaration = this.declarations.get(node.expression.getText());
      return declaration && api.isEnumDeclaration(declaration)
        ? this.readEnumValue(declaration, node.name.text)
        : ANY_CONTENT;
    }
    return api.isNewExpression(node) ? this.readReference(node.expression.getText(), node.typeArguments, node) : ANY_CONTENT;
  }

  /** Uno de los valores de un enum, como `Estado.Abierto`. */
  private readEnumValue(declaration: TypeScript.EnumDeclaration, memberName: string): FieldContent {
    const content = this.readEnum(declaration);
    const position = declaration.members.findIndex((member) => member.name.getText() === memberName);
    return { ...content, default: content.enumValues?.[position] };
  }

  /** Quita las definiciones que solo usaban las propiedades que no se importan. */
  private keepUsedDefinitions(fields: JsgField[]): JsgField[] {
    const usedDefinitions = new Set<JsgField>();
    const visit = (field: JsgField): void => {
      const definition = this.newDefinitions.find((candidate) => candidate.id === field.definitionId);
      if (definition && !usedDefinitions.has(definition)) {
        usedDefinitions.add(definition);
        definition.children.forEach(visit);
      }
      field.children.forEach(visit);
    };
    fields.forEach(visit);
    return this.newDefinitions.filter((definition) => usedDefinitions.has(definition));
  }
}

function isScalar({ type }: FieldContent): boolean {
  return ['string', 'number', 'integer', 'boolean'].includes(type);
}

function createOptionFrom(content: FieldContent, name: string): JsgField {
  return { id: createId(), name, required: false, description: '', children: [], ...content };
}

/** Si un nombre se repite, vale el último, como al redefinir una propiedad heredada. */
function mergeFields(fields: JsgField[]): JsgField[] {
  return [...new Map(fields.map((field) => [field.name, field])).values()];
}
