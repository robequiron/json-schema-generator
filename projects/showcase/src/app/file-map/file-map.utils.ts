import { JmNode } from '@robequiron/json-map';
import { findExternalUsers } from '@robequiron/json-schema-generator';

import { FileLink } from '../models/file-link.model';
import { SchemaFile } from '../models/schema-file.model';
import { listLinkedFiles } from '../workspace.utils';

/** Nodo principal: no es un fichero, solo los agrupa. */
const ROOT_ID = 'archivos';

/**
 * Mapa de los ficheros abiertos: del principal cuelgan los que no usa ningún otro y, de cada uno, los que usa. Un fichero
 * que usan varios sale en cada uno, pero lo que usa él solo se dibuja la primera vez: así el mapa no crece sin fin
 * cuando dos ficheros se usan entre sí.
 */
export function buildFileMap(files: SchemaFile[]): JmNode {
  const links = listFileLinks(files);
  const root: JmNode = {
    id: ROOT_ID,
    file: 'Archivos',
    url: 'Ficheros abiertos',
    depth: 0,
    status: 'loaded',
    virtual: true,
    children: [],
  };
  const expandedFiles = new Set<SchemaFile>();
  const addBranch = (file: SchemaFile) => {
    const branch = createFileNode(root, file);
    root.children.push(branch);
    expandedFiles.add(file);
    // Por niveles: lo que usa cada fichero se dibuja donde sale más cerca del principal.
    const pendingNodes = [{ node: branch, file }];
    for (const { node, file: source } of pendingNodes) {
      for (const link of links.filter((candidate) => candidate.source === source)) {
        const child = createFileNode(node, link.target, link.definitions);
        node.children.push(child);
        if (!expandedFiles.has(link.target)) {
          expandedFiles.add(link.target);
          pendingNodes.push({ node: child, file: link.target });
        }
      }
    }
  };
  files.filter((file) => !links.some((link) => link.target === file)).forEach(addBranch);
  // Los que solo se usan entre sí no cuelgan de ninguno de los anteriores.
  files.forEach((file) => {
    if (!expandedFiles.has(file)) {
      addBranch(file);
    }
  });
  return root;
}

/** Primer nodo de un fichero, el más cercano al principal, o null si no está. */
export function findFileNode(root: JmNode, file: SchemaFile): JmNode | null {
  const pendingNodes = [...root.children];
  for (const node of pendingNodes) {
    if (node.content === file) {
      return node;
    }
    pendingNodes.push(...node.children);
  }
  return null;
}

/** Qué ficheros abiertos usan definiciones de otros. */
function listFileLinks(files: SchemaFile[]): FileLink[] {
  return files.flatMap((target) =>
    listLinkedFiles(files, target)
      .map((source) => ({ source, target, definitions: [...findExternalUsers(source.document, target.name).keys()] }))
      .filter(({ definitions }) => definitions.length > 0),
  );
}

/** `definitions` son las que usa de él el fichero del que cuelga. */
function createFileNode(parent: JmNode, file: SchemaFile, definitions: string[] = []): JmNode {
  const label = definitions.length > 1 ? `${definitions.length} definiciones` : definitions[0];
  const usedText = definitions.length > 0 ? `\nDefiniciones que se usan: ${definitions.join(', ')}` : '';
  return {
    id: `${parent.id}/${file.id}`,
    file: file.name,
    url: (file.path ?? file.name) + usedText,
    depth: parent.depth + 1,
    status: 'loaded',
    content: file,
    reference: label
      ? { property: label, rawProperty: label, file: file.name, path: label, segments: [label], ruleId: 'definitions' }
      : undefined,
    children: [],
  };
}
