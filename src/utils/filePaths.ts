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