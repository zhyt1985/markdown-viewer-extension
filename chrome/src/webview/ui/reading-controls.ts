// Screen preferences live outside the document tree cloned by the exporters.
// Zoom and layout continue to use the toolbar's per-document persistence.
export function mountReadingControls(tools: HTMLElement): () => void {
  const key = 'readerScreenTypography';
  const panel = document.createElement('details');
  panel.id = 'reader-typography';
  const summary = document.createElement('summary');
  const note = document.createElement('p');
  note.setAttribute('role', 'status');
  const desktop = document.createElement('button');
  desktop.id = 'reader-desktop-preset';
  desktop.className = 'toolbar-btn';
  const reset = document.createElement('button');
  reset.className = 'toolbar-btn';
  panel.append(summary);
  const fields = [
    ['font', '字体', 'Font', ['sans-serif', 'serif', 'monospace']],
    ['size', '正文字号', 'Text size', ['14px', '15px', '16px', '17px', '18px', '20px', '22px', '24px']],
    ['leading', '行距', 'Line height', ['1.4', '1.6', '1.75', '1.8', '1.9', '2.1']],
  ] as const;
  const controls = fields.map(([name, zh, en, values]) => {
    const row = document.createElement('label');
    const caption = document.createElement('span');
    const select = document.createElement('select');
    select.id = 'reader-' + name;
    select.add(new Option('', ''));
    for (const value of values) select.add(new Option(value, value));
    row.append(caption, select);
    panel.append(row);
    return { name, select, caption, zh, en };
  });
  panel.append(note, desktop, reset);
  tools.append(panel);
  const chinese = () => document.documentElement.lang.startsWith('zh');
  function labels() {
    const zh = chinese();
    summary.textContent = zh ? '阅读排版' : 'Reading typography';
    note.textContent = zh ? '自动保存，仅影响屏幕阅读。' : 'Saved automatically for screen reading only.';
    desktop.textContent = zh ? '使用桌面端默认排版' : 'Desktop defaults';
    reset.textContent = zh ? '恢复主题排版' : 'Use theme typography';
    for (const field of controls) {
      field.caption.textContent = zh ? field.zh : field.en;
      field.select.options[0].text = zh ? '跟随主题' : 'Use theme';
      if (field.name === 'font') {
        const fonts = zh ? ['无衬线', '衬线', '等宽'] : ['Sans serif', 'Serif', 'Monospace'];
        fonts.forEach((text, index) => { field.select.options[index + 1].text = text; });
      }
    }
  }
  function apply(saved?: Record<string, string>) {
    for (const { name, select } of controls) {
      if (saved) {
        select.value = saved[name] || '';
        if (select.selectedIndex < 0) select.selectedIndex = 0;
      }
      document.body.classList.toggle('reader-custom-' + name, Boolean(select.value));
      document.body.style.setProperty('--reader-' + name, select.value);
    }
    reset.disabled = !controls.some(field => field.select.value);
  }
  let edited = false;
  async function save() {
    edited = true;
    apply();
    labels();
    try {
      await chrome.storage.local.set({ [key]: Object.fromEntries(controls.map(({name, select}) => [name, select.value])) });
    } catch {
      note.textContent = chinese() ? '未能保存，本次阅读仍可使用。' : 'Not saved. Applied for this session.';
    }
  }
  panel.addEventListener('change', save);
  desktop.onclick = () => { apply({ font: 'sans-serif', size: '16px', leading: '1.8' }); void save(); };
  reset.onclick = () => { apply({}); void save(); };
  apply();
  if (globalThis.chrome?.storage?.local) {
    void chrome.storage.local.get(key).then(data => {
      if (!edited && data[key]) apply(data[key] as Record<string, string>);
    }).catch(() => {});
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[key]) apply((changes[key].newValue ?? {}) as Record<string, string>);
    });
  }
  return labels;
}
