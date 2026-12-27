import { useEffect, useRef, useState } from 'react';
import { Box } from '@radix-ui/themes';
import { type Monaco } from '@monaco-editor/react';
import type { editor } from 'monaco-editor';
import { useActiveWorkspace, useActiveWorkspaceId, useLint } from '../../hooks';
import { parseQueryVars, registerThingsDBLanguage } from '../../utils/thingsdb';
import { NoActiveFile } from '../workspace';
import { CodeEditor } from '../common';
import type { EditorJumpTarget, LintProblem } from '../../types';

interface StudioEditorProps {
  onCreateFile: () => void;
  onGitInit: () => void;
  jumpTarget?: EditorJumpTarget | null;
  onJumpComplete?: (nonce: number) => void;
}

export default function StudioEditor({
  onCreateFile,
  onGitInit,
  jumpTarget,
  onJumpComplete,
}: StudioEditorProps) {
  const activeWorkspaceId = useActiveWorkspaceId();
  const {
    isExecuting,
    execCode,
    activeScope,
    activeFile,
    activeContent,
    setActiveContent,
    storeFileContent,
    lintStatus,
  } = useActiveWorkspace();
  const { problems, runLint, clearProblems } = useLint();

  const currentFilename = activeFile?.filename ?? '';
  const fileContent = activeFile?.content ?? '';

  const [localCode, setLocalCode] = useState(fileContent);
  const [prevFilename, setPrevFilename] = useState(currentFilename);

  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<Monaco | null>(null);

  const executionContextRef = useRef({
    filename: currentFilename,
    activeScope,
    queryVars: activeFile?.queryVars
  });

  if (currentFilename !== prevFilename) {
    const fileLeaving = prevFilename;
    const codeToSave = localCode;

    if (fileLeaving && fileLeaving !== 'unknown') {
      queueMicrotask(() => {
        console.log(`[Tab Switch Save] Safely deferred force-saving edits for ${fileLeaving}...`);
        void storeFileContent(fileLeaving, codeToSave);
      });
    }

    setPrevFilename(currentFilename);
    setLocalCode(fileContent);
  }

  useEffect(() => {
    if (!lintStatus.enabled || !activeWorkspaceId || !activeScope || !currentFilename) {
      clearProblems();
      return;
    }

    void runLint({
      id: activeWorkspaceId,
      scope: activeScope,
      file: currentFilename,
      code: localCode,
      live: lintStatus.live,
      force: false,
      vars: parseQueryVars(activeFile?.queryVars ?? null),
    });
  }, [
    activeWorkspaceId,
    activeScope,
    activeFile,
    currentFilename,
    localCode,
    lintStatus.enabled,
    lintStatus.live,
    runLint,
    clearProblems,
  ]);

  // Sync execution parameters for Monaco keyboard hotkeys
  useEffect(() => {
    executionContextRef.current = {
      filename: currentFilename,
      activeScope,
      queryVars: activeFile?.queryVars
    };
  }, [currentFilename, activeScope, activeFile?.queryVars]);

  useEffect(() => {
    if (!jumpTarget) return;
    if (jumpTarget.file !== currentFilename) return;

    const editorInstance = editorRef.current;
    if (!editorInstance) return;

    const model = editorInstance.getModel();
    const maxLine = model ? model.getLineCount() : Math.max(1, jumpTarget.line);
    const lineNumber = Math.min(Math.max(1, jumpTarget.line), maxLine);
    const maxCol = model ? model.getLineMaxColumn(lineNumber) : Math.max(1, jumpTarget.column);
    const column = Math.min(Math.max(1, jumpTarget.column), maxCol);

    const pos = { lineNumber, column };
    editorInstance.revealPositionInCenter(pos);
    editorInstance.setPosition(pos);
    editorInstance.focus();

    onJumpComplete?.(jumpTarget.nonce);
  }, [jumpTarget, currentFilename, onJumpComplete]);

  useEffect(() => {
    if (!currentFilename) return;

    if (localCode !== activeContent) {
      setActiveContent(localCode);
    }

    const timer = setTimeout(async () => {
      if (fileContent !== localCode) {
        console.log(`[Debounce] Auto-saving changes for ${currentFilename}...`);
        try {
          await storeFileContent(currentFilename, localCode);
        } catch (err: unknown) {
          console.error("Failed to auto-save file chunk:", err);
        }
      }
    }, 2000);

    return () => {
      clearTimeout(timer);
    };
  }, [localCode, fileContent, activeContent, currentFilename, setActiveContent, storeFileContent]);

  useEffect(() => {
    const editorInstance = editorRef.current;
    const monaco = monacoRef.current;
    if (!editorInstance || !monaco) return;

    const model = editorInstance.getModel();
    if (!model) return;

    const severityMap: Record<LintProblem['severity'], number> = {
      error: monaco.MarkerSeverity.Error,
      warning: monaco.MarkerSeverity.Warning,
      info: monaco.MarkerSeverity.Info,
    };

    const markers: editor.IMarkerData[] = problems
      .filter((p) => !p.file || p.file === currentFilename)
      .map((p) => {
        const line = Math.max(1, p.line);
        const col = Math.max(1, p.column);
        const word = model.getWordAtPosition({ lineNumber: line, column: col });

        return {
          severity: severityMap[p.severity] ?? monaco.MarkerSeverity.Warning,
          message: p.rule ? `${p.message} [${p.rule}]` : p.message,
          startLineNumber: line,
          startColumn: word ? word.startColumn : col,
          endLineNumber: line,
          // Underline the whole word if available, otherwise the rest of the token/char
          endColumn: word ? word.endColumn : col + 1,
          source: 'ThingsLint',
        };
      }
      );

    monaco.editor.setModelMarkers(model, 'thingslint', markers);
  }, [problems, currentFilename]);

  if (!activeFile || !activeScope) {
    return <NoActiveFile onCreateFile={onCreateFile} onGitInit={onGitInit} />;
  }

  const handleEditorWillMount = (monaco: Monaco) => {
    registerThingsDBLanguage(monaco);
  };

  const handleEditorDidMount = (
    editorInstance: editor.IStandaloneCodeEditor,
    monaco: Monaco
  ) => {
    editorRef.current = editorInstance;
    monacoRef.current = monaco;

    editorInstance.addAction({
      id: 'thingsdb-execute-query',
      label: 'Execute ThingsDB Query',
      keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode?.Enter],
      precondition: 'editorTextFocus',
      run: () => {
        const currentCode = editorInstance.getValue();
        const { filename: freshFilename, activeScope: freshScope, queryVars: freshVars } = executionContextRef.current;

        if (freshFilename && freshFilename.endsWith('.ti') && freshScope !== null) {
          void execCode(freshFilename, freshScope, currentCode, freshVars ?? null);
        }
      }
    });

    editorInstance.addAction({
      id: 'thingsdb-export-file',
      label: 'Export Query File',
      keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS],
      precondition: 'editorTextFocus',
      run: () => {
        const currentCode = editorInstance.getValue();
        const { filename } = executionContextRef.current;

        const exportName = filename || 'query-export.ti';

        try {
          const blob = new Blob([currentCode], { type: 'text/plain;charset=utf-8' });
          const downloadUrl = URL.createObjectURL(blob);
          const link = document.createElement('a');

          link.href = downloadUrl;
          link.download = exportName;

          document.body.appendChild(link);
          link.click();

          document.body.removeChild(link);
          URL.revokeObjectURL(downloadUrl);

          console.log(`[Export Complete] downloaded file: "${exportName}"`);
        } catch (err) {
          console.error('Failed to download:', err);
        }
      }
    });
  };

  return (
    <Box
      style={{
        height: "100%",
        backgroundColor: 'var(--gray-surface)',
        borderBottom: '1px solid var(--gray-4)',
        position: 'relative',
        opacity: isExecuting ? '50%' : '100%',
        transition: 'opacity 0.2s ease',
      }}
    >
      <CodeEditor
        path={currentFilename}
        value={localCode}
        onChange={(val) => { setLocalCode(val ?? ''); }}
        beforeMount={handleEditorWillMount}
        onMount={handleEditorDidMount}
        options={{
          readOnly: isExecuting,
          fontSize: 13,
          fontFamily: 'monospace',
          minimap: { enabled: true },
          automaticLayout: true,
          scrollbar: { vertical: 'visible', horizontal: 'visible' },
          padding: { top: 12 },
          lineNumbers: 'on',
          tabSize: 4,
        }}
      />
    </Box>
  );
}