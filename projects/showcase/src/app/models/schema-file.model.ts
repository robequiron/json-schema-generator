import { JsgDocument } from '@robequiron/json-schema-generator';

/** Fichero abierto. */
export interface SchemaFile {
  /** Identificador interno, distinto en cada fichero abierto. */
  id: number;
  /** Nombre, para mostrarlo y para proponerlo al guardar. */
  name: string;
  /** Ruta en el ordenador. Null si aún no se ha guardado, y siempre en el navegador. */
  path: string | null;
  /** Esquema tal como se leyó o se guardó por última vez. Null si es nuevo. */
  original: unknown;
  /** Sangría del fichero. */
  indent: string;
  /** Contenido del editor en ese momento, para saber si hay cambios. */
  savedState: string;
  /** Lo pendiente que está guardado, en JSON. Falta en lo recordado por versiones anteriores. */
  savedTodos?: string;
  /** Lo que se está editando. */
  document: JsgDocument;
}
