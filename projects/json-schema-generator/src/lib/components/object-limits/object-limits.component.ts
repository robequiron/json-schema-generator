import { Component, Input } from '@angular/core';
import { FormGroup } from '@angular/forms';

import { ExtraPropertiesOption } from '../../models/field-option.model';
import { JsgField } from '../../models/field.model';
import { ObjectLimitsForm } from '../../models/object-limits.model';
import { createId } from '../../utils/id.utils';
import { createLimitsForm, findPatternProblem, findRejectedNames } from '../../utils/object-limits.utils';

/** Límites de un objeto: qué otras propiedades admite, cuántas y cómo pueden llamarse. */
@Component({
  selector: 'jsg-object-limits',
  templateUrl: './object-limits.component.html',
  styleUrls: ['./object-limits.component.scss'],
})
export class ObjectLimitsComponent {
  // 1. Inputs
  @Input() limitsForm: FormGroup<ObjectLimitsForm> = createLimitsForm();
  /** Propiedades definidas en el objeto. */
  @Input() fields: JsgField[] = [];
  /** Es la raíz del esquema, y no un objeto de dentro. */
  @Input() isRoot = false;

  // 3. Variables públicas
  readonly idPrefix = `jsg-limits-${createId()}-`;
  readonly extraPropertiesOptions: ExtraPropertiesOption[] = [
    { label: 'No se admiten', value: 'none' },
    { label: 'Solo string', value: 'string' },
    { label: 'Solo number', value: 'number' },
    { label: 'Solo integer', value: 'integer' },
    { label: 'Solo boolean', value: 'boolean' },
  ];

  get hasInvalidCount(): boolean {
    const { minProperties, maxProperties } = this.limitsForm.controls;
    return minProperties.invalid || maxProperties.invalid;
  }

  get hasInvalidLength(): boolean {
    const { nameMinLength, nameMaxLength } = this.limitsForm.controls;
    return nameMinLength.invalid || nameMaxLength.invalid;
  }

  get patternProblem(): string | null {
    return findPatternProblem(this.limitsForm.controls.namePattern.value);
  }

  /** Propiedades definidas que no cumplen los límites de los nombres, separadas por comas. */
  get rejectedNames(): string {
    return this.hasInvalidLength ? '' : findRejectedNames(this.limitsForm.getRawValue(), this.fields).join(', ');
  }
}
