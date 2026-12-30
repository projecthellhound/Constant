import { db } from '../db/schema';
import { DEFAULT_PREFERENCE, ThemePreference } from './themes';
import { normalizePreference } from './validation';

/** localStorage mirror: lets the theme apply synchronously before first paint. */
const KEY = 'habitos.theme.v2';
export const THEME_STORAGE_KEYS = [KEY, 'habitos.theme.v1'];

export function readLocalPreference(): ThemePreference {
  try { const raw = localStorage.getItem(KEY); return raw ? normalizePreference(JSON.parse(raw)) : { ...DEFAULT_PREFERENCE }; }
  catch { return { ...DEFAULT_PREFERENCE }; }
}
export function writeLocalPreference(pref: ThemePreference): void { try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch { /* keep in-memory theme */ } }

export type FontSizeId = 'small' | 'default' | 'large';
const FONT_SIZE_KEY = 'habitos.fontSize.v1';
export const FONT_SIZES: { id: FontSizeId; label: string; px: string; hint: string }[] = [
  { id: 'small', label: 'Small', px: '14px', hint: 'Compact' },
  { id: 'default', label: 'Default', px: '16px', hint: 'Balanced' },
  { id: 'large', label: 'Large', px: '18px', hint: 'Comfortable' },
];

export function readFontSize(): FontSizeId {
  try {
    const v = localStorage.getItem(FONT_SIZE_KEY);
    if (v === 'small' || v === 'default' || v === 'large') return v;
  } catch { /* ignore */ }
  return 'default';
}

export function applyFontSize(id: FontSizeId, root: HTMLElement = document.documentElement): void {
  const def = FONT_SIZES.find((f) => f.id === id) ?? FONT_SIZES[1];
  root.style.fontSize = def.px;
  try { localStorage.setItem(FONT_SIZE_KEY, def.id); } catch { /* ignore */ }
}

/** Persists ONLY the three appearance fields; never touches other settings. Throws on failure. */
export async function saveDbPreference(pref: ThemePreference): Promise<void> {
  const n = await db.settings.update('default', { themeId: pref.themeId, fontId: pref.fontId, backgroundId: pref.backgroundId });
  if (n === 0) throw new Error('settings row not found');
}
