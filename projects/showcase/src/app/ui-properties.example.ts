import { JsgUiProperty } from '@robequiron/json-schema-generator';

/**
 * Propiedades x-ui de ejemplo: las que entiende Widget Generator. Cada aplicación define las suyas.
 * Falta `label` a propósito: el nombre que se ve en el formulario es el título del campo.
 */
export const EXAMPLE_UI_PROPERTIES: JsgUiProperty[] = [
  {
    name: 'icon',
    control: 'icon',
    label: 'Icono',
    placeholder: 'pi pi-table',
    help: 'Elige uno de PrimeIcons o escribe su clase.',
    fieldTypes: ['object', 'array', 'ref'],
  },
  {
    name: 'placeholder',
    control: 'text',
    label: 'Texto de ejemplo',
    help: 'Se ve dentro del campo cuando está vacío.',
    fieldTypes: ['string', 'number', 'integer', 'ref'],
  },
  { name: 'tooltip', control: 'textarea', label: 'Aviso' },
  { name: 'order', control: 'number', label: 'Orden', help: 'Los campos con un número menor salen antes.' },
  {
    name: 'group',
    control: 'text',
    label: 'Sección',
    placeholder: 'Estilo',
    help: 'Sección del formulario en la que sale. Elige una o escribe otra.',
    suggestionsFrom: 'groups',
  },
  { name: 'hidden', control: 'boolean', label: 'Oculto en el formulario', marksHidden: true },
  {
    name: 'virtual',
    control: 'boolean',
    label: 'Solo de pantalla (virtual)',
    help: 'Para un selector que muestra unos campos u otros: su valor no se guarda en el JSON.',
  },
  {
    name: 'control',
    control: 'select',
    label: 'Control especial',
    options: [
      { label: 'Texto largo', value: 'textarea' },
      { label: 'Expresión FHIRPath', value: 'fhirpath' },
      { label: 'Clave de traducción', value: 'translationKey' },
      { label: 'Pares de propiedad y valor (objetos)', value: 'keyValue' },
    ],
    fieldTypes: ['string', 'object'],
  },
  {
    name: 'i18nPath',
    control: 'text',
    label: 'Ruta de las traducciones',
    placeholder: 'i18n',
    help: 'Solo con el control «Clave de traducción». Ruta completa desde el widget: config.i18n si i18n está dentro de config.',
    fieldTypes: ['string'],
  },
  {
    name: 'enumLabels',
    control: 'json',
    label: 'Textos de los valores permitidos',
    placeholder: '{ "day": "Día" }',
    fieldTypes: ['string', 'number', 'integer'],
  },
  {
    name: 'addLabel',
    control: 'text',
    label: 'Texto del botón de añadir',
    placeholder: 'Añadir columna',
    fieldTypes: ['array'],
  },
  {
    name: 'homogeneous',
    control: 'boolean',
    label: 'Todos los elementos del mismo tipo',
    help: 'Si admite varios tipos, el primer elemento decide el de los demás.',
    fieldTypes: ['array'],
  },
  {
    name: 'labelFrom',
    control: 'list',
    label: 'Nombre de cada elemento',
    help: 'Propiedades de las que sale el nombre.',
    fieldTypes: ['array', 'object'],
  },
  {
    name: 'groups',
    control: 'json',
    label: 'Secciones del formulario',
    placeholder: '{ "Estilo": { "collapsed": true } }',
    help: 'Se ofrecen en la Sección de los campos de este objeto. Con collapsed, la sección empieza plegada.',
    fieldTypes: ['object'],
  },
  {
    name: 'keyLabel',
    control: 'text',
    label: 'Título de la columna de propiedades',
    placeholder: 'Propiedad',
    help: 'Solo en los pares de propiedad y valor.',
    fieldTypes: ['object', 'ref'],
  },
  {
    name: 'valueLabel',
    control: 'text',
    label: 'Título de la columna de valores',
    placeholder: 'Valor',
    help: 'Solo en los pares de propiedad y valor.',
    fieldTypes: ['object', 'ref'],
  },
];
