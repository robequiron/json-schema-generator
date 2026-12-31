import { JsgDocument, buildTodos } from '@robequiron/json-schema-generator';

import { readJsonText } from './schema-file.utils';

const STORAGE_KEY = 'json-schema-generator.todos';

/** Lo pendiente de un esquema como se escribe en su fichero, o vacío si no hay nada. */
export function writeTodoText(document: JsgDocument): string {
  const notes = buildTodos(document);
  return Object.keys(notes).length > 0 ? `${JSON.stringify(notes, null, 2)}\n` : '';
}

/** Indica si las notas de un fichero son las del documento, aunque estén en otro orden. */
export function hasSameTodos(document: JsgDocument, todoText: string | null): boolean {
  const notes = buildTodos(document);
  const savedNotes = todoText ? (readJsonText(todoText) as Record<string, string>) : {};
  return Object.entries(savedNotes).every(([pointer, text]) => notes[pointer] === text);
}

/** Indica si es el nombre de un fichero de pendientes, y no el de un esquema. */
export function isTodoFile(name: string): boolean {
  return name.toLowerCase().endsWith('.todo.json');
}

/** En el navegador no hay un fichero junto al esquema: lo pendiente se guarda en el `localStorage`, por su nombre. */
export function readStoredTodos(fileName: string): string | null {
  return readStorage()[fileName] ?? null;
}

export function storeTodos(fileName: string, todoText: string): void {
  const { [fileName]: _oldText, ...otherTexts } = readStorage();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todoText ? { ...otherTexts, [fileName]: todoText } : otherTexts));
  } catch {
    throw new Error('El navegador no ha podido guardar lo pendiente.');
  }
}

function readStorage(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
  } catch {
    return {};
  }
}
