import { Flex, Box, Text, Callout } from '@radix-ui/themes';
import { ExclamationTriangleIcon, CheckCircledIcon } from '@radix-ui/react-icons';
import type { LintProblemLike, ModalLintStatus } from './useModalLint';

interface LintResultPanelProps {
  scope: string;
  enabled: boolean;
  requireLintFirst: boolean;
  blockOnError: boolean;
  ignoreErrors: boolean;
  isLinting: boolean;
  status: ModalLintStatus;
  transportError: string | null;
  problems: LintProblemLike[];
  errorCount: number;
  warningCount: number;
  onJumpTo?: (line: number, column: number) => void;
}

export default function LintResultPanel({
  scope,
  enabled,
  requireLintFirst,
  blockOnError,
  ignoreErrors,
  isLinting,
  status,
  transportError,
  problems,
  errorCount,
  warningCount,
  onJumpTo,
}: LintResultPanelProps) {
  if (isLinting) {
    return (
      <Flex justify="center" align="center" style={{ height: '100%' }}>
        <Text size="1" color="iris" className="animate-pulse">
          Running lint on {scope}...
        </Text>
      </Flex>
    );
  }

  if (enabled && transportError) {
    return (
      <Callout.Root color="red" size="1">
        <Callout.Icon>
          <ExclamationTriangleIcon />
        </Callout.Icon>
        <Callout.Text style={{ wordBreak: 'break-word' }}>{transportError}</Callout.Text>
      </Callout.Root>
    );
  }

  if (enabled && problems.length > 0) {
    const blocked = blockOnError && errorCount > 0 && !ignoreErrors;
    return (
      <Flex direction="column" gap="1" style={{ height: '100%', overflowY: 'auto' }}>
        <Callout.Root color={errorCount > 0 ? 'red' : 'amber'} size="1">
          <Callout.Icon>
            <ExclamationTriangleIcon />
          </Callout.Icon>
          <Callout.Text>
            <Flex direction="column" gap="1">
              <Text size="1" weight="bold">
                Lint: {errorCount} error{errorCount === 1 ? '' : 's'}, {warningCount} warning
                {warningCount === 1 ? '' : 's'}
                {blocked ? ' — fix or enable "Ignore lint errors" to execute' : ''}
              </Text>
              {problems.map((p, idx) => {
                const line = p.line ?? 0;
                const col = p.column ?? p.col ?? 0;
                const sev = p.severity ?? p.level ?? 'warning';
                return (
                  <Box
                    key={`${p.file ?? 'modal'}:${line}:${col}:${p.code ?? idx}`}
                    onClick={() => line > 0 && onJumpTo?.(line, col)}
                    style={{
                      fontFamily: 'monospace',
                      fontSize: '11px',
                      wordBreak: 'break-word',
                      cursor: line > 0 && onJumpTo ? 'pointer' : 'default',
                      textDecoration: line > 0 && onJumpTo ? 'underline' : 'none',
                      textUnderlineOffset: '2px',
                    }}
                  >
                    {line}:{col} [{p.code ? `${p.code}/` : ''}
                    {sev}] {p.message}
                  </Box>
                );
              })}
            </Flex>
          </Callout.Text>
        </Callout.Root>
      </Flex>
    );
  }

  if (enabled && status === 'passed') {
    return (
      <Callout.Root color="green" size="1">
        <Callout.Icon>
          <CheckCircledIcon />
        </Callout.Icon>
        <Callout.Text>Lint passed with no issues — ready to execute.</Callout.Text>
      </Callout.Root>
    );
  }

  if (enabled && status === 'stale') {
    return (
      <Flex justify="center" align="center" style={{ height: '100%' }}>
        <Text size="1" color="amber" style={{ fontFamily: 'monospace' }}>
          Code changed since last lint — click Lint again before executing.
        </Text>
      </Flex>
    );
  }

  if (enabled && requireLintFirst && !ignoreErrors) {
    return (
      <Flex justify="center" align="center" style={{ height: '100%' }}>
        <Text size="1" style={{ fontFamily: 'monospace', color: 'var(--gray-9)' }}>
          Click Lint first to check for errors before executing on {scope}.
        </Text>
      </Flex>
    );
  }

  return (
    <Flex justify="center" align="center" style={{ height: '100%' }}>
      <Text size="1" style={{ fontFamily: 'monospace', color: 'var(--gray-8)' }}>
        Ready to execute on {scope}.
      </Text>
    </Flex>
  );
}