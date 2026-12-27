import {
  ChevronUpIcon,
  ColumnsIcon,
  DragHandleHorizontalIcon,
} from "@radix-ui/react-icons";
import {
  Button,
  ChevronDownIcon,
  Flex,
  IconButton,
  Tooltip,
} from "@radix-ui/themes";
import type { StudioTab } from "../../types";
import { StudioConsoleTabs } from ".";
import { SpliConsoleIcon } from "../common/icons";


interface StudioConsoleHeaderProps {
  consoleTab: StudioTab;
  setConsoleTab: (tab: StudioTab) => void;
  isSplit: boolean;
  onToggleSplit: () => void;
  showExpandButton: boolean;
  isMaximized: boolean;
  onToggleMaximize: () => void;
  problemsCount: number;
}

export default function StudioConsoleHeader({
  consoleTab,
  setConsoleTab,
  isSplit,
  onToggleSplit,
  showExpandButton,
  isMaximized,
  onToggleMaximize,
  problemsCount,
}: StudioConsoleHeaderProps) {

  return (
    <Flex
      px="2"
      align="center"
      justify="between"
      style={{
        height: isSplit ? 24 : 32,
        backgroundColor: 'var(--gray-2)',
        borderBottom: '1px solid var(--gray-4)',
        userSelect: 'none',
        position: 'relative',
      }}
    >
      <div
        className="action-tabs-container"
        style={{ display: 'flex', alignItems: 'center', zIndex: 1 }}
      >
        {!isSplit && (
          <StudioConsoleTabs
            value={consoleTab}
            onValueChange={setConsoleTab}
            problemsCount={problemsCount}
          />
        )}
      </div>

      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          color: 'var(--gray-8)',
          pointerEvents: 'none',
        }}
      >
        <DragHandleHorizontalIcon width="20" height="20" />
      </div>

      <Flex align="center" gap="2" style={{ zIndex: 1 }}>
        <Tooltip content={isSplit ? "Close split view" : "Split console panel"}>
          <IconButton
            size="1"
            variant={isSplit ? "soft" : "ghost"}
            color={isSplit ? "iris" : "gray"}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSplit();
            }}
            style={{ cursor: 'pointer' }}
          >
            <SpliConsoleIcon />
          </IconButton>
        </Tooltip>

        {showExpandButton && (
          <Button
            size="1"
            variant="ghost"
            color="gray"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMaximize();
            }}
            title={isMaximized ? "Restore Editor Panel Size" : "Maximize Console View"}
            style={{ cursor: 'pointer', display: 'flex', alignItems: 'center' }}
          >
            {isMaximized ? (
              <ChevronDownIcon width="14" height="14" />
            ) : (
              <ChevronUpIcon width="14" height="14" />
            )}
          </Button>
        )}
      </Flex>
    </Flex>
  );
}