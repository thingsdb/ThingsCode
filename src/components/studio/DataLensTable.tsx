import { Fragment, useState, useEffect, useCallback, useMemo } from 'react';
import {
  Flex,
  Box,
  Text,
  TextField,
  Button,
  IconButton,
  Table,
  Badge,
  Tabs,
  Callout,
  Spinner,
} from '@radix-ui/themes';
import {
  PlusIcon,
  TrashIcon,
  UpdateIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ExclamationTriangleIcon,
  MagnifyingGlassIcon,
  TableIcon,
  Cross2Icon,
} from '@radix-ui/react-icons';
import { useActiveWorkspace, useWebSocket } from '../../hooks';
import CodeActionModal from '../CodeActionModal';
import DataLensInspectPanel from './DataLensInspectPanel';
import {
  buildDeleteActionVars,
  extractTableColumns,
  formatCellValue,
  interpolateRowTemplate,
  type LensRow,
} from '../../utils/dataLensQuery';
import type { DataLensDefinition } from '../../types';

export interface DataLensTableProps {
  scope: string;
  lens: DataLensDefinition;
  parentIdVar?: string;
  parentIdValue?: unknown;
  depth?: number;
}

interface PendingCodeAction {
  title: string;
  description?: string;
  initialCode: string;
  vars: Record<string, unknown> | null;
  confirmColor?: 'iris' | 'red';
}

