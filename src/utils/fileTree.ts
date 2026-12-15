import type { ProjectFile } from '../types';

export interface FileTreeNode {
  type: 'folder' | 'file';
  name: string;       // basename, e.g. "users.ti" or "queries"
  path: string;       // full relative path, e.g. "queries/users.ti" or "queries"
  file?: ProjectFile; // present when type === 'file'
  children: FileTreeNode[];
}

export function buildWorkspaceTree(
  files: ProjectFile[],
  folders: string[],
  searchQuery = ''
): { nodes: FileTreeNode[]; autoExpandPaths: Set<string> } {
  const query = searchQuery.toLowerCase().trim();
  const autoExpandPaths = new Set<string>();

  const filteredFiles = query
    ? files.filter(
        (f) =>
          f.filename.toLowerCase().includes(query) ||
          f.content.toLowerCase().includes(query)
      )
    : files;

  const filteredFolders = query
    ? folders.filter((dir) => dir.toLowerCase().includes(query))
    : folders;

  const rootNodes: FileTreeNode[] = [];
  const folderMap = new Map<string, FileTreeNode>();

  const ensureFolder = (folderPath: string): FileTreeNode => {
    const existing = folderMap.get(folderPath);
    if (existing) return existing;

    const parts = folderPath.split('/');
    const name = parts[parts.length - 1];
    const node: FileTreeNode = {
      type: 'folder',
      name,
      path: folderPath,
      children: [],
    };
    folderMap.set(folderPath, node);

    if (parts.length === 1) {
      rootNodes.push(node);
    } else {
      const parentPath = parts.slice(0, -1).join('/');
      const parent = ensureFolder(parentPath);
      parent.children.push(node);
    }

    if (query) {
      // Auto-expand ancestor folders when filtering
      for (let i = 1; i <= parts.length; i++) {
        autoExpandPaths.add(parts.slice(0, i).join('/'));
      }
    }

    return node;
  };

  for (const folderPath of filteredFolders) {
    if (folderPath) ensureFolder(folderPath);
  }

  for (const file of filteredFiles) {
    const parts = file.filename.split('/');
    const name = parts[parts.length - 1];
    const fileNode: FileTreeNode = {
      type: 'file',
      name,
      path: file.filename,
      file,
      children: [],
    };

    if (parts.length === 1) {
      rootNodes.push(fileNode);
    } else {
      const parentPath = parts.slice(0, -1).join('/');
      const parent = ensureFolder(parentPath);
      parent.children.push(fileNode);
      if (query) {
        for (let i = 1; i < parts.length; i++) {
          autoExpandPaths.add(parts.slice(0, i).join('/'));
        }
      }
    }
  }

  const sortNodes = (nodes: FileTreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
    for (const node of nodes) {
      if (node.type === 'folder') sortNodes(node.children);
    }
  };

  sortNodes(rootNodes);
  return { nodes: rootNodes, autoExpandPaths };
}