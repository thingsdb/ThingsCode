import React, { useState } from 'react';
import {
  Dialog,
  Flex,
  Button,
  TextArea,
  Text,
  Box,
  ScrollArea,
  Badge,
  Checkbox,
} from '@radix-ui/themes';
import type { GitFileStatus } from '../../types';

export interface GitCommitModalProps {
  onOpenChange: (open: boolean) => void;
  files: GitFileStatus[];
  hasRemote: boolean;
  busy: boolean;
  onCommit: (message: string, files: string[], pushAfter: boolean) => void;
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
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(files.map((f) => f.path))
  );

  const trimmed = message.trim();
  const isValid = trimmed.length > 0 && selected.size > 0 && !busy;

  const allSelected = files.length > 0 && selected.size === files.length;
  const someSelected = selected.size > 0 && selected.size < files.length;

  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(files.map((f) => f.path)));
  };

  const toggleFile = (path: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const submitCommit = (pushAfter: boolean) => {
    if (!isValid) return;
    onCommit(trimmed, Array.from(selected), pushAfter);
    onOpenChange(false);
  };

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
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
          {selected.size} of {files.length} changed file{files.length === 1 ? '' : 's'} will be staged and committed:
        </Dialog.Description>

        <Box
          mb="4"
          style={{
            border: '1px solid var(--gray-4)',
            borderRadius: 'var(--radius-2)',
            backgroundColor: 'var(--gray-2)',
            overflow: 'hidden',
          }}
        >
          {/* Select All / None Header */}
          <Flex
            align="center"
            justify="between"
            px="2"
            py="1"
            style={{
              borderBottom: '1px solid var(--gray-4)',
              backgroundColor: 'var(--gray-3)',
            }}
          >
            <Text as="label" size="1" color="gray" style={{ cursor: 'pointer' }}>
              <Flex align="center" gap="2">
                <Checkbox
                  size="1"
                  checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                  onCheckedChange={toggleAll}
                />
                {allSelected ? 'Deselect all' : 'Select all'}
              </Flex>
            </Text>
            <Text size="1" color="gray">
              {selected.size} / {files.length}
            </Text>
          </Flex>

          <ScrollArea type="auto" style={{ maxHeight: '160px' }}>
            <Flex direction="column" p="2" gap="1">
              {files.map((file) => {
                const badge = getStatusBadge(file.status);
                const isChecked = selected.has(file.path);
                return (
                  <Flex
                    key={file.path}
                    asChild
                    align="center"
                    justify="between"
                    gap="2"
                    style={{ cursor: 'pointer' }}
                  >
                    <label>
                      <Flex align="center" gap="2" style={{ minWidth: 0 }}>
                        <Checkbox
                          size="1"
                          checked={isChecked}
                          onCheckedChange={() => toggleFile(file.path)}
                        />
                        <Text
                          size="1"
                          color={isChecked ? undefined : 'gray'}
                          style={{
                            fontFamily: 'var(--code-font-family)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {file.path}
                        </Text>
                      </Flex>
                      <Badge
                        size="1"
                        color={isChecked ? badge.color : 'gray'}
                        variant="soft"
                        style={{ flexShrink: 0 }}
                      >
                        {badge.label}
                      </Badge>
                    </label>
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