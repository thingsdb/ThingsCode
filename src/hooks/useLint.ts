import { useContext } from 'react';
import { LintContext } from '../context';

export function useLint() {
  const ctx = useContext(LintContext);
  if (!ctx) {
    throw new Error('useLint must be used within a LintProvider');
  }
  return ctx;
}