export default function DataLensTable({
  scope,
  lens,
  parentIdVar,
  parentIdValue,
  depth = 0,
}: DataLensTableProps) {
  const { workspace } = useActiveWorkspace();
  const { emit } = useWebSocket();

  const [rows, setRows] = useState<LensRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedRowKeys, setExpandedRowKeys] = useState<Record<string, boolean>>({});
  const [pendingAction, setPendingAction] = useState<PendingCodeAction | null>(null);

  const idField = lens.idField?.trim() || 'id';
  const hasInspect = Boolean(lens.inspect?.trim());
  const children = lens.children ?? [];
  const isExpandable = hasInspect || children.length > 0;
  const hasDelete = Boolean(lens.actions?.delete?.initialCode?.trim());
  const hasCreate = Boolean(lens.actions?.create?.initialCode?.trim());

  const queryRows = useCallback(async (): Promise<LensRow[]> => {
    const queryVars =
      parentIdVar && parentIdValue !== undefined
        ? { [parentIdVar]: parentIdValue }
        : null;

    const res = await emit<{ data?: unknown; result?: unknown; error?: string }>(
      'EXEC_CODE',
      {
        id: workspace.id,
        scope,
        code: lens.query,
        vars: queryVars,
      },
      true
    );

    if (res?.error) {
      throw new Error(res.error);
    }

    const payload =
      res?.data !== undefined ? res.data : res?.result !== undefined ? res.result : res;

    if (!Array.isArray(payload)) {
      throw new Error(
        `Lens "${lens.name}" query must return a list of objects (got ${payload === null ? 'nil' : typeof payload}).`
      );
    }

    return payload.filter(
      (item): item is LensRow => typeof item === 'object' && item !== null
    );
  }, [emit, workspace.id, scope, lens.query, lens.name, parentIdVar, parentIdValue]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const nextRows = await queryRows();
        if (!cancelled) {
          setRows(nextRows);
          setError(null);
          setExpandedRowKeys({});
          setSearchQuery('');
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to execute lens query.');
          setRows([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [queryRows]);

  const handleRefresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const nextRows = await queryRows();
      setRows(nextRows);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to execute lens query.');
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredRows = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    if (!term) return rows;

    return rows.filter((row) =>
      Object.values(row).some((val) => {
        if (val === null || val === undefined) return 'nil'.includes(term);
        const formatted = formatCellValue(val).toLowerCase();
        if (formatted.includes(term)) return true;
        if (typeof val === 'object') {
          return JSON.stringify(val).toLowerCase().includes(term);
        }
        return false;
      })
    );
  }, [rows, searchQuery]);

  const getRowKey = (row: LensRow, index: number): string => {
    const rawKey = row[idField];
    return rawKey !== undefined && rawKey !== null ? String(rawKey) : `row-${index}`;
  };

  const toggleRow = (rowKey: string) => {
    setExpandedRowKeys((prev) => ({
      ...prev,
      [rowKey]: !prev[rowKey],
    }));
  };

  const handleOpenCreate = () => {
    const createCfg = lens.actions?.create;
    if (!createCfg) return;

    const createVars =
      parentIdVar && parentIdValue !== undefined
        ? { [parentIdVar]: parentIdValue }
        : null;

    setPendingAction({
      title: createCfg.title?.trim() || createCfg.label?.trim() || `Create ${lens.name}`,
      description: createCfg.description,
      initialCode: createCfg.initialCode,
      vars: createVars,
      confirmColor: 'iris',
    });
  };

  const handleOpenDelete = (e: React.MouseEvent, row: LensRow) => {
    e.stopPropagation();
    const deleteCfg = lens.actions?.delete;
    if (!deleteCfg) return;

    const deleteVars = buildDeleteActionVars(lens, row, parentIdVar, parentIdValue);

    setPendingAction({
      title: deleteCfg.title?.trim() || `Delete from ${lens.name}`,
      description: interpolateRowTemplate(deleteCfg.description, row),
      initialCode: deleteCfg.initialCode,
      vars: Object.keys(deleteVars).length > 0 ? deleteVars : null,
      confirmColor: 'red',
    });
  };

  const varsParsed = useMemo(() => {
    return pendingAction?.vars ? JSON.stringify(pendingAction.vars) : undefined;
  }, [pendingAction]);

  // Derive columns from `rows` so column headers don't flicker or vanish while filtering
  const columns = useMemo(() => extractTableColumns(rows, idField), [rows, idField]);
  const totalColSpan =
    columns.length + (isExpandable ? 1 : 0) + (hasDelete ? 1 : 0);

  const isFiltering = searchQuery.trim().length > 0;

  return (
    <Flex direction="column" gap="2" style={{ width: '100%' }}>
      {/* Toolbar */}
      <Flex justify="between" align="center" gap="2" wrap="wrap">
        <Flex align="center" gap="2">
          {depth > 0 && (
            <Text size="2" weight="bold">
              {lens.name}
            </Text>
          )}
          <Badge size="1" variant="soft" color="gray">
            {loading
              ? '...'
              : isFiltering
                ? `${filteredRows.length} / ${rows.length} row${rows.length === 1 ? '' : 's'}`
                : `${rows.length} row${rows.length === 1 ? '' : 's'}`}
          </Badge>
        </Flex>

        <Flex align="center" gap="2">
          {rows.length > 0 && (
            <Box style={{ width: '220px' }}>
              <TextField.Root
                size="1"
                placeholder={`Filter ${lens.name.toLowerCase()}...`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              >
                <TextField.Slot>
                  <MagnifyingGlassIcon width="12" height="12" />
                </TextField.Slot>
                {isFiltering && (
                  <TextField.Slot>
                    <IconButton
                      size="1"
                      variant="ghost"
                      color="gray"
                      title="Clear filter"
                      onClick={() => setSearchQuery('')}
                      style={{ cursor: 'pointer' }}
                    >
                      <Cross2Icon width="11" height="11" />
                    </IconButton>
                  </TextField.Slot>
                )}
              </TextField.Root>
            </Box>
          )}

          <Button
            size="1"
            variant="soft"
            color="gray"
            disabled={loading}
            onClick={() => void handleRefresh()}
            style={{ cursor: 'pointer' }}
          >
            <UpdateIcon width="12" height="12" className={loading ? 'animate-spin' : ''} />
            Refresh
          </Button>

          {hasCreate && (
            <Button
              size="1"
              variant="solid"
              color="iris"
              onClick={handleOpenCreate}
              style={{ cursor: 'pointer' }}
            >
              <PlusIcon width="12" height="12" />
              {lens.actions?.create?.label?.trim() || `New ${lens.name}`}
            </Button>
          )}
        </Flex>
      </Flex>

      {/* Error State */}
      {error && (
        <Callout.Root color="red" size="1">
          <Callout.Icon>
            <ExclamationTriangleIcon />
          </Callout.Icon>
          <Callout.Text>{error}</Callout.Text>
        </Callout.Root>
      )}

      {/* Data Table */}
      {loading && rows.length === 0 ? (
        <Flex align="center" gap="2" py="4" justify="center">
          <Spinner size="2" />
          <Text size="2" color="gray">
            Running {lens.name} query...
          </Text>
        </Flex>
      ) : !error && rows.length === 0 ? (
        <Box
          p="4"
          style={{
            border: '1px dashed var(--gray-5)',
            borderRadius: 'var(--radius-2)',
            textAlign: 'center',
          }}
        >
          <Text size="2" color="gray">
            No rows returned for {lens.name}.
          </Text>
        </Box>
      ) : !error && filteredRows.length === 0 ? (
        <Box
          p="4"
          style={{
            border: '1px dashed var(--gray-5)',
            borderRadius: 'var(--radius-2)',
            textAlign: 'center',
          }}
        >
          <Flex direction="column" align="center" gap="2">
            <Text size="2" color="gray">
              No rows matching &ldquo;{searchQuery.trim()}&rdquo;.
            </Text>
            <Button
              size="1"
              variant="soft"
              color="gray"
              onClick={() => setSearchQuery('')}
              style={{ cursor: 'pointer' }}
            >
              Clear filter
            </Button>
          </Flex>
        </Box>
      ) : (
        filteredRows.length > 0 && (
          <Table.Root variant="surface" size="1">
            <Table.Header>
              <Table.Row>
                {isExpandable && <Table.ColumnHeaderCell style={{ width: '32px' }} />}
                {columns.map((col) => (
                  <Table.ColumnHeaderCell key={col}>
                    <Flex align="center" gap="1">
                      <span>{col}</span>
                      {col === idField && (
                        <Badge size="1" variant="soft" color="iris">
                          key
                        </Badge>
                      )}
                    </Flex>
                  </Table.ColumnHeaderCell>
                ))}
                {hasDelete && (
                  <Table.ColumnHeaderCell style={{ width: '44px', textAlign: 'right' }} />
                )}
              </Table.Row>
            </Table.Header>

            <Table.Body>
              {filteredRows.map((row, idx) => {
                const rowKey = getRowKey(row, idx);
                const rowIdValue = row[idField];
                const isExpanded = Boolean(expandedRowKeys[rowKey]);
                const defaultTab = hasInspect
                  ? 'inspect'
                  : children[0]
                    ? `child-${children[0].id}`
                    : 'inspect';

                return (
                  <Fragment key={rowKey}>
                    <Table.Row
                      onClick={() => {
                        if (isExpandable) toggleRow(rowKey);
                      }}
                      style={{
                        cursor: isExpandable ? 'pointer' : 'default',
                        backgroundColor: isExpanded ? 'var(--iris-2)' : undefined,
                      }}
                    >
                      {isExpandable && (
                        <Table.Cell>
                          {isExpanded ? (
                            <ChevronDownIcon width="12" height="12" />
                          ) : (
                            <ChevronRightIcon width="12" height="12" />
                          )}
                        </Table.Cell>
                      )}

                      {columns.map((col) => {
                        const val = row[col];
                        const isBool = typeof val === 'boolean';
                        return (
                          <Table.Cell key={col}>
                            {isBool ? (
                              <Badge size="1" variant="soft" color={val ? 'green' : 'gray'}>
                                {String(val)}
                              </Badge>
                            ) : (
                              <Text
                                size="1"
                                style={{
                                  fontFamily:
                                    col === idField || typeof val === 'number'
                                      ? 'var(--code-font-family)'
                                      : undefined,
                                }}
                              >
                                {formatCellValue(val)}
                              </Text>
                            )}
                          </Table.Cell>
                        );
                      })}

                      {hasDelete && (
                        <Table.Cell style={{ textAlign: 'right' }}>
                          <IconButton
                            size="1"
                            variant="ghost"
                            color="red"
                            title="Delete Row"
                            onClick={(e) => handleOpenDelete(e, row)}
                            style={{ cursor: 'pointer' }}
                          >
                            <TrashIcon width="12" height="12" />
                          </IconButton>
                        </Table.Cell>
                      )}
                    </Table.Row>

                    {/* Expanded Drawer: Inspect & Child Lenses */}
                    {isExpandable && isExpanded && (
                      <Table.Row>
                        <Table.Cell
                          colSpan={totalColSpan}
                          style={{
                            backgroundColor: 'var(--gray-2)',
                            padding: '12px 16px',
                          }}
                        >
                          <Tabs.Root defaultValue={defaultTab}>
                            <Tabs.List size="1">
                              {hasInspect && (
                                <Tabs.Trigger value="inspect">
                                  <Flex align="center" gap="1">
                                    <MagnifyingGlassIcon width="11" height="11" />
                                    <span>Inspect</span>
                                  </Flex>
                                </Tabs.Trigger>
                              )}
                              {children.map((child) => (
                                <Tabs.Trigger key={child.id} value={`child-${child.id}`}>
                                  <Flex align="center" gap="1">
                                    <TableIcon width="11" height="11" />
                                    <span>{child.name}</span>
                                  </Flex>
                                </Tabs.Trigger>
                              ))}
                            </Tabs.List>

                            <Box pt="3">
                              {hasInspect && lens.inspect && (
                                <Tabs.Content value="inspect">
                                  <DataLensInspectPanel
                                    scope={scope}
                                    inspectQuery={lens.inspect}
                                    idField={idField}
                                    idValue={rowIdValue}
                                  />
                                </Tabs.Content>
                              )}

                              {children.map((child) => (
                                <Tabs.Content key={child.id} value={`child-${child.id}`}>
                                  <DataLensTable
                                    scope={scope}
                                    lens={child}
                                    parentIdVar={idField}
                                    parentIdValue={rowIdValue}
                                    depth={depth + 1}
                                  />
                                </Tabs.Content>
                              ))}
                            </Box>
                          </Tabs.Root>
                        </Table.Cell>
                      </Table.Row>
                    )}
                  </Fragment>
                );
              })}
            </Table.Body>
          </Table.Root>
        )
      )}

      {/* CodeActionModal for Create & Delete */}
      {pendingAction && (
        <CodeActionModal
          open={Boolean(pendingAction)}
          onClose={(open) => {
            if (!open) setPendingAction(null);
          }}
          scope={scope}
          title={pendingAction.title}
          description={pendingAction.description}
          initialCode={pendingAction.initialCode}
          vars={varsParsed}
          onSuccess={() => {
            setPendingAction(null);
            void handleRefresh();
          }}
        />
      )}
    </Flex>
  );
}