import { createContext } from 'react';
import type { RunLintPayload } from '../providers/LintProvider';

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
  runLint: (payload: RunLintPayload) => Promise<void>;
  refreshLint: () => Promise<void>;
  clearProblems: () => void;
}

export const LintContext = createContext<LintContextValue | undefined>(undefined);