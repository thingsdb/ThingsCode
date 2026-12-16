import { useCallback, useEffect, useMemo, useState } from 'react';
import { Flex, Text, Card, Box, IconButton, Tooltip, TextField } from '@radix-ui/themes';
import { UpdateIcon, PlusIcon, TrashIcon, MagnifyingGlassIcon, Cross2Icon } from '@radix-ui/react-icons';
import { useActiveWorkspace, useActiveWorkspaceId, useWebSocket } from '../../hooks';
import type { Collection } from '../../types';
import { errStr } from '../../utils';
import CollectionModal from './CollectionModal';
import CodeActionModal from '../common/CodeActionModal';

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

export default function CollectionsPanel() {
  const { emit } = useWebSocket();
  const activeId = useActiveWorkspaceId();
  const { workspace } = useActiveWorkspace();

  const [collections, setCollections] = useState<Collection[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewCollectionId, setViewCollectionId] = useState<number | null>(null);
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);

  const fetchCollections = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const response: Collection[] = await emit('FETCH_COLLECTIONS', { id: activeId });
      setCollections(response);
    } catch (err: unknown) {
      console.error('Failed to fetch collections:', err);
      setFetchError(errStr(err, 'Failed to fetch collections.'));
    } finally {
      setIsLoading(false);
    }
  }, [activeId, emit]);

  useEffect(() => {
    queueMicrotask(() => {
      void fetchCollections();
    });
  }, [fetchCollections]);

  const filtered = useMemo(() => {
    const cleanedQuery = searchQuery.trim().toLowerCase();
    if (!cleanedQuery) {
      return collections;
    }

    return collections.filter((collection) => collection.name.toLowerCase().includes(cleanedQuery));
  }, [collections, searchQuery]);

  const viewCollection = useMemo(() => {
    if (viewCollectionId === null) return null;
    return collections.find((c) => c.collectionId === viewCollectionId) ?? null;
  }, [collections, viewCollectionId]);

  const openNewCollectionModal = () => {
    setActionModal({
      title: 'New Collection',
      description: 'Create a new collection',
      initialCode: [
        `// Create a new collection`,
        `// Optional next steps:`,
        `//   set_time_zone('//<COLLECTION_NAME>', '<TIME_ZONE>');  // configure a time-zone`,
        `//   set_history('//<COLLECTION_NAME>', true);  // enable commit history`,
        `new_collection('<COLLECTION_NAME>'');`,
      ].join('\n'),
    });
  };

  const openDeleteCollectionModal = (collectionName: string) => {
    setActionModal({
      title: `Delete Collection ${collectionName}`,
      description: `Permanently delete collection ${collectionName}`,
      initialCode: [
        `// Uncomment the line below to permanently delete collection '${collectionName}'`,
        `// del_collection('${collectionName}');`,
      ].join('\n'),
    });
  };

  return (
    <Flex direction="column" gap="3">
      <Flex justify="between" align="center" mt="2">
        <Text size="1" color="gray" weight="bold" mt="2">
          COLLECTIONS ({isLoading ? '...' : filtered.length})
        </Text>

        <Flex align="center" gap="1">
          <Tooltip content="Add new collection">
            <IconButton
              size="1"
              variant="soft"
              color="iris"
              disabled={isLoading}
              onClick={openNewCollectionModal}
              className="cursor-pointer"
            >
              <PlusIcon width="12" height="12" />
            </IconButton>
          </Tooltip>

          <Tooltip content="Refresh collections list">
            <IconButton
              size="1"
              variant="soft"
              color="gray"
              disabled={isLoading}
              onClick={() => {
                void fetchCollections();
              }}
              style={{ cursor: isLoading ? 'not-allowed' : 'pointer' }}
            >
              <UpdateIcon width="13" height="13" className={isLoading ? 'animate-spin' : ''} />
            </IconButton>
          </Tooltip>
        </Flex>
      </Flex>
      {(collections.length > 0 || searchQuery) && (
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

      {fetchError && collections.length === 0 && !isLoading && (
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

      {!fetchError && collections.length === 0 && !isLoading && (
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
            No collections found.
          </Text>
        </Box>
      )}

      {!fetchError && collections.length > 0 && filtered.length === 0 && (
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
            No matching collections match your query.
          </Text>
        </Box>
      )}

      {!fetchError && isLoading && collections.length === 0 && (
        <Flex justify="center" py="2">
          <Text size="1" color="gray" className="animate-pulse">
            Loading collections...
          </Text>
        </Flex>
      )}

      <Flex direction="column" gap="2">
        {filtered.map((collection) => (
          <Card
            key={collection.name}
            size="1"
            style={{
              padding: '6px 8px',
              backgroundColor: 'var(--gray-2)',
              borderColor: 'var(--gray-4)',
              cursor: 'pointer',
            }}
            onClick={() => {
              setViewCollectionId(collection.collectionId);
            }}
          >
            <Flex align="center" justify="between" gap="2">
              <Tooltip content={collection.name}>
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
                  {collection.name}
                </Text>
              </Tooltip>

              <Tooltip content={`Delete collection ${collection.name}`}>
                <IconButton
                  size="1"
                  variant="ghost"
                  color="red"
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    openDeleteCollectionModal(collection.name);
                  }}
                  style={{ flexShrink: 0 }}
                >
                  <TrashIcon width="12" height="12" />
                </IconButton>
              </Tooltip>
            </Flex>
          </Card>
        ))}
      </Flex>

      {viewCollection && (
        <CollectionModal
          onClose={() => {
            setViewCollectionId(null);
          }}
          collection={viewCollection}
          onRefreshCollection={() => {
            void fetchCollections();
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
          scope="@thingsdb"
          initialCode={actionModal.initialCode}
          requireCommit={false}
          environment={workspace.type}
          onSuccess={() => {
            void fetchCollections();
          }}
        />
      )}
    </Flex>
  );
}