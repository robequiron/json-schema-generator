import Ajv2020 from 'ajv/dist/2020';

import { JsgField } from '../models/field.model';
import { SchemaStoreService } from '../services/schema-store.service';
import { buildMapNodes } from './field-map.utils';
import { buildJsonSchema } from './json-schema.builder';
import { parseJsonSchema } from './json-schema.parser';
import { findFieldAtPointer } from './schema-pointer.utils';

function createTestField(name: string, changes: Partial<JsgField> = {}): JsgField {
  return { id: `id-${name}`, name, type: 'string', required: false, description: '', children: [], ...changes };
}

const BASE = createTestField('Base', {
  type: 'object',
  children: [createTestField('ruta', { required: true }), createTestField('recurso')],
});
const TEXTS = createTestField('Textos', { type: 'object', children: [createTestField('prefix'), createTestField('suffix')] });
const COMBINED = createTestField('Completa', {
  type: 'allOf',
  children: [
    createTestField('', { id: 'id-parte1', type: 'ref', definitionId: 'id-Base' }),
    createTestField('Los textos', { id: 'id-parte2', type: 'ref', definitionId: 'id-Textos' }),
  ],
});
const DEFINITIONS = [BASE, TEXTS, COMBINED];
const FIELDS = [createTestField('dato', { type: 'ref', definitionId: 'id-Completa' })];

function createStore(fields: JsgField[], definitions: JsgField[] = []): { store: SchemaStoreService; read: () => JsgField[] } {
  const store = new SchemaStoreService();
  store.loadDefinitions(definitions);
  store.loadFields(fields);
  let currentFields: JsgField[] = [];
  store.fields$.subscribe((newFields) => (currentFields = newFields));
  return { store, read: () => currentFields };
}

describe('combinaciones (allOf)', () => {
  const schema = buildJsonSchema(FIELDS, [], {}, {}, DEFINITIONS);

  it('genera un allOf con sus partes, y Ajv exige que se cumplan todas', () => {
    expect(schema.$defs?.['Completa']).toEqual({
      allOf: [{ $ref: '#/$defs/Base' }, { $ref: '#/$defs/Textos', title: 'Los textos' }],
    });
    const validate = new Ajv2020().compile(schema);
    expect(validate({ dato: { ruta: 'a', prefix: 'b' } })).toBeTrue();
    expect(validate({ dato: { prefix: 'b' } })).toBeFalse();
    expect(validate({ dato: { ruta: 'a', prefix: 1 } })).toBeFalse();
  });

  it('se lee igual, con sus partes enlazadas a las definiciones', () => {
    const { fields, rules, rootKeywords, definitions } = parseJsonSchema(schema);
    const [, , combined] = definitions;
    expect(combined.type).toBe('allOf');
    expect(combined.children.map((part) => [part.type, part.name, part.definitionId])).toEqual([
      ['ref', '', definitions[0].id],
      ['ref', 'Los textos', definitions[1].id],
    ]);
    expect(buildJsonSchema(fields, rules, {}, rootKeywords, definitions)).toEqual(schema);
  });

  it('las reglas de un objeto no se confunden con una combinación, y lo que va al lado se conserva', () => {
    const properties = {
      reglas: { allOf: [{ if: { required: ['a'] }, then: { required: ['b'] } }] },
      objeto: { type: 'object', properties: {}, allOf: [{ $ref: '#/$defs/x' }] },
      cerrada: { allOf: [{ $ref: '#/$defs/x' }], unevaluatedProperties: false },
    };
    const { fields, rules, rootKeywords } = parseJsonSchema({ type: 'object', properties });
    expect(fields.map((field) => field.type)).toEqual(['custom', 'object', 'allOf']);
    expect(buildJsonSchema(fields, rules, {}, rootKeywords).properties).toEqual(properties as never);
  });

  it('en el mapa cuelgan sus partes, y se llega a ellas desde el JSON', () => {
    const [, , node] = buildMapNodes(DEFINITIONS, DEFINITIONS);
    expect(node.reference?.property).toBe('combinación');
    expect(node.children.map((part) => [part.file, part.reference?.property])).toEqual([
      ['$ref Base', 'parte'],
      ['Los textos', '$ref Textos'],
    ]);
    expect(findFieldAtPointer(FIELDS, DEFINITIONS, '#/$defs/Completa/allOf/1/$ref')?.id).toBe('id-parte2');
  });

  it('al elegir el tipo conserva un objeto o una referencia como primera parte, y no un texto', () => {
    const { store, read } = createStore([BASE, createTestField('texto', { minLength: 2 })]);
    store.updateField('id-Base', { type: 'allOf' });
    store.updateField('id-texto', { type: 'allOf' });
    const [objectField, textField] = read();
    expect(objectField.children.map((part) => part.type)).toEqual(['object', 'ref']);
    expect(objectField.children[0].children).toEqual(BASE.children);
    expect(textField.children.map((part) => part.type)).toEqual(['ref', 'ref']);

    store.addField('id-Base');
    expect(read()[0].children.map((part) => part.type)).toEqual(['object', 'ref', 'ref']);
    store.updateField('id-Base', { type: 'oneOf' });
    expect(read()[0].children.length).toBe(3);
    store.updateField('id-Base', { type: 'object' });
    expect(read()[0].children).toEqual(BASE.children);
  });

  it('una parte no puede usar la definición en la que está', () => {
    const { store } = createStore(FIELDS, DEFINITIONS);
    expect(store.isPart('id-parte1')).toBeTrue();
    expect(store.findCombinationId('id-parte1')).toBe('id-Completa');
    expect(store.findCombinationId('id-dato')).toBe('id-dato');
  });
});
