import Ajv2020 from 'ajv/dist/2020';

import { JsgField } from '../models/field.model';
import { JsgConditionRule, JsgGroupRule, JsgRule } from '../models/rule.model';
import { buildMapNodes, getNodeLabel } from './field-map.utils';
import { removeFieldFromTree } from './field-tree.utils';
import { buildJsonSchema } from './json-schema.builder';
import { parseJsonSchema } from './json-schema.parser';
import { createRule, describeOutcomes, describeRule, findRuleProblem, parseValues, removeFieldFromRules } from './rule.utils';

function createTestField(name: string, changes: Partial<JsgField> = {}): JsgField {
  return { id: `id-${name}`, name, type: 'string', required: false, description: '', children: [], ...changes };
}

function createTestRule(changes: Partial<JsgConditionRule> = {}): JsgConditionRule {
  return {
    id: 'regla',
    fieldId: 'id-type',
    operator: 'is',
    values: ['LABEL'],
    requiredIds: [],
    forbiddenIds: [],
    comment: '',
    ...changes,
  };
}

/** Los campos del ejemplo de la guía de JSON Schema. */
const FILTER_FIELDS = [
  createTestField('type', { enumValues: ['TEXT', 'COMBO', 'MULTISELECT', 'LABEL'] }),
  createTestField('fhirpathCode'),
  createTestField('displayValue'),
];

function isValid(rules: JsgRule[], data: unknown, fields = FILTER_FIELDS): boolean {
  return new Ajv2020({ strictTypes: false }).compile(buildJsonSchema(fields, rules))(data);
}

describe('describeRule', () => {
  it('dice el tipo y las propiedades, también si la regla está a medias', () => {
    const rule = createTestRule({
      operator: 'isOneOf',
      values: ['TEXT', 'COMBO'],
      requiredIds: ['id-fhirpathCode', 'id-displayValue'],
      onlyAllowedIds: ['id-displayValue'],
    });
    expect(describeRule(rule, FILTER_FIELDS)).toBe(
      'Si type es uno de TEXT, COMBO, obligatorias: fhirpathCode, displayValue; si no, prohibida: displayValue',
    );
    expect(describeRule(createTestRule({ elseRequiredIds: ['id-displayValue'] }), FILTER_FIELDS)).toBe(
      'Si type es LABEL; si no, obligatoria: displayValue',
    );
    expect(describeRule(createRule('condition'), FILTER_FIELDS)).toBe('Si … es …, …');
    expect(describeRule(createRule('oneOf'), FILTER_FIELDS)).toBe('Exactamente una obligatoria: …');
  });
});

