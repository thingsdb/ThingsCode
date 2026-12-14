import { useState, useEffect, useCallback } from 'react';
import { Flex, Box, Text, Button, Badge, Callout, Spinner } from '@radix-ui/themes';
import { UpdateIcon, ExclamationTriangleIcon } from '@radix-ui/react-icons';
import { useActiveWorkspace, useWebSocket } from '../../hooks';
import { ThingExplorer } from '../';
import { isThingRef } from '../../utils';
import { isPassthroughIdQuery } from '../../utils/dataLensQuery';

export interface DataLensInspectPanelProps {
  scope: string;
  inspectQuery: string;
  idField: string;
  idValue: unknown;
}

function extractThingId(value: unknown): number | undefined {
  // 1. Plain integer (e.g. inspect query is simply `id;`)
  if (typeof value === 'number' && Number.isInteger(value)) {
    return value;
  }

  // 2. ThingsDB thing reference (e.g. `{"#": 42}` or `isThingRef(value)`)
  if (isThingRef(value)) {
    const id = Object.values(value as Record<string, unknown>)[0];
    return typeof id === 'number' && Number.isInteger(id) ? id : undefined;
  }

  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;

    if (typeof obj['#'] === 'number' && Number.isInteger(obj['#'])) {
      return obj['#'];
    }

    // 3. Single-key object wrapping an integer ID (e.g. `{ id: 42 }` or `{ user_id: 42 }`)
    const entries = Object.entries(obj);
    if (entries.length === 1) {
      const [, singleVal] = entries[0];
      if (typeof singleVal === 'number' && Number.isInteger(singleVal)) {
        return singleVal;
      }
    }
  }

  return undefined;
}

export default function DataLensInspectPanel({
  scope,
  inspectQuery,
  idField,
  idValue,
}: DataLensInspectPanelProps) {
  const { workspace } = useActiveWorkspace();
  const { emit } = useWebSocket();

  const [data, setData] = useState<unknown>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const executeInspect = useCallback(async () => {
    if (isPassthroughIdQuery(inspectQuery, idField)) {
      return idValue;
    }
    const res = await emit<{ data?: unknown; result?: unknown; error?: string }>(
      'EXEC_CODE',
      {
        id: workspace.id,
        scope,
        code: inspectQuery,
        vars: { [idField]: idValue },
      },
      true
    );
    if (res?.error) {
      throw new Error(res.error);
    }
    return res?.data !== undefined ? res.data : res?.result !== undefined ? res.result : res;
  }, [emit, workspace.id, scope, inspectQuery, idField, idValue]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const nextData = await executeInspect();
        if (!cancelled) {
          setData(nextData);
          setError(null);
          setRefreshKey((k) => k + 1);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to inspect object.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [executeInspect]);

  const handleRefresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const nextData = await executeInspect();
      setData(nextData);
      setRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to inspect object.');
    } finally {
      setLoading(false);
    }
  };

  const thingId = extractThingId(data);

  return (
    <Box
      p="3"
      style={{
        backgroundColor: 'var(--color-panel-solid)',
        borderRadius: 'var(--radius-2)',
        border: '1px solid var(--gray-4)',
      }}
    >
      <Flex justify="between" align="center" mb="2">
        <Flex align="center" gap="2">
          <Text size="1" weight="bold" color="gray">
            INSPECT
          </Text>
          <Badge size="1" variant="soft" color="iris">
            {idField} = {JSON.stringify(idValue)}
          </Badge>
          {thingId !== undefined && (
            <Badge size="1" variant="outline" color="gray">
              #{thingId}
            </Badge>
          )}
        </Flex>

        <Button
          size="1"
          variant="ghost"
          color="gray"
          disabled={loading}
          onClick={() => void handleRefresh()}
          style={{ cursor: 'pointer' }}
        >
          <UpdateIcon width="12" height="12" className={loading ? 'animate-spin' : ''} />
          Refresh
        </Button>
      </Flex>

      {loading ? (
        <Flex align="center" gap="2" py="2">
          <Spinner size="1" />
          <Text size="1" color="gray">
            Loading object...
          </Text>
        </Flex>
      ) : error ? (
        <Callout.Root color="red" size="1">
          <Callout.Icon>
            <ExclamationTriangleIcon />
          </Callout.Icon>
          <Callout.Text>{error}</Callout.Text>
        </Callout.Root>
      ) : thingId !== undefined ? (
        <Box style={{ paddingLeft: '12px', borderLeft: '2px solid var(--iris-4)' }}>
          <ThingExplorer
            key={`${scope}:${thingId}:${refreshKey}`}
            scope={scope}
            startThingId={thingId}
          />
        </Box>
      ) : (
        <Box
          p="2"
          style={{
            backgroundColor: 'var(--gray-2)',
            borderRadius: 'var(--radius-2)',
            fontFamily: 'var(--code-font-family)',
            fontSize: '12px',
            whiteSpace: 'pre-wrap',
            overflowX: 'auto',
            maxHeight: '280px',
          }}
        >
          {data === null || data === undefined ? 'nil' : JSON.stringify(data, null, 2)}
        </Box>
      )}
    </Box>
  );
}