import React, { useState } from 'react';
import { Dialog, Flex, Button, TextField, Text, Box } from '@radix-ui/themes';
import { ExclamationTriangleIcon, ArchiveIcon } from '@radix-ui/react-icons';
import { validateWorkspaceRelPath } from '../../utils/filePaths';

interface CreateFolderDialogProps {
  onOpenChange: (open: boolean) => void;
  existingFiles: string[];
  existingFolders: string[];
  initialFolder?: string;
  onCreate: (folder: string) => void;
}

export default function CreateFolderDialog({
  onOpenChange,
  existingFiles,
  existingFolders,
  initialFolder = '',
  onCreate,
}: CreateFolderDialogProps) {
  const [folderPath, setFolderPath] = useState(() => {
    const prefix = initialFolder ? `${initialFolder.replace(/^\/+|\/+$/g, '')}/` : '';
    let n = 0;
    let dir = `${prefix}new-folder`;

    while (
      existingFolders.some((d) => d.toLowerCase() === dir.toLowerCase()) ||
      existingFiles.some((f) => f.toLowerCase() === dir.toLowerCase())
    ) {
      n++;
      dir = `${prefix}new-folder-${n}`;
    }
    return dir;
  });

  const handleInputFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const slashIndex = folderPath.lastIndexOf('/');
    const start = slashIndex >= 0 ? slashIndex + 1 : 0;
    inputEl.setSelectionRange(start, folderPath.length);
  };

  const validation = validateWorkspaceRelPath(
    folderPath,
    existingFiles,
    existingFolders
  );

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (validation.valid) {
      onCreate(validation.normalized);
      onOpenChange(false);
    }
  };

  return (
    <Dialog.Root open={true} onOpenChange={onOpenChange}>
      <Dialog.Content style={{ maxWidth: 420, padding: '20px' }}>
        <Dialog.Title size="3" mb="1">
          Create Folder
        </Dialog.Title>
        <Dialog.Description size="2" color="gray" mb="4">
          Enter a folder name or nested path (e.g. <code>queries/admin</code>):
        </Dialog.Description>

        <form onSubmit={handleSubmit}>
          <TextField.Root
            value={folderPath}
            onChange={(e) => {
              setFolderPath(e.target.value);
            }}
            placeholder="folder-name"
            size="2"
            mb="4"
            autoFocus
            onFocus={handleInputFocus}
          >
            <TextField.Slot>
              <ArchiveIcon height="14" width="14" />
            </TextField.Slot>
          </TextField.Root>

          {validation.error && (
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
              disabled={!validation.valid}
              style={{ cursor: validation.valid ? 'pointer' : 'not-allowed' }}
            >
              Create
            </Button>
          </Flex>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  );
}