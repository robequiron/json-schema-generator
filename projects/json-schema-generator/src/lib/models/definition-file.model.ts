/** Otro fichero de JSON Schema cuyas definiciones se pueden usar desde este. */
export interface JsgDefinitionFile {
  /** Nombre con el que se le llama en `$ref`, por ejemplo `utils.schema.json`. */
  name: string;
  /** Nombres de sus definiciones (`$defs`). */
  definitions: string[];
}

/** Definición de otro fichero, a la que lleva una referencia. */
export interface JsgDefinitionLocation {
  /** Nombre del fichero, tal como está en `definitionFiles`. */
  file: string;
  /** Nombre de la definición. */
  definition: string;
}

/** Partes de una `$ref` que lleva a una definición de otro fichero, o a algo de dentro de ella. */
export interface ExternalReferenceParts extends JsgDefinitionLocation {
  /** Dirección del fichero tal como está escrita, con su carpeta. */
  address: string;
  /** Lo que va detrás de la definición, como `/properties/calle`, o vacío. */
  rest: string;
}

/** Campos de otro fichero que usan una definición de este. */
export interface JsgDefinitionUse {
  /** Nombre del otro fichero. */
  file: string;
  /** Nombre de la definición de este fichero. */
  definition: string;
  /** Rutas de los campos que la usan, como `cliente.telefono`. */
  users: string[];
}
