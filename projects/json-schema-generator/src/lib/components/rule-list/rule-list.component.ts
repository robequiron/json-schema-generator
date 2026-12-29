import { Component } from '@angular/core';
import { Observable, combineLatest } from 'rxjs';
import { map } from 'rxjs/operators';

import { JsgField } from '../../models/field.model';
import {
  FieldOption,
  RuleEffect,
  RuleEffectGroup,
  RuleKindOption,
  RuleScope,
  RuleView,
} from '../../models/rule-view.model';
import { JsgConditionRule, JsgGroupRule, JsgRule, JsgRuleKind, JsgRuleOperator, JsgValue } from '../../models/rule.model';
import { SchemaStoreService } from '../../services/schema-store.service';
import { acceptsChildProperties } from '../../utils/field-tree.utils';
import {
  OPERATOR_LABELS,
  acceptsManyValues,
  createRule,
  describeOutcomes,
  describeRule,
  findRuleProblem,
  getOperators,
  getPossibleValues,
  isGroupRule,
  needsValues,
  parseValues,
  removeFieldFromEffects,
} from '../../utils/rule.utils';

/** Reglas del objeto seleccionado o, si no hay ninguna propiedad seleccionada, del esquema completo. */
@Component({
  selector: 'jsg-rule-list',
  templateUrl: './rule-list.component.html',
  styleUrls: ['./rule-list.component.scss'],
})
export class RuleListComponent {
  // 3. Variables públicas
  /** Objeto cuyas reglas se editan, o null si lo seleccionado no tiene propiedades. */
  readonly scope$: Observable<RuleScope | null>;
  readonly kindOptions: RuleKindOption[] = [
    { label: 'Según el valor de otra propiedad', value: 'condition' },
    { label: 'Al menos una obligatoria (anyOf)', value: 'anyOf' },
    { label: 'Exactamente una obligatoria (oneOf)', value: 'oneOf' },
  ];
  readonly effectGroups: RuleEffectGroup[] = [
    {
      title: 'Entonces, si se cumple:',
      effects: [
        { key: 'requiredIds', label: 'Obligatorias', hint: 'Hay que ponerlas.', ariaLabel: 'Obligatorias si se cumple' },
        { key: 'forbiddenIds', label: 'Prohibidas', hint: 'No se pueden poner.', ariaLabel: 'Prohibidas si se cumple' },
      ],
    },
    {
      title: 'Si no se cumple:',
      effects: [
        { key: 'elseRequiredIds', label: 'Obligatorias', hint: 'Hay que ponerlas.', ariaLabel: 'Obligatorias si no se cumple' },
        {
          key: 'onlyAllowedIds',
          label: 'Prohibidas',
          hint: 'Solo se permiten cuando se cumple.',
          ariaLabel: 'Prohibidas si no se cumple',
        },
      ],
    },
  ];

  // 4. Variables privadas
  /** `id` de las reglas expandidas. Las demás se ven en una línea. */
  private readonly expandedRuleIds = new Set<string>();

  constructor(private readonly schemaStore: SchemaStoreService) {
    this.scope$ = combineLatest([schemaStore.fields$, schemaStore.rules$, schemaStore.selectedField$]).pipe(
      map(([rootFields, rootRules, selectedField]) => {
        if (selectedField === null) {
          return buildScope(null, rootFields, rootRules);
        }
        return acceptsChildProperties(selectedField)
          ? buildScope(selectedField.id, selectedField.children, selectedField.rules ?? [])
          : null;
      }),
    );
  }

  addRule(scope: RuleScope): void {
    const newRule = createRule('condition');
    this.expandedRuleIds.add(newRule.id);
    this.saveRules(scope, [...this.getRules(scope), newRule]);
  }

  isExpanded(ruleId: string): boolean {
    return this.expandedRuleIds.has(ruleId);
  }

  toggleRule(ruleId: string): void {
    if (!this.expandedRuleIds.delete(ruleId)) {
      this.expandedRuleIds.add(ruleId);
    }
  }

  hasExpandedRules(scope: RuleScope): boolean {
    return scope.ruleViews.some((view) => this.isExpanded(view.rule.id));
  }

  /** Contrae todas las reglas si hay alguna expandida; si no, las expande. */
  toggleAllRules(scope: RuleScope): void {
    const mustCollapse = this.hasExpandedRules(scope);
    for (const { rule } of scope.ruleViews) {
      if (mustCollapse) {
        this.expandedRuleIds.delete(rule.id);
      } else {
        this.expandedRuleIds.add(rule.id);
      }
    }
  }

  removeRule(scope: RuleScope, ruleId: string): void {
    this.saveRules(scope, this.getRules(scope).filter((rule) => rule.id !== ruleId));
  }

