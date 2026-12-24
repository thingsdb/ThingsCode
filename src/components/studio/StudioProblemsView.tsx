import { Badge, Box, Flex, ScrollArea, Spinner, Switch, Text } from '@radix-ui/themes';
import { useActiveWorkspace, useLint } from '../../hooks';
import type { LintProblem } from '../../types';

interface StudioProblemsViewProps {
  onSelectProblem?: (problem: LintProblem) => void;
}

const SEVERITY_COLOR: Record<LintProblem['severity'], 'red' | 'amber' | 'blue'> = {
  error: 'red',
  warning: 'amber',
  info: 'blue',
};

export default function StudioProblemsView({
  onSelectProblem,
}: StudioProblemsViewProps) {
  const { lintStatus, updateLintStatus } = useActiveWorkspace();
  const { problems, loading, error } = useLint();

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
            {problems.map((p, idx) => (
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

                <Text size="1" color="gray" style={{ flexShrink: 0 }}>
                  {p.file}:{p.line}:{p.column}
                </Text>
              </Flex>
            ))}
          </Flex>
        )}
      </ScrollArea>
    </Flex>
  );
}