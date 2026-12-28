import { useEffect, useState } from 'react';
import { Dialog, Flex, Button, Box, Text, Badge, Tabs } from '@radix-ui/themes';
import { QuoteIcon, DividerHorizontalIcon, TokensIcon, CubeIcon } from '@radix-ui/react-icons';
import { HashIcon } from '../common/icons';
import type { Enum } from '../../types';
import { MethodsTab } from '../schema';
import { EnumGeneralTab, EnumMembersTab } from './';
import { useDraggableModal } from '../../hooks';

interface EnumModalProps {
  initialTab?: string;
  initialSearch?: string;
  onClose: (open: boolean) => void;
  enu: Enum;
  scope: string;
  onRefreshEnum?: () => void;
}

export default function EnumModal({
  initialTab,
  initialSearch,
  onClose,
  enu,
  scope,
  onRefreshEnum,
}: EnumModalProps) {
  const [activeTab, setActiveTab] = useState<string>(initialTab ?? 'general');
  const [methodSearch, setMethodSearch] = useState<string>(initialSearch ?? '');
  const { style: dragStyle, handleProps, resetPosition } = useDraggableModal();

  useEffect(() => {
    setActiveTab(initialTab || 'general');
    setMethodSearch(initialSearch ?? '');
  }, [enu.name, initialTab, initialSearch]);

  return (
    <Dialog.Root
      defaultOpen
      onOpenChange={(open) => {
        if (!open) resetPosition();
        onClose(open);
      }}
    >
      <Dialog.Content aria-describedby={undefined} style={{ width: '65vw', maxWidth: '1024px', padding: '16px', ...dragStyle }}>
        <Box flexShrink="0" mb="3">
          <Dialog.Title size="3" {...handleProps} style={{ margin: 0, ...handleProps.style }}>
            <Flex align="center" justify="between">
              <Flex align="center" gap="2">
                <Badge size="2" color="iris" variant="surface" style={{ fontWeight: 'bold' }}>
                  {enu.name}
                </Badge>
                <Text size="3" weight="bold" color="gray">Enumerator Details</Text>
              </Flex>
              <Flex align="center" gap="2">
                <Badge color="iris" variant="soft" style={{ gap: '4px', paddingInline: '6px' }}>
                  {enu.type === 'str' && <QuoteIcon width="12" height="12" />}
                  {enu.type === 'int' && <HashIcon width="12" height="12" />}
                  {enu.type === 'float' && <DividerHorizontalIcon width="12" height="12" />}
                  {enu.type === 'bytes' && <TokensIcon width="12" height="12" />}
                  {enu.type === 'thing' && <CubeIcon width="12" height="12" />}
                  <Text size="1" weight="bold" style={{ textTransform: 'uppercase' }}>{enu.type}</Text>
                </Badge>
              </Flex>
            </Flex>
          </Dialog.Title>
        </Box>

        {/* TABS */}
        <Tabs.Root
          value={activeTab}
          onValueChange={setActiveTab}
          style={{
            height: '52vh',
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            overflow: 'hidden',
          }}
        >
          <Tabs.List size="2" style={{ flexShrink: 0 }}>
            <Tabs.Trigger value="general" className="cursor-pointer">General</Tabs.Trigger>
            <Tabs.Trigger value="members" className="cursor-pointer">
              Members ({enu.members.length})
            </Tabs.Trigger>
            <Tabs.Trigger value="methods" className="cursor-pointer">
              Methods ({Object.keys(enu.methods).length})
            </Tabs.Trigger>
          </Tabs.List>

          <Box pt="3" style={{ flexGrow: 1, minHeight: 0 }}>
            {/* GENERAL */}
            <Tabs.Content value="general" style={{ height: '100%' }}>
              <EnumGeneralTab
                scope={scope}
                enu={enu}
                onRefreshEnum={onRefreshEnum}
              />
            </Tabs.Content>

            {/* MEMBERS */}
            <Tabs.Content value="members" style={{ height: '100%', maxHeight: '100%' }}>
              <EnumMembersTab
                enu={enu}
                scope={scope}
                onRefreshEnum={onRefreshEnum}
              />
            </Tabs.Content>

            {/* METHODS */}
            <Tabs.Content value="methods" style={{ height: '100%' }}>
              <MethodsTab
                initialSearch={methodSearch}
                methods={enu.methods}
                editorPathPrefix="enum"
                targetName={enu.name}
                scope={scope}
                onRefresh={onRefreshEnum}
              />
            </Tabs.Content>
          </Box>
        </Tabs.Root>

        <Flex gap="3" justify="end" flexShrink="0" style={{ paddingTop: '12px', marginTop: '12px' }}>
          <Dialog.Close>
            <Button type="button" variant="soft" color="gray" size="2" className="cursor-pointer">
              Close
            </Button>
          </Dialog.Close>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}