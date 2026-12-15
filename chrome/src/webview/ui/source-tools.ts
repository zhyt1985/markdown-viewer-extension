import { SOURCE_VIEW_ID } from '../../../../src/core/viewer/source-view';

export function mountSourceTools(locale: () => string, rawSource: () => string): () => void {
  const wrapper = document.getElementById('markdown-wrapper')!;
  const strip = document.createElement('section');
  strip.id = 'reader-source-tools';
  strip.hidden = true;
  const mode = document.createElement('strong');
  const field = document.createElement('input');
  field.type = 'search';
  const count = document.createElement('output');
  count.setAttribute('aria-live', 'polite');
  const previous = document.createElement('button');
  previous.textContent = '↑';
  const next = document.createElement('button');
  next.textContent = '↓';
  const copy = document.createElement('button');
  strip.append(mode, field, previous, next, count, copy);
  wrapper.prepend(strip);
  let hits: HTMLElement[] = [];
  let at = -1;
  const zh = () => locale().startsWith('zh');
  function labels() {
    mode.textContent = zh() ? '源码 · 只读' : 'Source · Read-only';
    field.placeholder = zh() ? '查找源码' : 'Find in source';
    field.setAttribute('aria-label', field.placeholder);
    previous.setAttribute('aria-label', zh() ? '上一个匹配' : 'Previous match');
    next.setAttribute('aria-label', zh() ? '下一个匹配' : 'Next match');
    copy.textContent = zh() ? '复制源码' : 'Copy source';
  }
  function select(offset: number) {
    hits[at]?.classList.remove('reader-source-match');
    if (!hits.length) {
      count.textContent = field.value ? zh() ? '无匹配' : 'No matches' : '';
      return;
    }
    at = (at + offset + hits.length) % hits.length;
    hits[at].classList.add('reader-source-match');
    hits[at].scrollIntoView({ block: 'center', inline: 'nearest', behavior:'instant' });
    count.textContent = `${at + 1} / ${hits.length}`;
  }
  function search() {
    hits[at]?.classList.remove('reader-source-match');
    const query = field.value.toLowerCase();
    hits = query ? Array.from(document.querySelectorAll<HTMLElement>('#' + SOURCE_VIEW_ID + ' .mv-source-line'))
      .filter(line => line.textContent?.toLowerCase().includes(query)) : [];
    at = -1;
    previous.disabled = next.disabled = !hits.length;
    select(1);
  }
  field.oninput = search;
  field.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); select(event.shiftKey ? -1 : 1); }
    if (event.key === 'Escape' && field.value) { event.stopPropagation(); field.value = ''; search(); }
  };
  previous.onclick = () => select(-1);
  next.onclick = () => select(1);
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(rawSource());
      count.textContent = zh() ? '已复制' : 'Copied';
    } catch { count.textContent = zh() ? '无法访问剪贴板' : 'Clipboard unavailable'; }
  };
  const update = () => {
    const hidden = document.documentElement.dataset.sourceView !== '1';
    strip.hidden = hidden;
    if (hidden) field.value = '';
    search();
  };
  const sourceMode = new MutationObserver(update);
  sourceMode.observe(document.documentElement, { attributes:true, attributeFilter:['data-source-view','data-viewer-filename','data-viewer-workspace-file-path'] });
  const content = new MutationObserver(records => {
    if (records.some(record => (record.target as Element).id === SOURCE_VIEW_ID ||
      Array.from(record.addedNodes).some(node => (node as HTMLElement).id === SOURCE_VIEW_ID))) {
      field.value = '';
      update();
    }
  });
  content.observe(wrapper, { childList:true, subtree:true });
  document.addEventListener('keydown', event => {
    if (strip.hidden || event.isComposing || document.querySelector('dialog[open],:popover-open')) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f' && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      event.stopImmediatePropagation();
      field.focus({ preventScroll:true });
      field.select();
    }
  }, true);
  update();
  return labels;
}
