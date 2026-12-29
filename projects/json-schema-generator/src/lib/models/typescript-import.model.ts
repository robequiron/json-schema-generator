import type * as TypeScript from 'typescript';

import { JsgField } from './field.model';

/** Compilador de TypeScript, que se carga la primera vez que se importa algo. */
export type TypeScriptApi = typeof TypeScript;

/** Clase, interfaz, tipo o enum del texto pegado. */
export type TypeScriptDeclaration =
  | TypeScript.ClassDeclaration
  | TypeScript.InterfaceDeclaration
  | TypeScript.TypeAliasDeclaration
  | TypeScript.EnumDeclaration;

/** Dónde se van a poner las propiedades importadas. */
export interface TypeScriptTarget {
  /** `id` del objeto, o null si es la raíz. */
  fieldId: string | null;
  /** Cómo se llama en el mapa. */
  label: string;
  /** Tipo que falta por pegar para completarlo, si es un objeto provisional. */
  pendingType: string | null;
}

/** Propiedad que se ha puesto como `object` provisional, porque su tipo no está en el texto. */
export interface PendingField {
  fieldId: string;
  /** Ruta de la propiedad. */
  path: string;
  /** Nombre de su tipo en TypeScript. */
  typeName: string;
}

/** Lo que sale de una clase o interfaz de TypeScript. */
export interface TypeScriptImport {
  fields: JsgField[];
  /** Definiciones nuevas: una por cada otra clase del texto que usan las propiedades. */
  definitions: JsgField[];
  pendingFields: PendingField[];
  /** Propiedades que ya estaban en el destino. */
  repeatedNames: string[];
  /** Clases de las que hereda y que no están en el texto. */
  missingBases: string[];
}
