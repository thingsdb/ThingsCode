import { useState } from 'react';
import {
  Flex,
  Text,
  IconButton,
  Box,
  Card,
  Button,
  Tooltip,
} from '@radix-ui/themes';
import {
  ExternalLinkIcon,
  ChevronRightIcon,
  ChevronDownIcon,
} from '@radix-ui/react-icons';
import type { DocSearchHit } from '../../types';
import CopilotMarkdownAnswer from './CopilotMarkdownAnswer';

interface DocsSearchHitCardProps {
  hit: DocSearchHit;
  onSelectQuery: (nextQuery: string) => void;
  onInsertCode?: (code: string) => void;
}

function toDocsUrl(docPath: string): string {
  const clean = docPath
    .replace(/\/_index\.md$/, '/')
    .replace(/\/index\.md$/, '/')
    .replace(/\.md$/, '/');
  return `https://docs.thingsdb.io/v1/${clean}`;
}

export default function DocsSearchHitCard({
  hit,
  onSelectQuery,
  onInsertCode,
}: DocsSearchHitCardProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Card
      size="1"
      style={{
        flexShrink: 0,
        backgroundColor: 'var(--gray-2)',
        borderColor: isOpen ? 'var(--gray-6)' : 'var(--gray-4)',
      }}
    >
      <Flex
        align="center"
        justify="between"
        gap="2"
        py="1"
        px="1"
        onClick={() => setIsOpen((prev) => !prev)}
        className="cursor-pointer"
        style={{ userSelect: 'none' }}
      >
        <Flex align="center" gap="2" style={{ minWidth: 0 }}>
          <Box style={{ flexShrink: 0, display: 'flex', color: 'var(--gray-11)' }}>
            {isOpen ? (
              <ChevronDownIcon width="15" height="15" />
            ) : (
              <ChevronRightIcon width="15" height="15" />
            )}
          </Box>
          <Text size="2" weight="bold" truncate>
            {hit.breadcrumb}
          </Text>
        </Flex>

        <Flex
          align="center"
          gap="2"
          style={{ flexShrink: 0 }}
          onClick={(e) => e.stopPropagation()}
        >
          <Text size="1" color="gray">
            {hit.path}
          </Text>
          <Tooltip content="Open on docs.thingsdb.io">
            <IconButton variant="ghost" size="1" color="gray" asChild>
              <a href={toDocsUrl(hit.path)} target="_blank" rel="noopener noreferrer">
                <ExternalLinkIcon width="13" height="13" />
              </a>
            </IconButton>
          </Tooltip>
        </Flex>
      </Flex>

      {isOpen && (
        <Box
          mt="2"
          pt="2"
          px="1"
          style={{ borderTop: '1px solid var(--gray-4)' }}
        >
          <CopilotMarkdownAnswer
            markdown={hit.content}
            docPath={hit.path}
            onInsertCode={onInsertCode}
          />

          {hit.subpages && hit.subpages.length > 0 && (
            <Flex
              align="center"
              gap="1"
              wrap="wrap"
              mt="2"
              pt="2"
              style={{ borderTop: '1px solid var(--gray-4)' }}
            >
              <Text size="1" color="gray" mr="1">
                Subpages:
              </Text>
              {hit.subpages.map((sub) => {
                const label = sub.split('/').pop()?.replace(/\.md$/, '') ?? sub;
                return (
                  <Button
                    key={sub}
                    size="1"
                    variant="soft"
                    color="gray"
                    onClick={() => onSelectQuery(`${hit.heading} ${label}`)}
                    className="cursor-pointer"
                  >
                    {label}
                  </Button>
                );
              })}
            </Flex>
          )}
        </Box>
      )}
    </Card>
  );
}