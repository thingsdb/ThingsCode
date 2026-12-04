import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dialog,
  Flex,
  Text,
  Button,
  IconButton,
  TextArea,
  TextField,
  Select,
  Badge,
  Box,
  Card,
  Separator,
  Checkbox,
  Tooltip,
} from '@radix-ui/themes';
import {
  MagicWandIcon,
  GearIcon,
  PlusIcon,
  TrashIcon,
  ArrowLeftIcon,
  Cross2Icon,
  PlayIcon,
  UpdateIcon,
  ResetIcon,
} from '@radix-ui/react-icons';
import { useActiveWorkspace, useActiveWorkspaceId, useWebSocket } from '../../hooks';
import type { CopilotAnswer, CopilotProfile, CopilotProfileInput } from '../../types';
import { errStr } from '../../utils';
import CopilotMarkdownAnswer from './CopilotMarkdownAnswer';

interface CopilotModalProps {
  scope: string;
  onInsertCode?: (code: string) => void;
  onClose: () => void;
}

export interface CopilotChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

type ModalView = 'prompt' | 'config' | 'add-profile';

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

export default function CopilotModal({
  scope,
  onInsertCode,
  onClose,
}: CopilotModalProps) {
  const { emit } = useWebSocket();
  const activeId = useActiveWorkspaceId();
  const { copilotProfile, setCopilotProfile, activeContent, activeFile } = useActiveWorkspace();

  const [profiles, setProfiles] = useState<CopilotProfile[]>([]);
  const [isLoadingProfiles, setIsLoadingProfiles] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [newTimeout, setNewTimeout] = useState('60');

  // Open straight into config if no LLM is active for this workspace
  const [view, setView] = useState<ModalView>(() =>
    copilotProfile ? 'prompt' : 'config'
  );

  const lastError = activeFile?.result?.error?.trim() || null;

  // Multi-turn prompt view state
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<CopilotChatMessage[]>([]);
  const [includeEditorContext, setIncludeEditorContext] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const includeErrorContext = Boolean(lastError && dismissedError !== lastError);

  // Add-profile form state
  const [newName, setNewName] = useState('');
  const [newBaseUrl, setNewBaseUrl] = useState('');
  const [newApiKey, setNewApiKey] = useState('');
  const [newModel, setNewModel] = useState('');

  const promptInputRef = useRef<HTMLTextAreaElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);

  const fetchProfiles = useCallback(async () => {
    setIsLoadingProfiles(true);
    setFetchError(null);
    try {
      const response: CopilotProfile[] = await emit('FETCH_COPILOT_PROFILES');
      setProfiles(response);
    } catch (err: unknown) {
      console.error('Failed to fetch copilot profiles:', err);
      setFetchError(errStr(err, 'Failed to fetch copilot profiles.'));
    } finally {
      setIsLoadingProfiles(false);
    }
  }, [emit]);

  useEffect(() => {
    queueMicrotask(() => {
      void fetchProfiles();
    });
  }, [fetchProfiles]);

  useEffect(() => {
    if (view === 'prompt') {
      setTimeout(() => promptInputRef.current?.focus(), 50);
    }
  }, [view]);

  // Auto-scroll to latest message
  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isGenerating]);

  const handleClearChat = () => {
    if (isGenerating) return;
    setMessages([]);
    setGenerateError(null);
    setIncludeEditorContext(true);
    setDismissedError(null);
    setTimeout(() => promptInputRef.current?.focus(), 50);
  };

  const handleSelectProfile = async (value: string) => {
    const selected = value === 'none'
      ? null
      : profiles.find((p) => p.id === value) ?? null;

    setIsSaving(true);
    setFetchError(null);
    try {
      await emit('SET_WORKSPACE_COPILOT', {
        workspaceId: activeId,
        copilotProfileId: selected?.id ?? null,
      });
      setCopilotProfile(selected);
    } catch (err: unknown) {
      console.error('Failed to set workspace copilot:', err);
      setFetchError(errStr(err, 'Failed to update workspace copilot.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleApplyTemplate = (index: number) => {
    const tpl = PROVIDER_TEMPLATES[index];
    if (!tpl) return;
    setNewName(tpl.name);
    setNewBaseUrl(tpl.baseUrl);
    setNewModel(tpl.model);
    setNewTimeout(String(tpl.timeout));
  };

  const handleAddProfile = async () => {
    if (!newName.trim() || !newBaseUrl.trim() || !newModel.trim() || isSaving) return;

    const parsedTimeout = Math.max(1, Math.floor(Number(newTimeout) || 60));

    const payload: CopilotProfileInput = {
      name: newName.trim(),
      baseUrl: newBaseUrl.trim().replace(/\/+$/, ''),
      apiKey: newApiKey.trim(),
      model: newModel.trim(),
      timeout: parsedTimeout,
    };

    setIsSaving(true);
    setFetchError(null);
    try {
      const created: CopilotProfile = await emit('ADD_COPILOT_PROFILE', payload);
      await fetchProfiles();

      // Enable the newly created profile on the current workspace
      await emit('SET_WORKSPACE_COPILOT', {
        workspaceId: activeId,
        copilotProfileId: created.id,
      });
      setCopilotProfile(created);

      setNewName('');
      setNewBaseUrl('');
      setNewApiKey('');
      setNewModel('');
      setNewTimeout('60');
      setView('config');
    } catch (err: unknown) {
      console.error('Failed to create copilot profile:', err);
      setFetchError(errStr(err, 'Failed to save LLM configuration.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteProfile = async (profile: CopilotProfile) => {
    if (profile.isBuiltIn || isSaving) return;

    setIsSaving(true);
    setFetchError(null);
    try {
      await emit('REMOVE_COPILOT_PROFILE', { id: profile.id });
      if (copilotProfile?.id === profile.id) {
        await emit('SET_WORKSPACE_COPILOT', {
          workspaceId: activeId,
          copilotProfileId: null,
        });
        setCopilotProfile(null);
      }
      await fetchProfiles();
    } catch (err: unknown) {
      console.error('Failed to delete copilot profile:', err);
      setFetchError(errStr(err, 'Failed to delete configuration.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleGenerate = async () => {
    const trimmedPrompt = prompt.trim();
    if (!copilotProfile || !trimmedPrompt || isGenerating) return;

    const historySnapshot = [...messages];
    const shouldIncludeEditor = includeEditorContext;
    const shouldIncludeError = Boolean(lastError && includeErrorContext);

    setIsGenerating(true);
    setGenerateError(null);
    setPrompt('');
    setMessages((prev) => [...prev, { role: 'user', content: trimmedPrompt }]);
    if (shouldIncludeError) {
      setDismissedError(lastError);
    }

    try {
      const response: CopilotAnswer = await emit('COPILOT_ASK', {
        id: activeId,
        scope,
        prompt: trimmedPrompt,
        editorContent: shouldIncludeEditor ? activeContent : null,
        editorError: shouldIncludeError ? lastError : null,
        history: historySnapshot,
      }, undefined, copilotProfile.timeout * 1000);

      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: response.answer },
      ]);

      // Avoid re-sending the full editor content on subsequent follow-up turns
      if (shouldIncludeEditor) {
        setIncludeEditorContext(false);
      }
    } catch (err: unknown) {
      // Roll back the optimistic user message and restore prompt text on failure
      setMessages(historySnapshot);
      setPrompt(trimmedPrompt);
      setGenerateError(errStr(err, 'Failed to reach LLM endpoint.'));
    } finally {
      setIsGenerating(false);
      setTimeout(() => promptInputRef.current?.focus(), 50);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleGenerate();
    }
  };

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Content maxWidth="900px">
        {/* Header */}
        <Flex align="center" justify="between" mb="3">
          <Flex align="center" gap="2">
            {view === 'add-profile' && (
              <IconButton
                variant="ghost"
                color="gray"
                size="1"
                onClick={() => setView('config')}
                title="Back to configuration"
                className="cursor-pointer"
              >
                <ArrowLeftIcon width="15" height="15" />
              </IconButton>
            )}
            <MagicWandIcon width="16" height="16" color="var(--iris-11)" />
            <Dialog.Title size="3" mb="0">
              {view === 'prompt' && 'ThingsCode Copilot'}
              {view === 'config' && 'Copilot LLM Configuration'}
              {view === 'add-profile' && 'Add LLM Configuration'}
            </Dialog.Title>
            {view === 'prompt' && copilotProfile && (
              <Badge color="iris" variant="soft" size="1">
                {copilotProfile.name}
              </Badge>
            )}
          </Flex>

          <Flex align="center" gap="2">
            {view === 'prompt' && messages.length > 0 && (
              <Tooltip content="Clear conversation and start fresh">
                <Button
                  variant="ghost"
                  color="gray"
                  size="1"
                  disabled={isGenerating}
                  onClick={handleClearChat}
                  className="cursor-pointer"
                >
                  <ResetIcon width="13" height="13" />
                  New Chat
                </Button>
              </Tooltip>
            )}
            {view === 'prompt' && (
              <Tooltip content="Configure LLM providers">
                <IconButton
                  variant="ghost"
                  color="gray"
                  size="2"
                  onClick={() => setView('config')}
                  className="cursor-pointer"
                >
                  <GearIcon width="16" height="16" />
                </IconButton>
              </Tooltip>
            )}
            <IconButton
              variant="ghost"
              color="gray"
              size="2"
              onClick={onClose}
              title="Close (Esc)"
              className="cursor-pointer"
            >
              <Cross2Icon width="16" height="16" />
            </IconButton>
          </Flex>
        </Flex>

        {fetchError && (
          <Box
            py="2"
            px="3"
            mb="3"
            style={{
              backgroundColor: 'var(--red-2)',
              borderRadius: 'var(--radius-2)',
              border: '1px dashed var(--red-4)',
            }}
          >
            <Text size="1" color="red">
              {fetchError}
            </Text>
          </Box>
        )}

        {/* VIEW 1: PROMPT */}
        {view === 'prompt' && (
          <Flex direction="column" gap="3">
            {/* Conversation Thread */}
            {messages.length > 0 && (
              <Box
                pr="1"
                style={{
                  maxHeight: '380px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                {messages.map((msg, idx) =>
                  msg.role === 'user' ? (
                    <Flex key={idx} justify="end">
                      <Box
                        py="2"
                        px="3"
                        style={{
                          maxWidth: '82%',
                          backgroundColor: 'var(--iris-3)',
                          border: '1px solid var(--iris-5)',
                          borderRadius: 'var(--radius-3)',
                        }}
                      >
                        <Text size="2" style={{ whiteSpace: 'pre-wrap' }}>
                          {msg.content}
                        </Text>
                      </Box>
                    </Flex>
                  ) : (
                    <Box
                      key={idx}
                      py="2"
                      px="3"
                      style={{
                        backgroundColor: 'var(--gray-2)',
                        border: '1px solid var(--gray-4)',
                        borderRadius: 'var(--radius-3)',
                      }}
                    >
                      <CopilotMarkdownAnswer
                        markdown={msg.content}
                        onInsertCode={
                          onInsertCode
                            ? (code) => {
                              onInsertCode(code);
                              onClose();
                            }
                            : undefined
                        }
                      />
                    </Box>
                  )
                )}

                {isGenerating && (
                  <Flex align="center" gap="2" px="2" py="1">
                    <Text size="1" color="gray" className="animate-pulse">
                      Thinking...
                    </Text>
                  </Flex>
                )}

                <div ref={threadEndRef} />
              </Box>
            )}

            <TextArea
              ref={promptInputRef}
              rows={messages.length > 0 ? 2 : 4}
              placeholder={
                messages.length > 0
                  ? 'Ask a follow-up question or refine the code... (Ctrl+Enter to send)'
                  : 'Ask Copilot to generate a ThingsDB query, procedure, or explain code... (Ctrl+Enter to run)'
              }
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
            />

            <Flex align="center" justify="between">
              <Text as="label" size="1" color="gray" className="cursor-pointer select-none">
                <Flex align="center" gap="2">
                  <Checkbox
                    size="1"
                    checked={includeEditorContext}
                    onCheckedChange={(checked) => setIncludeEditorContext(Boolean(checked))}
                  />
                  Include current editor content
                </Flex>
              </Text>

              {lastError && (
                <Text as="label" size="1" color="gray" className="cursor-pointer select-none">
                  <Flex align="center" gap="2">
                    <Checkbox
                      size="1"
                      color="red"
                      checked={includeErrorContext}
                      onCheckedChange={(checked) => setDismissedError(checked ? null : lastError)}
                    />
                    Include last error
                  </Flex>
                </Text>
              )}

              <Text size="1" color="gray">
                Scope: <Text weight="bold">{scope || 'none'}</Text>
              </Text>
            </Flex>

            {generateError && (
              <Box
                py="2"
                px="3"
                style={{
                  backgroundColor: 'var(--red-2)',
                  borderRadius: 'var(--radius-2)',
                  border: '1px dashed var(--red-4)',
                }}
              >
                <Text size="1" color="red">
                  {generateError}
                </Text>
              </Box>
            )}

            <Flex justify="end" gap="2" mt="1">
              <Button variant="soft" color="gray" onClick={onClose} className="cursor-pointer">
                Close
              </Button>
              <Button
                color="iris"
                disabled={!prompt.trim() || isGenerating || !copilotProfile}
                loading={isGenerating}
                onClick={() => void handleGenerate()}
                className="cursor-pointer"
              >
                <PlayIcon width="13" height="13" />
                {messages.length > 0 ? 'Send' : 'Generate'}
              </Button>
            </Flex>
          </Flex>
        )}

        {/* VIEW 2: CONFIGURATION */}
        {view === 'config' && (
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
                    value={copilotProfile?.id ?? 'none'}
                    disabled={isLoadingProfiles || isSaving}
                    onValueChange={(val) => { void handleSelectProfile(val); }}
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
                    onClick={() => setView('add-profile')}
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
                    disabled={isLoadingProfiles}
                    onClick={() => { void fetchProfiles(); }}
                    className="cursor-pointer"
                  >
                    <UpdateIcon width="14" height="14" className={isLoadingProfiles ? 'animate-spin' : ''} />
                  </IconButton>
                </Tooltip>
              </Flex>
            </Flex>

            <Separator size="4" />

            <Flex direction="column" gap="2">
              <Text size="1" weight="bold" color="gray">
                AVAILABLE CONFIGURATIONS ({isLoadingProfiles ? '...' : profiles.length})
              </Text>

              {!fetchError && isLoadingProfiles && profiles.length === 0 && (
                <Flex justify="center" py="2">
                  <Text size="1" color="gray" className="animate-pulse">
                    Loading configurations...
                  </Text>
                </Flex>
              )}

              {!fetchError && !isLoadingProfiles && profiles.length === 0 && (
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
                        {p.id === copilotProfile?.id && (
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
                      <Tooltip content={`Delete ${p.name}`}>
                        <IconButton
                          variant="ghost"
                          color="red"
                          size="1"
                          disabled={isSaving}
                          onClick={() => { void handleDeleteProfile(p); }}
                          className="cursor-pointer"
                          style={{ flexShrink: 0 }}
                        >
                          <TrashIcon width="12" height="12" />
                        </IconButton>
                      </Tooltip>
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
                disabled={!copilotProfile}
                onClick={() => setView('prompt')}
                className="cursor-pointer"
              >
                Continue to Prompt
              </Button>
            </Flex>
          </Flex>
        )}

        {/* VIEW 3: ADD NEW CONFIGURATION */}
        {view === 'add-profile' && (
          <Flex direction="column" gap="3">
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

            <Flex direction="column" gap="1">
              <Text size="1" weight="bold">
                Display Name
              </Text>
              <TextField.Root
                placeholder="e.g. OpenRouter Free or Local vLLM"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </Flex>

            <Flex direction="column" gap="1">
              <Text size="1" weight="bold">
                Base URL (OpenAI-compatible)
              </Text>
              <TextField.Root
                placeholder="https://openrouter.ai/api/v1"
                value={newBaseUrl}
                onChange={(e) => setNewBaseUrl(e.target.value)}
              />
            </Flex>

            <Flex direction="column" gap="1">
              <Text size="1" weight="bold">
                Model ID
              </Text>
              <TextField.Root
                placeholder="e.g. openrouter/free or qwen2.5-coder:7b"
                value={newModel}
                onChange={(e) => setNewModel(e.target.value)}
              />
            </Flex>

            <Flex direction="column" gap="1">
              <Text size="1" weight="bold">
                API Key
              </Text>
              <TextField.Root
                type="password"
                placeholder="sk-... (leave blank if local endpoint requires none)"
                value={newApiKey}
                onChange={(e) => setNewApiKey(e.target.value)}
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
                value={newTimeout}
                onChange={(e) => setNewTimeout(e.target.value)}
              />
            </Flex>

            <Flex justify="end" gap="2" mt="2">
              <Button
                variant="soft"
                color="gray"
                disabled={isSaving}
                onClick={() => setView('config')}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                color="iris"
                loading={isSaving}
                disabled={!newName.trim() || !newBaseUrl.trim() || !newModel.trim() || isSaving}
                onClick={() => { void handleAddProfile(); }}
                className="cursor-pointer"
              >
                Save & Enable
              </Button>
            </Flex>
          </Flex>
        )}
      </Dialog.Content>
    </Dialog.Root>
  );
}