import type * as monaco from 'monaco-editor';
import type { languages, editor, Position, IRange } from 'monaco-editor';
import { LanguageData } from './data';

type DocMap = Record<string, string>;

// Deduplicate shared methods (e.g. len, map, filter) and record which types own them
const typeMethodsMap = new Map<string, { doc: string; types: string[] }>();
for (const [typeName, methods] of Object.entries(LanguageData.types)) {
  for (const [method, doc] of Object.entries(methods as DocMap)) {
    const existing = typeMethodsMap.get(method);
    if (existing) {
      existing.types.push(typeName);
    } else {
      typeMethodsMap.set(method, { doc, types: [typeName] });
    }
  }
}

export function registerCompletionProvider(monacoInstance: typeof monaco) {
  return monacoInstance.languages.registerCompletionItemProvider('thingsdb', {
    triggerCharacters: ['.'],
    provideCompletionItems: (model: editor.ITextModel, position: Position) => {
      const wordInfo = model.getWordUntilPosition(position);
      const range: IRange = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: wordInfo.startColumn,
        endColumn: wordInfo.endColumn,
      };

      // Check right before the current word so typing `foo.ma` still suggests methods
      const lineBeforeWord = model.getValueInRange({
        startLineNumber: position.lineNumber,
        startColumn: 1,
        endLineNumber: position.lineNumber,
        endColumn: wordInfo.startColumn,
      });
      const isMethodCall = lineBeforeWord.trimEnd().endsWith('.');

      const suggestions: languages.CompletionItem[] = [];

      if (isMethodCall) {
        for (const [name, { doc, types }] of typeMethodsMap.entries()) {
          suggestions.push({
            label: name,
            kind: monacoInstance.languages.CompletionItemKind.Method,
            detail: types.join(' | '),
            documentation: doc || undefined,
            insertText: `${name}($1)`,
            insertTextRules: monacoInstance.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
          });
        }
      } else {
        const globalGroups = [
          { scope: 'collection', data: LanguageData.collection, kind: monacoInstance.languages.CompletionItemKind.Function },
          { scope: 'errors', data: LanguageData.errors, kind: monacoInstance.languages.CompletionItemKind.Issue },
          { scope: 'node', data: LanguageData.node, kind: monacoInstance.languages.CompletionItemKind.Module },
          { scope: 'thingsdb', data: LanguageData.thingsdb, kind: monacoInstance.languages.CompletionItemKind.Class },
          { scope: 'procedures', data: LanguageData.procedures, kind: monacoInstance.languages.CompletionItemKind.Interface },
        ];

        for (const { scope, data, kind } of globalGroups) {
          for (const [name, doc] of Object.entries(data)) {
            suggestions.push({
              label: name,
              kind,
              detail: scope,
              documentation: doc || undefined,
              insertText: `${name}($1)`,
              insertTextRules: monacoInstance.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              range,
            });
          }
        }
      }

      return { suggestions };
    },
  });
}