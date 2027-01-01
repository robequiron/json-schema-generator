import { JsgExtraProperties, JsgField, JsgItemType } from '../models/field.model';
import { ObjectLimits } from '../models/object-limits.model';
import { JsgConditionRule, JsgGroupRule, JsgRule } from '../models/rule.model';
import { JsgKeywords, JsgSchema } from '../models/schema.model';
import { JsgUiValues } from '../models/ui-property.model';
import { isValidCount } from './field-value.utils';
import { getReference } from './reference.utils';
import { acceptsManyValues, findRuleProblem, isGroupRule, needsValues } from './rule.utils';

const JSON_SCHEMA_DRAFT_2020_12 = 'https://json-schema.org/draft/2020-12/schema';

/**
 * Convierte los campos raíz del editor, las reglas entre ellos, el `x-ui` de la raíz, las palabras clave que el
 * editor no conoce y las definiciones en un JSON Schema 2020-12.
 * Si solo hay definiciones, la raíz no describe ningún objeto: es un fichero para usarlas desde otros.
 * Es una función pura, sin dependencias de Angular, para poder probarla sola.
 */
export function buildJsonSchema(
  rootFields: JsgField[],
  rootRules: JsgRule[] = [],
  rootUi: JsgUiValues = {},
  rootKeywords: JsgKeywords = {},
  definitions: JsgField[] = [],
): JsgSchema {
  const { $schema, ...otherKeywords } = rootKeywords;
  const hasOnlyDefinitions = definitions.length > 0 && rootFields.length === 0 && rootRules.length === 0;
  const schema: JsgSchema = {
    $schema: typeof $schema === 'string' ? $schema : JSON_SCHEMA_DRAFT_2020_12,
    ...(hasOnlyDefinitions ? {} : buildObjectSchema(rootFields, definitions, rootRules, otherKeywords)),
  };
  applyUi(schema, rootUi);
  if (definitions.length > 0) {
    const definitionSchemas = definitions.map((definition) => [definition.name, buildFieldSchema(definition, definitions)]);
    schema.$defs = { ...(otherKeywords['$defs'] as JsgSchema['$defs']), ...Object.fromEntries(definitionSchemas) };
  }
  applyKeywords(schema, otherKeywords);
  return schema;
}

/**
 * Añade las palabras clave que el editor no conoce. Lo que se ha puesto en el editor tiene preferencia, y las
 * listas `required` y `allOf` se juntan con las suyas.
 */
function applyKeywords(schema: JsgSchema, keywords: JsgKeywords | undefined): void {
  const builtSchema = schema as JsgKeywords;
  for (const [keyword, value] of Object.entries(keywords ?? {})) {
    const builtValue = builtSchema[keyword];
    if (builtValue === undefined) {
      builtSchema[keyword] = value;
    } else if ((keyword === 'required' || keyword === 'allOf') && Array.isArray(builtValue) && Array.isArray(value)) {
      const joinedValues = [...builtValue, ...value];
      builtSchema[keyword] = keyword === 'required' ? [...new Set(joinedValues)] : joinedValues;
    }
  }
}

function applyUi(schema: JsgSchema, ui: JsgUiValues | undefined): void {
  if (ui && Object.keys(ui).length > 0) {
    schema['x-ui'] = ui;
  }
}

function buildObjectSchema(
  fields: JsgField[],
  definitions: JsgField[],
  rules: JsgRule[] = [],
  otherKeywords: JsgKeywords = {},
): JsgSchema {
  const properties: Record<string, JsgSchema | boolean> = {};
  const requiredNames: string[] = [];

  for (const field of fields) {
    properties[field.name] = buildFieldSchema(field, definitions);
    // `required` no admite nombres repetidos en JSON Schema.
    if (field.required && !requiredNames.includes(field.name)) {
      requiredNames.push(field.name);
    }
  }

  const objectSchema: JsgSchema = { type: 'object', properties };
  if (requiredNames.length > 0) {
    objectSchema.required = requiredNames;
  }
  const validRules = rules.filter((rule) => findRuleProblem(rule, fields) === null);
  applyRules(objectSchema, validRules, fields, otherKeywords);
  return objectSchema;
}

