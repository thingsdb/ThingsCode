import { useEffect, useRef, useState } from 'react';
import {
  Dialog,
  Flex,
  Text,
  TextField,
  IconButton,
  Badge,
  Box,
  Card,
  Button,
  Tooltip,
} from '@radix-ui/themes';
import {
  MagnifyingGlassIcon,
  Cross2Icon,
  ReaderIcon,
  ExternalLinkIcon,
} from '@radix-ui/react-icons';
import { useWebSocket } from '../../hooks';
import type { DocSearchHit } from '../../types';
import { errStr } from '../../utils';
import CopilotMarkdownAnswer from './CopilotMarkdownAnswer';

interface DocsHelpModalProps {
  initialQuery?: string;
  onInsertCode?: (code: string) => void;
  onClose: () => void;
}

export default function DocsHelpModal({
  initialQuery = '',
  onInsertCode,
  onClose,
}: DocsHelpModalProps) {
  const { emit } = useWebSocket();
  const [query, setQuery] = useState(initialQuery);
  const [hits, setHits] = useState<DocSearchHit[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 50);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setHits([]);
      setError(null);
      return;
    }

    const timer = setTimeout(() => {
      setIsSearching(true);
      setError(null);
      emit<DocSearchHit[]>('COPILOT_SEARCH_DOCS', { query: trimmed, limit: 8 })
        .then((res) => {console.log(res); setHits(res ?? []); })
        .catch((err: unknown) => setError(errStr(err, 'Search failed.')))
        .finally(() => setIsSearching(false));
    }, 180);

    return () => clearTimeout(timer);
  }, [query, emit]);

  // Convert "collection-api/mod_enum/add.md" -> "https://docs.thingsdb.io/v1/collection-api/mod_enum/add/"
  const toDocsUrl = (docPath: string) => {
    const clean = docPath
      .replace(/\/_index\.md$/, '/')
      .replace(/\/index\.md$/, '/')
      .replace(/\.md$/, '/');
    return `https://docs.thingsdb.io/v1/${clean}`;
  };

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Content maxWidth="880px">
        <Flex align="center" justify="between" mb="3">
          <Flex align="center" gap="2">
            <ReaderIcon width="16" height="16" color="var(--blue-11)" />
            <Dialog.Title size="3" mb="0">
              ThingsDB Documentation Search
            </Dialog.Title>
          </Flex>
          <IconButton
            variant="ghost"
            color="gray"
            size="2"
            onClick={onClose}
            className="cursor-pointer"
          >
            <Cross2Icon width="16" height="16" />
          </IconButton>
        </Flex>

        <TextField.Root
          ref={inputRef}
          size="2"
          placeholder="Search ThingsDB functions, types, errors, or book chapters (e.g. mod_enum add, set_type, range)..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        >
          <TextField.Slot>
            <MagnifyingGlassIcon width="15" height="15" />
          </TextField.Slot>
          {query && (
            <TextField.Slot>
              <IconButton
                size="1"
                variant="ghost"
                color="gray"
                onClick={() => setQuery('')}
                className="cursor-pointer"
              >
                <Cross2Icon width="12" height="12" />
              </IconButton>
            </TextField.Slot>
          )}
        </TextField.Root>

        {error && (
          <Box mt="3" py="2" px="3" style={{ backgroundColor: 'var(--red-2)', borderRadius: 'var(--radius-2)' }}>
            <Text size="1" color="red">{error}</Text>
          </Box>
        )}

        <Box
          mt="3"
          pr="1"
          style={{
            maxHeight: '520px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          {!query.trim() && (
            <Box py="5" style={{ textAlign: 'center' }}>
              <Text size="2" color="gray">
                Type a function name or topic to preview exact matches from the embedded ThingsDB docs.
              </Text>
            </Box>
          )}

          {query.trim() && !isSearching && hits.length === 0 && !error && (
            <Box py="5" style={{ textAlign: 'center' }}>
              <Text size="2" color="gray">
                No embedded docs matched &ldquo;{query.trim()}&rdquo;.
              </Text>
            </Box>
          )}

          {hits.map((hit, idx) => (
            <Card
              key={`${hit.path}-${idx}`}
              size="2"
              style={{
                backgroundColor: 'var(--gray-2)',
                borderColor: 'var(--gray-4)',
                flexShrink: 0,
              }}
            >
              <Flex align="center" justify="between" gap="2" mb="2">
                <Flex align="center" gap="2" style={{ minWidth: 0 }}>
                  <Badge color="blue" variant="soft" size="1">
                    score {hit.score}
                  </Badge>
                  <Text size="2" weight="bold" truncate>
                    {hit.breadcrumb}
                  </Text>
                </Flex>

                <Flex align="center" gap="2" style={{ flexShrink: 0 }}>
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

              <CopilotMarkdownAnswer
                markdown={hit.content}
                onInsertCode={
                  onInsertCode
                    ? (code) => {
                        onInsertCode(code);
                        onClose();
                      }
                    : undefined
                }
              />

              {hit.subpages && hit.subpages.length > 0 && (
                <Flex align="center" gap="1" wrap="wrap" mt="2" pt="2" style={{ borderTop: '1px solid var(--gray-4)' }}>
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
                        onClick={() => setQuery(`${hit.heading} ${label}`)}
                        className="cursor-pointer"
                      >
                        {label}
                      </Button>
                    );
                  })}
                </Flex>
              )}
            </Card>
          ))}
        </Box>
      </Dialog.Content>
    </Dialog.Root>
  );
}