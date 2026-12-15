import { useCallback, useEffect, useMemo, useState } from 'react';
import { Flex, Text, Card, Box, Badge, IconButton, Tooltip } from '@radix-ui/themes';
import { UpdateIcon, FileIcon, PlusIcon, TrashIcon } from '@radix-ui/react-icons';
import { useActiveWorkspace, useActiveWorkspaceId, useWebSocket } from '../../hooks';
import type { Backup } from '../../types';
import { errStr } from '../../utils';
import BackupModal from './BackupModal';
import CodeActionModal from '../common/CodeActionModal';

interface BackupsPanelProps {
  scope: string;
}

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

export default function BackupsPanel({ scope }: BackupsPanelProps) {
  const { emit } = useWebSocket();
  const activeId = useActiveWorkspaceId();
  const { workspace } = useActiveWorkspace();

  const [backups, setBackups] = useState<Backup[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [viewBackupId, setViewBackupId] = useState<number | null>(null);
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);

  const fetchBackups = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const response: Backup[] = await emit('FETCH_BACKUPS', { id: activeId, scope });
      setBackups(response);
    } catch (err: unknown) {
      console.error('Failed to fetch backups:', err);
      setFetchError(errStr(err, 'Failed to fetch backups.'));
    } finally {
      setIsLoading(false);
    }
  }, [activeId, emit, scope]);

  useEffect(() => {
    queueMicrotask(() => {
      void fetchBackups();
    });
  }, [fetchBackups]);

  const viewBackup = useMemo(() => {
    if (viewBackupId === null) return null;
    return backups.find((b) => b.id === viewBackupId) ?? null;
  }, [backups, viewBackupId]);

  const openNewBackupModal = () => {
    setActionModal({
      title: 'Schedule New Backup',
      description: `Create an immediate or recurring backup job on ${scope}.`,
      initialCode: [
        `// Template variables: {DATE} (%Y%m%d), {TIME} (%H%M%S), {CHANGE_ID}`,
        `// Signature: new_backup(file_template, [start_ts, [repeat, [max_files]]])`,
        `//`,
        `// Examples:`,
        `//   Daily backup at 22:00 keeping 7 files:`,
        `//     new_backup('/var/backup/thingsdb_{DATE}{TIME}.tar.gz',`,
        `//                datetime().replace({hour: 22, minute: 0, second: 0}),`,
        `//                24 * 3600, 7);`,
        `//   Google Cloud Storage backup:`,
        `//     new_backup('gs://my_bucket/thingsdb_{DATE}{TIME}.tar.gz');`,
        ``,
        `// One-time immediate backup:`,
        `new_backup('/tmp/thingsdb_backup_{DATE}{TIME}.tar.gz');`,
      ].join('\n'),
    });
  };

  const openDeleteBackupModal = (backup: Backup) => {
    setActionModal({
      title: `Delete Backup #${backup.id}`,
      description: `Remove backup job #${backup.id} (${backup.fileTemplate}) from ${scope}.`,
      initialCode: [
        `// Delete backup schedule #${backup.id} (cancels if still pending)`,
        `// Set 2nd argument to true to also delete the backup file(s) from disk / GCS`,
        `del_backup(${backup.id}, false);`,
      ].join('\n'),
    });
  };

  return (
    <Flex direction="column" gap="3">
      <Flex justify="between" align="center" mt="2">
        <Text size="1" color="gray" weight="bold" mt="2">
          BACKUPS ({isLoading ? '...' : backups.length})
        </Text>

        <Flex align="center" gap="1">
          <Tooltip content="Schedule new backup">
            <IconButton
              size="1"
              variant="soft"
              color="iris"
              disabled={isLoading}
              onClick={openNewBackupModal}
              className="cursor-pointer"
            >
              <PlusIcon width="12" height="12" />
            </IconButton>
          </Tooltip>

          <Tooltip content="Refresh backups list">
            <IconButton
              size="1"
              variant="soft"
              color="gray"
              disabled={isLoading}
              onClick={() => {
                void fetchBackups();
              }}
              style={{ cursor: isLoading ? 'not-allowed' : 'pointer' }}
            >
              <UpdateIcon width="13" height="13" className={isLoading ? 'animate-spin' : ''} />
            </IconButton>
          </Tooltip>
        </Flex>
      </Flex>

      {fetchError && backups.length === 0 && !isLoading && (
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

      {!fetchError && backups.length === 0 && !isLoading && (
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
            No backups found on this node.
          </Text>
        </Box>
      )}

      {!fetchError && isLoading && backups.length === 0 && (
        <Flex justify="center" py="2">
          <Text size="1" color="gray" className="animate-pulse">
            Loading backups...
          </Text>
        </Flex>
      )}

      <Flex direction="column" gap="2">
        {backups.map((backup) => (
          <Card
            key={`#${backup.id}`}
            size="1"
            style={{
              padding: '6px 8px',
              backgroundColor: 'var(--gray-2)',
              borderColor: 'var(--gray-4)',
              cursor: 'pointer',
            }}
            onClick={() => {
              setViewBackupId(backup.id);
            }}
          >
            <Flex direction="column" gap="2">
              <Flex align="center" justify="between" gap="2">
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
                  #{backup.id}
                </Text>

                <Flex align="center" gap="1" flexShrink="0">
                  {/* ⚡ PENDING/OK/FAILED */}
                  {backup.resultCode === undefined ? (
                    <Badge
                      color="amber"
                      variant="surface"
                      size="1"
                      style={{ gap: '2px', padding: '0 5px', flexShrink: 0 }}
                    >
                      <Text size="1" weight="medium" style={{ fontSize: '10px', letterSpacing: '0.03em' }}>
                        PENDING
                      </Text>
                    </Badge>
                  ) : backup.resultCode === 0 ? (
                    <Badge
                      color="green"
                      variant="outline"
                      size="1"
                      style={{
                        gap: '2px',
                        padding: '0 5px',
                        flexShrink: 0,
                        borderColor: 'var(--gray-5)',
                      }}
                    >
                      <Text size="1" weight="medium" style={{ fontSize: '10px', color: 'var(--green-10)' }}>
                        OK
                      </Text>
                    </Badge>
                  ) : (
                    <Badge
                      color="red"
                      variant="outline"
                      size="1"
                      style={{
                        gap: '2px',
                        padding: '0 5px',
                        flexShrink: 0,
                        borderColor: 'var(--gray-5)',
                      }}
                    >
                      <Text size="1" weight="medium" style={{ fontSize: '10px', color: 'var(--red-10)' }}>
                        ERROR
                      </Text>
                    </Badge>
                  )}

                  <Tooltip content={`Delete backup #${backup.id}`}>
                    <IconButton
                      size="1"
                      variant="ghost"
                      color="red"
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDeleteBackupModal(backup);
                      }}
                      style={{ flexShrink: 0 }}
                    >
                      <TrashIcon width="12" height="12" />
                    </IconButton>
                  </Tooltip>
                </Flex>
              </Flex>

              <Flex
                align="start"
                gap="2"
                style={{
                  minWidth: 0,
                  borderTop: '1px dashed var(--gray-4)',
                  paddingTop: '6px',
                }}
              >
                <FileIcon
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
                  {backup.fileTemplate}
                </Text>
              </Flex>
            </Flex>
          </Card>
        ))}
      </Flex>

      {viewBackup && (
        <BackupModal
          onClose={() => {
            setViewBackupId(null);
          }}
          scope={scope}
          backup={viewBackup}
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
          requireCommit={false}
          environment={workspace.type}
          onSuccess={() => {
            void fetchBackups();
          }}
        />
      )}
    </Flex>
  );
}