import { getDatabase } from './index';

export const THEME_MODE_KEY = 'theme_mode';

/** 一键记账的首次引导小字是否已经展示过 */
export const QUICK_INTRO_KEY = 'quick_intro_shown';

/** 一键记账里被用户「不再推荐」的自动推荐组合（JSON 数组，元素为 type|分类|金额） */
export const QUICK_HIDDEN_KEY = 'quick_hidden';

export function getSetting(key: string): string | null {
  const row = getDatabase().getFirstSync<{ value: string }>(
    'SELECT value FROM settings WHERE key = ?',
    key,
  );
  return row?.value ?? null;
}

export function setSetting(key: string, value: string): void {
  getDatabase().runSync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, value);
}
