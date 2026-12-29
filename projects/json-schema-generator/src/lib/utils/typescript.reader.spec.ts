import { JsgField } from '../models/field.model';
import { JsgSchema } from '../models/schema.model';
import { TypeScriptApi } from '../models/typescript-import.model';
import { SchemaStoreService } from '../services/schema-store.service';
import { buildJsonSchema } from './json-schema.builder';
import { parseJsonSchema } from './json-schema.parser';
import { findPendingFields } from './pending-type.utils';
import { TypeScriptReader, loadTypeScript } from './typescript.reader';

describe('TypeScriptReader', () => {
  let api: TypeScriptApi;

  beforeAll(async () => {
    api = await loadTypeScript();
  });

  const readFields = (text: string): JsgField[] => {
    const reader = new TypeScriptReader(api, text);
    return reader.read(reader.typeNames[0]).fields;
  };
  /** Esquema de cada propiedad. */
  const buildProperties = (text: string) => {
    const reader = new TypeScriptReader(api, text);
    const { fields, definitions } = reader.read(reader.typeNames[0]);
    return buildJsonSchema(fields, [], {}, {}, definitions)['properties'] as Record<string, unknown>;
  };

  it('convierte los tipos básicos y marca como requerido lo que no es opcional', () => {
    const fields = readFields(`export class Pedido {
      codigo: string; precio: number; urgente?: boolean; nota: string | null; fecha!: Date; cualquiera: any; lista: string[];
    }`);
    expect(fields.map(({ name, type, required }) => [name, type, required])).toEqual([
      ['codigo', 'string', true],
      ['precio', 'number', true],
      ['urgente', 'boolean', false],
      ['nota', 'string', false],
      ['fecha', 'string', true],
      ['cualquiera', 'custom', true],
      ['lista', 'array', true],
    ]);
    expect(fields[4].format).toBe('date-time');
    expect(fields[6].itemType).toBe('string');
  });

  it('usa los valores iniciales como valores por defecto', () => {
    const fields = readFields("class Opciones { activo = true; nombre = 'x'; orden: number = -2; }");
    expect(fields.map((field) => [field.type, field.default, field.required])).toEqual([
      ['boolean', true, false],
      ['string', 'x', false],
      ['number', -2, false],
    ]);
  });

  it('deja fuera lo privado, lo estático y las funciones', () => {
    const fields = readFields(`class Pedido {
      private secreto: string; protected otro: string; static total = 1; #oculto = 1;
      constructor(public codigo: string, private servicio: Servicio) {}
      guardar(): void {} alCambiar: () => void; aviso = new EventEmitter<string>();
    }`);
    expect(fields.map((field) => field.name)).toEqual(['codigo']);
  });

  it('copia la documentación y lo obsoleto', () => {
    const [field] = readFields('interface Pedido {\n  /**\n   * Código del\n   * pedido.\n   * @deprecated\n   */\n  codigo: string;\n}');
    expect(field.deprecated).toBeTrue();
    expect(field.description).toBe('Código del pedido.');
  });

  it('convierte enums y uniones de valores en valores permitidos', () => {
    const properties = buildProperties(`interface Pedido { estado: Estado; prioridad: 1 | 2; tono: 'a' | 'b'; fijo: Estado.Abierto; }
      enum Estado { Abierto = 'abierto', Cerrado = 'cerrado' }`);
    expect(properties).toEqual({
      estado: { type: 'string', enum: ['abierto', 'cerrado'] },
      prioridad: { type: 'number', enum: [1, 2] },
      tono: { type: 'string', enum: ['a', 'b'] },
      fijo: { type: 'string', enum: ['abierto'] },
    });
  });

  it('convierte una unión de tipos en un campo de varios tipos', () => {
    const [field] = readFields('interface Pedido { valor: string | { texto: string }; }');
    expect(field.type).toBe('oneOf');
    expect(field.children.map((option) => option.type)).toEqual(['string', 'object']);
  });

  it('convierte las otras clases del texto en definiciones, también si se usan a sí mismas', () => {
    const reader = new TypeScriptReader(api, 'class Nodo { hijos: Nodo[]; } class Arbol { raiz: Nodo; }');
    expect(reader.typeNames).toEqual(['Arbol', 'Nodo']);
    const { fields, definitions, pendingFields } = reader.read('Arbol');
    expect(definitions.map((definition) => definition.name)).toEqual(['Nodo']);
    expect(fields[0].definitionId).toBe(definitions[0].id);
    expect(definitions[0].children[0].definitionId).toBe(definitions[0].id);
    expect(pendingFields).toEqual([]);
  });

  it('añade lo heredado y avisa de lo que no está en el texto', () => {
    const reader = new TypeScriptReader(api, 'class Pedido extends Base implements Otra { b: string; } class Base extends Lejana { a: string; }');
    const { fields, missingBases } = reader.read('Pedido');
    expect(fields.map((field) => field.name)).toEqual(['a', 'b']);
    expect(missingBases).toEqual(['Lejana']);
  });

  it('entiende Partial, Pick, Omit y Record', () => {
    const properties = buildProperties(`interface Uso { parte: Pick<Base, 'a'>; resto: Omit<Base, 'a'>; mapa: Record<string, number>; }
      interface Base { a: string; b: number; }`);
    expect(properties).toEqual({
      parte: { type: 'object', properties: { a: { type: 'string' } }, required: ['a'] },
      resto: { type: 'object', properties: { b: { type: 'number' } }, required: ['b'] },
      mapa: { type: 'object', properties: {}, additionalProperties: { type: 'number' } },
    });
  });

  it('señala la línea de un error', () => {
    expect(new TypeScriptReader(api, 'class Pedido {\n  codigo: ;\n}').errorLine).toBe(2);
    expect(new TypeScriptReader(api, 'class Pedido {}').errorLine).toBeNull();
  });

  describe('objetos provisionales', () => {
    const text = 'class Pedido { envio: Direccion; facturas: Direccion[]; }';

    it('se conservan al guardar y volver a cargar', () => {
      const schema = buildJsonSchema(readFields(text));
      expect(findPendingFields(parseJsonSchema(schema).fields).map(({ path, typeName }) => [path, typeName])).toEqual([
        ['envio', 'Direccion'],
        ['facturas', 'Direccion'],
      ]);
    });

    it('se completan todos los del mismo tipo al pegar su clase', () => {
      const store = new SchemaStoreService();
      store.importType(new TypeScriptReader(api, text), 'Pedido', null);
      const target = store.listImportTargets().find(({ pendingType }) => pendingType === 'Direccion')!;
      const reader = new TypeScriptReader(api, 'class Direccion { calle: string; pais: Pais; } class Pais { codigo: string; }');
      expect(store.findSameTypePending('Direccion', target.fieldId).map(({ path }) => path)).toEqual(['facturas']);
      store.importType(reader, 'Direccion', target.fieldId);

      let schema: JsgSchema = {};
      store.schema$.subscribe((currentSchema) => (schema = currentSchema)).unsubscribe();
      const address = {
        type: 'object',
        properties: { calle: { type: 'string' }, pais: { $ref: '#/$defs/Pais' } },
        required: ['calle', 'pais'],
      };
      expect(schema['properties']).toEqual({ envio: address, facturas: { type: 'array', items: address } });
      expect(Object.keys(schema['$defs'] as object)).toEqual(['Pais']);
      expect(store.listImportTargets().filter(({ pendingType }) => pendingType !== null)).toEqual([]);
    });

    it('no cambia las propiedades que ya existen', () => {
      const store = new SchemaStoreService();
      const reader = new TypeScriptReader(api, text);
      store.importType(reader, 'Pedido', null);
      expect(store.previewType(reader, 'Pedido', null).fields).toEqual([]);
      expect(store.previewType(reader, 'Pedido', null).repeatedNames).toEqual(['envio', 'facturas']);
    });
  });
});
