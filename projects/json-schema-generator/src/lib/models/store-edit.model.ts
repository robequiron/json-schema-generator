import { JsgField } from './field.model';
import { JsgRule } from './rule.model';
import { JsgUiValues } from './ui-property.model';

/** Lo que cambia en una edición del usuario. Lo que falta se queda como estaba. */
export interface StoreEdit {
  /** Propiedades de la raíz. */
  fields?: JsgField[];
  /** Reglas de la raíz. */
  rules?: JsgRule[];
  /** `x-ui` de la raíz. */
  ui?: JsgUiValues;
  /** Definiciones. */
  definitions?: JsgField[];
}
