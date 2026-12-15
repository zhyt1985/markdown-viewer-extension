import { mountSourceTools } from './source-tools';
import { mountReadingControls } from './reading-controls';

// Chrome reuses one reader across workspace files. Move existing controls at
// breakpoints so shortcuts, format-specific visibility and handlers stay intact.
export function installReaderShell(translate: (key: string) => string, locale: () => string, rawSource: () => string): () => void {
  const toolbar = document.getElementById('toolbar')!;
  const left = toolbar.querySelector<HTMLElement>('.toolbar-left')!;
  const right = toolbar.querySelector<HTMLElement>('.toolbar-right')!;
  const zoom = toolbar.querySelector<HTMLElement>('.toolbar-center')!;
  const source = document.getElementById('toggle-source-view-btn')!;
  const theme = document.getElementById('document-theme-btn')!;
  const mermaid = document.getElementById('mermaid-appearance-btn')!;
  const download = document.getElementById('download-btn')!;
  const toc = document.getElementById('table-of-contents')!;
  const toggle = document.getElementById('toggle-toc-btn')!;
  const overlay = document.getElementById('toc-overlay')!;
  const body = document.body;
  body.classList.add('chrome-reader');
  const button = (id: string, text: string) => {
    const element = document.createElement('button');
    element.className = 'toolbar-btn';
    element.id = id;
    element.textContent = text;
    return element;
  };
  const details = button('export-details-btn', '');
  details.setAttribute('aria-haspopup', 'dialog');
  details.setAttribute('aria-expanded', 'false');
  details.append(download.querySelector('svg')!);
  download.before(details);
  const more = button('reader-more', '•••');
  const tools = document.createElement('div');
  tools.id = 'reader-tools';
  tools.setAttribute('popover', 'auto');
  more.setAttribute('popovertarget', tools.id);
  more.setAttribute('aria-controls', tools.id);
  more.setAttribute('aria-expanded', 'false');
  tools.addEventListener('toggle', () => more.setAttribute('aria-expanded', String(tools.matches(':popover-open'))));
  const focus = button('reader-focus', '');
  const exit = button('reader-exit', '');
  exit.hidden = true;
  const updateSourceLabels = mountSourceTools(locale, rawSource);
  const updateReadingLabels = mountReadingControls(tools);
  tools.append(focus);
  right.append(more, tools);
  body.append(exit);
  function updateLabels(): void {
    const lang = locale().replace('_', '-');
    const chinese = lang.startsWith('zh');
    document.documentElement.lang = lang;
    updateReadingLabels();
    updateSourceLabels();
    more.setAttribute('aria-label', translate('more'));
    more.title = translate('more');
    focus.textContent = chinese ? '专注阅读' : 'Focus mode';
    exit.textContent = chinese ? '退出专注' : 'Exit focus';
    source.dataset.source = chinese ? '源码' : 'Source';
    source.dataset.preview = chinese ? '阅读' : 'Read';
    details.dataset.caption = chinese ? '导出' : 'Export';
    details.title = details.dataset.caption;
    details.setAttribute('aria-label', details.title);
    theme.dataset.caption = chinese ? '外观' : 'Theme';
    toggle.dataset.caption = chinese ? '目录' : 'Outline';
    source.setAttribute('aria-label', source.getAttribute('aria-pressed') === 'true' ? source.dataset.preview : source.dataset.source);
    download.title = chinese ? '快速导出' : 'Quick export';
    download.setAttribute('aria-label', download.title);
    theme.setAttribute('aria-label', translate('settings_theme_label'));
  }
  updateLabels();
  toggle.setAttribute('aria-controls', toc.id);
  left.prepend(source);
  const compact = matchMedia('(max-width: 800px)');
  const small = matchMedia('(max-width: 540px)');
  const temporary = matchMedia('(max-width: 1170px)');
  function layout(): void {
    if (tools.matches(':popover-open')) tools.hidePopover();
    if (compact.matches) tools.prepend(zoom);
    else toolbar.insertBefore(zoom, right);
    if (small.matches) tools.insertBefore(theme, focus);
    else right.insertBefore(theme, details);
    if (compact.matches) tools.insertBefore(mermaid, focus);
    else right.insertBefore(mermaid, details);
  }
  layout();
  compact.addEventListener('change', layout);
  small.addEventListener('change', layout);
  tools.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('[aria-haspopup="dialog"]')) tools.hidePopover();
  });
  function focusMode(active: boolean): void {
    if (tools.matches(':popover-open')) tools.hidePopover();
    body.classList.toggle('reader-focus', active);
    exit.hidden = !active;
    (active ? exit : more).focus({ preventScroll: true });
    if (window.parent !== window && location.protocol === 'chrome-extension:') {
      window.parent.postMessage({ type: 'WORKSPACE_READER_FOCUS', active }, location.origin);
    }
  }
  focus.onclick = () => focusMode(true);
  exit.onclick = () => focusMode(false);

  // The overlay is transient. Keep the per-file wide-window preference intact.
  function outline(open: boolean): void {
    body.classList.toggle('reader-outline', open);
    toggle.setAttribute('aria-expanded', String(temporary.matches ? open : !toc.classList.contains('hidden')));
    if (open) toc.querySelector<HTMLElement>('a.active, a')?.focus({ preventScroll: true });
  }
  temporary.addEventListener('change', () => outline(false));
  new MutationObserver(() => {
    if (!temporary.matches || toc.style.display === 'none') outline(false);
  }).observe(toc, { attributes: true, attributeFilter: ['class', 'style'] });
  outline(false);
  toggle.addEventListener('click', event => {
    if (!temporary.matches) return;
    event.stopImmediatePropagation();
    if (toc.style.display !== 'none') outline(!body.classList.contains('reader-outline'));
  }, true);
  overlay.addEventListener('click', () => { outline(false); toggle.focus(); });
  toc.addEventListener('click', event => {
    if (temporary.matches && event.target instanceof Element && event.target.closest('a')) {
      outline(false);
      document.getElementById('markdown-wrapper')?.focus({ preventScroll: true });
    }
  });
  document.addEventListener('keydown', event => {
    if (document.querySelector('dialog[open], :popover-open, .mv-action-menu:not([hidden])')) return;
    if (temporary.matches && (event.ctrlKey || event.metaKey) && event.key === 'b') {
      event.preventDefault();
      event.stopImmediatePropagation();
      toggle.click();
    } else if (event.key === 'Escape' && !event.defaultPrevented) {
      if (body.classList.contains('reader-outline')) { outline(false); toggle.focus(); }
      else if (!exit.hidden) focusMode(false);
    }
  }, true);
  return updateLabels;
}
