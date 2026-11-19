import { DEFAULT_SETTINGS, normalizeSetting, type SettingTypes } from '../types/settings';
import registry from '../themes/registry.json';

export const documentThemeKeys = ['themeId', 'documentThemeMode', 'lightThemeId', 'darkThemeId'] as const;
export type DocumentThemePreferences = Pick<SettingTypes, typeof documentThemeKeys[number]>;
export type DocumentColorScheme = 'light' | 'dark';

const schemes = new Map(registry.themes.map(({ id, category }) => [id, category === 'dark' ? 'dark' : 'light']));

export function documentThemeScheme(id: string) {
  return schemes.get(id);
}

export function readDocumentThemePreferences(settings?: Partial<DocumentThemePreferences>, legacyTheme?: unknown): DocumentThemePreferences {
  return {
    themeId: normalizeSetting('themeId', settings?.themeId ?? legacyTheme),
    documentThemeMode: normalizeSetting('documentThemeMode', settings?.documentThemeMode),
    lightThemeId: normalizeSetting('lightThemeId', settings?.lightThemeId),
    darkThemeId: normalizeSetting('darkThemeId', settings?.darkThemeId),
  };
}

export function documentThemeCandidates(preferences: DocumentThemePreferences, dark: boolean): string[] {
  const fixed = DEFAULT_SETTINGS.themeId;
  if (preferences.documentThemeMode === 'fixed') {
    return schemes.has(preferences.themeId) && preferences.themeId !== fixed ? [preferences.themeId, fixed] : [fixed];
  }
  const key = dark ? 'darkThemeId' : 'lightThemeId';
  const scheme = dark ? 'dark' : 'light';
  const selected = preferences[key];
  const fallback = DEFAULT_SETTINGS[key];
  return [...new Set([...(schemes.get(selected) === scheme ? [selected] : []), fallback, fixed])];
}

export function hasDocumentThemeChanged(previous: DocumentThemePreferences, next: DocumentThemePreferences): boolean {
  return documentThemeKeys.some(key => previous[key] !== next[key]);
}
