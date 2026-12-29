import { JsgField } from '../models/field.model';
import {
  JsgConditionRule,
  JsgGroupRule,
  JsgRule,
  JsgRuleKind,
  JsgRuleOperator,
  JsgRuleProblem,
  JsgValue,
} from '../models/rule.model';
import { RuleOutcome } from '../models/rule-view.model';
import { createId } from './id.utils';

/** Texto de cada comparación. */
export const OPERATOR_LABELS: Record<JsgRuleOperator, string> = {
  is: 'es',
  isNot: 'no es',
  isOneOf: 'es uno de',
  isNotOneOf: 'no es uno de',
  hasValue: 'tiene valor',
  hasNoValue: 'no tiene valor',
};

/** Crea una regla vacía. */
export function createRule(kind: JsgRuleKind): JsgRule {
  return kind !== 'condition'
    ? { kind, id: createId(), fieldIds: [], comment: '' }
    : {
        id: createId(),
        fieldId: null,
        operator: 'is',
        values: [],
        requiredIds: [],
        forbiddenIds: [],
        elseRequiredIds: [],
        onlyAllowedIds: [],
        comment: '',
      };
}

export function isGroupRule(rule: JsgRule): rule is JsgGroupRule {
  return rule.kind === 'anyOf' || rule.kind === 'oneOf';
}

/** Solo se comparan con un valor los textos, los números y los booleanos. De las demás, solo se mira si tienen valor. */
export function canCompareValue(field: JsgField): boolean {
  return ['string', 'number', 'integer', 'boolean'].includes(field.type);
}

/** Indica si la condición compara con algún valor, o solo mira si la propiedad está puesta. */
export function needsValues(operator: JsgRuleOperator): boolean {
  return operator !== 'hasValue' && operator !== 'hasNoValue';
}

/** Comparaciones que admite una propiedad, o todas si aún no se ha elegido. */
export function getOperators(field: JsgField | undefined): JsgRuleOperator[] {
  const operators = Object.keys(OPERATOR_LABELS) as JsgRuleOperator[];
  return field && !canCompareValue(field) ? operators.filter((operator) => !needsValues(operator)) : operators;
}

export function acceptsManyValues(operator: JsgRuleOperator): boolean {
  return operator === 'isOneOf' || operator === 'isNotOneOf';
}

/** Valores que puede tener una propiedad, o null si admite cualquiera de su tipo. */
export function getPossibleValues(field: JsgField): JsgValue[] | null {
  if (field.type === 'boolean') {
    return [true, false];
  }
  return field.enumValues?.length ? field.enumValues : null;
}

/** Motivo por el que la regla no puede salir en el esquema, o null si es correcta. */
export function findRuleProblem(rule: JsgRule, fields: JsgField[]): JsgRuleProblem | null {
  return isGroupRule(rule) ? findGroupProblem(rule, fields) : findConditionProblem(rule, fields);
}

function findGroupProblem(rule: JsgGroupRule, fields: JsgField[]): JsgRuleProblem | null {
  const ruleFields = fields.filter((field) => rule.fieldIds.includes(field.id));
  if (ruleFields.length < 2) {
    return { message: 'elige al menos dos propiedades', isIncomplete: true };
  }
  const alwaysRequiredField = ruleFields.find((field) => field.required);
  if (alwaysRequiredField) {
    return {
      message:
        `«${alwaysRequiredField.name}» está marcada como requerida, así que ` +
        (rule.kind === 'anyOf' ? 'la regla se cumpliría siempre' : 'las demás no se podrían poner nunca'),
      isIncomplete: false,
    };
  }
  return null;
}

function findConditionProblem(rule: JsgConditionRule, fields: JsgField[]): JsgRuleProblem | null {
  if (rule.fieldId === null) {
    return { message: 'elige la propiedad de la condición', isIncomplete: true };
  }
  const conditionField = fields.find((field) => field.id === rule.fieldId);
  if (!conditionField) {
    return { message: 'la propiedad de la condición ya no existe', isIncomplete: false };
  }
  if (!needsValues(rule.operator)) {
    return findEffectProblem(rule, fields);
  }
  if (!canCompareValue(conditionField)) {
    return {
      message: `«${conditionField.name}» no es un texto, un número ni un booleano: elige «${OPERATOR_LABELS.hasValue}»`,
      isIncomplete: false,
    };
  }
  if (rule.values.length === 0) {
    return { message: 'falta el valor de la condición', isIncomplete: true };
  }
  const wrongValue = rule.values.find((value) => !admitsValue(conditionField, value));
  if (wrongValue !== undefined) {
    return { message: `«${conditionField.name}» no admite el valor «${wrongValue}»`, isIncomplete: false };
  }
  return findEffectProblem(rule, fields);
}

