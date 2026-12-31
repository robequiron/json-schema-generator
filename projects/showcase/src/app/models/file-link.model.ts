import { SchemaFile } from './schema-file.model';

/** Un fichero abierto usa definiciones de otro. */
export interface FileLink {
  /** El que tiene las referencias. */
  source: SchemaFile;
  /** El que tiene las definiciones. */
  target: SchemaFile;
  /** Nombres de las definiciones que usa. */
  definitions: string[];
}
