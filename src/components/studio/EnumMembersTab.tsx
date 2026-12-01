import { Fragment, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  DataList,
  DropdownMenu,
  Flex,
  IconButton,
  ScrollArea,
  Text,
} from '@radix-ui/themes';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CubeIcon,
  DotsVerticalIcon,
  Pencil1Icon,
  PlusIcon,
  TrashIcon,
} from '@radix-ui/react-icons';
import type { Enum, ThingId } from '../../types';
import { useActiveWorkspace } from '../../hooks';
import { ThingExplorer } from '../';
import CodeActionModal from '../CodeActionModal';

interface EnumMembersTabProps {
  enu: Enum;
  scope: string;
  onRefreshEnum?: () => void;
}

interface ActionModalState {
  title: string;
  description: string;
  initialCode: string;
}

function defaultLiteralForEnumType(enumType: Enum['type']): string {
  switch (enumType) {
  case 'str':
    return `'<VALUE>'`;
  case 'int':
    return '0';
  case 'float':
    return '0.0';
  case 'bytes':
    return `bytes('')`;
  case 'thing':
    return '{}';
  default:
    return `'<VALUE>'`;
  }
}

function formatMemberLiteral(
  enumType: Enum['type'],
  val: string | number | ThingId
): string {
  if (typeof val === 'object' && val !== null && Object.keys(val).length === 1) {
    const thingId = Object.values(val)[0];
    return `thing(${thingId})`;
  }
  if (enumType === 'bytes' && typeof val === 'string') {
    return `bytes('${val.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}')`;
  }
  if (typeof val === 'string') {
    return `'${val.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  }
  if (typeof val === 'number') {
    return String(val);
  }
  return JSON.stringify(val);
}

export default function EnumMembersTab({
  enu,
  scope,
  onRefreshEnum,
}: EnumMembersTabProps) {
  const { requireCommit, workspace } = useActiveWorkspace();

  const [expandedMembers, setExpandedMembers] = useState<Record<string, boolean>>({});
  const [actionModal, setActionModal] = useState<ActionModalState | null>(null);

  const escapedEnumName = enu.name.replace(/'/g, "\\'");

  const toggleMemberExplorer = (key: string) => {
    setExpandedMembers((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const renderMemberValue = (val: string | number | ThingId) => {
    if (typeof val === 'object' && val !== null && Object.keys(val).length === 1) {
      const thingId = Object.values(val)[0];
      return (
        <Flex align="center" gap="1">
          <CubeIcon color="var(--iris-8)" />
          <Text
            size="2"
            style={{ fontFamily: 'monospace', color: 'var(--iris-11)', fontWeight: 500 }}
          >
            #{thingId}
          </Text>
        </Flex>
      );
    }
    if (typeof val === 'object') {
      return (
        <Text size="2" style={{ fontFamily: 'monospace' }}>
          {JSON.stringify(val)}
        </Text>
      );
    }
    return (
      <Text size="2" style={{ fontFamily: 'monospace' }}>
        {String(val)}
      </Text>
    );
  };

  const openAddMemberModal = () => {
    const sampleValue = defaultLiteralForEnumType(enu.type);
    setActionModal({
      title: `Add Member to '${enu.name}'`,
      description: `Add a new '${enu.type}' member to enumerator '${enu.name}' in ${scope}.`,
      initialCode: [
        `// Add a new member to '${enu.name}' (value must match enum type '${enu.type}')`,
        `mod_enum('${escapedEnumName}', 'add', '<MEMBER_NAME>', ${sampleValue});`,
      ].join('\n'),
    });
  };

  const openModifyMemberModal = (key: string, val: string | number | ThingId) => {
    const escapedKey = key.replace(/'/g, "\\'");
    const currentLiteral = formatMemberLiteral(enu.type, val);
    setActionModal({
      title: `Modify Member '${enu.name}{${key}}'`,
      description: `Update the '${enu.type}' value of member '${key}' on '${enu.name}'.`,
      initialCode: [
        `// Modify value of '${enu.name}{${key}}' (must remain type '${enu.type}')`,
        `mod_enum('${escapedEnumName}', 'mod', '${escapedKey}', ${currentLiteral});`,
      ].join('\n'),
    });
  };

  const openRenameMemberModal = (key: string) => {
    const escapedKey = key.replace(/'/g, "\\'");
    setActionModal({
      title: `Rename Member '${enu.name}{${key}}'`,
      description: `Rename member '${key}' on enumerator '${enu.name}'.`,
      initialCode: [
        `// Rename member '${key}' on '${enu.name}'`,
        `mod_enum('${escapedEnumName}', 'ren', '${escapedKey}', '<NEW_MEMBER_NAME>');`,
      ].join('\n'),
    });
  };

  const openDeleteMemberModal = (key: string) => {
    const escapedKey = key.replace(/'/g, "\\'");
    setActionModal({
      title: `Delete Member '${enu.name}{${key}}'`,
      description: `Remove member '${key}' from '${enu.name}' (fails if the member is still in use).`,
      initialCode: [
        `// Delete member '${key}' from '${enu.name}' (raises operation_err if still in use)`,
        `mod_enum('${escapedEnumName}', 'del', '${escapedKey}');`,
      ].join('\n'),
    });
  };

  return (
    <>
      <Flex
        direction="column"
        gap="2"
        style={{ height: '100%', maxHeight: '100%', minHeight: 0, overflow: 'hidden' }}
      >
        {/* TOP ACTION BAR */}
        <Flex align="center" justify="between" gap="2" flexShrink="0">
          <Text size="1" color="gray">
            {enu.members.length} {enu.members.length === 1 ? 'member' : 'members'} ({enu.type})
          </Text>

          <Button
            size="1"
            variant="soft"
            color="iris"
            className="cursor-pointer"
            onClick={openAddMemberModal}
          >
            <PlusIcon width="13" height="13" />
            Add Member
          </Button>
        </Flex>

        <Box style={{ flexGrow: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <ScrollArea
            type="auto"
            scrollbars="vertical"
            style={{
              flexGrow: 1,
              height: '100%',
              border: '1px solid var(--gray-4)',
              borderRadius: 'var(--radius-3)',
              backgroundColor: 'var(--gray-1)',
            }}
          >
            <DataList.Root
              size="1"
              style={
                {
                  '--data-list-label-width': 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  marginTop: '6px',
                } as React.CSSProperties
              }
            >
              {enu.members.map(([key, val]) => {
                const isDefault = key === enu.default;
                const isThingType =
                  enu.type === 'thing' &&
                  typeof val === 'object' &&
                  val !== null &&
                  Object.keys(val).length === 1;
                const isRowOpen = expandedMembers[key];

                return (
                  <Fragment key={key}>
                    <DataList.Item
                      onClick={() => {
                        if (isThingType) toggleMemberExplorer(key);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                        paddingBlock: '6px',
                        paddingInline: '12px',
                        borderBottom: isRowOpen ? 'none' : '1px solid var(--gray-3)',
                        cursor: isThingType ? 'pointer' : 'default',
                        userSelect: 'none',
                      }}
                    >
                      <Flex align="center" gap="3" style={{ minWidth: 0 }}>
                        {/* expandable thing */}
                        {isThingType && (
                          <Box
                            style={{
                              color: 'var(--gray-8)',
                              marginLeft: '-4px',
                              marginRight: '-4px',
                              display: 'flex',
                            }}
                          >
                            {isRowOpen ? (
                              <ChevronDownIcon width="14" height="14" />
                            ) : (
                              <ChevronRightIcon width="14" height="14" />
                            )}
                          </Box>
                        )}

                        <DataList.Label style={{ flexShrink: 0, minWidth: 'unset', width: 'auto' }}>
                          <Text
                            size="2"
                            weight={isDefault ? 'bold' : 'medium'}
                            color="gray"
                            style={{ fontFamily: 'monospace' }}
                          >
                            {key}
                          </Text>
                        </DataList.Label>

                        <Text size="1" color="gray" style={{ userSelect: 'none', opacity: 0.5 }}>
                          =
                        </Text>

                        <DataList.Value style={{ width: 'auto' }}>
                          <Flex align="center" gap="2">
                            {renderMemberValue(val)}
                            {isDefault && (
                              <Badge color="iris" size="1" variant="soft">
                                Default
                              </Badge>
                            )}
                          </Flex>
                        </DataList.Value>
                      </Flex>

                      {/* MEMBER ACTIONS MENU */}
                      <Box
                        onClick={(e) => {
                          e.stopPropagation();
                        }}
                      >
                        <DropdownMenu.Root>
                          <DropdownMenu.Trigger>
                            <IconButton
                              size="1"
                              variant="ghost"
                              color="gray"
                              aria-label={`Actions for member ${key}`}
                              className="cursor-pointer"
                            >
                              <DotsVerticalIcon width="13" height="13" />
                            </IconButton>
                          </DropdownMenu.Trigger>

                          <DropdownMenu.Content size="1">
                            <DropdownMenu.Item
                              className="cursor-pointer"
                              onSelect={() => openModifyMemberModal(key, val)}
                            >
                              <Pencil1Icon width="12" height="12" />
                              Modify value
                            </DropdownMenu.Item>

                            <DropdownMenu.Item
                              className="cursor-pointer"
                              onSelect={() => openRenameMemberModal(key)}
                            >
                              <Pencil1Icon width="12" height="12" />
                              Rename member
                            </DropdownMenu.Item>

                            <DropdownMenu.Separator />

                            <DropdownMenu.Item
                              color="red"
                              className="cursor-pointer"
                              onSelect={() => openDeleteMemberModal(key)}
                            >
                              <TrashIcon width="12" height="12" />
                              Delete member
                            </DropdownMenu.Item>
                          </DropdownMenu.Content>
                        </DropdownMenu.Root>
                      </Box>
                    </DataList.Item>

                    {/* THING EXPLORER */}
                    {isThingType && isRowOpen && (
                      <Box
                        px="3"
                        pb="3"
                        style={{
                          backgroundColor: isDefault ? 'var(--iris-1)' : 'transparent',
                          borderBottom: '1px solid var(--gray-3)',
                        }}
                      >
                        <Box style={{ paddingLeft: '16px', borderLeft: '2px solid var(--iris-4)' }}>
                          <ThingExplorer
                            scope={scope}
                            startThingId={Object.values(val)[0]}
                          />
                        </Box>
                      </Box>
                    )}
                  </Fragment>
                );
              })}
            </DataList.Root>
          </ScrollArea>
        </Box>
      </Flex>

      {/* CODE ACTION MODAL (mod_enum 'add', 'mod', 'ren', 'del') */}
      {actionModal && (
        <CodeActionModal
          open={true}
          onClose={(open) => {
            if (!open) setActionModal(null);
          }}
          title={actionModal.title}
          description={actionModal.description}
          scope={scope}
          initialCode={actionModal.initialCode}
          requireCommit={requireCommit}
          environment={workspace.type}
          onSuccess={() => {
            onRefreshEnum?.();
          }}
        />
      )}
    </>
  );
}