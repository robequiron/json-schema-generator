import { JsgFieldType } from '../models/field.model';
import { ParsedValue } from '../models/parsed-value.model';

/** Tipos cuyo valor puede ser cualquier JSON, porque depende de sus opciones, sus partes o su definición. */
export const ANY_JSON_TYPES: JsgFieldType[] = ['oneOf', 'allOf', 'ref', 'custom'];

/** Texto con el que se edita un valor: los textos tal cual, salvo si el campo admite otros tipos, y lo demás como JSON. */
export function formatValue(value: unknown, type?: JsgFieldType): string {
  if (value === undefined) {
    return '';
  }
  if (typeof value === 'string' && !(type && ANY_JSON_TYPES.includes(type))) {
    return value;
  }
  return JSON.stringify(value, null, 2);
}

/** Convierte un texto en un valor del tipo indicado. Vacío significa que no hay valor. */
export function parseValue(text: string, type: JsgFieldType): ParsedValue {
  if (type === 'string') {
    return text === '' ? { problem: null } : { value: text, problem: null };
  }
  if (text.trim() === '') {
    return { problem: null };
  }
  if (type === 'boolean') {
    return { value: text === 'true', problem: null };
  }
  if (type === 'number' || type === 'integer') {
    const parsedNumber = Number(text.replace(',', '.'));
    const isValid = type === 'integer' ? Number.isInteger(parsedNumber) : Number.isFinite(parsedNumber);
    return isValid
      ? { value: parsedNumber, problem: null }
      : { problem: type === 'integer' ? 'No es un número entero.' : 'No es un número.' };
  }
  return parseJson(text, type);
}

function parseJson(text: string, type: JsgFieldType): ParsedValue {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(text);
  } catch {
    return { problem: 'No es un JSON válido.' };
  }
  if (ANY_JSON_TYPES.includes(type)) {
    return { value: parsedJson, problem: null };
  }
  const isArray = Array.isArray(parsedJson);
  if (type === 'array') {
    return isArray ? { value: parsedJson, problem: null } : { problem: 'Tiene que ser una lista JSON, entre corchetes.' };
  }
  return typeof parsedJson === 'object' && parsedJson !== null && !isArray
    ? { value: parsedJson, problem: null }
    : { problem: 'Tiene que ser un objeto JSON, entre llaves.' };
}

/** Convierte un texto en un esquema escrito a mano: un objeto, `true` o `false`. */
export function parseCustomSchema(text: string): ParsedValue {
  const { value, problem } = parseValue(text, 'custom');
  const isSchema = typeof value === 'boolean' || (typeof value === 'object' && value !== null && !Array.isArray(value));
  return problem || value === undefined || isSchema
    ? { value, problem }
    : { problem: 'Tiene que ser un objeto JSON, true o false.' };
}

/** Una cantidad (longitud, elementos, propiedades) no puede ser negativa ni tener decimales. */
export function isValidCount(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}
