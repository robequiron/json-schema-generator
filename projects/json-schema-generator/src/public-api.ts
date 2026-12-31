/*
 * API pública de json-schema-generator
 */
export * from './lib/json-schema-generator.module';
export * from './lib/components/json-schema-generator/json-schema-generator.component';
export * from './lib/models/definition-file.model';
export * from './lib/models/document.model';
export * from './lib/models/field.model';
export * from './lib/models/rule.model';
export * from './lib/models/schema.model';
export type { SchemaView } from './lib/models/schema-view.model';
export * from './lib/models/todo.model';
export * from './lib/models/ui-property.model';
export { buildJsonSchema } from './lib/utils/json-schema.builder';
export { parseJsonSchema } from './lib/utils/json-schema.parser';
export { findExternalUsers, renameExternalReferences } from './lib/utils/reference.utils';
export { keepOriginalStyle } from './lib/utils/schema-compare.utils';
export { applyTodos, buildTodos, listTodos } from './lib/utils/todo.utils';
export { findOmissions } from './lib/utils/omission.utils';
