import { JsgDocument, buildJsonSchema, keepOriginalStyle } from '@robequiron/json-schema-generator';

import { SchemaFile } from './models/schema-file.model';

const DEFAULT_INDENT = '  ';

/** Texto que se escribe en el fichero: el esquema, con el estilo que tenía. */
export function writeSchemaText(document: JsgDocument, file: SchemaFile): string {
  const { fields, rules, ui, rootKeywords, definitions } = document;
  const schema = keepOriginalStyle(buildJsonSchema(fields, rules, ui, rootKeywords, definitions), file.original);
  return `${JSON.stringify(schema, null, file.indent)}\n`;
}

/** Lee el JSON de un fichero, aunque empiece con la marca BOM que ponen algunos editores de Windows. */
export function readJsonText(text: string): unknown {
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error(`No es un JSON válido: ${error instanceof Error ? error.message : error}`);
  }
}

/** Sangría de la primera línea que la tiene. */
export function detectIndent(text: string): string {
  return /^[ \t]+(?=\S)/m.exec(text)?.[0].slice(0, 10) ?? DEFAULT_INDENT;
}

/** Descarga un fichero en el navegador. */
export function downloadText(text: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url));
}

/** Indica si un texto contiene otro, sin distinguir mayúsculas ni tildes. */
export function containsText(text: string, searchedText: string): boolean {
  const simplify = (original: string) => original.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return simplify(text).includes(simplify(searchedText.trim()));
}
