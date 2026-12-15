export function normalizeRelPath(input: string): string {
  return input.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
}

export function validateWorkspaceRelPath(
  rawInput: string,
  existingFiles: string[],
  existingFolders: string[],
  ignorePath?: string
): { valid: boolean; normalized: string; error: string | null } {
  const trimmed = rawInput.trim().replace(/\\/g, '/');

  if (!trimmed) {
    return { valid: false, normalized: '', error: null };
  }
  if (trimmed.startsWith('/') || trimmed.endsWith('/')) {
    return {
      valid: false,
      normalized: trimmed,
      error: 'Path cannot start or end with "/".',
    };
  }

  const segments = trimmed.split('/');
  for (const seg of segments) {
    if (!seg) {
      return {
        valid: false,
        normalized: trimmed,
        error: 'Path cannot contain empty segments ("//").',
      };
    }
    if (seg === '.' || seg === '..') {
      return {
        valid: false,
        normalized: trimmed,
        error: 'Relative "." or ".." segments are not allowed.',
      };
    }
    if (seg.startsWith('.')) {
      return {
        valid: false,
        normalized: trimmed,
        error: 'Hidden files or folders starting with "." are not allowed.',
      };
    }
  }

  const lower = trimmed.toLowerCase();
  const ignoreLower = ignorePath?.toLowerCase();

  if (lower !== ignoreLower) {
    if (existingFiles.some((f) => f.toLowerCase() === lower)) {
      return {
        valid: false,
        normalized: trimmed,
        error: `A file named "${trimmed}" already exists in this workspace.`,
      };
    }
    if (existingFolders.some((d) => d.toLowerCase() === lower)) {
      return {
        valid: false,
        normalized: trimmed,
        error: `A folder named "${trimmed}" already exists at that path.`,
      };
    }
  }

  // Also ensure no ancestor segment collides with an existing file (e.g., "foo.ti/bar.ti")
  for (let i = 1; i < segments.length; i++) {
    const ancestor = segments.slice(0, i).join('/').toLowerCase();
    if (existingFiles.some((f) => f.toLowerCase() === ancestor)) {
      return {
        valid: false,
        normalized: trimmed,
        error: `"${segments.slice(0, i).join('/')}" is a file, not a folder.`,
      };
    }
  }

  return { valid: true, normalized: trimmed, error: null };
}

export const TICODE_DRAG_MIME = 'application/x-ticode-item';

export interface DraggedTreeItem {
  path: string;
  kind: 'file' | 'folder';
}


export type DropEvaluation =
  | { dest: string; error: null }
  | { dest: null; error: string | null };

export function evaluateDropDestination(
  dragged: DraggedTreeItem,
  targetFolder: string, // '' for workspace root
  existingFiles: string[],
  existingFolders: string[]
): DropEvaluation {
  const slashIdx = dragged.path.lastIndexOf('/');
  const basename = slashIdx >= 0 ? dragged.path.slice(slashIdx + 1) : dragged.path;
  const currentParent = slashIdx >= 0 ? dragged.path.slice(0, slashIdx) : '';

  // Silent no-op when dropped back into its current parent
  if (currentParent === targetFolder) {
    return { dest: null, error: null };
  }

  // Silent no-op when dropping a folder onto itself or its own descendant
  if (dragged.kind === 'folder' && targetFolder !== '') {
    const lowerTarget = targetFolder.toLowerCase();
    const lowerSource = dragged.path.toLowerCase();
    if (lowerTarget === lowerSource || lowerTarget.startsWith(`${lowerSource}/`)) {
      return { dest: null, error: null };
    }
  }

  const destPath = targetFolder ? `${targetFolder}/${basename}` : basename;
  const check = validateWorkspaceRelPath(
    destPath,
    existingFiles,
    existingFolders,
    dragged.path
  );

  if (!check.valid) {
    return {
      dest: null,
      error:
        check.error ??
        `Cannot move "${basename}" to ${targetFolder ? `"${targetFolder}"` : 'workspace root'}: an item with that name already exists.`,
    };
  }

  return { dest: check.normalized, error: null };
}

export function parseDraggedItem(e: React.DragEvent): DraggedTreeItem | null {
  try {
    const raw = e.dataTransfer.getData(TICODE_DRAG_MIME);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DraggedTreeItem;
    if (
      parsed &&
      typeof parsed.path === 'string' &&
      (parsed.kind === 'file' || parsed.kind === 'folder')
    ) {
      return parsed;
    }
  } catch {
    // ignore malformed drag payloads
  }
  return null;
}
