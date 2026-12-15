import { useState } from 'react';
import { Flex, Box, Text, TextField, Button, Separator, Badge } from '@radix-ui/themes';
import {
  PlusIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  LightningBoltIcon,
} from '@radix-ui/react-icons';
import type { DataLensActions, DataLensCodeAction } from '../../types';
import CodeMiniEditor from '../common/CodeMiniEditor';

export interface LensActionsEditorProps {
  lensId: string;
  actions?: DataLensActions;
  idVarName: string;
  parentIdVar?: string;
  onChange: (actions: DataLensActions | undefined) => void;
}

export default function LensActionsEditor({
  lensId,
  actions,
  idVarName,
  parentIdVar,
  onChange,
}: LensActionsEditorProps) {
  const hasInitialActions = Boolean(
    actions?.create?.initialCode || actions?.delete?.initialCode
  );
  const [isOpen, setIsOpen] = useState(hasInitialActions);

  const hasDistinctParentVar = Boolean(parentIdVar && parentIdVar !== idVarName);

  const patchAction = (
    kind: 'create' | 'delete',
    patch: Partial<DataLensCodeAction> | null
  ) => {
    const current = actions ?? {};
    if (patch === null) {
      const next = { ...current };
      delete next[kind];
      onChange(Object.keys(next).length > 0 ? next : undefined);
      return;
    }

    const existing = current[kind] ?? { initialCode: '' };
    onChange({
      ...current,
      [kind]: { ...existing, ...patch },
    });
  };

  return (
    <Box pt="1">
      <Flex
        align="center"
        justify="between"
        onClick={() => setIsOpen((prev) => !prev)}
        style={{ cursor: 'pointer', userSelect: 'none' }}
      >
        <Flex align="center" gap="1">
          {isOpen ? (
            <ChevronDownIcon width="12" height="12" color="var(--gray-10)" />
          ) : (
            <ChevronRightIcon width="12" height="12" color="var(--gray-10)" />
          )}
          <LightningBoltIcon width="11" height="11" color="var(--iris-10)" />
          <Text size="1" weight="medium" color="gray">
            Actions (Create / Delete)
          </Text>
          {(actions?.create || actions?.delete) && (
            <Badge size="1" variant="soft" color="iris">
              {[actions?.create && 'create', actions?.delete && 'delete']
                .filter(Boolean)
                .join(', ')}
            </Badge>
          )}
        </Flex>
      </Flex>

      {isOpen && (
        <Flex
          direction="column"
          gap="2"
          mt="2"
          p="2"
          style={{
            backgroundColor: 'var(--color-panel-solid)',
            borderRadius: 'var(--radius-2)',
            border: '1px solid var(--gray-4)',
          }}
        >
          {/* Create Action */}
          <Box>
            <Flex justify="between" align="center" mb="1">
              <Text size="1" weight="bold" color="gray">
                {parentIdVar ? (
                  <>
                    Create Action (injects parent <code>{parentIdVar}</code>)
                  </>
                ) : (
                  'Create Action'
                )}
              </Text>
              {actions?.create ? (
                <Button
                  size="1"
                  variant="ghost"
                  color="red"
                  onClick={() => patchAction('create', null)}
                  style={{ cursor: 'pointer' }}
                >
                  Remove
                </Button>
              ) : (
                <Button
                  size="1"
                  variant="soft"
                  color="iris"
                  onClick={() => patchAction('create', { initialCode: '' })}
                  style={{ cursor: 'pointer' }}
                >
                  <PlusIcon width="11" height="11" /> Enable Create
                </Button>
              )}
            </Flex>

            {actions?.create && (
              <Flex direction="column" gap="1">
                <Flex gap="2">
                  <TextField.Root
                    size="1"
                    style={{ flex: 1 }}
                    placeholder="Button label (e.g. New Table)"
                    value={actions.create.label ?? ''}
                    onChange={(e) => patchAction('create', { label: e.target.value })}
                  />
                  <TextField.Root
                    size="1"
                    style={{ flex: 1 }}
                    placeholder="Modal title (optional)"
                    value={actions.create.title ?? ''}
                    onChange={(e) => patchAction('create', { title: e.target.value })}
                  />
                </Flex>
                <TextField.Root
                  size="1"
                  placeholder="Modal description (optional)"
                  value={actions.create.description ?? ''}
                  onChange={(e) => patchAction('create', { description: e.target.value })}
                />
                <CodeMiniEditor
                  path={`.ticode-lens-${lensId}-create.ti`}
                  height="110px"
                  value={actions.create.initialCode}
                  onChange={(val) => patchAction('create', { initialCode: val })}
                />
              </Flex>
            )}
          </Box>

          <Separator size="4" />

          {/* Delete Action */}
          <Box>
            <Flex justify="between" align="center" mb="1">
              <Text size="1" weight="bold" color="gray">
                {hasDistinctParentVar ? (
                  <>
                    Delete Action (injects parent <code>{parentIdVar}</code> and <code>{idVarName}</code>)
                  </>
                ) : (
                  <>
                    Delete Action (injects <code>{idVarName}</code>)
                  </>
                )}
              </Text>
              {actions?.delete ? (
                <Button
                  size="1"
                  variant="ghost"
                  color="red"
                  onClick={() => patchAction('delete', null)}
                  style={{ cursor: 'pointer' }}
                >
                  Remove
                </Button>
              ) : (
                <Button
                  size="1"
                  variant="soft"
                  color="red"
                  onClick={() => patchAction('delete', { initialCode: '' })}
                  style={{ cursor: 'pointer' }}
                >
                  <PlusIcon width="11" height="11" /> Enable Delete
                </Button>
              )}
            </Flex>

            {actions?.delete && (
              <Flex direction="column" gap="1">
                <TextField.Root
                  size="1"
                  placeholder="Modal title (optional)"
                  value={actions.delete.title ?? ''}
                  onChange={(e) => patchAction('delete', { title: e.target.value })}
                />
                <TextField.Root
                  size="1"
                  placeholder="Description (supports {field} placeholders, e.g. Delete '{name}'?)"
                  value={actions.delete.description ?? ''}
                  onChange={(e) => patchAction('delete', { description: e.target.value })}
                />
                <CodeMiniEditor
                  path={`.ticode-lens-${lensId}-delete.ti`}
                  height="90px"
                  value={actions.delete.initialCode}
                  onChange={(val) => patchAction('delete', { initialCode: val })}
                />
              </Flex>
            )}
          </Box>
        </Flex>
      )}
    </Box>
  );
}