import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, Subject, combineLatest } from 'rxjs';
import { map } from 'rxjs/operators';

import { JsgDefinitionFile, JsgDefinitionUse } from '../models/definition-file.model';
import { JsgField, JsgFieldType, JsgItemType } from '../models/field.model';
import { ObjectLimits } from '../models/object-limits.model';
import { JsgRule } from '../models/rule.model';
import { JsgKeywords, JsgSchema } from '../models/schema.model';
import { JsgUiProperty, JsgUiValues } from '../models/ui-property.model';
import { StoreEdit } from '../models/store-edit.model';
import { PendingField, TypeScriptImport, TypeScriptTarget } from '../models/typescript-import.model';
import { DEFAULT_DEFINITION_NAME, createDefinitionFrom, createReferenceTo } from '../utils/definition.utils';
import { hasRepeatedName } from '../utils/field-map.utils';
import { buildJsonSchema, buildObjectLimits } from '../utils/json-schema.builder';
import { readObjectLimits } from '../utils/json-schema.parser';
import { findPendingFields, getPendingType, removePendingMark } from '../utils/pending-type.utils';
import { listDefinitionUsers } from '../utils/reference.utils';
import { describeFieldRules, isGroupRule, needsValues, removeFieldFromRules } from '../utils/rule.utils';
import { keepApplicableValues, listSuggestions } from '../utils/ui-property.utils';
import {
  acceptsChildren,
  addChildToTree,
  convertFromItemOptions,
  convertFromOptions,
  convertToItemOptions,
  convertToOptions,
  convertToParts,
  createField,
  createOptionFor,
  findAncestorIds,
  findFieldById,
  findSiblings,
  hasOptions,
  hasParts,
  hasPositions,
  moveFieldInTree,
  removeFieldFromTree,
  replaceFieldInTree,
  updateFieldInTree,
} from '../utils/field-tree.utils';
import { findFieldAtPointer } from '../utils/schema-pointer.utils';
import { TypeScriptReader } from '../utils/typescript.reader';

/**
 * Única fuente de verdad del árbol de campos. Árbol, detalle y vista previa solo leen de aquí.
 * Cada generador tiene la suya, para poder poner varios en la misma página.
 */
@Injectable()
export class SchemaStoreService {
  // 3. Variables públicas
  /** Se van a cargar otros campos desde fuera. Se emite antes que `fields$`. */
  public readonly loaded$: Observable<void>;
  public readonly fields$: Observable<JsgField[]>;
  /** Reglas entre las propiedades raíz. Las de cada objeto están en su campo. */
  public readonly rules$: Observable<JsgRule[]>;
  /** Definiciones reutilizables (`$defs`). */
  public readonly definitions$: Observable<JsgField[]>;
  /** Definiciones de otros ficheros. */
  public readonly definitionFiles$: Observable<JsgDefinitionFile[]>;
  /** Quién usa las definiciones de este esquema en otros ficheros. */
  public readonly externalUses$: Observable<JsgDefinitionUse[]>;
  /** Campos de este esquema que usan cada definición, por su `id`. */
  public readonly definitionUsers$: Observable<Map<string, string[]>>;
  /** Valores de `x-ui` de la raíz. Los de cada campo están en él. */
  public readonly ui$: Observable<JsgUiValues>;
  /** Propiedades de `x-ui` que la aplicación permite configurar. */
  public readonly uiProperties$: Observable<JsgUiProperty[]>;
  /** El mapa enseña lo oculto en el formulario. */
  public readonly showHidden$: Observable<boolean>;
  /** Palabras clave de la raíz que se conservan tal cual, y las de `ObjectLimits`. */
  public readonly rootKeywords$: Observable<JsgKeywords>;
  /** Lo que falta por hacer en el esquema en general. Lo de cada campo está en él. */
  public readonly todo$: Observable<string>;
  /** Solo los cambios que hace el usuario, no lo que se carga desde fuera. */
  public readonly editedFields$: Observable<JsgField[]>;
  public readonly editedRules$: Observable<JsgRule[]>;
  public readonly editedUi$: Observable<JsgUiValues>;
  public readonly editedRootKeywords$: Observable<JsgKeywords>;
  public readonly editedDefinitions$: Observable<JsgField[]>;
  public readonly editedTodo$: Observable<string>;
  /** Una vez por cambio del usuario, después de los anteriores. */
  public readonly editedSchema$: Observable<JsgSchema>;
  public readonly selectedId$: Observable<string | null>;
  public readonly selectedField$: Observable<JsgField | null>;
  public readonly schema$: Observable<JsgSchema>;

