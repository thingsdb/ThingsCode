import { useMemo, useState } from 'react';
import { Dialog, Flex, Button, Box, Text, Tooltip, IconButton } from '@radix-ui/themes';
import { CopyIcon, CheckIcon } from '@radix-ui/react-icons';
import type { EmitEvent } from '../../types';
import { CodeEditor } from '../common';
import { useDraggableModal } from '../../hooks';

interface EventArgsModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  eventItem: EmitEvent | null;
}

export default function EventArgsModal({
  isOpen,
  onOpenChange,
  eventItem,
}: EventArgsModalProps) {
  const [copied, setCopied] = useState(false);
  const { style: dragStyle, handleProps, resetPosition } = useDraggableModal();

  const formattedJson = useMemo(() => {
    if (!eventItem?.args) {
      return '[]';
    }
    return JSON.stringify(eventItem.args, null, 2);
  }, [eventItem]);

  const handleCopyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(formattedJson);
      setCopied(true);
      setTimeout(() => { setCopied(false); }, 2000);
    } catch (err) {
      console.error('Failed to copy event arguments payload:', err);
    }
  };

  if (!eventItem) {
    return null;
  }

  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) resetPosition();
        onOpenChange(open);
      }}
    >
      <Dialog.Content
        style={{ maxWidth: 700, padding: '16px', ...dragStyle }}
        onOpenAutoFocus={(event) => { event.preventDefault(); }}
      >
        <Flex justify="between" align="start" mb="1">
          <Box style={{ minWidth: 0, flexGrow: 1 }}>
            <Dialog.Title size="3" mb="0" {...handleProps} style={{ display: 'inline-flex', alignItems: 'center', ...handleProps.style }}>
              Event Emit Arguments
            </Dialog.Title>
            <Dialog.Description size="2" color="gray" mt="1">
              Arguments list emitted by event: <Text weight="bold" color="iris" style={{ fontFamily: 'monospace' }}>"{eventItem.event}"</Text>
            </Dialog.Description>
          </Box>
        </Flex>

        <Box
          mt="3"
          mb="4"
          style={{
            height: '320px',
            border: '1px solid var(--gray-5)',
            borderRadius: 'var(--radius-2)',
            overflow: 'hidden',
            position: 'relative'
          }}
        >
          <Flex
            style={{
              position: 'absolute',
              top: '8px',
              right: '24px', // Clears the inner Monaco slider
              zIndex: 10,
              pointerEvents: 'none'
            }}
          >
            <Tooltip content={copied ? "Copied!" : "Copy arguments JSON to clipboard"}>
              <IconButton
                size="1"
                variant="soft"
                color={copied ? "green" : "gray"}
                highContrast={!copied}
                onClick={() => { void handleCopyToClipboard(); }}
                style={{
                  cursor: 'pointer',
                  boxShadow: 'var(--shadow-2)',
                  pointerEvents: 'auto'
                }}
              >
                {copied ? <CheckIcon width="14" height="14" /> : <CopyIcon width="14" height="14" />}
              </IconButton>
            </Tooltip>
          </Flex>

          <CodeEditor
            language="json"
            value={formattedJson}
            path=".ticode-eventargs.json"
            options={{
              readOnly: true,
              domReadOnly: true,
              fontSize: 12,
              fontFamily: 'monospace',
              minimap: { enabled: false },
              automaticLayout: true,
              lineNumbers: 'off',
              scrollbar: { vertical: 'visible', horizontal: 'visible' },
              tabSize: 2,
            }}
          />
        </Box>

        <Flex gap="3" justify="end">
          <Dialog.Close>
            <Button variant="soft" color="gray" size="2" className="cursor-pointer">
              Close
            </Button>
          </Dialog.Close>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}