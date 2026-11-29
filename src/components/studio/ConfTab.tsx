import { useMemo, useState } from 'react';
import {
  Badge,
  Box,
  Callout,
  Code,
  Flex,
  ScrollArea,
  SegmentedControl,
  Text,
} from '@radix-ui/themes';
import {
  CheckCircledIcon,
  ExclamationTriangleIcon,
  InfoCircledIcon,
} from '@radix-ui/react-icons';
import { Editor } from '@monaco-editor/react';
import type { ConfHint } from '../../types';
import { useTheme } from '../../hooks';

interface ConfTabProps {
  conf?: Record<string, unknown>;
  confHint?: Record<string, ConfHint>;
  confError?: string;
}

interface MergedEntry {
  key: string;
  hint?: ConfHint;
  hasValue: boolean;
  value: unknown;
  isRequired: boolean;
  isMissingRequired: boolean;
  isUnknownKey: boolean;
}

function formatValue(val: unknown): string {
  if (val === undefined) return 'undefined';
  if (val === null) return 'null';
  if (typeof val === 'string') return JSON.stringify(val);
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

export default function ConfTab({ conf, confHint, confError }: ConfTabProps) {
  const { appearance } = useTheme();
  const [viewMode, setViewMode] = useState<'hints' | 'raw'>('hints');

  const rawJson = useMemo<string | null>(() => {
    return conf ? JSON.stringify(conf, null, 2) : null;
  }, [conf]);

  // Distinguish the 3 confHint states:
  // 1. undefined / null -> unknown whether module needs config
  // 2. {} (empty object) -> module explicitly requires no configuration
  // 3. non-empty object -> structured hints available
  const hintState = useMemo<'unknown' | 'none-required' | 'available'>(() => {
    if (confHint == null) return 'unknown';
    if (Object.keys(confHint).length === 0) return 'none-required';
    return 'available';
  }, [confHint]);

  const entries = useMemo<MergedEntry[]>(() => {
    if (hintState !== 'available' || !confHint) return [];

    const allKeys = new Set<string>([
      ...Object.keys(confHint),
      ...Object.keys(conf ?? {}),
    ]);

    return Array.from(allKeys).map((key) => {
      const hint = confHint[key];
      const hasValue = conf !== undefined && Object.prototype.hasOwnProperty.call(conf, key);
      const value = hasValue ? conf![key] : undefined;
      const isOptional = hint?.type ? hint.type.trim().endsWith('?') : true;
      const isRequired = Boolean(hint && !isOptional);
      const isMissingRequired = isRequired && !hasValue && hint?.default === undefined;
      const isUnknownKey = !hint && hasValue;

      return {
        key,
        hint,
        hasValue,
        value,
        isRequired,
        isMissingRequired,
        isUnknownKey,
      };
    });
  }, [conf, confHint, hintState]);

  const renderRawEditor = () =>
    rawJson ? (
      <Box
        style={{
          height: '100%',
          border: '1px solid var(--gray-5)',
          borderRadius: 'var(--radius-2)',
          overflow: 'hidden',
        }}
      >
        <Editor
          theme={appearance === 'dark' ? 'ticode-dark' : 'ticode-light'}
          language="thingsdb"
          path=".ticode-procedure-code.ti"
          value={rawJson}
          options={{
            readOnly: true,
            domReadOnly: true,
            fontSize: 12,
            fontFamily: 'monospace',
            minimap: { enabled: false },
            automaticLayout: true,
            lineNumbers: 'off',
            scrollbar: { vertical: 'visible', horizontal: 'visible' },
            tabSize: 4,
          }}
        />
      </Box>
    ) : (
      <Flex align="center" justify="center" style={{ height: '100%' }}>
        <Text size="2" style={{ fontStyle: 'italic', color: 'var(--gray-8)' }}>
          No configuration set for this module.
        </Text>
      </Flex>
    );

  // State 1: confHint is null/undefined -> fallback to raw editor (same as before)
  if (hintState === 'unknown') {
    return (
      <Flex direction="column" gap="2" style={{ height: '100%', minHeight: 0 }}>
        {confError && (
          <Callout.Root color="red" size="1" style={{ flexShrink: 0 }}>
            <Callout.Icon>
              <ExclamationTriangleIcon />
            </Callout.Icon>
            <Callout.Text style={{ fontFamily: 'monospace', whiteSpace: 'pre-wrap' }}>
              {confError}
            </Callout.Text>
          </Callout.Root>
        )}
        <Box style={{ flexGrow: 1, minHeight: 0 }}>{renderRawEditor()}</Box>
      </Flex>
    );
  }

  // State 2: confHint is {} -> explicitly requires no configuration
  if (hintState === 'none-required') {
    return (
      <Flex direction="column" gap="3" style={{ height: '100%', minHeight: 0 }}>
        <Callout.Root color="green" variant="soft" size="1" style={{ flexShrink: 0 }}>
          <Callout.Icon>
            <CheckCircledIcon />
          </Callout.Icon>
          <Callout.Text>
            This module does not require any configuration.
          </Callout.Text>
        </Callout.Root>

        {rawJson && (
          <Flex direction="column" gap="1" style={{ flexGrow: 1, minHeight: 0 }}>
            <Text size="1" weight="bold" color="gray">
              Current Configuration
            </Text>
            <Box style={{ flexGrow: 1, minHeight: 0 }}>{renderRawEditor()}</Box>
          </Flex>
        )}
      </Flex>
    );
  }

  // State 3: confHint has entries -> structured view + Raw toggle
  return (
    <Flex direction="column" gap="2" style={{ height: '100%', minHeight: 0 }}>
      {/* Top bar: error banner (if any) + view switcher */}
      <Flex align="center" justify="between" gap="2" flexShrink="0">
        <Text size="1" color="gray">
          {entries.length} configuration {entries.length === 1 ? 'option' : 'options'}
        </Text>

        <SegmentedControl.Root
          size="1"
          value={viewMode}
          onValueChange={(val) => setViewMode(val as 'hints' | 'raw')}
        >
          <SegmentedControl.Item value="hints" className="cursor-pointer">
            Structured
          </SegmentedControl.Item>
          <SegmentedControl.Item value="raw" className="cursor-pointer">
            Raw
          </SegmentedControl.Item>
        </SegmentedControl.Root>
      </Flex>

      {confError && (
        <Callout.Root color="red" size="1" style={{ flexShrink: 0 }}>
          <Callout.Icon>
            <ExclamationTriangleIcon />
          </Callout.Icon>
          <Callout.Text style={{ fontFamily: 'monospace', whiteSpace: 'pre-wrap' }}>
            {confError}
          </Callout.Text>
        </Callout.Root>
      )}

      {viewMode === 'raw' ? (
        <Box style={{ flexGrow: 1, minHeight: 0 }}>{renderRawEditor()}</Box>
      ) : (
        <ScrollArea
          type="auto"
          style={{
            flexGrow: 1,
            minHeight: 0,
            border: '1px solid var(--gray-4)',
            borderRadius: 'var(--radius-2)',
            backgroundColor: 'var(--color-panel-solid)',
          }}
        >
          <Flex direction="column" style={{ padding: '8px' }} gap="2">
            {entries.map((entry) => {
              const isHidden = Boolean(entry.hint?.hidden);

              return (
                <Box
                  key={entry.key}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-2)',
                    border: entry.isMissingRequired
                      ? '1px solid var(--red-6)'
                      : '1px solid var(--gray-4)',
                    backgroundColor: entry.isMissingRequired
                      ? 'var(--red-1)'
                      : 'var(--gray-2)',
                  }}
                >
                  {/* Row 1: Key name, type badge, required/unknown badges, and current/default value */}
                  <Flex align="center" justify="between" gap="2" wrap="wrap">
                    <Flex align="center" gap="2">
                      <Text
                        size="2"
                        weight="bold"
                        style={{ fontFamily: 'monospace', color: 'var(--iris-11)' }}
                      >
                        {entry.key}
                      </Text>

                      {entry.hint?.type && (
                        <Badge size="1" variant="soft" color="gray" style={{ fontFamily: 'monospace' }}>
                          {entry.hint.type}
                        </Badge>
                      )}

                      {entry.isRequired && (
                        <Badge size="1" variant="soft" color={entry.isMissingRequired ? 'red' : 'amber'}>
                          required
                        </Badge>
                      )}

                      {entry.isUnknownKey && (
                        <Badge size="1" variant="outline" color="gray">
                          unlisted
                        </Badge>
                      )}
                    </Flex>

                    {/* Value display */}
                    <Flex align="center" gap="2">
                      {entry.hasValue ? (
                        <Code
                          size="1"
                          variant="soft"
                          color={isHidden ? 'gray' : 'iris'}
                          style={{ maxWidth: '320px', overflow: 'hidden', textOverflow: 'ellipsis' }}
                        >
                          {isHidden ? '•••' : formatValue(entry.value)}
                        </Code>
                      ) : entry.hint?.default !== undefined ? (
                        <Flex align="center" gap="1">
                          <Text size="1" color="gray">
                            default:
                          </Text>
                          <Code size="1" variant="ghost" color="gray">
                            {entry.hint.default}
                          </Code>
                        </Flex>
                      ) : entry.isMissingRequired ? (
                        <Text size="1" color="red" weight="medium">
                          missing
                        </Text>
                      ) : (
                        <Text size="1" color="gray" style={{ fontStyle: 'italic' }}>
                          not set
                        </Text>
                      )}
                    </Flex>
                  </Flex>

                  {/* Row 2: Documentation string */}
                  {entry.hint?.doc && (
                    <Text
                      as="p"
                      size="1"
                      color="gray"
                      style={{
                        marginTop: '6px',
                        whiteSpace: 'pre-wrap',
                        lineHeight: 1.45,
                      }}
                    >
                      {entry.hint.doc}
                    </Text>
                  )}

                  {/* Row 3: Show default hint underneath when a custom value is active */}
                  {entry.hasValue && entry.hint?.default !== undefined && (
                    <Flex align="center" gap="1" mt="1">
                      <InfoCircledIcon width="12" height="12" style={{ color: 'var(--gray-9)' }} />
                      <Text size="1" color="gray">
                        Default: <Code size="1" variant="ghost">{entry.hint.default}</Code>
                      </Text>
                    </Flex>
                  )}
                </Box>
              );
            })}
          </Flex>
        </ScrollArea>
      )}
    </Flex>
  );
}