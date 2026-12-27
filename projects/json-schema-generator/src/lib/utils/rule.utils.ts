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
        onlyAllowedIds: [],
        comment: '',
      };
}

export function isGroupRule(rule: JsgRule): rule is JsgGroupRule {
  return rule.kind === 'anyOf' || rule.kind === 'oneOf';
}

/** Una condición solo compara textos, números y booleanos. */
export function canBeCondition(field: JsgField): boolean {
  return ['string', 'number', 'integer', 'boolean'].includes(field.type);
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
  if (!canBeCondition(conditionField)) {
    return { message: `«${conditionField.name}» ya no es un texto, un número ni un booleano`, isIncomplete: false };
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
  if (requiredFields.length + forbiddenFields.length + onlyAllowedFields.length === 0) {
    return { message: 'elige al menos una propiedad en uno de los efectos', isIncomplete: true };
  }
  const contradictoryField = forbiddenFields.find((field) => rule.requiredIds.includes(field.id));
  if (contradictoryField) {
    return { message: `«${contradictoryField.name}» no puede ser obligatoria y prohibida a la vez`, isIncomplete: false };
  }
  const alwaysForbiddenField = forbiddenFields.find((field) => rule.onlyAllowedIds?.includes(field.id));
  if (alwaysForbiddenField) {
    return { message: `«${alwaysForbiddenField.name}» no puede estar permitida y prohibida a la vez`, isIncomplete: false };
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
  const { requiredIds, forbiddenIds, onlyAllowedIds } = rule as JsgConditionRule;
  return {
    ...rule,
    requiredIds: withoutField(requiredIds),
    forbiddenIds: withoutField(forbiddenIds),
    onlyAllowedIds: onlyAllowedIds && withoutField(onlyAllowedIds),
  };
}

/** Propiedades a las que afecta una regla. */
function getEffectIds(rule: JsgRule): string[] {
  return isGroupRule(rule) ? rule.fieldIds : [...rule.requiredIds, ...rule.forbiddenIds, ...(rule.onlyAllowedIds ?? [])];
}

/** Resume una regla en una línea, aunque esté a medias: su tipo y las propiedades a las que afecta. */
export function describeRule(rule: JsgRule, fields: JsgField[]): string {
  const findNames = (fieldIds: string[]) =>
    fields.filter((field) => fieldIds.includes(field.id)).map((field) => field.name || '(sin nombre)');
  if (isGroupRule(rule)) {
    const kindLabel = rule.kind === 'anyOf' ? 'Al menos una obligatoria' : 'Exactamente una obligatoria';
    return `${kindLabel}: ${findNames(rule.fieldIds).join(', ') || '…'}`;
  }
  const [conditionName = '…'] = rule.fieldId === null ? [] : findNames([rule.fieldId]);
  const condition = `Si ${conditionName} ${OPERATOR_LABELS[rule.operator]} ${rule.values.join(', ') || '…'}`;
  const effects = [
    { label: 'obligatoria', names: findNames(rule.requiredIds) },
    { label: 'prohibida', names: findNames(rule.forbiddenIds) },
    { label: 'solo permitida', names: findNames(rule.onlyAllowedIds ?? []) },
  ]
    .filter(({ names }) => names.length > 0)
    .map(({ label, names }) => `${names.length > 1 ? label.replace(/a$/, 'as') : label}: ${names.join(', ')}`);
  return `${condition}, ${effects.join('; ') || '…'}`;
}

/** Resume cómo quedan las propiedades de una regla correcta, se cumpla o no su condición. */
export function describeOutcomes(rule: JsgConditionRule, fields: JsgField[]): RuleOutcome[] {
  if (findRuleProblem(rule, fields)) {
    return [];
  }
  const effectIds = getEffectIds(rule);
  return fields
    .filter((field) => effectIds.includes(field.id))
    .map((field) => {
      const usualState = field.required ? 'obligatoria' : 'opcional';
      const allowedState = rule.requiredIds.includes(field.id) ? 'obligatoria' : usualState;
      return {
        name: field.name,
        whenMet: rule.forbiddenIds.includes(field.id) ? 'prohibida' : allowedState,
        whenNotMet: rule.onlyAllowedIds?.includes(field.id) ? 'prohibida' : usualState,
      };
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
