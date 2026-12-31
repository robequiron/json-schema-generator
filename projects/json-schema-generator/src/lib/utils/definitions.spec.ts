import Ajv2020 from 'ajv/dist/2020';

import { JsgField } from '../models/field.model';
import { buildMapNodes, createDefinitionsNode } from './field-map.utils';
import { buildJsonSchema } from './json-schema.builder';
import { parseJsonSchema } from './json-schema.parser';
import { findOmissions } from './omission.utils';
import { findExternalUsers, listDefinitionUsers, locateReference, renameExternalReferences } from './reference.utils';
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
    const users = listDefinitionUsers(fields, definitions, {});
    expect([...users]).toEqual([['def', ['movil', 'aMano', 'contacto.fijo']]]);
    const rootKeywords = { allOf: [{ $ref: '#/$defs/telefono/properties/pais' }] };
    expect(listDefinitionUsers([], definitions, rootKeywords).get('def')).toEqual(['la raíz', 'contacto.fijo']);
  });

  describe('usadas desde otro fichero', () => {
    const document = parseJsonSchema({
      $id: 'pedido',
      type: 'object',
      properties: {
        movil: { $ref: '../comun/mis%20utils.json#/$defs/telefono' },
        otros: { type: 'array', items: { $ref: 'mis%20utils.json#/$defs/telefono' } },
        cliente: { type: 'object', properties: { fijo: { $ref: 'mis%20utils.json#/$defs/telefono' } } },
        dentro: { if: { $ref: 'mis%20utils.json#/$defs/telefono/properties/pais' } },
        parecida: { $ref: 'mis%20utils.json#/$defs/telefonoFijo' },
        suya: { $ref: '#/$defs/telefono' },
        ajena: { $ref: 'otro.json#/$defs/telefono' },
      },
      $defs: { telefono: { $ref: 'mis%20utils.json#/$defs/a~1b' } },
    });
    const rename = (names: [string, string][]) => renameExternalReferences(document, 'mis utils.json', new Map(names));

    it('se sabe qué campos las usan', () => {
      expect([...findExternalUsers(document, 'mis utils.json')]).toEqual([
        ['telefono', ['movil', 'otros', 'cliente.fijo', 'dentro']],
        ['telefonoFijo', ['parecida']],
        ['a/b', ['telefono']],
      ]);
      expect(findExternalUsers(document, 'nada.json').size).toBe(0);
    });

    it('al cambiar de nombre se cambian sus referencias, y nada más', () => {
      const { fields, rules, ui, rootKeywords, definitions } = rename([['telefono', 'tel/fono'], ['a/b', 'c']]);
      const schema = JSON.stringify(buildJsonSchema(fields, rules, ui, rootKeywords, definitions));
      const { fields: oldFields } = document;
      const oldSchema = JSON.stringify(buildJsonSchema(oldFields, rules, ui, rootKeywords, document.definitions));
      const expected = oldSchema
        .replace(/(mis%20utils\.json#\/\$defs\/)telefono(?=["/])/g, '$1tel~1fono')
        .replace('/a~1b"', '/c"');
      expect(schema).toBe(expected);
      expect(schema.match(/tel~1fono/g)?.length).toBe(4);
    });

    it('dos definiciones pueden intercambiar sus nombres', () => {
      const users = findExternalUsers(rename([['telefono', 'telefonoFijo'], ['telefonoFijo', 'telefono']]), 'mis utils.json');
      expect(users.get('telefono')).toEqual(['parecida']);
      expect(users.get('telefonoFijo')).toEqual(['movil', 'otros', 'cliente.fijo', 'dentro']);
    });

    it('si no usa las que cambian, el documento es el mismo', () => {
      expect(rename([['color', 'tono']])).toBe(document);
      expect(rename([])).toBe(document);
      expect(rename([['a/b', 'c']]).fields).toBe(document.fields);
    });
  });

  it('en el mapa las definiciones tienen su propio estado, y no sus propiedades ni las que tienen un error', () => {
    const address = createTestField('direccion', { type: 'object', children: [createTestField('calle')] });
    const repeated = [createTestField('igual', { id: 'uno' }), createTestField('igual', { id: 'dos' })];
    const node = createDefinitionsNode([address, ...repeated], new Map([['direccion', 2], ['uno', 1]]));
    const lines = node.children.map(({ reference }) => reference?.property);
    expect(lines).toEqual(['object · 2 usos', 'string · 1 uso', 'string · sin usar']);
    expect([node, ...node.children].map(({ status }) => status as string)).toEqual(['definition', 'definition', 'error', 'error']);
    expect(node.children[0].children[0].status).toBe('loaded');
  });

  it('en el mapa lo obsoleto tiene su propio estado, también una definición, salvo si tiene un error', () => {
    const fields = [
      createTestField('viejo', { deprecated: true }),
      createTestField('actual'),
      createTestField('igual', { id: 'uno', deprecated: true }),
      createTestField('igual', { id: 'dos' }),
    ];
    const nodes = buildMapNodes(fields, []);
    expect(nodes.map(({ status }) => status as string)).toEqual(['deprecated', 'loaded', 'error', 'error']);
    expect(nodes.map(({ reference }) => reference?.property)).toEqual(['string · obsoleto', 'string', 'string · obsoleto', 'string']);
    const [definition] = createDefinitionsNode([{ ...PHONE, deprecated: true }]).children;
    expect(definition.status as string).toBe('deprecated');
    expect(definition.reference?.property).toBe('string · obsoleto · sin usar');
  });

  it('en el mapa lo oculto en el formulario tiene su propio estado, salvo si es obsoleto o tiene un error', () => {
    const ui = { oculto: true };
    const fields = [
      createTestField('caja', { type: 'object', ui, children: [createTestField('dentro'), createTestField('otro', { ui })] }),
      createTestField('visible', { ui: { oculto: false } }),
      createTestField('viejo', { ui, deprecated: true }),
      createTestField('igual', { id: 'uno', ui }),
      createTestField('igual', { id: 'dos' }),
    ];
    const nodes = buildMapNodes(fields, [], 1, [], undefined, ['oculto']);
    expect(nodes.map(({ status }) => status as string)).toEqual(['hidden', 'loaded', 'deprecated', 'error', 'error']);
    expect(nodes[0].reference?.property).toBe('object · oculto');
    expect(nodes[0].url).toContain('Oculto en el formulario');
    expect(nodes[2].reference?.property).toBe('string · obsoleto · oculto');
    expect(nodes[0].children.map(({ status }) => status as string)).toEqual(['loaded', 'hidden']);
    const [definition] = createDefinitionsNode([{ ...PHONE, ui }], undefined, ['oculto']).children;
    expect(definition.status as string).toBe('hidden');
    // Sin ninguna propiedad que oculte, es un valor más.
    expect(buildMapNodes(fields, [])[0].status).toBe('loaded');
  });

  it('en el mapa las referencias tienen su propio estado, pero no los arrays de referencias ni las definiciones', () => {
    const reference = createTestField('movil', { type: 'ref', definitionId: 'def' });
    const fields = [
      reference,
      createTestField('externo', { type: 'custom', customSchema: { $ref: 'otro.json#/$defs/icono' } as never }),
      createTestField('libre', { type: 'custom', customSchema: {} }),
      createTestField('otros', { type: 'array', itemType: 'ref', definitionId: 'def' }),
      { ...reference, id: 'viejo', name: 'viejo', deprecated: true },
      { ...reference, id: 'oculto', name: 'oculto', ui: { oculto: true } },
      { ...reference, id: 'rota', name: 'rota', definitionId: 'noexiste' },
    ];
    const nodes = buildMapNodes(fields, [PHONE], 1, [], undefined, ['oculto']);
    expect(nodes.map(({ status }) => status as string)).toEqual(
      ['reference', 'reference', 'loaded', 'loaded', 'deprecated', 'hidden', 'error'],
    );
    const [, definition] = createDefinitionsNode([PHONE, { ...reference, id: 'copia' }]).children;
    expect(definition.status as string).toBe('definition');
  });

  it('en el mapa una referencia que depende de una regla conserva su color y lleva el rombo', () => {
    const document = parseJsonSchema({
      type: 'object',
      properties: { tipo: { type: 'string' }, movil: { $ref: '#/$defs/telefono' } },
      allOf: [{ if: { properties: { tipo: { const: 'a' } }, required: ['tipo'] }, then: { required: ['movil'] } }],
      $defs: { telefono: { type: 'string' } },
    });
    const [, node] = buildMapNodes(document.fields, document.definitions, 1, document.rules);
    expect(node.file).toBe('movil ◆');
    expect(node.status as string).toBe('reference');
    expect(node.internal).toBeFalse();
  });
});
