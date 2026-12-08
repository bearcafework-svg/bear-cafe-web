import { useEffect } from 'react';
import contentTh from './content.th.json';

export { contentTh };

type ContentEntry =
  | string
  | {
      value: string;
      note?: string;
    };

type ContentTree = {
  [key: string]: ContentEntry | ContentTree;
};

/**
 * Look up a Thai UI string from `src/content/content.th.json` using dot-notation
 * (e.g. `t('home.hero.titleHighlight')`) and optionally interpolate `{var}` tokens.
 * Supports both direct string values and `{ value, note }` objects.
 */
export function t(key: string, vars?: Record<string, string | number>): string {
  const parts = key.split('.');
  let current: ContentTree | ContentEntry | undefined = contentTh as unknown as ContentTree;

  for (const part of parts) {
    if (!current || typeof current !== 'object' || !(part in current)) {
      if (import.meta.env.DEV) {
        console.warn(`[content.th.json] Missing key: "${key}"`);
      }
      return key;
    }
    current = (current as ContentTree)[part];
  }

  let text =
    typeof current === 'string'
      ? current
      : current && typeof current === 'object' && 'value' in current && typeof current.value === 'string'
        ? current.value
        : key;

  if (vars) {
    for (const [varName, varVal] of Object.entries(vars)) {
      text = text.replace(new RegExp(`\\{${varName}\\}`, 'g'), String(varVal));
    }
  }

  return text;
}

/**
 * Sync `document.title` and `<meta name="description">` from `content.th.json` keys.
 */
export function useDocumentMeta(titleKey?: string, descriptionKey?: string) {
  useEffect(() => {
    if (titleKey) {
      document.title = t(titleKey);
    }
    if (descriptionKey) {
      const desc = t(descriptionKey);
      const meta = document.querySelector('meta[name="description"]');
      if (meta) {
        meta.setAttribute('content', desc);
      }
    }
  }, [titleKey, descriptionKey]);
}
