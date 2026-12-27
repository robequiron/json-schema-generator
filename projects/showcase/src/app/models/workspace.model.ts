import { SchemaFile } from './schema-file.model';

/** Ficheros abiertos, que se recuerdan de una vez para otra. */
export interface Workspace {
  /** Al menos uno, en el orden en que se han abierto. */
  files: SchemaFile[];
  /** `id` del que se está editando. */
  activeId: number;
}
