import { useState } from 'react';
import {
  Badge,
  Button,
  DataList,
  Flex,
  Text,
} from '@radix-ui/themes';
import {
  CalendarIcon,
  Pencil1Icon,
  SwitchIcon,
} from '@radix-ui/react-icons';
import type { Type } from '../../types';
import { useActiveWorkspace } from '../../hooks';
import CodeActionModal from '../CodeActionModal';

interface TypeGeneralTabProps {
  scope: string;
  tp: Type;
  onRefreshType?: () => void;
  /** Optional callback if the type is renamed so parent state can track the new name */
  onTypeRenamed?: (newName: string) => void;
}

type FlagAction = 'idx' | 'hid' | 'wpo';

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
  isRename?: boolean;
}

const FLAG_META: Record<
  FlagAction,
  { label: string; description: string }
> = {
  idx: {
    label: 'Auto Index (IDX)',
    description: 'Maintain an internal index to speed up type_all() queries.',
  },
  hid: {
    label: 'Hide ID (HID)',
    description: 'Omit the # Id property when returning instances unless deep is 0.',
  },
  wpo: {
    label: 'Wrap Only (WPO)',
    description: 'Restrict type to wrap() usage only (requires no existing instances).',
  },
};

export default function TypeGeneralTab({
  scope,
  tp,
  onRefreshType,
  onTypeRenamed,
}: TypeGeneralTabProps) {
  const { requireCommit, workspace } = useActiveWorkspace();

  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);

  const openRenameTypeModal = () => {
    const escapedName = tp.name.replace(/'/g, "\\'");
    setActionModal({
      title: `Rename Type '${tp.name}'`,
      description: `Rename type '${tp.name}' in ${scope} (new name must start with an uppercase character).`,
      isRename: true,
      initialCode: [
        `// Rename type '${tp.name}' (new name cannot start with a-z)`,
        `rename_type('${escapedName}', '<NEW_TYPE_NAME>');`,
      ].join('\n'),
    });
  };

  const openToggleFlagModal = (flag: FlagAction, currentEnabled: boolean) => {
    const escapedName = tp.name.replace(/'/g, "\\'");
    const nextValue = !currentEnabled;
    const meta = FLAG_META[flag];

    setActionModal({
      title: `${nextValue ? 'Enable' : 'Disable'} ${meta.label}`,
      description: meta.description,
      initialCode: [
        `// ${nextValue ? 'Enable' : 'Disable'} ${meta.label} on type '${tp.name}'`,
        `mod_type('${escapedName}', '${flag}', ${nextValue});`,
      ].join('\n'),
    });
  };

  const renderFlagRow = (
    label: string,
    flag: FlagAction,
    enabled: boolean
  ) => (
    <DataList.Item>
      <DataList.Label color="gray">{label}</DataList.Label>
      <DataList.Value>
        <Flex align="center" gap="3">
          {enabled ? (
            <Badge color="green" variant="outline" size="1">
              ON
            </Badge>
          ) : (
            <Badge color="gray" variant="outline" size="1">
              OFF
            </Badge>
          )}

          <Button
            size="1"
            variant="soft"
            color={enabled ? 'gray' : 'iris'}
            className="cursor-pointer"
            onClick={() => openToggleFlagModal(flag, enabled)}
          >
            <SwitchIcon width="12" height="12" />
            {enabled ? 'Disable' : 'Enable'}
          </Button>
        </Flex>
      </DataList.Value>
    </DataList.Item>
  );

  return (
    <>
      <DataList.Root
        size="2"
        style={
          {
            '--data-list-label-width': '180px',
            '--data-list-row-gap': '10px',
          } as React.CSSProperties
        }
      >
        <DataList.Item>
          <DataList.Label color="gray">Type Name</DataList.Label>
          <DataList.Value>
            <Flex align="center" gap="3">
              <Text weight="bold" color="iris" style={{ fontFamily: 'monospace' }}>
                {tp.name}
              </Text>

              <Button
                size="1"
                variant="soft"
                color="iris"
                className="cursor-pointer"
                onClick={openRenameTypeModal}
              >
                <Pencil1Icon width="12" height="12" />
                Rename
              </Button>
            </Flex>
          </DataList.Value>
        </DataList.Item>

        {renderFlagRow('Auto Index', 'idx', Boolean(tp.autoIndex))}
        {renderFlagRow('Hide ID', 'hid', Boolean(tp.hideId))}
        {renderFlagRow('Wrap Only', 'wpo', Boolean(tp.wrapOnly))}

        <DataList.Item>
          <DataList.Label color="gray">Created At</DataList.Label>
          <DataList.Value>
            <Flex align="center" gap="1" style={{ color: 'gray' }}>
              <CalendarIcon width="14" height="14" />
              <Text size="2">
                {new Date(tp.createdAt * 1000).toLocaleString(undefined, { hour12: false })}
              </Text>
            </Flex>
          </DataList.Value>
        </DataList.Item>

        {tp.modifiedAt && (
          <DataList.Item>
            <DataList.Label color="gray">Modified At</DataList.Label>
            <DataList.Value>
              <Flex align="center" gap="1" style={{ color: 'gray' }}>
                <CalendarIcon width="14" height="14" />
                <Text size="2">
                  {new Date(tp.modifiedAt * 1000).toLocaleString(undefined, { hour12: false })}
                </Text>
              </Flex>
            </DataList.Value>
          </DataList.Item>
        )}
      </DataList.Root>

      {/* CODE ACTION MODAL (rename_type / mod_type flags) */}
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
          onSuccess={(result) => {
            if (actionModal.isRename && typeof result.data === 'string') {
              onTypeRenamed?.(result.data);
            }
            onRefreshType?.();
          }}
        />
      )}
    </>
  );
}