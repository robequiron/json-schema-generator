import { JsgField } from '../models/field.model';
import { hasOptions, hasParts, hasPositions } from './field-tree.utils';

/** Partes de una regla: no cambian de objeto, así que sus propiedades son las del objeto que tiene la regla. */
const RULE_KEYWORDS = ['allOf', 'anyOf', 'oneOf', 'if', 'then', 'else', 'not'];

/**
 * Busca el campo al que pertenece un sitio del JSON Schema generado, dado por su JSON Pointer.
 * "#/properties/cliente/properties/nombre/maxLength" es de `nombre`. Devuelve null si es de la raíz.
 */
export function findFieldAtPointer(rootFields: JsgField[], definitions: JsgField[], pointer: string): JsgField | null {
  // Lo que hay antes de la primera "/" es la raíz, no un segmento.
  const segments = pointer.split('/').slice(1).map(decodeSegment);
  if (segments[0] === '$defs' && segments.length > 1) {
    const definition = definitions.filter((candidate) => candidate.name === segments[1]).pop();
    return definition ? findDeepestField(definition, definition.children, segments.slice(2)) : null;
  }
  return findDeepestField(null, rootFields, segments);
}

/** Baja por los segmentos mientras lleven a un hijo. Devuelve el último campo encontrado, o el de partida. */
function findDeepestField(field: JsgField | null, children: JsgField[], segments: string[]): JsgField | null {
  if (field && hasOptions(field)) {
    // Las de los elementos de un array están dentro de `items`.
    const optionSegments = field.type === 'array' && segments[0] === 'items' ? segments.slice(1) : segments;
    const option = findOption(field, optionSegments);
    return option ? findDeepestField(option, option.children, optionSegments.slice(2)) : field;
  }
  const nameIndex = findPropertyNameIndex(field, segments);
  if (nameIndex < 0) {
    return field;
  }
  // Con nombres repetidos, en el esquema solo sale la última propiedad.
  const property = children.filter((child) => child.name === segments[nameIndex]).pop();
  return property ? findDeepestField(property, property.children, segments.slice(nameIndex + 1)) : field;
}

/** Opción de un campo, parte o elemento según su posición: están en `oneOf`, `allOf` o `prefixItems`, en el mismo orden. */
function findOption(field: JsgField, [keyword, position]: string[]): JsgField | undefined {
  const optionsKeyword = hasPositions(field) ? 'prefixItems' : hasParts(field) ? 'allOf' : 'oneOf';
  return keyword === optionsKeyword ? field.children[Number(position)] : undefined;
}

/** Posición del nombre de la propiedad a la que llevan los segmentos, o -1 si no llevan a ninguna. */
function findPropertyNameIndex(field: JsgField | null, segments: string[]): number {
  let index = field?.type === 'array' && segments[0] === 'items' ? 1 : 0;
  while (RULE_KEYWORDS.includes(segments[index]) || /^\d+$/.test(segments[index])) {
    index++;
  }
  return segments[index] === 'properties' && index + 1 < segments.length ? index + 1 : -1;
}

/** Deshace el escape de JSON Pointer: "~1" es "/" y "~0" es "~". */
function decodeSegment(segment: string): string {
  return segment.replace(/~1/g, '/').replace(/~0/g, '~');
}
