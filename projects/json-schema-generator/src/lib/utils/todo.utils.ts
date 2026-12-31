import { JsgDocument } from '../models/document.model';
import { JsgField } from '../models/field.model';
import { JsgTodo, JsgTodoNotes } from '../models/todo.model';
import { hasOptions, hasParts, hasPositions } from './field-tree.utils';
import { ROOT_PATH, visitFields } from './reference.utils';

const ROOT_POINTER = '#';

/** Todo lo pendiente de un esquema: lo de la raíz, lo de las propiedades y lo de las definiciones, en ese orden. */
export function listTodos({ fields, definitions, todo: rootTodo }: JsgDocument): JsgTodo[] {
  const todos: JsgTodo[] = [];
  const addTodo = (todo: JsgTodo) => {
    if (todo.text.trim() !== '') {
      todos.push(todo);
    }
  };
  const addFields = (someFields: JsgField[], isInDefinitions: boolean) =>
    visitFields(someFields, ({ id, todo }, path) => addTodo({ fieldId: id, path, isInDefinitions, text: todo ?? '' }));

  addTodo({ fieldId: null, path: ROOT_PATH, isInDefinitions: false, text: rootTodo ?? '' });
  addFields(fields, false);
  addFields(definitions, true);
  return todos;
}

/** Lo pendiente de un esquema, para guardarlo aparte. Vacío si no hay nada. */
export function buildTodos(document: JsgDocument): JsgTodoNotes {
  const pointers = listPointers(document);
  const notes: JsgTodoNotes = {};
  for (const { fieldId, text } of listTodos(document)) {
    const pointer = fieldId === null ? ROOT_POINTER : pointers.get(fieldId) ?? ROOT_POINTER;
    // Dos propiedades con el nombre repetido son el mismo sitio.
    notes[pointer] = notes[pointer] === undefined ? text : `${notes[pointer]}\n${text}`;
  }
  return notes;
}

/**
 * Pone en un esquema lo pendiente que se guardó aparte. Si un sitio ya no existe, porque el esquema se cambió con otro
 * programa, su nota pasa a la raíz para que no se pierda. Lanza un error si no son notas.
 */
export function applyTodos(document: JsgDocument, notes: unknown): JsgDocument {
  if (!isTodoNotes(notes)) {
    throw new Error('Lo pendiente tiene que ser un objeto con un texto para cada sitio del esquema.');
  }
  const pointers = listPointers(document);
  const lastIds = new Map([...pointers].map(([fieldId, pointer]) => [pointer, fieldId]));
  const textsById = new Map<string, string>();
  const rootTexts: string[] = [];
  for (const [pointer, text] of Object.entries(notes)) {
    const fieldId = lastIds.get(pointer);
    if (fieldId !== undefined) {
      textsById.set(fieldId, text);
    } else {
      rootTexts.push(pointer === ROOT_POINTER ? text : `${pointer} (ya no está): ${text}`);
    }
  }
  const addTodo = (field: JsgField): JsgField => {
    const todo = textsById.get(field.id);
    return { ...field, children: field.children.map(addTodo), ...(todo && { todo }) };
  };
  return {
    ...document,
    fields: document.fields.map(addTodo),
    definitions: document.definitions.map(addTodo),
    todo: rootTexts.join('\n') || undefined,
  };
}

/** Sitio de cada campo en el esquema (JSON Pointer), por su `id`. */
function listPointers({ fields, definitions }: JsgDocument): Map<string, string> {
  const pointers = new Map<string, string>();
  const addPointer = (field: JsgField, pointer: string) => {
    pointers.set(field.id, pointer);
    const itemsPointer = field.type === 'array' && !hasPositions(field) ? `${pointer}/items` : pointer;
    const optionsKeyword = hasPositions(field) ? 'prefixItems' : hasParts(field) ? 'allOf' : 'oneOf';
    field.children.forEach((child, position) =>
      addPointer(
        child,
        hasOptions(field) ? `${itemsPointer}/${optionsKeyword}/${position}` : `${itemsPointer}/properties/${escapeSegment(child.name)}`,
      ),
    );
  };
  fields.forEach((field) => addPointer(field, `#/properties/${escapeSegment(field.name)}`));
  definitions.forEach((definition) => addPointer(definition, `#/$defs/${escapeSegment(definition.name)}`));
  return pointers;
}

function escapeSegment(name: string): string {
  return name.replace(/~/g, '~0').replace(/\//g, '~1');
}

function isTodoNotes(notes: unknown): notes is JsgTodoNotes {
  return (
    typeof notes === 'object' &&
    notes !== null &&
    !Array.isArray(notes) &&
    Object.values(notes).every((text) => typeof text === 'string')
  );
}
