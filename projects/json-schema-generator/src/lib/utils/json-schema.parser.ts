import { JsgDocument } from '../models/document.model';
import { JsgExtraProperties, JsgField, JsgFieldType, JsgItemType, JsgPropertyNames } from '../models/field.model';
import { ObjectLimits } from '../models/object-limits.model';
import { ParsedComparison, ParsedObject } from '../models/parsed-object.model';
import { JsgRule, JsgValue } from '../models/rule.model';
import { JsgKeywords, JsgSchema } from '../models/schema.model';
import { JsgUiValues } from '../models/ui-property.model';
import { createId } from './id.utils';
import { acceptsItemValues, buildFieldSchema, buildJsonSchema, buildObjectLimits, buildOptionSchema } from './json-schema.builder';
import { parseReference } from './reference.utils';
import { isSameSchema, keepOriginalStyle } from './schema-compare.utils';

const SCALAR_TYPES: unknown[] = ['string', 'number', 'integer', 'boolean'];

/** Palabras clave que se leen en cualquier campo, sea del tipo que sea. */
const COMMON_KEYWORDS = [
  'title',
  'description',
  'default',
  'examples',
  'deprecated',
  'readOnly',
  'writeOnly',
  'x-identifier',
  'x-ui',
];

/** Límites de un campo, que se llaman igual en el editor y en el esquema, con el tipo de su valor. */
const LIMIT_TYPES: Partial<Record<JsgFieldType, [keyof JsgField, string][]>> = {
  string: [['minLength', 'number'], ['maxLength', 'number'], ['pattern', 'string'], ['format', 'string']],
  number: [
    ['minimum', 'number'],
    ['maximum', 'number'],
    ['exclusiveMinimum', 'number'],
    ['exclusiveMaximum', 'number'],
    ['multipleOf', 'number'],
  ],
  array: [['minItems', 'number'], ['maxItems', 'number'], ['uniqueItems', 'boolean']],
};

/**
 * Convierte un JSON Schema en lo que edita el generador. No se pierde nada: lo que el editor no conoce se guarda
 * aparte y vuelve a salir igual. Lanza un error, con una explicación, si el esquema no se puede editar.
 */
export function parseJsonSchema(schema: unknown): JsgDocument {
  if (!isKeywords(schema)) {
    throw new Error('El fichero no contiene un JSON Schema: tiene que ser un objeto JSON.');
  }
  const isObjectSchema = schema['type'] === 'object' || (schema['type'] === undefined && isKeywords(schema['properties']));
  const definitions = parseDefinitions(schema['$defs']);
  const isDefinitionFile = schema['type'] === undefined && definitions.length > 0;
  if (!isObjectSchema && !isDefinitionFile) {
    throw new Error(
      'La raíz del esquema no es un objeto con propiedades ni tiene definiciones, y el generador solo puede editar esos.',
    );
  }
  const { fields, rules, otherKeywords } = parseObject(schema, definitions);
  const ui = readUi(schema['x-ui']) ?? {};
  const builtSchema = buildJsonSchema(fields, rules, ui, otherKeywords, definitions);
  const rootKeywords = { ...pickMissing(schema, builtSchema), ...otherKeywords };
  if (typeof schema['$schema'] === 'string') {
    rootKeywords['$schema'] = schema['$schema'];
  }
  // Última comprobación: lo que se guardaría sin tocar nada tiene que decir lo mismo que el original.
  if (!isSameSchema(keepOriginalStyle(buildJsonSchema(fields, rules, ui, rootKeywords, definitions), schema), schema)) {
    throw new Error('El esquema tiene algo que el generador no puede conservar, así que no se ha abierto.');
  }
  return { fields, rules, ui, definitions, rootKeywords };
}

/** Lee `$defs`. Una definición puede usar otra que está más abajo, así que antes de leerlas ya tienen su `id`. */
function parseDefinitions(definitionSchemas: unknown): JsgField[] {
  const entries = Object.entries(isKeywords(definitionSchemas) ? definitionSchemas : {});
  const emptyDefinitions = entries.map(([name]) => ({ ...createEmptyField(), name }));
  return entries.map(([, definitionSchema], index) => ({
    ...parseField(definitionSchema, emptyDefinitions),
    id: emptyDefinitions[index].id,
    name: emptyDefinitions[index].name,
  }));
}

