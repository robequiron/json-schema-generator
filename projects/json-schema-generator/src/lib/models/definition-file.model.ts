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
