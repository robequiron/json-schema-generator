import { JsgField } from '../models/field.model';
import { findFieldAtPointer } from './schema-pointer.utils';

function createTestField(name: string, changes: Partial<JsgField> = {}): JsgField {
  return { id: name, name, type: 'string', required: false, description: '', children: [], ...changes };
}

describe('findFieldAtPointer', () => {
  const FIELDS: JsgField[] = [
    createTestField('codigo'),
    createTestField('a/b~c'),
    createTestField('properties', { type: 'object', children: [createTestField('10'), createTestField('type')] }),
    createTestField('lineas', { type: 'array', itemType: 'object', children: [createTestField('cantidad')] }),
    createTestField('avisos', {
      type: 'oneOf',
      children: [
        createTestField('', { id: 'texto' }),
        createTestField('', { id: 'persona', type: 'object', children: [createTestField('nombre')] }),
      ],
    }),
    createTestField('acciones', {
      type: 'array',
      itemType: 'oneOf',
      children: [
        createTestField('', { id: 'accion', type: 'object', children: [createTestField('icono')] }),
        createTestField('', { id: 'grupo', type: 'array', itemType: 'object', children: [createTestField('color')] }),
      ],
    }),
    createTestField('repetido', { id: 'primero' }),
    createTestField('repetido', { id: 'ultimo' }),
  ];

  const DEFINITIONS: JsgField[] = [
    createTestField('codigo', { id: 'def-codigo', type: 'object', children: [createTestField('serie')] }),
  ];

  const EXPECTED_IDS: [string, string | null][] = [
    ['#', null],
    ['#/type', null],
    ['#/properties', null],
    ['#/required/0', null],
    ['#/x-ui/properties/codigo', null],
    ['#/properties/codigo', 'codigo'],
    ['#/properties/codigo/maxLength', 'codigo'],
    ['#/properties/codigo/x-ui/label', 'codigo'],
    ['#/properties/a~1b~0c', 'a/b~c'],
    ['#/properties/properties', 'properties'],
    ['#/properties/properties/properties', 'properties'],
    ['#/properties/properties/properties/10/type', '10'],
    ['#/properties/properties/properties/type', 'type'],
    ['#/properties/properties/default/properties/type', 'properties'],
    ['#/properties/lineas/items', 'lineas'],
    ['#/properties/lineas/items/properties/cantidad/minimum', 'cantidad'],
    ['#/properties/avisos/oneOf', 'avisos'],
    ['#/properties/avisos/oneOf/0/type', 'texto'],
    ['#/properties/avisos/oneOf/1/properties/nombre', 'nombre'],
    ['#/properties/acciones/items/oneOf', 'acciones'],
    ['#/properties/acciones/items/oneOf/0/properties/icono', 'icono'],
    ['#/properties/acciones/items/oneOf/1/type', 'grupo'],
    ['#/properties/acciones/items/oneOf/1/items/properties/color', 'color'],
    ['#/properties/repetido', 'ultimo'],
    ['#/allOf/0/if/properties/codigo/const', 'codigo'],
    ['#/allOf/0/if/not/properties/codigo', 'codigo'],
    ['#/allOf/0/then/required', null],
    ['#/properties/lineas/items/allOf/0/then/properties/cantidad', 'cantidad'],
    ['#/properties/noExiste', null],
    ['#/$defs', null],
    ['#/$defs/codigo', 'def-codigo'],
    ['#/$defs/codigo/type', 'def-codigo'],
    ['#/$defs/codigo/properties/serie/type', 'serie'],
    ['#/$defs/noExiste', null],
  ];

  EXPECTED_IDS.forEach(([pointer, expectedId]) => {
    it(`${pointer} es de ${expectedId ?? 'la raíz'}`, () => {
      expect(findFieldAtPointer(FIELDS, DEFINITIONS, pointer)?.id ?? null).toBe(expectedId);
    });
  });

  it('en un array por posición, lleva al elemento que está en ese sitio', () => {
    const position = (id: string): JsgField => ({ id, name: '', type: 'string', required: false, description: '', children: [] });
    const tuple: JsgField = { ...position('lugar'), name: 'lugar', type: 'array', itemType: 'tuple', children: [position('a'), position('b')] };
    expect(findFieldAtPointer([tuple], [], '#/properties/lugar/prefixItems/1/type')?.id).toBe('b');
    expect(findFieldAtPointer([tuple], [], '#/properties/lugar/items')?.id).toBe('lugar');
  });
});
