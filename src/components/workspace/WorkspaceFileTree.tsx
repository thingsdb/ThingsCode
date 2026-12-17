import { useState } from 'react';
import { Box, Button, Flex, IconButton } from '@radix-ui/themes';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  FileIcon,
  Pencil2Icon,
  PlusIcon,
  TrashIcon,
} from '@radix-ui/react-icons';
import type { FileTreeNode } from '../../utils/fileTree';
import { evaluateDropDestination, parseDraggedItem, TICODE_DRAG_MIME, type DraggedTreeItem } from '../../utils/filePaths';



export interface WorkspaceFileTreeProps {
  nodes: FileTreeNode[];
  depth?: number;
  activeFilename: string | null;
  expandedFolders: Set<string>;
  existingFiles: string[];
  existingFolders: string[];
  gitStatusMap?: Map<string, string>;
  dirtyFolders?: Set<string>;
  onToggleFolder: (folderPath: string) => void;
  onSelectFile: (filename: string) => void;
  onCreateFileInFolder: (folderPath: string) => void;
  onRenameItem: (path: string, kind: 'file' | 'folder') => void;
  onDeleteItem: (path: string, kind: 'file' | 'folder') => void;
  onMoveItem: (oldPath: string, newPath: string, kind: 'file' | 'folder') => void;
  onMoveError?: (message: string) => void;
  /** Internal recursion state shared from root tree */
  draggedItem?: DraggedTreeItem | null;
  setDraggedItem?: (item: DraggedTreeItem | null) => void;
  dragOverFolder?: string | null;
  setDragOverFolder?: (folderPath: string | null) => void;
}

function getGitBadge(status?: string): { label: string; color: string; title: string } | null {
  if (!status) return null;
  if (status === '??') return { label: 'U', color: 'var(--green-10)', title: 'Untracked' };
  if (status.includes('A')) return { label: 'A', color: 'var(--green-10)', title: 'Added' };
  if (status.includes('D')) return { label: 'D', color: 'var(--red-10)', title: 'Deleted' };
  if (status.includes('R')) return { label: 'R', color: 'var(--blue-10)', title: 'Renamed' };
  if (status.includes('M')) return { label: 'M', color: 'var(--amber-10)', title: 'Modified' };
  return { label: status.charAt(0), color: 'var(--gray-10)', title: status };
}

function FolderGlyph({ open }: { open: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 15 15"
      fill="none"
      style={{ flexShrink: 0 }}
    >
      {open ? (
        <path
          d="M1.5 3.5C1.5 2.94772 1.94772 2.5 2.5 2.5H5.79289C6.05811 2.5 6.31246 2.60536 6.5 2.79289L7.70711 4H12.5C13.0523 4 13.5 4.44772 13.5 5V6H2.75C2.19772 6 1.75 6.44772 1.75 7V11.5H1.5V3.5ZM2.5 6.75H13.25L12.15 11.72C12.04 12.18 11.63 12.5 11.16 12.5H2.5C1.95 12.5 1.5 12.05 1.5 11.5V7.75C1.5 7.2 1.95 6.75 2.5 6.75Z"
          fill="currentColor"
        />
      ) : (
        <path
          d="M2.5 2.5C1.94772 2.5 1.5 2.94772 1.5 3.5V11.5C1.5 12.0523 1.94772 12.5 2.5 12.5H12.5C13.0523 12.5 13.5 12.0523 13.5 11.5V5C13.5 4.44772 13.0523 4 12.5 4H7.70711L6.5 2.79289C6.31246 2.60536 6.05811 2.5 5.79289 2.5H2.5Z"
          fill="currentColor"
        />
      )}
    </svg>
  );
}

