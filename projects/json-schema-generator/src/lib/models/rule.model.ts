/** Valor de un texto, un número o un booleano. */
export type JsgValue = string | number | boolean;

/**
 * Cómo se comprueba la propiedad de la condición: comparándola con los valores de la regla, o solo si está puesta
 * (`hasValue`) o no (`hasNoValue`), sea del tipo que sea.
 */
export type JsgRuleOperator = 'is' | 'isNot' | 'isOneOf' | 'isNotOneOf' | 'hasValue' | 'hasNoValue';

/** Regla entre las propiedades de un objeto. */
export type JsgRule = JsgConditionRule | JsgGroupRule;

/** Tipo de una regla: según el valor de otra propiedad, al menos una de varias, o exactamente una. */
export type JsgRuleKind = 'condition' | JsgGroupRuleKind;

/** Cuántas propiedades del grupo tiene que haber: al menos una (`anyOf`) o exactamente una (`oneOf`). */
export type JsgGroupRuleKind = 'anyOf' | 'oneOf';

/**
 * Regla condicional de un objeto: si una de sus propiedades cumple la condición, otras pasan a ser
 * obligatorias o quedan prohibidas. También puede decir qué pasa si no la cumple. Cada regla es un elemento de `allOf`.
 */
export interface JsgConditionRule {
  /** Se puede omitir: es el tipo por defecto. */
  kind?: 'condition';
  /** Identificador interno, único entre las reglas de su objeto. No aparece en el esquema. */
  id: string;
  /** `id` de la propiedad que se comprueba, o null si aún no se ha elegido. */
  fieldId: string | null;
  /** Comparación. */
  operator: JsgRuleOperator;
  /** Valores con los que se compara: uno con `is` e `isNot`, uno o más con `isOneOf` e `isNotOneOf`, y ninguno con los demás. */
  values: JsgValue[];
  /** `id` de las propiedades que son obligatorias si se cumple la condición. */
  requiredIds: string[];
  /** `id` de las propiedades que están prohibidas si se cumple. */
  forbiddenIds: string[];
  /** `id` de las propiedades que son obligatorias si no se cumple. */
  elseRequiredIds?: string[];
  /** `id` de las propiedades que están prohibidas si no se cumple: solo se permiten cuando se cumple. */
  onlyAllowedIds?: string[];
  /** Nota que se copia a `$comment`. */
  comment: string;
}

/** Regla que exige al menos una de varias propiedades, o exactamente una. */
export interface JsgGroupRule {
  /** Palabra clave con la que se genera. */
  kind: JsgGroupRuleKind;
  /** Identificador interno, único entre las reglas de su objeto. No aparece en el esquema. */
  id: string;
  /** `id` de las propiedades entre las que se elige. */
  fieldIds: string[];
  /** Nota que se copia a `$comment`. */
  comment: string;
}

/** Motivo por el que una regla no sale en el esquema. */
export interface JsgRuleProblem {
  /** Explicación para el usuario. */
  message: string;
  /** True si solo está a medio rellenar; false si algo que usaba ha cambiado o se contradice. */
  isIncomplete: boolean;
}
