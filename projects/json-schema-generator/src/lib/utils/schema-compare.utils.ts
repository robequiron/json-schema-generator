import { JsgKeywords, JsgSchema } from '../models/schema.model';

function isPlainObject(value: unknown): value is JsgKeywords {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Indica si dos esquemas dicen lo mismo. No importan el orden de las claves, el de `required` ni el de `allOf`,
 * y un `properties` vacío equivale a que falte.
 */
export function isSameSchema(first: unknown, second: unknown): boolean {
  if (Array.isArray(first) && Array.isArray(second)) {
    return first.length === second.length && first.every((item, index) => isSameSchema(item, second[index]));
  }
  if (!isPlainObject(first) || !isPlainObject(second)) {
    return Object.is(first, second);
  }
  const keywords = new Set([...Object.keys(first), ...Object.keys(second)]);
  return [...keywords].every((keyword) => {
    const [firstValue, secondValue] = [first, second].map((schema) =>
      Object.prototype.hasOwnProperty.call(schema, keyword) ? schema[keyword] : keyword === 'properties' ? {} : undefined,
    );
    return (keyword === 'required' || keyword === 'allOf') && Array.isArray(firstValue) && Array.isArray(secondValue)
      ? hasSameItems(firstValue, secondValue)
      : isSameSchema(firstValue, secondValue);
  });
}

/** Mismos elementos, en cualquier orden. */
function hasSameItems(first: unknown[], second: unknown[]): boolean {
  const pendingItems = [...second];
  return (
    first.length === second.length &&
    first.every((item) => {
      const position = pendingItems.findIndex((pendingItem) => isSameSchema(item, pendingItem));
      return position >= 0 && pendingItems.splice(position, 1).length === 1;
    })
  );
}

/**
 * Escribe un esquema con el estilo de otro del que viene: mismo orden de claves, de `required` y de `allOf`, y sin
 * los `properties` vacíos, el `type` ni el `$schema` de la raíz que el original no tenía. Así, al guardar un fichero
 * solo cambia lo que se ha editado. Un fichero que solo tenía definiciones sí recibe el `type` si se le añaden
 * propiedades.
 */
export function keepOriginalStyle(schema: JsgSchema, original: unknown): JsgSchema {
  if (!isPlainObject(original)) {
    return schema;
  }
  const { $schema, type, ...otherKeywords } = schema;
  const styledRoot = {
    ...('$schema' in original ? { $schema } : {}),
    ...(type !== undefined && ('type' in original || !('properties' in original)) ? { type } : {}),
    ...otherKeywords,
  };
  return applyStyle(styledRoot, original) as JsgSchema;
}

function applyStyle(value: unknown, original: unknown): unknown {
  if (Array.isArray(value) && Array.isArray(original)) {
    return value.map((item, index) => applyStyle(item, original[index]));
  }
  if (!isPlainObject(value) || !isPlainObject(original)) {
    return value;
  }
  const originalKeywords = Object.keys(original).filter((keyword) => keyword in value);
  const newKeywords = Object.keys(value).filter((keyword) => !(keyword in original));
  const styledEntries = [...originalKeywords, ...newKeywords]
    .filter((keyword) => keyword in original || keyword !== 'properties' || !isEmptyObject(value[keyword]))
    .map((keyword) => [keyword, applyKeywordStyle(keyword, value[keyword], original[keyword])]);
  return Object.fromEntries(styledEntries);
}

function applyKeywordStyle(keyword: string, value: unknown, original: unknown): unknown {
  if ((keyword === 'properties' || keyword === '$defs') && isPlainObject(value) && isPlainObject(original)) {
    // El orden de las propiedades y de las definiciones es el del editor: una renombrada sigue en su sitio.
    return Object.fromEntries(Object.entries(value).map(([name, schema]) => [name, applyStyle(schema, original[name])]));
  }
  if ((keyword === 'required' || keyword === 'allOf') && Array.isArray(value) && Array.isArray(original)) {
    return sortLike(value, original);
  }
  return applyStyle(value, original);
}

/** Pone los elementos que ya estaban en su orden original, y los nuevos al final. */
function sortLike(items: unknown[], originalItems: unknown[]): unknown[] {
  const pendingItems = [...items];
  const keptItems = originalItems.flatMap((originalItem) => {
    const position = pendingItems.findIndex((pendingItem) => isSameSchema(pendingItem, originalItem));
    if (position < 0) {
      return [];
    }
    pendingItems.splice(position, 1);
    return [originalItem];
  });
  return [...keptItems, ...pendingItems];
}

function isEmptyObject(value: unknown): boolean {
  return isPlainObject(value) && Object.keys(value).length === 0;
}
