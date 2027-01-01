import { JsgRule } from './rule.model';
import { JsgKeywords, JsgSchema } from './schema.model';
import { JsgUiValues } from './ui-property.model';

/**
 * Tipos de dato que el editor puede asignar a un campo. Con `oneOf` admite varios: cada hijo es uno de ellos. Con
 * `allOf` es una combinación: cada hijo es una de sus partes, y el valor tiene que cumplirlas todas.
 * Con `ref` usa una definición, y con `custom` su esquema se escribe a mano.
 */
export type JsgFieldType =
  | 'string'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'object'
  | 'array'
  | 'oneOf'
  | 'allOf'
  | 'ref'
  | 'custom';

/**
 * Tipos que puede tener cada elemento de un array. Con `oneOf`, cada hijo del array es uno de los que admite. Con
 * `tuple` depende de la posición: el primer hijo es el primer elemento, y así los demás.
 */
export type JsgItemType = Exclude<JsgFieldType, 'array' | 'allOf'> | 'tuple';

/** Qué propiedades sin definir admite un objeto, o qué elementos una lista: ninguno, o solo los de un tipo. */
export type JsgExtraProperties = 'none' | 'string' | 'number' | 'integer' | 'boolean';

/** Límites de los nombres de las propiedades de un objeto. Valen también para las definidas. */
export interface JsgPropertyNames {
  /** Expresión regular que tienen que cumplir. */
  pattern?: string;
  minLength?: number;
  maxLength?: number;
}

/** Nodo del árbol: una propiedad del esquema con sus restricciones. */
export interface JsgField {
  /** Identificador interno, único en todo el árbol. No aparece en el esquema. */
  id: string;
  /** Nombre de la propiedad en el JSON. En una opción o en una parte es opcional y se copia a `title`. */
  name: string;
  /** Tipo JSON Schema del campo. */
  type: JsgFieldType;
  /** Si la propiedad aparece en el array `required` de su objeto padre. */
  required: boolean;
  /** Nombre legible, que se copia a `title`. */
  title?: string;
  /** Texto libre que se copia a `description`. */
  description: string;
  /** Valor por defecto, del tipo del campo. */
  default?: unknown;
  /** Valores de ejemplo, del tipo del campo. */
  examples?: unknown[];
  /** El campo está obsoleto. */
  deprecated?: boolean;
  /** Solo se puede leer. */
  readOnly?: boolean;
  /** Solo se puede escribir, por ejemplo una contraseña. */
  writeOnly?: boolean;
  /** Identifica a su elemento entre los de un array de objetos. Se copia a `x-identifier` y no afecta a la validación. */
  isIdentifier?: boolean;
  /** Solo para string. */
  minLength?: number;
  /** Solo para string. */
  maxLength?: number;
  /** Solo para string: expresión regular. */
  pattern?: string;
  /** Solo para string: formato, por ejemplo `email` o `date`. */
  format?: string;
  /** Solo para number e integer. */
  minimum?: number;
  /** Solo para number e integer. */
  maximum?: number;
  /** Solo para number e integer: tiene que ser mayor que este valor. */
  exclusiveMinimum?: number;
  /** Solo para number e integer: tiene que ser menor que este valor. */
  exclusiveMaximum?: number;
  /** Solo para number e integer: tiene que ser múltiplo de este valor, mayor que 0. */
  multipleOf?: number;
  /** Solo para string, number e integer: lista cerrada de valores permitidos. */
  enumValues?: (string | number)[];
  /** Solo para ref y array de ref: `id` de la definición de este esquema que usa. */
  definitionId?: string;
  /** Lo mismo, si la definición es de otro sitio: su `$ref`, por ejemplo `utils.json#/$defs/icono`. */
  reference?: string;
  /** Solo para custom: el esquema escrito a mano, sin lo que se edita en otras opciones. Si falta, vale cualquier valor. */
  customSchema?: JsgSchema | boolean;
  /** Solo para array: tipo de cada elemento. */
  itemType?: JsgItemType;
  /** Solo para array con elementos string, number o integer: los valores preconfigurados que se ofrecen para cada uno. */
  itemValues?: (string | number)[];
  /** Los elementos solo pueden ser uno de `itemValues` (`enum`). Si falta, son sugerencias (`examples`) y vale cualquiera. */
  onlyItemValues?: boolean;
  /** Solo para array con elementos custom: su esquema, escrito a mano. Si falta, vale cualquier elemento. */
  customItems?: JsgSchema | boolean;
  /** Solo para array. */
  minItems?: number;
  /** Solo para array. */
  maxItems?: number;
  /** Solo para array con elementos `tuple`: los que admite después de los definidos. Si falta, cualquiera. */
  extraItems?: JsgExtraProperties;
  /** Solo para array: no admite elementos repetidos. */
  uniqueItems?: boolean;
  /** Solo para object y array de object. */
  minProperties?: number;
  /** Solo para object y array de object. */
  maxProperties?: number;
  /** Solo para object y array de object: propiedades sin definir que admite. Si falta, cualquiera. */
  extraProperties?: JsgExtraProperties;
  /** Solo para object y array de object: cómo tienen que ser los nombres de las propiedades. Si falta, vale cualquiera. */
  propertyNames?: JsgPropertyNames;
  /**
   * Propiedades hijas: de un objeto, o de los elementos cuando el array es de objetos. Con `oneOf`, sus opciones o las
   * de los elementos, y con `allOf`, sus partes.
   */
  children: JsgField[];
  /** Reglas entre las propiedades hijas. */
  rules?: JsgRule[];
  /** Propiedades personalizadas, que se copian a `x-ui`. No afectan a la validación. */
  ui?: JsgUiValues;
  /** Lo que falta por hacer en el campo. No sale en el esquema: se guarda aparte, con `buildTodos`. */
  todo?: string;
  /** Palabras clave de un esquema cargado que el editor no conoce. Se conservan tal cual. */
  otherKeywords?: JsgKeywords;
  /** Lo mismo, pero de los elementos de un array. */
  itemKeywords?: JsgKeywords;
}
