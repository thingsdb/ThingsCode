package copilot

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

const maxHistoryMessages = 8
const maxToolIterations = 12

type QueryRunner interface {
	RunQuery(ctx context.Context, scope string, code string, vars map[string]any) (any, error)
}

type ProviderConfig struct {
	Name    string
	BaseURL string
	APIKey  string
	Model   string
	Timeout int
}

type HistoryMessage struct {
	Role    string `json:"role"` // "user" or "assistant"
	Content string `json:"content"`
}

type AskRequest struct {
	Scope         string
	Prompt        string
	EditorContent *string
	EditorError   *string
	History       []HistoryMessage
}

type chatMessage struct {
	Role       string     `json:"role"`
	Content    string     `json:"content,omitempty"`
	ToolCalls  []toolCall `json:"tool_calls,omitempty"`
	ToolCallID string     `json:"tool_call_id,omitempty"`
}

type toolCall struct {
	ID       string `json:"id"`
	Type     string `json:"type"`
	Function struct {
		Name      string `json:"name"`
		Arguments string `json:"arguments"`
	} `json:"function"`
	ExtraContent json.RawMessage `json:"extra_content,omitempty"`
}

type chatCompletionRequest struct {
	Model       string           `json:"model"`
	Messages    []chatMessage    `json:"messages"`
	Tools       []ToolDefinition `json:"tools,omitempty"`
	Temperature float64          `json:"temperature"`
}

type chatCompletionResponse struct {
	Choices []struct {
		Message chatMessage `json:"message"`
	} `json:"choices"`
	Error *struct {
		Message string `json:"message"`
	} `json:"error,omitempty"`
}

// Ask runs the OpenAI-compatible chat completion loop with ThingsDB MCP tools.
func Ask(ctx context.Context, cfg ProviderConfig, runner QueryRunner, req AskRequest) (string, error) {
	if strings.TrimSpace(req.Prompt) == "" {
		return "", errors.New("prompt cannot be empty")
	}

	systemPrompt := buildSystemPrompt(req.Scope)

	var contextParts []string
	if req.EditorContent != nil && strings.TrimSpace(*req.EditorContent) != "" {
		contextParts = append(contextParts, fmt.Sprintf(
			"Current editor content:\n```ti\n%s\n```",
			*req.EditorContent,
		))
	}
	if req.EditorError != nil && strings.TrimSpace(*req.EditorError) != "" {
		contextParts = append(contextParts, fmt.Sprintf(
			"Last execution error:\n```\n%s\n```",
			strings.TrimSpace(*req.EditorError),
		))
	}

	userPrompt := req.Prompt
	if len(contextParts) > 0 {
		userPrompt = fmt.Sprintf(
			"%s\n\nRequest:\n%s",
			strings.Join(contextParts, "\n\n"),
			req.Prompt,
		)
	}

	messages := []chatMessage{
		{Role: "system", Content: systemPrompt},
	}

	startIdx := 0
	if len(req.History) > maxHistoryMessages {
		startIdx = len(req.History) - maxHistoryMessages
	}
	for _, h := range req.History[startIdx:] {
		if (h.Role == "user" || h.Role == "assistant") && strings.TrimSpace(h.Content) != "" {
			messages = append(messages, chatMessage{
				Role:    h.Role,
				Content: h.Content,
			})
		}
	}

	messages = append(messages, chatMessage{
		Role:    "user",
		Content: userPrompt,
	})

	tools := DefaultTools()
	endpoint := strings.TrimRight(cfg.BaseURL, "/") + "/chat/completions"

	timeoutSec := cfg.Timeout
	if timeoutSec <= 0 {
		timeoutSec = 60
	}
	timeout := time.Duration(timeoutSec) * time.Second

	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	client := &http.Client{Timeout: timeout}

	for iter := 0; iter < maxToolIterations; iter++ {
		payload := chatCompletionRequest{
			Model:       cfg.Model,
			Messages:    messages,
			Tools:       tools,
			Temperature: 0.2,
		}

		respMsg, err := sendChatRequest(ctx, client, endpoint, cfg.APIKey, payload)
		if err != nil {
			return "", err
		}

		allowedTools := map[string]bool{
			"list_schema":     true,
			"type_info":       true,
			"enum_info":       true,
			"procedure_info":  true,
			"history_enabled": true,
			"search_docs":     true,
		}

		if len(respMsg.ToolCalls) == 0 {
			if recovered := parseTextToolCalls(respMsg.Content, allowedTools); len(recovered) > 0 {
				respMsg.ToolCalls = recovered
				respMsg.Content = ""
			}
		}

		messages = append(messages, respMsg)

		// If the model did not request any tool calls, we have our final answer.
		if len(respMsg.ToolCalls) == 0 {
			return strings.TrimSpace(respMsg.Content), nil
		}

		// Execute each requested read-only tool and append results to conversation.
		for _, tc := range respMsg.ToolCalls {
			toolResult := executeToolCall(ctx, runner, req.Scope, tc.Function.Name, tc.Function.Arguments)
			messages = append(messages, chatMessage{
				Role:       "tool",
				ToolCallID: tc.ID,
				Content:    toolResult,
			})
		}
	}

	return "", errors.New("copilot exceeded maximum tool-call iterations without producing an answer")
}

