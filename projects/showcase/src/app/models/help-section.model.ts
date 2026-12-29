/** Sección del manual de ayuda. */
export interface HelpSection {
  /** Identificador, distinto en cada sección. */
  id: string;
  /** Título, que también sale en el índice. */
  title: string;
  /** Contenido, en el orden en que se lee. */
  blocks: HelpBlock[];
}

/** Parte de una sección. Se rellena lo que haga falta, y sale en este orden. En los textos, `**…**` pone negrita. */
export interface HelpBlock {
  /** Título de la parte. */
  heading?: string;
  text?: string;
  /** Pasos numerados. */
  steps?: string[];
  image?: HelpImage;
  /** Lista de detalles. */
  notes?: string[];
}

/** Captura de pantalla. El fichero está en `projects/showcase/src/assets/help/`. */
export interface HelpImage {
  /** Nombre del fichero, por ejemplo `mapa.png`. */
  file: string;
  /** Qué se ve, para quien no puede ver la imagen. También sale debajo, como pie. */
  caption: string;
  /** Ancho en px, si no es el del fichero. Una captura de una pantalla Retina mide el doble. */
  width?: number;
}

/** Trozo de un texto, normal o en negrita. */
export interface HelpTextPart {
  text: string;
  isBold: boolean;
}
