import { JsgFieldType } from './field.model';
import { JsgValue } from './rule.model';

/**
 * Control con el que se edita una propiedad de `x-ui`, y tipo de su valor:
 * - `text` y `textarea`: texto
 * - `number`: número
 * - `boolean`: casilla; solo se guarda `true`
 * - `select`: uno de los valores de `options`
 * - `icon`: clase de un icono de PrimeIcons (`pi pi-cog`), elegido en una lista con su dibujo o escrita a mano
 * - `list`: lista de textos
 * - `json`: cualquier valor JSON, escrito a mano
 */
export type JsgUiControl = 'text' | 'textarea' | 'number' | 'boolean' | 'select' | 'icon' | 'list' | 'json';

/** Opción de una propiedad de tipo `select`. */
export interface JsgUiOption {
  /** Texto que se ve en el desplegable. */
  label: string;
  /** Valor que se guarda. */
  value: JsgValue;
}

/** Propiedad personalizada que la aplicación permite configurar en el `x-ui` de cada campo. */
export interface JsgUiProperty {
  /** Clave dentro de `x-ui`. No se puede repetir. */
  name: string;
  /** Control para editarla. */
  control: JsgUiControl;
  /** Título del control. Si falta, se usa `name`. */
  label?: string;
  /** Explicación que sale debajo del título. */
  help?: string;
  /** Texto de ejemplo del control vacío. */
  placeholder?: string;
  /** Solo para `select`: valores que se pueden elegir. */
  options?: JsgUiOption[];
  /**
   * Solo para `text`: ofrece en un desplegable los valores que ya hay, y se puede escribir otro. Es el nombre de una
   * propiedad de `x-ui` del objeto en el que está el campo, y se ofrecen sus claves. Por ejemplo, con `groups`, las
   * secciones definidas en `{ "Estilo": { "collapsed": true } }`. También salen los que usan los demás campos del objeto.
   */
  suggestionsFrom?: string;
  /** Solo para `boolean`: los campos que la tienen marcada no se ven en el formulario, y en el mapa salen en marrón. */
  marksHidden?: boolean;
  /** Tipos de campo en los que se puede usar. Si falta, en todos. */
  fieldTypes?: JsgFieldType[];
}

/** Valores de `x-ui` de un campo, por nombre de propiedad. Tienen que poder guardarse como JSON. */
export type JsgUiValues = Record<string, unknown>;
