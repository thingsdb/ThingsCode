import { useState } from 'react';
import { Flex, Button, Box, Text, Callout } from '@radix-ui/themes';
import { ExclamationTriangleIcon, Pencil1Icon } from '@radix-ui/react-icons';
import { useActiveWorkspace } from '../../hooks';
import type { Func } from '../../types';
import { CodeEditor, CodeActionModal } from '../common';

interface FuncDefinitionTabProps {
  scope: string;
  func: Func;
  onRefreshFunc?: () => void;
}

function buildModFuncSnippet(func: Func): string {
  const rawDef = (func.definition ?? '').trim();

  // ThingsDB func definitions typically include the full closure (e.g. "|x| { ... }").
  // If not, wrap the body with the func's argument list.
  const closureCode = rawDef.startsWith('|')
    ? rawDef
    : `|${func.arguments.join(', ')}| {\n${rawDef
      .split('\n')
      .map((line) => (line ? `  ${line}` : line))
      .join('\n')}\n}`;

  return [
    `// Modify func '${func.name}'`,
    `mod_func('${func.name}', ${closureCode});`,
  ].join('\n');
}

export default function FuncDefinitionTab({
  scope,
  func,
  onRefreshFunc,
}: FuncDefinitionTabProps) {
  const { requireCommit, workspace, lintStatus } = useActiveWorkspace();
  const [isEditOpen, setIsEditOpen] = useState(false);

  if (!func.definition) {
    return (
      <Callout.Root color="orange" size="1">
        <Callout.Icon>
          <ExclamationTriangleIcon />
        </Callout.Icon>
        <Callout.Text>
          You cannot view this func because you lack "CHANGE" permissions on scope {scope}.
        </Callout.Text>
      </Callout.Root>
    );
  }

  return (
    <>
      <Flex direction="column" gap="2" style={{ height: '100%', minHeight: 0 }}>
        {/* ACTION BAR */}
        <Flex justify="between" align="center" flexShrink="0">
          <Text size="1" color="gray">
            Closure definition for {' '}
            <Text style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--iris-11)' }}>
              {func.name}
            </Text>
            {' in '}
            <Text style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--iris-11)' }}>
              {scope}
            </Text>
          </Text>

          <Button
            size="1"
            variant="soft"
            color="iris"
            className="cursor-pointer"
            onClick={() => setIsEditOpen(true)}
          >
            <Pencil1Icon width="13" height="13" />
            Edit Definition
          </Button>
        </Flex>

        {/* READ-ONLY EDITOR */}
        <Box
          style={{
            flexGrow: 1,
            minHeight: 0,
            border: '1px solid var(--gray-5)',
            borderRadius: 'var(--radius-2)',
            overflow: 'hidden',
          }}
        >
          <CodeEditor
            language="thingsdb"
            path=".ticode-func-code.ti"
            value={func.definition}
            options={{
              readOnly: true,
              domReadOnly: true,
              fontSize: 12,
              fontFamily: 'monospace',
              minimap: { enabled: false },
              automaticLayout: true,
              lineNumbers: 'on',
              scrollbar: { vertical: 'visible', horizontal: 'visible' },
              tabSize: 4,
            }}
          />
        </Box>
      </Flex>

      {/* CODE ACTION MODAL (mod_func) */}
      {isEditOpen && (
        <CodeActionModal
          open={true}
          lint={lintStatus.enabled}
          onClose={(open) => {
            if (!open) setIsEditOpen(false);
          }}
          title={`Modify Func '${func.name}'`}
          description={`Update the closure definition for '${func.name}' in ${scope}.`}
          scope={scope}
          initialCode={buildModFuncSnippet(func)}
          requireCommit={requireCommit}
          environment={workspace.type}
          onSuccess={() => {
            onRefreshFunc?.();
          }}
        />
      )}
    </>
  );
}