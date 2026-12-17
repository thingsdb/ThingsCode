import React, { useState, useRef } from 'react';
import { Dialog, Flex, Button, TextField, Text, Box } from '@radix-ui/themes';
import { ExclamationTriangleIcon, Pencil1Icon } from '@radix-ui/react-icons';
import { validateWorkspaceRelPath } from '../../utils/filePaths';

interface CreateFileDialogProps {
  onOpenChange: (open: boolean) => void;
  existingFiles: string[];
  existingFolders?: string[];
  initialFolder?: string;
  onCreate: (filename: string) => void;
}

export default function CreateFileDialog({
  onOpenChange,
  existingFiles,
  existingFolders = [],
  initialFolder = '',
  onCreate,
}: CreateFileDialogProps) {
  const cleanFolder = initialFolder.replace(/^\/+|\/+$/g, '');

  const [baseName, setBaseName] = useState(() => {
    const prefix = cleanFolder ? `${cleanFolder}/` : '';
    let n = 0;
    let fn = `Untitled-${n}.ti`;

    while (
      existingFiles.some((f) => f.toLowerCase() === `${prefix}${fn}`.toLowerCase()) ||
      existingFolders.some((d) => d.toLowerCase() === `${prefix}${fn}`.toLowerCase())
    ) {
      n++;
      fn = `Untitled-${n}.ti`;
    }
    return fn;
  });
  const containerRef = useRef<HTMLDivElement>(null);

  const handleInputFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const dotIndex = baseName.lastIndexOf('.');

    if (dotIndex > 0) {
      inputEl.setSelectionRange(0, dotIndex);
    } else {
      inputEl.select();
    }
  };

  const trimmedBase = baseName.trim();
  const hasSlash = trimmedBase.includes('/') || trimmedBase.includes('\\');
  const candidateFullPath = cleanFolder ? `${cleanFolder}/${trimmedBase}` : trimmedBase;

  const validation = validateWorkspaceRelPath(
    candidateFullPath,
    existingFiles,
    existingFolders
  );

  const error = hasSlash
    ? 'File name cannot contain "/" or "\\".'
    : validation.error;
  const isValid = !hasSlash && validation.valid;

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isValid) {
      onCreate(validation.normalized);
      onOpenChange(false);
    }
  };

  return (
    <Dialog.Root open={true} onOpenChange={onOpenChange}>
      <Dialog.Content style={{ maxWidth: 400, padding: '20px' }}>
        <Dialog.Title size="3" mb="1">
          Create File
        </Dialog.Title>
        <Dialog.Description size="2" color="gray" mb="4">
          {cleanFolder ? (
            <>
              Enter a new file name in{' '}
              <Text weight="bold" color="gray">
                {cleanFolder}
              </Text>
              :
            </>
          ) : (
            'Enter a new file name:'
          )}
        </Dialog.Description>

        <div ref={containerRef}>
          <form onSubmit={handleSubmit}>
            <TextField.Root
              value={baseName}
              onChange={(e) => {
                setBaseName(e.target.value);
              }}
              placeholder="filename.ti"
              size="2"
              mb="4"
              autoFocus
              onFocus={handleInputFocus}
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
                Create
              </Button>
            </Flex>
          </form>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
}