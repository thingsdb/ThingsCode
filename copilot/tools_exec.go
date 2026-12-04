package copilot

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
)

func executeToolCall(ctx context.Context, runner QueryRunner, scope, name, rawArgs string) string {
	var args map[string]any
	if strings.TrimSpace(rawArgs) != "" {
		if err := json.Unmarshal([]byte(rawArgs), &args); err != nil {
			return fmt.Sprintf("Error parsing tool arguments: %v", err)
		}
	}

	switch name {
	case "list_schema":
		if !strings.HasPrefix(scope, "@collection:") {
			return fmt.Sprintf("Scope %q is not a collection scope; types, enums, and root properties only exist in @collection:<name> scopes.", scope)
		}
		code := `{
			types: types_info().map(|t| t.load().name),
			enums: enums_info().map(|e| e.load().name),
			procedures: procedures_info().map(|p| p.load().name),
			root_properties: .keys(),
			root_type: type(root()),
		};`
		return runAndMarshal(ctx, runner, scope, code, nil)

	case "type_info":
		typeName, _ := args["name"].(string)
		if typeName == "" {
			return "Error: 'name' argument is required."
		}
		return runAndMarshal(ctx, runner, scope, "type_info(name);", args)

	case "enum_info":
		enumName, _ := args["name"].(string)
		if enumName == "" {
			return "Error: 'name' argument is required."
		}
		return runAndMarshal(ctx, runner, scope, "enum_info(name);", args)

	case "procedure_info":
		procName, _ := args["name"].(string)
		if procName == "" {
			return "Error: 'name' argument is required."
		}
		return runAndMarshal(ctx, runner, scope, "procedure_info(name);", args)

	case "history_enabled":
		vars := map[string]any{
			scope: scope,
		}
		// Replace with new history_enabled() when widely available
		return runAndMarshal(ctx, runner, "@thingsdb", "!is_err(try(history({first:0,scope:,})));", vars)

	case "search_docs":
		query, _ := args["query"].(string)
		if query == "" {
			return "Error: 'query' argument is required."
		}
		idx := GetDocIndex()
		if idx == nil {
			return "Error loading docs index"
		}
		return idx.Search(query, 3)

	default:
		return fmt.Sprintf("Unknown tool: %s", name)
	}
}

func runAndMarshal(ctx context.Context, runner QueryRunner, scope, code string, vars map[string]any) string {
	res, err := runner.RunQuery(ctx, scope, code, vars)
	if err != nil {
		return fmt.Sprintf("ThingsDB query error: %v", err)
	}
	b, err := json.MarshalIndent(res, "", "  ")
	if err != nil {
		return fmt.Sprintf("%v", res)
	}
	return string(b)
}
