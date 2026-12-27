import { JsgField, JsgRule, JsgUiValues } from '@robequiron/json-schema-generator';

/** Definiciones del pedido: el teléfono lo usan el cliente y la persona a la que se avisa. */
export const ORDER_DEFINITIONS: JsgField[] = [
  {
    id: 'def-telefono',
    name: 'telefono',
    type: 'string',
    required: false,
    description: 'Con prefijo internacional',
    pattern: '^\\+[0-9]{8,15}$',
    children: [],
  },
];

/** Pedido de una tienda: usa todos los tipos, un objeto anidado, un array de objetos y valores permitidos. */
export const ORDER_FIELDS: JsgField[] = [
  {
    id: 'codigo',
    name: 'codigo',
    type: 'string',
    required: true,
    title: 'Código',
    description: 'Código del pedido',
    examples: ['PED-1024'],
    pattern: '^PED-[0-9]+$',
    ui: { order: 1 },
    children: [],
  },
  { id: 'urgente', name: 'urgente', type: 'boolean', required: false, description: '', default: false, children: [] },
  {
    id: 'cliente',
    name: 'cliente',
    type: 'object',
    required: true,
    description: '',
    children: [
      { id: 'cliente-nombre', name: 'nombre', type: 'string', required: true, description: '', minLength: 1, children: [] },
      { id: 'cliente-edad', name: 'edad', type: 'integer', required: false, description: '', minimum: 18, children: [] },
      { id: 'cliente-telefono', name: 'telefono', type: 'ref', definitionId: 'def-telefono', required: false, description: '', children: [] },
      { id: 'cliente-email', name: 'email', type: 'string', required: false, description: '', format: 'email', children: [] },
    ],
    rules: [{ kind: 'anyOf', id: 'contacto', fieldIds: ['cliente-telefono', 'cliente-email'], comment: '' }],
  },
  {
    id: 'entrega',
    name: 'entrega',
    type: 'string',
    enumValues: ['DOMICILIO', 'TIENDA'],
    required: true,
    description: '',
    children: [],
  },
  { id: 'motivoUrgencia', name: 'motivoUrgencia', type: 'string', required: false, description: '', children: [] },
  { id: 'direccion', name: 'direccion', type: 'string', required: false, description: '', children: [] },
  {
    id: 'lineas',
    name: 'lineas',
    type: 'array',
    itemType: 'object',
    required: true,
    description: 'Productos del pedido',
    minItems: 1,
    extraProperties: 'none',
    children: [
      { id: 'lineas-producto', name: 'producto', type: 'string', required: true, description: '', children: [] },
      { id: 'lineas-precio', name: 'precio', type: 'number', required: true, description: '', minimum: 0, children: [] },
    ],
  },
  {
    id: 'etiquetas',
    name: 'etiquetas',
    type: 'array',
    itemType: 'string',
    required: false,
    description: '',
    uniqueItems: true,
    children: [],
  },
  {
    id: 'avisos',
    name: 'avisos',
    type: 'oneOf',
    required: false,
    description: 'A quién se avisa del envío',
    children: [
      { id: 'avisos-uno', name: 'Un email', type: 'string', required: false, description: '', format: 'email', children: [] },
      { id: 'avisos-varios', name: 'Varios', type: 'array', itemType: 'string', required: false, description: '', children: [] },
      {
        id: 'avisos-persona',
        name: 'Persona',
        type: 'object',
        required: false,
        description: '',
        children: [
          { id: 'avisos-persona-nombre', name: 'nombre', type: 'string', required: true, description: '', children: [] },
          {
            id: 'avisos-persona-telefono',
            name: 'telefono',
            type: 'ref',
            definitionId: 'def-telefono',
            required: false,
            description: '',
            children: [],
          },
        ],
      },
    ],
  },
];

/** Reglas del pedido: una hace obligatoria una propiedad y la otra solo la permite. */
export const ORDER_RULES: JsgRule[] = [
  {
    id: 'domicilio',
    fieldId: 'entrega',
    operator: 'is',
    values: ['DOMICILIO'],
    requiredIds: ['direccion'],
    forbiddenIds: [],
    onlyAllowedIds: ['direccion'],
    comment: 'direccion obligatoria en DOMICILIO',
  },
  {
    id: 'urgencia',
    fieldId: 'urgente',
    operator: 'is',
    values: [true],
    requiredIds: [],
    forbiddenIds: [],
    onlyAllowedIds: ['motivoUrgencia'],
    comment: 'motivoUrgencia solo en pedidos urgentes',
  },
];

/** x-ui de la raíz del pedido. */
export const ORDER_UI: JsgUiValues = { label: 'Pedido' };