/** Lee las propiedades y las reglas de un objeto. */
function parseObject(schema: JsgKeywords, definitions: JsgField[]): ParsedObject {
  const requiredNames = Array.isArray(schema['required']) ? schema['required'] : [];
  const properties = isKeywords(schema['properties']) ? schema['properties'] : {};
  const fields = Object.entries(properties).map(([name, propertySchema]) => ({
    ...parseField(propertySchema, definitions),
    name,
    required: requiredNames.includes(name),
  }));

  const otherKeywords: JsgKeywords = {};
  const undefinedNames = requiredNames.filter((name) => !fields.some((field) => field.name === name));
  if (undefinedNames.length > 0) {
    otherKeywords['required'] = undefinedNames;
  }

  const rules: JsgRule[] = [];
  // Una regla solo se edita si al generarla sale lo mismo; si no, se conserva como está.
  const addRule = (candidate: JsgRule | null, keyword: string, value: unknown): boolean => {
    const builtSchema = candidate ? (buildJsonSchema(fields, [candidate]) as JsgKeywords) : {};
    const isKept = candidate !== null && isSameSchema(builtSchema[keyword], value);
    if (isKept) {
      rules.push(candidate);
    }
    return isKept;
  };
  for (const kind of ['anyOf', 'oneOf']) {
    if (kind in schema && !addRule(parseRule({ [kind]: schema[kind] }, fields), kind, schema[kind])) {
      otherKeywords[kind] = schema[kind];
    }
  }
  if (Array.isArray(schema['allOf'])) {
    const looseKinds = findKindsKeptInAllOf(schema, fields, otherKeywords);
    const unknownRules = schema['allOf'].filter((ruleSchema) => {
      const candidate = parseRule(ruleSchema, fields);
      if (candidate && isLooseGroup(candidate, ruleSchema, fields) && looseKinds.has(candidate.kind)) {
        rules.push(candidate);
        return false;
      }
      return !addRule(candidate, 'allOf', [ruleSchema]);
    });
    if (unknownRules.length > 0 || schema['allOf'].length === 0) {
      otherKeywords['allOf'] = unknownRules;
    }
  }
  return { fields, rules, otherKeywords };
}

/** Indica si es una regla de grupo correcta y sin nota. */
function isLooseGroup(rule: JsgRule, ruleSchema: unknown, fields: JsgField[]): boolean {
  const isGroup = rule.kind === 'anyOf' || rule.kind === 'oneOf';
  const { anyOf, oneOf } = buildJsonSchema(fields, [rule]);
  return isGroup && isSameSchema({ ...(anyOf && { anyOf }), ...(oneOf && { oneOf }) }, ruleSchema);
}

/**
 * Una regla de grupo sin nota sale fuera de `allOf` si es la única de su tipo. Devuelve los tipos que se quedan
 * dentro: los que tienen varias, o los que ya tienen fuera uno que el editor no conoce.
 */
function findKindsKeptInAllOf(schema: JsgKeywords, fields: JsgField[], otherKeywords: JsgKeywords): Set<unknown> {
  const looseKinds = readList(schema['allOf'])
    .map((ruleSchema) => ({ rule: parseRule(ruleSchema, fields), ruleSchema }))
    .filter(({ rule, ruleSchema }) => rule !== null && isLooseGroup(rule, ruleSchema, fields))
    .map(({ rule }) => rule?.kind);
  return new Set(
    looseKinds.filter((kind) => {
      const isOutside = kind !== undefined && kind in schema;
      const isUnknownOutside = kind !== undefined && kind in otherKeywords;
      return isUnknownOutside || (!isOutside && looseKinds.filter((otherKind) => otherKind === kind).length > 1);
    }),
  );
}

/** Lee un campo. Si el editor no puede reproducirlo, su esquema entero queda como escrito a mano. */
function parseField(schema: unknown, definitions: JsgField[]): JsgField {
  const emptyField = createEmptyField();
  if (!isKeywords(schema)) {
    return { ...emptyField, customSchema: schema as boolean };
  }
  const readableField = readField(schema, emptyField, definitions);
  const builtSchema = buildFieldSchema(readableField, definitions);
  if (readableField.type !== 'custom' && typeof builtSchema === 'object') {
    const otherKeywords = { ...pickMissing(schema, builtSchema), ...readableField.otherKeywords };
    readableField.otherKeywords = Object.keys(otherKeywords).length > 0 ? otherKeywords : undefined;
  }
  return isSameSchema(buildFieldSchema(readableField, definitions), schema)
    ? readableField
    : { ...emptyField, customSchema: schema };
}

