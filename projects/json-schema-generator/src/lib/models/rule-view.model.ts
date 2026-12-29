import { JsgField } from './field.model';
import { JsgConditionRule, JsgGroupRule, JsgRule, JsgRuleKind, JsgRuleOperator, JsgRuleProblem, JsgValue } from './rule.model';

/** Opción de un desplegable de propiedades. */
export interface FieldOption {
  /** Nombre de la propiedad. */
  label: string;
  /** `id` de la propiedad. */
  value: string;
}

/** Opción del desplegable de tipos de regla. */
export interface RuleKindOption {
  /** Texto del tipo. */
  label: string;
  /** Tipo. */
  value: JsgRuleKind;
}

/** Opción del desplegable de comparaciones. */
export interface OperatorOption {
  /** Texto de la comparación. */
  label: string;
  /** Comparación. */
  value: JsgRuleOperator;
}

/** Opción de un desplegable de valores. */
export interface ValueOption {
  /** Texto del valor. */
  label: string;
  /** Valor. */
  value: JsgValue;
}

/** Efecto de una regla condicional, con los textos de su desplegable. */
export interface RuleEffect {
  /** Dónde se guardan las propiedades elegidas. */
  key: 'requiredIds' | 'forbiddenIds' | 'elseRequiredIds' | 'onlyAllowedIds';
  /** Título. */
  label: string;
  /** Explicación. */
  hint: string;
  /** Nombre para lectores de pantalla, que no ven en qué grupo está. */
  ariaLabel: string;
}

/** Efectos que se aplican en el mismo caso: si se cumple la condición, o si no. */
export interface RuleEffectGroup {
  title: string;
  effects: RuleEffect[];
}

/** Cómo queda una propiedad según se cumpla o no la condición de una regla. */
export interface RuleOutcome {
  /** Nombre de la propiedad. */
  name: string;
  /** Cómo queda si se cumple. */
  whenMet: string;
  /** Cómo queda si no se cumple. */
  whenNotMet: string;
}

/** Regla con todo lo que necesita la plantilla para editarla. */
export interface RuleView {
  /** Regla que se edita. */
  rule: JsgRule;
  /** Lo que hace la regla, en una línea. Es lo que se ve contraída. */
  summary: string;
  /** La misma regla si es condicional; si no, null. */
  conditionRule: JsgConditionRule | null;
  /** La misma regla si es de «al menos una» o «exactamente una»; si no, null. */
  groupRule: JsgGroupRule | null;
  /** Propiedad de la condición, si se ha elegido y existe. */
  conditionField: JsgField | undefined;
  /** Comparaciones que admite la propiedad de la condición. */
  operatorOptions: OperatorOption[];
  /** La comparación necesita algún valor. */
  needsValues: boolean;
  /** La comparación admite varios valores. */
  acceptsManyValues: boolean;
  /** Valor cuando solo se admite uno. Null si no hay: con undefined, el campo numérico borraría un «-» a medio escribir. */
  singleValue: JsgValue | null;
  /** Valores posibles, o null si se escriben a mano. */
  valueOptions: ValueOption[] | null;
  /** Propiedades que la regla puede exigir o prohibir: todas menos la de la condición. */
  effectOptions: FieldOption[];
  /** Resumen de lo que hace la regla, propiedad a propiedad. Vacío si no sale en el esquema. */
  outcomes: RuleOutcome[];
  /** Motivo por el que no sale en el esquema, o null si es correcta. */
  problem: JsgRuleProblem | null;
}

/** Objeto cuyas reglas se están editando. */
export interface RuleScope {
  /** `id` del objeto, o null si es el esquema completo. */
  parentId: string | null;
  /** Propiedades del objeto. */
  fields: JsgField[];
  /** Las mismas, para los desplegables. */
  fieldOptions: FieldOption[];
  /** Reglas del objeto. */
  ruleViews: RuleView[];
}
