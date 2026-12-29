import { useState, useEffect, useMemo, useRef } from 'react';
import { Flex, Text, Box, Badge, TextField, IconButton, Button, Tooltip } from '@radix-ui/themes';
import {
  InfoCircledIcon,
  LightningBoltIcon,
  EyeOpenIcon,
  CodeIcon,
  MagnifyingGlassIcon,
  Cross2Icon,
  PlusIcon,
  Pencil1Icon,
  TrashIcon,
} from '@radix-ui/react-icons';
import { useActiveWorkspace } from '../../hooks';
import type { Method } from '../../types';
import { CodeEditor, CodeActionModal} from '../common';

interface MethodsTabProps {
  initialSearch?: string;
  methods: Record<string, Method> | undefined;
  editorPathPrefix: 'enum' | 'type' | string;
  /** Name of the owning Type or Enum */
  targetName?: string;
  scope: string;
  onRefresh?: () => void;
}

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

function buildMethodClosure(methodName: string, method: Method): string {
  const rawDef = (method.definition ?? '').trim();
  if (rawDef.startsWith('|')) {
    return rawDef;
  }

  const args = method.arguments.length > 0 ? method.arguments.join(', ') : 'this';
  const indentedBody = rawDef
    ? rawDef
      .split('\n')
      .map((line) => (line ? `    ${line}` : line))
      .join('\n')
    : `    // ${methodName} implementation\n    nil;`;

  return `|${args}| {\n${indentedBody}\n}`;
}

