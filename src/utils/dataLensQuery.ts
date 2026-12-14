import type { DataLensDefinition } from '../types';

export type LensRow = Record<string, unknown>;

/**
 * Replaces `{fieldName}` tokens in action descriptions with values from the target row.
 */
export function interpolateRowTemplate(
  template: string | undefined,
  row: LensRow
): string | undefined {
  if (!template) return undefined;
  return template.replace(/\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g, (match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(row, key)) return match;
    const val = row[key];
    return val === null || val === undefined ? 'nil' : String(val);
  });
}

/**
 * Builds injected ThingsDB variables for a row's Delete action:
 * includes `parentIdVar` only when defined and distinct from the current `idField`.
 */
export function buildDeleteActionVars(
  lens: DataLensDefinition,
  row: LensRow,
  parentIdVar?: string,
  parentIdValue?: unknown
): Record<string, unknown> {
  const idField = lens.idField?.trim() || 'id';
  const rowIdValue = row[idField];

  return {
    ...(parentIdVar && parentIdVar !== idField && parentIdValue !== undefined
      ? { [parentIdVar]: parentIdValue }
      : {}),
    ...(rowIdValue !== undefined ? { [idField]: rowIdValue } : {}),
  };
}

/**
 * Derives ordered table column keys across returned rows, placing `idField` first.
 */
export function extractTableColumns(rows: LensRow[], idField = 'id'): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const row of rows) {
    if (Object.prototype.hasOwnProperty.call(row, idField) && !seen.has(idField)) {
      seen.add(idField);
      ordered.push(idField);
    }
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        ordered.push(key);
      }
    }
  }

  return ordered;
}

/**
 * Formats a ThingsDB cell value for compact table display.
 */
export function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return 'nil';
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return `[${value.length} items]`;
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('#' in obj) return `#${String(obj['#'])}`;
    return JSON.stringify(value);
  }
  return String(value);
}

/**
 * Returns true when the inspect query is a trivial passthrough of `idField`
 * (e.g., `id`, `id;`, `return id`, `return id;`), allowing us to skip `EXEC_CODE`.
 */
export function isPassthroughIdQuery(query: string, idField: string): boolean {
  const escapedId = idField.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^(?:return\\s+)?${escapedId}\\s*;*$`);
  return pattern.test(query.trim());
}