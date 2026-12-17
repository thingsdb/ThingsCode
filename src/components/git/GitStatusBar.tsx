import {
  Flex,
  Text,
  IconButton,
  Button,
  Tooltip,
  Spinner,
  DropdownMenu,
} from '@radix-ui/themes';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  ChevronDownIcon,
  Link2Icon,
  PlusIcon,
  UpdateIcon,
} from '@radix-ui/react-icons';
import { GitBranchIcon } from '../common/icons';
import type { GitStatus } from '../../types';
import { useState } from 'react';

export interface GitStatusBarProps {
  status: GitStatus | null;
  busy: boolean;
  onRefresh: () => void;
  onInit: () => void;
  onOpenCommit: () => void;
  onOpenNewBranch: () => void;
  onOpenRemote: () => void;
  onCheckout: (branch: string) => void;
  onPull: () => void;
  onPush: () => void;
}

export default function GitStatusBar({
  status,
  busy,
  onRefresh,
  onInit,
  onOpenCommit,
  onOpenNewBranch,
  onOpenRemote,
  onCheckout,
  onPull,
  onPush,
}: GitStatusBarProps) {
  const [isRefreshing, setIsRefreshing] = useState(false);

  if (!status) {
    return null;
  }

  if (!status.isRepo) {
    return (
      <Flex
        px="2"
        py="1"
        align="center"
        justify="between"
        style={{
          borderTop: '1px solid var(--gray-3)',
          backgroundColor: 'var(--gray-2)',
          minHeight: '28px',
        }}
      >
        <Text size="1" color="gray">
          Not a Git repo
        </Text>
        {busy ? (
          <Spinner size="1" />
        ) : (
          <Button
            size="1"
            variant="soft"
            color="gray"
            onClick={() => onInit()}
            className="cursor-pointer"
            style={{ height: '20px', fontSize: '11px' }}
          >
            Initialize Git
          </Button>
        )}
      </Flex>
    );
  }

  const changeCount = status.files.length;
  const branches = status.branches?.length ? status.branches : [status.branch || 'main'];

  const handleRefresh = async () => {
    if (isRefreshing || busy) return;
    setIsRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setTimeout(() => setIsRefreshing(false), 450);
    }
  };

  return (
    <Flex
      px="2"
      py="1"
      align="center"
      justify="between"
      gap="2"
      style={{
        borderTop: '1px solid var(--gray-3)',
        backgroundColor: 'var(--gray-2)',
        minHeight: '28px',
      }}
    >
      {/* Branch Switcher */}
      <Flex align="center" style={{ minWidth: 0 }}>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger disabled={busy}>
            <Button
              variant="ghost"
              color="gray"
              size="1"
              className="cursor-pointer"
              style={{
                margin: 0,
                padding: '0 4px',
                height: '20px',
                maxWidth: '100%',
                minWidth: 0,
                gap: '4px',
              }}
            >
              <GitBranchIcon
                width="12"
                height="12"
                color="var(--gray-10)"
                style={{ flexShrink: 0 }}
              />
              <Text
                size="1"
                weight="medium"
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {status.branch || 'main'}
              </Text>
              <ChevronDownIcon width="10" height="10" style={{ flexShrink: 0, opacity: 0.7 }} />
            </Button>
          </DropdownMenu.Trigger>

          <DropdownMenu.Content size="1" align="start" side="top">
            <DropdownMenu.Label>Branches</DropdownMenu.Label>
            {branches.map((branch) => {
              const isCurrent = branch === status.branch;
              return (
                <DropdownMenu.Item
                  key={branch}
                  onSelect={() => {
                    if (!isCurrent) onCheckout(branch);
                  }}
                >
                  <Flex align="center" justify="between" gap="3" style={{ width: '100%' }}>
                    <Text
                      size="1"
                      weight={isCurrent ? 'medium' : 'regular'}
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {branch}
                    </Text>
                    {isCurrent && <CheckIcon width="12" height="12" color="var(--iris-11)" />}
                  </Flex>
                </DropdownMenu.Item>
              );
            })}
            <DropdownMenu.Separator />
            <DropdownMenu.Item onSelect={onOpenNewBranch}>
              <Flex align="center" gap="2">
                <PlusIcon width="12" height="12" />
                <Text size="1">New branch...</Text>
              </Flex>
            </DropdownMenu.Item>

            <DropdownMenu.Separator />
            <DropdownMenu.Item onSelect={onOpenNewBranch}>
              <Flex align="center" gap="2">
                <PlusIcon width="12" height="12" />
                <Text size="1">New branch...</Text>
              </Flex>
            </DropdownMenu.Item>
            <DropdownMenu.Item onSelect={onOpenRemote}>
              <Flex align="center" gap="2">
                <Link2Icon width="12" height="12" />
                <Text size="1">{status.remoteUrl ? 'Edit remote...' : 'Set remote...'}</Text>
              </Flex>
            </DropdownMenu.Item>

          </DropdownMenu.Content>
        </DropdownMenu.Root>
      </Flex>

      {/* Actions */}
      <Flex align="center" gap="1" style={{ flexShrink: 0, minHeight: '20px' }}>
        {busy ? (
          <Flex align="center" gap="1" px="1">
            <Spinner size="1" />
          </Flex>
        ) : (
          <>
            <Tooltip content="Refresh Git status">
              <IconButton
                size="1"
                variant="ghost"
                color="gray"
                onClick={handleRefresh}
                className="cursor-pointer"
                style={{ width: '20px', height: '20px' }}
              >
                <UpdateIcon
                  width="11"
                  height="11"
                  className={isRefreshing ? 'git-refresh-spin' : undefined}
                />
              </IconButton>
            </Tooltip>

            {status.remoteUrl && (
              <Tooltip content={status.behind > 0 ? `Pull (${status.behind} behind)` : 'Pull'}>
                <IconButton
                  size="1"
                  variant={status.behind > 0 ? 'soft' : 'ghost'}
                  color={status.behind > 0 ? 'iris' : 'gray'}
                  onClick={onPull}
                  className="cursor-pointer"
                  style={{ width: '20px', height: '20px' }}
                >
                  <ArrowDownIcon width="11" height="11" />
                </IconButton>
              </Tooltip>
            )}

            <Tooltip
              content={
                changeCount > 0 ? `Commit ${changeCount} change(s)` : 'No changes to commit'
              }
            >
              <IconButton
                size="1"
                variant={changeCount > 0 ? 'soft' : 'ghost'}
                color={changeCount > 0 ? 'amber' : 'gray'}
                disabled={changeCount === 0}
                onClick={onOpenCommit}
                className="cursor-pointer"
                style={{ width: '20px', height: '20px' }}
              >
                <CheckIcon width="12" height="12" />
              </IconButton>
            </Tooltip>

            {status.remoteUrl && (
              <Tooltip content={status.ahead > 0 ? `Push (${status.ahead} ahead)` : 'Push'}>
                <IconButton
                  size="1"
                  variant={status.ahead > 0 ? 'soft' : 'ghost'}
                  color={status.ahead > 0 ? 'iris' : 'gray'}
                  onClick={onPush}
                  className="cursor-pointer"
                  style={{ width: '20px', height: '20px' }}
                >
                  <ArrowUpIcon width="11" height="11" />
                </IconButton>
              </Tooltip>
            )}
          </>
        )}
      </Flex>
    </Flex>
  );
}