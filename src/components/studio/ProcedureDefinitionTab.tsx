import { useState } from 'react';
import { Flex, Button, Box, Text, Callout } from '@radix-ui/themes';
import Editor from '@monaco-editor/react';
import { ExclamationTriangleIcon, Pencil1Icon } from '@radix-ui/react-icons';
import { useTheme, useActiveWorkspace } from '../../hooks';
import type { Procedure } from '../../types';
import CodeActionModal from '../CodeActionModal';

interface ProcedureDefinitionTabProps {
  scope: string;
  procedure: Procedure;
  onRefreshProcedure?: () => void;
}

function buildModProcedureSnippet(procedure: Procedure): string {
  const escapedName = procedure.name.replace(/'/g, "\\'");
  const rawDef = (procedure.definition ?? '').trim();

  // ThingsDB procedure definitions typically include the full closure (e.g. "|x| { ... }").
  // If not, wrap the body with the procedure's argument list.
  const closureCode = rawDef.startsWith('|')
    ? rawDef
    : `|${procedure.arguments.join(', ')}| {\n${rawDef
      .split('\n')
      .map((line) => (line ? `  ${line}` : line))
      .join('\n')}\n}`;

  return [
    `// Modify procedure '${procedure.name}'`,
    `mod_procedure('${escapedName}', ${closureCode});`,
  ].join('\n');
}

export default function ProcedureDefinitionTab({
  scope,
  procedure,
  onRefreshProcedure,
}: ProcedureDefinitionTabProps) {
  const { appearance } = useTheme();
  const { requireCommit, workspace } = useActiveWorkspace();
  const [isEditOpen, setIsEditOpen] = useState(false);

  if (!procedure.definition) {
    return (
      <Callout.Root color="orange" size="1">
        <Callout.Icon>
          <ExclamationTriangleIcon />
        </Callout.Icon>
        <Callout.Text>
          You cannot view this procedure because you lack "CHANGE" permissions on scope {scope}.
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
              {procedure.name}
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
          <Editor
            theme={appearance === 'dark' ? 'ticode-dark' : 'ticode-light'}
            language="thingsdb"
            path=".ticode-procedure-code.ti"
            value={procedure.definition}
            options={{
              readOnly: true,
              domReadOnly: true,
              fontSize: 12,
              fontFamily: 'monospace',
              minimap: { enabled: false },
              automaticLayout: true,
              lineNumbers: 'off',
              scrollbar: { vertical: 'visible', horizontal: 'visible' },
              tabSize: 4,
            }}
          />
        </Box>
      </Flex>

      {/* CODE ACTION MODAL (mod_procedure) */}
      {isEditOpen && (
        <CodeActionModal
          open={true}
          onClose={(open) => {
            if (!open) setIsEditOpen(false);
          }}
          title={`Modify Procedure '${procedure.name}'`}
          description={`Update the closure definition for '${procedure.name}' in ${scope}.`}
          scope={scope}
          initialCode={buildModProcedureSnippet(procedure)}
          requireCommit={requireCommit}
          environment={workspace.type}
          onSuccess={() => {
            onRefreshProcedure?.();
          }}
        />
      )}
    </>
  );
}