import { useEffect, useState } from 'react';
import { Dialog, Flex, Button, Box, Text, Badge, Tabs, } from '@radix-ui/themes';
import type { Type } from '../../types';
import { MethodsTab, TypeFieldsTab, TypeGeneralTab, TypeRowTab } from './';
import { useDraggableModal } from '../../hooks';

interface TypeModalProps {
  initialTab?: string;
  initialSearch?: string;
  onClose: (open: boolean) => void;
  tp: Type;
  scope: string;
  onNavigateToType: (name: string) => void;
  onRefreshType?: () => void;
}

export default function TypeModal({
  initialTab,
  initialSearch,
  onClose,
  tp,
  scope,
  onNavigateToType,
  onRefreshType,
}: TypeModalProps) {
  const [activeTab, setActiveTab] = useState<string>(initialTab ?? 'general');
  const [methodSearch, setMethodSearch] = useState<string>(initialSearch ?? '');
  const { style: dragStyle, handleProps, resetPosition } = useDraggableModal();

  useEffect(() => {
    setActiveTab(initialTab || 'general');
    setMethodSearch(initialSearch ?? '');
  }, [tp.name, initialTab, initialSearch]);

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
                  {tp.name}
                </Badge>
                <Text size="3" weight="bold" color="gray">Type Details</Text>
              </Flex>
              <Flex align="center" gap="2">
                {tp.autoIndex && <Badge color="yellow" variant="outline" size="1">IDX</Badge>}
                {tp.hideId && <Badge color="gray" variant="outline" size="1">HID</Badge>}
                {tp.wrapOnly && <Badge color="iris" variant="outline" size="1">WPO</Badge>}
              </Flex>
            </Flex>
          </Dialog.Title>
        </Box>

        {/* TABS */}
        <Tabs.Root value={activeTab} onValueChange={setActiveTab} style={{
          height: '52vh',
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
          overflow: 'hidden'
        }}>
          <Tabs.List size="2" style={{ flexShrink: 0 }}>
            <Tabs.Trigger value="general" className="cursor-pointer">General</Tabs.Trigger>
            <Tabs.Trigger value="fields" className="cursor-pointer">
              Fields ({tp.fields.length})
            </Tabs.Trigger>
            <Tabs.Trigger value="methods" className="cursor-pointer">
              Methods ({Object.keys(tp.methods).length})
            </Tabs.Trigger>
            <Tabs.Trigger value="row" className="cursor-pointer">
              Row {tp.row ? `(${tp.row.length})` : ''}
            </Tabs.Trigger>
          </Tabs.List>

          <Box pt="3" style={{ flexGrow: 1, minHeight: 0 }}>
            {/* GENERAL */}
            <Tabs.Content value="general" style={{ height: '100%' }}>
              <TypeGeneralTab
                scope={scope}
                tp={tp}
                onRefreshType={onRefreshType}
              />
            </Tabs.Content>

            {/* FIELDS */}
            <Tabs.Content value="fields" style={{ height: '100%', maxHeight: '100%' }}>
              <TypeFieldsTab
                tp={tp}
                onNavigateToType={onNavigateToType}
                scope={scope}
                onRefreshType={onRefreshType}
              />
            </Tabs.Content>

            {/* METHODS */}
            <Tabs.Content value="methods" style={{ height: '100%' }}>
              <MethodsTab
                methods={tp.methods}
                editorPathPrefix="type"
                targetName={tp.name}
                scope={scope}
                onRefresh={onRefreshType}
                initialSearch={methodSearch}
              />
            </Tabs.Content>

            {/* ROW */}
            <Tabs.Content value="row" style={{ height: '100%' }}>
              <TypeRowTab
                tp={tp}
                scope={scope}
                onRefreshType={onRefreshType}
              />
            </Tabs.Content>
          </Box>
        </Tabs.Root>

        <Flex gap="3" justify="end" flexShrink="0" style={{ paddingTop: '12px', marginTop: '12px' }}>
          <Dialog.Close>
            <Button type="button" variant="soft" color="gray" size="2" className="cursor-pointer">Close</Button>
          </Dialog.Close>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}