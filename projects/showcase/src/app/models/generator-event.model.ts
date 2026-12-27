/** Evento del generador que se enseña en la lista. */
export interface GeneratorEvent {
  /** Número de orden; identifica el evento en la lista. */
  id: number;
  /** Nombre del output. */
  output: string;
  /** Valor emitido, en JSON. */
  payload: string;
}
