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
} from '@radix-ui/react-icons';
import type { Enum } from '../../types';
import { useActiveWorkspace } from '../../hooks';
import CodeActionModal from '../common/CodeActionModal';

interface EnumGeneralTabProps {
  scope: string;
  enu: Enum;
  onRefreshEnum?: () => void;
}

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

export default function EnumGeneralTab({
  scope,
  enu,
  onRefreshEnum,
}: EnumGeneralTabProps) {
  const { requireCommit, workspace } = useActiveWorkspace();

  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);

  const escapedEnumName = enu.name.replace(/'/g, "\\'");

  const openRenameEnumModal = () => {
    setActionModal({
      title: `Rename Enum '${enu.name}'`,
      description: `Rename enumerator type '${enu.name}' in ${scope} (name must start with an uppercase character).`,
      initialCode: [
        `// Rename enum '${enu.name}' (names cannot start with a-z)`,
        `rename_enum('${escapedEnumName}', '<NEW_ENUM_NAME>');`,
      ].join('\n'),
    });
  };

  const openSetDefaultModal = () => {
    const memberNames = enu.members.map(([key]) => key);
    const nextCandidate =
      memberNames.find((name) => name !== enu.default) ?? enu.default;
    const escapedMember = nextCandidate.replace(/'/g, "\\'");

    setActionModal({
      title: `Change Default Member for '${enu.name}'`,
      description: `Select which member of '${enu.name}' is used by default.`,
      initialCode: [
        `// Set the default member for enum '${enu.name}' (currently: '${enu.default}')`,
        ...(memberNames.length > 0
          ? [`// Available members: ${memberNames.join(', ')}`]
          : []),
        `mod_enum('${escapedEnumName}', 'def', '${escapedMember}');`,
      ].join('\n'),
    });
  };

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
          <DataList.Label color="gray">Enum Name</DataList.Label>
          <DataList.Value>
            <Flex align="center" gap="3">
              <Text weight="bold" color="iris" style={{ fontFamily: 'monospace' }}>
                {enu.name}
              </Text>

              <Button
                size="1"
                variant="soft"
                color="iris"
                className="cursor-pointer"
                onClick={openRenameEnumModal}
              >
                <Pencil1Icon width="12" height="12" />
                Rename
              </Button>
            </Flex>
          </DataList.Value>
        </DataList.Item>

        <DataList.Item>
          <DataList.Label color="gray">Default Member</DataList.Label>
          <DataList.Value>
            <Flex align="center" gap="3">
              <Badge color="gray" variant="surface" style={{ fontFamily: 'monospace' }}>
                {enu.default}
              </Badge>

              {enu.members.length > 1 && (
                <Button
                  size="1"
                  variant="soft"
                  color="iris"
                  className="cursor-pointer"
                  onClick={openSetDefaultModal}
                >
                  <Pencil1Icon width="12" height="12" />
                  Change Default
                </Button>
              )}
            </Flex>
          </DataList.Value>
        </DataList.Item>

        <DataList.Item>
          <DataList.Label color="gray">Member Type</DataList.Label>
          <DataList.Value style={{ textTransform: 'capitalize' }}>
            {enu.type}
          </DataList.Value>
        </DataList.Item>

        <DataList.Item>
          <DataList.Label color="gray">Created At</DataList.Label>
          <DataList.Value>
            <Flex align="center" gap="1" style={{ color: 'gray' }}>
              <CalendarIcon width="14" height="14" />
              <Text size="2">
                {new Date(enu.createdAt * 1000).toLocaleString(undefined, { hour12: false })}
              </Text>
            </Flex>
          </DataList.Value>
        </DataList.Item>

        {enu.modifiedAt && (
          <DataList.Item>
            <DataList.Label color="gray">Modified At</DataList.Label>
            <DataList.Value>
              <Flex align="center" gap="1" style={{ color: 'gray' }}>
                <CalendarIcon width="14" height="14" />
                <Text size="2">
                  {new Date(enu.modifiedAt * 1000).toLocaleString(undefined, { hour12: false })}
                </Text>
              </Flex>
            </DataList.Value>
          </DataList.Item>
        )}
      </DataList.Root>

      {/* CODE ACTION MODAL (rename_enum / mod_enum 'def') */}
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
            onRefreshEnum?.();
          }}
        />
      )}
    </>
  );
}