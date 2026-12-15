import { useState } from 'react';
import {
  Flex,
  Button,
  Text,
  DataList,
  Badge,
} from '@radix-ui/themes';
import {
  CalendarIcon,
  LockClosedIcon,
  LockOpen1Icon,
  Pencil1Icon,
} from '@radix-ui/react-icons';
import type { User } from '../../types';
import { useActiveWorkspace } from '../../hooks';
import CodeActionModal from '../common/CodeActionModal';

interface UserGeneralTabProps {
  user: User;
  onRefreshUser?: () => void;
}

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

export default function UserGeneralTab({ user, onRefreshUser }: UserGeneralTabProps) {
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);
  const { workspace } = useActiveWorkspace();

  const openSetOrChangePasswordModal = () => {
    const isChange = user.hasPassword;

    setActionModal({
      title: isChange ? `Change Password for ${user.name}` : `Set Password for ${user.name}`,
      description: 'Passwords must contain 1 to 128 printable characters.',
      initialCode: [
        `// ${isChange ? 'Change' : 'Set'} password for user '${user.name}' (1 to 128 printable characters)`,
        ...(isChange ? [`// Use nil to remove the password: set_password('${user.name}', nil);`] : []),
        `set_password('${user.name}', '<NEW_PASSWORD>');`,
      ].join('\n'),
    });
  };

  const openUnsetPasswordModal = () => {
    setActionModal({
      title: `Unset Password for ${user.name}`,
      description: `Remove password authentication for ${user.name} (token access only).`,
      initialCode: [
        `// Remove password for user '${user.name}'`,
        `set_password('${user.name}', nil);`,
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
            '--data-list-row-gap': '12px',
          } as React.CSSProperties
        }
      >
        <DataList.Item>
          <DataList.Label color="gray">Username Handle</DataList.Label>
          <DataList.Value>
            <Text weight="bold" color="iris" style={{ fontFamily: 'monospace' }}>
              {user.name}
            </Text>
          </DataList.Value>
        </DataList.Item>

        <DataList.Item>
          <DataList.Label color="gray">Created Timestamp</DataList.Label>
          <DataList.Value>
            <Flex align="center" gap="1" style={{ color: 'gray' }}>
              <CalendarIcon width="14" height="14" />
              <Text size="2">
                {new Date(user.createdAt * 1000).toLocaleString(undefined, {
                  hour12: false,
                })}
              </Text>
            </Flex>
          </DataList.Value>
        </DataList.Item>

        <DataList.Item>
          <DataList.Label color="gray">Password Authentication</DataList.Label>
          <DataList.Value>
            <Flex align="center" gap="3" wrap="wrap">
              {user.hasPassword ? (
                <Badge color="green" variant="soft">
                  Enabled
                </Badge>
              ) : (
                <Badge color="gray" variant="soft">
                  Disabled (Token access only)
                </Badge>
              )}

              <Flex align="center" gap="2">
                <Button
                  size="1"
                  variant="soft"
                  color="iris"
                  className="cursor-pointer"
                  onClick={openSetOrChangePasswordModal}
                >
                  {user.hasPassword ? (
                    <>
                      <Pencil1Icon width="13" height="13" />
                      Change Password
                    </>
                  ) : (
                    <>
                      <LockClosedIcon width="13" height="13" />
                      Set Password
                    </>
                  )}
                </Button>

                {user.hasPassword && (
                  <Button
                    size="1"
                    variant="soft"
                    color="red"
                    className="cursor-pointer"
                    onClick={openUnsetPasswordModal}
                  >
                    <LockOpen1Icon width="13" height="13" />
                    Unset Password
                  </Button>
                )}
              </Flex>
            </Flex>
          </DataList.Value>
        </DataList.Item>
      </DataList.Root>

      {/* CODE ACTION MODAL (Set / Change / Unset Password) */}
      {actionModal && (
        <CodeActionModal
          open={true}
          onClose={(open) => {
            if (!open) setActionModal(null);
          }}
          title={actionModal.title}
          description={actionModal.description}
          scope="@thingsdb"
          initialCode={actionModal.initialCode}
          requireCommit={false}
          environment={workspace.type}
          onSuccess={() => {
            onRefreshUser?.();
          }}
        />
      )}
    </>
  );
}