export default function MethodsTab({
  initialSearch,
  methods,
  editorPathPrefix,
  targetName,
  scope,
  onRefresh,
}: MethodsTabProps) {
  const { requireCommit, workspace, lintStatus } = useActiveWorkspace();

  const [selectedMethodName, setSelectedMethodName] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState(initialSearch ?? '');
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);

  const pendingInitialSelectRef = useRef(Boolean(initialSearch?.trim()));
  const lastInitialSearchRef = useRef(initialSearch);

  const isEnum = editorPathPrefix === 'enum';
  const isType = editorPathPrefix === 'type';
  const canModifyMethods = (isType || isEnum) && Boolean(targetName);
  const modFn = isEnum ? 'mod_enum' : 'mod_type';
  const entityLabel = isEnum ? 'enum' : 'type';

  // Sort methods
  const methodNames = useMemo(() => {
    return methods ? Object.keys(methods).sort() : [];
  }, [methods]);

  const filtered = useMemo(() => {
    const cleanedQuery = searchQuery.trim().toLowerCase();
    if (!cleanedQuery) {
      return methodNames;
    }

    return methodNames.filter((name) => name.toLowerCase().includes(cleanedQuery));
  }, [methodNames, searchQuery]);

  useEffect(() => {
    if (methodNames.length > 0) {
      queueMicrotask(() => {
        setSelectedMethodName((prev) =>
          prev && methodNames.includes(prev) ? prev : methodNames[0]
        );
      });
    } else {
      queueMicrotask(() => {
        setSelectedMethodName(null);
      });
    }
  }, [methodNames]);

  useEffect(() => {
    if (initialSearch === lastInitialSearchRef.current) return;
    lastInitialSearchRef.current = initialSearch;

    const nextQuery = initialSearch ?? '';
    setSearchQuery(nextQuery);
    pendingInitialSelectRef.current = Boolean(nextQuery.trim());
  }, [initialSearch]);

  useEffect(() => {
    if (filtered.length === 0) {
      queueMicrotask(() => {
        setSelectedMethodName(null);
      });
      return;
    }

    queueMicrotask(() => {
      if (pendingInitialSelectRef.current) {
        pendingInitialSelectRef.current = false;
        setSelectedMethodName(filtered[0]);
        return;
      }

      setSelectedMethodName((prev) =>
        prev && filtered.includes(prev) ? prev : filtered[0]
      );
    });
  }, [filtered]);

  const openAddMethodModal = () => {
    if (!targetName) return;

    setActionModal({
      title: `Add Method to '${targetName}'`,
      description: `Define a new method closure on ${entityLabel} '${targetName}' in ${scope}.`,
      initialCode: [
        `// Add a method to ${entityLabel} '${targetName}' (first closure argument is 'this')`,
        `${modFn}('${targetName}', 'add', '<METHOD_NAME>', |this| -> (${targetName}) {`,
        `    "Optional docstring describing this method";`,
        `    this;`,
        `});`,
      ].join('\n'),
    });
  };

  const openModifyMethodModal = (methodName: string, method: Method) => {
    if (!targetName) return;
    const escapedTarget = targetName.replace(/'/g, "\\'");
    const escapedMethod = methodName.replace(/'/g, "\\'");
    const closureCode = buildMethodClosure(methodName, method);

    setActionModal({
      title: `Modify Method '${targetName}.${methodName}'`,
      description: `Update the closure for method '${methodName}' on ${entityLabel} '${targetName}'.`,
      initialCode: [
        `// Modify method '${targetName}.${methodName}'`,
        `${modFn}('${escapedTarget}', 'mod', '${escapedMethod}', ${closureCode});`,
      ].join('\n'),
    });
  };

  const openDeleteMethodModal = (methodName: string) => {
    if (!targetName) return;
    const escapedTarget = targetName.replace(/'/g, "\\'");
    const escapedMethod = methodName.replace(/'/g, "\\'");

    setActionModal({
      title: `Delete Method '${targetName}.${methodName}'`,
      description: `Remove method '${methodName}' from ${entityLabel} '${targetName}'.`,
      initialCode: [
        `// Delete method '${targetName}.${methodName}'`,
        `${modFn}('${escapedTarget}', 'del', '${escapedMethod}');`,
      ].join('\n'),
    });
  };

  const actionModalElement = actionModal && (
    <CodeActionModal
      open={true}
      lint={lintStatus.enabled}
      onClose={(open) => {
        if (!open) setActionModal(null);
      }}
      title={actionModal.title}
      description={actionModal.description}
      scope={scope}
      initialCode={actionModal.initialCode}
      requireCommit={requireCommit}
      environment={workspace.type}
      onSuccess={() => {
        onRefresh?.();
      }}
    />
  );

  if (methodNames.length === 0) {
    return (
      <>
        <Flex direction="column" style={{ height: '100%' }}>
          {canModifyMethods && (
            <Flex justify="end" p="1">
              <Button
                size="1"
                variant="soft"
                color="iris"
                className="cursor-pointer"
                onClick={openAddMethodModal}
              >
                <PlusIcon width="13" height="13" />
                Add Method
              </Button>
            </Flex>
          )}
          <Flex align="center" justify="center" style={{ flexGrow: 1 }}>
            <Text size="2" style={{ fontStyle: 'italic', color: 'var(--gray-8)' }}>
              {`'No custom methods defined on this ${entityLabel}.'`}
            </Text>
          </Flex>
        </Flex>
        {actionModalElement}
      </>
    );
  }

  const activeMethod: Method | undefined = methods?.[selectedMethodName ?? ''];

  return (
    <>
      <Flex gap="3" style={{ height: '100%', minHeight: 0 }}>
        <Flex
          direction="column"
          gap="2"
          style={{ height: '100%', minHeight: 0, width: '240px', flexShrink: 0 }}
        >
          <Flex align="center" gap="1" style={{ flexShrink: 0 }}>
            <TextField.Root
              placeholder="Search name..."
              value={searchQuery}
              onChange={(e) => {
                pendingInitialSelectRef.current = false;
                setSearchQuery(e.target.value);
              }}
              size="1"
              style={{ flexGrow: 1 }}
            >
              <TextField.Slot>
                <MagnifyingGlassIcon height="14" width="14" />
              </TextField.Slot>
              {searchQuery && (
                <TextField.Slot style={{ paddingRight: '4px' }}>
                  <IconButton
                    size="1"
                    variant="ghost"
                    color="gray"
                    onClick={() => {
                      pendingInitialSelectRef.current = false;
                      setSearchQuery('');
                    }}
                    style={{ cursor: 'pointer', height: '16px', width: '16px' }}
                  >
                    <Cross2Icon height="12" width="12" />
                  </IconButton>
                </TextField.Slot>
              )}
            </TextField.Root>

            {canModifyMethods && (
              <Tooltip content="Add new method">
                <IconButton
                  size="1"
                  variant="soft"
                  color="iris"
                  className="cursor-pointer"
                  onClick={openAddMethodModal}
                  style={{ flexShrink: 0 }}
                >
                  <PlusIcon width="13" height="13" />
                </IconButton>
              </Tooltip>
            )}
          </Flex>

          <Flex
            direction="column"
            gap="1"
            style={{
              width: '100%',
              flexGrow: 1,
              minHeight: 0,
              overflowY: 'auto',
              border: '1px solid var(--gray-4)',
              borderRadius: 'var(--radius-3)',
              padding: '2px',
              backgroundColor: 'var(--gray-1)',
            }}
          >
            {methodNames.length > 0 && filtered.length === 0 && (
              <Box
                py="3"
                px="2"
                style={{
                  textAlign: 'center',
                  border: '1px dashed var(--gray-5)',
                  borderRadius: 'var(--radius-2)',
                }}
              >
                <Text size="1" color="gray">
                  No matching methods match your query.
                </Text>
              </Box>
            )}
            {filtered.map((mName) => {
              const isSelected = mName === selectedMethodName;
              return (
                <Box
                  key={mName}
                  onClick={() => {
                    setSelectedMethodName(mName);
                  }}
                  px="2"
                  py="1"
                  style={{
                    borderRadius: 'var(--radius-2)',
                    cursor: 'pointer',
                    backgroundColor: isSelected ? 'var(--iris-9)' : 'transparent',
                    transition: 'background-color 0.1s ease',
                  }}
                >
                  <Text
                    size="1"
                    weight={isSelected ? 'bold' : 'regular'}
                    style={{
                      color: isSelected ? '#fff' : 'var(--gray-12)',
                      fontFamily: 'monospace',
                      wordBreak: 'break-all',
                    }}
                  >
                    {mName}()
                  </Text>
                </Box>
              );
            })}
          </Flex>
        </Flex>

        <Flex direction="column" style={{ flexGrow: 1, minHeight: 0, gap: '8px' }}>
          {activeMethod && selectedMethodName ? (
            <Flex direction="column" style={{ height: '100%', minHeight: 0 }} gap="2">
              <Flex align="center" justify="between" gap="2" flexShrink="0">
                <Flex align="center" gap="2" style={{ minWidth: 0 }}>
                  <CodeIcon color="gray" style={{ flexShrink: 0 }} />
                  <Text size="1" weight="bold" truncate style={{ fontFamily: 'monospace' }}>
                    {selectedMethodName}({activeMethod.arguments.join(', ') || ''})
                  </Text>
                </Flex>

                <Flex align="center" gap="2" flexShrink="0">
                  {activeMethod.withSideEffects ? (
                    <Badge color="orange" variant="surface" size="1" style={{ gap: '2px' }}>
                      <LightningBoltIcon width="10" height="10" />
                      <Text style={{ fontSize: '9px' }}>WSE</Text>
                    </Badge>
                  ) : (
                    <Badge
                      color="gray"
                      variant="outline"
                      size="1"
                      style={{ gap: '2px', borderColor: 'var(--gray-4)' }}
                    >
                      <EyeOpenIcon width="10" height="10" color="var(--gray-7)" />
                      <Text style={{ fontSize: '9px', color: 'var(--gray-9)' }}>NSE</Text>
                    </Badge>
                  )}

                  {canModifyMethods && (
                    <>
                      <Button
                        size="1"
                        variant="soft"
                        color="iris"
                        className="cursor-pointer"
                        onClick={() => openModifyMethodModal(selectedMethodName, activeMethod)}
                      >
                        <Pencil1Icon width="12" height="12" />
                        Modify
                      </Button>

                      <Tooltip content={`Delete method ${selectedMethodName}`}>
                        <IconButton
                          size="1"
                          variant="soft"
                          color="red"
                          className="cursor-pointer"
                          onClick={() => openDeleteMethodModal(selectedMethodName)}
                        >
                          <TrashIcon width="12" height="12" />
                        </IconButton>
                      </Tooltip>
                    </>
                  )}
                </Flex>
              </Flex>

              {/* Optional Docstring Container */}
              {activeMethod.doc && (
                <Flex
                  align="start"
                  gap="2"
                  p="2"
                  style={{ backgroundColor: 'var(--gray-2)', borderRadius: 'var(--radius-2)' }}
                  flexShrink="0"
                >
                  <InfoCircledIcon
                    width="14"
                    height="14"
                    color="var(--iris-8)"
                    style={{ marginTop: '1px', flexShrink: 0 }}
                  />
                  <Text size="1" color="gray" style={{ fontStyle: 'italic' }}>
                    {activeMethod.doc}
                  </Text>
                </Flex>
              )}

              {/* Monaco Editor */}
              <Box
                style={{
                  flexGrow: 1,
                  border: '1px solid var(--gray-5)',
                  borderRadius: 'var(--radius-2)',
                  overflow: 'hidden',
                }}
              >
                <CodeEditor
                  language="thingsdb"
                  path={`.ticode-${editorPathPrefix}-method-${selectedMethodName}.ti`}
                  value={activeMethod.definition}
                  options={{
                    readOnly: true,
                    domReadOnly: true,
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
          ) : (
            <Flex align="center" justify="center" style={{ height: '100%' }}>
              <Text size="1" color="gray">
                Select a method from the left column to view definition.
              </Text>
            </Flex>
          )}
        </Flex>
      </Flex>
      {actionModalElement}
    </>
  );
}