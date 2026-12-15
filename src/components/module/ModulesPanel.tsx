import { useCallback, useEffect, useMemo, useState } from 'react';
import { Flex, Text, Card, Box, Badge, IconButton, Tooltip } from '@radix-ui/themes';
import {
  UpdateIcon,
  GitHubLogoIcon,
  CubeIcon,
  ExternalLinkIcon,
  PlusIcon,
  TrashIcon,
} from '@radix-ui/react-icons';
import { useActiveWorkspace, useActiveWorkspaceId, useWebSocket } from '../../hooks';
import type { Module } from '../../types';
import { errStr } from '../../utils';
import ModuleModal from './ModuleModal';
import CodeActionModal from '../common/CodeActionModal';

interface ModulesPanelProps {
  scope: string;
}

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

export default function ModulesPanel({ scope }: ModulesPanelProps) {
  const { emit } = useWebSocket();
  const activeId = useActiveWorkspaceId();
  const { workspace } = useActiveWorkspace();

  const [modules, setModules] = useState<Module[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [viewModuleName, setViewModuleName] = useState<string | null>(null);
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);

  const fetchModules = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const response: Module[] = await emit('FETCH_MODULES', { id: activeId, scope });
      setModules(response);
    } catch (err: unknown) {
      console.error('Failed to fetch modules:', err);
      setFetchError(errStr(err, 'Failed to fetch modules.'));
    } finally {
      setIsLoading(false);
    }
  }, [activeId, emit, scope]);

  useEffect(() => {
    queueMicrotask(() => {
      void fetchModules();
    });
  }, [fetchModules]);

  const viewModule = useMemo(() => {
    if (!viewModuleName) return null;
    return modules.find((m) => m.name === viewModuleName) ?? null;
  }, [modules, viewModuleName]);

  const openNewModuleModal = () => {
    setActionModal({
      title: 'Register New Module',
      description: 'Register a local file or GitHub module in ThingsDB.',
      initialCode: [
        `// Register a new module (source can be a relative filename or e.g. 'github.com/thingsdb/module-go-demo')`,
        `// Note: Some modules require configuration — inspect the module's "Configuration" tab after creation or call:`,
        `//   set_module_conf('<MODULE_NAME>', { ... });`,
        `new_module('<MODULE_NAME>', '<SOURCE>');`,
      ].join('\n'),
    });
  };

  const openDeleteModuleModal = (moduleName: string) => {
    const escapedName = moduleName.replace(/'/g, "\\'");
    setActionModal({
      title: `Delete Module '${moduleName}'`,
      description: `Unregister module '${moduleName}' and send SIGTERM to its process.`,
      initialCode: [
        `// Delete module '${moduleName}' (sends SIGTERM and may cancel running futures)`,
        `del_module('${escapedName}');`,
      ].join('\n'),
    });
  };

  return (
    <Flex direction="column" gap="3">
      <Flex justify="between" align="center" mt="2">
        <Text size="1" color="gray" weight="bold" mt="2">
          MODULES ({isLoading ? '...' : modules.length})
        </Text>

        <Flex align="center" gap="1">
          <Tooltip content="Add new module">
            <IconButton
              size="1"
              variant="soft"
              color="iris"
              disabled={isLoading}
              onClick={openNewModuleModal}
              className="cursor-pointer"
            >
              <PlusIcon width="12" height="12" />
            </IconButton>
          </Tooltip>

          <Tooltip content="Refresh modules list">
            <IconButton
              size="1"
              variant="soft"
              color="gray"
              disabled={isLoading}
              onClick={() => {
                void fetchModules();
              }}
              style={{ cursor: isLoading ? 'not-allowed' : 'pointer' }}
            >
              <UpdateIcon width="13" height="13" className={isLoading ? 'animate-spin' : ''} />
            </IconButton>
          </Tooltip>
        </Flex>
      </Flex>

      {fetchError && modules.length === 0 && !isLoading && (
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

      {!fetchError && modules.length === 0 && !isLoading && (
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
            No modules found.
          </Text>
        </Box>
      )}

      {!fetchError && isLoading && modules.length === 0 && (
        <Flex justify="center" py="2">
          <Text size="1" color="gray" className="animate-pulse">
            Loading modules...
          </Text>
        </Flex>
      )}

      <Flex direction="column" gap="2">
        {modules.map((module) => (
          <Card
            key={module.name}
            size="1"
            style={{
              padding: '6px 8px',
              backgroundColor: 'var(--gray-2)',
              borderColor: 'var(--gray-4)',
              cursor: 'pointer',
            }}
            onClick={() => {
              setViewModuleName(module.name);
            }}
          >
            <Flex direction="column" gap="2">
              <Flex align="center" justify="between" gap="2">
                <Flex align="center" gap="2" style={{ minWidth: 0, flexGrow: 1 }}>
                  {module.githubOwner && module.githubRepo && module.githubRef ? (
                    <Tooltip
                      content={`${module.githubOwner}/${module.githubRepo}:${module.githubRef}`}
                    >
                      <GitHubLogoIcon
                        color="gray"
                        width="16"
                        height="16"
                        style={{ flexShrink: 0 }}
                      />
                    </Tooltip>
                  ) : (
                    <CubeIcon color="gray" width="16" height="16" style={{ flexShrink: 0 }} />
                  )}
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
                    {module.name}
                  </Text>
                </Flex>

                <Flex align="center" gap="1" flexShrink="0">
                  {/* ⚡ PENDING/OK/FAILED */}
                  {module.status === 'installing module...' ? (
                    <Badge
                      color="amber"
                      variant="surface"
                      size="1"
                      style={{ gap: '2px', padding: '0 5px', flexShrink: 0 }}
                    >
                      <Text size="1" weight="medium" style={{ fontSize: '10px', letterSpacing: '0.03em' }}>
                        installing…
                      </Text>
                    </Badge>
                  ) : module.status === 'running' ? (
                    <Badge
                      color="green"
                      variant="outline"
                      size="1"
                      style={{
                        gap: '2px',
                        padding: '0 5px',
                        flexShrink: 0,
                        borderColor: 'var(--gray-5)',
                      }}
                    >
                      <Text size="1" weight="medium" style={{ fontSize: '10px', color: 'var(--green-10)' }}>
                        running
                      </Text>
                    </Badge>
                  ) : (
                    <Badge
                      color="red"
                      variant="outline"
                      size="1"
                      style={{
                        gap: '2px',
                        padding: '0 5px',
                        flexShrink: 0,
                        borderColor: 'var(--gray-5)',
                      }}
                    >
                      <Text size="1" weight="medium" style={{ fontSize: '10px', color: 'var(--red-10)' }}>
                        fault
                      </Text>
                    </Badge>
                  )}

                  <Tooltip content={`Delete module ${module.name}`}>
                    <IconButton
                      size="1"
                      variant="ghost"
                      color="red"
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDeleteModuleModal(module.name);
                      }}
                      style={{ flexShrink: 0 }}
                    >
                      <TrashIcon width="12" height="12" />
                    </IconButton>
                  </Tooltip>
                </Flex>
              </Flex>

              {module.version && (
                <Flex
                  align="center"
                  justify="between"
                  gap="2"
                  style={{
                    minWidth: 0,
                    borderTop: '1px dashed var(--gray-4)',
                    paddingTop: '6px',
                  }}
                >
                  <Text
                    size="1"
                    color="gray"
                    truncate
                    style={{
                      lineHeight: '1.3',
                      color: 'var(--gray-10)',
                      fontStyle: 'italic',
                    }}
                  >
                    Version: {module.version}
                  </Text>
                  {module.doc && module.doc.startsWith('http') && (
                    <Tooltip content={`Open ${module.doc}`}>
                      <IconButton
                        variant="ghost"
                        size="1"
                        color="gray"
                        className="cursor-pointer"
                        asChild
                        onClick={(e) => e.stopPropagation()}
                      >
                        <a href={module.doc} target="_blank" rel="noopener noreferrer">
                          <ExternalLinkIcon width="14" height="14" />
                        </a>
                      </IconButton>
                    </Tooltip>
                  )}
                </Flex>
              )}
            </Flex>
          </Card>
        ))}
      </Flex>

      {viewModule && (
        <ModuleModal
          onClose={() => {
            setViewModuleName(null);
          }}
          scope={scope}
          module={viewModule}
          onRefreshModule={() => {
            void fetchModules();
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
            void fetchModules();
          }}
        />
      )}
    </Flex>
  );
}