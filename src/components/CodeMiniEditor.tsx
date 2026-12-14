import { Box } from '@radix-ui/themes';
import Editor from '@monaco-editor/react';
import { useTheme } from '../hooks';

export interface CodeMiniEditorProps {
  path: string;
  value: string;
  onChange?: (value: string) => void;
  language?: 'thingsdb' | 'json';
  height?: string;
  readOnly?: boolean;
}

export default function CodeMiniEditor({
  path,
  value,
  onChange,
  language = 'thingsdb',
  height = '90px',
  readOnly = false,
}: CodeMiniEditorProps) {
  const { appearance } = useTheme();

  return (
    <Box
      style={{
        height,
        width: '100%',
        position: 'relative',
        border: '1px solid var(--gray-5)',
        borderRadius: 'var(--radius-2)',
        overflow: 'hidden',
      }}
    >
      <Editor
        height="100%"
        width="100%"
        theme={appearance === 'dark' ? 'ticode-dark' : 'ticode-light'}
        language={language}
        path={path}
        value={value}
        onChange={(val) => onChange?.(val ?? '')}
        options={{
          readOnly,
          fontSize: 12,
          fontFamily: 'monospace',
          minimap: { enabled: false },
          automaticLayout: true,
          lineNumbers: 'off',
          lineNumbersMinChars: 2,
          glyphMargin: false,
          folding: language === 'json',
          scrollBeyondLastLine: false,
          scrollbar: { vertical: 'auto', horizontal: 'auto' },
          tabSize: language === 'json' ? 2 : 4,
          padding: { top: 4, bottom: 4 },
        }}
      />
    </Box>
  );
}