  // 4. Variables privadas
  private readonly loadedSubject = new Subject<void>();
  private readonly fieldsSubject = new BehaviorSubject<JsgField[]>([]);
  private readonly rulesSubject = new BehaviorSubject<JsgRule[]>([]);
  private readonly definitionsSubject = new BehaviorSubject<JsgField[]>([]);
  private readonly definitionFilesSubject = new BehaviorSubject<JsgDefinitionFile[]>([]);
  private readonly externalUsesSubject = new BehaviorSubject<JsgDefinitionUse[]>([]);
  private readonly uiSubject = new BehaviorSubject<JsgUiValues>({});
  private readonly rootKeywordsSubject = new BehaviorSubject<JsgKeywords>({});
  private readonly todoSubject = new BehaviorSubject<string>('');
  private readonly uiPropertiesSubject = new BehaviorSubject<JsgUiProperty[]>([]);
  private readonly showHiddenSubject = new BehaviorSubject<boolean>(true);
  private readonly editedFieldsSubject = new Subject<JsgField[]>();
  private readonly editedRulesSubject = new Subject<JsgRule[]>();
  private readonly editedUiSubject = new Subject<JsgUiValues>();
  private readonly editedRootKeywordsSubject = new Subject<JsgKeywords>();
  private readonly editedDefinitionsSubject = new Subject<JsgField[]>();
  private readonly editedTodoSubject = new Subject<string>();
  private readonly editedSchemaSubject = new Subject<JsgSchema>();
  private readonly selectedIdSubject = new BehaviorSubject<string | null>(null);

  constructor() {
    this.loaded$ = this.loadedSubject.asObservable();
    this.fields$ = this.fieldsSubject.asObservable();
    this.rules$ = this.rulesSubject.asObservable();
    this.definitions$ = this.definitionsSubject.asObservable();
    this.definitionFiles$ = this.definitionFilesSubject.asObservable();
    this.externalUses$ = this.externalUsesSubject.asObservable();
    this.ui$ = this.uiSubject.asObservable();
    this.uiProperties$ = this.uiPropertiesSubject.asObservable();
    this.showHidden$ = this.showHiddenSubject.asObservable();
    this.rootKeywords$ = this.rootKeywordsSubject.asObservable();
    this.todo$ = this.todoSubject.asObservable();
    this.editedTodo$ = this.editedTodoSubject.asObservable();
    this.editedFields$ = this.editedFieldsSubject.asObservable();
    this.editedRules$ = this.editedRulesSubject.asObservable();
    this.editedUi$ = this.editedUiSubject.asObservable();
    this.editedRootKeywords$ = this.editedRootKeywordsSubject.asObservable();
    this.editedDefinitions$ = this.editedDefinitionsSubject.asObservable();
    this.editedSchema$ = this.editedSchemaSubject.asObservable();
    this.selectedId$ = this.selectedIdSubject.asObservable();
    this.selectedField$ = combineLatest([this.fields$, this.definitions$, this.selectedId$]).pipe(
      map(([fields, definitions, selectedId]) =>
        selectedId === null ? null : findFieldById([...fields, ...definitions], selectedId) ?? null,
      ),
    );
    this.definitionUsers$ = combineLatest([this.fields$, this.definitions$, this.rootKeywords$]).pipe(
      map(([fields, definitions, rootKeywords]) => listDefinitionUsers(fields, definitions, rootKeywords)),
    );
    this.schema$ = combineLatest([this.fields$, this.rules$, this.ui$, this.rootKeywords$, this.definitions$]).pipe(
      map(([fields, rules, ui, rootKeywords, definitions]) => buildJsonSchema(fields, rules, ui, rootKeywords, definitions)),
    );
  }

  /** Sustituye todos los campos por otros y quita la selección. Si ya son los actuales, no hace nada. */
  loadFields(fields: JsgField[]): void {
    if (fields === this.fieldsSubject.value) {
      return;
    }
    this.selectedIdSubject.next(null);
    this.loadedSubject.next();
    this.fieldsSubject.next(fields);
  }

