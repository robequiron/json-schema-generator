import { JsgTodo } from '@robequiron/json-schema-generator';

import { SchemaFile } from './schema-file.model';

/** Lo pendiente de uno de los ficheros abiertos. */
export interface FileTodos {
  file: SchemaFile;
  todos: JsgTodo[];
}
