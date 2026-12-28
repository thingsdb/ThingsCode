import { useCallback, useEffect, useMemo, useState } from 'react';
import { Flex, Text, Card, Box, IconButton, Tooltip, TextField } from '@radix-ui/themes';
import {
  UpdateIcon,
  DividerHorizontalIcon,
  Cross2Icon,
  QuoteIcon,
  CubeIcon,
  TokensIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  TrashIcon,
} from '@radix-ui/react-icons';
import { useActiveWorkspace, useActiveWorkspaceId, useWebSocket } from '../../hooks';
import type { Enum } from '../../types';
import { errStr } from '../../utils';
import { HashIcon } from '../common/icons';
import EnumModal from './EnumModal';
import CodeActionModal from '../common/CodeActionModal';

interface EnumsPanelProps {
  scope: string;
}

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

export default function EnumsPanel({ scope }: EnumsPanelProps) {
  const { emit } = useWebSocket();
  const activeId = useActiveWorkspaceId();
  const { requireCommit, workspace } = useActiveWorkspace();

  const [enums, setEnums] = useState<Enum[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewEnumId, setViewEnumId] = useState<number | null>(null);
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);

  const fetchEnums = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const response: Enum[] = await emit('FETCH_ENUMS', { id: activeId, scope });
      setEnums(response);
    } catch (err: unknown) {
      console.error('Failed to fetch enums:', err);
      setFetchError(errStr(err, 'Failed to fetch enums.'));
    } finally {
      setIsLoading(false);
    }
  }, [activeId, emit, scope]);

  useEffect(() => {
    queueMicrotask(() => {
      void fetchEnums();
    });
  }, [fetchEnums]);

  const filtered = useMemo(() => {
    const cleanedQuery = searchQuery.trim().toLowerCase();
    if (!cleanedQuery) {
      return enums;
    }

    return enums.filter((enu) => enu.name.toLowerCase().includes(cleanedQuery));
  }, [enums, searchQuery]);

  const viewEnum = useMemo(() => {
    if (viewEnumId === null) return null;
    return enums.find((e) => e.enumId === viewEnumId) ?? null;
  }, [enums, viewEnumId]);

  const openNewEnumModal = () => {
    setActionModal({
      title: 'Create New Enum',
      description: `Create a new enumerator type in ${scope} (name must start with an uppercase character and have at least one member).`,
      initialCode: [
        `// Create a new enum in ${scope}`,
        `// Note: Enum names cannot start with a lowercase character (a-z) and cannot be empty`,
        `set_enum('<EnumName>', {`,
        `    OK: 0,`,
        `    NOK: -1,`,
        `});`,
      ].join('\n'),
    });
  };

  const openDeleteEnumModal = (enumName: string) => {
    setActionModal({
      title: `Delete Enum '${enumName}'`,
      description: `Delete enumerator type '${enumName}' from ${scope} (fails if still referenced by a Type or active member).`,
      initialCode: [
        `// Delete enum '${enumName}'`,
        `del_enum('${enumName}');`,
      ].join('\n'),
    });
  };

  return (
    <Flex direction="column" gap="3">
      <Flex justify="between" align="center" mt="2">
        <Text size="1" color="gray" weight="bold" mt="2">
          ENUMS ({isLoading ? '...' : filtered.length})
        </Text>

        <Flex align="center" gap="1">
          <Tooltip content="Add new enum">
            <IconButton
              size="1"
              variant="soft"
              color="iris"
              disabled={isLoading}
              onClick={openNewEnumModal}
              className="cursor-pointer"
            >
              <PlusIcon width="12" height="12" />
            </IconButton>
          </Tooltip>

          <Tooltip content="Refresh enums list">
            <IconButton
              size="1"
              variant="soft"
              color="gray"
              disabled={isLoading}
              onClick={() => {
                void fetchEnums();
              }}
              style={{ cursor: isLoading ? 'not-allowed' : 'pointer' }}
            >
              <UpdateIcon width="13" height="13" className={isLoading ? 'animate-spin' : ''} />
            </IconButton>
          </Tooltip>
        </Flex>
      </Flex>

      {(enums.length > 0 || searchQuery) && (
        <TextField.Root
          placeholder="Search name..."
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

      {fetchError && enums.length === 0 && !isLoading && (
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

      {!fetchError && enums.length === 0 && !isLoading && (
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
            No enums found in this scope.
          </Text>
        </Box>
      )}

      {!fetchError && enums.length > 0 && filtered.length === 0 && (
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
            No matching enums match your query.
          </Text>
        </Box>
      )}

      {!fetchError && isLoading && enums.length === 0 && (
        <Flex justify="center" py="2">
          <Text size="1" color="gray" className="animate-pulse">
            Loading enums...
          </Text>
        </Flex>
      )}

      <Flex direction="column" gap="2">
        {filtered.map((enu) => (
          <Card
            key={enu.enumId}
            size="1"
            style={{
              padding: '6px 8px',
              backgroundColor: 'var(--gray-2)',
              borderColor: 'var(--gray-4)',
              cursor: 'pointer',
            }}
            onClick={() => {
              setViewEnumId(enu.enumId);
            }}
          >
            <Flex direction="column" gap="2">
              <Flex align="center" justify="between" gap="2">
                <Tooltip content={enu.name}>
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
                    {enu.name}
                  </Text>
                </Tooltip>

                <Flex align="center" gap="1" flexShrink="0">
                  {enu.type === 'str' && <QuoteIcon color="var(--iris-5)" width="14" height="14" />}
                  {enu.type === 'int' && <HashIcon color="var(--iris-5)" width="14" height="14" />}
                  {enu.type === 'float' && (
                    <DividerHorizontalIcon color="var(--iris-5)" width="14" height="14" />
                  )}
                  {enu.type === 'bytes' && (
                    <TokensIcon color="var(--iris-5)" width="14" height="14" />
                  )}
                  {enu.type === 'thing' && <CubeIcon color="var(--iris-5)" width="14" height="14" />}

                  <Tooltip content={`Delete enum ${enu.name}`}>
                    <IconButton
                      size="1"
                      variant="ghost"
                      color="red"
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDeleteEnumModal(enu.name);
                      }}
                      style={{ flexShrink: 0 }}
                    >
                      <TrashIcon width="12" height="12" />
                    </IconButton>
                  </Tooltip>
                </Flex>
              </Flex>
            </Flex>
          </Card>
        ))}
      </Flex>

      {viewEnum && (
        <EnumModal
          key={`enum-modal-from-panel-${viewEnumId ?? 0}`}
          onClose={() => {
            setViewEnumId(null);
          }}
          enu={viewEnum}
          scope={scope}
          onRefreshEnum={() => {
            void fetchEnums();
          }}
        />
      )}

      {actionModal && (
        <CodeActionModal
          open={true}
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
            void fetchEnums();
          }}
        />
      )}
    </Flex>
  );
}