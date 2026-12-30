import { JmNode } from '@robequiron/json-map';

import { JsgField } from '../models/field.model';
import { JsgRule } from '../models/rule.model';
import { JsgKeywords, JsgSchema } from '../models/schema.model';
import { acceptsChildProperties, acceptsChildren, hasOptions, hasParts, hasPositions } from './field-tree.utils';
import { findReferenceProblem, getReference } from './reference.utils';
import { describeFieldRules, findRuleProblem } from './rule.utils';

/** Id del nodo principal del mapa, que representa el esquema completo. */
export const MAP_ROOT_ID = '#';

/** Va detrás del nombre de una propiedad a la que afecta alguna regla. */
const RULE_MARK = ' ◆';

/**
 * Estado de los nodos de las definiciones. json-map no tiene un color para ellos, pero pone a cada nodo la clase
 * `jm-node--` con su estado, y el mapa la usa para darles el suyo.
 */
const DEFINITION_STATUS = 'definition' as JmNode['status'];

/** Estado de los nodos obsoletos (`deprecated`), que tampoco tiene json-map. */
const DEPRECATED_STATUS = 'deprecated' as JmNode['status'];

/** Id del nodo del que cuelgan las definiciones. */
export const MAP_DEFINITIONS_ID = '#/$defs';

/** Nodo principal del mapa, todavía sin propiedades. */
export function createMapRoot(): JmNode {
  return { id: MAP_ROOT_ID, file: 'Esquema', url: 'Esquema completo', depth: 0, status: 'loaded', children: [] };
}

/** Nodo del que cuelgan las definiciones. `useCounts` es en cuántos sitios se usa cada una, por su `id`. */
export function createDefinitionsNode(definitions: JsgField[], useCounts = new Map<string, number>()): JmNode {
  return {
    id: MAP_DEFINITIONS_ID,
    file: 'Definiciones',
    url: 'Definiciones reutilizables ($defs)',
    depth: 1,
    status: DEFINITION_STATUS,
    reference: { property: '$defs', rawProperty: '$defs', file: '$defs', path: '$defs', segments: ['$defs'], ruleId: 'type' },
    children: buildMapNodes(definitions, definitions, 2).map((node) => {
      const useText = describeUseCount(useCounts.get(node.id) ?? 0);
      return {
        ...node,
        url: `${node.url}\n${useText}`,
        status: node.status === 'loaded' ? DEFINITION_STATUS : node.status,
        reference: node.reference && { ...node.reference, property: `${node.reference.property} · ${useText}` },
      };
    }),
  };
}

function describeUseCount(count: number): string {
  return count === 0 ? 'sin usar' : count === 1 ? '1 uso' : `${count} usos`;
}

/**
 * Convierte las propiedades en nodos del mapa: el nombre va en el nodo y el tipo, en su línea. `rules` son las
 * reglas entre ellas y `parent`, el campo del que cuelgan, si no están en la raíz.
 */
export function buildMapNodes(
  fields: JsgField[],
  definitions: JsgField[],
  depth = 1,
  rules: JsgRule[] = [],
  parent?: JsgField,
): JmNode[] {
  const areOptions = parent !== undefined && hasOptions(parent);
  const arePositions = parent !== undefined && hasPositions(parent);
  const optionWord = parent !== undefined && hasParts(parent) ? 'parte' : 'opción';
  return fields.map((field, index) => {
    const type = describeType(field, definitions);
    const position = `posición ${index + 1}`;
    // Una opción o una parte sin nombre se llama como su tipo, y un elemento sin nombre, como su posición.
    const name = field.name || (arePositions ? position : areOptions ? type : '(sin nombre)');
    const baseLineText =
      arePositions && field.name ? `${position}: ${type}` : areOptions && !arePositions && !field.name ? optionWord : type;
    const lineText = field.deprecated ? `${baseLineText} · obsoleto` : baseLineText;
    const error = !areOptions && hasRepeatedName(field, fields)
      ? 'Nombre repetido en este nivel'
      : acceptsChildProperties(field)
      ? describeBrokenRule(field.rules ?? [], field.children)
      : field.definitionId !== undefined
      ? findReferenceProblem(field, definitions) ?? undefined
      : undefined;
    const fieldRules = areOptions ? [] : describeFieldRules(field, rules, fields);
    return {
      id: field.id,
      file: `${name}${field.required && !areOptions ? ' *' : ''}${fieldRules.length > 0 ? RULE_MARK : ''}`,
      // json-map lo enseña al pasar el ratón.
      url: [field.description || type, ...(field.deprecated ? ['Obsoleto (deprecated)'] : []), ...fieldRules].join('\n'),
      // Los nodos «internos» de json-map tienen su propio color: aquí son los que dependen de una regla. Lo obsoleto
      // va en rojo, y conserva el rombo.
      internal: fieldRules.length > 0 && !field.deprecated,
      depth,
      // En rojo, como los ficheros con error de json-map.
      status: error ? 'error' : field.deprecated ? DEPRECATED_STATUS : 'loaded',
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
      children: acceptsChildren(field)
        ? buildMapNodes(field.children, definitions, depth + 1, field.rules, field)
        : [],
    };
  });
}

function describeType(field: JsgField, definitions: JsgField[]): string {
  if (field.type === 'oneOf') {
    return 'varios tipos';
  }
  if (hasParts(field)) {
    return 'combinación';
  }
  if (field.type === 'custom') {
    return describeCustomSchema(field.customSchema);
  }
  if (field.type === 'ref') {
    return describeReference(getReference(field, definitions));
  }
  if (hasPositions(field)) {
    return 'array por posición';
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

/** Nombre de la propiedad de un nodo, sin las marcas de requerida y de regla. */
export function getNodeLabel(node: JmNode): string {
  return node.file.replace(/( \*)?( ◆)?$/, '');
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
