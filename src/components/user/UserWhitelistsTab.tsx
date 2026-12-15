import { useState } from 'react';
import {
  Flex,
  Button,
  Box,
  Text,
  Badge,
  Tooltip,
  IconButton,
} from '@radix-ui/themes';
import {
  PlusIcon,
  Cross2Icon,
  TrashIcon,
} from '@radix-ui/react-icons';
import type { User } from '../../types';
import { useActiveWorkspace } from '../../hooks';
import CodeActionModal from '../common/CodeActionModal';

interface UserWhitelistsTabProps {
  user: User;
  onRefreshUser?: () => void;
}

type WhitelistTarget = 'procedures' | 'rooms';

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

/**
 * ThingsDB serializes regex whitelist rules as strings like "/^api_.*\/".
 * Emit them as raw regex literals in ThingsDB code, and quote exact names.
 */
function formatRuleArgument(rule: string): string {
  const trimmed = rule.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('/') && trimmed.lastIndexOf('/') > 0) {
    return trimmed;
  }
  return `'${trimmed.replace(/'/g, "\\'")}'`;
}

export default function UserWhitelistsTab({ user, onRefreshUser }: UserWhitelistsTabProps) {
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);
  const { workspace } = useActiveWorkspace();

  const openAddRuleModal = (target: WhitelistTarget) => {
    const label = target === 'procedures' ? 'Procedure' : 'Room';
    const exampleName = target === 'procedures' ? 'my_procedure' : 'my_room';

    setActionModal({
      title: `Add ${label} Whitelist Rule for ${user.name}`,
      description: `Restrict ${user.name} to matching ${target} (applies globally across scopes).`,
      initialCode: [
        `// Allow a specific ${target.slice(0, -1)} by exact name:`,
        `//   whitelist_add('${user.name}', '${target}', '${exampleName}');`,
        `// Or match multiple ${target} using a regular expression:`,
        `//   whitelist_add('${user.name}', '${target}', /^api_.*/);`,
        `// Or omit the 3rd argument to create an empty whitelist (blocks all ${target}):`,
        `//   whitelist_add('${user.name}', '${target}');`,
        `whitelist_add('${user.name}', '${target}', '${exampleName}');`,
      ].join('\n'),
    });
  };

  const openRemoveRuleModal = (target: WhitelistTarget, rule: string) => {
    const formattedRule = formatRuleArgument(rule);

    setActionModal({
      title: `Remove Whitelist Rule`,
      description: `Remove '${rule}' from ${user.name}'s ${target} whitelist.`,
      initialCode: [
        `// Remove rule '${rule}' from ${target} whitelist for '${user.name}'`,
        `whitelist_del('${user.name}', '${target}', ${formattedRule});`,
      ].join('\n'),
    });
  };

  const openClearWhitelistModal = (target: WhitelistTarget) => {
    setActionModal({
      title: `Remove ${target === 'procedures' ? 'Procedures' : 'Rooms'} Whitelist`,
      description: `Delete the entire ${target} whitelist for ${user.name} (removes whitelist restrictions).`,
      initialCode: [
        `// Remove the entire '${target}' whitelist for user '${user.name}'`,
        `whitelist_del('${user.name}', '${target}');`,
      ].join('\n'),
    });
  };

  const renderWhitelistSection = (
    target: WhitelistTarget,
    title: string,
    rules: string[] | undefined,
    badgeVariant: 'soft' | 'outline'
  ) => {
    const hasRules = Boolean(rules && rules.length > 0);
    // Note: In ThingsDB, an empty array [] means an active empty whitelist (blocks all),
    // whereas undefined/null means no whitelist is configured.
    const hasActiveWhitelist = Array.isArray(rules);

    return (
      <Box
        style={{
          border: '1px solid var(--gray-4)',
          borderRadius: 'var(--radius-3)',
          padding: '12px',
          backgroundColor: 'var(--gray-1)',
        }}
      >
        <Flex justify="between" align="center" mb="2" gap="2">
          <Text
            size="2"
            weight="bold"
            color="gray"
            style={{
              textTransform: 'uppercase',
              fontSize: '10px',
              letterSpacing: '0.05em',
            }}
          >
            {title}
          </Text>

          <Flex align="center" gap="2">
            {hasActiveWhitelist && (
              <Tooltip content={`Remove entire ${target} whitelist`}>
                <Button
                  size="1"
                  variant="soft"
                  color="red"
                  className="cursor-pointer"
                  onClick={() => openClearWhitelistModal(target)}
                >
                  <TrashIcon width="12" height="12" />
                  Clear Whitelist
                </Button>
              </Tooltip>
            )}
            <Button
              size="1"
              variant="soft"
              color="iris"
              className="cursor-pointer"
              onClick={() => openAddRuleModal(target)}
            >
              <PlusIcon width="13" height="13" />
              Add Rule
            </Button>
          </Flex>
        </Flex>

        {hasRules ? (
          <Flex gap="2" wrap="wrap" pt="1">
            {rules!.map((rule) => {
              const isRegex = rule.startsWith('/');
              return (
                <Badge
                  key={rule}
                  color={isRegex ? 'amber' : 'iris'}
                  variant={badgeVariant}
                  style={{
                    fontFamily: 'monospace',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    paddingRight: '4px',
                  }}
                >
                  <span>{rule}</span>
                  <Tooltip content={`Remove rule ${rule}`}>
                    <IconButton
                      size="1"
                      variant="ghost"
                      color={isRegex ? 'amber' : 'iris'}
                      className="cursor-pointer"
                      onClick={() => openRemoveRuleModal(target, rule)}
                      style={{
                        width: '14px',
                        height: '14px',
                        padding: 0,
                      }}
                    >
                      <Cross2Icon width="11" height="11" />
                    </IconButton>
                  </Tooltip>
                </Badge>
              );
            })}
          </Flex>
        ) : hasActiveWhitelist ? (
          <Text size="1" color="amber" style={{ fontStyle: 'italic' }}>
            Empty whitelist active — all {target} are currently blocked.
          </Text>
        ) : (
          <Text size="1" color="gray" style={{ fontStyle: 'italic' }}>
            No restrictions by whitelist.
          </Text>
        )}
      </Box>
    );
  };

  return (
    <>
      <Flex direction="column" gap="3" style={{ height: '100%', overflowY: 'auto' }}>
        <Text size="1" color="gray">
          Whitelists apply globally across all scopes when paired with{' '}
          <Text style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--iris-11)' }}>
            RUN
          </Text>{' '}
          or{' '}
          <Text style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--iris-11)' }}>
            JOIN
          </Text>{' '}
          privileges.
        </Text>

        {renderWhitelistSection(
          'procedures',
          'Allowed Procedures',
          user.whitelists.procedures,
          'soft'
        )}

        {renderWhitelistSection(
          'rooms',
          'Allowed Rooms',
          user.whitelists.rooms,
          'outline'
        )}
      </Flex>

      {/* CODE ACTION MODAL (Add / Remove / Clear Whitelist) */}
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