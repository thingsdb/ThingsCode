import { useState } from 'react';
import {
  Dialog,
  Flex,
  Text,
  Badge,
  Button,
  DataList,
  Code,
  Separator,
} from '@radix-ui/themes';
import {
  CalendarIcon,
  LayersIcon,
  Pencil1Icon,
  GlobeIcon,
  Cross2Icon,
  CounterClockwiseClockIcon,
  GearIcon,
} from '@radix-ui/react-icons';
import { useActiveWorkspace } from '../../hooks';
import { CodeActionModal } from '../common';
import type { Collection } from '../../types';

interface CollectionModalProps {
  onClose: (open: boolean) => void;
  collection: Collection;
  /** Optional callback to refresh collection data after an action succeeds */
  onRefreshCollection?: () => void;
}

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

export default function CollectionModal({
  onClose,
  collection,
  onRefreshCollection,
}: CollectionModalProps) {
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);
  const { requireCommit, workspace } = useActiveWorkspace();

  const safeName = JSON.stringify(collection.name);

  const openRenameCollectionModal = () => {
    setActionModal({
      title: `Rename Collection ${safeName}`,
      description: `Rename collection ${safeName}.`,
      initialCode: [
        `// Rename collection ${safeName}`,
        `rename_collection(${safeName}, '<NEW_COLLECTION_NAME>');`,
      ].join('\n'),
    });
  };

  const openTimeZoneModal = () => {
    setActionModal({
      title: `Set Time Zone for ${safeName}`,
      description: `Change the default time zone for collection ${safeName}.`,
      initialCode: [
        `// Set time zone for collection ${safeName} (e.g. 'Europe/Kyiv' or 'UTC')`,
        `set_time_zone(${safeName}, ${JSON.stringify(collection.timeZone)});`,
      ].join('\n'),
    });
  };

  const openDefaultDeepModal = () => {
    setActionModal({
      title: `Set Default Deep for ${safeName}`,
      description: `Change the default deep level for collection ${safeName} (1 is recommended).`,
      initialCode: [
        `// Set default deep level for collection ${safeName} (0-127, 1 is recommended)`,
        `set_default_deep(${safeName}, ${collection.defaultDeep});`,
      ].join('\n'),
    });
  };

  const openCommitHistoryModal = () => {
    const currentArg =
      collection.commitHistory === 'disabled' ? 'false' : 'true';
    setActionModal({
      title: `Configure Commit History for ${safeName}`,
      description: `Enable or disable commit history tracking for collection ${safeName}.`,
      initialCode: [
        `// Enable (true) or disable (false) commit history for ${safeName}`,
        `set_history(${safeName}, ${currentArg});`,
      ].join('\n'),
    });
  };

  return (
    <Dialog.Root defaultOpen onOpenChange={onClose}>
      <Dialog.Content
        aria-describedby={undefined}
        style={{
          width: '90vw',
          maxWidth: '640px',
          padding: '20px',
        }}
      >
        {/* HEADER */}
        <Dialog.Title size="4" style={{ margin: 0 }}>
          <Flex align="center" justify="between">
            <Flex align="center" gap="2">
              <LayersIcon width="18" height="18" color="var(--iris-9)" />
              <Badge size="2" color="iris" variant="surface" style={{ fontWeight: 'bold' }}>
                {collection.name}
              </Badge>
              <Text size="3" weight="bold" color="gray">
                Collection Info
              </Text>
            </Flex>

            <Button
              size="1"
              variant="ghost"
              color="gray"
              className="cursor-pointer"
              onClick={() => onClose(false)}
              aria-label="Close modal"
            >
              <Cross2Icon width="16" height="16" />
            </Button>
          </Flex>
        </Dialog.Title>

        <Separator size="4" my="3" />

        {/* DETAILS */}
        <DataList.Root
          size="2"
          style={
            {
              '--data-list-label-width': '180px',
              '--data-list-row-gap': '12px',
            } as React.CSSProperties
          }
        >
          {/* Name */}
          <DataList.Item>
            <DataList.Label color="gray">Collection Name</DataList.Label>
            <DataList.Value>
              <Flex align="center" gap="3">
                <Text weight="bold" color="iris" style={{ fontFamily: 'monospace' }}>
                  {collection.name}
                </Text>
                <Button
                  size="1"
                  variant="soft"
                  color="iris"
                  className="cursor-pointer"
                  onClick={openRenameCollectionModal}
                >
                  <Pencil1Icon width="12" height="12" />
                  Rename
                </Button>
              </Flex>
            </DataList.Value>
          </DataList.Item>

          {/* Created At */}
          <DataList.Item>
            <DataList.Label color="gray">Created At</DataList.Label>
            <DataList.Value>
              <Flex align="center" gap="2" style={{ color: 'var(--gray-11)' }}>
                <CalendarIcon width="14" height="14" />
                <Text size="2">
                  {new Date(collection.createdAt * 1000).toLocaleString(undefined, {
                    hour12: false,
                  })}
                </Text>
              </Flex>
            </DataList.Value>
          </DataList.Item>

          {/* Things Count */}
          <DataList.Item>
            <DataList.Label color="gray">Things</DataList.Label>
            <DataList.Value>
              <Badge variant="soft" color="blue">
                {collection.things.toLocaleString()}
              </Badge>
            </DataList.Value>
          </DataList.Item>

          {/* Next Free ID */}
          <DataList.Item>
            <DataList.Label color="gray">Next Free ID</DataList.Label>
            <DataList.Value>
              <Code variant="ghost" color="gray">
                #{collection.nextFreeId.toLocaleString()}
              </Code>
            </DataList.Value>
          </DataList.Item>

          {/* Anonymous Types */}
          <DataList.Item>
            <DataList.Label color="gray">Anonymous Types</DataList.Label>
            <DataList.Value>
              <Flex align="center" gap="2">
                <Badge variant="soft" color="gray">
                  {collection.anoTypes.toLocaleString()}
                </Badge>
                <Text size="1" color="gray">
                  (cache included)
                </Text>
              </Flex>
            </DataList.Value>
          </DataList.Item>

          {/* Time Zone */}
          <DataList.Item>
            <DataList.Label color="gray">Time Zone</DataList.Label>
            <DataList.Value>
              <Flex align="center" gap="3">
                <Flex align="center" gap="1">
                  <GlobeIcon width="14" height="14" color="var(--gray-10)" />
                  <Code variant="soft" color="gray">
                    {collection.timeZone}
                  </Code>
                </Flex>
                <Button
                  size="1"
                  variant="soft"
                  color="gray"
                  className="cursor-pointer"
                  onClick={openTimeZoneModal}
                >
                  <Pencil1Icon width="12" height="12" />
                  Change
                </Button>
              </Flex>
            </DataList.Value>
          </DataList.Item>

          {/* Default Deep */}
          <DataList.Item>
            <DataList.Label color="gray">Default Deep</DataList.Label>
            <DataList.Value>
              <Flex align="center" gap="3">
                <Badge
                  variant="soft"
                  color={collection.defaultDeep === 1 ? 'green' : 'amber'}
                >
                  {collection.defaultDeep}
                </Badge>
                {collection.defaultDeep === 1 && (
                  <Text size="1" color="gray">
                    (recommended)
                  </Text>
                )}
                <Button
                  size="1"
                  variant="soft"
                  color="gray"
                  className="cursor-pointer"
                  onClick={openDefaultDeepModal}
                >
                  <GearIcon width="12" height="12" />
                  Edit
                </Button>
              </Flex>
            </DataList.Value>
          </DataList.Item>

          {/* Commit History */}
          <DataList.Item>
            <DataList.Label color="gray">Commit History</DataList.Label>
            <DataList.Value>
              <Flex align="center" gap="3">
                {collection.commitHistory === 'disabled' ? (
                  <Badge variant="soft" color="gray">
                    Disabled
                  </Badge>
                ) : (
                  <Badge variant="soft" color="teal">
                    {collection.commitHistory.toLocaleString()} commits
                  </Badge>
                )}
                <Button
                  size="1"
                  variant="soft"
                  color="gray"
                  className="cursor-pointer"
                  onClick={openCommitHistoryModal}
                >
                  <CounterClockwiseClockIcon width="12" height="12" />
                  Configure
                </Button>
              </Flex>
            </DataList.Value>
          </DataList.Item>
        </DataList.Root>

        <Separator size="4" my="4" />

        {/* CODE ACTION MODAL */}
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
            requireCommit={requireCommit}
            environment={workspace.type}
            onSuccess={() => {
              onRefreshCollection?.();
            }}
          />
        )}
      </Dialog.Content>
    </Dialog.Root>
  );
}