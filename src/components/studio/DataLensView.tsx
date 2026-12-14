import { Flex, Box, Text, Badge, ScrollArea, Separator } from '@radix-ui/themes';
import { LayersIcon, TableIcon } from '@radix-ui/react-icons';
import { useActiveWorkspace } from '../../hooks';
import DataLensTable from './DataLensTable';

export default function DataLensView() {
  const { activeLensContext } = useActiveWorkspace();

  if (!activeLensContext) {
    return null;
  }

  const { group, lens } = activeLensContext;

  return (
    <Flex
      direction="column"
      style={{
        flex: '1 1 0%',
        minHeight: 0,
        height: '100%',
        backgroundColor: 'var(--color-background)',
      }}
    >
      {/* View Header */}
      <Flex
        px="4"
        py="3"
        align="center"
        justify="between"
        style={{
          borderBottom: '1px solid var(--gray-4)',
          backgroundColor: 'var(--gray-2)',
          flexShrink: 0,
        }}
      >
        <Flex align="center" gap="2">
          <LayersIcon width="14" height="14" color="var(--gray-10)" />
          <Text size="2" color="gray">
            {group.name}
          </Text>
          <Separator orientation="vertical" size="1" />
          <TableIcon width="14" height="14" color="var(--iris-10)" />
          <Text size="3" weight="bold">
            {lens.name}
          </Text>
          <Badge size="1" variant="soft" color="iris">
            {group.scope}
          </Badge>
        </Flex>
      </Flex>

      {/* Main Scrollable Table Canvas */}
      <Box style={{ flex: '1 1 0%', minHeight: 0, overflow: 'hidden' }}>
        <ScrollArea type="auto" style={{ height: '100%' }}>
          <Box p="4">
            <DataLensTable
              key={`${group.id}:${lens.id}`}
              scope={group.scope}
              lens={lens}
            />
          </Box>
        </ScrollArea>
      </Box>
    </Flex>
  );
}