import { useCallback, useEffect, useMemo, useState } from 'react';
import { Flex, Text, Card, Box, Badge, IconButton, Tooltip, TextField } from '@radix-ui/themes';
import {
  InfoCircledIcon,
  LightningBoltIcon,
  UpdateIcon,
  EyeOpenIcon,
  MagnifyingGlassIcon,
  Cross2Icon,
  PlusIcon,
  TrashIcon,
} from '@radix-ui/react-icons';
import { useActiveWorkspace, useActiveWorkspaceId, useWebSocket } from '../../hooks';
import type { Func } from '../../types';
import { errStr } from '../../utils';
import FuncModal from './FuncModal';
import CodeActionModal from '../common/CodeActionModal';

interface FuncsPanelProps {
  scope: string;
}

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

export default function FuncsPanel({ scope }: FuncsPanelProps) {
  const { emit } = useWebSocket();
  const activeId = useActiveWorkspaceId();
  const { requireCommit, workspace, lintStatus } = useActiveWorkspace();

  const [funcs, setFuncs] = useState<Func[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewFuncName, setViewFuncName] = useState<string | null>(null);
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);

  const fetchFuncs = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const response: Func[] = await emit('FETCH_FUNCS', { id: activeId, scope });
      setFuncs(response);
    } catch (err: unknown) {
      console.error('Failed to fetch funcs:', err);
      setFetchError(errStr(err, 'Failed to fetch funcs.'));
    } finally {
      setIsLoading(false);
    }
  }, [activeId, emit, scope]);

  useEffect(() => {
    queueMicrotask(() => {
      void fetchFuncs();
    });
  }, [fetchFuncs]);

  const filtered = useMemo(() => {
    const cleanedQuery = searchQuery.trim().toLowerCase();
    if (!cleanedQuery) {
      return funcs;
    }

    return funcs.filter((proc) => {
      const nameMatch = proc.name.toLowerCase().includes(cleanedQuery);
      const docString = proc.doc ?? '';
      const docMatch = docString.toLowerCase().includes(cleanedQuery);

      return nameMatch || docMatch;
    });
  }, [funcs, searchQuery]);

  const viewFunc = useMemo(() => {
    if (!viewFuncName) return null;
    return funcs.find((p) => p.name === viewFuncName) ?? null;
  }, [funcs, viewFuncName]);

  const openNewFuncModal = () => {
    setActionModal({
      title: 'Create New Func',
      description: `Add a new func to ${scope}.`,
      initialCode: [
        `// Create a new func in ${scope}`,
        `new_func('<FUNC_NAME>', |arg1: any| -> (any) {`,
        `    "Optional docstring describing this func";`,
        `    arg1;`,
        `});`,
      ].join('\n'),
    });
  };

  const openDeleteFuncModal = (funcName: string) => {
    setActionModal({
      title: `Delete Func '${funcName}'`,
      description: `Permanently delete func '${funcName}' from ${scope}.`,
      initialCode: [
        `// Delete func '${funcName}'`,
        `del_func('${funcName}');`,
      ].join('\n'),
    });
  };

  return (
    <Flex direction="column" gap="3">
      <Flex justify="between" align="center" mt="2">
        <Text size="1" color="gray" weight="bold" mt="2">
          FUNCS ({isLoading ? '...' : filtered.length})
        </Text>

        <Flex align="center" gap="1">
          <Tooltip content="Add new func">
            <IconButton
              size="1"
              variant="soft"
              color="iris"
              disabled={isLoading}
              onClick={openNewFuncModal}
              className="cursor-pointer"
            >
              <PlusIcon width="12" height="12" />
            </IconButton>
          </Tooltip>

          <Tooltip content="Refresh funcs list">
            <IconButton
              size="1"
              variant="soft"
              color="gray"
              disabled={isLoading}
              onClick={() => {
                void fetchFuncs();
              }}
              style={{ cursor: isLoading ? 'not-allowed' : 'pointer' }}
            >
              <UpdateIcon width="13" height="13" className={isLoading ? 'animate-spin' : ''} />
            </IconButton>
          </Tooltip>
        </Flex>
      </Flex>

      {(funcs.length > 0 || searchQuery) && (
        <TextField.Root
          placeholder="Search name or doc..."
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
          }}
          size="1"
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
                  setSearchQuery('');
                }}
                style={{ cursor: 'pointer', height: '16px', width: '16px' }}
              >
                <Cross2Icon height="12" width="12" />
              </IconButton>
            </TextField.Slot>
          )}
        </TextField.Root>
      )}

      {fetchError && funcs.length === 0 && !isLoading && (
        <Box
          py="3"
          px="2"
          style={{
            backgroundColor: 'var(--red-2)',
            borderRadius: 'var(--radius-2)',
            border: '1px dashed var(--red-4)',
            textAlign: 'center',
          }}
        >
          <Text size="1" color="red">
            {fetchError}
          </Text>
        </Box>
      )}

      {!fetchError && funcs.length === 0 && !isLoading && (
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
            No funcs found in this scope.
          </Text>
        </Box>
      )}

      {!fetchError && funcs.length > 0 && filtered.length === 0 && (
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
            No matching funcs match your query.
          </Text>
        </Box>
      )}

      {!fetchError && isLoading && funcs.length === 0 && (
        <Flex justify="center" py="2">
          <Text size="1" color="gray" className="animate-pulse">
            Loading funcs...
          </Text>
        </Flex>
      )}

      <Flex direction="column" gap="2">
        {filtered.map((func) => (
          <Card
            key={func.name}
            size="1"
            style={{
              padding: '6px 8px',
              backgroundColor: 'var(--gray-2)',
              borderColor: 'var(--gray-4)',
              cursor: 'pointer',
            }}
            onClick={() => {
              setViewFuncName(func.name);
            }}
          >
            <Flex direction="column" gap="2">
              <Flex align="center" justify="between" gap="2">
                <Tooltip content={func.name}>
                  <Text
                    size="1"
                    weight="bold"
                    truncate
                    style={{
                      fontFamily: 'monospace',
                      color: 'var(--gray-12)',
                      minWidth: 0,
                      flexGrow: 1,
                    }}
                  >
                    {func.name}
                  </Text>
                </Tooltip>

                <Flex align="center" gap="1" flexShrink="0">
                  {/* ⚡ WSE/NSE */}
                  {func.withSideEffects ? (
                    <Badge
                      color="orange"
                      variant="surface"
                      size="1"
                      style={{ gap: '2px', padding: '0 5px', flexShrink: 0 }}
                    >
                      <LightningBoltIcon width="11" height="11" />
                      <Text size="1" weight="medium" style={{ fontSize: '10px', letterSpacing: '0.03em' }}>
                        WSE
                      </Text>
                    </Badge>
                  ) : (
                    <Badge
                      color="gray"
                      variant="outline"
                      size="1"
                      style={{
                        gap: '2px',
                        padding: '0 5px',
                        flexShrink: 0,
                        borderColor: 'var(--gray-5)',
                      }}
                    >
                      <EyeOpenIcon width="11" height="11" color="var(--gray-8)" />
                      <Text size="1" weight="medium" style={{ fontSize: '10px', color: 'var(--gray-10)' }}>
                        NSE
                      </Text>
                    </Badge>
                  )}

                  <Tooltip content={`Delete func ${func.name}`}>
                    <IconButton
                      size="1"
                      variant="ghost"
                      color="red"
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDeleteFuncModal(func.name);
                      }}
                      style={{ flexShrink: 0 }}
                    >
                      <TrashIcon width="12" height="12" />
                    </IconButton>
                  </Tooltip>
                </Flex>
              </Flex>

              {/* DOCSTRING */}
              {func.doc && (
                <Flex
                  align="start"
                  gap="2"
                  style={{
                    minWidth: 0,
                    borderTop: '1px dashed var(--gray-4)',
                    paddingTop: '6px',
                  }}
                >
                  <InfoCircledIcon
                    width="12"
                    height="12"
                    color="var(--gray-8)"
                    style={{ marginTop: '2px', flexShrink: 0 }}
                  />
                  <Text
                    size="1"
                    color="gray"
                    truncate
                    style={{
                      lineHeight: '1.3',
                      color: 'var(--gray-10)',
                      fontStyle: 'italic',
                    }}
                  >
                    {func.doc}
                  </Text>
                </Flex>
              )}
            </Flex>
          </Card>
        ))}
      </Flex>

      {viewFunc && (
        <FuncModal
          onClose={() => {
            setViewFuncName(null);
          }}
          scope={scope}
          func={viewFunc}
          onRefreshFunc={() => {
            void fetchFuncs();
          }}
        />
      )}

      {actionModal && (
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
            void fetchFuncs();
          }}
        />
      )}
    </Flex>
  );
}