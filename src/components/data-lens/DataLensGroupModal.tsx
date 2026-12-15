import { useState } from 'react';
import {
  Dialog,
  Flex,
  Box,
  Text,
  TextField,
  Select,
  Button,
  Tabs,
  Callout,
  Separator,
  ScrollArea,
} from '@radix-ui/themes';
import {
  PlusIcon,
  ExclamationTriangleIcon,
  CodeIcon,
  ListBulletIcon,
} from '@radix-ui/react-icons';
import { useActiveWorkspace } from '../../hooks';
import LensEditorCard from './LensEditorCard';
import type {
  DataLensActions,
  DataLensCodeAction,
  DataLensDefinition,
  DataLensGroup,
} from '../../types';
import {
  isValidIdentifier,
  parseLensImportPayload,
  exportLensGroup,
  createEmptyLens,
} from '../../utils/dataLens';
import CodeMiniEditor from '../common/CodeMiniEditor';

export interface DataLensGroupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialGroup?: DataLensGroup | null;
  initialMode?: 'create' | 'import';
  isNew?: boolean;
}

function sanitizeLens(lens: DataLensDefinition): DataLensDefinition {
  const cleanAction = (action?: DataLensCodeAction): DataLensCodeAction | undefined => {
    if (!action || !action.initialCode.trim()) return undefined;
    return {
      ...(action.label?.trim() ? { label: action.label.trim() } : {}),
      ...(action.title?.trim() ? { title: action.title.trim() } : {}),
      ...(action.description?.trim() ? { description: action.description.trim() } : {}),
      initialCode: action.initialCode.trim(),
    };
  };

  const createAction = cleanAction(lens.actions?.create);
  const deleteAction = cleanAction(lens.actions?.delete);
  const actions: DataLensActions | undefined =
    createAction || deleteAction
      ? {
        ...(createAction ? { create: createAction } : {}),
        ...(deleteAction ? { delete: deleteAction } : {}),
      }
      : undefined;

  const children =
    lens.children && lens.children.length > 0
      ? lens.children.map(sanitizeLens)
      : undefined;

  const trimmedIdField = lens.idField?.trim();

  return {
    id: lens.id,
    name: lens.name.trim(),
    query: lens.query.trim(),
    ...(trimmedIdField && trimmedIdField !== 'id' ? { idField: trimmedIdField } : {}),
    ...(lens.inspect?.trim() ? { inspect: lens.inspect.trim() } : {}),
    ...(actions ? { actions } : {}),
    ...(children ? { children } : {}),
  };
}

function validateLenses(lenses: DataLensDefinition[]): string | null {
  for (const lens of lenses) {
    if (!lens.name.trim() || !lens.query.trim()) {
      return 'Every Data Lens (including child lenses) requires both a name and a query.';
    }
    if (lens.idField && lens.idField.trim() && !isValidIdentifier(lens.idField.trim())) {
      return `Invalid idField "${lens.idField}" on lens "${lens.name}". Must be a valid ThingsDB identifier.`;
    }
    if (lens.children && lens.children.length > 0) {
      const childError = validateLenses(lens.children);
      if (childError) return childError;
    }
  }
  return null;
}

