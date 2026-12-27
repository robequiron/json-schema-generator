import { JsgField } from '../models/field.model';
import { JsgRule } from '../models/rule.model';
import { hasRepeatedName } from './field-map.utils';
import { acceptsChildProperties, hasOptions } from './field-tree.utils';
import { findReferenceProblem } from './reference.utils';
import { findRuleProblem } from './rule.utils';

/**
 * Explica lo que hay en el editor y no sale en el esquema: propiedades y definiciones con el nombre repetido,
 * reglas incompletas o que han dejado de valer, y referencias sin definición. Sirve para avisar antes de guardar
 * solo el esquema.
 */
export function findOmissions(fields: JsgField[], rules: JsgRule[] = [], definitions: JsgField[] = []): string[] {
  return [
    ...findObjectOmissions(fields, rules, definitions, 'la raíz'),
    ...findObjectOmissions(definitions, [], definitions, '$defs'),
  ];
}

function findObjectOmissions(fields: JsgField[], rules: JsgRule[], definitions: JsgField[], location: string): string[] {
  const kind = location === '$defs' ? 'definiciones' : 'propiedades';
  const repeatedNames = new Set(fields.filter((field) => hasRepeatedName(field, fields)).map((field) => field.name));
  const ruleProblems = rules.flatMap((rule) => findRuleProblem(rule, fields) ?? []);
  return [
    ...[...repeatedNames].map((name) => `En ${location}, hay varias ${kind} llamadas «${name}»: solo sale la última.`),
    ...ruleProblems.map((problem) => `En ${location}, una regla no sale: ${problem.message}.`),
    ...fields.flatMap((field) => findFieldOmissions(field, definitions)),
  ];
}

function findFieldOmissions(field: JsgField, definitions: JsgField[]): string[] {
  const referenceProblem = findReferenceProblem(field, definitions);
  if (referenceProblem) {
    return [`En «${field.name || field.type}», la referencia no sale: ${referenceProblem.toLowerCase()}.`];
  }
  if (hasOptions(field)) {
    // Las opciones pueden llamarse igual.
    return field.children.flatMap((option) => findFieldOmissions(option, definitions));
  }
  return acceptsChildProperties(field)
    ? findObjectOmissions(field.children, field.rules ?? [], definitions, `«${field.name || field.type}»`)
    : [];
}
