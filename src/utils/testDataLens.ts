import type { DataLensDefinition } from '../types';

export interface LensTestStep {
  id: string;
  label: string;
  status: 'success' | 'warning' | 'error';
  detail: string;
}

export type QueryRunner = (
  scope: string,
  code: string,
  vars: Record<string, unknown> | null
) => Promise<unknown>;

export async function runLensTestPipeline(
  lens: DataLensDefinition,
  scope: string,
  runQuery: QueryRunner,
  parentVars: Record<string, unknown> = {},
  prefix = ''
): Promise<LensTestStep[]> {
  const steps: LensTestStep[] = [];
  const labelPrefix = prefix ? `${prefix} › ${lens.name || 'Lens'}` : lens.name || 'Lens';
  const idField = lens.idField?.trim() || 'id';

  let rawResult: unknown;
  try {
    rawResult = await runQuery(
      scope,
      lens.query,
      Object.keys(parentVars).length > 0 ? parentVars : null
    );
  } catch (err: unknown) {
    steps.push({
      id: crypto.randomUUID(),
      label: `${labelPrefix} › query`,
      status: 'error',
      detail: err instanceof Error ? err.message : String(err),
    });
    return steps;
  }

  if (!Array.isArray(rawResult)) {
    steps.push({
      id: crypto.randomUUID(),
      label: `${labelPrefix} › query`,
      status: 'error',
      detail: `Expected list of objects, got ${rawResult === null ? 'nil' : typeof rawResult}.`,
    });
    return steps;
  }

  if (rawResult.length === 0) {
    steps.push({
      id: crypto.randomUUID(),
      label: `${labelPrefix} › query`,
      status: 'warning',
      detail: '0 rows returned (skipped inspect & child tests)',
    });
    return steps;
  }

  const firstRow = rawResult[0] as Record<string, unknown>;
  if (typeof firstRow !== 'object' || firstRow === null) {
    steps.push({
      id: crypto.randomUUID(),
      label: `${labelPrefix} › query`,
      status: 'error',
      detail: `Row 0 is not an object (got ${typeof firstRow}).`,
    });
    return steps;
  }

  const hasIdField = Object.prototype.hasOwnProperty.call(firstRow, idField);
  const rowKeyVal = firstRow[idField];

  steps.push({
    id: crypto.randomUUID(),
    label: `${labelPrefix} › query`,
    status: hasIdField && rowKeyVal !== undefined && rowKeyVal !== null ? 'success' : 'error',
    detail:
      hasIdField && rowKeyVal !== undefined && rowKeyVal !== null
        ? `${rawResult.length} row(s) — row[0].${idField} = ${JSON.stringify(rowKeyVal)}`
        : `Row 0 missing required idField "${idField}" (found keys: ${Object.keys(firstRow).join(', ') || 'none'})`,
  });

  if (!hasIdField || rowKeyVal === undefined || rowKeyVal === null) {
    return steps;
  }

  const nextVars = { [idField]: rowKeyVal };

  if (lens.inspect?.trim()) {
    try {
      const inspectRes = await runQuery(scope, lens.inspect.trim(), nextVars);
      steps.push({
        id: crypto.randomUUID(),
        label: `${labelPrefix} › inspect (${idField}=${JSON.stringify(rowKeyVal)})`,
        status: inspectRes === null || inspectRes === undefined ? 'warning' : 'success',
        detail:
          inspectRes === null || inspectRes === undefined
            ? 'Returned nil'
            : 'Resolved object',
      });
    } catch (err: unknown) {
      steps.push({
        id: crypto.randomUUID(),
        label: `${labelPrefix} › inspect (${idField}=${JSON.stringify(rowKeyVal)})`,
        status: 'error',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (lens.children && lens.children.length > 0) {
    for (const child of lens.children) {
      if (!child.query.trim()) {
        steps.push({
          id: crypto.randomUUID(),
          label: `${labelPrefix} › ${child.name || 'Child'} › query`,
          status: 'warning',
          detail: 'Skipped (empty query)',
        });
        continue;
      }
      const childSteps = await runLensTestPipeline(
        child,
        scope,
        runQuery,
        nextVars,
        labelPrefix
      );
      steps.push(...childSteps);
    }
  }

  return steps;
}