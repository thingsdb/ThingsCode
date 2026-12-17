import React, { useState } from 'react';
import { Dialog, Flex, Button, TextArea, Text, Box, ScrollArea, Badge } from '@radix-ui/themes';
import type { GitFileStatus } from '../../types';

export interface GitCommitModalProps {
  onOpenChange: (open: boolean) => void;
  files: GitFileStatus[];
  hasRemote: boolean;
  busy: boolean;
  onCommit: (message: string, pushAfter: boolean) => void;
}

function getStatusBadge(status: string): { label: string; color: 'amber' | 'green' | 'red' | 'blue' | 'gray' } {
  if (status === '??' || status.includes('A')) {
    return { label: status === '??' ? 'U' : 'A', color: 'green' };
  }
  if (status.includes('D')) {
    return { label: 'D', color: 'red' };
  }
  if (status.includes('R')) {
    return { label: 'R', color: 'blue' };
  }
  if (status.includes('M')) {
    return { label: 'M', color: 'amber' };
  }
  return { label: status || '?', color: 'gray' };
}

export default function GitCommitModal({
  onOpenChange,
  files,
  hasRemote,
  busy,
  onCommit,
}: GitCommitModalProps) {
  const [message, setMessage] = useState('');
  const trimmed = message.trim();
  const isValid = trimmed.length > 0 && files.length > 0 && !busy;

  const submitCommit = (pushAfter: boolean) => {
    if (!isValid) return;
    onCommit(trimmed, pushAfter);
    onOpenChange(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitCommit(false);
  };

  return (
    <Dialog.Root open={true} onOpenChange={onOpenChange}>
      <Dialog.Content style={{ maxWidth: 460, padding: '20px' }}>
        <Dialog.Title size="3" mb="1">
          Commit Changes
        </Dialog.Title>
        <Dialog.Description size="2" color="gray" mb="3">
          {files.length} changed file{files.length === 1 ? '' : 's'} will be staged and committed:
        </Dialog.Description>

        <Box
          mb="4"
          style={{
            border: '1px solid var(--gray-4)',
            borderRadius: 'var(--radius-2)',
            backgroundColor: 'var(--gray-2)',
            maxHeight: '160px',
            overflow: 'hidden',
          }}
        >
          <ScrollArea type="auto" style={{ maxHeight: '160px' }}>
            <Flex direction="column" p="2" gap="1">
              {files.map((file) => {
                const badge = getStatusBadge(file.status);
                return (
                  <Flex key={file.path} align="center" justify="between" gap="2">
                    <Text
                      size="1"
                      style={{
                        fontFamily: 'var(--code-font-family)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {file.path}
                    </Text>
                    <Badge size="1" color={badge.color} variant="soft" style={{ flexShrink: 0 }}>
                      {badge.label}
                    </Badge>
                  </Flex>
                );
              })}
            </Flex>
          </ScrollArea>
        </Box>

        <form onSubmit={handleSubmit}>
          <TextArea
            placeholder="Commit message..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            mb="4"
            autoFocus
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && isValid) {
                e.preventDefault();
                submitCommit(false);
              }
            }}
          />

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
              variant={hasRemote ? 'soft' : 'solid'}
              disabled={!isValid}
              style={{ cursor: isValid ? 'pointer' : 'not-allowed' }}
            >
              Commit
            </Button>
            {hasRemote && (
              <Button
                type="button"
                size="2"
                color="iris"
                disabled={!isValid}
                onClick={() => submitCommit(true)}
                style={{ cursor: isValid ? 'pointer' : 'not-allowed' }}
              >
                Commit &amp; Push
              </Button>
            )}
          </Flex>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  );
}