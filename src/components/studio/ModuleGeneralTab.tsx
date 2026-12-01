import { useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Callout,
  DataList,
  Flex,
  ScrollArea,
  Text,
} from '@radix-ui/themes';
import {
  CalendarIcon,
  ExclamationTriangleIcon,
  LockClosedIcon,
  Pencil1Icon,
  ReloadIcon,
  UpdateIcon,
} from '@radix-ui/react-icons';
import type { Module } from '../../types';
import { useActiveWorkspace } from '../../hooks';
import CodeActionModal from '../CodeActionModal';

interface ModuleGeneralTabProps {
  module: Module;
  /** Current active scope in the UI, e.g. "@thingsdb", "@node:0", or "//stuff" */
  currentScope?: string;
  /** Optional node list if not available on workspace; enables single-node restart shortcut */
  nodes?: Array<{ id: number }>;
  onRefreshModule?: () => void;
}

interface ActionModalState {
  title: string;
  description: string;
  scope: string;
  requireCommit: boolean;
  initialCode: string;
}

const SPECIFIC_NODE_SCOPE_RE = /^@(?:node|n):\d+$/;

export default function ModuleGeneralTab({
  module,
  currentScope,
  nodes,
  onRefreshModule,
}: ModuleGeneralTabProps) {
  const { requireCommit, workspace } = useActiveWorkspace();

  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);

  const isMessageMultiLine = Boolean(module.status && module.status.includes('\n'));
  const isConfErrorMultiLine = Boolean(module.confError && module.confError.includes('\n'));

  // Resolve a specific node scope for restart_module():
  // 1. Use currentScope if it already targets a specific node (e.g. "@node:0" or "@n:0")
  // 2. Otherwise, if there is only a single node in the cluster, target "@node:<id>"
  const restartScope = useMemo<string | null>(() => {
    if (currentScope && SPECIFIC_NODE_SCOPE_RE.test(currentScope.trim())) {
      return currentScope.trim();
    }

    const availableNodes =
      nodes ??
      (workspace as { nodes?: Array<{ id: number }> } | undefined)?.nodes;

    if (availableNodes && availableNodes.length === 1) {
      return `@node:${availableNodes[0].id}`;
    }

    return null;
  }, [currentScope, nodes, workspace]);

  const openSetScopeModal = () => {
    const escapedName = module.name.replace(/'/g, "\\'");
    const suggestedScope =
      module.scope ??
      (currentScope && currentScope.startsWith('//') ? currentScope : '//stuff');

    setActionModal({
      title: `Set Scope for Module '${module.name}'`,
      description: 'Restrict this module to a single collection scope, or pass nil to allow all scopes.',
      scope: '@thingsdb',
      requireCommit,
      initialCode: [
        `// Restrict module '${module.name}' to a single collection scope (e.g. '//stuff'),`,
        `// or pass nil to allow usage across all scopes:`,
        ...(module.scope ? [`//   set_module_scope('${escapedName}', nil);`] : []),
        `set_module_scope('${escapedName}', '${suggestedScope}');`,
      ].join('\n'),
    });
  };

  const openClearScopeModal = () => {
    const escapedName = module.name.replace(/'/g, "\\'");
    setActionModal({
      title: `Unrestrict Module '${module.name}' Scope`,
      description: `Allow module '${module.name}' to be used in all scopes.`,
      scope: '@thingsdb',
      requireCommit,
      initialCode: [
        `// Allow module '${module.name}' across all scopes`,
        `set_module_scope('${escapedName}', nil);`,
      ].join('\n'),
    });
  };

  const openRefreshModuleModal = () => {
    const escapedName = module.name.replace(/'/g, "\\'");
    setActionModal({
      title: `Refresh Module '${module.name}'`,
      description: `Stop '${module.name}', check for updates, apply updates if needed, and start again.`,
      scope: '@thingsdb',
      requireCommit,
      initialCode: [
        `// Stops the module, checks for & applies updates, and starts it again`,
        `refresh_module('${escapedName}');`,
      ].join('\n'),
    });
  };

  const openRestartModuleModal = () => {
    if (!restartScope) return;
    const escapedName = module.name.replace(/'/g, "\\'");
    setActionModal({
      title: `Restart Module '${module.name}'`,
      description: `Restart '${module.name}' on ${restartScope} and reset its node counters.`,
      scope: restartScope,
      requireCommit: false,
      initialCode: [
        `// Restart module '${module.name}' on ${restartScope}`,
        `// Tip: To restart on all nodes, run deploy_module('${escapedName}', nil); in @thingsdb`,
        `restart_module('${escapedName}');`,
      ].join('\n'),
    });
  };

  return (
    <>
      <Flex
        direction="column"
        gap="4"
        style={{ height: '100%', overflowY: 'auto' }}
      >
        {/* TOP ACTION BAR */}
        <Flex align="center" justify="between" gap="2" flexShrink="0">
          <Text size="1" color="gray">
            Module lifecycle &amp; scope settings
          </Text>

          <Flex align="center" gap="2">
            {restartScope && (
              <Button
                size="1"
                variant="soft"
                color="amber"
                className="cursor-pointer"
                onClick={openRestartModuleModal}
              >
                <ReloadIcon width="13" height="13" />
                Restart ({restartScope})
              </Button>
            )}

            <Button
              size="1"
              variant="soft"
              color="iris"
              className="cursor-pointer"
              onClick={openRefreshModuleModal}
            >
              <UpdateIcon width="13" height="13" />
              Refresh Module
            </Button>
          </Flex>
        </Flex>

        <DataList.Root
          size="2"
          style={
            {
              '--data-list-label-width': '180px',
              '--data-list-row-gap': '8px',
            } as React.CSSProperties
          }
        >
          <DataList.Item>
            <DataList.Label color="gray">Schema</DataList.Label>
            <DataList.Value>
              <Flex align="center" gap="2">
                {module.schema || 1}
              </Flex>
            </DataList.Value>
          </DataList.Item>

          <DataList.Item>
            <DataList.Label color="gray">Name</DataList.Label>
            <DataList.Value>
              <Text weight="bold" color="iris" style={{ fontFamily: 'monospace', fontSize: '13px' }}>
                {module.name}
              </Text>
            </DataList.Value>
          </DataList.Item>

          <DataList.Item>
            <DataList.Label color="gray">Created At</DataList.Label>
            <DataList.Value>
              <Flex align="center" gap="2" style={{ color: 'gray' }}>
                <CalendarIcon width="14" height="14" />
                <Text size="2">
                  {new Date(module.createdAt).toLocaleString(undefined, { hour12: false })}
                </Text>
              </Flex>
            </DataList.Value>
          </DataList.Item>

          <DataList.Item>
            <DataList.Label color="gray">Allowed Scope</DataList.Label>
            <DataList.Value>
              <Flex align="center" gap="3" wrap="wrap">
                {module.scope ? (
                  <Badge color="amber" variant="soft" style={{ fontFamily: 'monospace' }}>
                    {module.scope}
                  </Badge>
                ) : (
                  <Badge color="green" variant="soft">
                    All scopes
                  </Badge>
                )}

                <Flex align="center" gap="2">
                  <Button
                    size="1"
                    variant="soft"
                    color="iris"
                    className="cursor-pointer"
                    onClick={openSetScopeModal}
                  >
                    <Pencil1Icon width="13" height="13" />
                    {module.scope ? 'Change Scope' : 'Restrict Scope'}
                  </Button>

                  {module.scope && (
                    <Button
                      size="1"
                      variant="soft"
                      color="gray"
                      className="cursor-pointer"
                      onClick={openClearScopeModal}
                    >
                      <LockClosedIcon width="13" height="13" />
                      Allow All
                    </Button>
                  )}
                </Flex>
              </Flex>
            </DataList.Value>
          </DataList.Item>

          {module.version && (
            <DataList.Item>
              <DataList.Label color="gray">Version</DataList.Label>
              <DataList.Value>
                <Flex align="center" gap="2">
                  {module.version}
                </Flex>
              </DataList.Value>
            </DataList.Item>
          )}

          {module.tasks !== undefined && (
            <DataList.Item>
              <DataList.Label color="gray">Running tasks</DataList.Label>
              <DataList.Value>
                <Text size="2">{module.tasks}</Text>
              </DataList.Value>
            </DataList.Item>
          )}

          {module.restarts !== undefined && (
            <DataList.Item>
              <DataList.Label color="gray">Module restarts</DataList.Label>
              <DataList.Value>
                <Text size="2">{module.restarts}</Text>
              </DataList.Value>
            </DataList.Item>
          )}
        </DataList.Root>

        {module.status !== 'running' && module.status !== 'installing module...' && (
          <Flex
            direction="column"
            gap="1"
            style={{
              flexGrow: isMessageMultiLine ? 1 : 0,
              flexShrink: 0,
              minHeight: 0,
            }}
          >
            <Text size="1" weight="bold" color="gray">
              Module Error Status
            </Text>

            {isMessageMultiLine ? (
              <ScrollArea
                type="auto"
                style={{
                  flexGrow: 1,
                  border: '1px solid var(--red-4)',
                  backgroundColor: 'var(--red-1)',
                  borderRadius: 'var(--radius-3)',
                  padding: '10px',
                }}
              >
                <Text
                  size="1"
                  style={{
                    fontFamily: 'monospace',
                    color: 'var(--red-11)',
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.4,
                  }}
                >
                  {module.status}
                </Text>
              </ScrollArea>
            ) : (
              <Callout.Root color="red" size="1">
                <Callout.Icon>
                  <ExclamationTriangleIcon />
                </Callout.Icon>
                <Callout.Text style={{ fontFamily: 'monospace' }}>{module.status}</Callout.Text>
              </Callout.Root>
            )}
          </Flex>
        )}

        {module.confError !== undefined && (
          <Flex
            direction="column"
            gap="1"
            style={{
              flexGrow: isConfErrorMultiLine ? 1 : 0,
              flexShrink: 0,
              minHeight: 0,
            }}
          >
            <Text size="1" weight="bold" color="gray">
              Configuration Error Message
            </Text>

            {isConfErrorMultiLine ? (
              <ScrollArea
                type="auto"
                style={{
                  flexGrow: 1,
                  border: '1px solid var(--red-4)',
                  backgroundColor: 'var(--red-1)',
                  borderRadius: 'var(--radius-3)',
                  padding: '10px',
                }}
              >
                <Text
                  size="1"
                  style={{
                    fontFamily: 'monospace',
                    color: 'var(--red-11)',
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.4,
                  }}
                >
                  {module.confError}
                </Text>
              </ScrollArea>
            ) : (
              <Callout.Root color="red" size="1">
                <Callout.Icon>
                  <ExclamationTriangleIcon />
                </Callout.Icon>
                <Callout.Text style={{ fontFamily: 'monospace' }}>{module.confError}</Callout.Text>
              </Callout.Root>
            )}
          </Flex>
        )}
      </Flex>

      {/* CODE ACTION MODAL */}
      {actionModal && (
        <CodeActionModal
          open={true}
          onClose={(open) => {
            if (!open) setActionModal(null);
          }}
          title={actionModal.title}
          description={actionModal.description}
          scope={actionModal.scope}
          initialCode={actionModal.initialCode}
          requireCommit={actionModal.requireCommit}
          environment={workspace.type}
          onSuccess={() => {
            onRefreshModule?.();
          }}
        />
      )}
    </>
  );
}