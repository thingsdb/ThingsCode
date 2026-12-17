import React, { useState } from 'react';
import { Dialog, Flex, Button, TextField, Text } from '@radix-ui/themes';
import { Link2Icon } from '@radix-ui/react-icons';

export interface GitInitModalProps {
  onOpenChange: (open: boolean) => void;
  busy: boolean;
  onInit: (remoteUrl?: string) => void;
}

export default function GitInitModal({
  onOpenChange,
  busy,
  onInit,
}: GitInitModalProps) {
  const [remoteUrl, setRemoteUrl] = useState('');

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const trimmed = remoteUrl.trim();
    onInit(trimmed || undefined);
    onOpenChange(false);
  };

  return (
    <Dialog.Root open={true} onOpenChange={onOpenChange}>
      <Dialog.Content style={{ maxWidth: 420, padding: '20px' }}>
        <Dialog.Title size="3" mb="1">
          Initialize Git Repository
        </Dialog.Title>
        <Dialog.Description size="2" color="gray" mb="4">
          Initialize a local Git repository for this workspace. You can optionally link a remote
          origin URL now or add one later.
        </Dialog.Description>

        <form onSubmit={handleSubmit}>
          <Text as="div" size="1" weight="medium" color="gray" mb="1">
            Remote URL <Text color="gray" weight="regular">(optional)</Text>
          </Text>
          <TextField.Root
            placeholder="https://github.com/user/repo.git or git@github.com:user/repo.git"
            value={remoteUrl}
            onChange={(e) => setRemoteUrl(e.target.value)}
            size="2"
            mb="4"
            autoFocus
          >
            <TextField.Slot>
              <Link2Icon height="14" width="14" />
            </TextField.Slot>
          </TextField.Root>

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
              disabled={busy}
              style={{ cursor: busy ? 'not-allowed' : 'pointer' }}
            >
              Initialize
            </Button>
          </Flex>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  );
}