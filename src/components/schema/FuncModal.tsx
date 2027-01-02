import { useState, useEffect, useMemo } from 'react';
import { Dialog, Flex, Button, Box, Text, Callout, Badge, Tabs } from '@radix-ui/themes';
import {
  InfoCircledIcon,
  ExclamationTriangleIcon,
  LightningBoltIcon,
  EyeOpenIcon,
  PlayIcon,
} from '@radix-ui/react-icons';
import { useWebSocket, useActiveWorkspaceId, useDraggableModal } from '../../hooks';
import type { Func, Result } from '../../types';
import { errStr, renderTextWithLinks } from '../../utils';
import FuncDefinitionTab from './FuncDefinitionTab';
import { CodeEditor } from '../common';

interface FuncModalProps {
  onClose: (open: boolean) => void;
  scope: string;
  func: Func;
  onRefreshFunc?: () => void;
}

function buildFuncCallSnippet(func: Func): string {
  const args = func.arguments ?? [];
  const bindings = args.map((arg) => `${arg} = nil;  // param: ${arg}`);
  const callExpr = `${func.name}(${args.join(', ')});`;

  return bindings.length > 0
    ? `${bindings.join('\n')}\n\n${callExpr}`
    : callExpr;
}

export default function FuncModal({
  onClose,
  scope,
  func,
  onRefreshFunc,
}: FuncModalProps) {
  const { emit } = useWebSocket();
  const activeId = useActiveWorkspaceId();

  const initialCode = useMemo(() => buildFuncCallSnippet(func), [func]);

  const [activeTab, setActiveTab] = useState<string>('definition');
  const [code, setCode] = useState<string>(initialCode);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [executionResult, setExecutionResult] = useState<Result | null>(null);
  const { style: dragStyle, handleProps, resetPosition } = useDraggableModal();

  useEffect(() => {
    queueMicrotask(() => {
      setCode(initialCode);
      setExecutionResult(null);
      setActiveTab('definition');
    });
  }, [initialCode]);

  const handleExecuteFunc = async () => {
    if (!code.trim()) return;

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
        true,
      );

      setExecutionResult(result);
      if (!result.error && onRefreshFunc) {
        onRefreshFunc();
      }
    } catch (err: unknown) {
      setExecutionResult({
        error: errStr(err, 'An unknown network error occurred during func execution.'),
        ts: Date.now(),
      });
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <Dialog.Root
      defaultOpen
      onOpenChange={(open) => {
        if (!open) resetPosition();
        onClose(open);
      }}
    >
      <Dialog.Content
        aria-describedby={undefined}
        style={{
          width: '60vw',
          maxWidth: '1024px',
          padding: '16px',
          ...dragStyle,
        }}
      >
        <Box flexShrink="0" mb="2">
          <Dialog.Title
            size="3"
            {...handleProps}
            style={{ margin: 0, ...handleProps.style }}
          >
            <Flex align="center" justify="between">
              <Flex align="center" gap="2">
                <Badge
                  size="2"
                  color="iris"
                  variant="surface"
                  style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 'bold' }}
                >
                  {func.name}
                </Badge>
                <Text size="3" weight="bold" color="gray">
                  Function Details
                </Text>
              </Flex>
              {func.withSideEffects ? (
                <Badge
                  color="orange"
                  variant="surface"
                  size="2"
                  style={{ gap: '4px', padding: '0 5px', flexShrink: 0 }}
                >
                  <LightningBoltIcon width="12" height="12" />
                  <Text size="2" weight="medium" style={{ fontSize: '10px', letterSpacing: '0.03em' }}>
                    WSE
                  </Text>
                </Badge>
              ) : (
                <Badge
                  color="gray"
                  variant="outline"
                  size="2"
                  style={{ gap: '4px', padding: '0 5px', flexShrink: 0, borderColor: 'var(--gray-5)' }}
                >
                  <EyeOpenIcon width="12" height="12" color="var(--gray-8)" />
                  <Text size="2" weight="medium" style={{ fontSize: '10px', color: 'var(--gray-10)' }}>
                    NSE
                  </Text>
                </Badge>
              )}
            </Flex>
          </Dialog.Title>

          {func.doc && (
            <Flex align="start" gap="2" mt="2">
              <InfoCircledIcon
                width="14"
                height="14"
                color="var(--iris-8)"
                style={{ marginTop: '2px', flexShrink: 0 }}
              />
              <Text size="2" color="gray" style={{ color: 'var(--gray-10)', fontStyle: 'italic' }}>
                {func.doc}
              </Text>
            </Flex>
          )}
        </Box>

        <Tabs.Root
          value={activeTab}
          onValueChange={setActiveTab}
          style={{
            height: '50vh',
            display: 'flex',
            flexDirection: 'column',
            flexGrow: 1,
            minHeight: 0,
          }}
        >
          <Tabs.List size="2">
            <Tabs.Trigger value="definition" className="cursor-pointer">
              Definition
            </Tabs.Trigger>
            <Tabs.Trigger value="execute" className="cursor-pointer">
              Execute
            </Tabs.Trigger>
          </Tabs.List>

          <Box pt="2" style={{ flexGrow: 1, minHeight: 0 }}>
            {/* CODE VIEW */}
            <Tabs.Content value="definition" style={{ height: '100%' }}>
              <FuncDefinitionTab
                scope={scope}
                func={func}
                onRefreshFunc={onRefreshFunc}
              />
            </Tabs.Content>

            <Tabs.Content
              value="execute"
              style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              {/* THINGSDB QUERY EDITOR */}
              <Flex direction="column" gap="1" flexShrink="0">
                <Flex justify="between" align="center">
                  <Text size="1" weight="bold" color="gray">
                    ThingsDB Query
                  </Text>
                  <Badge color="iris" variant="soft" size="1" style={{ fontFamily: 'monospace' }}>
                    {scope}
                  </Badge>
                </Flex>

                <Box
                  style={{
                    height: '160px',
                    border: '1px solid var(--gray-5)',
                    borderRadius: 'var(--radius-3)',
                    overflow: 'hidden',
                  }}
                >
                  <CodeEditor
                    language="thingsdb"
                    path=".ticode-func-exec.ti"
                    value={code}
                    onChange={(val) => {
                      setCode(val ?? '');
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

              {/* COMPACT TRIGGER RUN */}
              <Flex justify="start" flexShrink="0">
                <Button
                  size="1"
                  color={func.withSideEffects ? 'orange' : 'green'}
                  variant="solid"
                  loading={isRunning}
                  disabled={!code.trim()}
                  onClick={() => {
                    void handleExecuteFunc();
                  }}
                  style={{ cursor: !code.trim() ? 'not-allowed' : 'pointer' }}
                >
                  <PlayIcon width="14" height="14" />
                  Run
                </Button>
              </Flex>

              {/* RESPONSE */}
              <Flex direction="column" style={{ flexGrow: 1, minHeight: 0 }}>
                <Text size="1" weight="bold" color="gray" mb="1">
                  Response
                </Text>

                <Box
                  style={{
                    flexGrow: 1,
                    minHeight: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    border: '1px solid var(--gray-5)',
                    borderRadius: 'var(--radius-3)',
                    padding: '2px',
                  }}
                >
                  {!executionResult && !isRunning && (
                    <Flex justify="center" align="center" style={{ height: '100%' }}>
                      <Text size="1" style={{ fontFamily: 'monospace', color: 'var(--gray-8)' }}>
                        No func execution result available.
                      </Text>
                    </Flex>
                  )}

                  {isRunning && (
                    <Flex justify="center" align="center" style={{ height: '100%' }}>
                      <Text size="1" color="iris" className="animate-pulse">
                        Waiting for response...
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

                      {executionResult.data !== undefined && !executionResult.error && (
                        <Box
                          style={{
                            flexGrow: 1,
                            minHeight: 0,
                            overflow: 'hidden',
                          }}
                        >
                          <CodeEditor
                            language="json"
                            path=".ticode-func-result.json"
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
                    </Flex>
                  )}
                </Box>
              </Flex>
            </Tabs.Content>
          </Box>
        </Tabs.Root>

        <Flex gap="3" justify="end" flexShrink="0" style={{ paddingTop: '12px', marginTop: '12px' }}>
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