import type * as monaco from 'monaco-editor';
import type { editor, Position } from 'monaco-editor';
import { LanguageData } from './data';

const allDocs = new Map<string, string>();
for (const [scope, fns] of Object.entries(LanguageData)) {
  if (scope === 'types') {
    for (const [typeName, methods] of Object.entries(LanguageData.types)) {
      for (const [name, doc] of Object.entries(methods)) {
        if (!allDocs.has(name)) {
          allDocs.set(name, `**(${typeName})** ${doc}`);
        }
      }
    }
  } else {
    for (const [name, doc] of Object.entries(fns as Record<string, string>)) {
      allDocs.set(name, `**(${scope})** ${doc}`);
    }
  }
}

export function registerHoverProvider(monacoInstance: typeof monaco) {
  return monacoInstance.languages.registerHoverProvider('thingsdb', {
    provideHover(model: editor.ITextModel, position: Position) {
      const word = model.getWordAtPosition(position);
      if (!word) return null;

      const doc = allDocs.get(word.word);
      if (!doc) return null;

      return {
        range: new monacoInstance.Range(
          position.lineNumber,
          word.startColumn,
          position.lineNumber,
          word.endColumn
        ),
        contents: [{ value: doc }],
      };
    },
  });
}