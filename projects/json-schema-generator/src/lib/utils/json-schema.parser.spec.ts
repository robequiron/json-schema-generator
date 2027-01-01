import { JsgDocument } from '../models/document.model';
import { buildJsonSchema } from './json-schema.builder';
import { parseJsonSchema } from './json-schema.parser';
import { findOmissions } from './omission.utils';
import { keepOriginalStyle } from './schema-compare.utils';

/** Esquema que se guardaría. */
function save(document: JsgDocument, original: unknown) {
  return keepOriginalStyle(buildJsonSchema(document.fields, document.rules, document.ui, document.rootKeywords, document.definitions), original);
}

/** Abre un esquema y lo guarda sin tocarlo. Compara el texto, para comprobar también el orden. */
function expectSameText(schema: unknown): JsgDocument {
  const document = parseJsonSchema(schema);
  expect(JSON.stringify(save(document, schema), null, 1)).toBe(JSON.stringify(schema, null, 1));
  return document;
}

/** Usa casi todo lo que sabe editar el generador, con las claves en otro orden. */
const EDITABLE_SCHEMA = {
  type: 'object',
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  required: ['tipo', 'codigo'],
  'x-ui': { label: 'Pedido' },
  properties: {
    codigo: { title: 'Código', type: 'string', pattern: '^P', minLength: 0, format: 'uuid', default: '' },
    tipo: { description: 'Tipo', enum: ['A', 'B'], type: 'string' },
    precio: { type: 'number', minimum: 0, multipleOf: 0.5, examples: [1], 'x-ui': { order: 0 } },
    lista: { uniqueItems: true, items: { type: 'integer' }, type: 'array', maxItems: 3 },
    lineas: {
      type: 'array',
      items: {
        type: 'object',
        properties: { url: { type: 'string' }, evento: { type: 'string' } },
        additionalProperties: false,
        propertyNames: { pattern: '^[a-z]' },
        anyOf: [{ required: ['url'] }, { required: ['evento'] }],
      },
    },
    lugar: { type: 'array', prefixItems: [{ type: 'string', title: 'Ciudad' }, { type: 'integer' }], items: false, minItems: 2 },
    aviso: {
      oneOf: [
        { type: 'string', title: 'Uno' },
        { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'], additionalProperties: { type: 'string' } },
      ],
    },
  },
  allOf: [
    { if: { properties: { tipo: { const: 'A' } }, required: ['tipo'] }, then: { required: ['precio'] }, $comment: 'Con A' },
    {
      if: { not: { properties: { tipo: { enum: ['A', 'B'] } }, required: ['tipo'] } },
      then: { properties: { lista: false } },
      else: { properties: { aviso: false } },
    },
  ],
};

describe('parseJsonSchema', () => {
  it('lee x-identifier en cualquier tipo, y conserva el que no es true', () => {
    const { fields, definitions } = expectSameText({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      properties: {
        numero: { type: 'integer', 'x-identifier': true },
        codigo: { 'x-identifier': true, $ref: '#/$defs/codigo' },
        libre: { 'x-identifier': true, const: 1 },
        normal: { type: 'string', 'x-identifier': false },
      },
      $defs: { codigo: { type: 'string', 'x-identifier': true } },
    });
    expect(fields.map((field) => field.isIdentifier)).toEqual([true, true, true, undefined]);
    expect(fields.map((field) => field.otherKeywords)).toEqual([undefined, undefined, undefined, { 'x-identifier': false }]);
    expect(definitions[0].isIdentifier).toBeTrue();
  });

  it('lee todo lo que genera el editor, sin dejar nada aparte', () => {
    const { fields, rules, ui, rootKeywords } = expectSameText(EDITABLE_SCHEMA);
    expect(fields.map((field) => field.type)).toEqual(['string', 'string', 'number', 'array', 'array', 'array', 'oneOf']);
    expect(fields[5]).toEqual(jasmine.objectContaining({ itemType: 'tuple', extraItems: 'none' }));
    expect(fields[5].children.map((position) => position.name)).toEqual(['Ciudad', '']);
    expect(fields.filter((field) => field.required).map((field) => field.name)).toEqual(['codigo', 'tipo']);
    expect(fields.some((field) => field.otherKeywords || field.itemKeywords)).toBeFalse();
    expect(fields[4].rules?.length).toBe(1);
    expect(fields[4].extraProperties).toBe('none');
    expect(fields[4].propertyNames?.pattern).toBe('^[a-z]');
    expect(fields[6].children[0].name).toBe('Uno');
    expect(rules.length).toBe(2);
    expect(ui).toEqual({ label: 'Pedido' });
    expect(Object.keys(rootKeywords)).toEqual(['$schema']);
  });

  it('lee los valores de los elementos de un array, y conserva los que no se pueden editar', () => {
    const { fields } = expectSameText({
      type: 'object',
      properties: {
        abierta: { type: 'array', items: { examples: ['leer'], type: 'string', minLength: 2 } },
        cerrada: { type: 'array', items: { type: 'integer', enum: [1, 2], examples: [1] } },
        mezclada: { type: 'array', items: { type: 'string', enum: ['a', null] } },
        vacia: { type: 'array', items: { type: 'string', examples: [] } },
      },
    });
    const values = fields.map(({ itemValues, onlyItemValues, itemKeywords }) => ({ itemValues, onlyItemValues, itemKeywords }));
    expect(values).toEqual([
      { itemValues: ['leer'], onlyItemValues: undefined, itemKeywords: { minLength: 2 } },
      { itemValues: [1, 2], onlyItemValues: true, itemKeywords: { examples: [1] } },
      { itemValues: undefined, onlyItemValues: undefined, itemKeywords: { enum: ['a', null] } },
      { itemValues: undefined, onlyItemValues: undefined, itemKeywords: { examples: [] } },
    ]);
  });

  it('conserva lo que el editor no conoce', () => {
    const { fields, rules, rootKeywords, definitions } = expectSameText({
      $schema: 'http://json-schema.org/draft-07/schema#',
      $id: 'pedido.json',
      title: 'Pedido',
      type: 'object',
      properties: {
        icono: { $ref: 'utils.json#/$defs/icono', description: 'Icono', 'x-ui': { order: 1 } },
        vacio: {},
        prohibido: false,
        nulo: { type: ['string', 'null'], default: null },
        fijo: { type: 'string', const: 'x', contentEncoding: 'base64' },
        interruptor: { type: 'boolean', enum: [true], uniqueItems: false },
        abierto: {
          type: 'object',
          minProperties: 1,
          propertyNames: { enum: ['a'] },
          patternProperties: { '^x': { type: 'string' } },
        },
        tuplas: { type: 'array', prefixItems: [{ type: 'string' }], items: { type: 'string', minLength: 1 } },
        sinItems: { type: 'array' },
        referencias: { type: 'array', items: { $ref: '#/$defs/icono' }, minItems: 1 },
        textos: { type: 'array', items: { type: 'string', minLength: 2 } },
        implicito: { properties: { hija: { type: 'string' } } },
        raro: { type: 'string', title: '  con espacios ' },
      },
      required: ['icono', 'noDefinida'],
      allOf: [
        { $ref: '#/$defs/base' },
        { if: { properties: { fijo: { const: 'x' } } }, then: { required: ['nulo'] } },
        { if: { properties: { fijo: { const: 'x' } }, required: ['fijo'] }, then: { required: ['nulo'] } },
      ],
      $defs: { icono: { type: 'string' }, base: {} },
    });
    expect(rootKeywords['$id']).toBe('pedido.json');
    expect(fields[0]).toEqual(
      jasmine.objectContaining({ type: 'ref', reference: 'utils.json#/$defs/icono', description: 'Icono', ui: { order: 1 }, required: true }),
    );
    expect(fields[4].otherKeywords).toEqual({ const: 'x', contentEncoding: 'base64' });
    expect(fields[9]).toEqual(jasmine.objectContaining({ type: 'array', itemType: 'ref', definitionId: definitions[0].id, minItems: 1 }));
    expect(fields[10].itemKeywords).toEqual({ minLength: 2 });
    // Solo la regla con la misma forma que las del editor se puede editar.
    expect(rules.length).toBe(1);
  });

  it('distingue las reglas de grupo sueltas de las que van en allOf', () => {
    const properties = { a: { type: 'string' }, b: { type: 'string' }, c: { type: 'string' } };
    const [first, second] = [
      [{ required: ['a'] }, { required: ['b'] }],
      [{ required: ['b'] }, { required: ['c'] }],
    ];
    const countRules = (keywords: object) => expectSameText({ type: 'object', properties, ...keywords }).rules.length;
    expect(countRules({ anyOf: first, oneOf: second })).toBe(2);
    expect(countRules({ allOf: [{ anyOf: first }, { anyOf: second }] })).toBe(2);
    expect(countRules({ allOf: [{ anyOf: first }] })).toBe(0);
    expect(countRules({ anyOf: first, allOf: [{ anyOf: second }] })).toBe(1);
    expect(countRules({ anyOf: [{ minProperties: 1 }], allOf: [{ anyOf: second }] })).toBe(1);
  });

  it('no añade a la raíz lo que no tenía', () => {
    expectSameText({ properties: { a: { type: 'object' } } });
    expectSameText({ type: 'object' });
  });

  it('al guardar un cambio, lo demás queda como estaba', () => {
    const document = parseJsonSchema(EDITABLE_SCHEMA);
    document.fields[0].name = 'clave';
    document.fields[2].maximum = 9;
    const saved = save(document, EDITABLE_SCHEMA);
    expect(Object.keys(saved.properties ?? {})).toEqual(['clave', 'tipo', 'precio', 'lista', 'lineas', 'lugar', 'aviso']);
    expect(Object.keys(saved.properties?.['precio'] ?? {})).toEqual([
      'type',
      'minimum',
      'multipleOf',
      'examples',
      'x-ui',
      'maximum',
    ]);
    expect(saved.allOf).toEqual(EDITABLE_SCHEMA.allOf as unknown as typeof saved.allOf);
  });

  it('rechaza lo que no puede editar, con una explicación', () => {
    for (const schema of [[], null, 'texto', { type: 'string' }, { $defs: {} }]) {
      expect(() => parseJsonSchema(schema)).withContext(JSON.stringify(schema)).toThrowError(/generador|JSON Schema/);
    }
    expect(() => parseJsonSchema(JSON.parse('{"type":"object","properties":{"__proto__":{"type":"string"}}}'))).toThrowError();
  });

  it('findOmissions avisa de lo que no saldría en el fichero', () => {
    const { fields, rules } = parseJsonSchema(EDITABLE_SCHEMA);
    expect(findOmissions(fields, rules)).toEqual([]);
    fields[2].name = 'codigo';
    fields[4].children[0].required = true;
    const omissions = findOmissions(fields, rules);
    expect(omissions.length).toBe(2);
    expect(omissions[0]).toContain('codigo');
    expect(omissions[1]).toContain('lineas');
  });

  it('lee un array cuyos elementos son un objeto o una lista de objetos', () => {
    const accion = { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] };
    const { fields } = expectSameText({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      properties: {
        acciones: {
          type: 'array',
          items: {
            title: 'Acción o grupo',
            oneOf: [{ ...accion, title: 'Acción' }, { type: 'array', items: accion, minItems: 1, title: 'Grupo' }],
          },
        },
      },
    });
    const [acciones] = fields;
    expect(acciones.itemType).toBe('oneOf');
    expect(acciones.itemKeywords).toEqual({ title: 'Acción o grupo' });
    expect(acciones.children.map(({ name, type, itemType }) => [name, type, itemType])).toEqual([
      ['Acción', 'object', undefined],
      ['Grupo', 'array', 'object'],
    ]);
    expect(acciones.children[1].children.map((field) => field.name)).toEqual(['id']);
  });
});
