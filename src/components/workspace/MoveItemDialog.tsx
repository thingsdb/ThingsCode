import React, { useMemo, useState } from 'react';
import { Dialog, Flex, Button, Select, Text, Box } from '@radix-ui/themes';
import { ExclamationTriangleIcon } from '@radix-ui/react-icons';
import { validateWorkspaceRelPath } from '../../utils/filePaths';

interface MoveItemDialogProps {
  onOpenChange: (open: boolean) => void;
  itemPath: string;
  kind: 'file' | 'folder';
  existingFiles: string[];
  existingFolders: string[];
  onMove: (oldPath: string, newPath: string) => void;
}

const ROOT_VALUE = '__ROOT__';

export default function MoveItemDialog({
  onOpenChange,
  itemPath,
  kind,
  existingFiles,
  existingFolders,
  onMove,
}: MoveItemDialogProps) {
  const slashIdx = itemPath.lastIndexOf('/');
  const basename = slashIdx >= 0 ? itemPath.slice(slashIdx + 1) : itemPath;
  const currentParent = slashIdx >= 0 ? itemPath.slice(0, slashIdx) : ROOT_VALUE;

  const availableDestinations = useMemo(() => {
    const selfPrefix = `${itemPath.toLowerCase()}/`;
    return existingFolders
      .filter((dir) => {
        if (kind === 'folder') {
          const lower = dir.toLowerCase();
          if (lower === itemPath.toLowerCase() || lower.startsWith(selfPrefix)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  }, [existingFolders, itemPath, kind]);

  const [targetFolder, setTargetFolder] = useState<string>(currentParent);

  const destinationPath =
    targetFolder === ROOT_VALUE ? basename : `${targetFolder}/${basename}`;

  const isUnchanged = targetFolder === currentParent;
  const validation = validateWorkspaceRelPath(
    destinationPath,
    existingFiles,
    existingFolders,
    itemPath
  );
  const isValid = !isUnchanged && validation.valid;

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isValid) {
      onMove(itemPath, validation.normalized);
      onOpenChange(false);
    }
  };

  return (
    <Dialog.Root open={true} onOpenChange={onOpenChange}>
      <Dialog.Content style={{ maxWidth: 420, padding: '20px' }}>
        <Dialog.Title size="3" mb="1">
          Move {kind === 'folder' ? 'Folder' : 'File'}
        </Dialog.Title>
        <Dialog.Description size="2" color="gray" mb="4">
          Choose a destination folder for{' '}
          <Text weight="bold" color="gray">
            {basename}
          </Text>
          :
        </Dialog.Description>

        <form onSubmit={handleSubmit}>
          <Box mb="4">
            <Select.Root value={targetFolder} onValueChange={setTargetFolder}>
              <Select.Trigger style={{ width: '100%' }} />
              <Select.Content>
                <Select.Item value={ROOT_VALUE}>/ (Workspace Root)</Select.Item>
                {availableDestinations.map((dir) => (
                  <Select.Item key={dir} value={dir}>
                    {dir}/
                  </Select.Item>
                ))}
              </Select.Content>
            </Select.Root>
          </Box>

          {!isUnchanged && validation.error && (
            <Box mb="4">
              <Flex gap="1" align="center" style={{ color: 'var(--amber-9)' }}>
                <ExclamationTriangleIcon width="14" height="14" style={{ flexShrink: 0 }} />
                <Text size="1" weight="medium">
                  {validation.error}
                </Text>
              </Flex>
            </Box>
          )}

          <Flex gap="3" justify="end">
            <Dialog.Close>
              <Button variant="soft" color="gray" size="2" className="cursor-pointer">
                Cancel
              </Button>
            </Dialog.Close>
            <Button
              type="submit"
              size="2"
              color="iris"
              disabled={!isValid}
              style={{ cursor: isValid ? 'pointer' : 'not-allowed' }}
            >
              Move
            </Button>
          </Flex>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  );
}