describe('reglas condicionales', () => {
  it('genera el allOf con su nota, su condición y su efecto', () => {
    const rule = createTestRule({
      operator: 'isOneOf',
      values: ['COMBO', 'MULTISELECT'],
      requiredIds: ['id-fhirpathCode'],
      comment: 'fhirpathCode obligatorio en COMBO y MULTISELECT',
    });
    expect(buildJsonSchema(FILTER_FIELDS, [rule]).allOf).toEqual([
      {
        $comment: 'fhirpathCode obligatorio en COMBO y MULTISELECT',
        if: { properties: { type: { enum: ['COMBO', 'MULTISELECT'] } }, required: ['type'] },
        then: { required: ['fhirpathCode'] },
      },
    ]);
  });

  it('niega la condición con not y prohíbe con false', () => {
    const rule = createTestRule({ operator: 'isNot', forbiddenIds: ['id-displayValue'] });
    expect(buildJsonSchema(FILTER_FIELDS, [rule]).allOf).toEqual([
      {
        if: { not: { properties: { type: { const: 'LABEL' } }, required: ['type'] } },
        then: { properties: { displayValue: false } },
      },
    ]);
  });

  it('«solo permitidas» genera un else con false, y se puede combinar con obligatorias', () => {
    const rule = createTestRule({ onlyAllowedIds: ['id-displayValue'] });
    const condition = { properties: { type: { const: 'LABEL' } }, required: ['type'] };
    const otherwise = { properties: { displayValue: false } };
    expect(buildJsonSchema(FILTER_FIELDS, [rule]).allOf).toEqual([{ if: condition, else: otherwise }]);
    expect(buildJsonSchema(FILTER_FIELDS, [{ ...rule, requiredIds: ['id-displayValue'] }]).allOf).toEqual([
      { if: condition, then: { required: ['displayValue'] }, else: otherwise },
    ]);
  });

  it('Ajv deja opcional una propiedad «solo permitida» si se cumple, y la prohíbe si no', () => {
    const rules = [createTestRule({ onlyAllowedIds: ['id-displayValue'] })];
    expect(isValid(rules, { type: 'LABEL' })).toBeTrue();
    expect(isValid(rules, { type: 'LABEL', displayValue: 'Hola' })).toBeTrue();
    expect(isValid(rules, { type: 'TEXT', displayValue: 'Hola' })).toBeFalse();
    expect(isValid(rules, { displayValue: 'Hola' })).toBeFalse();
    expect(isValid(rules, { type: 'TEXT' })).toBeTrue();
  });

  it('resume cómo queda cada propiedad se cumpla o no la condición', () => {
    const describe = (changes: Partial<JsgConditionRule>) =>
      describeOutcomes(createTestRule(changes), FILTER_FIELDS).map(({ whenMet, whenNotMet }) => [whenMet, whenNotMet]);
    const displayValueIds = ['id-displayValue'];
    expect(describe({ requiredIds: displayValueIds })).toEqual([['obligatoria', 'opcional']]);
    expect(describe({ forbiddenIds: displayValueIds })).toEqual([['prohibida', 'opcional']]);
    expect(describe({ onlyAllowedIds: displayValueIds })).toEqual([['opcional', 'prohibida']]);
    expect(describe({ requiredIds: displayValueIds, onlyAllowedIds: displayValueIds })).toEqual([
      ['obligatoria', 'prohibida'],
    ]);
    expect(describe({})).toEqual([]);
  });

  it('exige una propiedad si no se cumple, y se conserva al volver a cargar el esquema', () => {
    const rule = createTestRule({ forbiddenIds: ['id-displayValue'], elseRequiredIds: ['id-displayValue'] });
    const schema = buildJsonSchema(FILTER_FIELDS, [rule]);
    expect(schema.allOf?.[0].then).toEqual({ properties: { displayValue: false } });
    expect(schema.allOf?.[0].else).toEqual({ required: ['displayValue'] });
    expect(isValid([rule], { type: 'LABEL' })).toBeTrue();
    expect(isValid([rule], { type: 'LABEL', displayValue: 'x' })).toBeFalse();
    expect(isValid([rule], { type: 'TEXT' })).toBeFalse();
    expect(isValid([rule], { type: 'TEXT', displayValue: 'x' })).toBeTrue();
    expect(describeOutcomes(rule, FILTER_FIELDS)).toEqual([
      { name: 'displayValue', whenMet: 'prohibida', whenNotMet: 'obligatoria' },
    ]);

    const { fields, rules, rootKeywords } = parseJsonSchema(schema);
    expect(rules.length).toBe(1);
    expect('allOf' in rootKeywords).toBeFalse();
    expect(buildJsonSchema(fields, rules)).toEqual(schema);
  });

  it('avisa si una propiedad es obligatoria y prohibida cuando no se cumple, y la quita al eliminarla', () => {
    const rule = createTestRule({ elseRequiredIds: ['id-displayValue'], onlyAllowedIds: ['id-displayValue'] });
    expect(findRuleProblem(rule, FILTER_FIELDS)?.isIncomplete).toBeFalse();
    expect(removeFieldFromRules([rule], 'id-displayValue')).toEqual([]);
  });

  it('explica las reglas que afectan a cada propiedad, y lo marca en el mapa', () => {
    const rules: JsgRule[] = [
      createTestRule({ forbiddenIds: ['id-displayValue'] }),
      createTestRule({ id: 'a medias', forbiddenIds: ['id-fhirpathCode'], values: [] }),
      { kind: 'anyOf', id: 'grupo', fieldIds: ['id-fhirpathCode', 'id-displayValue'], comment: '' },
    ];
    const [typeNode, codeNode, valueNode] = buildMapNodes(FILTER_FIELDS, [], 1, rules);
    expect(typeNode.file).toBe('type');
    expect(typeNode.internal).toBeFalse();
    expect(codeNode.url).toBe('string\nAl menos una obligatoria: fhirpathCode, displayValue');
    expect(valueNode.file).toBe('displayValue ◆');
    expect(getNodeLabel(valueNode)).toBe('displayValue');
    expect(valueNode.url).toBe(
      'string\nSi type es LABEL, prohibida; si no, opcional\nAl menos una obligatoria: fhirpathCode, displayValue',
    );
  });

  it('avisa si una propiedad está prohibida y solo permitida, y la quita al eliminarla', () => {
    const rule = createTestRule({ forbiddenIds: ['id-displayValue'], onlyAllowedIds: ['id-displayValue'] });
    expect(findRuleProblem(rule, FILTER_FIELDS)?.isIncomplete).toBeFalse();
    expect(removeFieldFromRules([rule], 'id-displayValue')).toEqual([]);
  });

  it('sin reglas no genera allOf', () => {
    expect('allOf' in buildJsonSchema(FILTER_FIELDS)).toBeFalse();
  });

  it('Ajv exige la propiedad solo cuando se cumple la condición', () => {
    const rules = [
      createTestRule({ operator: 'isOneOf', values: ['COMBO', 'MULTISELECT'], requiredIds: ['id-fhirpathCode'] }),
    ];
    expect(isValid(rules, { type: 'COMBO' })).toBeFalse();
    expect(isValid(rules, { type: 'COMBO', fhirpathCode: 'Patient.id' })).toBeTrue();
    expect(isValid(rules, { type: 'TEXT' })).toBeTrue();
    expect(isValid(rules, {})).toBeTrue();
  });

  it('Ajv prohíbe la propiedad fuera de la condición negada, también si falta el valor', () => {
    const rules = [createTestRule({ operator: 'isNot', forbiddenIds: ['id-displayValue'] })];
    expect(isValid(rules, { type: 'LABEL', displayValue: 'Hola' })).toBeTrue();
    expect(isValid(rules, { type: 'TEXT', displayValue: 'Hola' })).toBeFalse();
    expect(isValid(rules, { displayValue: 'Hola' })).toBeFalse();
    expect(isValid(rules, { type: 'TEXT' })).toBeTrue();
  });

  it('Ajv aplica varias reglas a la vez, con booleanos y números', () => {
    const fields = [
      createTestField('activo', { type: 'boolean' }),
      createTestField('nivel', { type: 'integer' }),
      createTestField('motivo'),
      createTestField('jefe'),
    ];
    const rules = [
      createTestRule({ fieldId: 'id-activo', values: [false], requiredIds: ['id-motivo'] }),
      createTestRule({ fieldId: 'id-nivel', operator: 'isNotOneOf', values: [0, 1], requiredIds: ['id-jefe'] }),
    ];
    expect(isValid(rules, { activo: false, nivel: 0 }, fields)).toBeFalse();
    expect(isValid(rules, { activo: false, nivel: 0, motivo: 'baja' }, fields)).toBeTrue();
    expect(isValid(rules, { activo: true, nivel: 2 }, fields)).toBeFalse();
    expect(isValid(rules, { activo: true, nivel: 2, jefe: 'Ana' }, fields)).toBeTrue();
  });

  it('genera las reglas de los objetos y de los elementos de un array', () => {
    const rules = [createTestRule({ requiredIds: ['id-displayValue'] })];
    const schema = buildJsonSchema([
      createTestField('filter', { type: 'object', children: FILTER_FIELDS, rules }),
      createTestField('filters', { type: 'array', itemType: 'object', children: FILTER_FIELDS, rules }),
    ]);
    const { filter, filters } = schema.properties as Record<string, { allOf?: unknown[]; items?: { allOf?: unknown[] } }>;
    expect(filter.allOf?.length).toBe(1);
    expect(filters.items?.allOf?.length).toBe(1);
    expect(schema.allOf).toBeUndefined();
  });

  it('al renombrar una propiedad, la regla usa el nombre nuevo', () => {
    const renamedFields = FILTER_FIELDS.map((field) => (field.name === 'type' ? { ...field, name: 'tipo' } : field));
    const schema = buildJsonSchema(renamedFields, [createTestRule({ requiredIds: ['id-displayValue'] })]);
    expect(schema.allOf?.[0].if?.required).toEqual(['tipo']);
  });

  it('«tiene valor» solo mira si la propiedad está puesta, sea del tipo que sea, y se conserva al volver a cargar', () => {
    const fields = [
      createTestField('externo', { type: 'ref', reference: '#/$defs/recurso' }),
      createTestField('varios', { type: 'oneOf', children: [createTestField('a'), createTestField('b', { type: 'integer' })] }),
      createTestField('ruta'),
    ];
    const externalRule = createTestRule({
      fieldId: 'id-externo',
      operator: 'hasValue',
      values: [],
      requiredIds: ['id-varios', 'id-ruta'],
    });
    const missingRule = createTestRule({ fieldId: 'id-varios', operator: 'hasNoValue', values: [], forbiddenIds: ['id-ruta'] });
    const rules = [externalRule, missingRule];
    const schema = buildJsonSchema(fields, rules);
    expect(schema.allOf).toEqual([
      { if: { required: ['externo'] }, then: { required: ['varios', 'ruta'] } },
      { if: { not: { required: ['varios'] } }, then: { properties: { ruta: false } } },
    ]);
    expect(describeRule(externalRule, fields)).toBe('Si externo tiene valor, obligatorias: varios, ruta');
    expect(findRuleProblem({ ...externalRule, operator: 'is', values: ['x'] }, fields)?.isIncomplete).toBeFalse();

    const validate = new Ajv2020({ strictTypes: false }).compile({ ...schema, $defs: { recurso: { type: 'string' } } });
    expect([{}, { varios: 1 }, { externo: 'x', varios: 'a', ruta: 'b' }].every((data) => validate(data))).toBeTrue();
    expect([{ externo: 'x' }, { externo: 'x', varios: 1 }, { ruta: 'b' }].some((data) => validate(data))).toBeFalse();

    const parsed = parseJsonSchema(schema);
    expect(parsed.rules.map((rule) => (rule as JsgConditionRule).operator)).toEqual(['hasValue', 'hasNoValue']);
    expect('allOf' in parsed.rootKeywords).toBeFalse();
    expect(buildJsonSchema(parsed.fields, parsed.rules)).toEqual(schema);
  });

  it('una condición que pide varias propiedades no es de las que se editan, y se conserva', () => {
    const allOf = [{ if: { required: ['type', 'fhirpathCode'] }, then: { required: ['displayValue'] } }];
    const { rules, rootKeywords } = parseJsonSchema({ ...buildJsonSchema(FILTER_FIELDS), allOf });
    expect(rules).toEqual([]);
    expect(rootKeywords['allOf']).toEqual(allOf);
  });

  it('no genera las reglas incompletas o que han dejado de valer', () => {
    const effect = { requiredIds: ['id-displayValue'] };
    const incompleteRules = [
      createTestRule({ ...effect, fieldId: null }),
      createTestRule({ ...effect, values: [] }),
      createTestRule(),
    ];
    const brokenRules = [
      createTestRule({ ...effect, fieldId: 'id-borrada' }),
      createTestRule({ ...effect, values: ['OTRO'] }),
      createTestRule({ ...effect, forbiddenIds: ['id-displayValue'] }),
    ];
    const findProblems = (rules: JsgRule[]) => rules.map((rule) => findRuleProblem(rule, FILTER_FIELDS)?.isIncomplete);
    expect(findProblems(incompleteRules)).toEqual([true, true, true]);
    expect(findProblems(brokenRules)).toEqual([false, false, false]);
    expect(buildJsonSchema(FILTER_FIELDS, [...incompleteRules, ...brokenRules]).allOf).toBeUndefined();
  });

  it('avisa si se prohíbe una propiedad que siempre es requerida', () => {
    const fields = FILTER_FIELDS.map((field) => ({ ...field, required: true }));
    expect(findRuleProblem(createTestRule({ forbiddenIds: ['id-displayValue'] }), fields)?.isIncomplete).toBeFalse();
  });

  it('al eliminar una propiedad, la quita de las reglas y borra las que se quedan sin efecto', () => {
    const rules = [
      createTestRule({ id: 'una', requiredIds: ['id-displayValue'] }),
      createTestRule({ id: 'dos', requiredIds: ['id-displayValue', 'id-fhirpathCode'] }),
    ];
    const [remainingRule, ...otherRules] = removeFieldFromRules(rules, 'id-displayValue');
    expect(otherRules).toEqual([]);
    expect(remainingRule).toEqual(jasmine.objectContaining({ id: 'dos', requiredIds: ['id-fhirpathCode'] }));

    const [parent] = removeFieldFromTree(
      [createTestField('filter', { type: 'object', children: FILTER_FIELDS, rules })],
      'id-displayValue',
    );
    expect(parent.rules?.map((rule) => rule.id)).toEqual(['dos']);
  });
});

