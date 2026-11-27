import { DEFAULT_SETTINGS } from '../../types/settings';
import { type DocumentThemePreferences, documentThemeKeys } from '../../utils/document-theme';
import registry from '../../themes/registry.json';

export type ThemeOption = { id: string; name: string; name_en?: string; category: string };
export type ThemeField = typeof documentThemeKeys[number];
type Translate = (key: string) => string;

export function mountDocumentThemeControls(
  root: HTMLElement,
  themes: ThemeOption[],
  translate: Translate,
  chinese: boolean,
  onChange: (values: DocumentThemePreferences, key: ThemeField) => void,
) {
  const rows = new Map<ThemeField, { row: HTMLLabelElement; select: HTMLSelectElement }>();
  const labels = {
    documentThemeMode: translate('document_theme_mode'),
    themeId: translate('settings_theme_label'),
    lightThemeId: translate('document_theme_light'),
    darkThemeId: translate('document_theme_dark'),
  };
  for (const key of ['documentThemeMode', 'themeId', 'lightThemeId', 'darkThemeId'] as const) {
    const row = document.createElement('label');
    row.className = 'document-theme-control';
    const caption = document.createElement('span');
    caption.textContent = labels[key];
    const select = document.createElement('select');
    select.dataset.documentThemeField = key;
    if (key === 'documentThemeMode') {
      select.add(new Option(translate('document_theme_fixed'), 'fixed'));
      select.add(new Option(translate('document_theme_system'), 'system'));
    } else {
      for (const [category, info] of Object.entries(registry.categories)) {
        if (key === 'lightThemeId' && category === 'dark' || key === 'darkThemeId' && category !== 'dark') continue;
        const group = document.createElement('optgroup');
        group.label = chinese ? info.name : info.name_en;
        for (const theme of themes) {
          if (theme.category === category) group.append(new Option(chinese ? theme.name : theme.name_en || theme.name, theme.id));
        }
        if (group.children.length) select.append(group);
      }
    }
    row.append(caption, select);
    root.append(row);
    rows.set(key, { row, select });
    select.onchange = () => {
      const values = getValues();
      setValues(values);
      onChange(values, key);
    };
  }
  function getValues(): DocumentThemePreferences {
    return Object.fromEntries([...rows].map(([key, { select }]) => [key, select.value])) as DocumentThemePreferences;
  }
  function setValues(values: DocumentThemePreferences) {
    const auto = values.documentThemeMode === 'system';
    for (const [key, { row, select }] of rows) {
      select.value = values[key];
      if (!select.value) select.value = DEFAULT_SETTINGS[key];
      row.hidden = key === 'themeId' ? auto : key !== 'documentThemeMode' && !auto;
    }
  }
  return { getValues, setValues };
}
