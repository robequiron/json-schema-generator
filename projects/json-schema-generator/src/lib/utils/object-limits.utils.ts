import { FormControl, FormGroup, Validators } from '@angular/forms';

import { ExtraPropertiesOption } from '../models/field-option.model';
import { JsgField } from '../models/field.model';
import { ObjectLimits, ObjectLimitsForm, ObjectLimitsValue } from '../models/object-limits.model';

const COUNT_VALIDATORS = [Validators.min(0), Validators.pattern(/^\d+$/)];

/** Lo que se puede admitir además de lo definido, en un objeto o en una lista. */
export const EXTRA_VALUES_OPTIONS: ExtraPropertiesOption[] = [
  { label: 'No se admiten', value: 'none' },
  { label: 'Solo string', value: 'string' },
  { label: 'Solo number', value: 'number' },
  { label: 'Solo integer', value: 'integer' },
  { label: 'Solo boolean', value: 'boolean' },
];

/** Formulario de los límites de un objeto, vacío. */
export function createLimitsForm(): FormGroup<ObjectLimitsForm> {
  return new FormGroup<ObjectLimitsForm>({
    extraProperties: new FormControl(null),
    minProperties: new FormControl(null, COUNT_VALIDATORS),
    maxProperties: new FormControl(null, COUNT_VALIDATORS),
    namePattern: new FormControl(null),
    nameMinLength: new FormControl(null, COUNT_VALIDATORS),
    nameMaxLength: new FormControl(null, COUNT_VALIDATORS),
  });
}

export function toLimitsValue({ extraProperties, minProperties, maxProperties, propertyNames }: ObjectLimits): ObjectLimitsValue {
  return {
    extraProperties: extraProperties ?? null,
    minProperties: minProperties ?? null,
    maxProperties: maxProperties ?? null,
    namePattern: propertyNames?.pattern ?? null,
    nameMinLength: propertyNames?.minLength ?? null,
    nameMaxLength: propertyNames?.maxLength ?? null,
  };
}

export function fromLimitsValue(value: ObjectLimitsValue): ObjectLimits {
  const { namePattern, nameMinLength, nameMaxLength } = value;
  const hasNameLimits = Boolean(namePattern) || nameMinLength !== null || nameMaxLength !== null;
  return {
    extraProperties: value.extraProperties ?? undefined,
    minProperties: value.minProperties ?? undefined,
    maxProperties: value.maxProperties ?? undefined,
    propertyNames: hasNameLimits
      ? {
          pattern: namePattern || undefined,
          minLength: nameMinLength ?? undefined,
          maxLength: nameMaxLength ?? undefined,
        }
      : undefined,
  };
}

/** Por qué no vale el patrón de los nombres, o null. */
export function findPatternProblem(pattern: string | null): string | null {
  try {
    new RegExp(pattern ?? '', 'u');
    return null;
  } catch {
    return 'No es una expresión regular correcta, así que el esquema no se podría usar para validar.';
  }
}

/** Nombres de propiedades ya definidas que no cumplen los límites de los nombres: nunca se podrían poner. */
export function findRejectedNames(value: ObjectLimitsValue, fields: JsgField[]): string[] {
  if (findPatternProblem(value.namePattern)) {
    return [];
  }
  const pattern = new RegExp(value.namePattern ?? '', 'u');
  return fields
    .map((field) => field.name)
    .filter((name) => {
      const length = [...name].length;
      return !pattern.test(name) || length < (value.nameMinLength ?? 0) || length > (value.nameMaxLength ?? Infinity);
    });
}
