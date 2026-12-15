import { Callout, Flex, ScrollArea, Text } from '@radix-ui/themes';
import { ExclamationTriangleIcon } from '@radix-ui/react-icons';

export interface ModuleErrorBlockProps {
  label: string;
  message: string;
}

export default function ModuleErrorBlock({ label, message }: ModuleErrorBlockProps) {
  const isMultiLine = message.includes('\n');

  return (
    <Flex
      direction="column"
      gap="1"
      style={{
        flexGrow: isMultiLine ? 1 : 0,
        flexShrink: 0,
        minHeight: 0,
      }}
    >
      <Text size="1" weight="bold" color="gray">
        {label}
      </Text>

      {isMultiLine ? (
        <ScrollArea
          type="auto"
          style={{
            flexGrow: 1,
            border: '1px solid var(--red-4)',
            backgroundColor: 'var(--red-1)',
            borderRadius: 'var(--radius-3)',
            padding: '10px',
          }}
        >
          <Text
            size="1"
            style={{
              fontFamily: 'monospace',
              color: 'var(--red-11)',
              whiteSpace: 'pre-wrap',
              lineHeight: 1.4,
            }}
          >
            {message}
          </Text>
        </ScrollArea>
      ) : (
        <Callout.Root color="red" size="1">
          <Callout.Icon>
            <ExclamationTriangleIcon />
          </Callout.Icon>
          <Callout.Text style={{ fontFamily: 'monospace' }}>{message}</Callout.Text>
        </Callout.Root>
      )}
    </Flex>
  );
}