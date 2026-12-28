import {
  Badge,
  Box,
  Flex,
  IconButton,
  ScrollArea,
  Spinner,
  Switch,
  Text,
  Tooltip,
} from '@radix-ui/themes';
import { CheckCircledIcon, OpenInNewWindowIcon, UpdateIcon } from '@radix-ui/react-icons';
import { useState } from 'react';
import { useActiveWorkspace, useActiveWorkspaceId, useLint, useWebSocket } from '../../hooks';
import type { Enum, LintProblem, ModalFocus, Procedure, Type } from '../../types';
import { EnumModal, ProcedureModal, TypeModal } from '../schema';

export type LiveProblemTarget =
  | { kind: 'procedure'; name: string }
  | { kind: 'type_method'; typeName: string; methodName: string }
  | { kind: 'enum_method'; enumName: string; methodName: string };

interface StudioProblemsViewProps {
  onSelectProblem?: (problem: LintProblem) => void;
  onJumpToFile?: (problem: LintProblem) => void; // optional if distinct from row select
  onOpenTarget?: (target: LiveProblemTarget, line: number, column: number) => void;
}

const SEVERITY_COLOR: Record<LintProblem['severity'], 'red' | 'amber' | 'blue'> = {
  error: 'red',
  warning: 'amber',
  info: 'blue',
};

function parseLiveProblemTarget(file: string): LiveProblemTarget | null {
  if (file.startsWith('procedure:')) {
    const name = file.slice('procedure:'.length);
    return name ? { kind: 'procedure', name } : null;
  }
  if (file.startsWith('type:')) {
    const [typeName, methodName] = file.slice('type:'.length).split('.');
    return typeName && methodName
      ? { kind: 'type_method', typeName, methodName }
      : null;
  }
  if (file.startsWith('enum:')) {
    const [enumName, methodName] = file.slice('enum:'.length).split('.');
    return enumName && methodName
      ? { kind: 'enum_method', enumName, methodName }
      : null;
  }
  return null;
}

function getTargetKey(target: LiveProblemTarget): string {
  if (target.kind === 'procedure') return `procedure:${target.name}`;
  if (target.kind === 'enum_method') return `enum:${target.enumName}`;
  return `type:${target.typeName}`;
}

