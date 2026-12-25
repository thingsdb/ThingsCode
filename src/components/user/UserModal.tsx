import { useState } from 'react';
import {
  Dialog,
  Flex,
  Button,
  Box,
  Text,
  Badge,
  Tabs,
} from '@radix-ui/themes';
import {
  PersonIcon,
} from '@radix-ui/react-icons';
import type { User } from '../../types';
import { useActiveWorkspace, useDraggableModal } from '../../hooks';
import CodeActionModal from '../common/CodeActionModal';
import UserAccessTab from './UserAccessTab';
import UserTokensTab from './UserTokensTab';
import UserWhitelistsTab from './UserWhitelistsTab';
import UserGeneralTab from './UserGeneralTab';

interface UserModalProps {
  onClose: (open: boolean) => void;
  user: User;
  /** Optional callback to refresh user data after grant/revoke succeeds */
  onRefreshUser?: () => void;
}

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

export default function UserModal({ onClose, user, onRefreshUser }: UserModalProps) {
  const [activeTab, setActiveTab] = useState<string>('general');
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);
  const { workspace } = useActiveWorkspace();
  const { style: dragStyle, handleProps, resetPosition } = useDraggableModal();

  return (
    <>
      <Dialog.Root
        defaultOpen
        onOpenChange={(open) => {
          if (!open) resetPosition();
          onClose(open);
        }}
      >
        <Dialog.Content
          aria-describedby={undefined}
          style={{ width: '65vw', maxWidth: '1024px', padding: '16px', ...dragStyle }}
        >
          {/* HEADER */}
          <Box flexShrink="0" mb="3">
            <Dialog.Title
              size="3"
              {...handleProps}
              style={{ margin: 0, ...handleProps.style }}
            >
              <Flex align="center" justify="between">
                <Flex align="center" gap="2">
                  <PersonIcon width="18" height="18" color="var(--iris-9)" />
                  <Badge size="2" color="iris" variant="surface" style={{ fontWeight: 'bold' }}>
                    {user.name}
                  </Badge>
                  <Text size="3" weight="bold" color="gray">
                    User Profile
                  </Text>
                </Flex>
              </Flex>
            </Dialog.Title>
          </Box>

          <Tabs.Root
            value={activeTab}
            onValueChange={setActiveTab}
            style={{
              height: '52vh',
              display: 'flex',
              flexDirection: 'column',
              minHeight: 0,
              overflow: 'hidden',
            }}
          >
            <Tabs.List size="2" style={{ flexShrink: 0 }}>
              <Tabs.Trigger value="general" className="cursor-pointer">
                General
              </Tabs.Trigger>
              <Tabs.Trigger value="access" className="cursor-pointer">
                Scope Access ({user.access.length})
              </Tabs.Trigger>
              <Tabs.Trigger value="tokens" className="cursor-pointer">
                Tokens ({user.tokens.length})
              </Tabs.Trigger>
              <Tabs.Trigger value="whitelists" className="cursor-pointer">
                Whitelists
              </Tabs.Trigger>
            </Tabs.List>

            <Box pt="3" style={{ flexGrow: 1, minHeight: 0 }}>
              {/* GENERAL */}
              <Tabs.Content value="general" style={{ height: '100%' }}>
                <UserGeneralTab user={user} onRefreshUser={onRefreshUser} />
              </Tabs.Content>

              {/* ACCESS */}
              <Tabs.Content value="access" style={{ height: '100%', maxHeight: '100%' }}>
                <UserAccessTab user={user} onRefreshUser={onRefreshUser} />
              </Tabs.Content>

              {/* TOKENS */}
              <Tabs.Content value="tokens" style={{ height: '100%', maxHeight: '100%' }}>
                <UserTokensTab user={user} onRefreshUser={onRefreshUser} />
              </Tabs.Content>

              {/* WHITELISTS */}
              <Tabs.Content value="whitelists" style={{ height: '100%', overflowY: 'auto' }}>
                <UserWhitelistsTab user={user} onRefreshUser={onRefreshUser} />
              </Tabs.Content>
            </Box>
          </Tabs.Root>

          {/* FOOTER */}
          <Flex
            gap="3"
            justify="end"
            flexShrink="0"
            style={{ paddingTop: '12px', marginTop: '12px', borderTop: '1px solid var(--gray-4)' }}
          >
            <Dialog.Close>
              <Button type="button" variant="soft" color="gray" size="2" className="cursor-pointer">
                Close
              </Button>
            </Dialog.Close>
          </Flex>
        </Dialog.Content>
      </Dialog.Root>

      {/* CODE ACTION MODAL (Grant / Revoke) */}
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
            void onRefreshUser?.();
          }}
        />
      )}
    </>
  );
}
