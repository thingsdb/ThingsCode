import { useEffect, useRef, useState } from 'react';
import {
  Dialog,
  Flex,
  Text,
  TextField,
  IconButton,
  Box,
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
import DocsSearchHitCard from './DocsSearchHitCard';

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

  const trimmed = query.trim();
  const hasMinQuery = trimmed.length >= 2;
  const visibleHits = hasMinQuery ? hits : [];
  const visibleError = hasMinQuery ? error : null;

  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 50);
  }, []);

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    if (nextQuery.trim().length < 2) {
      setHits([]);
      setError(null);
      setIsSearching(false);
    }
  };

  useEffect(() => {
    if (!hasMinQuery) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setIsSearching(true);
      setError(null);
      emit<DocSearchHit[]>('COPILOT_SEARCH_DOCS', { query: trimmed, limit: 8 })
        .then((res) => {
          if (!cancelled) {
            setHits(res ?? []);
          }
        })
        .catch((err: unknown) => {
          if (!cancelled) {
            setError(errStr(err, 'Search failed.'));
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsSearching(false);
          }
        });
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmed, hasMinQuery, emit]);

  const handleInsert = onInsertCode
    ? (code: string) => {
      onInsertCode(code);
      onClose();
    }
    : undefined;

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Content maxWidth="1040px">
        <Flex align="center" justify="between" mb="3">
          <Flex align="center" gap="2">
            <ReaderIcon width="16" height="16" color="var(--blue-11)" />
            <Dialog.Title size="3" mb="0">
              ThingsDB Documentation Search
            </Dialog.Title>
          </Flex>
          <Flex align="center" gap="2">
            <Tooltip content="Open full online documentation (docs.thingsdb.io)">
              <Button variant="soft" color="gray" size="1" asChild>
                <a
                  href="https://docs.thingsdb.io/v1/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  docs.thingsdb.io
                  <ExternalLinkIcon width="12" height="12" />
                </a>
              </Button>
            </Tooltip>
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
        </Flex>

        <TextField.Root
          ref={inputRef}
          size="2"
          placeholder="Search ThingsDB functions, types, error (e.g. mod_enum, set_type, prefix)..."
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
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
                onClick={() => handleQueryChange('')}
                className="cursor-pointer"
              >
                <Cross2Icon width="12" height="12" />
              </IconButton>
            </TextField.Slot>
          )}
        </TextField.Root>

        {visibleError && (
          <Box mt="3" py="2" px="3" style={{ backgroundColor: 'var(--red-2)', borderRadius: 'var(--radius-2)' }}>
            <Text size="1" color="red">{visibleError}</Text>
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
            gap: '8px',
          }}
        >
          {!hasMinQuery && (
            <Box py="5" style={{ textAlign: 'center' }}>
              <Text size="2" color="gray">
                Type at least 2 characters to search the embedded ThingsDB documentation.
              </Text>
            </Box>
          )}

          {hasMinQuery && !isSearching && visibleHits.length === 0 && !visibleError && (
            <Box py="5" style={{ textAlign: 'center' }}>
              <Text size="2" color="gray">
                No embedded docs matched &ldquo;{trimmed}&rdquo;.
              </Text>
            </Box>
          )}

          {visibleHits.map((hit, idx) => (
            <DocsSearchHitCard
              key={`${trimmed}-${hit.path}-${idx}`}
              hit={hit}
              onSelectQuery={handleQueryChange}
              onInsertCode={handleInsert}
            />
          ))}
        </Box>
      </Dialog.Content>
    </Dialog.Root>
  );
}