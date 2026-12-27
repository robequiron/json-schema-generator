import { JmNode } from '@robequiron/json-map';

import { JsgField } from '../models/field.model';
import { JsgRule } from '../models/rule.model';
import { JsgKeywords, JsgSchema } from '../models/schema.model';
import { acceptsChildProperties, acceptsChildren, hasOptions } from './field-tree.utils';
import { findReferenceProblem, getReference } from './reference.utils';
import { findRuleProblem } from './rule.utils';

/** Id del nodo principal del mapa, que representa el esquema completo. */
export const MAP_ROOT_ID = '#';

/** Id del nodo del que cuelgan las definiciones. */
export const MAP_DEFINITIONS_ID = '#/$defs';

/** Nodo principal del mapa, todavía sin propiedades. */
export function createMapRoot(): JmNode {
  return { id: MAP_ROOT_ID, file: 'Esquema', url: 'Esquema completo', depth: 0, status: 'loaded', children: [] };
}

/** Nodo del que cuelgan las definiciones. */
export function createDefinitionsNode(definitions: JsgField[]): JmNode {
  return {
    id: MAP_DEFINITIONS_ID,
    file: 'Definiciones',
    url: 'Definiciones reutilizables ($defs)',
    depth: 1,
    status: 'loaded',
    reference: { property: '$defs', rawProperty: '$defs', file: '$defs', path: '$defs', segments: ['$defs'], ruleId: 'type' },
    children: buildMapNodes(definitions, definitions, 2),
  };
}

/** Convierte las propiedades en nodos del mapa: el nombre va en el nodo y el tipo, en su línea. */
export function buildMapNodes(fields: JsgField[], definitions: JsgField[], depth = 1, areOptions = false): JmNode[] {
  return fields.map((field) => {
    const type = describeType(field, definitions);
    // Una opción sin nombre se llama como su tipo.
    const name = field.name || (areOptions ? type : '(sin nombre)');
    const lineText = areOptions && !field.name ? 'opción' : type;
    const error = !areOptions && hasRepeatedName(field, fields)
      ? 'Nombre repetido en este nivel'
      : acceptsChildProperties(field)
      ? describeBrokenRule(field.rules ?? [], field.children)
      : field.definitionId !== undefined
      ? findReferenceProblem(field, definitions) ?? undefined
      : undefined;
    return {
      id: field.id,
      file: `${name}${field.required && !areOptions ? ' *' : ''}`,
      url: field.description || type,
      depth,
      // En rojo, como los ficheros con error de json-map.
      status: error ? 'error' : 'loaded',
      error,
      reference: {
        property: lineText,
        rawProperty: lineText,
        file: field.name,
        path: field.name,
        segments: [field.name],
        ruleId: 'type',
      },
      content: { type, description: field.description },
      children: acceptsChildren(field) ? buildMapNodes(field.children, definitions, depth + 1, hasOptions(field)) : [],
    };
  });
}

function describeType(field: JsgField, definitions: JsgField[]): string {
  if (field.type === 'oneOf') {
    return 'varios tipos';
  }
  if (field.type === 'custom') {
    return describeCustomSchema(field.customSchema);
  }
  if (field.type === 'ref') {
    return describeReference(getReference(field, definitions));
  }
  if (field.type === 'array') {
    const itemType =
      field.itemType === 'custom'
        ? describeCustomSchema(field.customItems)
        : field.itemType === 'ref'
        ? describeReference(getReference(field, definitions))
        : field.itemType === 'oneOf'
        ? 'varios tipos'
        : field.itemType ?? 'string';
    return `array de ${itemType}`;
  }
  return field.type;
}

/** Una referencia se reconoce por su último tramo: `$ref: utils.json#/$defs/icono` es «$ref icono». */
function describeReference(reference: string | undefined): string {
  return reference === undefined ? '$ref sin elegir' : `$ref ${reference.split('/').pop()}`;
}

function describeCustomSchema(schema: JsgSchema | boolean | undefined): string {
  const reference = typeof schema === 'object' ? (schema as JsgKeywords)['$ref'] : undefined;
  return typeof reference === 'string' ? describeReference(reference) : 'otro';
}

/** Explica la primera regla que ha dejado de valer; las que están a medio rellenar no cuentan. */
export function describeBrokenRule(rules: JsgRule[], fields: JsgField[]): string | undefined {
  const brokenRule = rules
    .map((rule) => findRuleProblem(rule, fields))
    .find((problem) => problem !== null && !problem.isIncomplete);
  return brokenRule ? `Una regla no sale en el esquema: ${brokenRule.message}` : undefined;
}

/** Indica si otra propiedad del mismo nivel tiene el mismo nombre. */
export function hasRepeatedName(field: JsgField, siblings: JsgField[]): boolean {
  return siblings.some((sibling) => sibling.id !== field.id && sibling.name === field.name);
}
