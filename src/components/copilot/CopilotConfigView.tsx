import {
  Flex,
  Text,
  Button,
  IconButton,
  Select,
  Badge,
  Box,
  Card,
  Separator,
  Tooltip,
} from '@radix-ui/themes';
import {
  PlusIcon,
  Pencil1Icon,
  TrashIcon,
  UpdateIcon,
} from '@radix-ui/react-icons';
import type { CopilotProfile } from '../../types';

interface CopilotConfigViewProps {
  profiles: CopilotProfile[];
  activeProfile: CopilotProfile | null;
  isLoading: boolean;
  isSaving: boolean;
  hasFetchError: boolean;
  onSelectProfile: (value: string) => void;
  onRefresh: () => void;
  onAddProfile: () => void;
  onEditProfile: (profile: CopilotProfile) => void;
  onDeleteProfile: (profile: CopilotProfile) => void;
  onContinueToPrompt: () => void;
  onClose: () => void;
}

export default function CopilotConfigView({
  profiles,
  activeProfile,
  isLoading,
  isSaving,
  hasFetchError,
  onSelectProfile,
  onRefresh,
  onAddProfile,
  onEditProfile,
  onDeleteProfile,
  onContinueToPrompt,
  onClose,
}: CopilotConfigViewProps) {
  return (
    <Flex direction="column" gap="3">
      <Text size="2" color="gray">
        Copilot is opt-in per workspace. Select an LLM configuration to enable it here, or add a new provider.
      </Text>

      <Flex direction="column" gap="1">
        <Text size="1" weight="bold">
          Active LLM for this workspace
        </Text>
        <Flex align="center" gap="2">
          <Box className="flex-1">
            <Select.Root
              value={activeProfile?.id ?? 'none'}
              disabled={isLoading || isSaving}
              onValueChange={onSelectProfile}
            >
              <Select.Trigger className="w-full" />
              <Select.Content>
                <Select.Item value="none">No LLM selected (Copilot off)</Select.Item>
                {profiles.length > 0 && <Select.Separator />}
                {profiles.map((p) => (
                  <Select.Item key={p.id} value={p.id}>
                    {p.name} — {p.model}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select.Root>
          </Box>

          <Tooltip content="Add new LLM configuration">
            <Button
              variant="soft"
              color="iris"
              disabled={isSaving}
              onClick={onAddProfile}
              className="cursor-pointer"
            >
              <PlusIcon width="14" height="14" />
              Add
            </Button>
          </Tooltip>

          <Tooltip content="Refresh configurations">
            <IconButton
              size="2"
              variant="soft"
              color="gray"
              disabled={isLoading}
              onClick={onRefresh}
              className="cursor-pointer"
            >
              <UpdateIcon width="14" height="14" className={isLoading ? 'animate-spin' : ''} />
            </IconButton>
          </Tooltip>
        </Flex>
      </Flex>

      <Separator size="4" />

      <Flex direction="column" gap="2">
        <Text size="1" weight="bold" color="gray">
          AVAILABLE CONFIGURATIONS ({isLoading ? '...' : profiles.length})
        </Text>

        {!hasFetchError && isLoading && profiles.length === 0 && (
          <Flex justify="center" py="2">
            <Text size="1" color="gray" className="animate-pulse">
              Loading configurations...
            </Text>
          </Flex>
        )}

        {!hasFetchError && !isLoading && profiles.length === 0 && (
          <Box
            py="3"
            px="2"
            style={{
              textAlign: 'center',
              border: '1px dashed var(--gray-5)',
              borderRadius: 'var(--radius-2)',
            }}
          >
            <Text size="1" color="gray">
              No LLM configurations found. Click Add to create one.
            </Text>
          </Box>
        )}

        {profiles.map((p) => (
          <Card
            key={p.id}
            size="1"
            style={{
              padding: '6px 8px',
              backgroundColor: 'var(--gray-2)',
              borderColor: 'var(--gray-4)',
            }}
          >
            <Flex align="center" justify="between" gap="2">
              <Flex direction="column" gap="0" style={{ minWidth: 0 }}>
                <Flex align="center" gap="2">
                  <Text size="2" weight="medium" truncate>
                    {p.name}
                  </Text>
                  {p.isBuiltIn && (
                    <Badge size="1" color="green" variant="soft">
                      Built-in
                    </Badge>
                  )}
                  {p.id === activeProfile?.id && (
                    <Badge size="1" color="iris" variant="solid">
                      Active
                    </Badge>
                  )}
                </Flex>
                <Text size="1" color="gray" truncate>
                  {p.model} · {p.timeout || 60}s · {p.baseUrl}
                </Text>
              </Flex>

              {!p.isBuiltIn && (
                <Flex align="center" gap="1" style={{ flexShrink: 0 }}>
                  <Tooltip content={`Edit ${p.name}`}>
                    <IconButton
                      variant="ghost"
                      color="gray"
                      size="1"
                      disabled={isSaving}
                      onClick={() => onEditProfile(p)}
                      className="cursor-pointer"
                    >
                      <Pencil1Icon width="12" height="12" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip content={`Delete ${p.name}`}>
                    <IconButton
                      variant="ghost"
                      color="red"
                      size="1"
                      disabled={isSaving}
                      onClick={() => onDeleteProfile(p)}
                      className="cursor-pointer"
                    >
                      <TrashIcon width="12" height="12" />
                    </IconButton>
                  </Tooltip>
                </Flex>
              )}
            </Flex>
          </Card>
        ))}
      </Flex>

      <Flex justify="end" gap="2" mt="2">
        <Button variant="soft" color="gray" onClick={onClose} className="cursor-pointer">
          Close
        </Button>
        <Button
          color="iris"
          disabled={!activeProfile}
          onClick={onContinueToPrompt}
          className="cursor-pointer"
        >
          Continue to Prompt
        </Button>
      </Flex>
    </Flex>
  );
}