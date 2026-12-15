import { useEffect, useMemo, useState } from 'react';
import { Flex, Box, Text, ScrollArea, IconButton, TextField, Tooltip } from '@radix-ui/themes';
import {
  PlusIcon,
  MagnifyingGlassIcon,
  UpdateIcon,
  Cross2Icon,
  ChevronDownIcon,
  ChevronRightIcon,
} from '@radix-ui/react-icons';
import { useActiveWorkspace } from '../../hooks';
import { buildWorkspaceTree } from '../../utils/fileTree';
import RenameFileDialog from './RenameFileDialog';
import { ConfirmDialog } from '..';
import CreateFileDialog from './CreateFileDialog';
import CreateFolderDialog from './CreateFolderDialog';
import WorkspaceFileTree, {
  TICODE_DRAG_MIME,
  computeDropDestination,
  parseDraggedItem,
  type DraggedTreeItem,
} from './WorkspaceFileTree';

export interface WorkspaceFilesPanelProps {
  isCreateOpen: boolean;
  setIsCreateOpen: React.Dispatch<React.SetStateAction<boolean>>;
  defaultExpanded?: boolean;
}

function NewFolderIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 15 15" fill="none">
      <path
        d="M2.5 2.5C1.94772 2.5 1.5 2.94772 1.5 3.5V11.5C1.5 12.0523 1.94772 12.5 2.5 12.5H7.5V11.5H2.5V3.5H5.79289L7 4.70711H12.5V7.5H13.5V5C13.5 4.44772 13.0523 4 12.5 4H7.41421L6.20711 2.79289C6.01957 2.60536 5.76522 2.5 5.5 2.5H2.5ZM11.5 8.5V10.5H9.5V11.5H11.5V13.5H12.5V11.5H14.5V10.5H12.5V8.5H11.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

