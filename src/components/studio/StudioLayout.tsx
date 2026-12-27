import { useEffect, useRef, useState } from 'react';
import { Box, Flex } from '@radix-ui/themes';
import { Group, Panel, Separator, useDefaultLayout, type Layout } from 'react-resizable-panels';
import { type PanelImperativeHandle, type LayoutChangedMeta } from 'react-resizable-panels';
import type { StudioTab, EditorJumpTarget } from '../../types';
import { DataLensView } from '../data-lens';
import { useActiveWorkspace, useLint } from '../../hooks';
import { StudioProblemsView, StudioEventView, StudioTopBar, StudioLeftPanel, StudioEditor, StudioConsoleHeader, StudioResultView, StudioLogView, StudioRightPanel, StudioConsolePaneHeader } from '.';


const CONSOLE_SPLIT_TAB_KEY = 'ticode-console-split-tab';
const VALID_CONSOLE_TABS: StudioTab[] = ['result', 'events', 'problems', 'log'];

function readStoredSplitTab(): StudioTab | null {
  try {
    const raw = localStorage.getItem(CONSOLE_SPLIT_TAB_KEY);
    if (!raw) return null;
    return VALID_CONSOLE_TABS.includes(raw as StudioTab) ? (raw as StudioTab) : null;
  } catch {
    return null;
  }
}


