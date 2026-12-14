import type {
  DataLensDefinition,
  ExportedDataLensDefinition,
  DataLensExportPayload,
  DataLensGroup,
} from '../types';

const IDENTIFIER_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export function isValidIdentifier(value: string): boolean {
  return IDENTIFIER_REGEX.test(value);
}

function serializeLensForExport(lens: DataLensDefinition): ExportedDataLensDefinition {
  const result: ExportedDataLensDefinition = {
    name: lens.name,
    query: lens.query,
  };

  if (lens.idField && lens.idField !== 'id') {
    result.idField = lens.idField;
  }
  if (lens.inspect) {
    result.inspect = lens.inspect;
  }
  if (lens.actions) {
    result.actions = lens.actions;
  }
  if (lens.children && lens.children.length > 0) {
    result.children = lens.children.map(serializeLensForExport);
  }

  return result;
}

export function exportLensGroup(group: DataLensGroup): DataLensExportPayload {
  return {
    version: 1,
    scopeHint: group.scope,
    lenses: group.lenses.map(serializeLensForExport),
  };
}

/**
 * Assigns fresh workspace-unique IDs recursively when importing or installing from a module.
 */
export function hydrateLenses(rawLenses: unknown[]): DataLensDefinition[] {
  return rawLenses.map((item) => {
    const raw = item as Record<string, unknown>;
    const rawIdField = (raw.idField ?? raw.id_field) as string | undefined;
    const rawChildren = Array.isArray(raw.children) ? raw.children : undefined;

    return {
      id: crypto.randomUUID(),
      name: String(raw.name ?? 'Untitled Lens'),
      query: String(raw.query ?? ''),
      ...(rawIdField && rawIdField !== 'id' ? { idField: rawIdField } : {}),
      ...(typeof raw.inspect === 'string' && raw.inspect.trim()
        ? { inspect: raw.inspect }
        : {}),
      ...(raw.actions ? { actions: raw.actions as DataLensDefinition['actions'] } : {}),
      ...(rawChildren && rawChildren.length > 0
        ? { children: hydrateLenses(rawChildren) }
        : {}),
    };
  });
}

export function parseLensImportPayload(jsonText: string): {
  scopeHint?: string;
  lenses: DataLensDefinition[];
} {
  const parsed = JSON.parse(jsonText) as Record<string, unknown>;
  if (!parsed || !Array.isArray(parsed.lenses)) {
    throw new Error('Invalid Data Lens JSON: missing "lenses" array.');
  }

  const scopeHint =
    typeof parsed.scopeHint === 'string'
      ? parsed.scopeHint
      : typeof parsed.scope_hint === 'string'
        ? parsed.scope_hint
        : undefined;

  return {
    scopeHint,
    lenses: hydrateLenses(parsed.lenses),
  };
}

export function createEmptyLens(): DataLensDefinition {
  return {
    id: crypto.randomUUID(),
    name: '',
    query: '',
  };
}