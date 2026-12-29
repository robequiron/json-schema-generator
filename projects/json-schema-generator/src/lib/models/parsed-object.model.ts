import { JsgField } from './field.model';
import { JsgRule, JsgRuleOperator, JsgValue } from './rule.model';
import { JsgKeywords } from './schema.model';

/** Lo que se lee de la condición de una regla. */
export interface ParsedComparison {
  /** Nombre de la propiedad que se comprueba. */
  name: string;
  operator: JsgRuleOperator;
  values: JsgValue[];
}

/** Lo que se lee de un esquema de tipo objeto. */
export interface ParsedObject {
  /** Propiedades. */
  fields: JsgField[];
  /** Reglas que el editor sabe reproducir. */
  rules: JsgRule[];
  /** Partes de `required`, `allOf`, `anyOf` y `oneOf` que el editor no conoce. */
  otherKeywords: JsgKeywords;
}
