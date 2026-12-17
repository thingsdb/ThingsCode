import React, { useState, useEffect, useRef } from 'react';
import { Dialog, Flex, Button, TextField, Text, Box } from '@radix-ui/themes';
import { ExclamationTriangleIcon, Pencil1Icon } from '@radix-ui/react-icons';
import { validateWorkspaceRelPath } from '../../utils/filePaths';

interface RenameFileDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  filename: string;
  kind?: 'file' | 'folder';
  existingFiles: string[];
  existingFolders?: string[];
  onRename: (oldName: string, newName: string) => void;
}

export default function RenameFileDialog({
  onOpenChange,
  filename,
  kind = 'file',
  existingFiles,
  existingFolders = [],
  onRename,
}: RenameFileDialogProps) {
  const slashIdx = filename.lastIndexOf('/');
  const parentDir = slashIdx >= 0 ? filename.slice(0, slashIdx) : '';
  const initialBaseName = slashIdx >= 0 ? filename.slice(slashIdx + 1) : filename;

  const [baseName, setBaseName] = useState(initialBaseName);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        const dotIndex = kind === 'file' ? initialBaseName.lastIndexOf('.') : -1;

        if (dotIndex > 0) {
          inputRef.current.setSelectionRange(0, dotIndex);
        } else {
          inputRef.current.select();
        }
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [initialBaseName, kind]);

  const trimmedBase = baseName.trim();
  const hasSlash = trimmedBase.includes('/') || trimmedBase.includes('\\');
  const candidateFullPath = parentDir ? `${parentDir}/${trimmedBase}` : trimmedBase;

  const baseValidation = validateWorkspaceRelPath(
    candidateFullPath,
    existingFiles,
    existingFolders,
    filename
  );

  const isSameName = trimmedBase === initialBaseName;
  const error = hasSlash
    ? 'Name cannot contain "/" or "\\". Drag and drop to move items.'
    : baseValidation.error;
  const isValid = !hasSlash && !isSameName && baseValidation.valid;

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isValid) {
      onRename(filename, baseValidation.normalized);
      onOpenChange(false);
    }
  };

  return (
    <Dialog.Root defaultOpen onOpenChange={onOpenChange}>
      <Dialog.Content style={{ maxWidth: 400, padding: '20px' }}>
        <Dialog.Title size="3" mb="1">
          {kind === 'folder' ? 'Rename Folder' : 'Rename File'}
        </Dialog.Title>
        <Dialog.Description size="2" color="gray" mb="4">
          Enter a new name for{' '}
          <Text weight="bold" color="gray">
            {initialBaseName}
          </Text>
          :
        </Dialog.Description>

        <form onSubmit={handleSubmit}>
          <TextField.Root
            ref={inputRef}
            value={baseName}
            onChange={(e) => {
              setBaseName(e.target.value);
            }}
            placeholder={kind === 'folder' ? 'folder-name' : 'filename.ti'}
            size="2"
            mb="4"
          >
            <TextField.Slot>
              <Pencil1Icon height="14" width="14" />
            </TextField.Slot>
          </TextField.Root>

          {error && (
            <Box mb="4">
              <Flex gap="1" align="center" style={{ color: 'var(--amber-9)' }}>
                <ExclamationTriangleIcon width="14" height="14" style={{ flexShrink: 0 }} />
                <Text size="1" weight="medium">
                  {error}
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
              Rename
            </Button>
          </Flex>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  );
}