import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Flex,
  Text,
  Badge,
  ScrollArea,
  DataList,
  TextField,
  IconButton,
  DropdownMenu,
} from '@radix-ui/themes';
import {
  CubeIcon,
  ArrowRightIcon,
  MagnifyingGlassIcon,
  Cross2Icon,
  InfoCircledIcon,
  PlusIcon,
  DotsVerticalIcon,
  Pencil1Icon,
  TrashIcon,
  Link2Icon,
  LinkBreak2Icon,
  LockOpen1Icon,
} from '@radix-ui/react-icons';
import Editor from '@monaco-editor/react';
import { determineCardinality } from '../../utils';
import { useActiveWorkspace, useTheme } from '../../hooks';
import type { Type, Relation, Definition } from '../../types';
import CodeActionModal from '../CodeActionModal';

interface TypeFieldsTabProps {
  tp: Type;
  scope: string;
  onNavigateToType: (name: string) => void;
  onRefreshType?: () => void;
}

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

/**
 * Relations in ThingsDB are only supported between nillable types ("Type?")
 * or restricted sets ("{Type}"), where Type starts with an uppercase letter.
 */
const RELATION_ELIGIBLE_RE = /^(?:[A-Z][a-zA-Z0-9_]*\?|\{[A-Z][a-zA-Z0-9_]*\})$/;
const READ_ONLY_FLAG_RE = /\(\s*ro\s*\)/;

function isRelationEligible(def: string): boolean {
  const cleaned = def.replace(/\([^)]*\)/g, '').trim();
  return RELATION_ELIGIBLE_RE.test(cleaned);
}

function isReadOnlyField(def: string): boolean {
  const cleaned = def.trim();
  if (cleaned === '#' || cleaned.startsWith('#(')) return false;
  return READ_ONLY_FLAG_RE.test(cleaned);
}