export default function WorkspaceFilesPanel({
  isCreateOpen,
  setIsCreateOpen,
  defaultExpanded = true,
}: WorkspaceFilesPanelProps) {
  const {
    workspace,
    files,
    folders,
    loading,
    activeFilename,
    refreshFiles,
    createFile,
    renameFile,
    deleteFile,
    createFolder,
    renameFolder,
    deleteFolder,
    setActiveFile,
  } = useActiveWorkspace();

  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [searchQuery, setSearchQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Drag-and-drop state
  const [draggedItem, setDraggedItem] = useState<DraggedTreeItem | null>(null);
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null);
  const [isRootDropTarget, setIsRootDropTarget] = useState(false);

  // Expanded folders state (persisted per workspace)
  const storageKey = `ticode-expanded-folders-${workspace.id}`;
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? new Set(JSON.parse(saved) as string[]) : new Set<string>();
    } catch {
      return new Set<string>();
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(Array.from(expandedFolders)));
    } catch {
      // ignore storage errors
    }
  }, [storageKey, expandedFolders]);

  // Auto-expand ancestor folders when activeFilename changes
  useEffect(() => {
    if (!activeFilename || !activeFilename.includes('/')) return;
    const parts = activeFilename.split('/');
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      let changed = false;
      for (let i = 1; i < parts.length; i++) {
        const ancestor = parts.slice(0, i).join('/');
        if (!next.has(ancestor)) {
          next.add(ancestor);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activeFilename]);

  // Create dialogs
  const [createInFolder, setCreateInFolder] = useState('');
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);

  // Rename Dialog (file or folder)
  const [renameTarget, setRenameTarget] = useState<{
    path: string;
    kind: 'file' | 'folder';
  } | null>(null);

  // Delete Dialog (file or folder)
  const [deleteTarget, setDeleteTarget] = useState<{
    path: string;
    kind: 'file' | 'folder';
  } | null>(null);

  const { nodes: treeNodes, autoExpandPaths } = useMemo(
    () => buildWorkspaceTree(files, folders, searchQuery),
    [files, folders, searchQuery]
  );

  const effectiveExpandedFolders = useMemo(() => {
    if (!searchQuery.trim()) return expandedFolders;
    return new Set([...expandedFolders, ...autoExpandPaths]);
  }, [expandedFolders, searchQuery, autoExpandPaths]);

  const existingFiles = useMemo(() => files.map((f) => f.filename), [files]);

  const handleToggleFolder = (folderPath: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) {
        next.delete(folderPath);
      } else {
        next.add(folderPath);
      }
      return next;
    });
  };

  const handleCreateFileClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCreateInFolder('');
    setIsExpanded(true);
    setIsCreateOpen(true);
  };

  const handleCreateFileInFolder = (folderPath: string) => {
    setCreateInFolder(folderPath);
    setExpandedFolders((prev) => new Set(prev).add(folderPath));
    setIsCreateOpen(true);
  };

  const handleCreateFolderClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsExpanded(true);
    setIsCreateFolderOpen(true);
  };

  const handleRefreshClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const refresh = async () => {
      setIsRefreshing(true);
      await refreshFiles();
      setIsRefreshing(false);
    };
    void refresh();
  };

  const handleCreateFileConfirm = (filename: string) => {
    void createFile(filename);
    setCreateInFolder('');
  };

  const handleCreateFolderConfirm = (folder: string) => {
    void createFolder(folder);
    const parts = folder.split('/');
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      for (let i = 1; i <= parts.length; i++) {
        next.add(parts.slice(0, i).join('/'));
      }
      return next;
    });
  };

  const handleMoveOrRename = (oldPath: string, newPath: string, kind: 'file' | 'folder') => {
    if (kind === 'folder') {
      void renameFolder(oldPath, newPath);
      const oldPrefix = `${oldPath}/`;
      const newPrefix = `${newPath}/`;
      setExpandedFolders((prev) => {
        const next = new Set<string>();
        for (const dir of prev) {
          if (dir === oldPath) next.add(newPath);
          else if (dir.startsWith(oldPrefix)) next.add(`${newPrefix}${dir.slice(oldPrefix.length)}`);
          else next.add(dir);
        }
        // Auto-expand destination parent folder(s)
        const parts = newPath.split('/');
        for (let i = 1; i < parts.length; i++) {
          next.add(parts.slice(0, i).join('/'));
        }
        return next;
      });
    } else {
      void renameFile(oldPath, newPath);
      // Auto-expand destination parent folder(s)
      const parts = newPath.split('/');
      if (parts.length > 1) {
        setExpandedFolders((prev) => {
          const next = new Set(prev);
          for (let i = 1; i < parts.length; i++) {
            next.add(parts.slice(0, i).join('/'));
          }
          return next;
        });
      }
    }
  };

  const handleRenameConfirm = (oldPath: string, newPath: string) => {
    if (!renameTarget) return;
    handleMoveOrRename(oldPath, newPath, renameTarget.kind);
  };

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'folder') {
      void deleteFolder(deleteTarget.path);
    } else {
      void deleteFile(deleteTarget.path);
    }
  };

  // Root drop handlers (for moving nested files/folders back to the top level)
  const handleRootDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes(TICODE_DRAG_MIME)) return;
    e.preventDefault();

    if (dragOverFolder !== null) {
      setDragOverFolder(null);
    }

    if (draggedItem) {
      const dest = computeDropDestination(draggedItem, '', existingFiles, folders);
      if (!dest) {
        e.dataTransfer.dropEffect = 'none';
        if (isRootDropTarget) setIsRootDropTarget(false);
        return;
      }
    }

    e.dataTransfer.dropEffect = 'move';
    if (!isRootDropTarget) {
      setIsRootDropTarget(true);
    }
  };

  const handleRootDragLeave = (e: React.DragEvent) => {
    // Only clear when leaving the root container itself, not when entering child rows
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsRootDropTarget(false);
    }
  };

  const handleRootDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const item = parseDraggedItem(e) ?? draggedItem;
    setDraggedItem(null);
    setDragOverFolder(null);
    setIsRootDropTarget(false);

    if (!item) return;
    const dest = computeDropDestination(item, '', existingFiles, folders);
    if (dest) {
      handleMoveOrRename(item.path, dest, item.kind);
    }
  };

  return (
    <>
      <Flex
        direction="column"
        style={{
          flex: isExpanded ? '1 1 0%' : '0 0 auto',
          minHeight: 0,
          borderBottom: '1px solid var(--gray-3)',
        }}
      >
        {/* Header Actions */}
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
              WORKSPACE FILES
            </Text>
          </Flex>
          <Flex gap="1">
            <Tooltip content="Refresh workspace files">
              <IconButton
                size="1"
                variant="soft"
                color="gray"
                disabled={loading || isRefreshing}
                onClick={handleRefreshClick}
                className="cursor-pointer"
              >
                <UpdateIcon width="12" height="12" />
              </IconButton>
            </Tooltip>
            <Tooltip content="Add new folder">
              <IconButton
                size="1"
                variant="soft"
                color="gray"
                disabled={loading || isRefreshing}
                onClick={handleCreateFolderClick}
                className="cursor-pointer"
              >
                <NewFolderIcon />
              </IconButton>
            </Tooltip>
            <Tooltip content="Add new workspace file">
              <IconButton
                size="1"
                variant="soft"
                color="iris"
                disabled={loading || isRefreshing}
                onClick={handleCreateFileClick}
                className="cursor-pointer"
              >
                <PlusIcon width="12" height="12" />
              </IconButton>
            </Tooltip>
          </Flex>
        </Flex>

        {isExpanded && (
          <>
            {/* Search */}
            <Box px="2" py="2" style={{ borderBottom: '1px solid var(--gray-3)' }}>
              <TextField.Root
                placeholder="Search name or content..."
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
            </Box>

            {/* Project Files & Folders Tree (also acts as Root drop target) */}
            <Box
              onDragOver={handleRootDragOver}
              onDragLeave={handleRootDragLeave}
              onDrop={handleRootDrop}
              style={{
                flex: '1 1 0%',
                minHeight: 0,
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: isRootDropTarget ? 'var(--iris-a2)' : undefined,
                outline: isRootDropTarget ? '1px dashed var(--iris-7)' : undefined,
                outlineOffset: '-2px',
              }}
            >
              <ScrollArea type="auto" style={{ flex: '1 1 0%', minHeight: 0 }}>
                <Flex direction="column" p="1" gap="1" style={{ minHeight: '100%' }}>
                  {loading || isRefreshing ? (
                    <Box p="2">
                      <Text size="1" color="gray">
                        Scanning folder...
                      </Text>
                    </Box>
                  ) : treeNodes.length === 0 ? (
                    <Box p="2">
                      <Text size="1" color="gray">
                        {searchQuery.trim()
                          ? 'No files or folders matched search'
                          : 'No workspace files yet'}
                      </Text>
                    </Box>
                  ) : (
                    <WorkspaceFileTree
                      nodes={treeNodes}
                      activeFilename={activeFilename}
                      expandedFolders={effectiveExpandedFolders}
                      existingFiles={existingFiles}
                      existingFolders={folders}
                      onToggleFolder={handleToggleFolder}
                      onSelectFile={(filename) => setActiveFile(filename)}
                      onCreateFileInFolder={handleCreateFileInFolder}
                      onRenameItem={(path, kind) => setRenameTarget({ path, kind })}
                      onDeleteItem={(path, kind) => setDeleteTarget({ path, kind })}
                      onMoveItem={handleMoveOrRename}
                      draggedItem={draggedItem}
                      setDraggedItem={(item) => {
                        setDraggedItem(item);
                        if (!item) setIsRootDropTarget(false);
                      }}
                      dragOverFolder={dragOverFolder}
                      setDragOverFolder={(folderPath) => {
                        setDragOverFolder(folderPath);
                        if (folderPath !== null) setIsRootDropTarget(false);
                      }}
                    />
                  )}

                  {isRootDropTarget && (
                    <Box px="2" py="1" mt="1">
                      <Text size="1" color="iris">
                        Drop to move to workspace root
                      </Text>
                    </Box>
                  )}
                </Flex>
              </ScrollArea>
            </Box>
          </>
        )}
      </Flex>

      {isCreateOpen && (
        <CreateFileDialog
          onOpenChange={(open) => {
            setIsCreateOpen(open);
            if (!open) setCreateInFolder('');
          }}
          existingFiles={existingFiles}
          existingFolders={folders}
          initialFolder={createInFolder}
          onCreate={handleCreateFileConfirm}
        />
      )}

      {isCreateFolderOpen && (
        <CreateFolderDialog
          onOpenChange={setIsCreateFolderOpen}
          existingFiles={existingFiles}
          existingFolders={folders}
          onCreate={handleCreateFolderConfirm}
        />
      )}

      {renameTarget && (
        <RenameFileDialog
          isOpen={true}
          onOpenChange={(open) => {
            if (!open) setRenameTarget(null);
          }}
          filename={renameTarget.path}
          kind={renameTarget.kind}
          existingFiles={existingFiles}
          existingFolders={folders}
          onRename={handleRenameConfirm}
        />
      )}

      {deleteTarget && (() => {
        const displayName = deleteTarget.path.split('/').pop() ?? deleteTarget.path;
        return (
          <ConfirmDialog
            onOpenChange={(open) => {
              if (!open) setDeleteTarget(null);
            }}
            title={deleteTarget.kind === 'folder' ? 'Remove Folder' : 'Remove File'}
            description={
              deleteTarget.kind === 'folder'
                ? `Are you sure you want to remove folder "${displayName}" and all of its contents?`
                : `Are you sure you want to remove file "${displayName}"?`
            }
            confirmText={deleteTarget.kind === 'folder' ? 'Remove Folder' : 'Remove File'}
            colorVariant="red"
            onConfirm={handleDeleteConfirm}
          />
        );
      })()}
    </>
  );
}