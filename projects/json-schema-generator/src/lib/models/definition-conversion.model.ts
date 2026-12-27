/** Campo que se va a convertir en definición, a falta de que el usuario lo confirme. */
export interface DefinitionConversion {
  /** `id` del campo. */
  fieldId: string;
  /** Cómo se llama el campo en el mapa. */
  fieldLabel: string;
  /** Nombre que va a tener la definición. */
  definitionName: string;
}
