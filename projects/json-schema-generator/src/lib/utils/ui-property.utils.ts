import { JsgField, JsgFieldType } from '../models/field.model';
import { JsgUiProperty, JsgUiValues } from '../models/ui-property.model';

/** Indica si una propiedad de `x-ui` se puede usar en los campos de un tipo. */
export function appliesToType(property: JsgUiProperty, fieldType: JsgFieldType): boolean {
  return !property.fieldTypes || property.fieldTypes.includes(fieldType);
}

/** Propiedades de `x-ui` que indican que un campo está oculto en el formulario. */
export function listHiddenMarks(properties: JsgUiProperty[]): string[] {
  return properties.filter(({ control, marksHidden }) => control === 'boolean' && marksHidden).map(({ name }) => name);
}

/** Indica si un campo está oculto en el formulario. `hiddenMarks` son las propiedades de `listHiddenMarks`. */
export function isHiddenField(field: JsgField, hiddenMarks: string[]): boolean {
  return hiddenMarks.some((mark) => field.ui?.[mark] === true);
}

/** Un control vacío: sin texto, sin marcar o sin elementos. Un 0 no lo es. */
export function isEmptyValue(value: unknown): boolean {
  return value === undefined || value === null || value === '' || value === false || (Array.isArray(value) && value.length === 0);
}

/**
 * Valores que se ofrecen para una propiedad con `suggestionsFrom`: las claves de esa otra propiedad en los objetos que
 * contienen el campo, y los que ya usan los demás campos (`siblings`), sin repetir.
 */
export function listSuggestions(
  property: JsgUiProperty,
  containerValues: (JsgUiValues | undefined)[],
  siblings: JsgField[],
): string[] {
  const definedNames = containerValues.flatMap((values) => {
    const definitions = values?.[property.suggestionsFrom ?? ''];
    const isObject = typeof definitions === 'object' && definitions !== null && !Array.isArray(definitions);
    return isObject ? Object.keys(definitions as object) : [];
  });
  const usedNames = siblings
    .map((sibling) => sibling.ui?.[property.name])
    .filter((value): value is string => typeof value === 'string' && value !== '');
  return [...new Set([...definedNames, ...usedNames])];
}

/** Cambia un valor, o lo quita si es null. */
export function setUiValue(values: JsgUiValues | undefined, name: string, value: unknown): JsgUiValues | undefined {
  const otherEntries = Object.entries(values ?? {}).filter(([otherName]) => otherName !== name);
  if (value === null) {
    return toValues(otherEntries);
  }
  // Un valor que ya existía conserva su sitio.
  return values && name in values ? { ...values, [name]: value } : toValues([...otherEntries, [name, value]]);
}

/** Quita los valores que la aplicación no permite en un tipo de campo. Los que no conoce se conservan. */
export function keepApplicableValues(
  values: JsgUiValues,
  properties: JsgUiProperty[],
  fieldType: JsgFieldType,
): JsgUiValues | undefined {
  return toValues(
    Object.entries(values).filter(([name]) => {
      const property = properties.find((uiProperty) => uiProperty.name === name);
      return !property || appliesToType(property, fieldType);
    }),
  );
}

function toValues(entries: [string, unknown][]): JsgUiValues | undefined {
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}
