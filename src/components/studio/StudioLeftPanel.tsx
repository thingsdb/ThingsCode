import { Flex } from '@radix-ui/themes';
import WorkspaceFilesPanel from './WorkspaceFilesPanel';
import DataLensesPanel from './DataLensesPanel';

interface StudioLeftPanelProps {
  isCreateOpen: boolean;
  setIsCreateOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export default function StudioLeftPanel({ isCreateOpen, setIsCreateOpen }: StudioLeftPanelProps) {
  return (
    <Flex
      direction="column"
      style={{
        width: 'auto',
        backgroundColor: 'var(--gray-1)',
        height: '100%',
        overflow: 'hidden',
      }}
    >
      <WorkspaceFilesPanel
        isCreateOpen={isCreateOpen}
        setIsCreateOpen={setIsCreateOpen}
      />

      <DataLensesPanel />

      <style>{`
        .file-action-buttons {
          opacity: 0;
          transition: opacity 0.2s ease-in-out;
        }
        .file-explorer-row:hover .file-action-buttons {
          opacity: 1;
        }
        .rt-ScrollAreaViewport > div {
          width: 100% !important;
          max-width: 100% !important;
          overflow-x: hidden !important;
        }
      `}</style>
    </Flex>
  );
}