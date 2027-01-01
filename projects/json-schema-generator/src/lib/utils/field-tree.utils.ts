import { JsgField, JsgFieldType, JsgItemType } from '../models/field.model';
import { createId } from './id.utils';
import { removeFieldFromRules } from './rule.utils';

const DEFAULT_FIELD_NAME = 'nuevoCampo';

/** Lo que guarda un array sobre sus elementos, vacío. */
const EMPTY_ITEM_CONTENT: Partial<JsgField> = {
  rules: undefined,
  minProperties: undefined,
  maxProperties: undefined,
  extraProperties: undefined,
  propertyNames: undefined,
  definitionId: undefined,
  reference: undefined,
  customItems: undefined,
  itemKeywords: undefined,
};

/** Un campo puede tener propiedades hijas si es objeto, o array de objetos. */
export function acceptsChildProperties(field: JsgField): boolean {
  return field.type === 'object' || (field.type === 'array' && field.itemType === 'object');
}

/** Los hijos de un array son sus elementos, cada uno en su posición. */
export function hasPositions(field: JsgField): boolean {
  return field.type === 'array' && field.itemType === 'tuple';
}

/** Los hijos de una combinación son sus partes: el valor tiene que cumplirlas todas. */
export function hasParts(field: JsgField): boolean {
  return field.type === 'allOf';
}

/**
 * Los hijos de un campo son opciones, y no propiedades, si él o los elementos de su array son de varios tipos.
 * También cuentan las partes de una combinación y los que dependen de la posición: tampoco tienen nombre en el JSON.
 */
export function hasOptions(field: JsgField): boolean {
  return field.type === 'oneOf' || hasParts(field) || (field.type === 'array' && field.itemType === 'oneOf') || hasPositions(field);
}

/** Un campo tiene hijos en el mapa si admite propiedades o si es de varios tipos o una combinación: entonces son sus opciones o sus partes. */
export function acceptsChildren(field: JsgField): boolean {
  return hasOptions(field) || acceptsChildProperties(field);
}

/** Crea una opción vacía para un campo de varios tipos. El tipo es el primero de los habituales que aún no tiene. */
export function createOption(siblings: JsgField[]): JsgField {
  const usedTypes = siblings.map((sibling) => sibling.type);
  const usualTypes: JsgFieldType[] = ['string', 'object', 'array', 'boolean', 'number'];
  return {
    id: createId(),
    name: '',
    type: usualTypes.find((type) => !usedTypes.includes(type)) ?? 'string',
    required: false,
    description: '',
    children: [],
  };
}

/** Crea una parte vacía para una combinación: una referencia, a falta de elegir la definición. */
export function createPart(): JsgField {
  return { id: createId(), name: '', type: 'ref', required: false, description: '', children: [] };
}

/** Crea un hijo sin nombre para un campo que tiene opciones, posiciones o partes. */
export function createOptionFor(parent: JsgField): JsgField {
  return hasParts(parent) ? createPart() : createOption(hasPositions(parent) ? [] : parent.children);
}

/**
 * Lo que cambia en un campo al pasar a varios tipos: lo que tenía es su primera opción, y se añade otra.
 * En el campo se quedan el nombre, las descripciones y las marcas, que valen para todas.
 */
export function convertToOptions(field: JsgField): Partial<JsgField> {
  const firstOption: JsgField = {
    ...field,
    id: createId(),
    name: '',
    title: undefined,
    description: '',
    required: false,
    deprecated: undefined,
    readOnly: undefined,
    writeOnly: undefined,
    isIdentifier: undefined,
    ui: undefined,
    todo: undefined,
  };
  return {
    children: [firstOption, createOption([firstOption])],
    rules: undefined,
    default: undefined,
    examples: undefined,
    otherKeywords: undefined,
  };
}

/**
 * Lo que cambia en un campo al pasar a ser una combinación: lo que tenía es su primera parte, y se añade otra. Un
 * valor simple o una lista no se pueden juntar con un objeto, así que en ese caso se empieza con dos partes vacías.
 */
