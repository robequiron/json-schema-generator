/** Opción del menú Archivo, venga del menú nativo de la aplicación de escritorio o del de la página. */
export type FileAction = 'new' | 'open' | 'save' | 'saveAs' | 'closeFile' | 'saveAndClose';

/** Lo que elige el usuario cuando va a perder cambios. */
export type UnsavedChoice = 'save' | 'discard' | 'cancel';

/** Fichero del ordenador. */
export interface DesktopFile {
  /** Ruta completa. */
  path: string;
  /** Nombre, para mostrarlo. */
  name: string;
}

/** Fichero leído del ordenador. */
export interface OpenedDesktopFile extends DesktopFile {
  /** Contenido, tal cual. */
  text: string;
  /** Contenido del fichero de pendientes que está a su lado, o null si no hay. */
  todoText: string | null;
}

/** Lo que `electron/preload.js` pone en `window.jsonSchemaDesktop`. En el navegador no existe. */
export interface DesktopBridge {
  /** Pregunta qué ficheros abrir y los lee. Ninguno si se cancela. */
  openFiles(): Promise<OpenedDesktopFile[]>;
  /**
   * Sobrescribe un fichero abierto o guardado antes, y el de sus pendientes. Con null no toca ese fichero. Un
   * `todoText` vacío quita las notas, y no crea el fichero si no existe.
   */
  saveFile(path: string, text: string | null, todoText: string | null): Promise<DesktopFile>;
  /** Pregunta dónde guardar y guarda. Null si se cancela. */
  saveFileAs(suggestedName: string, text: string, todoText: string): Promise<DesktopFile | null>;
  /** Pregunta qué hacer con los cambios sin guardar. */
  askUnsaved(fileName: string): Promise<UnsavedChoice>;
  /** Actualiza el título de la ventana. Solo se pregunta al cerrarla si se van a perder cambios. */
  setDocumentState(fileName: string, path: string | null, isDirty: boolean, canLoseChanges: boolean): void;
  /** Cierra la ventana, después de guardar. */
  closeWindow(): void;
  /** Avisa cuando se elige una opción del menú nativo. */
  onAction(listener: (action: FileAction) => void): void;
}
