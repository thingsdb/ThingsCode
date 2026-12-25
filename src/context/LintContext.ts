import { createContext } from 'react';

export interface LintProblem {
  file: string;
  line: number;
  column: number;
  severity: 'error' | 'warning' | 'info';
  rule?: string;
  message: string;
}

export interface LintContextValue {
  problems: LintProblem[];
  loading: boolean;
  error: string | null;
  runLint: (payload: {
    id: string;
    scope: string;
    file: string;
    code: string;
    live: boolean;
    force: boolean;
    refresh?: boolean;
  }) => Promise<void>;
  refreshLint: () => Promise<void>;
  clearProblems: () => void;
}

export const LintContext = createContext<LintContextValue | undefined>(undefined);