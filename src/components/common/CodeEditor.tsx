import { useEffect, useRef } from 'react';
import Editor, { type EditorProps, type OnMount } from '@monaco-editor/react';
import type { editor } from 'monaco-editor';
import { useTheme } from '../../hooks';

export interface CodeEditorProps
  extends Omit<EditorProps, 'theme' | 'value' | 'defaultValue' | 'onChange'> {
  value: string;
  onChange?: (value: string) => void;
  /** Optional ref so parent toolbars (Format, Insert, etc.) can access the editor instance */
  editorInstanceRef?: React.MutableRefObject<editor.IStandaloneCodeEditor | null>;
}

export default function CodeEditor({
  value,
  onChange,
  onMount,
  editorInstanceRef,
  options,
  language = 'thingsdb',
  ...rest
}: CodeEditorProps) {
  const { appearance } = useTheme();
  const internalRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const lastEmittedRef = useRef<string>(value);
  const isReadOnly = Boolean(options?.readOnly);

  useEffect(() => {
    const ed = internalRef.current;
    if (!ed) return;

    // Never overwrite the buffer while the user is actively typing
    if (!isReadOnly && ed.hasTextFocus()) {
      lastEmittedRef.current = value;
      return;
    }

    if (value === lastEmittedRef.current) return;

    if (ed.getValue() === value) {
      lastEmittedRef.current = value;
      return;
    }

    const selections = ed.getSelections();
    ed.setValue(value);
    lastEmittedRef.current = value;
    if (!isReadOnly && selections) {
      ed.setSelections(selections);
    }
  }, [value, isReadOnly]);

  const handleMount: OnMount = (ed, monacoInstance) => {
    internalRef.current = ed;
    lastEmittedRef.current = ed.getValue();
    if (editorInstanceRef) {
      editorInstanceRef.current = ed;
    }
    onMount?.(ed, monacoInstance);
  };

  return (
    <Editor
      height="100%"
      width="100%"
      theme={appearance === 'dark' ? 'ticode-dark' : 'ticode-light'}
      language={language}
      defaultValue={value}
      onMount={handleMount}
      onChange={(val) => {
        const next = val ?? '';
        lastEmittedRef.current = next;
        onChange?.(next);
      }}
      options={{
        fontSize: 12,
        fontFamily: 'monospace',
        minimap: { enabled: false },
        automaticLayout: true,
        scrollBeyondLastLine: false,
        tabSize: language === 'json' ? 2 : 4,
        ...options,
      }}
      {...rest}
    />
  );
}