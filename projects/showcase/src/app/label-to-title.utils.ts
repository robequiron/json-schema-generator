import { JsgDocument, JsgField } from '@robequiron/json-schema-generator';

/** Palabras clave que contienen un esquema o una lista de esquemas. */
const SCHEMA_KEYWORDS = [
  'items', 'prefixItems', 'contains', 'additionalProperties', 'propertyNames', 'unevaluatedItems', 'unevaluatedProperties',
  'oneOf', 'anyOf', 'allOf', 'not', 'if', 'then', 'else',
];
/** Palabras clave que contienen un esquema por cada nombre. */
const SCHEMA_MAP_KEYWORDS = ['properties', 'patternProperties', 'dependentSchemas', '$defs', 'definitions'];

/**
 * Pasa cada etiqueta de `x-ui` (`label`) al título. Las dos son el nombre que se ve en el formulario, y Widget Generator
 * usa antes la etiqueta: por eso, si hay las dos, se queda su texto.
 */
export function moveLabelsToTitles(document: JsgDocument): JsgDocument {
  const { label, ui } = takeLabel(document.ui);
  const rootKeywords = convertSchema(document.rootKeywords);
  return {
    ...document,
    fields: document.fields.map(convertField),
    definitions: document.definitions.map(convertField),
    ui,
    rootKeywords: label === undefined ? rootKeywords : { ...rootKeywords, title: label },
  };
}

function convertField(field: JsgField): JsgField {
  const convertedField: JsgField = { ...field, children: field.children.map(convertField) };
  // El título de una opción, de una parte de una combinación o de un elemento con posición es su nombre.
  if (field.type === 'oneOf' || field.type === 'allOf' || (field.type === 'array' && field.itemType === 'tuple')) {
    convertedField.children = field.children.map((option) => {
      const { title, ...convertedOption } = convertField(option);
      const hasLabel = takeLabel(option.ui ?? {}).label !== undefined;
      return hasLabel && title ? { ...convertedOption, name: title } : { ...convertedOption, ...(title && { title }) };
    });
  }
  if (field.ui) {
    const { label, ui } = takeLabel(field.ui);
    if (label !== undefined) {
      convertedField.title = label;
      convertedField.ui = ui;
      if (Object.keys(ui).length === 0) {
        delete convertedField.ui;
      }
    }
  }
  // Lo que se conserva sin editar también puede tener etiquetas.
  if (field.otherKeywords) convertedField.otherKeywords = convertSchema(field.otherKeywords);
  if (field.itemKeywords) convertedField.itemKeywords = convertSchema(field.itemKeywords);
  if (field.customSchema) convertedField.customSchema = convertSchema(field.customSchema);
  if (field.customItems) convertedField.customItems = convertSchema(field.customItems);
  return convertedField;
}

/** Convierte un esquema en JSON. No entra en los datos, como `default` o `enum`, aunque se parezcan a un esquema. */
function convertSchema<Schema>(schema: Schema): Schema {
  if (Array.isArray(schema)) {
    return schema.map(convertSchema) as unknown as Schema;
  }
  if (!isRecord(schema)) {
    return schema;
  }
  const convertedSchema: Record<string, unknown> = { ...schema };
  for (const [keyword, value] of Object.entries(schema)) {
    if (SCHEMA_KEYWORDS.includes(keyword)) {
      convertedSchema[keyword] = convertSchema(value);
    } else if (SCHEMA_MAP_KEYWORDS.includes(keyword) && isRecord(value)) {
      convertedSchema[keyword] = Object.fromEntries(
        Object.entries(value).map(([name, childSchema]) => [name, convertSchema(childSchema)]),
      );
    }
  }
  if (isRecord(schema['x-ui'])) {
    const { label, ui } = takeLabel(schema['x-ui']);
    if (label !== undefined) {
      convertedSchema['title'] = label;
      convertedSchema['x-ui'] = ui;
      if (Object.keys(ui).length === 0) {
        delete convertedSchema['x-ui'];
      }
    }
  }
  return convertedSchema as Schema;
}

/** Separa la etiqueta del resto de valores. Una vacía, o que no es un texto, se deja donde está. */
function takeLabel(values: Record<string, unknown>): { label?: string; ui: Record<string, unknown> } {
  const { label, ...ui } = values;
  return typeof label === 'string' && label.trim() !== '' ? { label, ui } : { ui: values };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