  /** Sustituye las reglas de la raíz. */
  loadRules(rules: JsgRule[]): void {
    if (rules !== this.rulesSubject.value) {
      this.rulesSubject.next(rules);
    }
  }

  /** Sustituye las definiciones. */
  loadDefinitions(definitions: JsgField[]): void {
    if (definitions !== this.definitionsSubject.value) {
      this.definitionsSubject.next(definitions);
    }
  }

  loadDefinitionFiles(definitionFiles: JsgDefinitionFile[]): void {
    this.definitionFilesSubject.next(definitionFiles);
  }

  loadExternalUses(externalUses: JsgDefinitionUse[]): void {
    this.externalUsesSubject.next(externalUses);
  }

  /** Sustituye los valores de `x-ui` de la raíz. */
  loadUi(ui: JsgUiValues): void {
    if (ui !== this.uiSubject.value) {
      this.uiSubject.next(ui);
    }
  }

  /** Sustituye las palabras clave de la raíz: las que el editor no conoce y las de `ObjectLimits`. */
  loadRootKeywords(rootKeywords: JsgKeywords): void {
    if (rootKeywords !== this.rootKeywordsSubject.value) {
      this.rootKeywordsSubject.next(rootKeywords);
    }
  }

  /** Sustituye lo que falta por hacer en el esquema en general. */
  loadTodo(todo: string): void {
    if (todo !== this.todoSubject.value) {
      this.todoSubject.next(todo);
    }
  }

  /** Cambia los límites de la raíz. Los que no se pueden editar en el panel se quedan, salvo que se ponga otro. */
  updateRootLimits(limits: ObjectLimits): void {
    const rootKeywords = this.rootKeywordsSubject.value;
    const oldNames = Object.keys(buildObjectLimits(readObjectLimits(rootKeywords)));
    const otherEntries = Object.entries(rootKeywords).filter(([name]) => !oldNames.includes(name));
    this.saveEdit({ rootKeywords: { ...Object.fromEntries(otherEntries), ...buildObjectLimits(limits) } });
  }

  /** Cambia lo que falta por hacer en un campo (null = raíz). */
  updateTodo(fieldId: string | null, text: string): void {
    if (fieldId === null) {
      this.todoSubject.next(text);
      this.editedTodoSubject.next(text);
    } else {
      this.updateField(fieldId, { todo: text || undefined });
    }
  }

  /** Cambia las propiedades de `x-ui` que se pueden configurar. No toca los valores de los campos. */
  loadUiProperties(uiProperties: JsgUiProperty[]): void {
    this.uiPropertiesSubject.next(uiProperties);
  }

  /** Enseña en el mapa lo oculto en el formulario, o lo quita. No cambia ningún campo. */
  setShowHidden(showHidden: boolean): void {
    this.showHiddenSubject.next(showHidden);
  }

  /** Cambia los valores de `x-ui` de un campo (null = raíz). */
  updateUi(fieldId: string | null, ui: JsgUiValues | undefined): void {
    if (fieldId === null) {
      this.saveEdit({ ui: ui ?? {} });
    } else {
      this.updateField(fieldId, { ui });
    }
  }

  /** Cambia las reglas de un objeto (null = raíz). */
  updateRules(parentId: string | null, rules: JsgRule[]): void {
    if (parentId === null) {
      this.saveEdit({ rules });
    } else {
      this.updateField(parentId, { rules });
    }
  }

  /** Añade un campo nuevo, o una opción si el padre es de varios tipos, y lo selecciona (padre null = raíz). */
  addField(parentId: string | null): void {
    const parent = parentId === null ? undefined : this.findField(parentId);
    const siblings = parentId === null ? this.fieldsSubject.value : parent?.children ?? [];
    const newField = parent && hasOptions(parent) ? createOptionFor(parent) : createField(siblings);
    this.saveTree(parentId, (tree) => addChildToTree(tree, parentId, newField));
    this.selectedIdSubject.next(newField.id);
  }

