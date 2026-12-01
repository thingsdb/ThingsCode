import { useState, useMemo } from 'react';
import { Dialog, Flex, Button, Box, Text, Badge, Tabs, ScrollArea, Card } from '@radix-ui/themes';
import type { Type } from '../../types';
import { MethodsTab } from '../';
import FieldsTab from './TypeFieldsTab';
import TypeGeneralTab from './TypeGeneralTab';

interface TypeModalProps {
  onClose: (open: boolean) => void;
  tp: Type;
  scope: string;
  onNavigateToType: (name: string) => void;
  onRefreshType?: () => void;
  onTypeRenamed?: (newName: string) => void;
}

export default function TypeModal({
  onClose,
  tp,
  scope,
  onNavigateToType,
  onRefreshType,
  onTypeRenamed,
}: TypeModalProps) {
  const [activeTab, setActiveTab] = useState<string>('general');

  // Pre-calculate field names for O(1) membership checks
  const fieldNames = useMemo(() => new Set(tp.fields.map(([name]) => name)), [tp.fields]);

  return (
    <Dialog.Root defaultOpen onOpenChange={onClose}>
      <Dialog.Content aria-describedby={undefined} style={{ width: '65vw', maxWidth: '1024px', padding: '16px' }}>
        <Box flexShrink="0" mb="3">
          <Dialog.Title size="3" style={{ margin: 0 }}>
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
                onTypeRenamed={onTypeRenamed}
              />
            </Tabs.Content>

            {/* FIELDS */}
            <Tabs.Content value="fields" style={{ height: '100%', maxHeight: '100%' }}>
              <FieldsTab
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
                editorPathPrefix="enum"
                fallbackText="No methods defined on this type."
              />
            </Tabs.Content>

            {/* ROW */}
            <Tabs.Content value="row" style={{ height: '100%' }}>
              {!tp.row || tp.row.length === 0 ? (
                <Flex align="center" justify="center" style={{ height: '100%' }}>
                  <Text size="2" style={{ fontStyle: 'italic', color: 'var(--gray-8)' }}>
                    {'Row mode disabled: define columns to format wrapped instances of this type as value arrays.'}
                  </Text>
                </Flex>
              ) : (
                <ScrollArea type="auto" scrollbars="vertical" style={{ height: '100%' }}>
                  <Flex direction="column" gap="2" pr="3">
                    {tp.row.map((colName, index) => {
                      const isField = fieldNames.has(colName);
                      return (
                        <Card key={`${colName}-${index}`} size="1" variant="surface">
                          <Flex align="center" justify="between" px="2" py="1">
                            <Flex align="center" gap="2">
                              <Text size="1" color="gray" weight="bold" style={{ minWidth: 20 }}>
                                #{index + 1}
                              </Text>
                              <Text size="2" weight="medium">
                                {colName}
                              </Text>
                            </Flex>
                            <Badge
                              size="1"
                              variant="soft"
                              color={isField ? 'blue' : 'purple'}
                            >
                              {isField ? 'Field' : 'Method'}
                            </Badge>
                          </Flex>
                        </Card>
                      );
                    })}
                  </Flex>
                </ScrollArea>
              )}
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