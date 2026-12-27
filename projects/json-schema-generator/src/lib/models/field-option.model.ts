import { JsgExtraProperties, JsgFieldType, JsgItemType } from './field.model';

/** Opción del desplegable de formatos de un texto. */
export interface FormatOption {
  /** Nombre en español. */
  label: string;
  /** Valor de `format`. */
  value: string;
}

/** Opción del desplegable de tipos. */
export interface TypeOption {
  /** Texto de la opción. */
  label: string;
  /** Tipo. */
  value: JsgFieldType;
}

/** Opción del desplegable de tipos de los elementos de un array. */
export interface ItemTypeOption {
  /** Texto de la opción. */
  label: string;
  /** Tipo. */
  value: JsgItemType;
}

/** Opción del desplegable de definiciones. */
export interface DefinitionOption {
  /** Nombre de la definición. */
  label: string;
  /** `id` de la definición, su `$ref` si es de otro fichero, o el valor que indica que la `$ref` se escribe a mano. */
  value: string;
  /** Solo si es de otro fichero: su `$ref`. */
  reference?: string;
}

/** Opción del desplegable de propiedades sin definir. */
export interface ExtraPropertiesOption {
  /** Texto de la opción. */
  label: string;
  /** Propiedades que se admiten. */
  value: JsgExtraProperties;
}
