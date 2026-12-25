import { Cross2Icon } from '@radix-ui/react-icons';
import { Flex, IconButton } from '@radix-ui/themes';
import type { StudioTab } from '../../types';
import { StudioConsoleTabs } from '.';

interface StudioConsolePaneHeaderProps {
  activeTab: StudioTab;
  onChangeTab: (tab: StudioTab) => void;
  problemsCount: number;
  onClose?: () => void;
}

export default function StudioConsolePaneHeader({
  activeTab,
  onChangeTab,
  problemsCount,
  onClose,
}: StudioConsolePaneHeaderProps) {

  return (
    <Flex
      px="2"
      align="center"
      justify="between"
      style={{
        height: 32,
        flexShrink: 0,
        backgroundColor: 'var(--gray-2)',
        borderBottom: '1px solid var(--gray-4)',
      }}
    >
      <StudioConsoleTabs
        value={activeTab}
        onValueChange={onChangeTab}
        problemsCount={problemsCount}
        compact
      />

      {onClose && (
        <IconButton
          size="1"
          variant="ghost"
          color="gray"
          onClick={onClose}
          title="Close split pane"
          style={{ cursor: 'pointer' }}
        >
          <Cross2Icon width="12" height="12" />
        </IconButton>
      )}
    </Flex>
  );
}