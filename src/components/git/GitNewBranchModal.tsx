import React, { useState } from 'react';
import { Dialog, Flex, Button, TextField, Text } from '@radix-ui/themes';
import { GitBranchIcon } from '../common/icons';

export interface GitNewBranchModalProps {
  onOpenChange: (open: boolean) => void;
  currentBranch: string;
  existingBranches: string[];
  busy: boolean;
  onCreate: (branch: string) => void;
}

export default function GitNewBranchModal({
  onOpenChange,
  currentBranch,
  existingBranches,
  busy,
  onCreate,
}: GitNewBranchModalProps) {
  const [name, setName] = useState('');
  const trimmed = name.trim();
  const hasSpaces = /\s/.test(trimmed);
  const alreadyExists = existingBranches.includes(trimmed);
  const isValid = trimmed.length > 0 && !hasSpaces && !alreadyExists && !busy;

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isValid) return;
    onCreate(trimmed);
    onOpenChange(false);
  };

  return (
    <Dialog.Root open={true} onOpenChange={onOpenChange}>
      <Dialog.Content style={{ maxWidth: 460, padding: '20px' }}>
        <Dialog.Title size="3" mb="1">
          Create New Branch
        </Dialog.Title>
        <Dialog.Description size="2" color="gray" mb="4">
          Creates and checks out a new branch from{' '}
          <Text weight="medium" color="gray">
            {currentBranch}
          </Text>
          .
        </Dialog.Description>

        <form onSubmit={handleSubmit}>
          <TextField.Root
            placeholder="feature/my-changes"
            value={name}
            onChange={(e) => setName(e.target.value)}
            size="2"
            mb={hasSpaces || alreadyExists ? '1' : '4'}
            autoFocus
          >
            <TextField.Slot>
              <GitBranchIcon width="14" height="14" color="var(--gray-10)" />
            </TextField.Slot>
          </TextField.Root>

          {hasSpaces && (
            <Text as="div" size="1" color="red" mb="3">
              Branch name cannot contain spaces.
            </Text>
          )}
          {alreadyExists && (
            <Text as="div" size="1" color="red" mb="3">
              A branch named &ldquo;{trimmed}&rdquo; already exists.
            </Text>
          )}

          <Flex gap="2" justify="end">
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
              Create Branch
            </Button>
          </Flex>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  );
}