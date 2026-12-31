// Proceso principal de la aplicación de escritorio: una ventana con el showcase ya compilado, el menú y los ficheros.
const { app, BrowserWindow, Menu, dialog, ipcMain } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { buildMenu } = require('./menu');

/** Icono de la aplicación. En Mac, la instalada usa el suyo (`icon.icns`). */
const ICON_FILE = path.join(__dirname, 'icons', process.platform === 'win32' ? 'icon.ico' : 'icon.png');

const JSON_FILTERS = [{ name: 'JSON', extensions: ['json'] }];

/** La ventana, o null si está cerrada (en Mac la aplicación sigue abierta sin ella). */
let mainWindow = null;
/** Lo que se está editando, según avisa la página. */
let documentState = { fileName: '', canLoseChanges: false };
/** La página ya escucha el menú. */
let isPageReady = false;
/** Opción del menú elegida antes de que la página estuviera lista. */
let pendingAction = null;
/** Se está saliendo de la aplicación, no solo cerrando la ventana. */
let isQuitting = false;
/**
 * Ficheros que el usuario ha elegido en un diálogo: la página solo puede escribir en ellos. Se recuerdan de una vez
 * para otra, porque la página vuelve a abrir los que tenía.
 */
const chosenPaths = new Set();
/** Rutas que se recuerdan, como mucho. */
const MAX_CHOSEN_PATHS = 200;

function createWindow() {
  isPageReady = false;
  documentState = { fileName: '', canLoseChanges: false };
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 480,
    minHeight: 480,
    icon: ICON_FILE,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  // La aplicación es local: no abre otras ventanas ni navega a otras páginas.
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());
  // El título lo pone el fichero abierto, no la página.
  mainWindow.on('page-title-updated', (event) => event.preventDefault());
  mainWindow.on('close', onWindowClose);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadFile(path.join(__dirname, 'showcase', 'index.html'));
}

/** Pregunta antes de cerrar si se van a perder cambios. Normalmente no: la página recuerda los ficheros abiertos. */
async function onWindowClose(event) {
  if (!documentState.canLoseChanges) {
    return;
  }
  event.preventDefault();
  const choice = await askUnsaved(documentState.fileName);
  if (choice === 'discard') {
    closeWindow();
  } else if (choice === 'save') {
    // La página guarda y después pide cerrar. Si no se llega a guardar, la ventana sigue abierta.
    runAction('saveAndClose');
  } else {
    isQuitting = false;
  }
}

/** Cierra sin preguntar y, si se estaba saliendo de la aplicación, sigue saliendo. */
function closeWindow() {
  mainWindow?.destroy();
  if (isQuitting) {
    app.quit();
  }
}

async function askUnsaved(fileName) {
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: 'warning',
    buttons: ['Guardar', 'Cancelar', 'No guardar'],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
    message: `¿Quieres guardar los cambios de «${fileName}»?`,
    detail: 'Si no los guardas, se perderán.',
  });
  return ['save', 'cancel', 'discard'][response];
}

/** Envía a la página una opción del menú Archivo. Si no hay ventana, abre una. */
function runAction(action) {
  if (action !== 'saveAndClose') {
    isQuitting = false;
  }
  if (mainWindow && isPageReady) {
    mainWindow.webContents.send('menu:action', action);
    return;
  }
  pendingAction = action;
  if (!mainWindow) {
    createWindow();
  }
}

function getChosenPathsFile() {
  return path.join(app.getPath('userData'), 'chosen-paths.json');
}

async function loadChosenPaths() {
  try {
    JSON.parse(await fs.readFile(getChosenPathsFile(), 'utf8')).forEach((filePath) => chosenPaths.add(filePath));
  } catch {
    // La primera vez no existe. Sin él, para guardar basta con usar «Guardar como».
  }
}

function rememberPath(filePath) {
  // La última elegida, al final: si hay demasiadas, se olvidan las más antiguas.
  chosenPaths.delete(filePath);
  chosenPaths.add(filePath);
  const text = JSON.stringify([...chosenPaths].slice(-MAX_CHOSEN_PATHS));
  fs.writeFile(getChosenPathsFile(), text, 'utf8').catch(() => undefined);
}

function describeFile(filePath) {
  rememberPath(filePath);
  return { path: filePath, name: path.basename(filePath) };
}

