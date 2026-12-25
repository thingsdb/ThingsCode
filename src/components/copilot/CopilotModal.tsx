import { useCallback, useEffect, useState } from 'react';
import {
  Dialog,
  Flex,
  Text,
  Button,
  IconButton,
  Badge,
  Box,
  Tooltip,
} from '@radix-ui/themes';
import {
  MagicWandIcon,
  GearIcon,
  ArrowLeftIcon,
  Cross2Icon,
  ResetIcon,
} from '@radix-ui/react-icons';
import { useActiveWorkspace, useActiveWorkspaceId, useDraggableModal, useWebSocket } from '../../hooks';
import type { CopilotProfile, CopilotProfileInput } from '../../types';
import { errStr } from '../../utils';
import CopilotPromptView, { type CopilotChatMessage } from './CopilotPromptView';
import CopilotConfigView from './CopilotConfigView';
import CopilotProfileFormView from './CopilotProfileFormView';

interface CopilotModalProps {
  scope: string;
  onInsertCode?: (code: string) => void;
  onClose: () => void;
}

type ModalView = 'prompt' | 'config' | 'edit-profile';

export default function CopilotModal({
  scope,
  onInsertCode,
  onClose,
}: CopilotModalProps) {
  const { emit } = useWebSocket();
  const activeId = useActiveWorkspaceId();
  const { copilotProfile, setCopilotProfile } = useActiveWorkspace();

  const [profiles, setProfiles] = useState<CopilotProfile[]>([]);
  const [isLoadingProfiles, setIsLoadingProfiles] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState<CopilotProfile | null>(null);
  const { style: dragStyle, handleProps, resetPosition } = useDraggableModal();

  const [view, setView] = useState<ModalView>(() =>
    copilotProfile ? 'prompt' : 'config'
  );

  // Chat state kept in modal so switching to config and back preserves the thread
  const [messages, setMessages] = useState<CopilotChatMessage[]>([]);
  const [includeEditorContext, setIncludeEditorContext] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const [focusTrigger, setFocusTrigger] = useState(0);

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

  const handleClearChat = () => {
    if (isGenerating) return;
    setMessages([]);
    setGenerateError(null);
    setIncludeEditorContext(true);
    setDismissedError(null);
    setFocusTrigger((n) => n + 1);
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

  const handleSaveProfile = async (payload: CopilotProfileInput) => {
    setIsSaving(true);
    setFetchError(null);
    try {
      if (editingProfile) {
        const updated: CopilotProfile = await emit('UPDATE_COPILOT_PROFILE', {
          id: editingProfile.id,
          ...payload,
        });
        await fetchProfiles();
        if (copilotProfile?.id === updated.id) {
          setCopilotProfile(updated);
        }
      } else {
        const created: CopilotProfile = await emit('ADD_COPILOT_PROFILE', payload);
        await fetchProfiles();
        await emit('SET_WORKSPACE_COPILOT', {
          workspaceId: activeId,
          copilotProfileId: created.id,
        });
        setCopilotProfile(created);
      }

      setEditingProfile(null);
      setView('config');
    } catch (err: unknown) {
      console.error('Failed to save copilot profile:', err);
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

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) {
          resetPosition();
          onClose();
        }
      }}
    >
      <Dialog.Content
        style={{
          maxWidth: '900px',
          ...dragStyle,
        }}
      >
        <Flex align="center" justify="between" mb="3">
          <Flex align="center" gap="2">
            {view === 'edit-profile' && (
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
            <Dialog.Title
              size="3"
              mb="0"
              {...handleProps}
            >
              {view === 'prompt' && 'ThingsCode Copilot'}
              {view === 'config' && 'Copilot LLM Configuration'}
              {view === 'edit-profile' && (editingProfile ? 'Edit LLM Configuration' : 'Add LLM Configuration')}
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

        {view === 'prompt' && (
          <CopilotPromptView
            scope={scope}
            messages={messages}
            setMessages={setMessages}
            isGenerating={isGenerating}
            setIsGenerating={setIsGenerating}
            includeEditorContext={includeEditorContext}
            setIncludeEditorContext={setIncludeEditorContext}
            dismissedError={dismissedError}
            setDismissedError={setDismissedError}
            generateError={generateError}
            setGenerateError={setGenerateError}
            focusTrigger={focusTrigger}
            onInsertCode={onInsertCode}
            onClose={onClose}
          />
        )}

        {view === 'config' && (
          <CopilotConfigView
            profiles={profiles}
            activeProfile={copilotProfile}
            isLoading={isLoadingProfiles}
            isSaving={isSaving}
            hasFetchError={Boolean(fetchError)}
            onSelectProfile={(val) => { void handleSelectProfile(val); }}
            onRefresh={() => { void fetchProfiles(); }}
            onAddProfile={() => {
              setEditingProfile(null);
              setFetchError(null);
              setView('edit-profile');
            }}
            onEditProfile={(profile) => {
              if (profile.isBuiltIn) return;
              setEditingProfile(profile);
              setFetchError(null);
              setView('edit-profile');
            }}
            onDeleteProfile={(profile) => { void handleDeleteProfile(profile); }}
            onContinueToPrompt={() => setView('prompt')}
            onClose={onClose}
          />
        )}

        {view === 'edit-profile' && (
          <CopilotProfileFormView
            key={editingProfile?.id ?? 'new'}
            editingProfile={editingProfile}
            isSaving={isSaving}
            onSave={handleSaveProfile}
            onCancel={() => setView('config')}
          />
        )}
      </Dialog.Content>
    </Dialog.Root>
  );
}