import Ajv2020 from 'ajv/dist/2020';

import { JsgField } from '../models/field.model';
import { createDefinitionsNode } from './field-map.utils';
import { buildJsonSchema } from './json-schema.builder';
import { parseJsonSchema } from './json-schema.parser';
import { findOmissions } from './omission.utils';
import { findDefinitionUsers, locateReference } from './reference.utils';
import { keepOriginalStyle } from './schema-compare.utils';

function createTestField(name: string, changes: Partial<JsgField> = {}): JsgField {
  return { id: name, name, type: 'string', required: false, description: '', children: [], ...changes };
}

/** Abre un esquema y lo guarda sin tocarlo: tiene que salir el mismo texto. */
function expectSameText(schema: unknown) {
  const document = parseJsonSchema(schema);
  const { fields, rules, ui, rootKeywords, definitions } = document;
  const saved = keepOriginalStyle(buildJsonSchema(fields, rules, ui, rootKeywords, definitions), schema);
  expect(JSON.stringify(saved, null, 1)).toBe(JSON.stringify(schema, null, 1));
  return document;
}

describe('definiciones ($defs y $ref)', () => {
  const PHONE = createTestField('telefono', { id: 'def', minLength: 9 });

  it('las propiedades, los elementos de un array y las opciones pueden usar una definición', () => {
    const fields = [
      createTestField('movil', { type: 'ref', definitionId: 'def', description: 'Personal', required: true }),
      createTestField('otros', { type: 'array', itemType: 'ref', definitionId: 'def', minItems: 1 }),
      createTestField('aviso', { type: 'oneOf', children: [createTestField('', { type: 'ref', definitionId: 'def' })] }),
      createTestField('icono', { type: 'ref', reference: 'utils.json#/$defs/icono' }),
    ];
    const schema = buildJsonSchema(fields, [], {}, {}, [PHONE]);
    expect(schema.properties).toEqual({
      movil: { $ref: '#/$defs/telefono', description: 'Personal' },
      otros: { type: 'array', items: { $ref: '#/$defs/telefono' }, minItems: 1 },
      aviso: { oneOf: [{ $ref: '#/$defs/telefono' }] },
      icono: { $ref: 'utils.json#/$defs/icono' },
    });
    expect(schema.$defs).toEqual({ telefono: { type: 'string', minLength: 9 } });
  });

  it('Ajv resuelve las referencias, también con nombres raros y con una definición que se usa a sí misma', () => {
    for (const name of ['nodo', 'a/b~c', 'dirección #1 100%', 'fhir:Nodo']) {
      const definition = createTestField(name, {
        id: 'nodo',
        type: 'object',
        children: [
          createTestField('valor', { type: 'integer', required: true }),
          createTestField('hijos', { type: 'array', itemType: 'ref', definitionId: 'nodo' }),
        ],
      });
      const schema = buildJsonSchema([createTestField('arbol', { type: 'ref', definitionId: 'nodo' })], [], {}, {}, [definition]);
      const validate = new Ajv2020().compile(schema);
      expect(validate({ arbol: { valor: 1, hijos: [{ valor: 2 }] } })).withContext(name).toBeTrue();
      expect(validate({ arbol: { valor: 1, hijos: [{ valor: 'x' }] } })).withContext(name).toBeFalse();
      expect(expectSameText(JSON.parse(JSON.stringify(schema))).fields[0].definitionId).withContext(name).toBeDefined();
    }
  });

  it('al cambiar el nombre de una definición, sus referencias la siguen', () => {
    const document = parseJsonSchema({
      type: 'object',
      properties: { uno: { $ref: '#/$defs/a' }, lista: { type: 'array', items: { $ref: '#/$defs/a' } } },
      $defs: { b: { type: 'object', properties: { dentro: { $ref: '#/$defs/a' } } }, a: { type: 'string' } },
    });
    document.definitions[1].name = 'nueva';
    const text = JSON.stringify(buildJsonSchema(document.fields, [], {}, {}, document.definitions));
    expect(text.match(/#\/\$defs\/nueva/g)?.length).toBe(3);
    expect(text).not.toContain('#/$defs/a"');
  });

  it('abre y guarda igual un fichero que solo tiene definiciones, y se le pueden añadir propiedades', () => {
    const schema = {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      $defs: {
        zona: { type: 'array', items: { $ref: '#/$defs/campo' }, title: 'Zona' },
        campo: {
          type: 'object',
          properties: { icono: { $ref: 'utils.json#/$defs/icono', description: 'Icono' }, zona: { $ref: '#/$defs/zona' } },
          required: ['icono'],
          allOf: [{ if: { properties: { icono: { const: 'x' } } }, then: { required: ['zona'] } }],
        },
        base: { $ref: '#/$defs/campo', $comment: 'Con más', properties: { icono: true } },
        libre: true,
      },
    };
    const document = expectSameText(schema);
    expect(document.fields).toEqual([]);
    expect(document.definitions.map((definition) => definition.type)).toEqual(['array', 'object', 'ref', 'custom']);
    expect(document.definitions[1].children[1].definitionId).toBe(document.definitions[0].id);

    const edited = buildJsonSchema([createTestField('a')], [], {}, document.rootKeywords, document.definitions);
    expect(Object.keys(keepOriginalStyle(edited, schema))).toEqual(['$schema', '$defs', 'type', 'properties']);
  });

  it('una raíz de tipo object sin propiedades sigue igual', () => {
    expectSameText({ type: 'object', $defs: { a: { type: 'string' } } });
    expectSameText({ type: 'object', properties: {}, $defs: { a: { type: 'string' } } });
    expectSameText({ type: 'object', $defs: {} });
  });

  it('una referencia sin definición no sale, y se avisa', () => {
    const fields = [
      createTestField('sinElegir', { type: 'ref' }),
      createTestField('perdida', { type: 'array', itemType: 'ref', definitionId: 'borrada' }),
    ];
    expect(buildJsonSchema(fields).properties).toEqual({ sinElegir: {}, perdida: { type: 'array', items: {} } });
    const omissions = findOmissions(fields, [], [PHONE, { ...PHONE, id: 'otra' }]);
    expect(omissions.length).toBe(3);
    expect(omissions[0]).toContain('falta elegir');
    expect(omissions[1]).toContain('ya no existe');
    expect(omissions[2]).toContain('varias definiciones llamadas «telefono»');
  });

  it('reconoce el fichero de una referencia por su nombre, sin la carpeta', () => {
    const files = [{ name: 'utils.json', definitions: ['icono'] }];
    const location = { file: 'utils.json', definition: 'icono' };
    expect(locateReference('utils.json#/$defs/icono', files)).toEqual(location);
    expect(locateReference('../comun/utils.json#/$defs/icono', files)).toEqual(location);
    for (const reference of [undefined, '', '#/$defs/icono', 'otro.json#/$defs/icono', 'utils.json', 'utils.json#/$defs/%']) {
      expect(locateReference(reference, files)).withContext(String(reference)).toBeNull();
    }
  });

  it('sabe qué campos usan una definición, también desde un JSON escrito a mano', () => {
    const fields = [
      createTestField('movil', { type: 'ref', definitionId: 'def' }),
      createTestField('aMano', { type: 'custom', customSchema: { anyOf: [{ $ref: '#/$defs/telefono' }] } }),
      createTestField('otro', { type: 'custom', customSchema: { $ref: '#/$defs/telefonoFijo' } }),
      createTestField('antes', { type: 'string', definitionId: 'def' }),
    ];
    const definitions = [
      { ...PHONE, children: [createTestField('ella', { type: 'ref', definitionId: 'def' })] },
      createTestField('contacto', { type: 'object', children: [createTestField('fijo', { type: 'ref', definitionId: 'def' })] }),
    ];
    expect(findDefinitionUsers(definitions[0], fields, definitions, {})).toEqual(['movil', 'aMano', 'contacto.fijo']);
    expect(findDefinitionUsers(definitions[0], [], definitions, { allOf: [{ $ref: '#/$defs/telefono' }] })).toEqual(['la raíz', 'contacto.fijo']);
    expect(findDefinitionUsers(definitions[1], fields, definitions, {})).toEqual([]);
  });

  it('en el mapa las definiciones tienen su propio estado, y no sus propiedades ni las que tienen un error', () => {
    const address = createTestField('direccion', { type: 'object', children: [createTestField('calle')] });
    const repeated = [createTestField('igual', { id: 'uno' }), createTestField('igual', { id: 'dos' })];
    const node = createDefinitionsNode([address, ...repeated]);
    expect([node, ...node.children].map(({ status }) => status as string)).toEqual(['definition', 'definition', 'error', 'error']);
    expect(node.children[0].children[0].status).toBe('loaded');
  });
});