  /** Cambia el tipo de una regla. Conserva la nota y, entre `anyOf` y `oneOf`, también las propiedades. */
  changeKind(scope: RuleScope, rule: JsgRule, kind: JsgRuleKind): void {
    const newRule: JsgRule =
      isGroupRule(rule) && kind !== 'condition'
        ? { ...rule, kind }
        : { ...createRule(kind), id: rule.id, comment: rule.comment };
    this.saveRules(
      scope,
      this.getRules(scope).map((otherRule) => (otherRule.id === rule.id ? newRule : otherRule)),
    );
  }

  /** Los cambios tienen que ser del tipo de la regla. */
  updateRule(scope: RuleScope, ruleId: string, changes: Partial<JsgConditionRule> | Partial<JsgGroupRule>): void {
    this.saveRules(
      scope,
      this.getRules(scope).map((rule) => (rule.id === ruleId ? ({ ...rule, ...changes } as JsgRule) : rule)),
    );
  }

  changeEffect(scope: RuleScope, rule: JsgConditionRule, effect: RuleEffect, fieldIds: string[]): void {
    this.updateRule(scope, rule.id, { [effect.key]: fieldIds });
  }

  /**
   * Al cambiar la propiedad de la condición, sus valores dejan de servir y no puede estar entre los efectos. Si la
   * nueva no admite la comparación que había, pasa a «tiene valor».
   */
  changeConditionField(scope: RuleScope, rule: JsgConditionRule, fieldId: string): void {
    const operators = getOperators(scope.fields.find((field) => field.id === fieldId));
    const operator = operators.includes(rule.operator) ? rule.operator : 'hasValue';
    this.updateRule(scope, rule.id, { ...removeFieldFromEffects(rule, fieldId), fieldId, operator, values: [] });
  }

  changeOperator(scope: RuleScope, rule: JsgConditionRule, operator: JsgRuleOperator): void {
    const values = acceptsManyValues(operator) ? rule.values : rule.values.slice(0, needsValues(operator) ? 1 : 0);
    this.updateRule(scope, rule.id, { operator, values });
  }

  /** Un único valor; vacío mientras no se escriba nada. */
  changeValue(scope: RuleScope, rule: JsgConditionRule, value: JsgValue | null): void {
    this.updateRule(scope, rule.id, { values: value === null || value === '' ? [] : [value] });
  }

  /** Varios valores escritos a mano. */
  changeWrittenValues(scope: RuleScope, view: RuleView, texts: string[]): void {
    if (view.conditionField) {
      this.updateRule(scope, view.rule.id, { values: parseValues(texts, view.conditionField) });
    }
  }

  isNumeric(field: JsgField | undefined): boolean {
    return field?.type === 'number' || field?.type === 'integer';
  }

  trackRule(_index: number, view: RuleView): string {
    return view.rule.id;
  }

  private getRules(scope: RuleScope): JsgRule[] {
    return scope.ruleViews.map((view) => view.rule);
  }

  private saveRules(scope: RuleScope, rules: JsgRule[]): void {
    this.schemaStore.updateRules(scope.parentId, rules);
  }
}

function buildScope(parentId: string | null, fields: JsgField[], rules: JsgRule[]): RuleScope {
  return {
    parentId,
    fieldOptions: toFieldOptions(fields),
    fields,
    ruleViews: rules.map((rule) => buildRuleView(rule, fields)),
  };
}

function buildRuleView(rule: JsgRule, fields: JsgField[]): RuleView {
  const conditionRule = isGroupRule(rule) ? null : rule;
  const conditionField = fields.find((field) => field.id === conditionRule?.fieldId);
  const possibleValues = conditionField ? getPossibleValues(conditionField) : null;
  return {
    rule,
    summary: describeRule(rule, fields),
    conditionRule,
    groupRule: isGroupRule(rule) ? rule : null,
    conditionField,
    operatorOptions: getOperators(conditionField).map((operator) => ({ label: OPERATOR_LABELS[operator], value: operator })),
    needsValues: conditionRule !== null && needsValues(conditionRule.operator),
    acceptsManyValues: conditionRule !== null && acceptsManyValues(conditionRule.operator),
    singleValue: conditionRule?.values[0] ?? null,
    valueOptions: possibleValues?.map((value) => ({ label: String(value), value })) ?? null,
    effectOptions: toFieldOptions(fields.filter((field) => field.id !== conditionRule?.fieldId)),
    outcomes: conditionRule ? describeOutcomes(conditionRule, fields) : [],
    problem: findRuleProblem(rule, fields),
  };
}

function toFieldOptions(fields: JsgField[]): FieldOption[] {
  return fields.map((field) => ({ label: field.name || '(sin nombre)', value: field.id }));
}
