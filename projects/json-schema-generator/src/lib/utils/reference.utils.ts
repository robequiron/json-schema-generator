import { ExternalReferenceParts, JsgDefinitionFile, JsgDefinitionLocation } from '../models/definition-file.model';
import { JsgDocument } from '../models/document.model';
import { JsgField } from '../models/field.model';
import { JsgKeywords } from '../models/schema.model';

const DEFINITIONS_PREFIX = '#/$defs/';

/** Cómo se llama a la raíz del esquema en la lista de los que usan una definición. */
export const ROOT_PATH = 'la raíz';

/** `$ref` de una definición de este esquema, con los caracteres especiales de su nombre escapados. */
export function buildDefinitionReference(name: string): string {
  const escapedName = name.replace(/~/g, '~0').replace(/\//g, '~1');
  return DEFINITIONS_PREFIX + encodeURI(escapedName).replace(/#/g, '%23');
}

/** `$ref` de una definición de otro fichero. */
export function buildExternalReference({ file, definition }: JsgDefinitionLocation): string {
  return encodeURI(file).replace(/#/g, '%23') + buildDefinitionReference(definition);
}

/**
 * Busca a qué definición de otro fichero lleva una `$ref`. El fichero se reconoce por su nombre, sin la carpeta.
 * Devuelve null si la `$ref` tiene otra forma o ese fichero no está en la lista.
 */
export function locateReference(
  reference: string | undefined,
  definitionFiles: JsgDefinitionFile[],
): JsgDefinitionLocation | null {
  const location = splitExternalReference(reference ?? '');
  const file = definitionFiles.find((candidate) => candidate.name === location?.file);
  return location && file && location.rest === '' ? { file: file.name, definition: location.definition } : null;
}

/** Indica si el campo, o los elementos de su array, son una referencia. */
export function usesReference(field: JsgField): boolean {
  return field.type === 'ref' || (field.type === 'array' && field.itemType === 'ref');
}

/** Texto de `$ref`, o undefined si aún no se ha elegido o la definición ya no existe. */
export function getReference(field: JsgField, definitions: JsgField[]): string | undefined {
  if (field.definitionId === undefined) {
    return field.reference || undefined;
  }
  const definition = definitions.find((candidate) => candidate.id === field.definitionId);
  return definition && buildDefinitionReference(definition.name);
}

/** Lee una `$ref`. Si es de una definición de este esquema queda enlazada a ella, y la sigue si cambia de nombre. */
export function parseReference(reference: string, definitions: JsgField[]): Pick<JsgField, 'definitionId' | 'reference'> {
  const definition = definitions.find((candidate) => buildDefinitionReference(candidate.name) === reference);
  return definition ? { definitionId: definition.id } : { reference };
}

/** Por qué la referencia no sale en el esquema, o null si está bien o el campo no usa ninguna. */
export function findReferenceProblem(field: JsgField, definitions: JsgField[]): string | null {
  if (!usesReference(field) || getReference(field, definitions) !== undefined) {
    return null;
  }
  return field.definitionId === undefined ? 'Falta elegir la definición' : 'La definición que usaba ya no existe';
}

/** Textos que hay en un contenido escrito a mano, a cualquier nivel: ahí puede haber una `$ref`. */
function listTexts(content: unknown): string[] {
  if (typeof content === 'string') {
    return [content];
  }
  return content !== null && typeof content === 'object' ? Object.values(content).flatMap(listTexts) : [];
}

/** Textos de un campo en los que puede haber una `$ref`, sin contar los de sus hijos. */
function listFieldTexts(field: JsgField): string[] {
  return listTexts([
    usesReference(field) && field.definitionId === undefined ? field.reference : undefined,
    field.type === 'custom' ? field.customSchema : undefined,
    field.type === 'array' && field.itemType === 'custom' ? field.customItems : undefined,
    field.otherKeywords,
    field.itemKeywords,
  ]);
}

/** Recorre los campos y sus hijos, con su ruta. Uno sin nombre, como una opción, se llama como su tipo. */
export function visitFields(fields: JsgField[], visit: (field: JsgField, path: string) => void, parentPath = ''): void {
  for (const field of fields) {
    const path = parentPath + (field.name || field.type);
    visit(field, path);
    visitFields(field.children, visit, `${path}.`);
  }
}

/** Añade un campo a los que usan algo, sin repetirlo. */
function addUser(users: Map<string, string[]>, key: string, path: string): void {
  const paths = users.get(key) ?? [];
  if (!paths.includes(path)) {
    users.set(key, [...paths, path]);
  }
}

/**
 * Campos que usan cada definición (por su `id`), con su ruta, como `cliente.telefono`. También los que la nombran en un
 * JSON escrito a mano. No cuenta que una definición se use a sí misma: eso no impide borrarla.
 */
export function listDefinitionUsers(
  rootFields: JsgField[],
  definitions: JsgField[],
  rootKeywords: JsgKeywords,
): Map<string, string[]> {
  const users = new Map<string, string[]>();
  const references = definitions.map(({ id, name }) => ({ id, reference: buildDefinitionReference(name) }));
  const findIds = (text: string) => {
    const [reference] = /^#\/\$defs\/[^/]+/.exec(text) ?? [];
    return reference === undefined
      ? []
      : references.filter((candidate) => candidate.reference === reference).map(({ id }) => id);
  };
  const addUsers = (fields: JsgField[], ownerId?: string) =>
    visitFields(fields, (field, path) => {
      const linkedIds = usesReference(field) && field.definitionId !== undefined ? [field.definitionId] : [];
      for (const definitionId of [...linkedIds, ...listFieldTexts(field).flatMap(findIds)]) {
        if (definitionId !== ownerId) {
          addUser(users, definitionId, path);
        }
      }
    });

  listTexts(rootKeywords)
    .flatMap(findIds)
    .forEach((definitionId) => addUser(users, definitionId, ROOT_PATH));
  addUsers(rootFields);
  definitions.forEach((definition) => addUsers([definition], definition.id));
  return users;
}

/** Partes de una `$ref` a una definición de otro fichero, o a algo de dentro de ella. Null si tiene otra forma. */
function splitExternalReference(reference: string): ExternalReferenceParts | null {
  const [, address, escapedName, rest] = /^([^#]+)#\/\$defs\/([^/]+)(\/.*)?$/.exec(reference) ?? [];
  if (address === undefined) {
    return null;
  }
  try {
    const file = decodeURI(address).split('/').pop()?.replace(/%23/g, '#') ?? '';
    const definition = decodeURIComponent(escapedName).replace(/~1/g, '/').replace(/~0/g, '~');
    return { file, definition, address, rest: rest ?? '' };
  } catch {
    // Un % suelto no se puede interpretar.
    return null;
  }
}

/** Campos de un documento que usan definiciones de otro fichero, `file`: las rutas de cada definición, por su nombre. */
export function findExternalUsers({ fields, definitions, rootKeywords }: JsgDocument, file: string): Map<string, string[]> {
  const users = new Map<string, string[]>();
  const addUsers = (texts: string[], path: string) => {
    for (const text of texts) {
      const location = splitExternalReference(text);
      if (location?.file === file) {
        addUser(users, location.definition, path);
      }
    }
  };
  addUsers(listTexts(rootKeywords), ROOT_PATH);
  visitFields([...fields, ...definitions], (field, path) => addUsers(listFieldTexts(field), path));
  return users;
}

/**
 * Cambia en un documento los nombres de las definiciones de otro fichero, `file`, que han cambiado (`newNames`: del
 * nombre que usa el documento al nuevo). Devuelve el mismo documento si no usa ninguna.
 */
export function renameExternalReferences(document: JsgDocument, file: string, newNames: Map<string, string>): JsgDocument {
  if (newNames.size === 0) {
    return document;
  }
  const renameText = (text: string): string => {
    const location = splitExternalReference(text);
    const newName = location?.file === file ? newNames.get(location.definition) : undefined;
    return location && newName !== undefined ? location.address + buildDefinitionReference(newName) + location.rest : text;
  };
  const renameIn = <Content>(content: Content): Content => mapTexts(content, renameText) as Content;
  const renameField = (field: JsgField): JsgField =>
    keepIfEqual(field, {
      reference: field.definitionId === undefined ? renameIn(field.reference) : field.reference,
      customSchema: renameIn(field.customSchema),
      customItems: renameIn(field.customItems),
      otherKeywords: renameIn(field.otherKeywords),
      itemKeywords: renameIn(field.itemKeywords),
      children: mapKeeping(field.children, renameField),
    });
  return keepIfEqual(document, {
    fields: mapKeeping(document.fields, renameField),
    definitions: mapKeeping(document.definitions, renameField),
    rootKeywords: renameIn(document.rootKeywords),
  });
}

/** Cambia los textos de un contenido, a cualquier nivel. Lo que no cambia sigue siendo el mismo objeto. */
function mapTexts(content: unknown, change: (text: string) => string): unknown {
  if (typeof content === 'string') {
    return change(content);
  }
  if (Array.isArray(content)) {
    return mapKeeping(content, (item) => mapTexts(item, change));
  }
  if (content !== null && typeof content === 'object') {
    const entries = Object.entries(content);
    const newEntries = mapKeeping(entries, (entry) => {
      const newValue = mapTexts(entry[1], change);
      return newValue === entry[1] ? entry : ([entry[0], newValue] as [string, unknown]);
    });
    return newEntries === entries ? content : Object.fromEntries(newEntries);
  }
  return content;
}

/** Como `map`, pero devuelve la misma lista si no cambia ningún elemento. */
function mapKeeping<Item>(items: Item[], change: (item: Item) => Item): Item[] {
  const newItems = items.map(change);
  return newItems.some((item, index) => item !== items[index]) ? newItems : items;
}

/** El objeto con los cambios, o el mismo si ya tenía esos valores. */
function keepIfEqual<Target extends object>(target: Target, changes: Partial<Target>): Target {
  const changedEntries = Object.entries(changes).filter(([key, value]) => target[key as keyof Target] !== value);
  return changedEntries.length > 0 ? { ...target, ...Object.fromEntries(changedEntries) } : target;
}
