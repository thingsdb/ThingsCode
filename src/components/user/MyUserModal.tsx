import { useCallback, useEffect, useState } from 'react';
import { useWebSocket, useActiveWorkspaceId } from '../../hooks';
import type { User } from '../../types';
import UserModal from './UserModal';

interface MyUserModalProps {
  onClose: () => void;
}

export default function MyUserModal({ onClose }: MyUserModalProps) {
  const { emit } = useWebSocket();
  const activeId = useActiveWorkspaceId();

  const [myUser, setMyUser] = useState<User | null>(null);

  const fetchMyUser = useCallback(async () => {
    try {
      const response: User = await emit('FETCH_USER', { id: activeId });
      setMyUser(response);
    } catch (err: unknown) {
      console.error('Failed to fetch current user info:', err);
    }
  }, [activeId, emit]);

  useEffect(() => {
    queueMicrotask(() => {
      void fetchMyUser();
    });
  }, [fetchMyUser]);

  return myUser ? (
    <UserModal
      onClose={onClose}
      user={myUser}
      onRefreshUser={() => {
        void fetchMyUser();
      }}
    />
  ) : null;
}