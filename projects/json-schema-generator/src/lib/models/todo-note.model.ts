/** Nota de lo pendiente que se está editando. */
export interface TodoNote {
  /** `id` del campo, o null si es la raíz. */
  fieldId: string | null;
  text: string;
}
