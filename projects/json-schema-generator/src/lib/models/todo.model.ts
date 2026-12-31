/**
 * Lo pendiente de un esquema, para guardarlo aparte: cada texto con el sitio del esquema (JSON Pointer) al que se
 * refiere, como `#/properties/cliente`. `#` es la raíz.
 */
export type JsgTodoNotes = Record<string, string>;

/** Tarea pendiente apuntada en un campo o en la raíz de un esquema. */
export interface JsgTodo {
  /** `id` del campo, o null si es de la raíz. */
  fieldId: string | null;
  /** Ruta del campo, como `cliente.telefono`, o `la raíz`. */
  path: string;
  /** El campo es una definición, o está dentro de una. */
  isInDefinitions: boolean;
  /** Lo que se ha apuntado. */
  text: string;
}