function createEmptyField(): JsgField {
  return { id: createId(), name: '', type: 'custom', required: false, description: '', children: [] };
}

/** Una opción de un campo de varios tipos, o una parte de una combinación: su `title` es el nombre. */
function parseOption(schema: unknown, definitions: JsgField[]): JsgField {
  const option = parseField(schema, definitions);
  const namedOption = { ...option, name: option.title ?? '', title: undefined };
  return isSameSchema(buildOptionSchema(namedOption, definitions), schema) ? namedOption : option;
}

function readField(schema: JsgKeywords, emptyField: JsgField, definitions: JsgField[]): JsgField {
  const field: JsgField = { ...emptyField, ...readCommonKeywords(schema) };
  const type = schema['type'];

  if (type === 'object') {
    return { ...field, type, ...readObject(schema, 'otherKeywords', definitions) };
  }
  if (type === 'array') {
    return { ...field, type, ...readLimits(schema, type), ...readListContent(schema, definitions) };
  }
  if (SCALAR_TYPES.includes(type)) {
    const scalarType = type as JsgFieldType;
    return {
      ...field,
      type: scalarType,
      ...readLimits(schema, scalarType === 'integer' ? 'number' : scalarType),
      enumValues: readEnum(schema['enum'], scalarType),
    };
  }
  if (isReference(schema)) {
    return { ...field, type: 'ref', ...parseReference(schema['$ref'] as string, definitions) };
  }
  if (isOptionList(schema)) {
    return { ...field, type: 'oneOf', children: readOptions(schema, definitions) };
  }
  if (isCombination(schema)) {
    return { ...field, type: 'allOf', children: readList(schema['allOf']).map((part) => parseOption(part, definitions)) };
  }
  const customEntries = Object.entries(schema).filter(([keyword]) => !COMMON_KEYWORDS.includes(keyword));
  return { ...field, type: 'custom', customSchema: Object.fromEntries(customEntries) };
}

/** Lo que se edita en los campos de cualquier tipo. */
function readCommonKeywords(schema: JsgKeywords): Partial<JsgField> {
  return {
    title: typeof schema['title'] === 'string' ? schema['title'] : undefined,
    description: typeof schema['description'] === 'string' ? schema['description'] : '',
    default: schema['default'],
    examples: Array.isArray(schema['examples']) ? schema['examples'] : undefined,
    deprecated: schema['deprecated'] === true || undefined,
    readOnly: schema['readOnly'] === true || undefined,
    writeOnly: schema['writeOnly'] === true || undefined,
    isIdentifier: schema['x-identifier'] === true || undefined,
    ui: readUi(schema['x-ui']),
  };
}

/** Propiedades, reglas y límites de un objeto, o de los elementos de un array de objetos. */
function readObject(
  schema: JsgKeywords,
  keywordsName: 'otherKeywords' | 'itemKeywords',
  definitions: JsgField[],
): Partial<JsgField> {
  const { fields, rules, otherKeywords } = parseObject(schema, definitions);
  return {
    children: fields,
    rules: rules.length > 0 ? rules : undefined,
    ...readObjectLimits(schema),
    [keywordsName]: Object.keys(otherKeywords).length > 0 ? otherKeywords : undefined,
  };
}

/** Indica si el esquema es una `$ref`, aunque tenga más cosas. Con un `type` propio, se edita como ese tipo. */
function isReference(schema: JsgKeywords): boolean {
  return schema['type'] === undefined && typeof schema['$ref'] === 'string';
}

/** Indica si el esquema es una lista de opciones, y no un objeto con una regla `oneOf`. */
function isOptionList(schema: JsgKeywords): boolean {
  return schema['type'] === undefined && readList(schema['oneOf']).length > 0 && !('properties' in schema);
}

/** Indica si el esquema es una combinación de partes, y no un objeto con reglas en `allOf`. */
function isCombination(schema: JsgKeywords): boolean {
  const parts = readList(schema['allOf']);
  const hasRules = parts.some((part) => isKeywords(part) && 'if' in part);
  return schema['type'] === undefined && parts.length > 0 && !hasRules && !('properties' in schema);
}