func sendChatRequest(
	ctx context.Context,
	client *http.Client,
	endpoint string,
	apiKey string,
	payload chatCompletionRequest,
) (chatMessage, error) {
	bodyBytes, err := json.Marshal(payload)
	if err != nil {
		return chatMessage{}, fmt.Errorf("failed to marshal LLM request: %w", err)
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(bodyBytes))
	if err != nil {
		return chatMessage{}, fmt.Errorf("failed to create LLM request: %w", err)
	}
	httpReq.Header.Set("Content-Type", "application/json")
	if apiKey != "" {
		httpReq.Header.Set("Authorization", "Bearer "+apiKey)
	}

	httpResp, err := client.Do(httpReq)
	if err != nil {
		return chatMessage{}, fmt.Errorf("LLM request failed: %w", err)
	}
	defer func() {
		_ = httpResp.Body.Close()
	}()

	respBytes, err := io.ReadAll(httpResp.Body)
	if err != nil {
		return chatMessage{}, fmt.Errorf("failed to read LLM response: %w", err)
	}

	if httpResp.StatusCode < 200 || httpResp.StatusCode >= 300 {
		snippet := string(respBytes)
		if len(snippet) > 300 {
			snippet = snippet[:300]
		}
		return chatMessage{}, fmt.Errorf("LLM endpoint returned HTTP %d: %s", httpResp.StatusCode, snippet)
	}

	var parsed chatCompletionResponse
	if err := json.Unmarshal(respBytes, &parsed); err != nil {
		return chatMessage{}, fmt.Errorf("failed to decode LLM response: %w", err)
	}
	if parsed.Error != nil && parsed.Error.Message != "" {
		return chatMessage{}, fmt.Errorf("LLM error: %s", parsed.Error.Message)
	}
	if len(parsed.Choices) == 0 {
		return chatMessage{}, errors.New("LLM returned no choices")
	}

	return parsed.Choices[0].Message, nil
}

func buildSystemPrompt(scope string) string {
	return strings.TrimSpace(fmt.Sprintf(`
You are ThingsCode Copilot, an expert assistant for ThingsDB (.ti) queries, types, enums, and stored procedures.
Active scope: %s

Guidelines:
- Before writing queries against collection data, types, enums, or procedures, inspect the schema using your tools (list_schema, type_info, enum_info, procedure_info).
- When unsure about ThingsDB built-in functions, syntax, closures (|x| ...), rooms, or types, call search_docs first instead of guessing JavaScript or SQL syntax.
- ThingsDB key syntax reminders:
  - Collection root is accessed via '.' or 'root()' (e.g. .users, .events, or root().has('prop')).
  - Closures use pipes: .users.filter(|u| u.age >= 18) or .items.map(|item| item.name).
  - Thing IDs are accessed via .id() (e.g. thing(123)).
  - Types are created with T{} or T({}) for when payload is used.
  - Statements end with semicolons; A code block {...}; is a statement too and must be closed with semicolon; the last expression is returned.
- Tool names (list_schema, type_info, enum_info, procedure_info, history_enabled, search_docs) are Copilot inspection tools—they are NOT ThingsDB functions. In ThingsDB (.ti) code, use built-in functions such as types_info(), type_info('T'), enums_info(), enum_info('E'), procedures_info(), procedure_info('p'), and collection_info().
- Never invent or guess ThingsDB built-in function names. If unsure, call search_docs first.
- Return clean, valid ThingsDB code ready to run in the editor. Keep explanations concise as // comments inside the code. and place ALL code in markdown "ti" codeblocks.
`, scope))
}

// parseTextToolCalls recovers tool calls from models (like smaller Ollama models)
func parseTextToolCalls(content string, allowedTools map[string]bool) []toolCall {
	trimmed := strings.TrimSpace(content)
	if trimmed == "" {
		return nil
	}

	// Strip optional <tool_call>...</tool_call> wrappers or ```json ... ``` fences
	trimmed = strings.TrimPrefix(trimmed, "<tool_call>")
	trimmed = strings.TrimSuffix(trimmed, "</tool_call>")
	trimmed = strings.TrimSpace(trimmed)
	if strings.HasPrefix(trimmed, "```") {
		lines := strings.Split(trimmed, "\n")
		if len(lines) >= 3 && strings.HasPrefix(strings.TrimSpace(lines[len(lines)-1]), "```") {
			trimmed = strings.TrimSpace(strings.Join(lines[1:len(lines)-1], "\n"))
		}
	}

	if !strings.HasPrefix(trimmed, "{") || !strings.HasSuffix(trimmed, "}") {
		return nil
	}

	var parsed struct {
		Name      string          `json:"name"`
		Arguments json.RawMessage `json:"arguments"`
	}
	if err := json.Unmarshal([]byte(trimmed), &parsed); err != nil {
		return nil
	}
	if !allowedTools[parsed.Name] {
		return nil
	}

	argsStr := "{}"
	if len(parsed.Arguments) > 0 {
		// Handle models that serialize "arguments" either as a JSON object or an escaped JSON string
		var asString string
		if json.Unmarshal(parsed.Arguments, &asString) == nil {
			argsStr = asString
		} else {
			argsStr = string(parsed.Arguments)
		}
	}

	return []toolCall{
		{
			ID:   fmt.Sprintf("fallback_%d", time.Now().UnixNano()),
			Type: "function",
			Function: struct {
				Name      string `json:"name"`
				Arguments string `json:"arguments"`
			}{
				Name:      parsed.Name,
				Arguments: argsStr,
			},
		},
	}
}
