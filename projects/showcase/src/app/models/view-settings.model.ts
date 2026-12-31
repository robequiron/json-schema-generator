import { SchemaView } from '@robequiron/json-schema-generator';

/** Opciones del menú Ver que se recuerdan de una vez para otra. El modo oscuro va aparte, en theme.utils.ts. */
export interface ViewSettings {
  /** El mapa enseña lo oculto en el formulario. */
  showHidden: boolean;
  /** Cuánto ocupa el panel de abajo. */
  schemaView: SchemaView;
}
