import { Badge, Flex, SegmentedControl, Text } from '@radix-ui/themes';
import type { StudioTab } from '../../types';
import { useActiveWorkspace, useEvent } from '../../hooks';

interface StudioConsoleTabsProps {
  value: StudioTab;
  onValueChange: (tab: StudioTab) => void;
  problemsCount: number;
  compact?: boolean;
}

export default function StudioConsoleTabs({
  value,
  onValueChange,
  problemsCount,
  compact = false,
}: StudioConsoleTabsProps) {
  const { activeFile } = useActiveWorkspace();
  const { emitEvents, warnings } = useEvent();
  const hasError = Boolean(activeFile?.result?.error);

  return (
    <SegmentedControl.Root
      size="1"
      value={value}
      onValueChange={(v) => onValueChange(v as StudioTab)}
      className="cursor-pointer"
    >
      <SegmentedControl.Item value="result">
        <Flex align="center" gap="1">
          <Text color={hasError ? 'red' : undefined} weight={hasError ? 'medium' : undefined}>
            Result
          </Text>
          {hasError && (
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                backgroundColor: 'var(--red-9)',
                display: 'inline-block',
              }}
            />
          )}
        </Flex>
      </SegmentedControl.Item>

      <SegmentedControl.Item value="events">
        Events {emitEvents.length > 0 && `(${emitEvents.length})`}
      </SegmentedControl.Item>

      <SegmentedControl.Item value="log">
        Log {warnings.length > 0 && `(${warnings.length})`}
      </SegmentedControl.Item>

      <SegmentedControl.Item
        value="problems"
        style={{
          minWidth: compact ? '84px' : '110px',
          justifyContent: 'center',
        }}
      >
        <Flex align="center" gap="1">
          <Text color={problemsCount > 0 ? 'red' : undefined}>
            Problems
          </Text>
          {problemsCount > 0 && (
            <Badge
              size="1"
              color="red"
              variant={value === 'problems' ? 'solid' : 'soft'}
              radius="full"
              style={{ padding: '0 5px', minWidth: 16, justifyContent: 'center' }}
            >
              {problemsCount}
            </Badge>
          )}
        </Flex>
      </SegmentedControl.Item>
    </SegmentedControl.Root>
  );
}