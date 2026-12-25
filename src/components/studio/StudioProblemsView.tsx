import {
  Badge,
  Box,
  Button,
  Flex,
  IconButton,
  ScrollArea,
  Spinner,
  Switch,
  Text,
} from '@radix-ui/themes';
import { useActiveWorkspace, useLint } from '../../hooks';
import type { LintProblem } from '../../types';
import { UpdateIcon } from '@radix-ui/react-icons';

export type LiveProblemTarget =
  | { kind: 'procedure'; name: string }
  | { kind: 'type_method'; typeName: string; methodName: string }
  | { kind: 'enum_method'; enumName: string; methodName: string };

interface StudioProblemsViewProps {
  onSelectProblem?: (problem: LintProblem) => void;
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

export default function StudioProblemsView({
  onSelectProblem,
  onOpenTarget,
}: StudioProblemsViewProps) {
  const { lintStatus, updateLintStatus } = useActiveWorkspace();
  const { problems, loading, error, refreshLint } = useLint();

  const handleToggleEnabled = (checked: boolean) => {
    void updateLintStatus(checked, checked ? lintStatus.live : false);
  };

  const handleToggleLive = (checked: boolean) => {
    void updateLintStatus(lintStatus.enabled, checked);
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
          <Box p="3">
            <Text size="2" color="gray">
              No problems detected in open files.
            </Text>
          </Box>
        ) : (
          <Flex direction="column">
            {problems.map((p, idx) => {
              const target = onOpenTarget ? parseLiveProblemTarget(p.file) : null;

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
                    <Text size="1" color="gray">
                      {p.file}:{p.line}:{p.column}
                    </Text>
                    {target && (
                      <Button
                        size="1"
                        variant="soft"
                        color="gray"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenTarget?.(target, p.line, p.column);
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        Open
                      </Button>
                    )}
                  </Flex>
                </Flex>
              );
            })}
          </Flex>
        )}
      </ScrollArea>
    </Flex>
  );
}