export default function TypeFieldsTab({
  tp,
  scope,
  onNavigateToType,
  onRefreshType,
}: TypeFieldsTabProps) {
  const { appearance } = useTheme();
  const { requireCommit, workspace } = useActiveWorkspace();

  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFields, setExpandedFields] = useState<Record<string, boolean>>({});
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);

  const getDefinitionString = (def: string | Definition | Definition[]): string => {
    if (typeof def === 'string') return def;
    try {
      return JSON.stringify(def);
    } catch {
      return '';
    }
  };

  const filtered = useMemo(() => {
    const cleanedQuery = searchQuery.trim().toLowerCase();
    const sorted = [...tp.fields].sort((a, b) => a[0].localeCompare(b[0]));
    if (!cleanedQuery) {
      return sorted;
    }

    return sorted.filter(([name, definition]) => {
      const nameMatch = name.toLowerCase().includes(cleanedQuery);
      const defString = getDefinitionString(definition).toLowerCase();
      return nameMatch || defString.includes(cleanedQuery);
    });
  }, [tp.fields, searchQuery]);

  const toggleFieldExpand = (name: string) => {
    setExpandedFields((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const escapedTypeName = tp.name.replace(/'/g, "\\'");

  const openAddFieldModal = () => {
    const initHintLines = tp.wrapOnly
      ? [`// Note: '${tp.name}' is wrap-only (WPO), so the optional initial value argument cannot be used`]
      : [
          `// Optional 5th argument: fixed initial value or per-instance migration closure:`,
          `//   mod_type('${escapedTypeName}', 'add', '<FIELD_NAME>', 'str', 'default');`,
          `//   mod_type('${escapedTypeName}', 'add', '<FIELD_NAME>', 'Chat', || Chat{});`,
        ];

    setActionModal({
      title: `Add Field to '${tp.name}'`,
      description: `Add a new property definition to type '${tp.name}' in ${scope}.`,
      initialCode: [
        `// Add a new property to '${tp.name}'`,
        ...initHintLines,
        `mod_type('${escapedTypeName}', 'add', '<FIELD_NAME>', 'str');`,
      ].join('\n'),
    });
  };

  const openModifyFieldModal = (fieldName: string, currentDef: string | Definition | Definition[]) => {
    const escapedField = fieldName.replace(/'/g, "\\'");
    const defLiteral =
      typeof currentDef === 'string'
        ? `'${currentDef.replace(/'/g, "\\'")}'`
        : JSON.stringify(currentDef);

    const migrationHint = tp.wrapOnly
      ? []
      : [
          `// To migrate to a stricter or different type, pass a closure as 5th argument:`,
          `//   mod_type('${escapedTypeName}', 'mod', '${escapedField}', '<NEW_DEF>', |item| item.${fieldName});`,
        ];

    setActionModal({
      title: `Modify Field '${tp.name}.${fieldName}'`,
      description: `Update the type definition for '${fieldName}' on '${tp.name}'.`,
      initialCode: [
        `// Modify definition of '${tp.name}.${fieldName}'`,
        ...migrationHint,
        `mod_type('${escapedTypeName}', 'mod', '${escapedField}', ${defLiteral});`,
      ].join('\n'),
    });
  };

  const openRenameFieldModal = (fieldName: string) => {
    const escapedField = fieldName.replace(/'/g, "\\'");
    setActionModal({
      title: `Rename Field '${tp.name}.${fieldName}'`,
      description: `Rename property '${fieldName}' on type '${tp.name}'.`,
      initialCode: [
        `// Rename '${tp.name}.${fieldName}'`,
        `mod_type('${escapedTypeName}', 'ren', '${escapedField}', '<NEW_FIELD_NAME>');`,
      ].join('\n'),
    });
  };

  const openDeleteFieldModal = (fieldName: string) => {
    const escapedField = fieldName.replace(/'/g, "\\'");
    setActionModal({
      title: `Delete Field '${tp.name}.${fieldName}'`,
      description: `Remove property '${fieldName}' from '${tp.name}' and all active instances.`,
      initialCode: [
        `// Warning: Removes '${fieldName}' from all active instances of '${tp.name}'`,
        `mod_type('${escapedTypeName}', 'del', '${escapedField}');`,
      ].join('\n'),
    });
  };

  const openAddRelationModal = (fieldName: string, fieldDef: string) => {
    const escapedField = fieldName.replace(/'/g, "\\'");
    setActionModal({
      title: `Create Relation on '${tp.name}.${fieldName}'`,
      description: `Link '${tp.name}.${fieldName}' (${fieldDef}) with a matching property on the target type.`,
      initialCode: [
        `// Create a relation between '${tp.name}.${fieldName}' (${fieldDef}) and a property on the target type`,
        `// Valid combinations: Type? <-> Type? (1:1), Type? <-> {Type} (1:N), {Type} <-> {Type} (N:N)`,
        `mod_type('${escapedTypeName}', 'rel', '${escapedField}', '<TARGET_PROPERTY>');`,
      ].join('\n'),
    });
  };

  const openRemoveRelationModal = (fieldName: string, relation: Relation) => {
    const escapedField = fieldName.replace(/'/g, "\\'");
    setActionModal({
      title: `Remove Relation on '${tp.name}.${fieldName}'`,
      description: `Unlink '${tp.name}.${fieldName}' from '${relation.type}.${relation.property}'.`,
      initialCode: [
        `// Remove existing relation between '${tp.name}.${fieldName}' and '${relation.type}.${relation.property}'`,
        `mod_type('${escapedTypeName}', 'rel', '${escapedField}', nil);`,
      ].join('\n'),
    });
  };

  const openNoReadOnlyModal = (fieldName: string) => {
    const escapedField = fieldName.replace(/'/g, "\\'");
    setActionModal({
      title: `Update Read-Only Field '${tp.name}.${fieldName}'`,
      description: `Temporarily lift the read-only (ro) restriction on '${fieldName}' while running a closure.`,
      initialCode: [
        `// Temporarily lift read-only (ro) restriction on '${tp.name}.${fieldName}'`,
        `mod_type('${escapedTypeName}', 'nro', '${escapedField}', || {`,
        `    // Update '${fieldName}' on your target instance(s), e.g.:`,
        `    // .my_instance.${fieldName} = <NEW_VALUE>;`,
        `    nil;`,
        `});`,
      ].join('\n'),
    });
  };

  const actionModalElement = actionModal && (
    <CodeActionModal
      open={true}
      onClose={(open) => {
        if (!open) setActionModal(null);
      }}
      title={actionModal.title}
      description={actionModal.description}
      scope={scope}
      initialCode={actionModal.initialCode}
      requireCommit={requireCommit}
      environment={workspace.type}
      onSuccess={() => {
        onRefreshType?.();
      }}
    />
  );

  if (tp.fields.length === 0) {
    return (
      <>
        <Flex direction="column" style={{ height: '100%' }}>
          <Flex justify="end" p="1">
            <Button
              size="1"
              variant="soft"
              color="iris"
              className="cursor-pointer"
              onClick={openAddFieldModal}
            >
              <PlusIcon width="13" height="13" />
              Add Field
            </Button>
          </Flex>
          <Flex align="center" justify="center" style={{ flexGrow: 1 }}>
            <Text size="2" style={{ fontStyle: 'italic', color: 'var(--gray-8)' }}>
              No fields defined on this type.
            </Text>
          </Flex>
        </Flex>
        {actionModalElement}
      </>
    );
  }

  return (
    <>
      <Flex
        direction="column"
        style={{
          height: '100%',
          maxHeight: '100%',
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        <Box style={{ flexGrow: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          {/* SEARCH & ADD BAR */}
          <Flex align="center" gap="2" m="1" style={{ flexShrink: 0 }}>
            <TextField.Root
              placeholder="Search name or definition..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
              }}
              size="1"
              style={{ flexGrow: 1 }}
            >
              <TextField.Slot>
                <MagnifyingGlassIcon height="14" width="14" />
              </TextField.Slot>
              {searchQuery && (
                <TextField.Slot style={{ paddingRight: '4px' }}>
                  <IconButton
                    size="1"
                    variant="ghost"
                    color="gray"
                    onClick={() => {
                      setSearchQuery('');
                    }}
                    style={{ cursor: 'pointer', height: '16px', width: '16px' }}
                  >
                    <Cross2Icon height="12" width="12" />
                  </IconButton>
                </TextField.Slot>
              )}
            </TextField.Root>

            <Button
              size="1"
              variant="soft"
              color="iris"
              className="cursor-pointer"
              onClick={openAddFieldModal}
              style={{ flexShrink: 0 }}
            >
              <PlusIcon width="13" height="13" />
              Add Field
            </Button>
          </Flex>

          <ScrollArea
            type="auto"
            scrollbars="vertical"
            style={{
              flexGrow: 1,
              height: '100%',
              border: '1px solid var(--gray-4)',
              borderRadius: 'var(--radius-3)',
              backgroundColor: 'var(--gray-1)',
            }}
          >
            {searchQuery && filtered.length === 0 ? (
              <Flex
                align="center"
                justify="center"
                direction="column"
                gap="2"
                style={{ height: '140px', color: 'var(--gray-8)' }}
              >
                <InfoCircledIcon width="18" height="18" style={{ opacity: 0.6 }} />
                <Text size="1" style={{ fontStyle: 'italic' }}>
                  No fields found matching "{searchQuery}"
                </Text>
              </Flex>
            ) : (
              <DataList.Root
                mt="3"
                size="1"
                style={
                  {
                    '--data-list-label-width': 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                  } as React.CSSProperties
                }
              >
                {filtered.map(([name, definition]) => {
                  const relation: Relation | undefined = tp.relations[name];

                  const isComplex = typeof definition !== 'string';
                  const isRowOpen = expandedFields[name];

                  const stringifiedThisDef = getDefinitionString(definition);
                  const cardinality = relation
                    ? determineCardinality(stringifiedThisDef, relation.definition)
                    : null;

                  const canAddRelation =
                    !relation && typeof definition === 'string' && isRelationEligible(definition);
                  const isReadOnly =
                    typeof definition === 'string' && isReadOnlyField(definition);

                  const cardinalityColor =
                    cardinality === '1:1'
                      ? 'iris'
                      : cardinality === '1:N'
                        ? 'orange'
                        : cardinality === 'N:1'
                          ? 'yellow'
                          : 'pink';

                  return (
                    <React.Fragment key={name}>
                      <DataList.Item
                        onClick={() => {
                          if (isComplex) toggleFieldExpand(name);
                        }}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '180px 200px minmax(0, 1fr) auto',
                          alignItems: 'center',
                          gap: '12px',
                          paddingBlock: '6px',
                          paddingInline: '12px',
                          borderBottom: isRowOpen ? 'none' : '1px solid var(--gray-3)',
                          cursor: isComplex ? 'pointer' : 'default',
                          backgroundColor: isRowOpen ? 'var(--gray-2)' : 'transparent',
                          userSelect: 'none',
                        }}
                      >
                        <DataList.Label style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
                          <Text
                            size="1"
                            weight="bold"
                            style={{
                              fontFamily: 'monospace',
                              color: 'var(--gray-12)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {name}
                          </Text>
                        </DataList.Label>

                        <Text
                          size="1"
                          style={{
                            fontFamily: 'monospace',
                            color: isComplex ? 'var(--iris-9)' : 'var(--gray-10)',
                            fontWeight: isComplex ? 600 : 400,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {isComplex ? (Array.isArray(definition) ? '[{…}]' : '{…}') : definition}
                        </Text>

                        <DataList.Value style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
                          {relation ? (
                            <Flex
                              align="center"
                              gap="2"
                              style={{ width: '100%' }}
                              onClick={(e) => {
                                e.stopPropagation();
                              }}
                            >
                              <Badge
                                size="1"
                                color={cardinalityColor}
                                variant="surface"
                                style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 'bold' }}
                              >
                                {cardinality}
                              </Badge>

                              <Flex
                                align="center"
                                gap="1"
                                onClick={() => {
                                  onNavigateToType(relation.type);
                                }}
                                style={{
                                  cursor: 'pointer',
                                  padding: '2px 6px',
                                  borderRadius: 'var(--radius-1)',
                                  backgroundColor: 'var(--iris-1)',
                                  border: '1px solid var(--iris-4)',
                                  transition: 'all 0.15s ease',
                                  maxWidth: '100%',
                                  overflow: 'hidden',
                                }}
                                className="hover:bg-iris-2 hover:border-iris-5 active:scale-95"
                              >
                                <CubeIcon
                                  width="13"
                                  height="13"
                                  color="var(--iris-8)"
                                  style={{ flexShrink: 0 }}
                                />
                                <Text
                                  size="1"
                                  weight="bold"
                                  style={{
                                    color: 'var(--iris-11)',
                                    fontFamily: 'monospace',
                                    textOverflow: 'ellipsis',
                                    overflow: 'hidden',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {relation.type}
                                </Text>
                                <ArrowRightIcon
                                  width="11"
                                  height="11"
                                  color="var(--iris-7)"
                                  style={{ flexShrink: 0, marginLeft: '2px' }}
                                />
                                <Text
                                  size="1"
                                  style={{
                                    color: 'var(--gray-9)',
                                    fontFamily: 'monospace',
                                    textOverflow: 'ellipsis',
                                    overflow: 'hidden',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  .{relation.property}
                                </Text>
                              </Flex>
                            </Flex>
                          ) : (
                            <Text size="1" color="gray" style={{ fontStyle: 'italic', opacity: 0.35 }}>
                              none
                            </Text>
                          )}
                        </DataList.Value>

                        {/* FIELD ACTIONS MENU */}
                        <Box
                          onClick={(e) => {
                            e.stopPropagation();
                          }}
                        >
                          <DropdownMenu.Root>
                            <DropdownMenu.Trigger>
                              <IconButton
                                size="1"
                                variant="ghost"
                                color="gray"
                                aria-label={`Actions for field ${name}`}
                                className="cursor-pointer"
                              >
                                <DotsVerticalIcon width="13" height="13" />
                              </IconButton>
                            </DropdownMenu.Trigger>

                            <DropdownMenu.Content size="1">
                              <DropdownMenu.Item
                                className="cursor-pointer"
                                onSelect={() => openModifyFieldModal(name, definition)}
                              >
                                <Pencil1Icon width="12" height="12" />
                                Modify definition
                              </DropdownMenu.Item>

                              <DropdownMenu.Item
                                className="cursor-pointer"
                                onSelect={() => openRenameFieldModal(name)}
                              >
                                <Pencil1Icon width="12" height="12" />
                                Rename field
                              </DropdownMenu.Item>

                              {canAddRelation && typeof definition === 'string' && (
                                <DropdownMenu.Item
                                  className="cursor-pointer"
                                  onSelect={() => openAddRelationModal(name, definition)}
                                >
                                  <Link2Icon width="12" height="12" />
                                  Create relation…
                                </DropdownMenu.Item>
                              )}

                              {relation && (
                                <DropdownMenu.Item
                                  color="amber"
                                  className="cursor-pointer"
                                  onSelect={() => openRemoveRelationModal(name, relation)}
                                >
                                  <LinkBreak2Icon width="12" height="12" />
                                  Remove relation
                                </DropdownMenu.Item>
                              )}

                              {isReadOnly && (
                                <DropdownMenu.Item
                                  color="iris"
                                  className="cursor-pointer"
                                  onSelect={() => openNoReadOnlyModal(name)}
                                >
                                  <LockOpen1Icon width="12" height="12" />
                                  Edit read-only value (nro)…
                                </DropdownMenu.Item>
                              )}

                              <DropdownMenu.Separator />

                              <DropdownMenu.Item
                                color="red"
                                className="cursor-pointer"
                                onSelect={() => openDeleteFieldModal(name)}
                              >
                                <TrashIcon width="12" height="12" />
                                Delete field
                              </DropdownMenu.Item>
                            </DropdownMenu.Content>
                          </DropdownMenu.Root>
                        </Box>
                      </DataList.Item>

                      {isComplex && isRowOpen && (
                        <Box
                          px="3"
                          pb="3"
                          style={{
                            backgroundColor: 'var(--gray-2)',
                            borderBottom: '1px solid var(--gray-3)',
                          }}
                        >
                          <Box
                            style={{
                              marginLeft: '28px',
                              height: '140px',
                              border: '1px solid var(--gray-4)',
                              borderRadius: 'var(--radius-2)',
                              overflow: 'hidden',
                            }}
                          >
                            <Editor
                              theme={appearance === 'dark' ? 'ticode-dark' : 'ticode-light'}
                              language="json"
                              path={`.ticode-complex-field-def-${tp.name}-${name}.json`}
                              value={JSON.stringify(definition, null, 2)}
                              options={{
                                readOnly: true,
                                domReadOnly: true,
                                fontSize: 11,
                                fontFamily: 'monospace',
                                minimap: { enabled: false },
                                automaticLayout: true,
                                folding: false,
                                lineNumbers: 'off',
                                scrollbar: { vertical: 'visible', horizontal: 'visible' },
                                tabSize: 2,
                              }}
                            />
                          </Box>
                        </Box>
                      )}
                    </React.Fragment>
                  );
                })}
              </DataList.Root>
            )}
          </ScrollArea>
        </Box>
      </Flex>
      {actionModalElement}
    </>
  );
}