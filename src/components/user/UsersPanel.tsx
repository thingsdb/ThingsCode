import { useCallback, useEffect, useMemo, useState } from 'react';
import { Flex, Text, Card, Box, IconButton, Tooltip, TextField } from '@radix-ui/themes';
import {
  UpdateIcon,
  MagnifyingGlassIcon,
  Cross2Icon,
  PlusIcon,
  TrashIcon,
} from '@radix-ui/react-icons';
import { useActiveWorkspace, useActiveWorkspaceId, useWebSocket } from '../../hooks';
import type { User } from '../../types';
import { errStr } from '../../utils';
import UserModal from './UserModal';
import CodeActionModal from '../common/CodeActionModal';

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

export default function UsersPanel() {
  const { emit } = useWebSocket();
  const activeId = useActiveWorkspaceId();
  const { workspace } = useActiveWorkspace();

  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewUserName, setViewUserName] = useState<string | null>(null);
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const response: User[] = await emit('FETCH_USERS', { id: activeId });
      setUsers(response);
    } catch (err: unknown) {
      console.error('Failed to fetch users:', err);
      setFetchError(errStr(err, 'Failed to fetch users.'));
    } finally {
      setIsLoading(false);
    }
  }, [activeId, emit]);

  useEffect(() => {
    queueMicrotask(() => {
      void fetchUsers();
    });
  }, [fetchUsers]);

  const filtered = useMemo(() => {
    const cleanedQuery = searchQuery.trim().toLowerCase();
    if (!cleanedQuery) {
      return users;
    }

    return users.filter((user) => user.name.toLowerCase().includes(cleanedQuery));
  }, [users, searchQuery]);

  const viewUser = useMemo(() => {
    if (!viewUserName) return null;
    return users.find((u) => u.name === viewUserName) ?? null;
  }, [users, viewUserName]);

  const openNewUserModal = () => {
    setActionModal({
      title: 'Create New User',
      description: 'Username must be between 1 and 128 graphical characters.',
      initialCode: [
        `// Create a new user (without password, tokens, or privileges yet)`,
        `// Optional next steps:`,
        `//   set_password('<USERNAME>', '<PASSWORD>');`,
        `//   grant('@:stuff', '<USERNAME>', USER);`,
        `new_user('<USERNAME>');`,
      ].join('\n'),
    });
  };

  const openDeleteUserModal = (username: string) => {
    setActionModal({
      title: `Delete User '${username}'`,
      description: `Permanently delete user '${username}' along with any associated tokens and tasks.`,
      initialCode: [
        `// Delete user '${username}' (note: you cannot delete your own account)`,
        `del_user('${username}');`,
      ].join('\n'),
    });
  };

  return (
    <Flex direction="column" gap="3">
      <Flex justify="between" align="center" mt="2">
        <Text size="1" color="gray" weight="bold" mt="2">
          USERS ({isLoading ? '...' : filtered.length})
        </Text>

        <Flex align="center" gap="1">
          <Tooltip content="Add new user">
            <IconButton
              size="1"
              variant="soft"
              color="iris"
              disabled={isLoading}
              onClick={openNewUserModal}
              className="cursor-pointer"
            >
              <PlusIcon width="12" height="12" />
            </IconButton>
          </Tooltip>

          <Tooltip content="Refresh users list">
            <IconButton
              size="1"
              variant="soft"
              color="gray"
              disabled={isLoading}
              onClick={() => {
                void fetchUsers();
              }}
              style={{ cursor: isLoading ? 'not-allowed' : 'pointer' }}
            >
              <UpdateIcon width="13" height="13" className={isLoading ? 'animate-spin' : ''} />
            </IconButton>
          </Tooltip>
        </Flex>
      </Flex>

      {(users.length > 0 || searchQuery) && (
        <TextField.Root
          placeholder="Search name or doc..."
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
          }}
          size="1"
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
      )}

      {fetchError && users.length === 0 && !isLoading && (
        <Box
          py="3"
          px="2"
          style={{
            backgroundColor: 'var(--red-2)',
            borderRadius: 'var(--radius-2)',
            border: '1px dashed var(--red-4)',
            textAlign: 'center',
          }}
        >
          <Text size="1" color="red">
            {fetchError}
          </Text>
        </Box>
      )}

      {!fetchError && users.length === 0 && !isLoading && (
        <Box
          py="3"
          px="2"
          style={{
            textAlign: 'center',
            border: '1px dashed var(--gray-5)',
            borderRadius: 'var(--radius-2)',
          }}
        >
          <Text size="1" color="gray">
            No users found in this scope.
          </Text>
        </Box>
      )}

      {!fetchError && users.length > 0 && filtered.length === 0 && (
        <Box
          py="3"
          px="2"
          style={{
            textAlign: 'center',
            border: '1px dashed var(--gray-5)',
            borderRadius: 'var(--radius-2)',
          }}
        >
          <Text size="1" color="gray">
            No matching users match your query.
          </Text>
        </Box>
      )}

      {!fetchError && isLoading && users.length === 0 && (
        <Flex justify="center" py="2">
          <Text size="1" color="gray" className="animate-pulse">
            Loading users...
          </Text>
        </Flex>
      )}

      <Flex direction="column" gap="2">
        {filtered.map((user) => (
          <Card
            key={user.name}
            size="1"
            style={{
              padding: '6px 8px',
              backgroundColor: 'var(--gray-2)',
              borderColor: 'var(--gray-4)',
              cursor: 'pointer',
            }}
            onClick={() => {
              setViewUserName(user.name);
            }}
          >
            <Flex align="center" justify="between" gap="2">
              <Tooltip content={user.name}>
                <Text
                  size="1"
                  weight="bold"
                  truncate
                  style={{
                    fontFamily: 'monospace',
                    color: 'var(--gray-12)',
                    minWidth: 0,
                    flexGrow: 1,
                  }}
                >
                  {user.name}
                </Text>
              </Tooltip>

              <Tooltip content={`Delete user ${user.name}`}>
                <IconButton
                  size="1"
                  variant="ghost"
                  color="red"
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    openDeleteUserModal(user.name);
                  }}
                  style={{ flexShrink: 0 }}
                >
                  <TrashIcon width="12" height="12" />
                </IconButton>
              </Tooltip>
            </Flex>
          </Card>
        ))}
      </Flex>

      {viewUser && (
        <UserModal
          onClose={() => {
            setViewUserName(null);
          }}
          user={viewUser}
          onRefreshUser={() => {
            void fetchUsers();
          }}
        />
      )}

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
            void fetchUsers();
          }}
        />
      )}
    </Flex>
  );
}