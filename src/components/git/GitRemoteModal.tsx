import React, { useState } from 'react';
import { Dialog, Flex, Button, TextField, Text } from '@radix-ui/themes';
import { Link2Icon } from '@radix-ui/react-icons';

export interface GitRemoteModalProps {
  onOpenChange: (open: boolean) => void;
  currentRemoteUrl: string;
  busy: boolean;
  onSave: (remoteUrl: string) => void;
}

export default function GitRemoteModal({
  onOpenChange,
  currentRemoteUrl,
  busy,
  onSave,
}: GitRemoteModalProps) {
  const [url, setUrl] = useState(currentRemoteUrl);
  const trimmed = url.trim();
  const isEditing = Boolean(currentRemoteUrl);
  const hasChanged = trimmed !== currentRemoteUrl;
  const canSave = hasChanged && !busy;

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canSave) return;
    onSave(trimmed);
    onOpenChange(false);
  };

  return (
    <Dialog.Root open={true} onOpenChange={onOpenChange}>
      <Dialog.Content style={{ maxWidth: 460, padding: '20px' }}>
        <Dialog.Title size="3" mb="1">
          {isEditing ? 'Edit Remote Repository' : 'Set Remote Repository'}
        </Dialog.Title>
        <Dialog.Description size="2" color="gray" mb="4">
          {isEditing
            ? 'Update the origin remote URL, or leave it blank to remove it.'
            : 'Add an origin remote URL so you can push and pull changes.'}
        </Dialog.Description>

        <form onSubmit={handleSubmit}>
          <TextField.Root
            placeholder="git@github.com:user/repo.git or https://..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            size="2"
            mb="4"
            autoFocus
          >
            <TextField.Slot>
              <Link2Icon width="14" height="14" color="var(--gray-10)" />
            </TextField.Slot>
          </TextField.Root>

          {isEditing && !trimmed && (
            <Text as="div" size="1" color="amber" mb="3">
              Saving an empty URL will remove the origin remote.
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
              color={isEditing && !trimmed ? 'red' : 'iris'}
              disabled={!canSave}
              style={{ cursor: canSave ? 'pointer' : 'not-allowed' }}
            >
              {isEditing && !trimmed ? 'Remove Remote' : 'Save Remote'}
            </Button>
          </Flex>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  );
}