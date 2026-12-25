import { useState, useMemo } from 'react';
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
import {
  InfoCircledIcon,
  ExclamationTriangleIcon,
  PlayIcon,
  CodeIcon,
  CheckCircledIcon,
} from '@radix-ui/react-icons';
import { useWebSocket, useActiveWorkspaceId, useDraggableModal } from '../../hooks';
import type { Result, WorkspaceType } from '../../types';
import { errStr, renderTextWithLinks } from '../../utils';
import CodeEditor from './CodeEditor';

export interface CodeActionModalProps {
  /** Controlled open state (optional if parent mounts conditionally) */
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
  /** Optional query vars (JSON string) */
  vars?: Record<string, unknown> | null;
  /** Whether commit history is enabled on the target scope */
  requireCommit?: boolean;
  /** Current workspace environment; 'stg' and 'prod' require explicit confirmation */
  environment?: WorkspaceType;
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
  vars = null,
  requireCommit = false,
  environment = 'development',
  onSuccess,
}: CodeActionModalProps) {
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
  const { style: dragStyle, handleProps, resetPosition } = useDraggableModal();

  const varsParsed = useMemo(() => {
    return vars ? JSON.stringify(vars) : undefined;
  }, [vars]);

  const currentInitKey = `${scope}\0${initialEditorValue}`;
  if (currentInitKey !== prevInitKey) {
    setPrevInitKey(currentInitKey);
    setCode(initialEditorValue);
    setIsConfirmed(false);
    setExecutionResult(null);
  }

  const canExecute =
    !isRunning &&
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
          vars,
        },
        true
      );

      setExecutionResult(result);

      if (!result.error && onSuccess) {
        onSuccess(result);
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

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(open) => {
        if (!open) resetPosition();
        onClose(open);
      }}
    >
      <Dialog.Content
        aria-describedby={undefined}
        style={{
          width: '60vw',
          maxWidth: '960px',
          maxHeight: '90vh',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          overflow: 'hidden',
          ...dragStyle,
        }}
      >
        {/* HEADER */}
        <Box flexShrink="0">
          <Dialog.Title
            size="3"
            {...handleProps}
            style={{ margin: 0, ...handleProps.style }}
          >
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
            <Flex align="center" gap="2">
              <Text size="1" weight="bold" color="gray">
                ThingsDB Query
              </Text>
              {vars && (
                <Badge color="gray" variant="soft" size="1" style={{ fontFamily: 'monospace' }}>
                  vars: {varsParsed}
                </Badge>
              )}
            </Flex>
            {requireCommit && (
              <Badge color="amber" variant="outline" size="1">
                Commit history enabled
              </Badge>
            )}
          </Flex>

          <Box
            style={{
              height: '320px',
              border: '1px solid var(--gray-5)',
              borderRadius: 'var(--radius-3)',
              overflow: 'hidden',
            }}
          >
            <CodeEditor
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
                scrollBeyondLastLine: false,
                scrollbar: { vertical: 'auto', horizontal: 'auto' },
                tabSize: 4,
                padding: { top: 6, bottom: 6 },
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
              <Text
                as="label"
                size="2"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                }}
              >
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

        {/* RESULT SPACE (Compact fixed height) */}
        <Flex direction="column" style={{ height: '110px', minHeight: 0, flexShrink: 0 }}>
          <Text size="1" weight="bold" color="gray" mb="1" style={{ flexShrink: 0 }}>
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
              <Flex direction="column" gap="2" style={{ height: '100%', minHeight: 0, overflowY: 'auto' }}>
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
                      <Box style={{ flexGrow: 1, minHeight: '56px', overflow: 'hidden' }}>
                        <CodeEditor
                          height="100%"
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
                            scrollBeyondLastLine: false,
                            scrollbar: { vertical: 'auto', horizontal: 'auto' },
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
        <Flex gap="3" justify="end" flexShrink="0" pt="1">
          <Dialog.Close>
            <Button type="button" variant="soft" color="gray" size="2" className="cursor-pointer">
              Close
            </Button>
          </Dialog.Close>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}