function readOptions(schema: JsgKeywords, definitions: JsgField[]): JsgField[] {
  return readList(schema['oneOf']).map((option) => parseOption(option, definitions));
}

/** Tipo de los elementos de un array, o undefined si hay que escribirlos a mano. */
function readItemType(items: JsgKeywords): JsgItemType | undefined {
  if (isReference(items)) {
    return 'ref';
  }
  if (isOptionList(items)) {
    return 'oneOf';
  }
  return items['type'] === 'object' || SCALAR_TYPES.includes(items['type']) ? (items['type'] as JsgItemType) : undefined;
}

/** Lee cómo son los elementos de un array: todos iguales, o cada uno según su posición. */
function readListContent(schema: JsgKeywords, definitions: JsgField[]): Partial<JsgField> {
  const positions = readList(schema['prefixItems']);
  return positions.length > 0
    ? {
        itemType: 'tuple',
        children: positions.map((position) => parseOption(position, definitions)),
        extraItems: readExtraValues(schema['items']),
      }
    : readItems(schema['items'], definitions);
}

function readItems(items: unknown, definitions: JsgField[]): Partial<JsgField> {
  const itemType = isKeywords(items) ? readItemType(items) : undefined;
  if (isKeywords(items) && itemType) {
    const itemContent: Partial<JsgField> =
      itemType === 'object'
        ? readObject(items, 'itemKeywords', definitions)
        : itemType === 'ref'
        ? parseReference(items['$ref'] as string, definitions)
        : itemType === 'oneOf'
        ? { children: readOptions(items, definitions) }
        : readItemValues(items, itemType);
    const probe: JsgField = { id: '', name: '', type: 'array', required: false, description: '', children: [], itemType, ...itemContent };
    const builtItems = ((buildFieldSchema(probe, definitions) as JsgSchema).items ?? {}) as JsgSchema;
    const itemKeywords = { ...pickMissing(items, builtItems), ...itemContent.itemKeywords };
    const readableItems = { itemType, ...itemContent, itemKeywords: Object.keys(itemKeywords).length > 0 ? itemKeywords : undefined };
    if (isSameSchema((buildFieldSchema({ ...probe, ...readableItems }, definitions) as JsgSchema).items, items)) {
      return readableItems;
    }
  }
  return { itemType: 'custom', customItems: items as JsgSchema | boolean | undefined };
}

/** Valores preconfigurados de los elementos: los únicos permitidos (`enum`) o, si no hay, las sugerencias (`examples`). */
function readItemValues(items: JsgKeywords, itemType: JsgItemType): Partial<JsgField> {
  if (!acceptsItemValues(itemType)) {
    return {};
  }
  const onlyItemValues = items['enum'] !== undefined || undefined;
  const itemValues = readEnum(onlyItemValues ? items['enum'] : items['examples'], itemType as JsgFieldType);
  return itemValues?.length ? { itemValues, onlyItemValues } : {};
}

/** Lee los límites de un objeto o de la raíz. Lo que no se puede poner en el panel se queda en undefined. */
export function readObjectLimits(schema: JsgKeywords): ObjectLimits {
  return {
    minProperties: readTyped(schema['minProperties'], 'number') as number | undefined,
    maxProperties: readTyped(schema['maxProperties'], 'number') as number | undefined,
    extraProperties: readExtraValues(schema['additionalProperties']),
    propertyNames: readPropertyNames(schema['propertyNames']),
  };
}

/** Lee `propertyNames` si solo tiene lo que se edita en el panel. */
function readPropertyNames(nameSchema: unknown): JsgPropertyNames | undefined {
  if (!isKeywords(nameSchema)) {
    return undefined;
  }
  const propertyNames: JsgPropertyNames = {
    pattern: readTyped(nameSchema['pattern'], 'string') as string | undefined,
    minLength: readTyped(nameSchema['minLength'], 'number') as number | undefined,
    maxLength: readTyped(nameSchema['maxLength'], 'number') as number | undefined,
  };
  return isSameSchema(buildObjectLimits({ propertyNames }).propertyNames, nameSchema) ? propertyNames : undefined;
}

/** Lee lo que se admite además de lo definido. Si no se puede elegir en el panel, devuelve undefined. */
function readExtraValues(extraSchema: unknown): JsgExtraProperties | undefined {
  if (extraSchema === false) {
    return 'none';
  }
  const isOnlyType = isKeywords(extraSchema) && Object.keys(extraSchema).join() === 'type';
  return isOnlyType && SCALAR_TYPES.includes(extraSchema['type'])
    ? (extraSchema['type'] as JsgExtraProperties)
    : undefined;
}

