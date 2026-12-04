import { Fragment, useMemo, useState } from 'react';
import hljs from '../../utils/hljs';
import { Box, Button, Card, Flex, Text } from '@radix-ui/themes';
import { CheckIcon, CopyIcon, PlusIcon } from '@radix-ui/react-icons';

interface CopilotMarkdownAnswerProps {
  markdown: string;
  onInsertCode?: (code: string) => void;
}

interface CodeBlockProps {
  language: string;
  code: string;
  onInsertCode?: (code: string) => void;
}

function CodeBlock({ language, code, onInsertCode }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const highlightedHtml = useMemo(() => {
    const targetLang = language && hljs.getLanguage(language) ? language : 'thingsdb';
    if (hljs.getLanguage(targetLang)) {
      return hljs.highlight(code, { language: targetLang }).value;
    }
    return hljs.highlightAuto(code).value;
  }, [code, language]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Card
      size="1"
      my="2"
      style={{
        padding: 0,
        overflow: 'hidden',
        backgroundColor: 'var(--gray-2)',
        borderColor: 'var(--gray-5)',
      }}
    >
      <Flex
        align="center"
        justify="between"
        px="2"
        py="1"
        style={{
          backgroundColor: 'var(--gray-3)',
          borderBottom: '1px solid var(--gray-5)',
        }}
      >
        <Text size="1" color="gray" style={{ fontFamily: 'monospace' }}>
          {language || 'thingsdb'}
        </Text>

        <Flex align="center" gap="1">
          <Button
            size="1"
            variant="ghost"
            color="gray"
            className="cursor-pointer"
            onClick={() => {
              void handleCopy();
            }}
          >
            {copied ? <CheckIcon width="12" height="12" /> : <CopyIcon width="12" height="12" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>

          {onInsertCode && (
            <Button
              size="1"
              variant="soft"
              color="green"
              className="cursor-pointer"
              onClick={() => onInsertCode(code)}
            >
              <PlusIcon width="12" height="12" />
              Insert
            </Button>
          )}
        </Flex>
      </Flex>

      <Box p="2" style={{ overflowX: 'auto' }}>
        <pre style={{ margin: 0, fontSize: '12px', fontFamily: 'monospace', lineHeight: 1.5 }}>
          <code
            className="hljs"
            style={{ background: 'transparent', padding: 0 }}
            dangerouslySetInnerHTML={{ __html: highlightedHtml }}
          />
        </pre>
      </Box>
    </Card>
  );
}

function renderInlineText(text: string) {
  // Split on `inline code` or **bold** segments
  const parts = text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g);

  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          style={{
            fontFamily: 'monospace',
            fontSize: '0.88em',
            padding: '1px 5px',
            borderRadius: 'var(--radius-1)',
            backgroundColor: 'var(--gray-4)',
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }

    return <Fragment key={idx}>{part}</Fragment>;
  });
}

export default function CopilotMarkdownAnswer({
  markdown,
  onInsertCode,
}: CopilotMarkdownAnswerProps) {
  const segments = useMemo(() => {
    // Matches fenced blocks: ```lang\n...\n```
    const blockRegex = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
    const result: Array<
      | { type: 'text'; content: string }
      | { type: 'code'; language: string; content: string }
    > = [];

    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = blockRegex.exec(markdown)) !== null) {
      if (match.index > lastIndex) {
        const textBefore = markdown.slice(lastIndex, match.index).trim();
        if (textBefore) {
          result.push({ type: 'text', content: textBefore });
        }
      }
      result.push({
        type: 'code',
        language: match[1] || 'thingsdb',
        content: match[2].replace(/\n$/, ''),
      });
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < markdown.length) {
      const remaining = markdown.slice(lastIndex).trim();
      if (remaining) {
        result.push({ type: 'text', content: remaining });
      }
    }

    return result;
  }, [markdown]);

  return (
    <Box className="pr-1">
      {segments.map((seg, idx) => {
        if (seg.type === 'code') {
          return (
            <CodeBlock
              key={idx}
              language={seg.language}
              code={seg.content}
              onInsertCode={onInsertCode}
            />
          );
        }

        return (
          <Text
            key={idx}
            as="p"
            size="2"
            mb="2"
            style={{ lineHeight: 1.5, whiteSpace: 'pre-wrap' }}
          >
            {renderInlineText(seg.content)}
          </Text>
        );
      })}
    </Box>
  );
}