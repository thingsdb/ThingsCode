import { useState, useMemo, useEffect } from 'react';
import {
  Dialog,
  Flex,
  Button,
  Box,
  Text,
  Callout,
  Badge,
  Switch,
} from '@radix-ui/themes';
import Editor from '@monaco-editor/react';
import {
  InfoCircledIcon,
  ExclamationTriangleIcon,
  PlayIcon,
  CodeIcon,
  CheckCircledIcon,
} from '@radix-ui/react-icons';
import { useTheme, useWebSocket, useActiveWorkspaceId } from '../hooks';
import type { Result, WorkspaceType } from '../types';
import { errStr, renderTextWithLinks } from '../utils';


export interface CodeActionModalProps {
  open?: boolean;
  onClose: (open: boolean) => void;
  /** Optional modal header title, e.g. "Rename User" or "Edit Property" */
  title?: string;
  /** Optional short description shown under the title */
  description?: string;
  /** Target scope where the query will run, e.g. "@thingsdb" or "//stuff" */
  scope: string;
  /** Initial ThingsDB code snippet (without commit header; added automatically if requireCommit is true) */
  initialCode: string;
  /** Whether commit history is enabled on the target scope */
  requireCommit?: boolean;
  /** Current workspace environment; 'stg' and 'prod' require explicit confirmation */
  environment?: WorkspaceType;
  /** When set, shows a brief success confirmation banner before calling onSuccess & closing */
  autoCloseDelayMs?: number;
  /** Optional callback fired after a successful execution (e.g. to refresh parent lists) */
  onSuccess?: (result: Result) => void;
}

