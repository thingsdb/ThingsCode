import { useState, useMemo, useCallback } from 'react';
import { useWebSocket } from '../../hooks';
import type { LintProblem } from '../../types';
import { errStr } from '../../utils';

export type ModalLintStatus = 'idle' | 'passed' | 'failed' | 'stale';

export interface CodeActionLintOptions {
  enabled?: boolean;
  /** Block execution when lint reports errors (default: true) */
  blockOnError?: boolean;
  /** Require a manual Lint pass on the current code before Execute (default: true) */
  requireLintFirst?: boolean;
  /** Virtual file path used to isolate modal diagnostics */
  file?: string;
  /** Optional vars override passed to RUN_LINT */
  vars?: Record<string, unknown> | null;
}

export interface LintProblemLike {
  file?: string;
  line?: number;
  column?: number;
  col?: number;
  severity?: string;
  level?: string;
  code?: string;
  message: string;
}

function sanitizeScopeForPath(scope: string): string {
  const cleaned = scope.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^_+/, '');
  return cleaned || 'default';
}

export function toSafeModalFilePath(scope: string): string {
  return `.ticode-code-action-${sanitizeScopeForPath(scope)}.ti`;
}

type RunLintResponse = LintProblem[] | { problems?: LintProblem[] } | null | undefined;

export function useModalLint(params: {
  open: boolean;
  activeId: string | null | undefined;
  scope: string;
  vars: Record<string, unknown> | null;
  lint: boolean | CodeActionLintOptions;
  resetKey: string;
}) {
  const { activeId, scope, vars, lint, resetKey } = params;
  const { emit } = useWebSocket();

  const config = useMemo(() => {
    const file = toSafeModalFilePath(scope);
    if (typeof lint === 'boolean') {
      return {
        enabled: lint,
        blockOnError: true,
        requireLintFirst: true,
        file,
        vars,
      };
    }
    return {
      enabled: lint.enabled ?? true,
      blockOnError: lint.blockOnError ?? true,
      requireLintFirst: lint.requireLintFirst ?? true,
      file: lint.file ?? file,
      vars: lint.vars !== undefined ? lint.vars : vars,
    };
  }, [lint, scope, vars]);

  const [problems, setProblems] = useState<LintProblemLike[]>([]);
  const [status, setStatus] = useState<ModalLintStatus>('idle');
  const [isLinting, setIsLinting] = useState(false);
  const [transportError, setTransportError] = useState<string | null>(null);
  const [ignoreErrors, setIgnoreErrors] = useState(false);
  const [prevResetKey, setPrevResetKey] = useState(resetKey);

  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setProblems([]);
    setStatus('idle');
    setTransportError(null);
    setIgnoreErrors(false);
  }

  const modalProblems = useMemo<LintProblemLike[]>(() => {
    if (!config.enabled) return [];
    return problems;
  }, [config.enabled, problems]);

  const errorProblems = useMemo(
    () => modalProblems.filter((p) => (p.severity ?? p.level) === 'error'),
    [modalProblems]
  );

  const warningCount = modalProblems.length - errorProblems.length;

  const triggerLint = useCallback(
    async (code: string) => {
      if (!config.enabled || !activeId || !code.trim()) return;
      setIsLinting(true);
      setTransportError(null);

      try {
        const result = (await emit('RUN_LINT', {
          id: activeId,
          scope,
          file: config.file,
          code,
          live: false,
          force: true,
          refresh: true,
          vars: config.vars ?? null,
        })) as RunLintResponse;

        const nextProblems: LintProblemLike[] = Array.isArray(result)
          ? result
          : (result?.problems ?? []);

        setProblems(nextProblems);

        const hasBlocking =
          config.blockOnError &&
          nextProblems.some((p) => (p.severity ?? p.level) === 'error');

        setStatus(hasBlocking ? 'failed' : 'passed');
      } catch (err: unknown) {
        setTransportError(errStr(err, 'Lint request failed.'));
        setStatus('failed');
      } finally {
        setIsLinting(false);
      }
    },
    [config.enabled, config.blockOnError, config.file, config.vars, activeId, scope, emit]
  );

  const markCodeEdited = useCallback(() => {
    setIgnoreErrors(false);
    setTransportError(null);
    if (config.enabled) {
      setStatus((prev) => (prev === 'idle' ? 'idle' : 'stale'));
    }
  }, [config.enabled]);

  const lintSatisfied =
    !config.enabled ||
    ignoreErrors ||
    (status === 'passed' && (!config.blockOnError || errorProblems.length === 0)) ||
    (!config.requireLintFirst && status !== 'failed');

  return {
    config,
    status,
    isLinting,
    transportError,
    ignoreErrors,
    setIgnoreErrors,
    modalProblems,
    errorProblems,
    warningCount,
    lintSatisfied,
    triggerLint,
    markCodeEdited,
  };
}