export default function DataLensGroupModal({
  open,
  onOpenChange,
  initialGroup = null,
  initialMode = 'create',
  isNew = false,
}: DataLensGroupModalProps) {
  const { scopes, activeScope, saveLensGroup } = useActiveWorkspace();

  const collectionScopes = scopes.filter((s) => s.name.startsWith('@collection'));
  const defaultScope =
    (activeScope?.startsWith('@collection') ? activeScope : null) ??
    collectionScopes[0]?.name ??
    '@collection:stuff';

  const [activeTab, setActiveTab] = useState<'builder' | 'json'>(
    initialGroup ? 'builder' : initialMode === 'import' ? 'json' : 'builder'
  );
  const [name, setName] = useState(() => initialGroup?.name ?? '');
  const [scope, setScope] = useState(() => initialGroup?.scope ?? defaultScope);
  const [lenses, setLenses] = useState<DataLensDefinition[]>(() =>
    initialGroup && initialGroup.lenses.length > 0
      ? structuredClone(initialGroup.lenses)
      : [createEmptyLens()]
  );
  const [rawJson, setRawJson] = useState(() =>
    initialGroup ? JSON.stringify(exportLensGroup(initialGroup), null, 2) : ''
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleApplyJson = () => {
    try {
      const parsed = parseLensImportPayload(rawJson);
      setLenses(parsed.lenses.length > 0 ? parsed.lenses : [createEmptyLens()]);
      if (parsed.scopeHint) {
        const matchedScope = collectionScopes.find((s) => s.name === parsed.scopeHint);
        setScope(matchedScope ? matchedScope.name : parsed.scopeHint);
      }
      if (!name.trim() && parsed.scopeHint) {
        setName(parsed.scopeHint.replace('@collection:', ''));
      }
      setError(null);
      setActiveTab('builder');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid JSON payload.');
    }
  };

  const handleTabChange = (nextTab: string) => {
    setError(null);
    if (nextTab === 'json') {
      const previewGroup: DataLensGroup = {
        id: initialGroup?.id ?? 'preview',
        name: name || 'Untitled',
        scope: scope || defaultScope,
        lenses: lenses.map(sanitizeLens),
      };
      setRawJson(JSON.stringify(exportLensGroup(previewGroup), null, 2));
      setActiveTab('json');
    } else if (nextTab === 'builder') {
      if (rawJson.trim()) {
        handleApplyJson();
      } else {
        setActiveTab('builder');
      }
    }
  };

  const updateLens = (index: number, updated: DataLensDefinition) => {
    setLenses((prev) => prev.map((item, idx) => (idx === index ? updated : item)));
  };

  const removeLens = (index: number) => {
    setLenses((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async () => {
    setError(null);

    let finalLenses = lenses;
    let finalScope = scope.trim();
    let finalName = name.trim();

    if (activeTab === 'json') {
      try {
        const parsed = parseLensImportPayload(rawJson);
        finalLenses = parsed.lenses;
        if (!finalScope && parsed.scopeHint) {
          finalScope = parsed.scopeHint;
        }
        if (!finalName && parsed.scopeHint) {
          finalName = parsed.scopeHint.replace('@collection:', '');
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Invalid JSON payload.');
        return;
      }
    }

    if (!finalName) {
      setError('Group name is required.');
      return;
    }
    if (!finalScope) {
      setError('Collection scope is required.');
      return;
    }
    if (finalLenses.length === 0) {
      setError('Add at least one Data Lens.');
      return;
    }

    const validationError = validateLenses(finalLenses);
    if (validationError) {
      setError(validationError);
      return;
    }

    const groupToSave: DataLensGroup = {
      id: initialGroup?.id ?? crypto.randomUUID(),
      name: finalName,
      scope: finalScope,
      lenses: finalLenses.map(sanitizeLens),
    };

    setIsSaving(true);
    try {
      await saveLensGroup(groupToSave);
      onOpenChange(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Content
        maxWidth="900px"
        style={{
          height: activeTab === 'json' ? '85vh' : undefined,
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Pinned Header */}
        <Dialog.Title>
          {initialGroup && !isNew
            ? `Edit Data Lens Group: ${initialGroup.name}`
            : initialMode === 'import'
              ? 'Import Data Lens Group'
              : 'New Data Lens Group'}
        </Dialog.Title>
        <Dialog.Description size="2" color="gray" mb="3">
          Bind a group of query-driven Data Lenses to a fixed ThingsDB collection scope.
        </Dialog.Description>

        {/* Pinned Group Name & Scope */}
        <Flex gap="3" mb="3" flexShrink="0">
          <Box style={{ flex: 1 }}>
            <Text as="label" size="1" weight="bold" mb="1" style={{ display: 'block' }}>
              Group Name
            </Text>
            <TextField.Root
              placeholder="e.g. MySQL Prod"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Box>

          <Box style={{ flex: 1 }}>
            <Text as="label" size="1" weight="bold" mb="1" style={{ display: 'block' }}>
              Collection Scope
            </Text>
            {collectionScopes.length > 0 ? (
              <Select.Root value={scope} onValueChange={setScope}>
                <Select.Trigger style={{ width: '100%' }} placeholder="Select collection scope..." />
                <Select.Content>
                  {collectionScopes.map((s) => (
                    <Select.Item key={s.name} value={s.name}>
                      {s.name}
                    </Select.Item>
                  ))}
                  {scope && !collectionScopes.some((s) => s.name === scope) && (
                    <Select.Item value={scope}>{scope}</Select.Item>
                  )}
                </Select.Content>
              </Select.Root>
            ) : (
              <TextField.Root
                placeholder="@collection:stuff"
                value={scope}
                onChange={(e) => setScope(e.target.value)}
              />
            )}
          </Box>
        </Flex>

        <Separator size="4" mb="3" />

        {/* Flexible Body */}
        <Tabs.Root
          value={activeTab}
          onValueChange={handleTabChange}
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: '1 1 0%',
            minHeight: 0,
          }}
        >
          <Tabs.List size="1" style={{ flexShrink: 0 }}>
            <Tabs.Trigger value="builder">
              <Flex align="center" gap="1">
                <ListBulletIcon width="12" height="12" />
                <span>Lenses ({lenses.length})</span>
              </Flex>
            </Tabs.Trigger>
            <Tabs.Trigger value="json">
              <Flex align="center" gap="1">
                <CodeIcon width="12" height="12" />
                <span>JSON Definition</span>
              </Flex>
            </Tabs.Trigger>
          </Tabs.List>

          <Box
            pt="3"
            style={{
              flex: '1 1 0%',
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <Tabs.Content
              value="builder"
              style={{
                flex: '1 1 0%',
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <ScrollArea type="auto" style={{ flex: '1 1 0%', minHeight: 0 }}>
                <Flex direction="column" gap="3" pr="3">
                  {lenses.map((lens, idx) => (
                    <LensEditorCard
                      key={lens.id}
                      lens={lens}
                      index={idx}
                      scope={scope}
                      canRemove={lenses.length > 1}
                      onChange={(updated) => updateLens(idx, updated)}
                      onRemove={() => removeLens(idx)}
                    />
                  ))}

                  <Button
                    size="1"
                    variant="soft"
                    color="iris"
                    onClick={() => setLenses((prev) => [...prev, createEmptyLens()])}
                    style={{ alignSelf: 'flex-start', cursor: 'pointer' }}
                  >
                    <PlusIcon width="12" height="12" />
                    Add Data Lens
                  </Button>
                </Flex>
              </ScrollArea>
            </Tabs.Content>

            <Tabs.Content
              value="json"
              style={{
                flex: '1 1 0%',
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <Text size="1" color="gray" style={{ flexShrink: 0 }}>
                Paste exported Data Lens JSON or a module&apos;s <code>ticode</code> block. Switching back to the Lenses tab validates and loads it into the form.
              </Text>
              <Box style={{ flex: '1 1 0%', minHeight: 0, position: 'relative' }}>
                <CodeMiniEditor
                  path={`.ticode-lens-group-${initialGroup?.id ?? 'new'}.json`}
                  language="json"
                  height="100%"
                  value={rawJson}
                  onChange={(val) => setRawJson(val)}
                />
              </Box>
            </Tabs.Content>
          </Box>
        </Tabs.Root>

        {/* Pinned Error & Footer */}
        {error && (
          <Callout.Root color="red" size="1" mt="3" style={{ flexShrink: 0 }}>
            <Callout.Icon>
              <ExclamationTriangleIcon />
            </Callout.Icon>
            <Callout.Text>{error}</Callout.Text>
          </Callout.Root>
        )}

        <Flex gap="2" justify="end" mt="3" flexShrink="0">
          <Dialog.Close>
            <Button variant="soft" color="gray" disabled={isSaving}>
              Cancel
            </Button>
          </Dialog.Close>
          <Button color="iris" onClick={() => void handleSave()} disabled={isSaving}>
            {isSaving ? 'Saving...' : initialGroup && !isNew ? 'Save Changes' : 'Create Group'}
          </Button>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}