export default function StudioLayout() {
  const { activeLensContext } = useActiveWorkspace();
  const editorPanelRef = useRef<PanelImperativeHandle>(null);
  const [consoleTab, setConsoleTab] = useState<StudioTab>('result');
  const [secondaryConsoleTab, setSecondaryConsoleTab] = useState<StudioTab | null>(() =>
    readStoredSplitTab()
  );
  const [cachedEditorSize, setCachedEditorSize] = useState<number | null>(null);
  const [isConsoleMaximized, setIsConsoleMaximized] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isGitInitOpen, setIsGitInitOpen] = useState(false);
  const [editorJump, setEditorJump] = useState<EditorJumpTarget | null>(null);

  const { problems } = useLint();

  useEffect(() => {
    try {
      if (secondaryConsoleTab === null) {
        localStorage.removeItem(CONSOLE_SPLIT_TAB_KEY);
      } else {
        localStorage.setItem(CONSOLE_SPLIT_TAB_KEY, secondaryConsoleTab);
      }
    } catch {
      // ignore storage quota / privacy errors
    }
  }, [secondaryConsoleTab]);

  const horizontalLayout = useDefaultLayout({
    id: "ticode-main-horizontal-layout",
    storage: localStorage,
  });

  const verticalLayout = useDefaultLayout({
    id: "ticode-center-vertical-split",
    storage: localStorage,
  });

  const [currentLayout, setCurrentLayout] = useState<Layout>(verticalLayout.defaultLayout ?? ([] as unknown as Layout));

  const handleLayoutChange = (layout: Layout, meta: LayoutChangedMeta<Layout>) => {
    setCurrentLayout(layout);

    verticalLayout.onLayoutChanged(layout, meta);

    const editorSize = layout['editor-canvas-panel'] ?? 0;

    if (editorSize > 10 && isConsoleMaximized) {
      setIsConsoleMaximized(false);
    }
  };

  const handleToggleConsoleMaximize = () => {
    const editorPanel = editorPanelRef.current;
    if (!editorPanel) return;

    if (isConsoleMaximized) {
      // RESTORE_SIZE
      const restoreSize = cachedEditorSize ?? 60;
      editorPanel.resize(`${restoreSize}%`);
      setIsConsoleMaximized(false);
    } else {
      // MAXIMIZE
      setCachedEditorSize(currentLayout['editor-canvas-panel']);
      editorPanel.collapse();
      setIsConsoleMaximized(true);
    }
  };

  const editorPercentage = Array.isArray(currentLayout)
    ? currentLayout[0] ?? 0
    : (currentLayout as Record<string, number>)['editor-canvas-panel'] ?? 0;

  const showMaximizeButton = editorPercentage >= 25 || isConsoleMaximized;


  const consoleSplitLayout = useDefaultLayout({
    id: "ticode-console-split-layout",
    storage: localStorage,
  });

  const handleToggleConsoleSplit = () => {
    setSecondaryConsoleTab((prev) =>
      prev === null ? (consoleTab === 'problems' ? 'result' : 'problems') : null
    );
  };

  const renderConsoleTab = (tab: StudioTab) => {
    switch (tab) {
    case 'result':
      return <StudioResultView />;
    case 'events':
      return <StudioEventView />;
    case 'problems':
      return (
        <StudioProblemsView
          onJumpToFile={(p) => setEditorJump({
            file: p.file,
            line: p.line,
            column: p.column,
            nonce: Date.now()
          })}
        />
      );
    default:
      return <StudioLogView />;
    }
  };

  return (
    <Flex
      direction="column"
      style={{
        height: '100vh',
        width: '100vw',
        overflow: 'hidden'
      }}
    >
      <StudioTopBar />
      <Flex style={{ flexGrow: 1, height: 'calc(100vh - 40px)' }}>
        <Group
          orientation="horizontal"
          defaultLayout={horizontalLayout.defaultLayout}
          onLayoutChanged={horizontalLayout.onLayoutChanged}
        >
          <Panel id="explorer-panel" defaultSize={200} minSize={200} maxSize={400}>
            <StudioLeftPanel
              isCreateOpen={isCreateOpen}
              setIsCreateOpen={setIsCreateOpen}
              isGitInitOpen={isGitInitOpen}
              setIsGitInitOpen={setIsGitInitOpen}
            />
          </Panel>

          <Separator className="resize-handle" />

          <Panel id="workspace-center-panel" minSize={300}>
            {activeLensContext ? (
              <DataLensView />
            ) : (
              <Group
                orientation="vertical"
                defaultLayout={verticalLayout.defaultLayout}
                onLayoutChanged={handleLayoutChange}
              >
                <Panel
                  id="editor-canvas-panel"
                  panelRef={editorPanelRef}
                  defaultSize={400}
                  collapsible={true}
                >
                  <StudioEditor
                    onCreateFile={() => { setIsCreateOpen(true); }}
                    onGitInit={() => setIsGitInitOpen(true)}
                    jumpTarget={editorJump}
                    onJumpComplete={(nonce) => setEditorJump((prev) => (prev?.nonce === nonce ? null : prev))}
                  />
                </Panel>

                <Separator className="vertical-handle" style={{ width: '100%' }}>
                  <StudioConsoleHeader
                    consoleTab={consoleTab}
                    setConsoleTab={setConsoleTab}
                    isSplit={secondaryConsoleTab !== null}
                    onToggleSplit={handleToggleConsoleSplit}
                    showExpandButton={showMaximizeButton}
                    isMaximized={isConsoleMaximized}
                    onToggleMaximize={handleToggleConsoleMaximize}
                    problemsCount={problems.length}
                  />
                </Separator>

                <Panel id="ouput-panel" defaultSize={200} minSize={10}>
                  <Box
                    style={{
                      width: '100%',
                      height: '100%',
                      backgroundColor: 'var(--gray-surface)',
                      borderTop: '1px solid var(--gray-4)',
                    }}
                    p="0"
                  >
                    {secondaryConsoleTab === null ? (
                      renderConsoleTab(consoleTab)
                    ) : (
                      <Group
                        orientation="horizontal"
                        defaultLayout={consoleSplitLayout.defaultLayout}
                        onLayoutChanged={consoleSplitLayout.onLayoutChanged}
                      >
                        <Panel id="console-left-panel" defaultSize={50} minSize={20}>
                          <Flex direction="column" height="100%">
                            <StudioConsolePaneHeader
                              activeTab={consoleTab}
                              onChangeTab={setConsoleTab}
                              problemsCount={problems.length}
                            />
                            <Box style={{ flexGrow: 1, minHeight: 0 }}>
                              {renderConsoleTab(consoleTab)}
                            </Box>
                          </Flex>
                        </Panel>

                        <Separator className="resize-handle" />

                        <Panel id="console-right-panel" defaultSize={50} minSize={20}>
                          <Flex direction="column" height="100%">
                            <StudioConsolePaneHeader
                              activeTab={secondaryConsoleTab}
                              onChangeTab={setSecondaryConsoleTab}
                              problemsCount={problems.length}
                              onClose={() => setSecondaryConsoleTab(null)}
                            />
                            <Box style={{ flexGrow: 1, minHeight: 0 }}>
                              {renderConsoleTab(secondaryConsoleTab)}
                            </Box>
                          </Flex>
                        </Panel>
                      </Group>
                    )}
                  </Box>
                </Panel>
              </Group>
            )}
          </Panel>

          <Separator className="resize-handle" />

          <Panel id="context-actions-panel" defaultSize={280} minSize={280} maxSize={460}>
            <StudioRightPanel />
          </Panel>
        </Group>

        <style>{`
          .resize-handle {
            width: 2px;
            background-color: var(--gray-4);
            cursor: col-resize;
            transition: background-color 0.15s ease;
            position: relative;
            z-index: 100;
          }
          .resize-handle:hover,
          .resize-handle[data-resize-handle-state="drag"] {
            background-color: var(--accent-9);
          }
          [data-panel-group-direction="vertical"] > [data-panel-resize-handle] {
            height: auto !important;
            background-color: transparent !important;
          }
          [data-panel-resize-handle-id] button,
          [data-panel-resize-handle-id] [role="button"],
          [data-resize-handle-state] button,
          .vertical-handle button {
              cursor: pointer !important;
          }
          [data-panel-resize-handle-id] button *,
          [data-resize-handle-state] button *,
          .vertical-handle button * {
              cursor: pointer !important;
          }
          [data-panel-resize-handle-id] .action-tabs-container,
          .vertical-handle .action-tabs-container {
              cursor: default !important;
          }
          body:has([data-resize-handle-state="drag"]) * {
            user-select: none !important;
          }
          body:has([data-resize-handle-state="drag"]) iframe,
          body:has([data-resize-handle-state="drag"]) .monaco-editor {
            pointer-events: none !important;
          }
        `}</style>
      </Flex>
    </Flex>
  );
}