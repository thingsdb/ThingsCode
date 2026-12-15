import { useState } from 'react';
import {
  Flex,
  Text,
  Button,
  TextField,
} from '@radix-ui/themes';
import type { CopilotProfile, CopilotProfileInput } from '../../types';

const PROVIDER_TEMPLATES = [
  {
    label: 'Local Ollama (Free)',
    name: 'Local Ollama',
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5-coder:7b',
    timeout: 180,
  },
  {
    label: 'OpenRouter (Free Tier)',
    name: 'OpenRouter Free',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openrouter/free',
    timeout: 45,
  },
  {
    label: 'Google Gemini (Free Tier)',
    name: 'Gemini 4 Hydrogen',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-4-hydrogen',
    timeout: 45,
  },
  {
    label: 'Custom OpenAI-Compatible',
    name: '',
    baseUrl: '',
    model: '',
    timeout: 60,
  },
];

interface CopilotProfileFormViewProps {
  editingProfile: CopilotProfile | null;
  isSaving: boolean;
  onSave: (input: CopilotProfileInput) => Promise<void>;
  onCancel: () => void;
}

export default function CopilotProfileFormView({
  editingProfile,
  isSaving,
  onSave,
  onCancel,
}: CopilotProfileFormViewProps) {
  const [name, setName] = useState(editingProfile?.name ?? '');
  const [baseUrl, setBaseUrl] = useState(editingProfile?.baseUrl ?? '');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(editingProfile?.model ?? '');
  const [timeout, setTimeout] = useState(String(editingProfile?.timeout || 60));

  const handleApplyTemplate = (index: number) => {
    const tpl = PROVIDER_TEMPLATES[index];
    if (!tpl) return;
    setName(tpl.name);
    setBaseUrl(tpl.baseUrl);
    setModel(tpl.model);
    setTimeout(String(tpl.timeout));
  };

  const handleSubmit = async () => {
    if (!name.trim() || !baseUrl.trim() || !model.trim() || isSaving) return;

    const parsedTimeout = Math.max(1, Math.floor(Number(timeout) || 60));
    await onSave({
      name: name.trim(),
      baseUrl: baseUrl.trim().replace(/\/+$/, ''),
      apiKey: apiKey.trim(),
      model: model.trim(),
      timeout: parsedTimeout,
    });
  };

  return (
    <Flex direction="column" gap="3">
      {!editingProfile && (
        <Flex direction="column" gap="1">
          <Text size="1" weight="bold" color="gray">
            Quick-Fill Provider Template
          </Text>
          <Flex gap="1" wrap="wrap">
            {PROVIDER_TEMPLATES.map((tpl, idx) => (
              <Button
                key={tpl.label}
                size="1"
                variant="soft"
                color="gray"
                onClick={() => handleApplyTemplate(idx)}
                className="cursor-pointer"
              >
                {tpl.label}
              </Button>
            ))}
          </Flex>
        </Flex>
      )}

      <Flex direction="column" gap="1">
        <Text size="1" weight="bold">
          Display Name
        </Text>
        <TextField.Root
          placeholder="e.g. OpenRouter Free or Local vLLM"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Flex>

      <Flex direction="column" gap="1">
        <Text size="1" weight="bold">
          Base URL (OpenAI-compatible)
        </Text>
        <TextField.Root
          placeholder="https://openrouter.ai/api/v1"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
        />
      </Flex>

      <Flex direction="column" gap="1">
        <Text size="1" weight="bold">
          Model ID
        </Text>
        <TextField.Root
          placeholder="e.g. openrouter/free or qwen2.5-coder:7b"
          value={model}
          onChange={(e) => setModel(e.target.value)}
        />
      </Flex>

      <Flex direction="column" gap="1">
        <Text size="1" weight="bold">
          API Key
        </Text>
        <TextField.Root
          type="password"
          placeholder={
            editingProfile
              ? 'Leave blank to keep existing API key'
              : 'sk-... (leave blank if local endpoint requires none)'
          }
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
        />
      </Flex>

      <Flex direction="column" gap="1">
        <Text size="1" weight="bold">
          Timeout (seconds)
        </Text>
        <TextField.Root
          type="number"
          min={1}
          max={3600}
          placeholder="60"
          value={timeout}
          onChange={(e) => setTimeout(e.target.value)}
        />
      </Flex>

      <Flex justify="end" gap="2" mt="2">
        <Button
          variant="soft"
          color="gray"
          disabled={isSaving}
          onClick={onCancel}
          className="cursor-pointer"
        >
          Cancel
        </Button>
        <Button
          color="iris"
          loading={isSaving}
          disabled={!name.trim() || !baseUrl.trim() || !model.trim() || isSaving}
          onClick={() => { void handleSubmit(); }}
          className="cursor-pointer"
        >
          {editingProfile ? 'Save Changes' : 'Save & Enable'}
        </Button>
      </Flex>
    </Flex>
  );
}