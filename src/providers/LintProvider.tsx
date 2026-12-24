import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LintContext } from '../context';
import { useWebSocket } from '../hooks';
import type { LintProblem } from '../types';

interface LintProviderProps {
  children: React.ReactNode;
}

export interface RunLintPayload {
  id: string;
  scope: string;
  file: string;
  code: string;
  live: boolean;
  refresh?: boolean;
}

export function LintProvider({ children }: LintProviderProps) {
  const { emit } = useWebSocket();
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

  useEffect(() => {
    const onExecCode = () => {
      if (lastPayloadRef.current) {
        void runLint(lastPayloadRef.current);
      }
    };

    window.addEventListener('thingsdb:exec-code', onExecCode);
    return () => window.removeEventListener('thingsdb:exec-code', onExecCode);
  }, [runLint]);

  return (
    <LintContext.Provider
      value={{
        problems,
        loading,
        error,
        runLint,
        clearProblems,
      }}
    >
      {children}
    </LintContext.Provider>
  );
}