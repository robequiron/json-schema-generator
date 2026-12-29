import { JsgField } from '../models/field.model';
import { PendingField } from '../models/typescript-import.model';

/** Nota (`$comment`) que lleva en el esquema un objeto provisional, delante del nombre de su tipo. */
const PENDING_PREFIX = 'Pendiente de completar con el tipo ';

/** Palabra clave que marca un objeto como provisional. */
export function buildPendingKeywords(typeName: string): JsgField['otherKeywords'] {
  return { $comment: PENDING_PREFIX + typeName };
}

/** Tipo de TypeScript que falta por pegar en un campo, o null si no es provisional. */
export function getPendingType(field: JsgField): string | null {
  const isObject = field.type === 'object' || (field.type === 'array' && field.itemType === 'object');
  const comment = isObject ? field.otherKeywords?.['$comment'] : undefined;
  return typeof comment === 'string' && comment.startsWith(PENDING_PREFIX) ? comment.slice(PENDING_PREFIX.length) : null;
}

/** Quita la marca de provisional. */
export function removePendingMark(field: JsgField): JsgField {
  if (getPendingType(field) === null) {
    return field;
  }
  const { $comment, ...otherKeywords } = field.otherKeywords ?? {};
  return { ...field, otherKeywords: Object.keys(otherKeywords).length > 0 ? otherKeywords : undefined };
}

/** Busca los objetos provisionales, a cualquier profundidad. */
export function findPendingFields(fields: JsgField[], parentPath = ''): PendingField[] {
  return fields.flatMap((field) => {
    const path = parentPath + (field.name || field.type);
    const typeName = getPendingType(field);
    return [...(typeName === null ? [] : [{ fieldId: field.id, path, typeName }]), ...findPendingFields(field.children, `${path}.`)];
  });
}
