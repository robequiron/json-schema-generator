import { JsgDefinitionFile, JsgDefinitionLocation } from '../models/definition-file.model';
import { JsgField } from '../models/field.model';
import { JsgKeywords } from '../models/schema.model';

const DEFINITIONS_PREFIX = '#/$defs/';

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
  const [, address, escapedName] = /^([^#]+)#\/\$defs\/([^/]+)$/.exec(reference ?? '') ?? [];
  if (address === undefined) {
    return null;
  }
  try {
    const fileName = decodeURI(address).split('/').pop()?.replace(/%23/g, '#');
    const file = definitionFiles.find((candidate) => candidate.name === fileName);
    const definition = decodeURIComponent(escapedName).replace(/~1/g, '/').replace(/~0/g, '~');
    return file ? { file: file.name, definition } : null;
  } catch {
    // Un % suelto no se puede interpretar.
    return null;
  }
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

/** Campos que usan una definición, con su ruta, como `cliente.telefono`, también si la nombran en un JSON escrito a mano. */
export function findDefinitionUsers(
  definition: JsgField,
  rootFields: JsgField[],
  definitions: JsgField[],
  rootKeywords: JsgKeywords,
): string[] {
  const reference = buildDefinitionReference(definition.name);
  const isNamedIn = (content: unknown) => {
    const text = JSON.stringify(content) ?? '';
    return text.includes(`"${reference}"`) || text.includes(`"${reference}/`);
  };
  const isUser = (field: JsgField) =>
    (usesReference(field) && (field.definitionId === definition.id || isNamedIn(field.reference))) ||
    (field.type === 'custom' && isNamedIn(field.customSchema)) ||
    (field.type === 'array' && field.itemType === 'custom' && isNamedIn(field.customItems)) ||
    isNamedIn([field.otherKeywords, field.itemKeywords]);
  const findUsers = (fields: JsgField[], parentPath = ''): string[] =>
    fields.flatMap((field) => {
      const path = parentPath + (field.name || field.type);
      return [...(isUser(field) ? [path] : []), ...findUsers(field.children, `${path}.`)];
    });

  // Que se use a sí misma no impide borrarla.
  const otherDefinitions = definitions.filter((candidate) => candidate.id !== definition.id);
  return [...new Set([...(isNamedIn(rootKeywords) ? ['la raíz'] : []), ...findUsers([...rootFields, ...otherDefinitions])])];
}
