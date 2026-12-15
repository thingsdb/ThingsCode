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
  LayersIcon,
  InfoCircledIcon,
  PlusIcon,
  MinusIcon,
} from '@radix-ui/react-icons';
import type { User } from '../../types';
import { useActiveWorkspace } from '../../hooks';
import CodeActionModal from '../common/CodeActionModal';

interface UserAccessTabProps {
  user: User;
  onRefreshUser?: () => void;
}

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

const MASK_REFERENCE_COMMENT = [
  '// Available masks: QUERY (1), CHANGE (2), GRANT (4), JOIN (8), RUN (16), USER (27), FULL (31)',
  '// Combine masks with bitwise OR, e.g. QUERY | CHANGE',
].join('\n');

export default function UserAccessTab({ user, onRefreshUser }: UserAccessTabProps) {
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);
  const { workspace } = useActiveWorkspace();

  const renderPrivilegeBadges = (privString: string) => {
    if (!privString) return <Badge color="gray">NONE</Badge>;

    if (privString === 'FULL') {
      return (
        <Badge color="crimson" variant="solid" style={{ fontWeight: 'bold' }}>
          FULL
        </Badge>
      );
    }

    if (privString === 'USER') {
      return (
        <Badge color="iris" variant="solid" style={{ fontWeight: 'bold' }}>
          USER
        </Badge>
      );
    }

    const tokens = privString.split('|');
    return (
      <Flex gap="1" wrap="wrap">
        {tokens.map((token) => {
          let badgeColor: 'blue' | 'orange' | 'amber' | 'green' | 'purple' = 'blue';

          switch (token.trim()) {
          case 'CHANGE':
            badgeColor = 'orange';
            break;
          case 'GRANT':
            badgeColor = 'amber';
            break;
          case 'JOIN':
            badgeColor = 'purple';
            break;
          case 'RUN':
            badgeColor = 'green';
            break;
          case 'QUERY':
            badgeColor = 'blue';
            break;
          }

          return (
            <Badge
              key={token}
              color={badgeColor}
              variant="soft"
              style={{ fontSize: '10px', fontWeight: 'bold' }}
            >
              {token}
            </Badge>
          );
        })}
      </Flex>
    );
  };

  const openGrantModal = (targetScope = '@:stuff', defaultMask = 'USER') => {
    setActionModal({
      title: `Grant Access to ${user.name}`,
      description: 'Grant @node, @thingsdb, or @collection privileges to this user.',
      initialCode: [
        MASK_REFERENCE_COMMENT,
        `// Target scope can be '@node', '@thingsdb', or '@:collection_name'`,
        `grant('${targetScope}', '${user.name}', ${defaultMask});`,
      ].join('\n'),
    });
  };

  const openRevokeModal = (targetScope: string, currentPrivileges: string) => {
    const maskExpr = currentPrivileges.trim() || 'FULL';
    setActionModal({
      title: `Revoke Access from ${user.name}`,
      description: `Revoke privileges on ${targetScope} from ${user.name}.`,
      initialCode: [
        MASK_REFERENCE_COMMENT,
        `// Revoke privileges for user '${user.name}' on '${targetScope}'`,
        `revoke('${targetScope}', '${user.name}', ${maskExpr});`,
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
        {/* ACTION BAR: Always offers Grant */}
        <Flex justify="between" align="center" flexShrink="0">
          <Text size="1" color="gray">
            Manage privileges on{' '}
            <Text style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--iris-11)' }}>
              @node
            </Text>
            ,{' '}
            <Text style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--iris-11)' }}>
              @thingsdb
            </Text>
            , or collections.
          </Text>
          <Button
            size="1"
            variant="soft"
            color="iris"
            className="cursor-pointer"
            onClick={() => openGrantModal()}
          >
            <PlusIcon width="14" height="14" />
            Grant Access
          </Button>
        </Flex>

        {user.access.length === 0 ? (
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
              <InfoCircledIcon />
              <Text size="2" style={{ fontStyle: 'italic' }}>
                No scope privileges assigned yet.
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
                  <Table.ColumnHeaderCell style={{ width: '35%' }}>Scope</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Granted Privileges</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell style={{ width: '110px', textAlign: 'right' }}>
                    Actions
                  </Table.ColumnHeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body style={{ fontFamily: 'monospace' }}>
                {user.access.map((acc, index) => (
                  <Table.Row key={`${acc.scope}-${index}`} align="center">
                    <Table.RowHeaderCell>
                      <Flex align="center" gap="2">
                        <LayersIcon color="var(--gray-7)" width="13" height="13" />
                        <Text size="2" weight="medium">
                          {acc.scope}
                        </Text>
                      </Flex>
                    </Table.RowHeaderCell>
                    <Table.Cell>{renderPrivilegeBadges(acc.privileges)}</Table.Cell>
                    <Table.Cell style={{ textAlign: 'right' }}>
                      <Flex gap="1" justify="end">
                        <Tooltip content={`Grant additional privileges on ${acc.scope}`}>
                          <IconButton
                            size="1"
                            variant="soft"
                            color="green"
                            className="cursor-pointer"
                            onClick={() => openGrantModal(acc.scope, 'CHANGE')}
                          >
                            <PlusIcon width="13" height="13" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip content={`Revoke privileges on ${acc.scope}`}>
                          <IconButton
                            size="1"
                            variant="soft"
                            color="red"
                            className="cursor-pointer"
                            onClick={() => openRevokeModal(acc.scope, acc.privileges)}
                          >
                            <MinusIcon width="13" height="13" />
                          </IconButton>
                        </Tooltip>
                      </Flex>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Root>
          </ScrollArea>
        )}
      </Flex>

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
            onRefreshUser?.();
          }}
        />
      )}
    </>
  );
}