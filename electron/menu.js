// Menú de la aplicación, en la barra de menús del sistema.
const { Menu } = require('electron');

/** Crea el menú nativo mínimo (Edición, Ver y Ventana). `runAction` ya no se usa aquí: lo usa main.js al cerrar. */
// eslint-disable-next-line no-unused-vars
function buildMenu(runAction) {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    // Archivo, Editar, Ver y Ayuda están en la barra de menús de la propia página, como en json-map (sus
    // atajos también los recoge la página). Aquí solo queda Salir en Windows y Linux.
    ...(isMac ? [] : [{ label: 'Archivo', submenu: [{ label: 'Salir', role: 'quit' }] }]),
    {
      label: 'Edición',
      submenu: [
        { label: 'Deshacer', role: 'undo' },
        { label: 'Rehacer', role: 'redo' },
        { type: 'separator' },
        { label: 'Cortar', role: 'cut' },
        { label: 'Copiar', role: 'copy' },
        { label: 'Pegar', role: 'paste' },
        { label: 'Seleccionar todo', role: 'selectAll' },
      ],
    },
    {
      // Sin «Recargar»: perdería lo que se está editando.
      label: 'Ver',
      submenu: [
        { label: 'Tamaño real', role: 'resetZoom' },
        { label: 'Acercar', role: 'zoomIn' },
        { label: 'Alejar', role: 'zoomOut' },
        { type: 'separator' },
        { label: 'Pantalla completa', role: 'togglefullscreen' },
        { label: 'Herramientas de desarrollo', role: 'toggleDevTools' },
      ],
    },
    {
      label: 'Ventana',
      role: 'window',
      submenu: [{ label: 'Minimizar', role: 'minimize' }, { label: 'Zoom', role: 'zoom' }],
    },
  ];
  return Menu.buildFromTemplate(template);
}

module.exports = { buildMenu };
