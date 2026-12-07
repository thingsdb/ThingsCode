import { useMemo, useState } from 'react';
import {
  Badge,
  Box,
  Button,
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
  Pencil1Icon,
} from '@radix-ui/react-icons';
import { Editor } from '@monaco-editor/react';
import type { ConfHint } from '../../types';
import { useActiveWorkspace, useTheme } from '../../hooks';
import CodeActionModal from '../CodeActionModal';

interface ModuleConfTabProps {
  moduleName: string;
  conf?: Record<string, unknown>;
  confHint?: Record<string, ConfHint>;
  confError?: string;
  onRefreshModule?: () => void;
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

const VALID_IDENT_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

function formatKey(key: string): string {
  return VALID_IDENT_RE.test(key) ? key : `'${key.replace(/'/g, "\\'")}'`;
}

function formatThingsDbValue(val: unknown): string {
  if (val === null || val === undefined) return 'nil';
  if (typeof val === 'string') return `'${val.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return JSON.stringify(val);
}

function placeholderForType(typeStr?: string): string {
  const base = (typeStr ?? '').replace(/\?$/, '').trim().toLowerCase();
  if (base === 'str') return `'<STR>'`;
  if (base === 'int' || base === 'uint' || base === 'pint' || base === 'nint') return '0';
  if (base === 'float') return '0.0';
  if (base === 'bool') return 'false';
  if (base.startsWith('[') || base === 'list' || base === 'tuple') return '[]';
  if (base.startsWith('{') || base === 'thing' || base === 'dict') return '{}';
  return `'<VALUE>'`;
}

function buildModuleConfSnippet(
  moduleName: string,
  conf?: Record<string, unknown>,
  confHint?: Record<string, ConfHint>
): string {
  const escapedModule = moduleName.replace(/'/g, "\\'");
  const allKeys = Array.from(
    new Set<string>([
      ...Object.keys(confHint ?? {}),
      ...Object.keys(conf ?? {}),
    ])
  );

  if (allKeys.length === 0) {
    return [
      `// Configure module '${moduleName}' (pass nil to clear configuration)`,
      `set_module_conf('${escapedModule}', {`,
      `    // key: 'value',`,
      `});`,
    ].join('\n');
  }

  const lines: string[] = [
    `// Configure module '${moduleName}' (pass nil instead of {...} to clear configuration)`,
    `set_module_conf('${escapedModule}', {`,
  ];

  for (const key of allKeys) {
    const hint = confHint?.[key];
    const hasValue = conf !== undefined && Object.prototype.hasOwnProperty.call(conf, key);
    const rawVal = hasValue ? conf![key] : undefined;
    const isHidden = Boolean(hint?.hidden) || rawVal === '***';
    const isOptional = hint?.type ? hint.type.trim().endsWith('?') : true;
    const isRequired = Boolean(hint && !isOptional);
    const formattedKey = formatKey(key);

    const metaParts: string[] = [];
    if (hint?.type) metaParts.push(hint.type);
    if (isRequired) metaParts.push('required');
    if (isHidden) metaParts.push('hidden');
    if (hint?.default !== undefined) metaParts.push(`default: ${formatThingsDbValue(hint.default)}`);
    const metaComment = metaParts.length > 0 ? `  // ${metaParts.join(', ')}` : '';

    if (hasValue) {
      // Active configuration value
      const rhs = isHidden ? `'<SECRET>'` : formatThingsDbValue(rawVal);
      lines.push(`    ${formattedKey}: ${rhs},${metaComment}`);
    } else if (isRequired) {
      // Required field not yet set -> keep uncommented so user fills it in
      const rhs = hint?.default !== undefined ? hint.default : placeholderForType(hint?.type);
      lines.push(`    ${formattedKey}: ${rhs},${metaComment}`);
    } else {
      // Optional field not currently set -> include commented with default or type placeholder
      const rhs = hint?.default !== undefined ? hint.default : placeholderForType(hint?.type);
      lines.push(`    // ${formattedKey}: ${rhs},${metaComment}`);
    }
  }

  lines.push('});');
  return lines.join('\n');
}

