package copilot

type ToolDefinition struct {
	Type     string             `json:"type"`
	Function FunctionDefinition `json:"function"`
}

type FunctionDefinition struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	Parameters  map[string]any `json:"parameters"`
}

func DefaultTools() []ToolDefinition {
	return []ToolDefinition{
		{
			Type: "function",
			Function: FunctionDefinition{
				Name:        "list_schema",
				Description: "List all available types, enums, and procedures in the active ThingsDB scope.",
				Parameters: map[string]any{
					"type":       "object",
					"properties": map[string]any{},
				},
			},
		},
		{
			Type: "function",
			Function: FunctionDefinition{
				Name:        "type_info",
				Description: "Get field definitions, types, and methods for a specific ThingsDB custom Type.",
				Parameters: map[string]any{
					"type": "object",
					"properties": map[string]any{
						"name": map[string]any{
							"type":        "string",
							"description": "Exact name of the ThingsDB Type (e.g. 'User', 'Label').",
						},
					},
					"required": []string{"name"},
				},
			},
		},
		{
			Type: "function",
			Function: FunctionDefinition{
				Name:        "enum_info",
				Description: "Get all member names and values for a specific ThingsDB Enum.",
				Parameters: map[string]any{
					"type": "object",
					"properties": map[string]any{
						"name": map[string]any{
							"type":        "string",
							"description": "Exact name of the ThingsDB Enum.",
						},
					},
					"required": []string{"name"},
				},
			},
		},
		{
			Type: "function",
			Function: FunctionDefinition{
				Name:        "procedure_info",
				Description: "Get signature, docstring, and implementation of a stored ThingsDB procedure.",
				Parameters: map[string]any{
					"type": "object",
					"properties": map[string]any{
						"name": map[string]any{
							"type":        "string",
							"description": "Exact name of the procedure (e.g. 'update_label_color').",
						},
					},
					"required": []string{"name"},
				},
			},
		},
		{
			Type: "function",
			Function: FunctionDefinition{
				Name:        "history_enabled",
				Description: "Check if commit history is enabled for the current scope, returns true or false.",
				Parameters: map[string]any{
					"type":       "object",
					"properties": map[string]any{},
				},
			},
		},
		{
			Type: "function",
			Function: FunctionDefinition{
				Name:        "search_docs",
				Description: "Search ThingsDB language documentation for built-in functions, syntax, closures, rooms, or examples.",
				Parameters: map[string]any{
					"type": "object",
					"properties": map[string]any{
						"query": map[string]any{
							"type":        "string",
							"description": "Function name or keyword to search in ThingsDB docs (e.g. 'filter', 'room', 'set_type', 'datetime').",
						},
					},
					"required": []string{"query"},
				},
			},
		},
	}
}
