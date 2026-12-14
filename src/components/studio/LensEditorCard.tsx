import { useState } from 'react';
import { Flex, Box, Text, TextField, Button, IconButton, Badge } from '@radix-ui/themes';
import {
  PlusIcon,
  TrashIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  PlayIcon,
  Cross2Icon,
} from '@radix-ui/react-icons';
import LensActionsEditor from './LensActionsEditor';
import type { DataLensDefinition } from '../../types';
import CodeMiniEditor from '../CodeMiniEditor';
import { useActiveWorkspace, useWebSocket } from '../../hooks';
import { runLensTestPipeline, type LensTestStep } from '../../utils/testDataLens';
import { createEmptyLens } from '../../utils/dataLens';

export interface LensEditorCardProps {
  lens: DataLensDefinition;
  scope: string;
  index: number;
  depth?: number;
  parentIdVar?: string;
  canRemove: boolean;
  onChange: (updated: DataLensDefinition) => void;
  onRemove: () => void;
}

export default function LensEditorCard({
  lens,
  scope,
  index,
  depth = 0,
  parentIdVar,
  canRemove,
  onChange,
  onRemove,
}: LensEditorCardProps) {
  const [isCollapsed, setIsCollapsed] = useState(
    Boolean(lens.name.trim() && lens.query.trim()) && depth === 0
  );
  const [showChildren, setShowChildren] = useState(Boolean(lens.children?.length));

  const { workspace } = useActiveWorkspace();
  const { emit } = useWebSocket();
  const [isTesting, setIsTesting] = useState(false);
  const [testSteps, setTestSteps] = useState<LensTestStep[] | null>(null);

  const handleTestLens = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!lens.query.trim() || !scope.trim()) return;
    setIsTesting(true);
    setTestSteps(null);

    try {
      const steps = await runLensTestPipeline(
        lens,
        scope.trim(),
        async (targetScope, code, vars) => {
          const res = await emit<{ data: unknown; error?: string }>(
            'EXEC_CODE',
            {
              id: workspace.id,
              scope: targetScope,
              code,
              vars,
            },
            true
          );
          if (res?.error) throw new Error(res.error);
          return res?.data ?? res;
        }
      );
      setTestSteps(steps);
    } finally {
      setIsTesting(false);
    }
  };

  const patchLens = (patch: Partial<DataLensDefinition>) => {
    onChange({ ...lens, ...patch });
  };

  const handleAddChild = () => {
    setShowChildren(true);
    patchLens({
      children: [...(lens.children ?? []), createEmptyLens()],
    });
  };

  const handleUpdateChild = (childIdx: number, updatedChild: DataLensDefinition) => {
    const nextChildren = (lens.children ?? []).map((c, idx) =>
      idx === childIdx ? updatedChild : c
    );
    patchLens({ children: nextChildren });
  };

  const handleRemoveChild = (childIdx: number) => {
    const nextChildren = (lens.children ?? []).filter((_, idx) => idx !== childIdx);
    patchLens({ children: nextChildren.length > 0 ? nextChildren : undefined });
  };

  const idVarName = lens.idField?.trim() || 'id';

  return (
    <Box
      p="3"
      style={{
        backgroundColor: depth === 0 ? 'var(--gray-2)' : 'var(--gray-3)',
        borderRadius: 'var(--radius-2)',
        border: '1px solid var(--gray-4)',
      }}
    >
      {/* Card Header (Click to collapse/expand) */}
      <Flex
        justify="between"
        align="center"
        mb={!isCollapsed || testSteps ? '2' : '0'}
        onClick={() => setIsCollapsed((prev) => !prev)}
        style={{ cursor: 'pointer', userSelect: 'none' }}
      >
        <Flex align="center" gap="2">
          {isCollapsed ? (
            <ChevronRightIcon width="12" height="12" color="var(--gray-10)" />
          ) : (
            <ChevronDownIcon width="12" height="12" color="var(--gray-10)" />
          )}
          <Text size="1" weight="bold" color="gray">
            {depth === 0 ? `LENS #${index + 1}` : `CHILD LENS #${index + 1}`}
          </Text>
          {lens.name.trim() && (
            <Badge size="1" variant="soft" color="iris">
              {lens.name.trim()}
            </Badge>
          )}
          {isCollapsed && lens.children && lens.children.length > 0 && (
            <Badge size="1" variant="outline" color="gray">
              +{lens.children.length} child{lens.children.length > 1 ? 'ren' : ''}
            </Badge>
          )}
        </Flex>

        <Flex align="center" gap="1" onClick={(e) => e.stopPropagation()}>
          {depth === 0 && (
            <Button
              size="1"
              variant="soft"
              color="green"
              loading={isTesting}
              disabled={!lens.query.trim() || !scope.trim()}
              onClick={(e) => void handleTestLens(e)}
              style={{ cursor: 'pointer' }}
            >
              <PlayIcon width="11" height="11" />
              Test
            </Button>
          )}
          {canRemove && (
            <IconButton
              size="1"
              variant="ghost"
              color="red"
              title="Remove Lens"
              onClick={onRemove}
              style={{ cursor: 'pointer' }}
            >
              <TrashIcon width="12" height="12" />
            </IconButton>
          )}
        </Flex>
      </Flex>

      {/* Test Results (Visible even when collapsed) */}
      {testSteps && (
        <Box
          mb={!isCollapsed ? '2' : '0'}
          p="2"
          style={{
            backgroundColor: 'var(--color-panel-solid)',
            borderRadius: 'var(--radius-2)',
            border: '1px solid var(--gray-4)',
          }}
        >
          <Flex justify="between" align="center" mb="1">
            <Text size="1" weight="bold" color="gray">
              Test Results
            </Text>
            <IconButton
              size="1"
              variant="ghost"
              color="gray"
              onClick={() => setTestSteps(null)}
              style={{ height: '16px', width: '16px', cursor: 'pointer' }}
            >
              <Cross2Icon width="10" height="10" />
            </IconButton>
          </Flex>

          <Flex direction="column" gap="1">
            {testSteps.map((step) => (
              <Flex key={step.id} align="center" gap="2">
                <Badge
                  size="1"
                  variant="soft"
                  color={
                    step.status === 'success'
                      ? 'green'
                      : step.status === 'warning'
                        ? 'amber'
                        : 'red'
                  }
                >
                  {step.status === 'success' ? 'OK' : step.status === 'warning' ? 'WARN' : 'ERR'}
                </Badge>
                <Text size="1" style={{ fontFamily: 'var(--code-font-family)' }}>
                  {step.label}
                </Text>
                <Text size="1" color="gray">
                  → {step.detail}
                </Text>
              </Flex>
            ))}
          </Flex>
        </Box>
      )}

      {/* Collapsible Body */}
      {!isCollapsed && (
        <Flex direction="column" gap="2">
          <Flex gap="2">
            <Box style={{ flex: 2 }}>
              <Text size="1" color="gray">
                Name
              </Text>
              <TextField.Root
                size="1"
                placeholder={depth === 0 ? 'e.g. Tables' : 'e.g. Columns'}
                value={lens.name}
                onChange={(e) => patchLens({ name: e.target.value })}
              />
            </Box>
            <Box style={{ flex: 1 }}>
              <Text size="1" color="gray">
                ID Field (default: id)
              </Text>
              <TextField.Root
                size="1"
                placeholder="id"
                value={lens.idField ?? ''}
                onChange={(e) => patchLens({ idField: e.target.value })}
              />
            </Box>
          </Flex>

          {/* Query */}
          <Box>
            <Text size="1" color="gray" mb="1" style={{ display: 'block' }}>
              {parentIdVar ? (
                <>
                  Query (returns list of objects — injects parent <code>{parentIdVar}</code>)
                </>
              ) : (
                'Query (returns list of objects)'
              )}
            </Text>
            <CodeMiniEditor
              path={`.ticode-lens-${lens.id}-query.ti`}
              height="90px"
              value={lens.query}
              onChange={(val) => patchLens({ query: val })}
            />
          </Box>

          {/* Inspect Query */}
          <Box>
            <Text size="1" color="gray" mb="1" style={{ display: 'block' }}>
              Inspect Query (optional — injects <code>{idVarName}</code>)
            </Text>
            <CodeMiniEditor
              path={`.ticode-lens-${lens.id}-inspect.ti`}
              height="56px"
              value={lens.inspect ?? ''}
              onChange={(val) => patchLens({ inspect: val })}
            />
          </Box>

          {/* Actions */}
          <LensActionsEditor
            lensId={lens.id}
            actions={lens.actions}
            idVarName={idVarName}
            parentIdVar={parentIdVar}
            onChange={(actions) => patchLens({ actions })}
          />

          {/* Nested Child Lenses */}
          <Box pt="1">
            <Flex align="center" justify="between">
              <Flex
                align="center"
                gap="1"
                onClick={() => setShowChildren((prev) => !prev)}
                style={{ cursor: 'pointer', userSelect: 'none' }}
              >
                {showChildren ? (
                  <ChevronDownIcon width="12" height="12" color="var(--gray-10)" />
                ) : (
                  <ChevronRightIcon width="12" height="12" color="var(--gray-10)" />
                )}
                <Text size="1" weight="medium" color="gray">
                  Child Lenses ({lens.children?.length ?? 0})
                </Text>
              </Flex>

              <Button
                size="1"
                variant="ghost"
                color="iris"
                onClick={handleAddChild}
                style={{ cursor: 'pointer' }}
              >
                <PlusIcon width="11" height="11" />
                Add Child Lens
              </Button>
            </Flex>

            {showChildren && lens.children && lens.children.length > 0 && (
              <Flex
                direction="column"
                gap="2"
                mt="2"
                pl="3"
                style={{ borderLeft: '2px solid var(--iris-6)' }}
              >
                {lens.children.map((child, childIdx) => (
                  <LensEditorCard
                    key={child.id}
                    lens={child}
                    scope={scope}
                    index={childIdx}
                    depth={depth + 1}
                    parentIdVar={idVarName}
                    canRemove={true}
                    onChange={(updatedChild) => handleUpdateChild(childIdx, updatedChild)}
                    onRemove={() => handleRemoveChild(childIdx)}
                  />
                ))}
              </Flex>
            )}
          </Box>
        </Flex>
      )}
    </Box>
  );
}