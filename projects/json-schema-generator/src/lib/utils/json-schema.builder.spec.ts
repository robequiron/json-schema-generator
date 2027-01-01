import Ajv2020 from 'ajv/dist/2020';

import { JsgField } from '../models/field.model';
import { buildJsonSchema } from './json-schema.builder';
import { formatValue, parseValue } from './field-value.utils';
import { isEmptyValue, setUiValue } from './ui-property.utils';

function createTestField(changes: Partial<JsgField>): JsgField {
  return { id: 'campo', name: 'campo', type: 'string', required: false, description: '', children: [], ...changes };
}

describe('buildJsonSchema', () => {
  it('sin propiedades genera un objeto vacío con el draft 2020-12', () => {
    expect(buildJsonSchema([])).toEqual({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      properties: {},
    });
  });

  it('marca un identificador con x-identifier', () => {
    const number = createTestField({ name: 'numero', type: 'integer', isIdentifier: true });
    const schema = buildJsonSchema([
      createTestField({ name: 'coches', type: 'array', itemType: 'object', children: [number, createTestField({ name: 'clase' })] }),
    ]);
    expect(schema.properties?.['coches']).toEqual({
      type: 'array',
      items: {
        type: 'object',
        properties: { numero: { type: 'integer', 'x-identifier': true }, clase: { type: 'string' } },
      },
    });
  });

  it('incluye solo las opciones del tipo y acepta 0 como valor', () => {
    const schema = buildJsonSchema([
      createTestField({ name: 'texto', minLength: 0, pattern: '', minimum: 3, description: ' Hola ' }),
      createTestField({ name: 'numero', type: 'number', minimum: 0, maximum: -5.05, maxLength: 4 }),
    ]);
    expect(schema.properties).toEqual({
      texto: { type: 'string', minLength: 0, description: 'Hola' },
      numero: { type: 'number', minimum: 0, maximum: -5.05 },
    });
  });

  it('genera los datos informativos y los límites de cada tipo, y Ajv los entiende', () => {
    const schema = buildJsonSchema([
      createTestField({ name: 'texto', title: ' Texto ', default: '', examples: ['a'], readOnly: true, format: 'email' }),
      createTestField({ name: 'numero', type: 'number', default: 0, exclusiveMinimum: 0, exclusiveMaximum: 9, multipleOf: 0.5 }),
      createTestField({ name: 'lista', type: 'array', itemType: 'integer', minItems: 1, maxItems: 2, uniqueItems: true }),
      createTestField({ name: 'cerrado', type: 'object', extraProperties: 'none', deprecated: true }),
      createTestField({
        name: 'mapas',
        type: 'array',
        itemType: 'object',
        extraProperties: 'string',
        maxProperties: 1,
        propertyNames: { pattern: '^c', maxLength: 5 },
      }),
    ]);
    expect(schema.properties).toEqual({
      texto: { type: 'string', format: 'email', title: 'Texto', default: '', examples: ['a'], readOnly: true },
      numero: { type: 'number', exclusiveMinimum: 0, exclusiveMaximum: 9, multipleOf: 0.5, default: 0 },
      lista: { type: 'array', items: { type: 'integer' }, minItems: 1, maxItems: 2, uniqueItems: true },
      cerrado: { type: 'object', properties: {}, additionalProperties: false, deprecated: true },
      mapas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {},
          maxProperties: 1,
          additionalProperties: { type: 'string' },
          propertyNames: { maxLength: 5, pattern: '^c' },
        },
      },
    });
    const validate = new Ajv2020({ validateFormats: false }).compile(schema);
    expect(validate({ numero: 1.5, lista: [1, 2], cerrado: {}, mapas: [{ clave: 'valor' }] })).toBeTrue();
    const wrongMaps = [{ mapas: [{ clave: 1 }] }, { mapas: [{ otra: 'a' }] }];
    for (const wrongData of [{ numero: 0 }, { numero: 1.2 }, { lista: [1, 1] }, { cerrado: { otra: 1 } }, ...wrongMaps]) {
      expect(validate(wrongData)).withContext(JSON.stringify(wrongData)).toBeFalse();
    }
  });

  it('los valores de los elementos de un array son sugerencias o, si se cierra la lista, los únicos que valen', () => {
    const list = createTestField({ name: 'abierta', type: 'array', itemType: 'string', itemValues: ['leer', 'crear'] });
    const schema = buildJsonSchema([
      list,
      { ...list, name: 'cerrada', onlyItemValues: true },
      { ...list, name: 'numeros', itemType: 'integer', itemValues: [1, 2], onlyItemValues: true },
      { ...list, name: 'otroTipo', itemType: 'boolean' },
    ]);
    expect(schema.properties).toEqual({
      abierta: { type: 'array', items: { type: 'string', examples: ['leer', 'crear'] } },
      cerrada: { type: 'array', items: { type: 'string', enum: ['leer', 'crear'] } },
      numeros: { type: 'array', items: { type: 'integer', enum: [1, 2] } },
      otroTipo: { type: 'array', items: { type: 'boolean' } },
    });
    const validate = new Ajv2020().compile(schema);
    expect(validate({ abierta: ['leer', 'borrar'], cerrada: ['crear'], numeros: [2] })).toBeTrue();
    expect(validate({ cerrada: ['borrar'] })).toBeFalse();
  });

  it('un array por posición genera prefixItems, y Ajv comprueba cada elemento con el suyo', () => {
    const positions = [createTestField({ name: 'ciudad' }), createTestField({ name: '', type: 'integer' })];
    const tuple = createTestField({ name: 'lugar', type: 'array', itemType: 'tuple', minItems: 1 });
    const schema = buildJsonSchema([
      { ...tuple, children: positions, extraItems: 'none' },
      { ...tuple, name: 'abierto', children: positions, extraItems: 'boolean' },
      { ...tuple, name: 'vacio' },
    ]);
    const prefixItems = [{ type: 'string', title: 'ciudad' }, { type: 'integer' }];
    expect(schema.properties).toEqual({
      lugar: { type: 'array', prefixItems, items: false, minItems: 1 },
      abierto: { type: 'array', prefixItems, items: { type: 'boolean' }, minItems: 1 },
      vacio: { type: 'array', minItems: 1 },
    });
    const validate = new Ajv2020({ strictTuples: false }).compile(schema);
    expect(validate({ lugar: ['Madrid', 1], abierto: ['Madrid', 1, true] })).toBeTrue();
    for (const wrongData of [{ lugar: [1, 'Madrid'] }, { lugar: ['Madrid', 1, 2] }, { abierto: ['Madrid', 1, 2] }]) {
      expect(validate(wrongData)).withContext(JSON.stringify(wrongData)).toBeFalse();
    }
  });

  it('un campo de varios tipos genera oneOf, y Ajv admite cada uno con sus límites', () => {
    const options = [
      createTestField({ id: 'texto', name: 'Uno', maxLength: 3 }),
      createTestField({ id: 'lista', name: '', type: 'array', itemType: 'integer' }),
      createTestField({ id: 'objeto', name: '', type: 'object', children: [createTestField({ name: 'clave', required: true })] }),
    ];
    const schema = buildJsonSchema([
      createTestField({ name: 'valor', type: 'oneOf', children: options }),
      createTestField({ name: 'libre', type: 'oneOf' }),
    ]);
    expect(schema.properties?.['valor']).toEqual({
      oneOf: [
        { type: 'string', maxLength: 3, title: 'Uno' },
        { type: 'array', items: { type: 'integer' } },
        { type: 'object', properties: { clave: { type: 'string' } }, required: ['clave'] },
      ],
    });
    expect(schema.properties?.['libre']).toEqual({});
    const validate = new Ajv2020().compile(schema);
    const accepted = ['abc', [1], { clave: 'a' }, 'abcd', ['a'], {}, 7].map((valor) => validate({ valor }));
    expect(accepted).toEqual([true, true, true, false, false, false, false]);
  });

  it('no genera límites que JSON Schema no admite', () => {
    const schema = buildJsonSchema([
      createTestField({ name: 'texto', minLength: -1, maxLength: 1.5 }),
      createTestField({ name: 'numero', type: 'number', multipleOf: 0, minItems: 2, uniqueItems: true }),
    ]);
    expect(schema.properties).toEqual({ texto: { type: 'string' }, numero: { type: 'number' } });
  });

  it('convierte lo escrito en un valor de su tipo, o explica por qué no vale', () => {
    expect(parseValue('-1,5', 'number').value).toBe(-1.5);
    expect(parseValue('false', 'boolean').value).toBeFalse();
    expect(parseValue('[1]', 'array').value).toEqual([1]);
    expect(parseValue('', 'object')).toEqual({ problem: null });
    expect(parseValue('1.5', 'integer').problem).toContain('entero');
    expect(parseValue('[1]', 'object').problem).toContain('objeto');
    expect(parseValue('{', 'array').problem).toContain('JSON');
    expect([undefined, 'a', 0, [1]].map((value) => formatValue(value))).toEqual(['', 'a', '0', '[\n  1\n]']);
  });

  it('anida objetos y arrays, cada uno con sus requeridos', () => {
    const child = createTestField({ name: 'hija', required: true });
    const objectSchema = { type: 'object', properties: { hija: { type: 'string' } }, required: ['hija'] };
    const schema = buildJsonSchema([
      createTestField({ name: 'objeto', type: 'object', children: [child] }),
      createTestField({ name: 'lista', type: 'array', itemType: 'object', children: [child] }),
      createTestField({ name: 'numeros', type: 'array', itemType: 'integer' }),
    ]);
    expect(schema.properties).toEqual({
      objeto: objectSchema,
      lista: { type: 'array', items: objectSchema },
      numeros: { type: 'array', items: { type: 'integer' } },
    });
    expect(schema.required).toBeUndefined();
  });

  it('no repite nombres en required', () => {
    const repeatedField = createTestField({ required: true });
    expect(buildJsonSchema([repeatedField, repeatedField]).required).toEqual(['campo']);
  });

  it('x-ui: quita lo vacío, guarda el 0 y Ajv lo admite como vocabulario propio', () => {
    expect(setUiValue({ label: 'A', order: 1 }, 'label', 'B')).toEqual({ label: 'B', order: 1 });
    expect(setUiValue(undefined, 'order', 0)).toEqual({ order: 0 });
    expect(setUiValue({ label: 'A' }, 'label', null)).toBeUndefined();
    expect([null, '', false, [], 0, 'a'].map(isEmptyValue)).toEqual([true, true, true, true, false, false]);
    const ajv = new Ajv2020();
    ajv.addVocabulary(['x-ui']);
    const schema = buildJsonSchema([
      { id: 'a', name: 'nombre', type: 'string', required: true, description: '', children: [], ui: { order: 0 } },
    ]);
    expect(ajv.compile(schema)({ nombre: 'Ana' })).toBeTrue();
  });
});
