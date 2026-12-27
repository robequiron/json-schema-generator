import { JsgField } from '../models/field.model';
import { createField } from './field-tree.utils';
import { createId } from './id.utils';

export const DEFAULT_DEFINITION_NAME = 'nuevaDefinicion';

/** Crea una definición con todo lo que tiene un campo. Sus hijos conservan el `id`, porque pasan a estar en ella. */
export function createDefinitionFrom(field: JsgField, isOption: boolean, definitions: JsgField[]): JsgField {
  const baseName = isOption ? toPropertyName(field.name) : field.name;
  return {
    ...field,
    id: createId(),
    name: createField(definitions, baseName || DEFAULT_DEFINITION_NAME).name,
    // El nombre de una opción es su `title`.
    title: (isOption && field.name.trim()) || field.title,
    required: false,
  };
}

/** Lo que queda en el sitio del campo: su nombre, si es requerido y la referencia. Conserva el `id`, que usan las reglas. */
export function createReferenceTo(definition: JsgField, field: JsgField): JsgField {
  return {
    id: field.id,
    name: field.name,
    type: 'ref',
    required: field.required,
    description: '',
    definitionId: definition.id,
    children: [],
  };
}

/** Pasa un texto a nombre de propiedad: «Acción de menú» es `accionDeMenu`. */
function toPropertyName(text: string): string {
  const words = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[A-Za-z0-9]+/g) ?? [];
  return words
    .map((word, position) => (position === 0 ? word[0].toLowerCase() : word[0].toUpperCase()) + word.slice(1))
    .join('');
}
