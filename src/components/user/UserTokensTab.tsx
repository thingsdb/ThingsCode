import { useState } from 'react';
import {
  Flex,
  Button,
  Text,
  Badge,
  ScrollArea,
  Table,
  Tooltip,
  IconButton,
} from '@radix-ui/themes';
import {
  LockOpen1Icon,
  CheckCircledIcon,
  ExclamationTriangleIcon,
  CheckIcon,
  CopyIcon,
  PlusIcon,
  TrashIcon,
  EyeOpenIcon,
  EyeClosedIcon,
} from '@radix-ui/react-icons';
import type { User } from '../../types';
import { useActiveWorkspace } from '../../hooks';
import CodeActionModal from '../common/CodeActionModal';

interface UserTokensTabProps {
  user: User;
  onRefreshUser?: () => void;
}

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

function maskTokenKey(key: string): string {
  return `${key.slice(0, 4)}••••••••••••••••${key.slice(-2)}`;
}

export default function UserTokensTab({ user, onRefreshUser }: UserTokensTabProps) {
  const [copied, setCopied] = useState<string | null>(null);
  const [revealedTokens, setRevealedTokens] = useState<Record<string, boolean>>({});
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);

  const { workspace } = useActiveWorkspace();
  const hasExpiredTokens = user.tokens.some((token) => token.status === 'EXPIRED');

  const toggleRevealToken = (key: string) => {
    setRevealedTokens((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleCopyToClipboard = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key);
      setCopied(key);
      setTimeout(() => {
        setCopied(null);
      }, 2000);
    } catch (err) {
      console.error('Failed to copy token key:', err);
    }
  };

  const openNewTokenModal = () => {
    setActionModal({
      title: `New Token for ${user.name}`,
      description: 'Generate a new authentication token (max 128 tokens per user).',
      initialCode: [
        `// Create a token without expiration:`,
        `//   new_token('${user.name}', nil, '<DESCRIPTION>');`,
        `// Or with an expiration datetime / timestamp:`,
        `//   new_token('${user.name}', datetime().move('months', 6), '<DESCRIPTION>');`,
        `new_token('${user.name}', nil, '<DESCRIPTION>');`,
      ].join('\n'),
    });
  };

  const openDeleteTokenModal = (tokenKey: string) => {
    setActionModal({
      title: 'Delete Token',
      description: `Permanently revoke token for ${user.name}.`,
      initialCode: [
        '// Delete token',
        `del_token('${tokenKey}');`,
      ].join('\n'),
    });
  };

  const openCleanExpiredModal = () => {
    setActionModal({
      title: 'Clean Expired Tokens',
      description: 'Remove all expired tokens across ThingsDB.',
      initialCode: [
        `// Cleanup all expired tokens`,
        `del_expired();`,
      ].join('\n'),
    });
  };

  return (
    <>
      <Flex
        direction="column"
        gap="2"
        style={{ height: '100%', minHeight: 0, overflow: 'hidden' }}
      >
        {/* ACTION BAR */}
        <Flex justify="between" align="center" flexShrink="0">
          <Text size="1" color="gray">
            Manage access tokens for{' '}
            <Text style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--iris-11)' }}>
              {user.name}
            </Text>
            .
          </Text>

          <Flex align="center" gap="2">
            {hasExpiredTokens && (
              <Button
                size="1"
                variant="soft"
                color="amber"
                className="cursor-pointer"
                onClick={openCleanExpiredModal}
              >
                <TrashIcon width="13" height="13" />
                Clean Expired
              </Button>
            )}
            <Button
              size="1"
              variant="soft"
              color="iris"
              className="cursor-pointer"
              onClick={openNewTokenModal}
            >
              <PlusIcon width="14" height="14" />
              New Token
            </Button>
          </Flex>
        </Flex>

        {user.tokens.length === 0 ? (
          <Flex
            p="4"
            direction="column"
            align="center"
            justify="center"
            gap="2"
            style={{
              flexGrow: 1,
              border: '1px dashed var(--gray-5)',
              borderRadius: 'var(--radius-3)',
              color: 'var(--gray-8)',
            }}
          >
            <Flex align="center" gap="2">
              <LockOpen1Icon />
              <Text size="2" style={{ fontStyle: 'italic' }}>
                No access tokens.
              </Text>
            </Flex>
          </Flex>
        ) : (
          <ScrollArea type="auto" scrollbars="vertical">
            <Table.Root variant="surface">
              <Table.Header>
                <Table.Row
                  style={{
                    fontSize: '11px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}
                >
                  <Table.ColumnHeaderCell>Token</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell style={{ width: '120px' }}>Status</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Created On</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Expiration Time</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell style={{ width: '70px', textAlign: 'right' }}>
                    Actions
                  </Table.ColumnHeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body style={{ fontFamily: 'monospace' }}>
                {user.tokens.map((token) => {
                  const isExpired = token.status === 'EXPIRED';
                  const isRevealed = Boolean(revealedTokens[token.key]);
                  const trimmedDescription = token.description?.trim();
                  const displayKey = isRevealed ? token.key : maskTokenKey(token.key);

                  return (
                    <Table.Row
                      key={token.key}
                      align="center"
                      style={{ opacity: isExpired ? 0.65 : 1 }}
                    >
                      <Table.RowHeaderCell style={{ fontSize: '12px', fontWeight: 600 }}>
                        <Flex align="center" gap="2">
                          <Tooltip
                            content={
                              copied === token.key ? 'Copied!' : 'Copy token key to clipboard'
                            }
                          >
                            <IconButton
                              size="1"
                              variant="soft"
                              color={copied === token.key ? 'green' : 'gray'}
                              highContrast={copied !== token.key}
                              onClick={() => {
                                void handleCopyToClipboard(token.key);
                              }}
                              style={{
                                cursor: 'pointer',
                                boxShadow: 'var(--shadow-2)',
                                pointerEvents: 'auto',
                                flexShrink: 0,
                              }}
                            >
                              {copied === token.key ? (
                                <CheckIcon width="14" height="14" />
                              ) : (
                                <CopyIcon width="14" height="14" />
                              )}
                            </IconButton>
                          </Tooltip>

                          <Tooltip content={isRevealed ? 'Hide token' : 'Show token'}>
                            <IconButton
                              size="1"
                              variant="ghost"
                              color="gray"
                              className="cursor-pointer"
                              aria-label={isRevealed ? 'Hide token' : 'Show token'}
                              onClick={() => toggleRevealToken(token.key)}
                              style={{ flexShrink: 0 }}
                            >
                              {isRevealed ? (
                                <EyeClosedIcon width="14" height="14" />
                              ) : (
                                <EyeOpenIcon width="14" height="14" />
                              )}
                            </IconButton>
                          </Tooltip>

                          <Flex direction="column" gap="1" style={{ minWidth: 0 }}>
                            <Text
                              style={{
                                color: isExpired ? 'var(--gray-9)' : 'var(--iris-11)',
                                letterSpacing: isRevealed ? undefined : '0.02em',
                              }}
                            >
                              {displayKey}
                            </Text>
                            {trimmedDescription && (
                              <Tooltip content={trimmedDescription}>
                                <Text
                                  size="1"
                                  color="gray"
                                  truncate
                                  style={{
                                    fontFamily: 'var(--default-font-family)',
                                    fontWeight: 400,
                                    fontStyle: 'italic',
                                    maxWidth: '280px',
                                  }}
                                >
                                  {trimmedDescription}
                                </Text>
                              </Tooltip>
                            )}
                          </Flex>
                        </Flex>
                      </Table.RowHeaderCell>
                      <Table.Cell>
                        {isExpired ? (
                          <Badge color="red" variant="surface" style={{ gap: '3px' }}>
                            <ExclamationTriangleIcon width="10" height="10" /> EXPIRED
                          </Badge>
                        ) : (
                          <Badge color="green" variant="surface" style={{ gap: '3px' }}>
                            <CheckCircledIcon width="10" height="10" /> OK
                          </Badge>
                        )}
                      </Table.Cell>
                      <Table.Cell style={{ color: 'var(--gray-10)', fontSize: '11px' }}>
                        {new Date(token.createdOn).toLocaleString(undefined, {
                          hour12: false,
                        })}
                      </Table.Cell>
                      <Table.Cell
                        style={{
                          fontSize: '11px',
                          fontWeight: token.expirationTime === 'never' ? 'bold' : 'normal',
                        }}
                      >
                        {token.expirationTime === 'never'
                          ? 'Never'
                          : new Date(token.expirationTime).toLocaleString(undefined, {
                            hour12: false,
                          })}
                      </Table.Cell>
                      <Table.Cell style={{ textAlign: 'right' }}>
                        <Tooltip content={`Delete token ${displayKey}`}>
                          <IconButton
                            size="1"
                            variant="soft"
                            color="red"
                            className="cursor-pointer"
                            onClick={() => openDeleteTokenModal(token.key)}
                          >
                            <TrashIcon width="13" height="13" />
                          </IconButton>
                        </Tooltip>
                      </Table.Cell>
                    </Table.Row>
                  );
                })}
              </Table.Body>
            </Table.Root>
          </ScrollArea>
        )}
      </Flex>

      {/* CODE ACTION MODAL (New / Delete / Clean Expired Token) */}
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