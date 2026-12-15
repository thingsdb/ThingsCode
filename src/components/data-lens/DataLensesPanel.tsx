import { useState } from 'react';
import {
  Flex,
  Box,
  Text,
  Button,
  ScrollArea,
  IconButton,
  Tooltip,
  Dialog,
  TextArea,
} from '@radix-ui/themes';
import {
  PlusIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  TableIcon,
  TrashIcon,
  DownloadIcon,
  UploadIcon,
  Pencil2Icon,
  LayersIcon,
  CopyIcon,
  CheckIcon,
  UpdateIcon,
} from '@radix-ui/react-icons';
import { useActiveWorkspace } from '../../hooks';
import { ConfirmDialog } from '../common';
import DataLensGroupModal from './DataLensGroupModal';
import { exportLensGroup } from '../../utils/dataLens';
import type { DataLensGroup } from '../../types';

export interface DataLensesPanelProps {
  defaultExpanded?: boolean;
}

export default function DataLensesPanel({ defaultExpanded = true }: DataLensesPanelProps) {
  const {
    lensGroups,
    loading,
    activeLensId,
    selectDataLens,
    deleteLensGroup,
    refreshLensGroups,
  } = useActiveWorkspace();

  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [groupToDelete, setGroupToDelete] = useState<DataLensGroup | null>(null);

  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [groupModalMode, setGroupModalMode] = useState<'create' | 'import'>('create');
  const [editingGroup, setEditingGroup] = useState<DataLensGroup | null>(null);
  const [exportingGroup, setExportingGroup] = useState<DataLensGroup | null>(null);
  const [copied, setCopied] = useState(false);

  const handleRefresh = async () => {
    if (isRefreshing || loading) return;
    setIsRefreshing(true);
    try {
      await refreshLensGroups();
    } finally {
      setIsRefreshing(false);
    }
  };

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  };

  const handleOpenCreate = () => {
    setEditingGroup(null);
    setGroupModalMode('create');
    setIsExpanded(true);
    setIsGroupModalOpen(true);
  };

  const handleOpenImport = () => {
    setEditingGroup(null);
    setGroupModalMode('import');
    setIsExpanded(true);
    setIsGroupModalOpen(true);
  };

  const handleEditGroup = (group: DataLensGroup) => {
    setEditingGroup(group);
    setGroupModalMode('create');
    setIsGroupModalOpen(true);
  };

  const handleExportGroup = (group: DataLensGroup) => {
    setCopied(false);
    setExportingGroup(group);
  };

  const exportedJson = exportingGroup
    ? JSON.stringify(exportLensGroup(exportingGroup), null, 2)
    : '';

  const handleCopyExport = () => {
    if (!exportedJson) return;
    void navigator.clipboard.writeText(exportedJson);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <Flex
        direction="column"
        style={{
          flex: isExpanded ? '1 1 0%' : '0 0 auto',
          minHeight: 0,
        }}
      >
        {/* Section Header */}
        <Flex
          p="2"
          align="center"
          justify="between"
          onClick={() => setIsExpanded((prev) => !prev)}
          style={{
            borderBottom: isExpanded ? '1px solid var(--gray-3)' : 'none',
            cursor: 'pointer',
            userSelect: 'none',
          }}
        >
          <Flex align="center" gap="1">
            {isExpanded ? (
              <ChevronDownIcon width="12" height="12" color="var(--gray-10)" />
            ) : (
              <ChevronRightIcon width="12" height="12" color="var(--gray-10)" />
            )}
            <Text size="1" weight="bold" color="gray">
              DATA LENSES
            </Text>
          </Flex>

          <Flex gap="1" onClick={(e) => e.stopPropagation()}>
            <Tooltip content="Refresh data lenses">
              <IconButton
                size="1"
                variant="soft"
                color="gray"
                disabled={loading || isRefreshing}
                onClick={() => void handleRefresh()}
                className="cursor-pointer"
              >
                <UpdateIcon
                  width="12"
                  height="12"
                  className={isRefreshing ? 'animate-spin' : ''}
                />
              </IconButton>
            </Tooltip>
            <Tooltip content="Import lens group JSON">
              <IconButton
                size="1"
                variant="soft"
                color="gray"
                disabled={loading}
                onClick={handleOpenImport}
                className="cursor-pointer"
              >
                <UploadIcon width="12" height="12" />
              </IconButton>
            </Tooltip>
            <Tooltip content="New data lens group">
              <IconButton
                size="1"
                variant="soft"
                color="iris"
                disabled={loading}
                onClick={handleOpenCreate}
                className="cursor-pointer"
              >
                <PlusIcon width="12" height="12" />
              </IconButton>
            </Tooltip>
          </Flex>
        </Flex>

        {/* Groups & Lenses Tree */}
        {isExpanded && (
          <Box style={{ flex: '1 1 0%', minHeight: 0, overflow: 'hidden' }}>
            <ScrollArea type="auto" style={{ height: '100%' }}>
              <Flex direction="column" p="1" gap="2">
                {loading ? (
                  <Box p="2">
                    <Text size="1" color="gray">
                      Loading lenses...
                    </Text>
                  </Box>
                ) : lensGroups.length === 0 ? (
                  <Box p="2">
                    <Text size="1" color="gray">
                      No data lenses configured
                    </Text>
                  </Box>
                ) : (
                  lensGroups.map((group) => {
                    const isGroupCollapsed = !!collapsedGroups[group.id];

                    return (
                      <Flex key={group.id} direction="column" gap="1">
                        {/* Group Row */}
                        <Box
                          className="file-explorer-row"
                          style={{ position: 'relative', maxWidth: '100%' }}
                        >
                          <Button
                            variant="ghost"
                            color="gray"
                            size="1"
                            onClick={() => toggleGroup(group.id)}
                            style={{
                              width: '100%',
                              justifyContent: 'start',
                              cursor: 'pointer',
                              paddingRight: '58px',
                            }}
                          >
                            <Flex align="center" gap="1" style={{ overflow: 'hidden', width: '100%' }}>
                              {isGroupCollapsed ? (
                                <ChevronRightIcon width="11" height="11" style={{ flexShrink: 0 }} />
                              ) : (
                                <ChevronDownIcon width="11" height="11" style={{ flexShrink: 0 }} />
                              )}
                              <LayersIcon width="12" height="12" style={{ flexShrink: 0 }} />
                              <Text
                                size="1"
                                weight="medium"
                                style={{
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {group.name}
                              </Text>
                            </Flex>
                          </Button>

                          {/* Group Hover Actions */}
                          <Flex
                            className="file-action-buttons"
                            gap="1"
                            align="center"
                            style={{
                              position: 'absolute',
                              right: '6px',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              zIndex: 10,
                            }}
                          >
                            <IconButton
                              size="1"
                              variant="ghost"
                              color="gray"
                              title="Export Group JSON"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleExportGroup(group);
                              }}
                              style={{ cursor: 'pointer', height: '18px', width: '18px' }}
                            >
                              <DownloadIcon width="10" height="10" />
                            </IconButton>
                            <IconButton
                              size="1"
                              variant="ghost"
                              color="gray"
                              title="Edit Group & Lenses"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleEditGroup(group);
                              }}
                              style={{ cursor: 'pointer', height: '18px', width: '18px' }}
                            >
                              <Pencil2Icon width="10" height="10" />
                            </IconButton>
                            <IconButton
                              size="1"
                              variant="ghost"
                              color="red"
                              title="Delete Group"
                              onClick={(e) => {
                                e.stopPropagation();
                                setGroupToDelete(group);
                              }}
                              style={{ cursor: 'pointer', height: '18px', width: '18px' }}
                            >
                              <TrashIcon width="10" height="10" />
                            </IconButton>
                          </Flex>
                        </Box>

                        {/* Top-level Lenses inside Group */}
                        {!isGroupCollapsed && (
                          <Flex direction="column" gap="1" pl="3">
                            {group.lenses.map((lens) => {
                              const isSelected = activeLensId === lens.id;

                              return (
                                <Button
                                  key={lens.id}
                                  variant="ghost"
                                  color={isSelected ? 'iris' : 'gray'}
                                  size="1"
                                  onClick={() => selectDataLens(lens.id)}
                                  style={{
                                    width: '100%',
                                    justifyContent: 'start',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <Flex align="center" gap="2" style={{ overflow: 'hidden' }}>
                                    <TableIcon width="12" height="12" style={{ flexShrink: 0 }} />
                                    <span
                                      style={{
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                      }}
                                    >
                                      {lens.name}
                                    </span>
                                  </Flex>
                                </Button>
                              );
                            })}
                          </Flex>
                        )}
                      </Flex>
                    );
                  })
                )}
              </Flex>
            </ScrollArea>
          </Box>
        )}
      </Flex>

      {/* Create / Edit / Import Group Modal */}
      {isGroupModalOpen && (
        <DataLensGroupModal
          key={`${groupModalMode}:${editingGroup?.id ?? 'new'}`}
          open={isGroupModalOpen}
          onOpenChange={setIsGroupModalOpen}
          initialGroup={editingGroup}
          initialMode={groupModalMode}
        />
      )}

      {/* Export Group JSON Dialog */}
      <Dialog.Root
        open={Boolean(exportingGroup)}
        onOpenChange={(open) => {
          if (!open) setExportingGroup(null);
        }}
      >
        <Dialog.Content maxWidth="540px">
          <Dialog.Title>Export Data Lens Group: {exportingGroup?.name}</Dialog.Title>
          <Dialog.Description size="2" color="gray" mb="3">
            Copy this JSON to share the group or embed it under the <code>ticode</code> key in a module&apos;s <code>module.json</code>.
          </Dialog.Description>

          <TextArea
            readOnly
            rows={14}
            value={exportedJson}
            style={{ fontFamily: 'var(--code-font-family)', fontSize: '12px' }}
          />

          <Flex gap="2" justify="end" mt="3">
            <Dialog.Close>
              <Button variant="soft" color="gray">
                Close
              </Button>
            </Dialog.Close>
            <Button color="iris" onClick={handleCopyExport} style={{ cursor: 'pointer' }}>
              {copied ? <CheckIcon width="14" height="14" /> : <CopyIcon width="14" height="14" />}
              {copied ? 'Copied' : 'Copy JSON'}
            </Button>
          </Flex>
        </Dialog.Content>
      </Dialog.Root>

      {/* Delete Confirmation Dialog */}
      {groupToDelete && (
        <ConfirmDialog
          onOpenChange={(open) => {
            if (!open) setGroupToDelete(null);
          }}
          title="Remove Data Lens Group"
          description={`Are you sure you want to remove "${groupToDelete.name}"?`}
          confirmText="Remove Group"
          colorVariant="red"
          onConfirm={() => {
            void deleteLensGroup(groupToDelete.id);
            setGroupToDelete(null);
          }}
        />
      )}
    </>
  );
}