  /** Añade una definición y la selecciona. */
  addDefinition(): void {
    const definitions = this.definitionsSubject.value;
    const newDefinition = createField(definitions, DEFAULT_DEFINITION_NAME);
    this.saveEdit({ definitions: [...definitions, newDefinition] });
    this.selectedIdSubject.next(newDefinition.id);
  }

  /**
   * Indica si un campo se puede convertir en definición. No, si ya lo es o ya usa una, ni si una regla compara su
   * valor: las reglas no comparan el de una referencia.
   */
  canConvertToDefinition(fieldId: string): boolean {
    const field = this.findField(fieldId);
    if (!field || field.type === 'ref' || this.isDefinition(fieldId)) {
      return false;
    }
    const parentId = this.findAncestorIds(fieldId).pop();
    const rules = parentId === undefined ? this.rulesSubject.value : this.findField(parentId)?.rules ?? [];
    return !rules.some((rule) => !isGroupRule(rule) && rule.fieldId === fieldId && needsValues(rule.operator));
  }

  /** Nombre que tendría la definición de un campo si se convierte, o null si no se puede. */
  findConvertedName(fieldId: string): string | null {
    const field = this.findField(fieldId);
    return field && this.canConvertToDefinition(fieldId)
      ? createDefinitionFrom(field, this.isOption(fieldId), this.definitionsSubject.value).name
      : null;
  }

  /** Pasa un campo a las definiciones, deja en su sitio una referencia y selecciona la definición. */
  convertToDefinition(fieldId: string): void {
    const field = this.findField(fieldId);
    if (!field || !this.canConvertToDefinition(fieldId)) {
      return;
    }
    const definitions = this.definitionsSubject.value;
    const newDefinition = createDefinitionFrom(field, this.isOption(fieldId), definitions);
    const reference = createReferenceTo(newDefinition, field);
    if (this.isInDefinitions(fieldId)) {
      this.saveEdit({ definitions: [...replaceFieldInTree(definitions, fieldId, reference), newDefinition] });
    } else {
      this.saveEdit({
        fields: replaceFieldInTree(this.fieldsSubject.value, fieldId, reference),
        definitions: [...definitions, newDefinition],
      });
    }
    this.selectedIdSubject.next(newDefinition.id);
  }

  /** Dónde se pueden importar propiedades: el esquema, el objeto seleccionado y los objetos provisionales. */
  listImportTargets(): TypeScriptTarget[] {
    const selectedId = this.selectedIdSubject.value;
    const selectedField = selectedId === null ? undefined : this.findField(selectedId);
    const pendingFields = this.findPendingFields();
    const targets: TypeScriptTarget[] = [{ fieldId: null, label: 'El esquema', pendingType: null }];
    if (selectedField && isObjectField(selectedField) && getPendingType(selectedField) === null) {
      targets.push({ fieldId: selectedField.id, label: selectedField.name || selectedField.type, pendingType: null });
    }
    return [
      ...targets,
      ...pendingFields.map(({ fieldId, path, typeName }) => ({
        fieldId,
        label: `${path} (provisional, ${typeName})`,
        pendingType: typeName,
      })),
    ];
  }

  /** Lo que se añadiría al importar un tipo de TypeScript en un objeto (null = raíz). */
  previewType(reader: TypeScriptReader, typeName: string, targetId: string | null): TypeScriptImport {
    const siblings = targetId === null ? this.fieldsSubject.value : this.findField(targetId)?.children ?? [];
    return reader.read(typeName, siblings.map((sibling) => sibling.name), this.definitionsSubject.value);
  }

  /** Si se importa en un objeto provisional, los demás que están pendientes del mismo tipo. */
  findSameTypePending(typeName: string, targetId: string | null): PendingField[] {
    const pendingFields = this.findPendingFields().filter((pending) => pending.typeName === typeName);
    return pendingFields.some((pending) => pending.fieldId === targetId)
      ? pendingFields.filter((pending) => pending.fieldId !== targetId)
      : [];
  }