/**
 * Un objeto solo admite un `anyOf` y un `oneOf` directos. Si hay varias reglas de uno de ellos, o la única lleva
 * nota, van dentro de `allOf`, como las condicionales. También si ya hay uno entre las palabras que no se conocen.
 */
function applyRules(objectSchema: JsgSchema, rules: JsgRule[], fields: JsgField[], otherKeywords: JsgKeywords): void {
  const groupRules = rules.filter(isGroupRule);
  const directRules: JsgRule[] = groupRules.filter(
    (rule) =>
      rule.comment.trim() === '' &&
      !(rule.kind in otherKeywords) &&
      groupRules.filter((otherRule) => otherRule.kind === rule.kind).length === 1,
  );
  directRules.filter(isGroupRule).forEach((rule) => Object.assign(objectSchema, buildGroupSchema(rule, fields)));
  const combinedRules = rules.filter((rule) => !directRules.includes(rule));
  if (combinedRules.length > 0) {
    objectSchema.allOf = combinedRules.map((rule) =>
      isGroupRule(rule) ? buildGroupSchema(rule, fields) : buildConditionSchema(rule, fields),
    );
  }
}

function buildGroupSchema(rule: JsgGroupRule, fields: JsgField[]): JsgSchema {
  const names = fields.filter((field) => rule.fieldIds.includes(field.id)).map((field) => field.name);
  return { ...buildComment(rule), [rule.kind]: [...new Set(names)].map((name) => ({ required: [name] })) };
}

function buildComment(rule: JsgRule): JsgSchema {
  const comment = rule.comment.trim();
  return comment ? { $comment: comment } : {};
}

function buildConditionSchema(rule: JsgConditionRule, fields: JsgField[]): JsgSchema {
  const findNames = (fieldIds: string[]) =>
    fields.filter((field) => fieldIds.includes(field.id)).map((field) => field.name);
  const [conditionName] = findNames(rule.fieldId === null ? [] : [rule.fieldId]);
  const effect = buildEffect(findNames(rule.requiredIds), findNames(rule.forbiddenIds));
  const otherwise = buildEffect(findNames(rule.elseRequiredIds ?? []), findNames(rule.onlyAllowedIds ?? []));

  // Sin `required`, la condición se daría por cumplida cuando falta la propiedad.
  const condition: JsgSchema = {
    ...(needsValues(rule.operator) && {
      properties: { [conditionName]: acceptsManyValues(rule.operator) ? { enum: rule.values } : { const: rule.values[0] } },
    }),
    required: [conditionName],
  };
  const isNegated = ['isNot', 'isNotOneOf', 'hasNoValue'].includes(rule.operator);

  return {
    ...buildComment(rule),
    if: isNegated ? { not: condition } : condition,
    ...(effect ? { then: effect } : {}),
    ...(otherwise ? { else: otherwise } : {}),
  };
}

/** Lo que se exige y se prohíbe en uno de los dos casos de una regla, o null si no hay nada. */
function buildEffect(requiredNames: string[], forbiddenNames: string[]): JsgSchema | null {
  if (requiredNames.length + forbiddenNames.length === 0) {
    return null;
  }
  return {
    ...(requiredNames.length > 0 ? { required: [...new Set(requiredNames)] } : {}),
    ...(forbiddenNames.length > 0 ? { properties: forbidProperties(forbiddenNames) } : {}),
  };
}

function forbidProperties(names: string[]): Record<string, boolean> {
  return Object.fromEntries(names.map((name) => [name, false]));
}

