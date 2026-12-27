// Menú de la aplicación, en la barra de menús del sistema.
const { Menu } = require('electron');

/** Crea el menú. `runAction` recibe la opción elegida en Archivo: 'new', 'open', 'save', 'saveAs' o 'closeFile'. */
function buildMenu(runAction) {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'Archivo',
      submenu: [
        { label: 'Nuevo JSON', accelerator: 'CmdOrCtrl+N', click: () => runAction('new') },
        { label: 'Cargar JSON…', accelerator: 'CmdOrCtrl+O', click: () => runAction('open') },
        { type: 'separator' },
        { label: 'Guardar', accelerator: 'CmdOrCtrl+S', click: () => runAction('save') },
        { label: 'Guardar como…', accelerator: 'CmdOrCtrl+Shift+S', click: () => runAction('saveAs') },
        { type: 'separator' },
        { label: 'Cerrar fichero', accelerator: 'CmdOrCtrl+Shift+W', click: () => runAction('closeFile') },
        { type: 'separator' },
        isMac ? { label: 'Cerrar ventana', role: 'close' } : { label: 'Salir', role: 'quit' },
      ],
    },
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