  /** Añade las propiedades de un tipo de TypeScript a un objeto (null = raíz), y las definiciones que necesitan. */
  importType(reader: TypeScriptReader, typeName: string, targetId: string | null): void {
    let fields = this.fieldsSubject.value;
    let definitions = this.definitionsSubject.value;
    let selectedId = targetId;
    const sameTypeIds = this.findSameTypePending(typeName, targetId).map((pending) => pending.fieldId);
    for (const fieldId of [targetId, ...sameTypeIds]) {
      const target = fieldId === null ? undefined : findFieldById([...fields, ...definitions], fieldId);
      const siblings = target ? target.children : fields;
      const imported = reader.read(typeName, siblings.map((sibling) => sibling.name), definitions);
      const children = [...siblings, ...imported.fields];
      if (target) {
        const changes = { children, otherKeywords: removePendingMark(target).otherKeywords };
        fields = updateFieldInTree(fields, target.id, changes);
        definitions = updateFieldInTree(definitions, target.id, changes);
      } else {
        fields = children;
        selectedId = imported.fields[0]?.id ?? null;
      }
      definitions = imported.definitions.length > 0 ? [...definitions, ...imported.definitions] : definitions;
    }
    this.saveEdit({ fields, definitions });
    this.selectedIdSubject.next(selectedId);
  }

  /** Añade un campo dentro del indicado o, si no admite hijos, en su mismo nivel (null = raíz). */
  addFieldFrom(fieldId: string | null): void {
    const field = fieldId === null ? undefined : this.findField(fieldId);
    if (!field) {
      this.addField(null);
      return;
    }
    if (this.isDefinition(field.id) && !acceptsChildren(field)) {
      this.addDefinition();
      return;
    }
    const parentId = this.findAncestorIds(field.id).pop() ?? null;
    this.addField(acceptsChildren(field) ? field.id : parentId);
  }

  /** Ids de los campos que contienen al indicado, del más externo a su padre directo. */
  findAncestorIds(fieldId: string): string[] {
    return findAncestorIds(this.getTree(fieldId), fieldId);
  }

  /** Ids de los campos del mismo nivel que otro, él incluido, en su orden. */
  findSiblingIds(fieldId: string): string[] {
    return findSiblings(this.getTree(fieldId), fieldId).map((sibling) => sibling.id);
  }

  /** Cambia un campo de posición dentro de su nivel. `targetIndex` es su sitio entre los demás. */
  moveField(fieldId: string, targetIndex: number): void {
    if (this.findSiblingIds(fieldId).indexOf(fieldId) !== targetIndex) {
      this.saveTree(fieldId, (tree) => moveFieldInTree(tree, fieldId, targetIndex));
    }
  }

  /** Indica si otro campo del mismo nivel se llama igual. */
  isNameRepeated(field: JsgField): boolean {
    return !this.isOption(field.id) && hasRepeatedName(field, findSiblings(this.getTree(field.id), field.id));
  }

  /** Cómo afectan a un campo las reglas de su objeto, con una frase por regla. */
  describeFieldRules(field: JsgField): string[] {
    const parentId = this.findAncestorIds(field.id).pop();
    if (this.isDefinition(field.id) || this.isOption(field.id)) {
      return [];
    }
    const rules = parentId === undefined ? this.rulesSubject.value : this.findField(parentId)?.rules ?? [];
    return describeFieldRules(field, rules, findSiblings(this.getTree(field.id), field.id));
  }

  /** Selecciona el objeto que tiene las reglas de un campo: su padre, o la raíz. */
  selectParent(fieldId: string): void {
    this.selectField(this.findAncestorIds(fieldId).pop() ?? null);
  }

  /** Indica si es una de las opciones de un campo de varios tipos. */
  isOption(fieldId: string): boolean {
    const parentId = this.findAncestorIds(fieldId).pop();
    const parent = parentId === undefined ? undefined : this.findField(parentId);
    return parent !== undefined && hasOptions(parent);
  }

  /** Indica si es una de las partes de una combinación. */
  isPart(fieldId: string): boolean {
    const parentId = this.findAncestorIds(fieldId).pop();
    const parent = parentId === undefined ? undefined : this.findField(parentId);
    return parent !== undefined && hasParts(parent);
  }

  /**
   * Campo del que un campo forma parte: él mismo o, si es una parte de una combinación, esa combinación. Si es una
   * definición, el campo no puede usarla: se contendría a sí misma sin fin.
   */
  findCombinationId(fieldId: string): string {
    const parentId = this.isPart(fieldId) ? this.findAncestorIds(fieldId).pop() : undefined;
    return parentId === undefined ? fieldId : this.findCombinationId(parentId);
  }