function findEffectProblem(rule: JsgConditionRule, fields: JsgField[]): JsgRuleProblem | null {
  const requiredFields = fields.filter((field) => rule.requiredIds.includes(field.id));
  const forbiddenFields = fields.filter((field) => rule.forbiddenIds.includes(field.id));
  const onlyAllowedFields = fields.filter((field) => rule.onlyAllowedIds?.includes(field.id));
  const elseRequiredFields = fields.filter((field) => rule.elseRequiredIds?.includes(field.id));
  if (requiredFields.length + forbiddenFields.length + elseRequiredFields.length + onlyAllowedFields.length === 0) {
    return { message: 'elige al menos una propiedad en uno de los efectos', isIncomplete: true };
  }
  const contradictoryField =
    forbiddenFields.find((field) => requiredFields.includes(field)) ??
    onlyAllowedFields.find((field) => elseRequiredFields.includes(field));
  if (contradictoryField) {
    return { message: `«${contradictoryField.name}» no puede ser obligatoria y prohibida en el mismo caso`, isIncomplete: false };
  }
  const alwaysForbiddenField = forbiddenFields.find((field) => rule.onlyAllowedIds?.includes(field.id));
  if (alwaysForbiddenField) {
    return { message: `«${alwaysForbiddenField.name}» está prohibida en los dos casos, así que no se podría poner nunca`, isIncomplete: false };
  }
  const alwaysRequiredField = [...forbiddenFields, ...onlyAllowedFields].find((field) => field.required);
  if (alwaysRequiredField) {
    return {
      message: `«${alwaysRequiredField.name}» está marcada como requerida, así que no se puede prohibir`,
      isIncomplete: false,
    };
  }
  return null;
}

function admitsValue(field: JsgField, value: JsgValue): boolean {
  const possibleValues = getPossibleValues(field);
  if (possibleValues) {
    return possibleValues.includes(value);
  }
  if (field.type === 'string') {
    return typeof value === 'string';
  }
  return field.type === 'integer' ? Number.isInteger(value) : typeof value === 'number';
}

/**
 * Quita de las reglas una propiedad eliminada. Una regla que se queda sin efecto desaparece; si la propiedad
 * era la de la condición, la regla se conserva para que el usuario elija otra.
 */
export function removeFieldFromRules(rules: JsgRule[], fieldId: string): JsgRule[] {
  return rules
    .filter((rule) => {
      const effectIds = getEffectIds(rule);
      return effectIds.length === 0 || effectIds.some((effectId) => effectId !== fieldId);
    })
    .map((rule) => removeFieldFromEffects(rule, fieldId));
}

/** Quita una propiedad de los efectos de una regla. No toca la de la condición. */
export function removeFieldFromEffects<Rule extends JsgRule>(rule: Rule, fieldId: string): Rule {
  const withoutField = (fieldIds: string[]) => fieldIds.filter((otherId) => otherId !== fieldId);
  if (isGroupRule(rule)) {
    return { ...rule, fieldIds: withoutField(rule.fieldIds) };
  }
  const { requiredIds, forbiddenIds, elseRequiredIds, onlyAllowedIds } = rule as JsgConditionRule;
  return {
    ...rule,
    requiredIds: withoutField(requiredIds),
    forbiddenIds: withoutField(forbiddenIds),
    elseRequiredIds: elseRequiredIds && withoutField(elseRequiredIds),
    onlyAllowedIds: onlyAllowedIds && withoutField(onlyAllowedIds),
  };
}

/** Propiedades a las que afecta una regla. */
function getEffectIds(rule: JsgRule): string[] {
  if (isGroupRule(rule)) {
    return rule.fieldIds;
  }
  const { requiredIds, forbiddenIds, elseRequiredIds = [], onlyAllowedIds = [] } = rule;
  return [...requiredIds, ...forbiddenIds, ...elseRequiredIds, ...onlyAllowedIds];
}