export default function StudioProblemsView({
  onSelectProblem,
  onJumpToFile,
  onOpenTarget,
}: StudioProblemsViewProps) {
  const { emit } = useWebSocket();
  const activeId = useActiveWorkspaceId();
  const { lintStatus, updateLintStatus, activeScope } = useActiveWorkspace();
  const { problems, loading, error, refreshLint } = useLint();

  const [openProcedure, setOpenProcedure] = useState<Procedure | null>(null);
  const [openEnum, setOpenEnum] = useState<Enum | null>(null);
  const [openType, setOpenType] = useState<Type | null>(null);
  const [openingKey, setOpeningKey] = useState<string | null>(null);

  const [enumModalFocus, setEnumModalFocus] = useState<ModalFocus | null>(null);
  const [typeModalFocus, setTypeModalFocus] = useState<ModalFocus | null>(null);

  const scope = activeScope || '@thingsdb';

  const refreshOpenEnum = async (enumId: number) => {
    try {
      const list: Enum[] = await emit('FETCH_ENUMS', { id: activeId, scope });
      const found = list.find((e) => e.enumId === enumId) ?? null;
      setOpenEnum(found);
    } catch (err) {
      console.error('Failed to refresh enum:', err);
    } finally {
      void refreshLint();
    }
  };

  const refreshOpenType = async (typeId: number) => {
    try {
      const list: Type[] = await emit('FETCH_TYPES', { id: activeId, scope });
      const found = list.find((t) => t.typeId === typeId) ?? null;
      setOpenType(found);
    } catch (err) {
      console.error('Failed to refresh type:', err);
    } finally {
      void refreshLint();
    }
  };

  const handleOpenTarget = async (
    target: LiveProblemTarget,
    line: number,
    column: number
  ) => {
    if (onOpenTarget) {
      onOpenTarget(target, line, column);
      return;
    }

    const key = getTargetKey(target);
    setOpeningKey(key);
    try {
      if (target.kind === 'procedure') {
        const list: Procedure[] = await emit('FETCH_PROCEDURES', {
          id: activeId,
          scope,
        });
        const found = list.find((pr) => pr.name === target.name);
        if (found) setOpenProcedure(found);
      } else if (target.kind === 'enum_method') {
        const list: Enum[] = await emit('FETCH_ENUMS', {
          id: activeId,
          scope,
        });
        const found = list.find((e) => e.name === target.enumName);
        if (found) {
          setEnumModalFocus({
            tab: 'methods',
            search: target.methodName ?? '',
          });
          setOpenEnum(found);
        }
      } else if (target.kind === 'type_method') {
        const list: Type[] = await emit('FETCH_TYPES', {
          id: activeId,
          scope,
        });
        const found = list.find((t) => t.name === target.typeName);
        if (found) {
          setTypeModalFocus({
            tab: 'methods',
            search: target.methodName ?? '',
          });
          setOpenType(found);
        }
      }
    } catch (err) {
      console.error('Failed to open target:', err);
    } finally {
      setOpeningKey(null);
    }
  };

  const handleToggleEnabled = (checked: boolean) => {
    void updateLintStatus(checked, checked ? lintStatus.live : false);
  };

  const handleToggleLive = (checked: boolean) => {
    void updateLintStatus(lintStatus.enabled, checked);
  };

  const handleOnNavigateToType = async (name: string) => {
    try {
      const list: Type[] = await emit('FETCH_TYPES', {
        id: activeId,
        scope,
      });
      const found = list.find((t) => t.name === name) ?? null;
      setOpenType(found);
    } catch (err) {
      console.error('Failed to navigate to type:', err);
    }
  };


  return (
    <Flex direction="column" height="100%">
      {/* Toolbar */}
      <Flex
        align="center"
        justify="between"
        px="3"
        py="2"
        style={{
          borderBottom: '1px solid var(--gray-4)',
          flexShrink: 0,
        }}
      >
        <Flex align="center" gap="4">
          <Flex align="center" gap="2" asChild>
            <label style={{ cursor: 'pointer' }}>
              <Switch
                size="1"
                checked={lintStatus.enabled}
                onCheckedChange={handleToggleEnabled}
              />
              <Text size="1" weight="medium">
                Linting
              </Text>
            </label>
          </Flex>

          <Flex
            align="center"
            gap="2"
            asChild
            style={{ opacity: lintStatus.enabled ? 1 : 0.5 }}
          >
            <label style={{ cursor: lintStatus.enabled ? 'pointer' : 'not-allowed' }}>
              <Switch
                size="1"
                checked={lintStatus.enabled && lintStatus.live}
                disabled={!lintStatus.enabled}
                onCheckedChange={handleToggleLive}
              />
              <Text size="1">Live scope check</Text>
            </label>
          </Flex>
        </Flex>

        {lintStatus.enabled && (
          <Flex align="center" gap="2">
            {loading && <Spinner size="1" />}
            <Badge size="1" variant="soft" color={lintStatus.live ? 'green' : 'gray'}>
              {lintStatus.live ? 'Live' : 'Editor only'}
            </Badge>
            <IconButton
              size="1"
              variant="ghost"
              color="gray"
              onClick={() => refreshLint()}
              disabled={loading || !lintStatus.enabled}
              title="Refresh lint (force re-fetch schema & sources)"
              style={{ cursor: loading ? 'default' : 'pointer' }}
            >
              <UpdateIcon width="14" height="14" />
            </IconButton>
          </Flex>
        )}
      </Flex>

      {/* Body */}
      <ScrollArea type="auto" scrollbars="vertical" style={{ flexGrow: 1 }}>
        {!lintStatus.enabled ? (
          <Box p="3">
            <Text size="2" color="gray">
              Linting is disabled for this workspace.
            </Text>
          </Box>
        ) : error ? (
          <Box p="3">
            <Text size="2" color="red">
              {error}
            </Text>
          </Box>
        ) : loading && problems.length === 0 ? (
          <Box p="3">
            <Text size="2" color="gray">
              Checking for problems...
            </Text>
          </Box>
        ) : problems.length === 0 ? (
          <Flex align="center" gap="2" p="3">
            <CheckCircledIcon width="15" height="15" color="var(--green-9)" />
            <Text size="2" color="gray">
              {lintStatus.live
                ? `No problems detected in open files or live scope (${scope}).`
                : 'No problems detected in open files.'}
            </Text>
          </Flex>
        ) : (
          <Flex direction="column">
            {problems.map((p, idx) => {
              const target = parseLiveProblemTarget(p.file);
              const isOpeningTarget = target ? openingKey === getTargetKey(target) : false;

              const handleLocationClick = (e: React.MouseEvent<HTMLButtonElement>) => {
                e.stopPropagation();

                if (target) {
                  void handleOpenTarget(target, p.line, p.column);
                  return;
                }

                if (onJumpToFile) {
                  onJumpToFile(p);
                } else {
                  onSelectProblem?.(p);
                }
              };

              return (
                <Flex
                  key={`${p.file}:${p.line}:${p.column}:${idx}`}
                  align="center"
                  justify="between"
                  gap="3"
                  px="3"
                  py="1"
                  onClick={() => onSelectProblem?.(p)}
                  style={{
                    cursor: onSelectProblem ? 'pointer' : 'default',
                    borderBottom: '1px solid var(--gray-3)',
                  }}
                >
                  <Flex align="center" gap="2" style={{ minWidth: 0 }}>
                    <Badge size="1" color={SEVERITY_COLOR[p.severity]} variant="soft">
                      {p.severity}
                    </Badge>
                    <Text size="1" truncate>
                      {p.message}
                    </Text>
                    {p.rule && (
                      <Text size="1" color="gray">
                        [{p.rule}]
                      </Text>
                    )}
                  </Flex>

                  <Flex align="center" gap="2" style={{ flexShrink: 0 }}>
                    {target ? (
                      <>
                        <Text size="1" color="gray">
                          {p.file}:{p.line}:{p.column}
                        </Text>
                        <Tooltip content={`Open ${target.kind.replace('_', ' ')}`}>
                          <IconButton
                            size="1"
                            variant="ghost"
                            color="gray"
                            disabled={isOpeningTarget}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleOpenTarget(target, p.line, p.column);
                            }}
                            style={{ cursor: 'pointer' }}
                          >
                            <OpenInNewWindowIcon width="12" height="12" />
                          </IconButton>
                        </Tooltip>
                      </>
                    ) : (
                      <Flex align="center" gap="2" style={{ flexShrink: 0 }}>
                        <Tooltip
                          content={
                            `Jump to ${p.file}:${p.line}:${p.column}`
                          }
                        >
                          <button
                            type="button"
                            disabled={isOpeningTarget}
                            onClick={handleLocationClick}
                            style={{
                              all: 'unset',
                              cursor: isOpeningTarget ? 'default' : 'pointer',
                              fontSize: 'var(--font-size-1)',
                              color: 'var(--gray-11)',
                              textDecoration: 'underline',
                              textUnderlineOffset: '2px',
                              textDecorationColor: 'transparent',
                            }}
                            onMouseEnter={(e) => {
                              if (!isOpeningTarget) e.currentTarget.style.textDecorationColor = 'currentColor';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.textDecorationColor = 'transparent';
                            }}
                          >
                            {p.file}:{p.line}:{p.column}
                          </button>
                        </Tooltip>
                      </Flex>
                    )}
                  </Flex>
                </Flex>
              );
            })}
          </Flex>
        )}
      </ScrollArea>

      {openProcedure && (
        <ProcedureModal
          scope={scope}
          procedure={openProcedure}
          onClose={() => setOpenProcedure(null)}
          onRefreshProcedure={() => {
            void refreshLint();
          }}
        />
      )}

      {openEnum && (
        <EnumModal
          key={`enum-modal-from-problems-${openEnum?.enumId ?? 0}`}
          initialTab={enumModalFocus?.tab}
          initialSearch={enumModalFocus?.search}
          scope={scope}
          enu={openEnum}
          onClose={() => {
            setOpenEnum(null);
            setEnumModalFocus(null);
          }}
          onRefreshEnum={() => {
            void refreshOpenEnum(openEnum.enumId);
          }}
        />
      )}

      {openType && (
        <TypeModal
          key={`type-modal-from-problems-${openType?.typeId ?? 0}`}
          initialTab={typeModalFocus?.tab}
          initialSearch={typeModalFocus?.search}
          scope={scope}
          tp={openType}
          onClose={() => {
            setOpenType(null);
            setTypeModalFocus(null);
          }}
          onRefreshType={() => {
            void refreshOpenType(openType.typeId);
          }}
          onNavigateToType={handleOnNavigateToType}
        />
      )}
    </Flex>
  );
}