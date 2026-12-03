import { useCallback, useEffect, useMemo, useState } from 'react';
import { Flex, Text, Card, Box, IconButton, Tooltip, TextField, Badge } from '@radix-ui/themes';
import {
  UpdateIcon,
  Cross2Icon,
  MagnifyingGlassIcon,
  PlusIcon,
  TrashIcon,
} from '@radix-ui/react-icons';
import { useActiveWorkspace, useActiveWorkspaceId, useWebSocket } from '../../hooks';
import type { Type } from '../../types';
import { errStr } from '../../utils';
import TypeModal from './TypeModal';
import CodeActionModal from '../CodeActionModal';

interface TypesPanelProps {
  scope: string;
}

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

export default function TypesPanel({ scope }: TypesPanelProps) {
  const { emit } = useWebSocket();
  const activeId = useActiveWorkspaceId();
  const { requireCommit, workspace } = useActiveWorkspace();

  const [types, setTypes] = useState<Type[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewTypeId, setViewTypeId] = useState<number | null>(null);
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);

  const fetchTypes = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const response: Type[] = await emit('FETCH_TYPES', { id: activeId, scope });
      setTypes(response);
    } catch (err: unknown) {
      console.error('Failed to fetch types:', err);
      setFetchError(errStr(err, 'Failed to fetch types.'));
    } finally {
      setIsLoading(false);
    }
  }, [activeId, emit, scope]);

  useEffect(() => {
    queueMicrotask(() => {
      void fetchTypes();
    });
  }, [fetchTypes]);

  const handleOnNavigateToType = (name: string) => {
    setViewTypeId(types.find((t) => t.name === name)?.typeId ?? null);
  };

  const filtered = useMemo(() => {
    const cleanedQuery = searchQuery.trim().toLowerCase();
    if (!cleanedQuery) {
      return types;
    }

    return types.filter((tp) => tp.name.toLowerCase().includes(cleanedQuery));
  }, [types, searchQuery]);

  const viewType = useMemo(() => {
    if (viewTypeId === null) return null;
    return types.find((tp) => tp.typeId === viewTypeId) ?? null;
  }, [types, viewTypeId]);

  const openNewTypeModal = () => {
    setActionModal({
      title: 'Create New Type',
      description: `Define a new Type in ${scope} (name must start with an uppercase character).`,
      initialCode: [
            `// Create a new type in ${scope} (names cannot start with a-z)`,
            `// Optional 2nd argument flags on new_type: WPO (2), HID (4), IDX (8)`,
            `// e.g. new_type('<TYPE_NAME>', HID | IDX);`,
            `new_type('<TYPE_NAME>');`,
            ``,
            `// Optional follow-up: define fields and methods on the new type`,
            `// set_type('<TYPE_NAME>', {`,
            `//     id: '#',`,
            `// });`,
      ].join('\n'),
    });
  };

  const openDeleteTypeModal = (typeName: string) => {
    const escapedName = typeName.replace(/'/g, "\\'");
    setActionModal({
      title: `Delete Type '${typeName}'`,
      description: `Delete type '${typeName}' from ${scope} (existing instances convert to untyped things).`,
      initialCode: [
        `// Delete type '${typeName}' (fails if referenced by another Type)`,
        `del_type('${escapedName}');`,
      ].join('\n'),
    });
  };

  return (
    <Flex direction="column" gap="3">
      <Flex justify="between" align="center" mt="2">
        <Text size="1" color="gray" weight="bold" mt="2">
          TYPES ({isLoading ? '...' : filtered.length})
        </Text>

        <Flex align="center" gap="1">
          <Tooltip content="Add new type">
            <IconButton
              size="1"
              variant="soft"
              color="iris"
              disabled={isLoading}
              onClick={openNewTypeModal}
              className="cursor-pointer"
            >
              <PlusIcon width="12" height="12" />
            </IconButton>
          </Tooltip>

          <Tooltip content="Refresh types list">
            <IconButton
              size="1"
              variant="soft"
              color="gray"
              disabled={isLoading}
              onClick={() => {
                void fetchTypes();
              }}
              style={{ cursor: isLoading ? 'not-allowed' : 'pointer' }}
            >
              <UpdateIcon width="13" height="13" className={isLoading ? 'animate-spin' : ''} />
            </IconButton>
          </Tooltip>
        </Flex>
      </Flex>

      {(types.length > 0 || searchQuery) && (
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

      {fetchError && types.length === 0 && !isLoading && (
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

      {!fetchError && types.length === 0 && !isLoading && (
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
            No types found in this scope.
          </Text>
        </Box>
      )}

      {!fetchError && types.length > 0 && filtered.length === 0 && (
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
            No matching types match your query.
          </Text>
        </Box>
      )}

      {!fetchError && isLoading && types.length === 0 && (
        <Flex justify="center" py="2">
          <Text size="1" color="gray" className="animate-pulse">
            Loading types...
          </Text>
        </Flex>
      )}

      <Flex direction="column" gap="2">
        {filtered.map((tp) => (
          <Card
            key={tp.typeId}
            size="1"
            style={{
              padding: '6px 8px',
              backgroundColor: 'var(--gray-2)',
              borderColor: 'var(--gray-4)',
              cursor: 'pointer',
            }}
            onClick={() => {
              setViewTypeId(tp.typeId);
            }}
          >
            <Flex direction="column" gap="2">
              <Flex align="center" justify="between" gap="1">
                <Tooltip content={tp.name}>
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
                    {tp.name}
                  </Text>
                </Tooltip>

                <Flex align="center" gap="1" flexShrink="0">
                  {tp.autoIndex && (
                    <Badge color="yellow" variant="outline" size="1">
                      IDX
                    </Badge>
                  )}
                  {tp.hideId && (
                    <Badge color="gray" variant="outline" size="1">
                      HID
                    </Badge>
                  )}
                  {tp.wrapOnly && (
                    <Badge color="iris" variant="outline" size="1">
                      WPO
                    </Badge>
                  )}

                  <Tooltip content={`Delete type ${tp.name}`}>
                    <IconButton
                      size="1"
                      variant="ghost"
                      color="red"
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDeleteTypeModal(tp.name);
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

      {viewType && (
        <TypeModal
          onClose={() => {
            setViewTypeId(null);
          }}
          tp={viewType}
          onNavigateToType={handleOnNavigateToType}
          scope={scope}
          onRefreshType={() => {
            void fetchTypes();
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
            void fetchTypes();
          }}
        />
      )}
    </Flex>
  );
}