  /** Valores que se ofrecen para una propiedad de `x-ui` de un campo, según el objeto en el que está. */
  findUiSuggestions(fieldId: string, property: JsgUiProperty): string[] {
    if (this.isDefinition(fieldId)) {
      return [];
    }
    const parentId = this.findAncestorIds(fieldId).pop();
    // Las partes de una combinación forman un solo objeto.
    const container = parentId === undefined ? undefined : this.findField(this.findCombinationId(parentId));
    const containers = container ? this.listParts(container) : [];
    const siblings = container
      ? containers.filter((part) => !hasParts(part)).flatMap((part) => part.children)
      : this.fieldsSubject.value;
    return listSuggestions(
      property,
      container ? containers.map((part) => part.ui) : [this.uiSubject.value],
      siblings.filter((sibling) => sibling.id !== fieldId),
    );
  }

  /** Indica si es uno de los elementos de un array en el que cada uno depende de su posición. */
  isPosition(fieldId: string): boolean {
    const parentId = this.findAncestorIds(fieldId).pop();
    const parent = parentId === undefined ? undefined : this.findField(parentId);
    return parent !== undefined && hasPositions(parent);
  }

  /** Indica si es una definición, y no uno de los campos que hay dentro de ella. */
  isDefinition(fieldId: string): boolean {
    return this.definitionsSubject.value.some((definition) => definition.id === fieldId);
  }

  /** Indica si es una definición o está dentro de una. */
  isInDefinitions(fieldId: string): boolean {
    return findFieldById(this.definitionsSubject.value, fieldId) !== undefined;
  }

  /** Elimina un campo y sus hijos, también de las reglas que lo usan. */
  removeField(fieldId: string): void {
    const rules = this.rulesSubject.value;
    const isRootField = this.fieldsSubject.value.some((field) => field.id === fieldId);
    this.saveTree(
      fieldId,
      (tree) => removeFieldFromTree(tree, fieldId),
      isRootField && rules.length > 0 ? { rules: removeFieldFromRules(rules, fieldId) } : {},
    );
    if (this.selectedIdSubject.value === fieldId) {
      this.selectedIdSubject.next(null);
    }
  }

  /** Aplica cambios parciales a un campo. Si cambia de tipo, pierde los valores de `x-ui` que no son para el nuevo. */
  updateField(fieldId: string, changes: Partial<JsgField>): void {
    const field = this.findField(fieldId);
    const typeChanges = field && changes.type && changes.type !== field.type ? this.changeType(field, changes.type) : {};
    const allChanges = { ...changes, ...typeChanges };
    const itemChanges = field ? changeItemType(field, { ...field, ...allChanges }) : {};
    this.saveTree(fieldId, (tree) => updateFieldInTree(tree, fieldId, { ...allChanges, ...itemChanges }));
  }

  /** Marca el campo que se edita en el panel de detalle. */
  selectField(fieldId: string | null): void {
    this.selectedIdSubject.next(fieldId);
  }

  /** Selecciona el campo al que pertenece un sitio del esquema generado (JSON Pointer), o la raíz si no es de ninguno. */
  selectFieldAtPointer(pointer: string): void {
    this.selectField(findFieldAtPointer(this.fieldsSubject.value, this.definitionsSubject.value, pointer)?.id ?? null);
  }

  /** Selecciona una definición por su nombre. */
  selectDefinition(name: string): void {
    const definition = this.definitionsSubject.value.find((candidate) => candidate.name === name);
    this.selectField(definition?.id ?? null);
  }

  /** Un campo y, si es una combinación o una referencia, lo que junta: sus partes y las definiciones que usan. */
  private listParts(field: JsgField, visitedIds = new Set<string>()): JsgField[] {
    if (visitedIds.has(field.id)) {
      return [];
    }
    visitedIds.add(field.id);
    const definition =
      field.type === 'ref' ? this.definitionsSubject.value.find(({ id }) => id === field.definitionId) : undefined;
    const parts = hasParts(field) ? field.children : definition ? [definition] : [];
    return [field, ...parts.flatMap((part) => this.listParts(part, visitedIds))];
  }

