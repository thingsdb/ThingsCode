import { useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Flex,
  ScrollArea,
  Text,
} from '@radix-ui/themes';
import {
  Cross2Icon,
  Pencil1Icon,
  PlusIcon,
} from '@radix-ui/react-icons';
import type { Type } from '../../types';
import { useActiveWorkspace } from '../../hooks';
import CodeActionModal from '../common/CodeActionModal';

interface TypeRowTabProps {
  tp: Type;
  scope: string;
  onRefreshType?: () => void;
}

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

export default function TypeRowTab({
  tp,
  scope,
  onRefreshType,
}: TypeRowTabProps) {
  const { requireCommit, workspace } = useActiveWorkspace();

  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);

  const fieldNames = useMemo(
    () => new Set(tp.fields.map(([name]) => name)),
    [tp.fields]
  );

  const hasRowMode = Boolean(tp.row && tp.row.length > 0);
  const escapedTypeName = tp.name.replace(/'/g, "\\'");

  const openConfigureRowModal = () => {
    const methodNames = Object.keys(tp.methods ?? {});
    const allFieldNames = tp.fields.map(([name]) => name);

    const suggestedColumns = hasRowMode
      ? tp.row!
      : allFieldNames.length > 0
        ? allFieldNames
        : ['<COLUMN_NAME>'];

    const formattedList = suggestedColumns
      .map((col) => `'${col.replace(/'/g, "\\'")}'`)
      .join(', ');

    const availableHints: string[] = [];
    if (allFieldNames.length > 0) {
      availableHints.push(`// Available fields: ${allFieldNames.join(', ')}`);
    }
    if (methodNames.length > 0) {
      availableHints.push(`// Available methods: ${methodNames.join(', ')}`);
    }

    setActionModal({
      title: `${hasRowMode ? 'Configure' : 'Enable'} Row Mode for '${tp.name}'`,
      description: `Specify an ordered list of fields or methods returned when calling .wrap() on '${tp.name}'.`,
      initialCode: [
        `// Configure wrap-as-row columns for '${tp.name}' (at least one field or method is required)`,
        ...availableHints,
        `// Pass nil instead of [...] to disable row mode`,
        `mod_type('${escapedTypeName}', 'row', [${formattedList}]);`,
      ].join('\n'),
    });
  };

  const openDisableRowModal = () => {
    setActionModal({
      title: `Disable Row Mode for '${tp.name}'`,
      description: `Disable wrap-as-row formatting on '${tp.name}' so .wrap() returns a regular object.`,
      initialCode: [
        `// Disable wrap-as-row mode for '${tp.name}'`,
        `mod_type('${escapedTypeName}', 'row', nil);`,
      ].join('\n'),
    });
  };

  return (
    <>
      <Flex direction="column" gap="2" style={{ height: '100%', minHeight: 0 }}>
        {/* ACTION BAR */}
        <Flex align="center" justify="between" gap="2" flexShrink="0">
          <Text size="1" color="gray">
            {hasRowMode
              ? `${tp.row!.length} ${tp.row!.length === 1 ? 'column' : 'columns'} returned by .wrap()`
              : 'Wrap-as-row formatting'}
          </Text>

          <Flex align="center" gap="2">
            {hasRowMode && (
              <Button
                size="1"
                variant="soft"
                color="red"
                className="cursor-pointer"
                onClick={openDisableRowModal}
              >
                <Cross2Icon width="13" height="13" />
                Disable Row Mode
              </Button>
            )}

            <Button
              size="1"
              variant="soft"
              color="iris"
              className="cursor-pointer"
              onClick={openConfigureRowModal}
            >
              {hasRowMode ? (
                <>
                  <Pencil1Icon width="13" height="13" />
                  Edit Columns
                </>
              ) : (
                <>
                  <PlusIcon width="13" height="13" />
                  Configure Columns
                </>
              )}
            </Button>
          </Flex>
        </Flex>

        {!hasRowMode ? (
          <Flex
            align="center"
            justify="center"
            p="4"
            style={{
              flexGrow: 1,
              border: '1px dashed var(--gray-5)',
              borderRadius: 'var(--radius-3)',
            }}
          >
            <Text size="2" style={{ fontStyle: 'italic', color: 'var(--gray-8)' }}>
              Row mode disabled: define columns to format wrapped instances of this type as value arrays.
            </Text>
          </Flex>
        ) : (
          <ScrollArea type="auto" scrollbars="vertical" style={{ flexGrow: 1, minHeight: 0 }}>
            <Flex direction="column" gap="2" pr="3">
              {tp.row!.map((colName, index) => {
                const isField = fieldNames.has(colName);
                return (
                  <Card key={`${colName}-${index}`} size="1" variant="surface">
                    <Flex align="center" justify="between" px="2" py="1">
                      <Flex align="center" gap="2">
                        <Text size="1" color="gray" weight="bold" style={{ minWidth: 20 }}>
                          #{index + 1}
                        </Text>
                        <Text size="2" weight="medium" style={{ fontFamily: 'monospace' }}>
                          {colName}
                        </Text>
                      </Flex>
                      <Badge
                        size="1"
                        variant="soft"
                        color={isField ? 'blue' : 'purple'}
                      >
                        {isField ? 'Field' : 'Method'}
                      </Badge>
                    </Flex>
                  </Card>
                );
              })}
            </Flex>
          </ScrollArea>
        )}
      </Flex>

      {/* CODE ACTION MODAL (mod_type 'row') */}
      {actionModal && (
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
      )}
    </>
  );
}