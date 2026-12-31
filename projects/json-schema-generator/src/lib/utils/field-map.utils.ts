import { JmNode } from '@robequiron/json-map';

import { JsgField } from '../models/field.model';
import { JsgRule } from '../models/rule.model';
import { JsgKeywords, JsgSchema } from '../models/schema.model';
import { acceptsChildProperties, acceptsChildren, hasOptions, hasParts, hasPositions } from './field-tree.utils';
import { findReferenceProblem, getReference, visitFields } from './reference.utils';
import { describeFieldRules, findRuleProblem } from './rule.utils';
import { isHiddenField } from './ui-property.utils';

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

/** Estado de los nodos ocultos en el formulario, que tampoco tiene json-map. */
const HIDDEN_STATUS = 'hidden' as JmNode['status'];

/** Estado de los campos que son una referencia (`$ref`), que tampoco tiene json-map. */
const REFERENCE_STATUS = 'reference' as JmNode['status'];

/** Id del nodo del que cuelgan las definiciones. */
export const MAP_DEFINITIONS_ID = '#/$defs';

/** Nodo principal del mapa, todavía sin propiedades. */
export function createMapRoot(): JmNode {
  return { id: MAP_ROOT_ID, file: 'Esquema', url: 'Esquema completo', depth: 0, status: 'loaded', children: [] };
}

/**
 * Nodo del que cuelgan las definiciones. `useCounts` es en cuántos sitios se usa cada una, por su `id`, y `hiddenMarks`,
 * las propiedades de `x-ui` que ocultan un campo.
 */
export function createDefinitionsNode(
  definitions: JsgField[],
  useCounts = new Map<string, number>(),
  hiddenMarks: string[] = [],
): JmNode {
  return {
    id: MAP_DEFINITIONS_ID,
    file: 'Definiciones',
    url: 'Definiciones reutilizables ($defs)',
    depth: 1,
    status: DEFINITION_STATUS,
    reference: { property: '$defs', rawProperty: '$defs', file: '$defs', path: '$defs', segments: ['$defs'], ruleId: 'type' },
    children: buildMapNodes(definitions, definitions, 2, [], undefined, hiddenMarks).map((node) => {
      const useText = describeUseCount(useCounts.get(node.id) ?? 0);
      return {
        ...node,
        url: `${node.url}\n${useText}`,
        status: node.status === 'loaded' || node.status === REFERENCE_STATUS ? DEFINITION_STATUS : node.status,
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
 * reglas entre ellas, `parent`, el campo del que cuelgan, si no están en la raíz, y `hiddenMarks`, las propiedades de
 * `x-ui` que ocultan un campo en el formulario.
 */
export function buildMapNodes(
  fields: JsgField[],
  definitions: JsgField[],
  depth = 1,
  rules: JsgRule[] = [],
  parent?: JsgField,
  hiddenMarks: string[] = [],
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
    const todo = field.todo?.trim();
    const isHidden = isHiddenField(field, hiddenMarks);
    const ownStatus = field.deprecated
      ? DEPRECATED_STATUS
      : isHidden
      ? HIDDEN_STATUS
      : isReferenceField(field)
      ? REFERENCE_STATUS
      : 'loaded';
    const lineText = [
      baseLineText,
      ...(field.deprecated ? ['obsoleto'] : []),
      ...(isHidden ? ['oculto'] : []),
      ...(todo ? ['pendiente'] : []),
    ].join(' · ');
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
      url: [
        field.description || type,
        ...(field.deprecated ? ['Obsoleto (deprecated)'] : []),
        ...(isHidden ? ['Oculto en el formulario'] : []),
        ...(todo ? [`Pendiente: ${todo}`] : []),
        ...fieldRules,
      ].join('\n'),
      // Los nodos «internos» de json-map tienen su propio color: aquí son los que dependen de una regla. Los
      // que ya tienen otro (obsoletos, ocultos y referencias) lo mantienen, y conservan el rombo.
      internal: fieldRules.length > 0 && ownStatus === 'loaded',
      depth,
      // En rojo, como los ficheros con error de json-map.
      status: error ? 'error' : ownStatus,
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
        ? buildMapNodes(field.children, definitions, depth + 1, field.rules, field, hiddenMarks)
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
  const reference = getCustomReference(schema);
  return reference === undefined ? 'otro' : describeReference(reference);
}

/** `$ref` de un esquema escrito a mano, si tiene. */
function getCustomReference(schema: JsgSchema | boolean | undefined): string | undefined {
  const reference = typeof schema === 'object' ? (schema as JsgKeywords)['$ref'] : undefined;
  return typeof reference === 'string' ? reference : undefined;
}

/** El propio campo es una referencia, también si está escrita a mano. Un array de referencias no lo es. */
function isReferenceField(field: JsgField): boolean {
  return field.type === 'ref' || (field.type === 'custom' && getCustomReference(field.customSchema) !== undefined);
}

/** Ids de los campos ocultos en el formulario, a cualquier nivel. */
export function listHiddenIds(fields: JsgField[], hiddenMarks: string[]): string[] {
  const hiddenIds: string[] = [];
  visitFields(fields, (field) => {
    if (isHiddenField(field, hiddenMarks)) {
      hiddenIds.push(field.id);
    }
  });
  return hiddenIds;
}

/** Quita unos nodos del mapa, con todo lo que cuelga de ellos. */
export function removeNodes(nodes: JmNode[], removedIds: Set<string>): JmNode[] {
  return nodes
    .filter((node) => !removedIds.has(node.id))
    .map((node) => ({ ...node, children: removeNodes(node.children, removedIds) }));
}

/**
 * Sitio de un campo entre los demás de su nivel cuando se suelta en el mapa y hay alguno que no se ve. `visibleIndex` es
 * su sitio entre los que se ven: queda justo delante del que ocupaba ese sitio o, si es el último, detrás del anterior.
 */
export function findMoveIndex(siblingIds: string[], fieldId: string, removedIds: Set<string>, visibleIndex: number): number {
  const otherIds = siblingIds.filter((siblingId) => siblingId !== fieldId);
  const visibleIds = otherIds.filter((siblingId) => !removedIds.has(siblingId));
  return visibleIndex < visibleIds.length
    ? otherIds.indexOf(visibleIds[visibleIndex])
    : otherIds.indexOf(visibleIds[visibleIds.length - 1]) + 1;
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