describe('reglas de grupo (anyOf y oneOf)', () => {
  /** El ejemplo de la guía: una acción necesita url o event, o las dos. */
  const ACTION_FIELDS = ['url', 'event', 'title'].map((name) => createTestField(name));

  function createGroupRule(changes: Partial<JsgGroupRule> = {}): JsgGroupRule {
    return { kind: 'anyOf', id: 'una', fieldIds: ['id-url', 'id-event'], comment: '', ...changes };
  }

  it('genera un anyOf directo, y Ajv exige al menos una', () => {
    const rules = [createGroupRule()];
    const schema = buildJsonSchema(ACTION_FIELDS, rules);
    expect(schema.anyOf).toEqual([{ required: ['url'] }, { required: ['event'] }]);
    expect(schema.allOf).toBeUndefined();
    expect(isValid(rules, { title: 'Ir' }, ACTION_FIELDS)).toBeFalse();
    expect(isValid(rules, { url: '/' }, ACTION_FIELDS)).toBeTrue();
    expect(isValid(rules, { event: 'ir' }, ACTION_FIELDS)).toBeTrue();
    expect(isValid(rules, { url: '/', event: 'ir' }, ACTION_FIELDS)).toBeTrue();
  });

  it('con varias, o con nota, las pone en allOf para que se cumplan todas', () => {
    const rules = [createGroupRule(), createGroupRule({ id: 'dos', fieldIds: ['id-event', 'id-title'] })];
    const schema = buildJsonSchema(ACTION_FIELDS, rules);
    expect(schema.anyOf).toBeUndefined();
    expect(schema.allOf?.length).toBe(2);
    expect(isValid(rules, { url: '/' }, ACTION_FIELDS)).toBeFalse();
    expect(isValid(rules, { event: 'ir' }, ACTION_FIELDS)).toBeTrue();
    expect(buildJsonSchema(ACTION_FIELDS, [createGroupRule({ comment: 'url o event' })]).allOf).toEqual([
      { $comment: 'url o event', anyOf: [{ required: ['url'] }, { required: ['event'] }] },
    ]);
  });

  it('oneOf exige exactamente una, y convive con un anyOf directo', () => {
    const rules = [createGroupRule({ kind: 'oneOf' })];
    const schema = buildJsonSchema(ACTION_FIELDS, rules);
    expect(schema.oneOf).toEqual([{ required: ['url'] }, { required: ['event'] }]);
    expect(isValid(rules, { title: 'Ir' }, ACTION_FIELDS)).toBeFalse();
    expect(isValid(rules, { url: '/' }, ACTION_FIELDS)).toBeTrue();
    expect(isValid(rules, { url: '/', event: 'ir' }, ACTION_FIELDS)).toBeFalse();
    const bothSchema = buildJsonSchema(ACTION_FIELDS, [...rules, createGroupRule({ id: 'dos' })]);
    expect([bothSchema.oneOf?.length, bothSchema.anyOf?.length, bothSchema.allOf]).toEqual([2, 2, undefined]);
  });

  it('se combina con las reglas condicionales', () => {
    const conditionRule = createTestRule({ fieldId: 'id-url', values: ['/'], requiredIds: ['id-title'] });
    const schema = buildJsonSchema(ACTION_FIELDS, [conditionRule, createGroupRule()]);
    expect(schema.anyOf?.length).toBe(2);
    expect(schema.allOf?.length).toBe(1);
  });

  it('no sale con menos de dos propiedades o si una ya es requerida', () => {
    const incompleteRule = createGroupRule({ fieldIds: ['id-url'] });
    expect(findRuleProblem(incompleteRule, ACTION_FIELDS)?.isIncomplete).toBeTrue();
    expect(buildJsonSchema(ACTION_FIELDS, [incompleteRule]).anyOf).toBeUndefined();
    const requiredFields = ACTION_FIELDS.map((field) => ({ ...field, required: true }));
    expect(findRuleProblem(createGroupRule(), requiredFields)?.isIncomplete).toBeFalse();
  });

  it('al eliminar una propiedad la quita, y borra la regla si no queda ninguna', () => {
    const [remainingRule] = removeFieldFromRules([createGroupRule()], 'id-url');
    expect(remainingRule).toEqual(createGroupRule({ fieldIds: ['id-event'] }));
    expect(removeFieldFromRules([remainingRule], 'id-event')).toEqual([]);
  });
});

describe('valores permitidos', () => {
  it('genera enum junto al tipo, y solo en textos y números', () => {
    const schema = buildJsonSchema([
      createTestField('texto', { enumValues: ['uno', 'dos'] }),
      createTestField('entero', { type: 'integer', enumValues: [1, 2] }),
      createTestField('booleano', { type: 'boolean', enumValues: ['uno'] }),
      createTestField('vacio', { enumValues: [] }),
    ]);
    expect(schema.properties).toEqual({
      texto: { type: 'string', enum: ['uno', 'dos'] },
      entero: { type: 'integer', enum: [1, 2] },
      booleano: { type: 'boolean' },
      vacio: { type: 'string' },
    });
  });

  it('convierte lo escrito al tipo de la propiedad', () => {
    expect(parseValues(['1,5', '-2', 'hola', ' ', '-2'], { type: 'number' })).toEqual([1.5, -2]);
    expect(parseValues(['1.5', '3'], { type: 'integer' })).toEqual([3]);
    expect(parseValues(['1', 'a', 'a'], { type: 'string' })).toEqual(['1', 'a']);
  });
});