export default function CodeActionModal({
  open = true,
  onClose,
  title = 'Execute ThingsDB Action',
  description,
  scope,
  initialCode,
  requireCommit = false,
  environment = 'development',
  autoCloseDelayMs,
  onSuccess,
}: CodeActionModalProps) {
  const { appearance } = useTheme();
  const { emit } = useWebSocket();
  const activeId = useActiveWorkspaceId();

  const requiresConfirmation = useMemo(() => {
    const env = environment.toLowerCase();
    return env === 'prod' || env === 'production' || env === 'stg' || env === 'staging';
  }, [environment]);

  const buildInitialEditorValue = (code: string, needsCommit: boolean) => {
    const trimmed = code.trim();
    if (!needsCommit) return trimmed;
    return `commit('<COMMIT_MESSAGE>');\n\n${trimmed}`;
  };

  const initialEditorValue = buildInitialEditorValue(initialCode, requireCommit);

  const [code, setCode] = useState<string>(initialEditorValue);
  const [isConfirmed, setIsConfirmed] = useState<boolean>(false);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [executionResult, setExecutionResult] = useState<Result | null>(null);
  const [prevInitKey, setPrevInitKey] = useState<string>(
    `${scope}\0${initialEditorValue}`
  );

  const [pendingCloseResult, setPendingCloseResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!pendingCloseResult || !autoCloseDelayMs) return;

    const timer = window.setTimeout(() => {
      onSuccess?.(pendingCloseResult);
      setPendingCloseResult(null);
      onClose(false);
    }, autoCloseDelayMs);

    return () => window.clearTimeout(timer);
  }, [pendingCloseResult, autoCloseDelayMs, onSuccess, onClose]);

  const handleCloseNow = () => {
    if (pendingCloseResult) {
      onSuccess?.(pendingCloseResult);
      setPendingCloseResult(null);
    }
    onClose(false);
  };

  const currentInitKey = `${scope}\0${initialEditorValue}`;
  if (currentInitKey !== prevInitKey) {
    setPrevInitKey(currentInitKey);
    setCode(initialEditorValue);
    setIsConfirmed(false);
    setExecutionResult(null);
    setPendingCloseResult(null);
  }

  const canExecute =
    !isRunning &&
    !pendingCloseResult &&
    code.trim().length > 0 &&
    (!requiresConfirmation || isConfirmed);

  const handleExecute = async () => {
    if (!canExecute) return;

    setIsRunning(true);
    setExecutionResult(null);

    try {
      const result: Result = await emit(
        'EXEC_CODE',
        {
          id: activeId,
          scope,
          code,
        },
        true
      );

      setExecutionResult(result);

      if (!result.error && onSuccess) {
        if (autoCloseDelayMs && autoCloseDelayMs > 0) {
          setPendingCloseResult(result);
        } else {
          onSuccess(result);
          onClose(false);
        }
      }
    } catch (err: unknown) {
      setExecutionResult({
        error: errStr(err, 'An unknown network error occurred during query execution.'),
        ts: Date.now(),
      });
    } finally {
      setIsRunning(false);
    }
  };

  const envBadgeColor = useMemo(() => {
    const env = environment.toLowerCase();
    if (env === 'prod' || env === 'production') return 'red';
    if (env === 'stg' || env === 'staging') return 'orange';
    return 'green';
  }, [environment]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      handleCloseNow();
    } else {
      onClose(true);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={handleDialogOpenChange}>
      <Dialog.Content
        aria-describedby={undefined}
        style={{
          width: '60vw',
          maxWidth: '960px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        {/* HEADER */}
        <Box flexShrink="0">
          <Dialog.Title size="3" style={{ margin: 0 }}>
            <Flex align="center" justify="between" gap="2">
              <Flex align="center" gap="2">
                <CodeIcon width="16" height="16" color="var(--iris-9)" />
                <Text size="3" weight="bold">
                  {title}
                </Text>
              </Flex>

              <Flex align="center" gap="2">
                <Badge
                  size="2"
                  color="iris"
                  variant="surface"
                  style={{ fontFamily: 'monospace', fontWeight: 'bold' }}
                >
                  {scope}
                </Badge>
                <Badge
                  size="2"
                  color={envBadgeColor}
                  variant="soft"
                  style={{ textTransform: 'uppercase', fontSize: '10px' }}
                >
                  {environment}
                </Badge>
              </Flex>
            </Flex>
          </Dialog.Title>

          {description && (
            <Flex align="start" gap="2" mt="2">
              <InfoCircledIcon
                width="14"
                height="14"
                color="var(--iris-8)"
                style={{ marginTop: '2px', flexShrink: 0 }}
              />
              <Text size="2" color="gray" style={{ fontStyle: 'italic' }}>
                {description}
              </Text>
            </Flex>
          )}
        </Box>

        {/* CODE EDITOR */}
        <Flex direction="column" gap="1" flexShrink="0">
          <Flex justify="between" align="center">
            <Text size="1" weight="bold" color="gray">
              ThingsDB Query
            </Text>
            {requireCommit && (
              <Badge color="amber" variant="outline" size="1">
                Commit history enabled
              </Badge>
            )}
          </Flex>

          <Box
            style={{
              height: '200px',
              border: '1px solid var(--gray-5)',
              borderRadius: 'var(--radius-3)',
              overflow: 'hidden',
            }}
          >
            <Editor
              theme={appearance === 'dark' ? 'ticode-dark' : 'ticode-light'}
              language="thingsdb"
              path=".ticode-code-action.ti"
              value={code}
              onChange={(val) => setCode(val ?? '')}
              options={{
                fontSize: 12,
                fontFamily: 'monospace',
                minimap: { enabled: false },
                automaticLayout: true,
                lineNumbers: 'on',
                scrollbar: { vertical: 'visible', horizontal: 'visible' },
                tabSize: 4,
              }}
            />
          </Box>
        </Flex>

        {/* EXECUTE & CONFIRMATION BAR */}
        <Flex align="center" justify="between" gap="3" flexShrink="0">
          <Flex align="center" gap="3">
            <Button
              size="2"
              color={requiresConfirmation ? 'orange' : 'green'}
              variant="solid"
              loading={isRunning}
              disabled={!canExecute}
              onClick={() => {
                void handleExecute();
              }}
              style={{ cursor: canExecute ? 'pointer' : 'not-allowed' }}
            >
              <PlayIcon width="14" height="14" />
              Execute
            </Button>

            {requiresConfirmation && (
              <Text as="label" size="2" style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <Switch
                  size="1"
                  color="orange"
                  checked={isConfirmed}
                  onCheckedChange={setIsConfirmed}
                />
                <Text size="2" color={isConfirmed ? 'orange' : 'gray'} weight="medium">
                  Confirm execution on {environment}
                </Text>
              </Text>
            )}
          </Flex>
        </Flex>

        {/* RESULT SPACE */}
        <Flex direction="column" style={{ height: '180px', minHeight: 0 }}>
          <Text size="1" weight="bold" color="gray" mb="1">
            Result
          </Text>

          <Box
            style={{
              flexGrow: 1,
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column',
              border: '1px solid var(--gray-5)',
              borderRadius: 'var(--radius-3)',
              padding: '4px',
            }}
          >
            {!executionResult && !isRunning && (
              <Flex justify="center" align="center" style={{ height: '100%' }}>
                <Text size="1" style={{ fontFamily: 'monospace', color: 'var(--gray-8)' }}>
                  Ready to execute on {scope}.
                </Text>
              </Flex>
            )}

            {isRunning && (
              <Flex justify="center" align="center" style={{ height: '100%' }}>
                <Text size="1" color="iris" className="animate-pulse">
                  Executing query...
                </Text>
              </Flex>
            )}

            {executionResult && (
              <Flex direction="column" gap="2" style={{ height: '100%', minHeight: 0 }}>
                {executionResult.error && (
                  <Callout.Root color="red" size="1" style={{ flexShrink: 0 }}>
                    <Callout.Icon>
                      <ExclamationTriangleIcon />
                    </Callout.Icon>
                    <Callout.Text style={{ wordBreak: 'break-word' }}>
                      {renderTextWithLinks(executionResult.error)}
                    </Callout.Text>
                  </Callout.Root>
                )}

                {executionResult.warning && (
                  <Callout.Root color="amber" size="1" style={{ flexShrink: 0 }}>
                    <Callout.Icon>
                      <InfoCircledIcon />
                    </Callout.Icon>
                    <Callout.Text style={{ wordBreak: 'break-word' }}>
                      {executionResult.warning}
                    </Callout.Text>
                  </Callout.Root>
                )}

                {!executionResult.error && (
                  <>
                    {executionResult.data === undefined || executionResult.data === null ? (
                      <Callout.Root color="green" size="1">
                        <Callout.Icon>
                          <CheckCircledIcon />
                        </Callout.Icon>
                        <Callout.Text>
                          Executed successfully (returned {String(executionResult.data)}).
                        </Callout.Text>
                      </Callout.Root>
                    ) : (
                      <Box style={{ flexGrow: 1, minHeight: 0, overflow: 'hidden' }}>
                        <Editor
                          theme={appearance === 'dark' ? 'ticode-dark' : 'ticode-light'}
                          language="json"
                          path=".ticode-code-action-result.json"
                          value={JSON.stringify(executionResult.data, null, 2)}
                          options={{
                            readOnly: true,
                            domReadOnly: true,
                            fontSize: 12,
                            fontFamily: 'monospace',
                            minimap: { enabled: false },
                            automaticLayout: true,
                            lineNumbers: 'off',
                            scrollbar: { vertical: 'visible', horizontal: 'visible' },
                            tabSize: 2,
                          }}
                        />
                      </Box>
                    )}
                  </>
                )}
              </Flex>
            )}
          </Box>
        </Flex>

        {/* FOOTER */}
        <Flex align="center" justify={pendingCloseResult ? 'between' : 'end'} gap="3" flexShrink="0" pt="1">
          {pendingCloseResult && (
            <Flex align="center" gap="2">
              <CheckCircledIcon width="15" height="15" color="var(--green-9)" />
              <Text size="2" color="green" weight="medium">
                Success — closing window…
              </Text>
            </Flex>
          )}

          <Button
            type="button"
            variant="soft"
            color={pendingCloseResult ? 'green' : 'gray'}
            size="2"
            className="cursor-pointer"
            onClick={handleCloseNow}
          >
            {pendingCloseResult ? 'Close now' : 'Close'}
          </Button>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}