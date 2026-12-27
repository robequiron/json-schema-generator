import { JsgDefinitionFile, JsgDocument } from '@robequiron/json-schema-generator';

import { SchemaFile } from './models/schema-file.model';
import { Workspace } from './models/workspace.model';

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
    return isValid ? workspace : null;
  } catch {
    return null;
  }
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
export function describeState({ fields, rules, ui, definitions }: JsgDocument): string {
  return JSON.stringify([fields, rules, ui, definitions]);
}

export function hasUnsavedChanges(file: SchemaFile): boolean {
  return describeState(file.document) !== file.savedState;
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