export function convertToParts(field: JsgField): Partial<JsgField> {
  const optionChanges = convertToOptions(field);
  const isKept = (field.type === 'object' && field.children.length > 0) || field.type === 'ref' || field.type === 'custom';
  const [firstPart] = optionChanges.children ?? [];
  return { ...optionChanges, children: [isKept ? firstPart : createPart(), createPart()] };
}

/** Lo que cambia en un campo de varios tipos al dejar solo uno: se queda con lo que tenía la opción de ese tipo. */
export function convertFromOptions(field: JsgField, type: JsgFieldType): Partial<JsgField> {
  const keptOption = field.children.find((option) => option.type === type);
  if (!keptOption) {
    return { children: [], rules: undefined };
  }
  const {
    id,
    name,
    title,
    required,
    description,
    deprecated,
    readOnly,
    writeOnly,
    isIdentifier,
    ui,
    todo,
    otherKeywords,
    ...optionContent
  } = keptOption;
  return {
    rules: undefined,
    ...optionContent,
    ui: field.ui || ui ? { ...ui, ...field.ui } : undefined,
    todo: [field.todo, todo].filter(Boolean).join('\n') || undefined,
    otherKeywords:
      field.otherKeywords || otherKeywords ? { ...otherKeywords, ...field.otherKeywords } : undefined,
  };
}

/**
 * Lo que cambia en un array cuando sus elementos pasan a ser de varios tipos o a depender de la posición: lo que
 * tenían es la primera opción, y se añade otra.
 */
export function convertToItemOptions(field: JsgField, newItemType: JsgItemType): Partial<JsgField> {
  const itemType = field.itemType ?? 'string';
  const isObject = itemType === 'object';
  const firstOption: JsgField = {
    id: createId(),
    name: '',
    type: itemType as JsgFieldType,
    required: false,
    description: '',
    children: isObject ? field.children : [],
    rules: isObject ? field.rules : undefined,
    minProperties: field.minProperties,
    maxProperties: field.maxProperties,
    extraProperties: field.extraProperties,
    propertyNames: field.propertyNames,
    definitionId: field.definitionId,
    reference: field.reference,
    customSchema: field.customItems,
    otherKeywords: field.itemKeywords,
  };
  // Dos posiciones pueden ser del mismo tipo; dos opciones, no.
  const secondOption = createOption(newItemType === 'tuple' ? [] : [firstOption]);
  return { ...EMPTY_ITEM_CONTENT, children: [firstOption, secondOption] };
}

/** Lo contrario: los elementos se quedan con lo que tenía la opción de su nuevo tipo. */
export function convertFromItemOptions(field: JsgField, itemType: JsgItemType): Partial<JsgField> {
  const keptOption = field.children.find((option) => option.type === itemType);
  return {
    ...EMPTY_ITEM_CONTENT,
    children: keptOption?.children ?? [],
    rules: keptOption?.rules,
    minProperties: keptOption?.minProperties,
    maxProperties: keptOption?.maxProperties,
    extraProperties: keptOption?.extraProperties,
    propertyNames: keptOption?.propertyNames,
    definitionId: keptOption?.definitionId,
    reference: keptOption?.reference,
    customItems: keptOption?.customSchema,
    itemKeywords: keptOption?.otherKeywords,
  };
}

/** Indica si un valor podría encajar en dos opciones: son del mismo tipo, o una es number y otra integer. */
export function hasSimilarOptions(field: JsgField): boolean {
  const comparableTypes = field.children
    .filter((option) => option.type !== 'custom' && option.type !== 'ref')
    .map((option) => (option.type === 'integer' ? 'number' : option.type));
  return hasOptions(field) && !hasPositions(field) && !hasParts(field) && new Set(comparableTypes).size < comparableTypes.length;
}

/** Crea un campo nuevo con valores por defecto y un nombre que no repite el de sus hermanos. */
export function createField(siblings: JsgField[], baseName = DEFAULT_FIELD_NAME): JsgField {
  return {
    id: createId(),
    name: buildUniqueName(siblings, baseName),
    type: 'string',
    required: false,
    description: '',
    children: [],
  };
}

