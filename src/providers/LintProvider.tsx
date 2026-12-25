import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LintContext } from '../context';
import { useActiveWorkspace, useActiveWorkspaceId, useWebSocket } from '../hooks';
import type { LintProblem } from '../types';
import { parseQueryVars } from '../utils/thingsdb';

interface LintProviderProps {
  children: React.ReactNode;
}

export interface RunLintPayload {
  id: string;
  scope: string;
  file: string;
  code: string;
  vars?: Record<string, unknown> | null;
  live: boolean;
  force: boolean;
  refresh?: boolean;
}


export function LintProvider({ children }: LintProviderProps) {
  const { emit } = useWebSocket();
  const activeWorkspaceId = useActiveWorkspaceId();
  const { lintStatus, activeFile } = useActiveWorkspace();
  const [problems, setProblems] = useState<LintProblem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearProblems = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setProblems([]);
    setError(null);
    setLoading(false);
  }, []);

  const lastPayloadRef = useRef<RunLintPayload | null>(null);

  const runLint = useCallback(
    async (payload: RunLintPayload) => {
      lastPayloadRef.current = payload;

      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }

      return new Promise<void>((resolve) => {
        timerRef.current = setTimeout(async () => {
          setLoading(true);
          setError(null);
          try {
            const result: LintProblem[] | { problems?: LintProblem[] } =
              await emit('RUN_LINT', payload);

            if (Array.isArray(result)) {
              setProblems(result);
            } else {
              setProblems(result?.problems ?? []);
            }
          } catch (err: unknown) {
            console.error('Failed to run lint:', err);
            setError(err instanceof Error ? err.message : String(err));
          } finally {
            setLoading(false);
            resolve();
          }
        }, payload.refresh ? 0 : 400);
      });
    },
    [emit]
  );

  const refreshLint = useCallback(async () => {
    if (!lastPayloadRef.current) return;
    await runLint({
      ...lastPayloadRef.current,
      vars: parseQueryVars(activeFile?.queryVars ?? null),
      force: true,
      refresh: true,
    });
  }, [runLint, activeFile]);

  useEffect(() => {
    const onExecCode = (e: Event) => {
      const execPayload = (e as CustomEvent<{
        filename?: string;
        file?: string;
        scope?: string;
        code?: string;
        workspaceId?: string;
      }>).detail;

      const base =
        lastPayloadRef.current ??
        (execPayload?.code
          ? {
            id: execPayload.workspaceId ?? activeWorkspaceId ?? '',
            scope: execPayload.scope ?? '',
            file: execPayload.file ?? execPayload.filename ?? '',
            code: execPayload.code,
            live: lintStatus.live,
          }
          : null);

      if (base) {
        void runLint({
          ...base,
          force: true,
          refresh: false, // uses runLint's built-in 400ms delay
        });
      }
    };

    window.addEventListener('thingsdb:exec-code', onExecCode);
    return () => {
      window.removeEventListener('thingsdb:exec-code', onExecCode);
    };
  }, [runLint, activeWorkspaceId, lintStatus.live]);

  return (
    <LintContext.Provider
      value={{
        problems,
        loading,
        error,
        runLint,
        refreshLint,
        clearProblems,
      }}
    >
      {children}
    </LintContext.Provider>
  );
}