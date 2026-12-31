/** Fichero elegido para abrirlo, en el navegador o en la aplicación de escritorio. */
export interface FileContent {
  name: string;
  /** Null en el navegador. */
  path: string | null;
  text: string;
  /** Lo pendiente guardado aparte, o null si no hay. */
  todoText: string | null;
}
