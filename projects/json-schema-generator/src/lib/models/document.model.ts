import { JsgField } from './field.model';
import { JsgRule } from './rule.model';
import { JsgKeywords } from './schema.model';
import { JsgUiValues } from './ui-property.model';

/** Un JSON Schema convertido en lo que edita el generador. */
export interface JsgDocument {
  /** Propiedades de la raíz. */
  fields: JsgField[];
  /** Reglas entre las propiedades de la raíz. */
  rules: JsgRule[];
  /** `x-ui` de la raíz. */
  ui: JsgUiValues;
  /** Definiciones reutilizables (`$defs`): el nombre de cada campo es el de su definición. */
  definitions: JsgField[];
  /** Palabras clave de la raíz que el editor no conoce, como `$id`. */
  rootKeywords: JsgKeywords;
  /** Lo que falta por hacer en el esquema en general. Lo de cada campo está en él. Tampoco sale en el esquema. */
  todo?: string;
}