/** Resume una regla en una línea, aunque esté a medias: su tipo y las propiedades a las que afecta. */
export function describeRule(rule: JsgRule, fields: JsgField[]): string {
  const findNames = (fieldIds: string[]) =>
    fields.filter((field) => fieldIds.includes(field.id)).map((field) => field.name || '(sin nombre)');
  if (isGroupRule(rule)) {
    const kindLabel = rule.kind === 'anyOf' ? 'Al menos una obligatoria' : 'Exactamente una obligatoria';
    return `${kindLabel}: ${findNames(rule.fieldIds).join(', ') || '…'}`;
  }
  const condition = describeCondition(rule, fields);
  const describeEffects = (requiredIds: string[], forbiddenIds: string[]) =>
    [
      { label: 'obligatoria', names: findNames(requiredIds) },
      { label: 'prohibida', names: findNames(forbiddenIds) },
    ]
      .filter(({ names }) => names.length > 0)
      .map(({ label, names }) => `${names.length > 1 ? `${label}s` : label}: ${names.join(', ')}`)
      .join('; ');
  const effects = describeEffects(rule.requiredIds, rule.forbiddenIds);
  const otherEffects = describeEffects(rule.elseRequiredIds ?? [], rule.onlyAllowedIds ?? []);
  return [condition, effects || (otherEffects ? '' : '…')].filter(Boolean).join(', ') + (otherEffects && `; si no, ${otherEffects}`);
}

function describeCondition(rule: JsgConditionRule, fields: JsgField[]): string {
  const conditionField = fields.find((field) => field.id === rule.fieldId);
  const conditionName = conditionField ? conditionField.name || '(sin nombre)' : '…';
  const condition = `Si ${conditionName} ${OPERATOR_LABELS[rule.operator]}`;
  return needsValues(rule.operator) ? `${condition} ${rule.values.join(', ') || '…'}` : condition;
}

/**
 * Resume cómo quedan las propiedades de una regla correcta, se cumpla o no su condición. `siblings` son todas las
 * del objeto, si solo se quieren algunas.
 */
export function describeOutcomes(rule: JsgConditionRule, fields: JsgField[], siblings = fields): RuleOutcome[] {
  if (findRuleProblem(rule, siblings)) {
    return [];
  }
  const effectIds = getEffectIds(rule);
  return fields
    .filter((field) => effectIds.includes(field.id))
    .map((field) => {
      const usualState = field.required ? 'obligatoria' : 'opcional';
      const describeState = (requiredIds: string[] = [], forbiddenIds: string[] = []) =>
        forbiddenIds.includes(field.id) ? 'prohibida' : requiredIds.includes(field.id) ? 'obligatoria' : usualState;
      return {
        name: field.name,
        whenMet: describeState(rule.requiredIds, rule.forbiddenIds),
        whenNotMet: describeState(rule.elseRequiredIds, rule.onlyAllowedIds),
      };
    });
}

/**
 * Explica cómo afectan a una propiedad las reglas de su objeto, con una frase por regla. Las que no salen en el
 * esquema no cuentan, y la propiedad de la condición tampoco: decide, pero no cambia.
 */
export function describeFieldRules(field: JsgField, rules: JsgRule[], fields: JsgField[]): string[] {
  return rules
    .filter((rule) => getEffectIds(rule).includes(field.id) && findRuleProblem(rule, fields) === null)
    .map((rule) => {
      if (isGroupRule(rule)) {
        return describeRule(rule, fields);
      }
      const [{ whenMet, whenNotMet }] = describeOutcomes(rule, [field], fields);
      return `${describeCondition(rule, fields)}, ${whenMet}; si no, ${whenNotMet}`;
    });
}

/** Convierte lo escrito por el usuario en valores del tipo de la propiedad. Descarta lo que no vale y lo repetido. */
export function parseValues(texts: string[], field: Pick<JsgField, 'type'>): (string | number)[] {
  if (field.type !== 'number' && field.type !== 'integer') {
    return [...new Set(texts)];
  }
  const parsedNumbers = texts
    .filter((text) => text.trim() !== '')
    .map((text) => Number(text.replace(',', '.')))
    .filter((parsedNumber) => (field.type === 'integer' ? Number.isInteger(parsedNumber) : Number.isFinite(parsedNumber)));
  return [...new Set(parsedNumbers)];
}
