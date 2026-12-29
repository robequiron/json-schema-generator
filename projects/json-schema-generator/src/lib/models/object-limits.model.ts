import { FormControl } from '@angular/forms';

import { JsgExtraProperties, JsgField } from './field.model';

/** Límites de un objeto, o de la raíz del esquema. Sin valor no hay límite. */
export type ObjectLimits = Pick<JsgField, 'extraProperties' | 'minProperties' | 'maxProperties' | 'propertyNames'>;

/** Los mismos límites, como se escriben en el panel. */
export interface ObjectLimitsValue {
  extraProperties: JsgExtraProperties | null;
  minProperties: number | null;
  maxProperties: number | null;
  /** Expresión regular que tienen que cumplir los nombres. */
  namePattern: string | null;
  nameMinLength: number | null;
  nameMaxLength: number | null;
}

/** Controles del formulario de los límites. */
export type ObjectLimitsForm = { [Name in keyof ObjectLimitsValue]: FormControl<ObjectLimitsValue[Name]> };
