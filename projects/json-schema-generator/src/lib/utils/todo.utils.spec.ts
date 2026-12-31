import { JsgField } from '../models/field.model';
import { buildMapNodes } from './field-map.utils';
import { convertFromOptions, convertToOptions } from './field-tree.utils';
import { buildJsonSchema } from './json-schema.builder';
import { parseJsonSchema } from './json-schema.parser';
import { applyTodos, buildTodos, listTodos } from './todo.utils';

describe('pendientes', () => {
  const TEXT = { type: 'string' };
  const SCHEMA = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {
      'a/b~c': TEXT,
      cliente: { type: 'object', properties: { fijo: { $ref: '#/$defs/telefono' } } },
      lineas: { type: 'array', items: { type: 'object', properties: { precio: TEXT } } },
      varios: { oneOf: [TEXT, { type: 'number' }] },
      lista: { type: 'array', items: { oneOf: [TEXT, { type: 'number' }] } },
      par: { type: 'array', prefixItems: [TEXT, { type: 'number' }] },
      junto: { allOf: [{ $ref: '#/$defs/telefono' }, { type: 'object', properties: { mas: TEXT } }] },
      libre: true,
    },
    $defs: { telefono: TEXT },
  };
  const NOTES = {
    '#': 'Revisar con el equipo',
    '#/properties/a~1b~0c': 'Falta el patrón',
    '#/properties/cliente/properties/fijo': 'Quitarlo',
    '#/properties/lineas/items/properties/precio': 'Dos\nlíneas',
    '#/properties/varios/oneOf/1': 'Un mínimo',
    '#/properties/lista/items/oneOf/0': 'Un formato',
    '#/properties/par/prefixItems/1': 'Pensarlo',
    '#/properties/junto/allOf/1/properties/mas': 'Más',
    '#/properties/libre': 'Decidir el tipo',
    '#/$defs/telefono': 'Con prefijo',
  };
  const document = applyTodos(parseJsonSchema(SCHEMA), NOTES);
  const { fields, rules, ui, rootKeywords, definitions } = document;

  it('se guardan aparte y se vuelven a leer, sin salir en el esquema', () => {
    expect(document.todo).toBe('Revisar con el equipo');
    expect(fields[0].todo).toBe('Falta el patrón');
    expect(buildTodos(document)).toEqual(NOTES);
    expect(buildJsonSchema(fields, rules, ui, rootKeywords, definitions) as unknown).toEqual(SCHEMA);
    expect(buildTodos(parseJsonSchema(SCHEMA))).toEqual({});
  });

  it('se listan con la ruta y el id de su campo', () => {
    const todos = listTodos(document);
    expect(todos.length).toBe(10);
    expect(todos[0]).toEqual({ fieldId: null, path: 'la raíz', isInDefinitions: false, text: 'Revisar con el equipo' });
    expect(todos[2]).toEqual({
      fieldId: fields[1].children[0].id,
      path: 'cliente.fijo',
      isInDefinitions: false,
      text: 'Quitarlo',
    });
    expect(todos[9].isInDefinitions).toBeTrue();
  });

  it('pasan a la raíz si su sitio ya no existe', () => {
    const changedDocument = applyTodos(parseJsonSchema(SCHEMA), { '#': 'Una', '#/properties/viejo': 'Otra' });
    expect(changedDocument.todo).toBe('Una\n#/properties/viejo (ya no está): Otra');
  });

  it('no se leen si no son notas', () => {
    for (const notes of [null, [], 'texto', { '#': 1 }]) {
      expect(() => applyTodos(parseJsonSchema(SCHEMA), notes)).toThrowError(/Lo pendiente/);
    }
  });

  it('se ven en el mapa', () => {
    const [node] = buildMapNodes([{ ...fields[0], deprecated: true }], []);
    expect(node.reference?.property).toBe('string · obsoleto · pendiente');
    expect(node.url).toContain('Pendiente: Falta el patrón');
  });

  it('no se pierden ni se repiten al pasar a varios tipos y volver', () => {
    const field: JsgField = { ...fields[0], type: 'oneOf', ...convertToOptions(fields[0]) };
    expect([field.todo, field.children[0].todo]).toEqual(['Falta el patrón', undefined]);
    const children = [{ ...field.children[0], todo: 'Otra' }];
    expect(convertFromOptions({ ...field, children }, 'string').todo).toBe('Falta el patrón\nOtra');
  });
});