  /** Lo que cambia en un campo, además del tipo, al pasar a otro. */
  private changeType(field: JsgField, newType: JsgFieldType): Partial<JsgField> {
    const isOnlyOtherKeyword = [field.type, newType].every((type) => type === 'oneOf' || type === 'allOf');
    const optionChanges = isOnlyOtherKeyword
      ? // Las opciones pasan a ser las partes, o al revés.
        {}
      : newType === 'oneOf'
        ? convertToOptions(field)
        : newType === 'allOf'
        ? convertToParts(field)
        : hasOptions(field)
        ? convertFromOptions(field, newType)
        : {};
    const ui = 'ui' in optionChanges ? optionChanges.ui : field.ui;
    return {
      ...optionChanges,
      ui: ui && keepApplicableValues(ui, this.uiPropertiesSubject.value, newType),
    };
  }

  private findPendingFields(): PendingField[] {
    return findPendingFields([...this.fieldsSubject.value, ...this.definitionsSubject.value]);
  }

  /** Busca un campo entre las propiedades y las definiciones. */
  private findField(fieldId: string): JsgField | undefined {
    return findFieldById(this.getTree(fieldId), fieldId);
  }

  /** Árbol en el que está un campo: el de las definiciones o el de las propiedades. */
  private getTree(fieldId: string): JsgField[] {
    return this.isInDefinitions(fieldId) ? this.definitionsSubject.value : this.fieldsSubject.value;
  }

  /** Cambia el árbol en el que está un campo (null = las propiedades de la raíz). */
  private saveTree(fieldId: string | null, change: (tree: JsgField[]) => JsgField[], otherEdits: StoreEdit = {}): void {
    if (fieldId !== null && this.isInDefinitions(fieldId)) {
      this.saveEdit({ ...otherEdits, definitions: change(this.definitionsSubject.value) });
    } else {
      this.saveEdit({ ...otherEdits, fields: change(this.fieldsSubject.value) });
    }
  }

  /** Guarda un cambio del usuario y avisa de lo que ha cambiado. */
  private saveEdit({ fields, rules, ui, definitions, rootKeywords }: StoreEdit): void {
    // Primero las definiciones: un campo puede empezar a usar una nueva.
    if (definitions && definitions !== this.definitionsSubject.value) {
      this.definitionsSubject.next(definitions);
      this.editedDefinitionsSubject.next(definitions);
    }
    if (fields && fields !== this.fieldsSubject.value) {
      this.fieldsSubject.next(fields);
      this.editedFieldsSubject.next(fields);
    }
    if (rules && rules !== this.rulesSubject.value) {
      this.rulesSubject.next(rules);
      this.editedRulesSubject.next(rules);
    }
    if (ui && ui !== this.uiSubject.value) {
      this.uiSubject.next(ui);
      this.editedUiSubject.next(ui);
    }
    if (rootKeywords && rootKeywords !== this.rootKeywordsSubject.value) {
      this.rootKeywordsSubject.next(rootKeywords);
      this.editedRootKeywordsSubject.next(rootKeywords);
    }
    this.editedSchemaSubject.next(
      buildJsonSchema(
        this.fieldsSubject.value,
        this.rulesSubject.value,
        this.uiSubject.value,
        this.rootKeywordsSubject.value,
        this.definitionsSubject.value,
      ),
    );
  }
}

/** Lo que cambia en un array cuando sus elementos pasan a ser de varios tipos, o dejan de serlo. */
function changeItemType(oldField: JsgField, newField: JsgField): Partial<JsgField> {
  if (newField.type !== 'array' || newField.itemType === undefined || oldField.type === 'oneOf' || hasParts(oldField)) {
    return {};
  }
  if (hasOptions(newField) && !hasOptions(oldField)) {
    const oldList = oldField.type === 'array' ? oldField : { ...newField, itemType: oldField.type as JsgItemType };
    return convertToItemOptions(oldList, newField.itemType);
  }
  return hasOptions(oldField) && !hasOptions(newField) ? convertFromItemOptions(oldField, newField.itemType) : {};
}

/** Tiene propiedades: es un objeto o un array de objetos. */
function isObjectField({ type, itemType }: JsgField): boolean {
  return type === 'object' || (type === 'array' && itemType === 'object');
}