function formatValue(val: unknown): string {
  if (val === undefined) return 'undefined';
  if (val === null) return 'null';
  if (typeof val === 'string') return JSON.stringify(val);
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

export default function ModuleConfTab({
  moduleName,
  conf,
  confHint,
  confError,
  onRefreshModule,
}: ModuleConfTabProps) {
  const { appearance } = useTheme();
  const { workspace } = useActiveWorkspace();

  const [viewMode, setViewMode] = useState<'hints' | 'raw'>('hints');
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);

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

  const configureButton = (
    <Button
      size="1"
      variant="soft"
      color="iris"
      className="cursor-pointer"
      onClick={() => setIsConfigModalOpen(true)}
    >
      <Pencil1Icon width="13" height="13" />
      Configure
    </Button>
  );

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
          path=".ticode-module-conf.ti"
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

  const configModal = isConfigModalOpen && (
    <CodeActionModal
      open={true}
      onClose={(open) => {
        if (!open) setIsConfigModalOpen(false);
      }}
      title={`Configure Module '${moduleName}'`}
      description={`Apply configuration to '${moduleName}' via set_module_conf().`}
      scope="@thingsdb"
      initialCode={buildModuleConfSnippet(moduleName, conf, confHint)}
      requireCommit={false}
      environment={workspace.type}
      onSuccess={() => {
        onRefreshModule?.();
      }}
    />
  );

  // State 1: confHint is null/undefined -> fallback to raw editor
  if (hintState === 'unknown') {
    return (
      <>
        <Flex direction="column" gap="2" style={{ height: '100%', minHeight: 0 }}>
          <Flex align="center" justify="between" gap="2" flexShrink="0">
            <Text size="1" color="gray">
              Module configuration
            </Text>
            {configureButton}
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
          <Box style={{ flexGrow: 1, minHeight: 0 }}>{renderRawEditor()}</Box>
        </Flex>
        {configModal}
      </>
    );
  }

  // State 2: confHint is {} -> explicitly requires no configuration
  if (hintState === 'none-required') {
    return (
      <>
        <Flex direction="column" gap="3" style={{ height: '100%', minHeight: 0 }}>
          <Flex align="center" justify="between" gap="2" flexShrink="0">
            <Callout.Root color="green" variant="soft" size="1" style={{ flexGrow: 1 }}>
              <Callout.Icon>
                <CheckCircledIcon />
              </Callout.Icon>
              <Callout.Text>
                This module does not require any configuration.
              </Callout.Text>
            </Callout.Root>
          </Flex>

          {rawJson && (
            <Flex direction="column" gap="1" style={{ flexGrow: 1, minHeight: 0 }}>
              <Text size="1" weight="bold" color="gray">
                Current Configuration
              </Text>
              <Box style={{ flexGrow: 1, minHeight: 0 }}>{renderRawEditor()}</Box>
            </Flex>
          )}
        </Flex>
        {configModal}
      </>
    );
  }

  // State 3: confHint has entries -> structured view + Raw toggle + Configure button
  return (
    <>
      <Flex direction="column" gap="2" style={{ height: '100%', minHeight: 0 }}>
        {/* Top bar: count + view switcher + Configure action */}
        <Flex align="center" justify="between" gap="2" flexShrink="0">
          <Text size="1" color="gray">
            {entries.length} configuration {entries.length === 1 ? 'option' : 'options'}
          </Text>

          <Flex align="center" gap="2">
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

            {configureButton}
          </Flex>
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
                              {formatThingsDbValue(entry.hint.default)}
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
                          Default: <Code size="1" variant="ghost">{formatThingsDbValue(entry.hint.default)}</Code>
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
      {configModal}
    </>
  );
}