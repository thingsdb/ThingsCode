import { useState, useMemo } from 'react';
import { Dialog, Flex, Button, Box, Text, Badge, Tabs } from '@radix-ui/themes';
import type { Module } from '../../types';
import ExposesTab from './ExposesTab';
import ModuleConfTab from './ModuleConfTab';
import ModuleGeneralTab from './ModuleGeneralTab';

interface ModuleModalProps {
  onClose: (open: boolean) => void;
  scope: string;
  module: Module;
  onRefreshModule?: () => void;
}

export default function ModuleModal({
  onClose,
  scope,
  module,
  onRefreshModule,
}: ModuleModalProps) {
  const [activeTab, setActiveTab] = useState<string>('general');

  const exposes = useMemo<string | null>(() => {
    return module.exposes ? JSON.stringify(module.exposes, null, 2) : null;
  }, [module]);

  return (
    <Dialog.Root defaultOpen onOpenChange={onClose}>
      <Dialog.Content aria-describedby={undefined} style={{
        width: '65vw',
        maxWidth: '1024px',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        maxHeight: '85vh'
      }}>
        {/* HEADER */}
        <Box flexShrink="0" mb="2">
          <Dialog.Title size="3" style={{ margin: 0 }}>
            <Flex align="center" justify="between">
              <Flex align="center" gap="2">
                <Badge size="2" color="iris" variant="surface" style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 'bold' }}>
                  {module.name}
                </Badge>
                <Text size="3" weight="bold" color="gray">Details ({scope})</Text>
              </Flex>
              {/* ⚡ PENDING/OK/FAILED */}
              {module.status === "installing module..." ? (
                <Badge color="amber" variant="surface" size="1" style={{ gap: '2px', padding: '0 5px', flexShrink: 0 }}>
                  <Text size="1" weight="medium" style={{ fontSize: '10px', letterSpacing: '0.03em' }}>installing…</Text>
                </Badge>
              ) : module.status === "running" ? (
                <Badge color="green" variant="outline" size="1" style={{ gap: '2px', padding: '0 5px', flexShrink: 0, borderColor: 'var(--gray-5)' }}>
                  <Text size="1" weight="medium" style={{ fontSize: '10px', color: 'var(--green-10)' }}>running</Text>
                </Badge>
              ) : (
                <Badge color="red" variant="outline" size="1" style={{ gap: '2px', padding: '0 5px', flexShrink: 0, borderColor: 'var(--gray-5)' }}>
                  <Text size="1" weight="medium" style={{ fontSize: '10px', color: 'var(--red-10)' }}>fault</Text>
                </Badge>
              )}
            </Flex>
          </Dialog.Title>
        </Box>

        {/* TABS CONTROLLER */}
        <Tabs.Root value={activeTab} onValueChange={setActiveTab} style={{
          height: '52vh',
          display: 'flex',
          flexDirection: 'column',
          flexGrow: 1,
          minHeight: 0,
          overflow: 'hidden'
        }}>
          <Tabs.List size="2" style={{ flexShrink: 0 }}>
            <Tabs.Trigger value="general" className="cursor-pointer">
              General
            </Tabs.Trigger>
            <Tabs.Trigger value="conf" className="cursor-pointer">
              Configuration
            </Tabs.Trigger>
            <Tabs.Trigger value="exposes" className="cursor-pointer">
              Exposes
            </Tabs.Trigger>
          </Tabs.List>

          <Box pt="3" style={{ flexGrow: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>

            {/* GENERAL */}
            <Tabs.Content value="general" style={{ height: '100%' }}>
              <ModuleGeneralTab
                module={module}
                currentScope={scope}
                onRefreshModule={onRefreshModule}
              />
            </Tabs.Content>

            {/* CONF */}
            <Tabs.Content value="conf" style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <ModuleConfTab
                moduleName={module.name}
                conf={module.conf}
                confHint={module.confHint}
                confError={module.confError}
                onRefreshModule={onRefreshModule}
              />
            </Tabs.Content>

            {/* EXPOSES */}
            <Tabs.Content value="exposes" style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <ExposesTab exposes={exposes} moduleName={module.name} />
            </Tabs.Content>

          </Box>
        </Tabs.Root>

        {/* FOOTER */}
        <Flex gap="3" justify="end" flexShrink="0" style={{ paddingTop: '12px', marginTop: '12px', borderTop: '1px solid var(--gray-4)' }}>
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