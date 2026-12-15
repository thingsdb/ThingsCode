import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Children, isValidElement, type ReactNode } from 'react';
import { Box, Text, Table, Code, Blockquote, Heading, Flex, Button } from '@radix-ui/themes';
import { CopyIcon, CheckIcon, PlusIcon } from '@radix-ui/react-icons';
import { useState } from 'react';
import hljs from '../../utils/hljs'; // your custom highlight.js bundle

interface CopilotMarkdownAnswerProps {
  markdown: string;
  docPath?: string;
  onInsertCode?: (code: string) => void;
}

const DOCS_BASE_URL = 'https://docs.thingsdb.io/v1';

function extractPlainText(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) => {
      if (typeof child === 'string' || typeof child === 'number') return String(child);
      if (isValidElement<{ children?: ReactNode }>(child)) {
        return extractPlainText(child.props.children);
      }
      return '';
    })
    .join('');
}

function resolveDocHref(href?: string, docPath?: string): string | null {
  if (!href) return null;
  const trimmed = href.trim();

  // 1. Same-page anchor (#section) -> don't render as a link
  if (trimmed.startsWith('#')) {
    return null;
  }

  // 2. Already an absolute external URL
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  // Split optional #hash fragment so we can preserve it on docs.thingsdb.io
  const [rawPath, hash] = trimmed.split('#');
  const suffix = hash ? `#${hash}` : '';

  // 3. Root-relative path (/collection-api/wse)
  if (rawPath.startsWith('/')) {
    return `${DOCS_BASE_URL}${rawPath}${suffix}`;
  }

  // 4. Relative path (../../../data-types/enum) resolved against docPath if provided
  if (docPath) {
    const baseParts = docPath.split('/').slice(0, -1); // e.g. ["collection-api", "mod_enum"]
    for (const part of rawPath.split('/')) {
      if (!part || part === '.') continue;
      if (part === '..') {
        baseParts.pop();
      } else {
        baseParts.push(part);
      }
    }
    const resolved = baseParts.join('/').replace(/\.md$/, '');
    return `${DOCS_BASE_URL}/${resolved}${suffix}`;
  }

  // Fallback for relative links when no docPath context is available (e.g. LLM chat)
  const cleaned = rawPath.replace(/^(\.\.\/)+/, '').replace(/^\.\//, '').replace(/\.md$/, '');
  return `${DOCS_BASE_URL}/${cleaned}${suffix}`;
}

function CodeBlock({
  language,
  code,
  onInsertCode,
}: {
  language: string;
  code: string;
  onInsertCode?: (code: string) => void;
}) {
  const [copied, setCopied] = useState(false);

  // Strip Hugo metadata tags like "thingsdb,json_response" -> "thingsdb"
  const cleanLang = language.split(',')[0].trim() || 'text';

  const highlighted =
    cleanLang && hljs.getLanguage(cleanLang)
      ? hljs.highlight(code, { language: cleanLang }).value
      : hljs.highlightAuto(code).value;

  const handleCopy = () => {
    void navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Box
      my="2"
      style={{
        borderRadius: 'var(--radius-2)',
        border: '1px solid var(--gray-5)',
        backgroundColor: 'var(--gray-1)',
        overflow: 'hidden',
      }}
    >
      <Flex
        align="center"
        justify="between"
        px="3"
        py="1"
        style={{
          borderBottom: '1px solid var(--gray-4)',
          backgroundColor: 'var(--gray-3)',
        }}
      >
        <Text size="1" color="gray" style={{ fontFamily: 'monospace' }}>
          {cleanLang}
        </Text>
        <Flex align="center" gap="2">
          {onInsertCode && (cleanLang === 'thingsdb' || cleanLang === 'text') && (
            <Button
              size="1"
              variant="ghost"
              color="violet"
              onClick={() => onInsertCode(code)}
              className="cursor-pointer"
            >
              <PlusIcon width="12" height="12" />
              Insert
            </Button>
          )}
          <Button
            size="1"
            variant="ghost"
            color="gray"
            onClick={handleCopy}
            className="cursor-pointer"
          >
            {copied ? <CheckIcon width="12" height="12" /> : <CopyIcon width="12" height="12" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </Flex>
      </Flex>
      <Box style={{ overflowX: 'auto' }}>
        <pre style={{ margin: 0, fontSize: '12px', lineHeight: 1.5 }}>
          <code
            className={`hljs language-${cleanLang}`}
            dangerouslySetInnerHTML={{ __html: highlighted }}
          />
        </pre>
      </Box>
    </Box>
  );
}

export default function CopilotMarkdownAnswer({
  markdown,
  docPath,
  onInsertCode,
}: CopilotMarkdownAnswerProps) {
  return (
    <Box className="copilot-markdown" style={{ fontSize: '13px', lineHeight: 1.6 }}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <Heading as="h1" size="4" mt="3" mb="2">
              {children}
            </Heading>
          ),
          h2: ({ children }) => (
            <Heading as="h2" size="3" mt="3" mb="1">
              {children}
            </Heading>
          ),
          h3: ({ children }) => (
            <Heading as="h3" size="2" weight="bold" mt="3" mb="1">
              {children}
            </Heading>
          ),
          h4: ({ children }) => (
            <Heading as="h4" size="2" weight="medium" color="gray" mt="2" mb="1">
              {children}
            </Heading>
          ),
          p: ({ children }) => (
            <Text as="p" size="2" mb="2" style={{ lineHeight: 1.6 }}>
              {children}
            </Text>
          ),
          blockquote: ({ children }) => {
            // Detect "> **Warning:** ...", "> **Note:** ...", "> **Tip:** ...", "> **Info:** ..."
            const text = extractPlainText(children).trimStart();
            let calloutColor: 'blue' | 'amber' | 'green' | null = null;
            if (/^Warning:/i.test(text)) calloutColor = 'amber';
            else if (/^Tip:/i.test(text)) calloutColor = 'green';
            else if (/^(Note|Info):/i.test(text)) calloutColor = 'blue';

            if (calloutColor) {
              return (
                <Box
                  my="2"
                  py="2"
                  px="3"
                  style={{
                    borderLeft: `3px solid var(--${calloutColor}-9)`,
                    backgroundColor: `var(--${calloutColor}-2)`,
                    borderRadius: 'var(--radius-2)',
                  }}
                >
                  <Text as="div" size="2" style={{ lineHeight: 1.6 }}>
                    {children}
                  </Text>
                </Box>
              );
            }

            return (
              <Blockquote size="2" color="gray" my="2">
                {children}
              </Blockquote>
            );
          },
          ul: ({ children }) => (
            <Box asChild my="2" pl="4" style={{ listStyleType: 'disc' }}>
              <ul>{children}</ul>
            </Box>
          ),
          ol: ({ children }) => (
            <Box asChild my="2" pl="4" style={{ listStyleType: 'decimal' }}>
              <ol>{children}</ol>
            </Box>
          ),
          li: ({ children }) => (
            <li style={{ marginBottom: '4px' }}>{children}</li>
          ),
          table: ({ children }) => (
            <Box my="2" style={{ overflowX: 'auto' }}>
              <Table.Root variant="surface" size="1">
                {children}
              </Table.Root>
            </Box>
          ),
          thead: ({ children }) => <Table.Header>{children}</Table.Header>,
          tbody: ({ children }) => <Table.Body>{children}</Table.Body>,
          tr: ({ children }) => <Table.Row>{children}</Table.Row>,
          th: ({ children }) => <Table.ColumnHeaderCell>{children}</Table.ColumnHeaderCell>,
          td: ({ children }) => <Table.Cell>{children}</Table.Cell>,
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children }) => {
            const match = /language-([^\s]+)/.exec(className || '');
            const text = String(children).replace(/\n$/, '');
            const isBlock = Boolean(match) || text.includes('\n');

            if (isBlock) {
              return (
                <CodeBlock
                  language={match?.[1] ?? 'text'}
                  code={text}
                  onInsertCode={onInsertCode}
                />
              );
            }

            return (
              <Code size="2" variant="soft">
                {children}
              </Code>
            );
          },
          a: ({ href, children }) => {
            const resolvedHref = resolveDocHref(href, docPath);
            if (!resolvedHref) {
              return <span>{children}</span>;
            }
            return (
              <a
                href={resolvedHref}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--blue-11)', textDecoration: 'underline' }}
              >
                {children}
              </a>
            );
          },
        }}
      >
        {markdown}
      </ReactMarkdown>
    </Box>
  );
}