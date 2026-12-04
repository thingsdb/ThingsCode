// @ts-expect-error Pre-built custom highlight.js UMD bundle without .d.ts
import hljsModule from './highlight.js';

interface HljsApi {
  highlight(code: string, options: { language: string; ignoreIllegals?: boolean }): { value: string };
  highlightAuto(code: string): { value: string };
  getLanguage(name: string): unknown;
}

// Handle both Vite's CJS/UMD default interop and global fallback
const hljs: HljsApi =
  (hljsModule && typeof hljsModule.highlight === 'function' ? hljsModule : null) ??
  (hljsModule?.default && typeof hljsModule.default.highlight === 'function' ? hljsModule.default : null) ??
  (window as unknown as { hljs: HljsApi }).hljs;

export default hljs;