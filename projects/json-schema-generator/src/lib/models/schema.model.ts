import { JsgValue } from './rule.model';
import { JsgUiValues } from './ui-property.model';

/** Palabras clave de JSON Schema con sus valores, sin interpretar. */
export type JsgKeywords = Record<string, unknown>;

/** Nodo de un JSON Schema 2020-12 generado. Solo se incluyen las palabras clave que se usan. */
export interface JsgSchema {
  /** Solo en la raíz: identifica el draft. */
  $schema?: string;
  /** Usa el esquema de otro sitio, como `#/$defs/direccion`. */
  $ref?: string;
  /** Solo en la raíz: definiciones reutilizables, por nombre. */
  $defs?: Record<string, JsgSchema | boolean>;
  /** Nota para quien lee el esquema; no afecta a la validación. */
  $comment?: string;
  /** Falta en un campo de varios tipos. Tipo JSON: 'object', 'array', 'string', 'number', 'integer' o 'boolean'. */
  type?: string;
  /** Nombre legible del campo. */
  title?: string;
  /** Descripción legible del campo. */
  description?: string;
  /** Valor por defecto. */
  default?: unknown;
  /** Valores de ejemplo. */
  examples?: unknown[];
  /** Marcas informativas. */
  deprecated?: boolean;
  readOnly?: boolean;
  writeOnly?: boolean;
  /** Lista cerrada de valores permitidos. */
  enum?: JsgValue[];
  /** Único valor permitido. */
  const?: JsgValue;
  /** Propiedades de un objeto, indexadas por nombre. En una regla, `false` prohíbe la propiedad. */
  properties?: Record<string, JsgSchema | boolean>;
  /** Nombres de las propiedades obligatorias de un objeto. */
  required?: string[];
  /** Esquema de los elementos de un array. */
  items?: JsgSchema | boolean;
  /** Esquema de los primeros elementos de un array, cada uno en su posición. `items` es el de los siguientes. */
  prefixItems?: (JsgSchema | boolean)[];
  /** Restricciones de array. */
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  /** Restricciones de object. */
  minProperties?: number;
  maxProperties?: number;
  /** Propiedades no definidas: `false` las prohíbe, y un esquema dice cómo tienen que ser. */
  additionalProperties?: JsgSchema | boolean;
  /** Esquema que tienen que cumplir los nombres de las propiedades. */
  propertyNames?: JsgSchema | boolean;
  /** Restricciones de string. */
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: string;
  /** Restricciones de number e integer. */
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  multipleOf?: number;
  /** Reglas condicionales de un objeto, o partes de una combinación: tienen que cumplirse todas. */
  allOf?: JsgSchema[];
  /** Alternativas: tiene que cumplirse al menos una. */
  anyOf?: JsgSchema[];
  /** Alternativas (tipos de un campo, o una regla): tiene que cumplirse exactamente una. */
  oneOf?: (JsgSchema | boolean)[];
  /** Condición de una regla. */
  if?: JsgSchema;
  /** Lo que se exige si se cumple la condición. */
  then?: JsgSchema;
  /** Lo que se exige si no se cumple. */
  else?: JsgSchema;
  /** Niega un esquema. */
  not?: JsgSchema;
  /** Propiedades personalizadas: no son parte de JSON Schema ni afectan a la validación. */
  'x-ui'?: JsgUiValues;
  /** El campo identifica a su elemento dentro de un array. Tampoco es parte de JSON Schema. */
  'x-identifier'?: boolean;
}
