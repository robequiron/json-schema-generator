import {
  JsgDefinitionFile,
  JsgDefinitionUse,
  JsgDocument,
  JsgField,
  findExternalUsers,
} from '@robequiron/json-schema-generator';

import { SchemaFile } from './models/schema-file.model';
import { Workspace } from './models/workspace.model';
import { writeTodoText } from './todo-storage.utils';

const STORAGE_KEY = 'json-schema-generator.workspace';

/** Lee los ficheros que estaban abiertos la última vez, o null si no hay o no se entienden. */
export function readWorkspace(): Workspace | null {
  try {
    const workspace: Workspace | null = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    const isValid =
      workspace !== null &&
      workspace.files.length > 0 &&
      workspace.files.every(({ name, savedState, document }) =>
        [typeof name === 'string', typeof savedState === 'string', document.fields, document.rules, document.definitions].every(Boolean),
      );
    return isValid ? { ...workspace, files: workspace.files.map(updateSavedState) } : null;
  } catch {
    return null;
  }
}

/** Lo recordado por una versión anterior no incluía las palabras clave de la raíz: sin ellas parecería cambiado. */
function updateSavedState(file: SchemaFile): SchemaFile {
  const state: unknown[] = JSON.parse(file.savedState);
  return state.length > 4 ? file : { ...file, savedState: JSON.stringify([...state, file.document.rootKeywords]) };
}

/** Recuerda los ficheros abiertos. Devuelve si se ha podido: el navegador puede no dejar, o no quedar sitio. */
export function storeWorkspace(workspace: Workspace): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
    return true;
  } catch {
    return false;
  }
}

/** El contenido del editor, para compararlo. Incluye lo que no sale en el esquema, como una regla a medias. */
export function describeState({ fields, rules, ui, definitions, rootKeywords }: JsgDocument): string {
  return JSON.stringify([fields.map(removeTodos), rules, ui, definitions.map(removeTodos), rootKeywords]);
}

/** Lo pendiente se guarda aparte: apuntar algo no cambia el esquema. */
function removeTodos({ todo, ...field }: JsgField): JsgField {
  return { ...field, children: field.children.map(removeTodos) };
}

/** Hay cambios en el esquema o en lo pendiente que no están guardados. */
export function hasUnsavedChanges(file: SchemaFile): boolean {
  return hasUnsavedSchema(file) || hasUnsavedTodos(file);
}

export function hasUnsavedSchema(file: SchemaFile): boolean {
  return describeState(file.document) !== file.savedState;
}

export function hasUnsavedTodos(file: SchemaFile): boolean {
  return writeTodoText(file.document) !== (file.savedTodos ?? '');
}

/** El nombre indicado o, si ya hay un fichero que se llama así, con un número: `esquema2.json`. */
export function findFreeName(name: string, files: SchemaFile[]): string {
  const [, baseName, extension] = /^(.*?)(\.[^.]*)?$/.exec(name) ?? [];
  let freeName = name;
  for (let suffix = 2; files.some((file) => file.name === freeName); suffix++) {
    freeName = `${baseName}${suffix}${extension ?? ''}`;
  }
  return freeName;
}

/** Definiciones que un fichero puede usar de los demás. */
export function listDefinitionFiles(files: SchemaFile[], activeId: number): JsgDefinitionFile[] {
  return files
    .filter((file) => file.id !== activeId && file.document.definitions.length > 0)
    .map(({ name, document }) => ({ name, definitions: document.definitions.map((definition) => definition.name) }));
}

/** Ficheros en los que una referencia a `file` lleva a él, y no a otro que se llama igual. */
export function listLinkedFiles(files: SchemaFile[], file: SchemaFile): SchemaFile[] {
  const targets = files.filter((candidate) => candidate.name === file.name && candidate.document.definitions.length > 0);
  return files.filter((otherFile) => otherFile !== file && targets.find((target) => target !== otherFile) === file);
}

/** Quién usa las definiciones de un fichero en los demás. */
export function listDefinitionUses(files: SchemaFile[], file: SchemaFile): JsgDefinitionUse[] {
  return listLinkedFiles(files, file).flatMap(({ name, document }) =>
    Array.from(findExternalUsers(document, file.name), ([definition, users]) => ({ file: name, definition, users })),
  );
}

/**
 * Nombres de las definiciones de un fichero que han cambiado: de cómo se llamaba cada una (`oldNames`, por su `id`) a
 * cómo se llama. Mientras un nombre está vacío o repetido vale el último bueno, que se guarda en `currentNames`.
 */
export function findNewNames(
  definitions: JsgField[],
  oldNames: Map<string, string>,
  currentNames: Map<string, string>,
): Map<string, string> {
  const isUnique = (names: string[], name: string) => names.filter((otherName) => otherName === name).length === 1;
  const names = definitions.map((definition) => definition.name);
  definitions
    .filter(({ name }) => name.trim() !== '' && isUnique(names, name))
    .forEach(({ id, name }) => currentNames.set(id, name));
  const previousNames = [...oldNames.values()];
  return new Map(
    [...oldNames]
      .map(([id, oldName]): [string, string] => [oldName, currentNames.get(id) ?? oldName])
      .filter(([oldName, newName]) => newName !== oldName && isUnique(previousNames, oldName)),
  );
}