/** Errores de disco en español: los que llegan a la página se enseñan al usuario. */
function describeError(action, filePath, error) {
  const reasons = {
    EACCES: 'no tienes permiso',
    EPERM: 'no tienes permiso',
    EROFS: 'el disco es de solo lectura',
    ENOSPC: 'no queda espacio en el disco',
    ENOENT: 'la carpeta o el fichero ya no existe',
  };
  return `No se ha podido ${action} «${path.basename(filePath)}»: ${reasons[error.code] ?? error.message}.`;
}

/**
 * Atiende una petición de la página. Un error se devuelve como dato, porque Electron añadiría texto en inglés al mensaje.
 */
function handle(channel, listener) {
  ipcMain.handle(channel, async (_event, ...parameters) => {
    try {
      return { result: await listener(...parameters) };
    } catch (error) {
      return { error: error.message };
    }
  });
}

async function writeText(filePath, text) {
  try {
    await fs.writeFile(filePath, text, 'utf8');
  } catch (error) {
    throw new Error(describeError('guardar', filePath, error));
  }
}

/** Lee un fichero. Si no existe, devuelve `missingText`, o lanza el error si no se indica. */
async function readText(filePath, missingText) {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT' && missingText !== undefined) {
      return missingText;
    }
    throw new Error(describeError('abrir', filePath, error));
  }
}

/** Fichero con lo pendiente de un esquema: `pedido.json` tiene al lado `pedido.todo.json`. */
function getTodoPath(filePath) {
  return `${filePath.replace(/\.json$/i, '')}.todo.json`;
}

/** Guarda un esquema y lo que tiene pendiente. Lo que llega como null no ha cambiado y no se toca. */
async function writeFile(filePath, text, todoText) {
  if (text !== null) {
    await writeText(filePath, text);
  }
  const todoPath = getTodoPath(filePath);
  if (todoText) {
    await writeText(todoPath, todoText);
  } else if (todoText === '' && (await readText(todoPath, null)) !== null) {
    // Ya no queda nada pendiente. El fichero no se borra: se deja vacío.
    await writeText(todoPath, '{}\n');
  }
  return describeFile(filePath);
}

function registerFiles() {
  handle('file:open', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Cargar JSON',
      filters: JSON_FILTERS,
      properties: ['openFile', 'multiSelections'],
    });
    const openedFiles = [];
    for (const filePath of canceled ? [] : filePaths) {
      const text = await readText(filePath);
      const todoText = await readText(getTodoPath(filePath), null);
      openedFiles.push({ ...describeFile(filePath), text, todoText });
    }
    return openedFiles;
  });

  handle('file:save', (filePath, text, todoText) => {
    if (!chosenPaths.has(filePath)) {
      throw new Error('Ese fichero no se ha abierto con la aplicación. Usa «Guardar como».');
    }
    return writeFile(filePath, text, todoText);
  });

  handle('file:saveAs', async (suggestedName, text, todoText) => {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Guardar como',
      defaultPath: suggestedName,
      filters: JSON_FILTERS,
    });
    return canceled || !filePath ? null : writeFile(filePath, text, todoText);
  });

  handle('document:askUnsaved', askUnsaved);

  ipcMain.on('document:state', (_event, { fileName, filePath, isDirty, canLoseChanges }) => {
    if (!mainWindow) {
      return;
    }
    documentState = { fileName, canLoseChanges };
    const isMac = process.platform === 'darwin';
    // En Mac, los cambios sin guardar se ven en el botón rojo de cerrar.
    mainWindow.setTitle(`${isDirty && !isMac ? '● ' : ''}${fileName} — ${app.name}`);
    mainWindow.setDocumentEdited(isDirty);
    mainWindow.setRepresentedFilename(filePath ?? '');
    isPageReady = true;
    if (pendingAction) {
      const action = pendingAction;
      pendingAction = null;
      runAction(action);
    }
  });

  ipcMain.on('window:close', closeWindow);
}

app.whenReady().then(async () => {
  // Con `electron:start` no está instalada: sin esto, en el Dock saldría el icono de Electron.
  if (process.platform === 'darwin' && !app.isPackaged) {
    app.dock.setIcon(ICON_FILE);
  }
  await loadChosenPaths();
  registerFiles();
  Menu.setApplicationMenu(buildMenu(runAction));
  createWindow();

  // En Mac, la aplicación sigue abierta sin ventanas: al pulsar su icono se crea otra.
  app.on('activate', () => {
    if (!mainWindow) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