/** Esquema de un campo. Solo es `true` o `false` si se ha escrito así a mano. */
export function buildFieldSchema(field: JsgField, definitions: JsgField[]): JsgSchema | boolean {
  const fieldSchema: JsgSchema = {};

  if (field.type === 'object') {
    Object.assign(fieldSchema, buildObjectSchema(field.children, definitions, field.rules, field.otherKeywords));
    Object.assign(fieldSchema, buildObjectLimits(field));
  } else if (field.type === 'array') {
    fieldSchema.type = 'array';
    Object.assign(fieldSchema, buildListContent(field, definitions));
  } else if (field.type === 'oneOf') {
    Object.assign(fieldSchema, buildOptionsSchema(field, definitions));
  } else if (field.type === 'allOf') {
    Object.assign(fieldSchema, buildPartsSchema(field, definitions));
  } else if (field.type === 'ref') {
    // Sin definición admite cualquier valor.
    Object.assign(fieldSchema, buildReferenceSchema(field, definitions));
  } else if (field.type === 'custom') {
    Object.assign(fieldSchema, field.customSchema === false ? { not: {} } : field.customSchema);
  } else {
    fieldSchema.type = field.type;
  }

  applyConstraints(fieldSchema, field);
  applyAnnotations(fieldSchema, field);
  applyUi(fieldSchema, field.ui);
  applyKeywords(fieldSchema, field.otherKeywords);
  if (field.type === 'custom' && typeof field.customSchema === 'boolean' && !hasOtherKeywords(fieldSchema)) {
    return field.customSchema;
  }
  return fieldSchema;
}

/** Indica si hay algo más que el `not` que representa a `false`. */
function hasOtherKeywords(schema: JsgSchema): boolean {
  return Object.keys(schema).some((keyword) => keyword !== 'not');
}

/** El nombre de una opción, o de una parte, es su `title`. */
export function buildOptionSchema(option: JsgField, definitions: JsgField[]): JsgSchema | boolean {
  return buildFieldSchema({ ...option, title: option.name.trim() || option.title }, definitions);
}

/** Sin opciones admite cualquier valor: JSON Schema no permite un `oneOf` vacío. */
function buildOptionsSchema(field: JsgField, definitions: JsgField[]): JsgSchema {
  return field.children.length > 0
    ? { oneOf: field.children.map((option) => buildOptionSchema(option, definitions)) }
    : {};
}

/** Lo mismo con las partes de una combinación. */
function buildPartsSchema(field: JsgField, definitions: JsgField[]): JsgSchema {
  return field.children.length > 0
    ? { allOf: field.children.map((part) => buildOptionSchema(part, definitions)) as JsgSchema[] }
    : {};
}

function buildReferenceSchema(field: JsgField, definitions: JsgField[]): JsgSchema {
  const reference = getReference(field, definitions);
  return reference === undefined ? {} : { $ref: reference };
}

/** Cómo son los elementos de un array: todos iguales, o cada uno según su posición. */
function buildListContent(field: JsgField, definitions: JsgField[]): JsgSchema {
  if (field.itemType !== 'tuple') {
    const itemSchema = buildItemSchema(field, definitions);
    return itemSchema === undefined ? {} : { items: itemSchema };
  }
  return {
    // JSON Schema no permite un `prefixItems` vacío.
    ...(field.children.length > 0 && { prefixItems: field.children.map((item) => buildOptionSchema(item, definitions)) }),
    ...(field.extraItems && { items: buildExtraSchema(field.extraItems) }),
  };
}

/** Lo que se admite además de lo definido: nada, o solo valores de un tipo. */
function buildExtraSchema(extraValues: JsgExtraProperties): JsgSchema | boolean {
  return extraValues === 'none' ? false : { type: extraValues };
}

/** Indica si a los elementos de un array de ese tipo se les pueden poner valores preconfigurados. */
export function acceptsItemValues(itemType: JsgItemType | undefined): boolean {
  return itemType === 'string' || itemType === 'number' || itemType === 'integer';
}

