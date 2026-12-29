/**
 * Menú de la barra superior (Archivo, Editar, Ver, Ayuda), igual que en la demo de json-map. Tiene la
 * forma de la plantilla de menús de Electron (`label`, `submenu`, `type`, `checked`, `click`).
 */
export interface ShowcaseMenu {
  /** Texto del menú en la barra. Ej.: `Archivo`. */
  label: string;
  /** True si alguna opción tiene un aviso (se pinta en rojo). */
  alert?: boolean;
  /** Opciones del menú, en orden. */
  submenu: ShowcaseMenuItem[];
}

/** Opción de un menú. */
export interface ShowcaseMenuItem {
  /** Texto de la opción. No hace falta en un separador. */
  label?: string;
  /** Atajo de teclado que se muestra a la derecha. Ej.: `Ctrl/⌘ + S`. */
  shortcut?: string;
  /** `separator` para una línea; `radio` para elegir una entre varias; `checkbox` para marcar o desmarcar. */
  type?: 'normal' | 'separator' | 'radio' | 'checkbox';
  /** En `radio` y `checkbox`: true si está marcada. */
  checked?: boolean;
  /** True si la opción tiene un aviso (p. ej. cambios sin guardar). */
  alert?: boolean;
  /** True si no se puede usar ahora. */
  disabled?: boolean;
  /** Lo que hace al pulsarla. */
  click?: () => void;
}
