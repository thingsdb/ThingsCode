import { useState, useMemo, useRef } from 'react';
import { Dialog, Flex, Button, Box, Text, Callout, Badge, Switch } from '@radix-ui/themes';
import {
  InfoCircledIcon,
  ExclamationTriangleIcon,
  PlayIcon,
  CodeIcon,
  CheckCircledIcon,
} from '@radix-ui/react-icons';
import type { editor } from 'monaco-editor';
import { useWebSocket, useActiveWorkspaceId, useDraggableModal } from '../../hooks';
import type { Result, WorkspaceType } from '../../types';
import { errStr, renderTextWithLinks } from '../../utils';
import CodeEditor from './CodeEditor';
import LintResultPanel from './LintResultPanel';
import {
  useModalLint,
  type CodeActionLintOptions,
} from './useModalLint';
import { LintSearchIcon } from './icons';


const MIN_EDITOR_HEIGHT = 140;
const MAX_EDITOR_HEIGHT = 460;
const MIN_RESULT_HEIGHT = 96;


export type { CodeActionLintOptions } from './useModalLint';

export interface CodeActionModalProps {
  open?: boolean;
  onClose: (open: boolean) => void;
  title?: string;
  description?: string;
  scope: string;
  initialCode: string;
  vars?: Record<string, unknown> | null;
  requireCommit?: boolean;
  environment?: WorkspaceType;
  lint?: boolean | CodeActionLintOptions;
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
  lint = false,
  onSuccess,
}: CodeActionModalProps) {
  const { emit } = useWebSocket();
  const activeId = useActiveWorkspaceId();
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);

  const requiresConfirmation = useMemo(() => {
    const env = environment.toLowerCase();
    return env === 'prod' || env === 'production' || env === 'stg' || env === 'staging';
  }, [environment]);

  const initialEditorValue = useMemo(() => {
    const trimmed = initialCode.trim();
    if (!requireCommit) return trimmed;
    return `commit('<COMMIT_MESSAGE>');\n\n${trimmed}`;
  }, [initialCode, requireCommit]);

  const resetKey = `${scope}\0${initialEditorValue}`;
  const [code, setCode] = useState(initialEditorValue);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [executionResult, setExecutionResult] = useState<Result | null>(null);
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  const { style: dragStyle, handleProps, resetPosition } = useDraggableModal();

  const [editorHeight, setEditorHeight] = useState(320);
  const dragStateRef = useRef<{ startY: number; startHeight: number } | null>(null);

  const handleSplitPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = { startY: e.clientY, startHeight: editorHeight };
  };

  const handleSplitPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const deltaY = e.clientY - drag.startY;
    const maxAllowed = Math.max(
      MIN_EDITOR_HEIGHT,
      window.innerHeight * 0.9 - 260 - MIN_RESULT_HEIGHT,
    );
    const next = Math.min(
      Math.min(MAX_EDITOR_HEIGHT, maxAllowed),
      Math.max(MIN_EDITOR_HEIGHT, drag.startHeight + deltaY),
    );
    setEditorHeight(next);
  };

  const handleSplitPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current) {
      dragStateRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setCode(initialEditorValue);
    setIsConfirmed(false);
    setExecutionResult(null);
  }

  const lintState = useModalLint({
    open,
    activeId,
    scope,
    vars,
    lint,
    resetKey,
  });

  const varsParsed = useMemo(() => (vars ? JSON.stringify(vars) : undefined), [vars]);

  const canExecute =
    !isRunning &&
    !lintState.isLinting &&
    code.trim().length > 0 &&
    lintState.lintSatisfied &&
    (!requiresConfirmation || isConfirmed);

  const jumpTo = (line: number, column: number) => {
    const ed = editorRef.current;
    if (!ed) return;
    const pos = { lineNumber: Math.max(1, line), column: Math.max(1, column) };
    ed.setPosition(pos);
    ed.revealPositionInCenter(pos);
    ed.focus();
  };

  const handleExecute = async () => {
    if (!canExecute) return;
    setIsRunning(true);
    setExecutionResult(null);

    try {
      const result: Result = await emit('EXEC_CODE', { id: activeId, scope, code, vars }, true);
      setExecutionResult(result);
      if (!result.error && onSuccess) onSuccess(result);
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
      onOpenChange={(nextOpen) => {
        if (!nextOpen) resetPosition();
        onClose(nextOpen);
      }}
    >
      <Dialog.Content
        aria-describedby={undefined}
        style={{
          width: '60vw',
          maxWidth: '960px',
          maxHeight: '90vh',
          height: '72vh',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          overflow: 'hidden',
          ...dragStyle,
        }}
      >
        <Box flexShrink="0">
          <Dialog.Title size="3" {...handleProps} style={{ margin: 0, ...handleProps.style }}>
            <Flex align="center" justify="between" gap="2">
              <Flex align="center" gap="2">
                <CodeIcon width="16" height="16" color="var(--iris-9)" />
                <Text size="3" weight="bold">
                  {title}
                </Text>
              </Flex>
              <Flex align="center" gap="2">
                <Badge size="2" color="iris" variant="surface" style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>
                  {scope}
                </Badge>
                <Badge size="2" color={envBadgeColor} variant="soft" style={{ textTransform: 'uppercase', fontSize: '10px' }}>
                  {environment}
                </Badge>
              </Flex>
            </Flex>
          </Dialog.Title>

          {description && (
            <Flex align="start" gap="2" mt="2">
              <InfoCircledIcon width="14" height="14" color="var(--iris-8)" style={{ marginTop: '2px', flexShrink: 0 }} />
              <Text size="2" color="gray" style={{ fontStyle: 'italic' }}>
                {description}
              </Text>
            </Flex>
          )}
        </Box>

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

          <Box style={{
            height: `${editorHeight}px`,
            border: '1px solid var(--gray-5)',
            borderRadius: 'var(--radius-3)',
            overflow: 'hidden'
          }}>
            <CodeEditor
              language="thingsdb"
              path={lintState.config.file}
              value={code}
              onMount={(ed) => {
                editorRef.current = ed;
              }}
              onChange={(val) => {
                setCode(val ?? '');
                setExecutionResult(null);
                lintState.markCodeEdited();
              }}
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

        <Flex align="center" justify="between" gap="3" flexShrink="0" wrap="wrap">
          <Flex align="center" gap="3" wrap="wrap">
            {lintState.config.enabled && (
              <Button
                size="2"
                color="iris"
                variant="soft"
                loading={lintState.isLinting}
                disabled={isRunning || !code.trim()}
                onClick={() => {
                  setExecutionResult(null);
                  void lintState.triggerLint(code);
                }}
                style={{ cursor: isRunning || !code.trim() ? 'not-allowed' : 'pointer' }}
              >
                <LintSearchIcon />
                Lint
              </Button>
            )}

            <Button
              size="2"
              color={requiresConfirmation ? 'orange' : 'green'}
              variant="solid"
              loading={isRunning}
              disabled={!canExecute}
              onClick={() => void handleExecute()}
              style={{ cursor: canExecute ? 'pointer' : 'not-allowed' }}
            >
              <PlayIcon width="14" height="14" />
              Execute
            </Button>

            {lintState.config.enabled && lintState.config.blockOnError && lintState.errorProblems.length > 0 && (
              <Text as="label" size="2" style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <Switch
                  size="1"
                  color="red"
                  checked={lintState.ignoreErrors}
                  onCheckedChange={lintState.setIgnoreErrors}
                />
                <Text size="2" color={lintState.ignoreErrors ? 'red' : 'gray'} weight="medium">
                  Ignore lint errors
                </Text>
              </Text>
            )}

            {requiresConfirmation && (
              <Text as="label" size="2" style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <Switch size="1" color="orange" checked={isConfirmed} onCheckedChange={setIsConfirmed} />
                <Text size="2" color={isConfirmed ? 'orange' : 'gray'} weight="medium">
                  Confirm execution on {environment}
                </Text>
              </Text>
            )}
          </Flex>
        </Flex>

        <Box
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize query editor and result"
          onPointerDown={handleSplitPointerDown}
          onPointerMove={handleSplitPointerMove}
          onPointerUp={handleSplitPointerUp}
          onPointerCancel={handleSplitPointerUp}
          onDoubleClick={() => setEditorHeight(320)}
          style={{
            height: '8px',
            margin: '-4px 0',
            cursor: 'row-resize',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            touchAction: 'none',
            flexShrink: 0,
          }}
        >
          <Box
            style={{
              width: '48px',
              height: '3px',
              borderRadius: '999px',
              background: 'var(--gray-6)',
            }}
          />
        </Box>

        <Flex direction="column" style={{
          flex: 1,
          minHeight: MIN_RESULT_HEIGHT
        }}>
          <Text size="1" weight="bold" color="gray" mb="1" style={{ flexShrink: 0 }}>
            {executionResult ? 'Result' : lintState.config.enabled ? 'Lint / Result' : 'Result'}
          </Text>

          <Box style={{ flexGrow: 1, minHeight: 0, display: 'flex', flexDirection: 'column', border: '1px solid var(--gray-5)', borderRadius: 'var(--radius-3)', padding: '4px' }}>
            {isRunning ? (
              <Flex justify="center" align="center" style={{ height: '100%' }}>
                <Text size="1" color="iris" className="animate-pulse">
                  Executing query...
                </Text>
              </Flex>
            ) : executionResult ? (
              <Flex direction="column" gap="2" style={{ height: '100%', minHeight: 0, overflowY: 'auto' }}>
                {executionResult.error && (
                  <Callout.Root color="red" size="1" style={{ flexShrink: 0 }}>
                    <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
                    <Callout.Text style={{ wordBreak: 'break-word' }}>
                      {renderTextWithLinks(executionResult.error)}
                    </Callout.Text>
                  </Callout.Root>
                )}
                {executionResult.warning && (
                  <Callout.Root color="amber" size="1" style={{ flexShrink: 0 }}>
                    <Callout.Icon><InfoCircledIcon /></Callout.Icon>
                    <Callout.Text style={{ wordBreak: 'break-word' }}>{executionResult.warning}</Callout.Text>
                  </Callout.Root>
                )}
                {!executionResult.error &&
                  (executionResult.data === undefined || executionResult.data === null ? (
                    <Callout.Root color="green" size="1">
                      <Callout.Icon><CheckCircledIcon /></Callout.Icon>
                      <Callout.Text>Executed successfully (returned {String(executionResult.data)}).</Callout.Text>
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
                  ))}
              </Flex>
            ) : (
              <LintResultPanel
                scope={scope}
                enabled={lintState.config.enabled}
                requireLintFirst={lintState.config.requireLintFirst}
                blockOnError={lintState.config.blockOnError}
                ignoreErrors={lintState.ignoreErrors}
                isLinting={lintState.isLinting}
                status={lintState.status}
                transportError={lintState.transportError}
                problems={lintState.modalProblems}
                errorCount={lintState.errorProblems.length}
                warningCount={lintState.warningCount}
                onJumpTo={jumpTo}
              />
            )}
          </Box>
        </Flex>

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