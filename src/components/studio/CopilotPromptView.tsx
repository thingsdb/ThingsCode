import { useEffect, useRef, useState } from 'react';
import {
  Flex,
  Text,
  Button,
  TextArea,
  Box,
  Checkbox,
} from '@radix-ui/themes';
import { PlayIcon } from '@radix-ui/react-icons';
import { useActiveWorkspace, useActiveWorkspaceId, useWebSocket } from '../../hooks';
import type { CopilotAnswer } from '../../types';
import { errStr } from '../../utils';
import CopilotMarkdownAnswer from './CopilotMarkdownAnswer';

export interface CopilotChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface CopilotPromptViewProps {
  scope: string;
  messages: CopilotChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<CopilotChatMessage[]>>;
  isGenerating: boolean;
  setIsGenerating: React.Dispatch<React.SetStateAction<boolean>>;
  includeEditorContext: boolean;
  setIncludeEditorContext: React.Dispatch<React.SetStateAction<boolean>>;
  dismissedError: string | null;
  setDismissedError: React.Dispatch<React.SetStateAction<string | null>>;
  generateError: string | null;
  setGenerateError: React.Dispatch<React.SetStateAction<string | null>>;
  focusTrigger: number;
  onInsertCode?: (code: string) => void;
  onClose: () => void;
}

export default function CopilotPromptView({
  scope,
  messages,
  setMessages,
  isGenerating,
  setIsGenerating,
  includeEditorContext,
  setIncludeEditorContext,
  dismissedError,
  setDismissedError,
  generateError,
  setGenerateError,
  focusTrigger,
  onInsertCode,
  onClose,
}: CopilotPromptViewProps) {
  const { emit } = useWebSocket();
  const activeId = useActiveWorkspaceId();
  const { copilotProfile, activeContent, activeFile } = useActiveWorkspace();

  const [prompt, setPrompt] = useState('');
  const promptInputRef = useRef<HTMLTextAreaElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);

  const lastError = activeFile?.result?.error?.trim() || null;
  const includeErrorContext = Boolean(lastError && dismissedError !== lastError);

  useEffect(() => {
    setTimeout(() => promptInputRef.current?.focus(), 50);
  }, [focusTrigger]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isGenerating]);

  const handleGenerate = async () => {
    const trimmedPrompt = prompt.trim();
    if (!copilotProfile || !trimmedPrompt || isGenerating) return;

    const historySnapshot = [...messages];
    const shouldIncludeEditor = includeEditorContext;
    const shouldIncludeError = Boolean(lastError && includeErrorContext);
    const previousDismissedError = dismissedError;

    setIsGenerating(true);
    setGenerateError(null);
    setPrompt('');
    setMessages((prev) => [...prev, { role: 'user', content: trimmedPrompt }]);
    if (shouldIncludeError) {
      setDismissedError(lastError);
    }

    try {
      const response: CopilotAnswer = await emit(
        'COPILOT_ASK',
        {
          id: activeId,
          scope,
          prompt: trimmedPrompt,
          editorContent: shouldIncludeEditor ? activeContent : null,
          editorError: shouldIncludeError ? lastError : null,
          history: historySnapshot,
        },
        undefined,
        copilotProfile.timeout * 1000
      );

      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: response.answer },
      ]);

      if (shouldIncludeEditor) {
        setIncludeEditorContext(false);
      }
    } catch (err: unknown) {
      setMessages(historySnapshot);
      setPrompt(trimmedPrompt);
      setDismissedError(previousDismissedError);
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
    <Flex direction="column" gap="3">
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
  );
}