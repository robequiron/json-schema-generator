/** Cuánto ocupa el JSON Schema sobre el mapa: todo el alto, la mitad o solo su barra. */
export type SchemaView = 'full' | 'half' | 'hidden';

/** Botón de la barra del JSON Schema. */
export interface SchemaViewOption {
  view: SchemaView;
  title: string;
  /** Alto de la parte rellena de su icono, sobre 10: lo que ocupa el JSON Schema. */
  iconFill: number;
}
