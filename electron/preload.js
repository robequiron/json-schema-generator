// Puente entre la página, que no tiene acceso al ordenador, y el proceso principal. Expone solo lo necesario para
// abrir y guardar ficheros, en window.jsonSchemaDesktop. Su tipo está en showcase/src/app/models/desktop-bridge.model.ts.
const { contextBridge, ipcRenderer } = require('electron');

/** Hace una petición al proceso principal. Los errores llegan como dato, para enseñar solo su mensaje. */
async function request(channel, ...parameters) {
  const { result, error } = await ipcRenderer.invoke(channel, ...parameters);
  if (error) {
    throw new Error(error);
  }
  return result;
}

contextBridge.exposeInMainWorld('jsonSchemaDesktop', {
  openFiles: () => request('file:open'),
  saveFile: (filePath, text, todoText) => request('file:save', filePath, text, todoText),
  saveFileAs: (suggestedName, text, todoText) =>
    request('file:saveAs', suggestedName, text, todoText),
  askUnsaved: (fileName) => request('document:askUnsaved', fileName),
  setDocumentState: (fileName, filePath, isDirty, canLoseChanges) =>
    ipcRenderer.send('document:state', { fileName, filePath, isDirty, canLoseChanges }),
  closeWindow: () => ipcRenderer.send('window:close'),
  onAction: (listener) => ipcRenderer.on('menu:action', (_event, action) => listener(action)),
});
