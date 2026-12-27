/** Resultado de convertir un texto escrito por el usuario en un valor del esquema. */
export interface ParsedValue {
  /** Valor convertido. Falta si no se ha escrito nada o si no vale. */
  value?: unknown;
  /** Por qué no vale, o null si es correcto. */
  problem: string | null;
}
