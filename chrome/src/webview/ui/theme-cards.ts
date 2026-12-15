import registry from '../../../../src/themes/registry.json';
import type { ColorScheme } from '../../../../src/types/theme';

interface CardTheme {
  id: string;
  name: string;
  name_en?: string;
  colorScheme: string;
  category: string;
}

// The existing selects own the draft, including the light/dark pair. Cards
// dispatch an ordinary selection change so preview, cancel and save stay atomic.
export function mountThemeCards(
  root: HTMLElement,
  catalog: CardTheme[],
  translate: (key: string) => string,
  resource: (path: string) => string,
): (dark: boolean) => void {
  const zh = document.documentElement.lang.startsWith('zh');
  const recommended = new Set(['default', 'technical', 'business', 'academic', 'heiti', 'garamond', 'midnight']);
  const filters = document.createElement('div');
  filters.className = 'reader-theme-filters';
  const category = document.createElement('select');
  category.setAttribute('aria-label', zh ? '主题分类' : 'Theme category');
  const input = document.createElement('input');
  input.type = 'search';
  input.placeholder = translate('search_placeholder') + ' · ' + translate('settings_theme_label');
  input.setAttribute('aria-label', input.placeholder);
  const cards = document.createElement('div');
  cards.className = 'reader-theme-cards';
  const empty = document.createElement('p');
  empty.textContent = translate('workspace_search_content_no_results');
  empty.setAttribute('role', 'status');
  filters.append(category, input);
  root.append(filters, cards, empty);
  const palettes = new Map<string, Promise<ColorScheme | null>>();
  const choices = catalog.map(theme => {
    const button = document.createElement('button');
    const sample = document.createElement('span');
    sample.textContent = 'Aa';
    sample.setAttribute('aria-hidden', 'true');
    const name = document.createTextNode('');
    button.append(sample, name);
    cards.append(button);
    const key = theme.colorScheme;
    if (!palettes.has(key)) {
      palettes.set(key, fetch(resource(`themes/color-schemes/${key}.json`))
        .then(response => response.json() as Promise<ColorScheme>).catch(() => null));
    }
    void palettes.get(key)!.then(palette => {
      if (!palette) return;
      sample.style.backgroundColor = palette.background.page ?? '#fff';
      sample.style.color = palette.text.primary;
      sample.style.textDecorationColor = palette.accent.link;
    });
    return { theme, button, name };
  });
  const visibleSelect = () => root.querySelector<HTMLSelectElement>(
    'label:not([hidden]) select:not([data-document-theme-field="documentThemeMode"])',
  )!;
  let target = visibleSelect();
  function selectTarget(field: HTMLSelectElement): void {
    target = field;
    const ids = new Set(Array.from(target.options, option => option.value));
    category.replaceChildren(new Option(zh ? '全部主题' : 'All themes', ''), new Option(zh ? '推荐主题' : 'Recommended', 'recommended'));
    for (const [key, info] of Object.entries(registry.categories)) {
      if (catalog.some(theme => theme.category === key && ids.has(theme.id))) {
        category.add(new Option(zh ? info.name : info.name_en, key));
      }
    }
    refresh();
  }
  function selectSlot(dark: boolean) {
    const slot = dark ? 'darkThemeId' : 'lightThemeId';
    const field = root.querySelector<HTMLSelectElement>('label:not([hidden]) select[data-document-theme-field="' + slot + '"]');
    selectTarget(field || visibleSelect());
  }
  function refresh(): void {
    const query = input.value.trim().toLowerCase();
    let count = 0;
    for (const { theme, button, name } of choices) {
      const option = Array.from(target.options).find(item => item.value === theme.id);
      const matching = [theme.name, theme.name_en, theme.id].some(text => text?.toLowerCase().includes(query));
      const inCategory = !category.value || (category.value === 'recommended' ? recommended.has(theme.id) : category.value === theme.category);
      button.hidden = !option || !matching || (!query && !inCategory);
      if (button.hidden) continue;
      count++;
      name.data = option!.text;
      button.setAttribute('aria-pressed', String(theme.id === target.value));
      button.onclick = () => {
        target.value = theme.id;
        target.dispatchEvent(new Event('change', { bubbles: true }));
      };
    }
    empty.hidden = count > 0;
  }
  function selectField(event: Event): void {
    if (!(event.target instanceof HTMLSelectElement)) return;
    const key = event.target.dataset.documentThemeField;
    if (!key) return;
    if (key === 'documentThemeMode') {
      if (event.type === 'change') selectSlot(matchMedia('(prefers-color-scheme: dark)').matches);
    } else if (target !== event.target) selectTarget(event.target);
    else refresh();
  }
  root.addEventListener('focusin', selectField);
  root.addEventListener('change', selectField);
  input.oninput = refresh;
  category.onchange = () => { input.value = ''; refresh(); };
  selectSlot(matchMedia('(prefers-color-scheme: dark)').matches);
  return selectSlot;
}