function readLimits(schema: JsgKeywords, type: JsgFieldType): Partial<JsgField> {
  const limits = (LIMIT_TYPES[type] ?? []).map(([keyword, valueType]) => [keyword, readTyped(schema[keyword], valueType)]);
  return Object.fromEntries(limits.filter(([, limit]) => limit !== undefined));
}

function readEnum(values: unknown, type: JsgFieldType): (string | number)[] | undefined {
  const isEditable =
    type !== 'boolean' &&
    Array.isArray(values) &&
    new Set(values).size === values.length &&
    values.every((value) => (type === 'integer' ? Number.isInteger(value) : typeof value === type));
  return isEditable ? values : undefined;
}

function readUi(ui: unknown): JsgUiValues | undefined {
  return isKeywords(ui) && Object.keys(ui).length > 0 ? ui : undefined;
}

function readTyped(value: unknown, type: string): unknown {
  return typeof value === type ? value : undefined;
}

/** Interpreta una regla como las que genera el editor. Quien llama comprueba que al generarla sale lo mismo. */
function parseRule(schema: unknown, fields: JsgField[]): JsgRule | null {
  if (!isKeywords(schema)) {
    return null;
  }
  const comment = typeof schema['$comment'] === 'string' ? schema['$comment'] : '';
  const findIds = (names: unknown[]) => fields.filter((field) => names.includes(field.name)).map((field) => field.id);

  for (const kind of ['anyOf', 'oneOf'] as const) {
    const options = schema[kind];
    if (Array.isArray(options)) {
      const names = options.flatMap((option) => readList(isKeywords(option) ? option['required'] : undefined));
      return { kind, id: createId(), fieldIds: findIds(names), comment };
    }
  }

  const condition = isKeywords(schema['if']) ? schema['if'] : {};
  const isNegated = isKeywords(condition['not']);
  const positiveCondition = (isNegated ? condition['not'] : condition) as JsgKeywords;
  const comparisonFound = parseComparison(positiveCondition, isNegated);
  if (!comparisonFound) {
    return null;
  }
  const effect = isKeywords(schema['then']) ? schema['then'] : {};
  const otherwise = isKeywords(schema['else']) ? schema['else'] : {};
  return {
    id: createId(),
    fieldId: findIds([comparisonFound.name])[0] ?? null,
    operator: comparisonFound.operator,
    values: comparisonFound.values,
    requiredIds: findIds(readList(effect['required'])),
    forbiddenIds: findIds(Object.keys(isKeywords(effect['properties']) ? effect['properties'] : {})),
    elseRequiredIds: findIds(readList(otherwise['required'])),
    onlyAllowedIds: findIds(Object.keys(isKeywords(otherwise['properties']) ? otherwise['properties'] : {})),
    comment,
  };
}

/** Lee qué propiedad comprueba una condición y cómo: con unos valores, o solo si está puesta (`required`). */
function parseComparison(condition: JsgKeywords, isNegated: boolean): ParsedComparison | null {
  if (condition['properties'] === undefined) {
    const [name] = readList(condition['required']);
    return typeof name === 'string' ? { name, operator: isNegated ? 'hasNoValue' : 'hasValue', values: [] } : null;
  }
  const [entry] = Object.entries(isKeywords(condition['properties']) ? condition['properties'] : {});
  if (!entry || !isKeywords(entry[1])) {
    return null;
  }
  const [name, comparison] = entry as [string, JsgKeywords];
  const manyValues = comparison['enum'];
  return Array.isArray(manyValues)
    ? { name, operator: isNegated ? 'isNotOneOf' : 'isOneOf', values: manyValues }
    : { name, operator: isNegated ? 'isNot' : 'is', values: [comparison['const'] as JsgValue] };
}

function readList(list: unknown): unknown[] {
  return Array.isArray(list) ? list : [];
}

/** Palabras clave de un esquema que no están en el generado. */
function pickMissing(schema: JsgKeywords, builtSchema: JsgSchema): JsgKeywords {
  return Object.fromEntries(Object.entries(schema).filter(([keyword]) => !(keyword in builtSchema)));
}

function isKeywords(value: unknown): value is JsgKeywords {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