/** Devuelve el nombre indicado o, si ya está en uso, seguido de un 2, un 3… */
function buildUniqueName(siblings: JsgField[], baseName: string): string {
  const usedNames = new Set(siblings.map((sibling) => sibling.name));
  let candidateName = baseName;
  for (let suffix = 2; usedNames.has(candidateName); suffix++) {
    candidateName = `${baseName}${suffix}`;
  }
  return candidateName;
}

/** Busca un campo en todo el árbol, a cualquier profundidad. */
export function findFieldById(fields: JsgField[], fieldId: string): JsgField | undefined {
  for (const field of fields) {
    if (field.id === fieldId) {
      return field;
    }
    const foundInChildren = findFieldById(field.children, fieldId);
    if (foundInChildren) {
      return foundInChildren;
    }
  }
  return undefined;
}

/** Ids de los campos que contienen a otro, del más externo a su padre directo. Vacío si está en la raíz. */
export function findAncestorIds(fields: JsgField[], fieldId: string): string[] {
  for (const field of fields) {
    if (findFieldById(field.children, fieldId)) {
      return [field.id, ...findAncestorIds(field.children, fieldId)];
    }
  }
  return [];
}

/** Devuelve un árbol nuevo con el campo modificado. Los nodos no tocados se reutilizan. */
export function updateFieldInTree(
  fields: JsgField[],
  fieldId: string,
  changes: Partial<JsgField>,
): JsgField[] {
  return fields.map((field) => {
    if (field.id === fieldId) {
      return { ...field, ...changes };
    }
    return { ...field, children: updateFieldInTree(field.children, fieldId, changes) };
  });
}

/** Devuelve un árbol nuevo con otro campo en el sitio del indicado. */
export function replaceFieldInTree(fields: JsgField[], fieldId: string, newField: JsgField): JsgField[] {
  return fields.map((field) =>
    field.id === fieldId ? newField : { ...field, children: replaceFieldInTree(field.children, fieldId, newField) },
  );
}

/** Campos del mismo nivel que otro, él incluido. */
export function findSiblings(fields: JsgField[], fieldId: string): JsgField[] {
  const parentId = findAncestorIds(fields, fieldId).pop();
  return parentId === undefined ? fields : findFieldById(fields, parentId)?.children ?? [];
}

/** Devuelve un árbol nuevo con el campo en otra posición de su mismo nivel. `targetIndex` no lo cuenta a él. */
export function moveFieldInTree(fields: JsgField[], fieldId: string, targetIndex: number): JsgField[] {
  const movedField = fields.find((field) => field.id === fieldId);
  if (!movedField) {
    return fields.map((field) => ({ ...field, children: moveFieldInTree(field.children, fieldId, targetIndex) }));
  }
  const otherFields = fields.filter((field) => field !== movedField);
  return [...otherFields.slice(0, targetIndex), movedField, ...otherFields.slice(targetIndex)];
}

/** Devuelve un árbol nuevo sin el campo indicado, que también se quita de las reglas de su objeto. */
export function removeFieldFromTree(fields: JsgField[], fieldId: string): JsgField[] {
  return fields
    .filter((field) => field.id !== fieldId)
    .map((field) => {
      const isParent = field.children.some((childField) => childField.id === fieldId);
      return {
        ...field,
        children: removeFieldFromTree(field.children, fieldId),
        ...(isParent && field.rules ? { rules: removeFieldFromRules(field.rules, fieldId) } : {}),
      };
    });
}

/** Devuelve un árbol nuevo con el campo añadido al padre (o a la raíz si el padre es null). */
export function addChildToTree(
  fields: JsgField[],
  parentId: string | null,
  newField: JsgField,
): JsgField[] {
  if (parentId === null) {
    return [...fields, newField];
  }
  return fields.map((field) => {
    if (field.id === parentId) {
      return { ...field, children: [...field.children, newField] };
    }
    return { ...field, children: addChildToTree(field.children, parentId, newField) };
  });
}