export default function WorkspaceFileTree({
  nodes,
  depth = 0,
  activeFilename,
  expandedFolders,
  existingFiles,
  existingFolders,
  gitStatusMap,
  dirtyFolders,
  onToggleFolder,
  onSelectFile,
  onCreateFileInFolder,
  onRenameItem,
  onDeleteItem,
  onMoveItem,
  onMoveError,
  draggedItem: controlledDraggedItem,
  setDraggedItem: controlledSetDraggedItem,
  dragOverFolder: controlledDragOverFolder,
  setDragOverFolder: controlledSetDragOverFolder,
}: WorkspaceFileTreeProps) {
  const [localDraggedItem, setLocalDraggedItem] = useState<DraggedTreeItem | null>(null);
  const [localDragOverFolder, setLocalDragOverFolder] = useState<string | null>(null);

  const draggedItem = controlledDraggedItem !== undefined ? controlledDraggedItem : localDraggedItem;
  const setDraggedItem = controlledSetDraggedItem ?? setLocalDraggedItem;
  const dragOverFolder =
    controlledDragOverFolder !== undefined ? controlledDragOverFolder : localDragOverFolder;
  const setDragOverFolder = controlledSetDragOverFolder ?? setLocalDragOverFolder;

  const indentPx = depth * 12 + 6;

  const handleDragStart = (e: React.DragEvent, item: DraggedTreeItem) => {
    e.stopPropagation();
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData(TICODE_DRAG_MIME, JSON.stringify(item));
    setDraggedItem(item);
  };

  const handleDragEnd = () => {
    setDraggedItem(null);
    setDragOverFolder(null);
  };

  const handleFolderDragOver = (e: React.DragEvent, folderPath: string) => {
    if (!e.dataTransfer.types.includes(TICODE_DRAG_MIME)) return;
    e.preventDefault();
    e.stopPropagation();

    if (draggedItem) {
      const evalResult = evaluateDropDestination(
        draggedItem,
        folderPath,
        existingFiles,
        existingFolders
      );
      if (!evalResult.dest && !evalResult.error) {
        // Same parent or self/descendant: disallow drop
        e.dataTransfer.dropEffect = 'none';
        if (dragOverFolder === folderPath) setDragOverFolder(null);
        return;
      }
    }

    e.dataTransfer.dropEffect = 'move';
    if (dragOverFolder !== folderPath) {
      setDragOverFolder(folderPath);
    }
  };

  const handleFolderDrop = (e: React.DragEvent, folderPath: string) => {
    e.preventDefault();
    e.stopPropagation();

    const item = parseDraggedItem(e) ?? draggedItem;
    setDraggedItem(null);
    setDragOverFolder(null);

    if (!item) return;
    const evalResult = evaluateDropDestination(
      item,
      folderPath,
      existingFiles,
      existingFolders
    );
    if (evalResult.dest) {
      onMoveItem(item.path, evalResult.dest, item.kind);
    } else if (evalResult.error) {
      onMoveError?.(evalResult.error);
    }
  };

  const handleFolderDragLeave = (e: React.DragEvent, folderPath: string) => {
    e.stopPropagation();
    if (dragOverFolder === folderPath) {
      setDragOverFolder(null);
    }
  };

  return (
    <>
      {nodes.map((node) => {
        if (node.type === 'folder') {
          const isOpen = expandedFolders.has(node.path);
          const isDropTarget = dragOverFolder === node.path;
          const isBeingDragged =
            draggedItem?.kind === 'folder' && draggedItem.path === node.path;

          return (
            <Box key={`folder:${node.path}`}>
              <Box
                className="file-explorer-row"
                draggable onDragStart={(e) => handleDragStart(e, { path: node.path, kind: 'folder' })}
                onDragEnd={handleDragEnd}
                onDragOver={(e) => handleFolderDragOver(e, node.path)}
                onDragLeave={(e) => handleFolderDragLeave(e, node.path)}
                onDrop={(e) => handleFolderDrop(e, node.path)}
                style={{
                  position: 'relative',
                  maxWidth: '100%',
                  opacity: isBeingDragged ? 0.5 : 1,
                  borderRadius: 'var(--radius-2)',
                  backgroundColor: isDropTarget ? 'var(--iris-a3)' : undefined,
                  outline: isDropTarget ? '1px solid var(--iris-7)' : undefined,
                }}
              >
                <Button
                  variant="ghost"
                  color={isDropTarget ? 'iris' : 'gray'}
                  size="1"
                  style={{
                    maxWidth: '100%',
                    justifyContent: 'start',
                    cursor: 'pointer',
                    textAlign: 'left',
                    position: 'relative', overflow: 'hidden', width: '100%', paddingLeft: `${indentPx}px`,
                  }}
                  onClick={() => onToggleFolder(node.path)}
                >
                  <Flex align="center" gap="1" style={{ overflow: 'hidden' }}>
                    {isOpen ? (
                      <ChevronDownIcon width="11" height="11" style={{ flexShrink: 0 }} />
                    ) : (
                      <ChevronRightIcon width="11" height="11" style={{ flexShrink: 0 }} />
                    )}
                    <FolderGlyph open={isOpen} />
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        maxWidth: '100%',
                        paddingRight: '66px',
                      }}
                    >
                      {node.name}
                    </span>
                    {dirtyFolders?.has(node.path) && (
                      <span
                        className="git-status-badge"
                        title="Contains uncommitted changes"
                        style={{
                          position: 'absolute',
                          right: '8px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          width: '6px',
                          height: '6px',
                          borderRadius: '50%',
                          backgroundColor: 'var(--amber-9)',
                          pointerEvents: 'none',
                        }}
                      />
                    )}
                  </Flex>
                </Button>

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
                    color="iris"
                    title="New File in Folder"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCreateFileInFolder(node.path);
                    }}
                    style={{ cursor: 'pointer', height: '18px', width: '18px' }}
                  >
                    <PlusIcon width="10" height="10" />
                  </IconButton>
                  <IconButton
                    size="1"
                    variant="ghost"
                    color="gray"
                    title="Rename Folder"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRenameItem(node.path, 'folder');
                    }}
                    style={{ cursor: 'pointer', height: '18px', width: '18px' }}
                  >
                    <Pencil2Icon width="10" height="10" />
                  </IconButton>
                  <IconButton
                    size="1"
                    variant="ghost"
                    color="red"
                    title="Delete Folder"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteItem(node.path, 'folder');
                    }}
                    style={{ cursor: 'pointer', height: '18px', width: '18px' }}
                  >
                    <TrashIcon width="10" height="10" />
                  </IconButton>
                </Flex>
              </Box>

              {isOpen && node.children.length > 0 && (
                <WorkspaceFileTree
                  nodes={node.children}
                  depth={depth + 1}
                  activeFilename={activeFilename}
                  expandedFolders={expandedFolders}
                  existingFiles={existingFiles}
                  existingFolders={existingFolders}
                  gitStatusMap={gitStatusMap}
                  dirtyFolders={dirtyFolders}
                  onToggleFolder={onToggleFolder}
                  onSelectFile={onSelectFile}
                  onCreateFileInFolder={onCreateFileInFolder}
                  onRenameItem={onRenameItem}
                  onDeleteItem={onDeleteItem}
                  onMoveItem={onMoveItem}
                  draggedItem={draggedItem}
                  setDraggedItem={setDraggedItem}
                  dragOverFolder={dragOverFolder}
                  setDragOverFolder={setDragOverFolder}
                />
              )}
            </Box>
          );
        }

        const isActive = node.path === activeFilename;
        const isBeingDragged =
          draggedItem?.kind === 'file' && draggedItem.path === node.path;

        return (
          <Box
            key={`file:${node.path}`}
            className="file-explorer-row"
            draggable
            onDragStart={(e) => handleDragStart(e, { path: node.path, kind: 'file' })}
            onDragEnd={handleDragEnd}
            style={{
              position: 'relative',
              maxWidth: '100%',
              opacity: isBeingDragged ? 0.5 : 1,
            }}
          >
            <Button
              variant="ghost"
              color={isActive ? 'iris' : 'gray'}
              size="1"
              style={{
                boxSizing: 'border-box',
                width: '100%',
                maxWidth: '100%',
                justifyContent: 'start',
                cursor: 'pointer',
                textAlign: 'left',
                position: 'relative',
                overflow: 'hidden',
                paddingLeft: `${indentPx + 14}px`,
                paddingRight: '8px',
                margin: 0,
                transition: 'background-color 0.2s ease, color 0.2s ease',
              }}
              onClick={() => onSelectFile(node.path)}
            >
              <Flex align="center" gap="2" style={{ width: '100%', overflow: 'hidden' }}>
                <FileIcon width="12" height="12" style={{ flexShrink: 0 }} />
                <span
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    flex: '1 1 auto',
                    minWidth: 0,
                    paddingRight: '8px',
                  }}
                >
                  {node.name}
                </span>
                {(() => {
                  const badge = getGitBadge(gitStatusMap?.get(node.path));
                  if (!badge) return null;
                  return (
                    <span
                      className="git-status-badge"
                      title={badge.title}
                      style={{
                        flexShrink: 0,
                        marginLeft: 'auto',
                        // marginRight: 'px',
                        fontSize: '10px',
                        fontWeight: 600,
                        lineHeight: 1,
                        color: badge.color,
                      }}
                    >
                      {badge.label}
                    </span>
                  );
                })()}
              </Flex>
            </Button>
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
                title="Rename File"
                onClick={(e) => {
                  e.stopPropagation();
                  onRenameItem(node.path, 'file');
                }}
                style={{ cursor: 'pointer', height: '18px', width: '18px' }}
              >
                <Pencil2Icon width="10" height="10" />
              </IconButton>
              <IconButton
                size="1"
                variant="ghost"
                color="red"
                title="Delete File"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteItem(node.path, 'file');
                }}
                style={{ cursor: 'pointer', height: '18px', width: '18px' }}
              >
                <TrashIcon width="10" height="10" />
              </IconButton>
            </Flex>
          </Box>
        );
      })}
    </>
  );
}