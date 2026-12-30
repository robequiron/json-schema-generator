import { JsgFieldType } from './field.model';
import { JsgUiOption, JsgUiProperty, JsgUiValues } from './ui-property.model';

/** Campo, o raíz del esquema, cuyas propiedades de `x-ui` se editan. */
export interface UiTarget {
  /** `id` del campo, o null si es la raíz. */
  fieldId: string | null;
  /** Tipo del campo. La raíz es un `object`. */
  type: JsgFieldType;
  /** Valores actuales. */
  values: JsgUiValues | undefined;
}

/** Propiedad de `x-ui` con lo que necesita la plantilla para editarla. */
export interface UiPropertyView {
  /** Distinta en cada campo, para no reutilizar un control con algo a medio escribir de otro. */
  key: string;
  /** Campo, o raíz, al que pertenece. */
  target: UiTarget;
  /** Configuración de la propiedad. */
  property: JsgUiProperty;
  /** Valor para el control. Null si no tiene. */
  value: unknown;
  /** Valores que se ofrecen en un `text` con `suggestionsFrom`. Null en los demás. */
  suggestions: JsgUiOption[] | null;
}