function buildItemSchema(field: JsgField, definitions: JsgField[]): JsgSchema | boolean | undefined {
  if (field.itemType === 'custom') {
    return field.customItems;
  }
  const isObject = field.itemType === 'object';
  const itemSchema: JsgSchema = isObject
    ? buildObjectSchema(field.children, definitions, field.rules, field.itemKeywords)
    : field.itemType === 'ref'
    ? buildReferenceSchema(field, definitions)
    : field.itemType === 'oneOf'
    ? buildOptionsSchema(field, definitions)
    : { type: (field.itemType ?? 'string') as JsgSchema['type'] };
  if (isObject) {
    Object.assign(itemSchema, buildObjectLimits(field));
  }
  applyKeywords(itemSchema, field.itemKeywords);
  if (acceptsItemValues(field.itemType) && field.itemValues?.length) {
    itemSchema[field.onlyItemValues ? 'enum' : 'examples'] = field.itemValues;
  }
  return itemSchema;
}

/** Límites de un objeto o de la raíz. Los que no valen no salen. */
export function buildObjectLimits({ minProperties, maxProperties, extraProperties, propertyNames }: ObjectLimits): JsgSchema {
  const nameSchema: JsgSchema = {
    ...(isValidCount(propertyNames?.minLength) && { minLength: propertyNames?.minLength }),
    ...(isValidCount(propertyNames?.maxLength) && { maxLength: propertyNames?.maxLength }),
    ...(propertyNames?.pattern && { pattern: propertyNames.pattern }),
  };
  return {
    ...(isValidCount(minProperties) && { minProperties }),
    ...(isValidCount(maxProperties) && { maxProperties }),
    ...(extraProperties && { additionalProperties: buildExtraSchema(extraProperties) }),
    ...(Object.keys(nameSchema).length > 0 && { propertyNames: nameSchema }),
  };
}

function applyConstraints(fieldSchema: JsgSchema, field: JsgField): void {
  if ((field.type === 'string' || field.type === 'number' || field.type === 'integer') && field.enumValues?.length) {
    fieldSchema.enum = field.enumValues;
  }

  if (field.type === 'string') {
    if (isValidCount(field.minLength)) fieldSchema.minLength = field.minLength;
    if (isValidCount(field.maxLength)) fieldSchema.maxLength = field.maxLength;
    if (hasValue(field.pattern)) fieldSchema.pattern = field.pattern;
    if (hasValue(field.format)) fieldSchema.format = field.format;
  }

  if (field.type === 'number' || field.type === 'integer') {
    if (hasValue(field.minimum)) fieldSchema.minimum = field.minimum;
    if (hasValue(field.maximum)) fieldSchema.maximum = field.maximum;
    if (hasValue(field.exclusiveMinimum)) fieldSchema.exclusiveMinimum = field.exclusiveMinimum;
    if (hasValue(field.exclusiveMaximum)) fieldSchema.exclusiveMaximum = field.exclusiveMaximum;
    if (hasValue(field.multipleOf) && field.multipleOf > 0) fieldSchema.multipleOf = field.multipleOf;
  }

  if (field.type === 'array') {
    if (isValidCount(field.minItems)) fieldSchema.minItems = field.minItems;
    if (isValidCount(field.maxItems)) fieldSchema.maxItems = field.maxItems;
    if (field.uniqueItems) fieldSchema.uniqueItems = true;
  }
}

/** Datos informativos, que no cambian qué valores son válidos. */
function applyAnnotations(fieldSchema: JsgSchema, field: JsgField): void {
  const title = field.title?.trim();
  const description = field.description.trim();
  if (title) fieldSchema.title = title;
  if (description) fieldSchema.description = description;
  if (field.default !== undefined) fieldSchema.default = field.default;
  if (field.examples?.length) fieldSchema.examples = field.examples;
  if (field.deprecated) fieldSchema.deprecated = true;
  if (field.readOnly) fieldSchema.readOnly = true;
  if (field.writeOnly) fieldSchema.writeOnly = true;
  if (field.isIdentifier) fieldSchema['x-identifier'] = true;
}

/** Indica si una restricción tiene valor (un 0 cuenta como valor). */
function hasValue<T>(value: T | null | undefined): value is T {
  return value !== undefined && value !== null && value !== '';
}
