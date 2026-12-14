import { useMemo, useState } from 'react';
import { Badge, Button, DataList, Flex } from '@radix-ui/themes';
import { LayersIcon, PlusIcon } from '@radix-ui/react-icons';
import type { DataLensGroup, Module } from '../../types';
import { parseLensImportPayload } from '../../utils/dataLens';
import DataLensGroupModal from './DataLensGroupModal';

export interface ModuleDataLensesItemProps {
  module: Module;
}

export default function ModuleDataLensesItem({ module }: ModuleDataLensesItemProps) {
  const [lensGroupToAdd, setLensGroupToAdd] = useState<DataLensGroup | null>(null);

  const attachedLensData = useMemo(() => {
    const rawDataLenses = module.ticode?.dataLenses;
    if (!rawDataLenses || typeof rawDataLenses !== 'object') return null;

    try {
      return parseLensImportPayload(JSON.stringify(rawDataLenses));
    } catch {
      return null;
    }
  }, [module.ticode]);

  if (!attachedLensData) return null;

  const handleOpenAddModal = () => {
    const rawDataLenses = module.ticode?.dataLenses;
    if (!rawDataLenses || typeof rawDataLenses !== 'object') return;

    try {
      const hydrated = parseLensImportPayload(JSON.stringify(rawDataLenses));
      setLensGroupToAdd({
        id: crypto.randomUUID(),
        name: module.name,
        scope: hydrated.scopeHint ?? module.scope ?? '',
        lenses: hydrated.lenses,
      });
    } catch {
      // ignore invalid payload
    }
  };

  return (
    <>
      <DataList.Item>
        <DataList.Label color="gray">Data Lenses</DataList.Label>
        <DataList.Value>
          <Flex align="center" gap="3" wrap="wrap">
            <Flex align="center" gap="1">
              <Badge color="iris" variant="soft">
                <LayersIcon width="12" height="12" />
                {attachedLensData.lenses.length}{' '}
                {attachedLensData.lenses.length === 1 ? 'lens' : 'lenses'}
              </Badge>
              {attachedLensData.scopeHint && (
                <Badge
                  color="gray"
                  variant="surface"
                  style={{ fontFamily: 'monospace' }}
                >
                  {attachedLensData.scopeHint}
                </Badge>
              )}
            </Flex>

            <Button
              size="1"
              variant="soft"
              color="iris"
              className="cursor-pointer"
              onClick={handleOpenAddModal}
            >
              <PlusIcon width="13" height="13" />
              Add Attached Data Lenses
            </Button>
          </Flex>
        </DataList.Value>
      </DataList.Item>

      {lensGroupToAdd && (
        <DataLensGroupModal
          key={lensGroupToAdd.id}
          open={true}
          isNew={true}
          onOpenChange={(open) => {
            if (!open) setLensGroupToAdd(null);
          }}
          initialGroup={lensGroupToAdd}
          initialMode="create"
        />
      )}
    </>
  );
}