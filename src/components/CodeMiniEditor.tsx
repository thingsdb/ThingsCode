import { Box } from '@radix-ui/themes';
import CodeEditor from './CodeEditor';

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
      <CodeEditor
        path={path}
        language={language}
        value={value}
        onChange={onChange}
        options={{
          readOnly,
          lineNumbers: 'off',
          lineNumbersMinChars: 2,
          glyphMargin: false,
          folding: language === 'json',
          scrollbar: { vertical: 'auto', horizontal: 'auto' },
          padding: { top: 4, bottom: 4 },
        }}
      />
    </Box>
  );
}