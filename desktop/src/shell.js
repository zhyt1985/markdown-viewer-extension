/* Application-shell composition. Real document operations remain in renderer.js/host services. */
(() => {
  const app = document.getElementById('desktop-app');
  const popover = document.getElementById('shell-popover');
  let menuButton, format = 'pdf', quickItems = [], appearance = 'light', outlineOpen = true;
  const dialogReturn = new WeakMap();
  let inspectorSection = 'outline';
  const zoomSteps = [0.25, 0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
  let readingPreferences=null,readingDefaults=null, exportDefaults=null;
  let contextTabId=null, contextGroupId=null, tabLayoutAction=null;
  const tabLayoutDialog = document.getElementById('tab-layout-dialog');
  const tabLayoutForm = document.getElementById('tab-layout-form');
  let readerContext, readerActionPending = false;
  const imageMenuSection = popover.querySelector('[data-shell-menu="image"]');
  const tableMenuSection = popover.querySelector('[data-shell-menu="table"]');
  const fontInputs={latin:'reader-font-latin',cjk:'reader-font-cjk',mono:'reader-font-mono',size:'reader-font-size',lineHeight:'reader-font-line-height'};
  function readFontForm(){return Object.fromEntries(Object.entries(fontInputs).map(([key,id])=>[key,['size','lineHeight'].includes(key)?Number(document.getElementById(id).value):document.getElementById(id).value.trim()]));}
  function showFontForm(font){
    if(!font)return;
    for(const [key,id] of Object.entries(fontInputs))document.getElementById(id).value=font[key];
    window.desktopViewer.previewReadingFont(font);
  }
  const api = () => window.desktopApp;
  const viewer = window.desktopViewer;
  const { ui, bindUi, uiSource, uiFilename } = viewer;
  const pdfPreview = window.createDesktopPdfPreview(api, bindUi);
  function canAdjustReading() {
    const state = api().state();
    return !state.busy && state.preview.current && !state.document?.html && app.dataset.mode !== 'source';
  }
  const readingWidth = document.getElementById('reading-width');
  const readingScale = document.getElementById('reading-scale');
  const readingWidthButton = document.getElementById('reading-width-open');
  for (const step of zoomSteps) readingScale.add(new Option(Math.round(step * 100) + '%', step));
  readingWidth.onchange = () => viewer.setReadingView({layoutMode:readingWidth.value}).catch(showActionError);
  readingScale.onchange = () => viewer.setReadingView({zoom:Number(readingScale.value)}).catch(showActionError);
  function syncReading() {
    const { layoutMode, zoom } = viewer.readingView();
    const button = document.getElementById('reading-open');
    button.textContent = `${Math.round(zoom * 100)}%`;
    readingWidthButton.disabled = button.disabled = !canAdjustReading();
    document.getElementById('reading-document-controls').hidden = button.disabled;
    readingWidth.value = layoutMode;
    readingScale.value = String(zoom);
    document.getElementById('reading-zoom-in').disabled = zoom >= zoomSteps.at(-1);
    document.getElementById('reading-zoom-out').disabled = zoom <= zoomSteps[0];
    document.querySelectorAll('[data-reading-layout]').forEach(item => {
      item.setAttribute('aria-checked', String(item.dataset.readingLayout === layoutMode));
    });
  }
  function changeZoom(direction) {
    if (!canAdjustReading()) return;
    const { zoom } = viewer.readingView();
    const next = direction > 0 ? zoomSteps.find(step => step > zoom)
      : direction < 0 ? zoomSteps.findLast(step => step < zoom) : 1;
    if (next !== undefined && next !== zoom) return viewer.setReadingView({ zoom: next });
  }
  function showActionError(error) {
    bindUi(document.getElementById('status'), "操作失败：{0}", error.message);
  }
  async function copyDocumentPath(documentId) {
    await window.desktop.copyDocumentPath(documentId);
    bindUi(document.getElementById('status'), '已复制完整路径');
  }
  function showFullscreen(active) {
    const button = document.getElementById('fullscreen-toggle');
    bindUi(button.querySelector('[data-ui-text]'), active ? '退出全屏' : '进入全屏');
    button.setAttribute('aria-pressed', String(active));
  }
  const paths = {
    type:'<path d="M3 18 9 5l6 13M6 13h6m4-2h5v7h-5v-4h5"/>',
    width:'<path d="M3 5v14m18-14v14M6 12h12m-9-3-3 3 3 3m6-6 3 3-3 3"/>',
    note:'<path d="M4 4h16v13H9l-5 4zM8 9h8m-8 4h5"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
    folder:'<path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10H3Z"/>',
    clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
    save:'<path d="M4 3h13l4 4v14H3V3Zm3 0v6h9V3M7 21v-8h10v8"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
    panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    settings:'<path d="M9 3h6l1 3 3 2 2 3-2 3-1 4-3 1-1 3h-4l-1-3-3-1-2-4-2-3 2-3 3-2Z"/><circle cx="12" cy="12" r="3"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
    keyboard:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M7 16h10"/>',
    expand:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
    list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>',
    more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  };
  document.querySelectorAll('[data-shell-icon]').forEach(node => { node.innerHTML = `<svg class="shell-svg" viewBox="0 0 24 24" aria-hidden="true">${paths[node.dataset.shellIcon]}</svg>`; });
  function closeMenu(restore = false) {
    popover.hidden = true; menuButton?.setAttribute('aria-expanded', 'false');
    readerContext = undefined;
    if (restore && menuButton?.isConnected) menuButton.focus({ preventScroll: true });
  }
  function menu(name, button, position) {
    if (!popover.hidden && menuButton === button) { closeMenu(true); return; }
    closeMenu(); menuButton = button;
    popover.querySelectorAll('[data-shell-menu]').forEach(node => { node.hidden = node.dataset.shellMenu !== name; });
    popover.hidden = false; button.setAttribute('aria-expanded', 'true');
    const rect = button.getBoundingClientRect();
    popover.style.left = `${Math.max(8, Math.min(position?.x??rect.left, innerWidth - popover.offsetWidth - 8))}px`;
    const top = name === 'statistics' ? rect.top - popover.offsetHeight - 5 : rect.bottom + 5;
    popover.style.top = `${Math.max(8,Math.min(position?.y??top, innerHeight - popover.offsetHeight - 8))}px`;
    const panel = popover.querySelector('[data-shell-menu]:not([hidden])');
    (panel?.querySelector('button[aria-checked="true"]:enabled:not([hidden])')
      || panel?.querySelector('button:not([hidden]):enabled'))?.focus({ preventScroll: true });
  }
  function tabMenu(tab,position) {
    const state=api().state();if(state.busy||document.querySelector('dialog[open]'))return;
    const selected=state.tabs.find(item=>item.documentId===tab.dataset.documentId);if(!selected)return;
    contextTabId=selected.documentId;closeMenu();
    document.getElementById('tab-copy-path').disabled=!selected.documentPath;
    document.getElementById('tab-close-others').disabled=state.tabs.length<=1;
    document.getElementById('tab-move-group').disabled=!state.tabs.some(item=>item.group && item.group.id!==selected.group?.id);
    document.getElementById('tab-remove-from-group').hidden=!selected.group;
    menu('tabs',tab.querySelector('.tab-open'),position);
  }
  function groupMenu(header, position) {
    const state = api().state();
    if (state.busy || document.querySelector('dialog[open]') || !state.tabs.some(tab => tab.group?.id === header.dataset.groupId)) return;
    contextGroupId = header.dataset.groupId;
    menu('tab-group', header.querySelector('.tab-group-menu'), position);
  }
  document.getElementById('tabs').addEventListener('contextmenu',event=>{
    const tab=event.target.closest('.document-tab'), group=event.target.closest('.tab-group');
    if (!tab && !group) return;
    event.preventDefault();
    const position = { x:event.clientX, y:event.clientY };
    if (tab) tabMenu(tab, position);
    else groupMenu(group, position);
  });
  document.getElementById('tabs').addEventListener('scroll',()=>closeMenu(),{passive:true});
  function tabLayoutEditor(action) {
    const { tabs, tabColors } = api().state();
    const tab = tabs.find(item => item.documentId === contextTabId);
    const groups = new Map(tabs.filter(item => item.group).map(item => [item.group.id, item.group]));
    const group = groups.get(contextGroupId);
    const editing = action === 'edit-group';
    if (editing ? !group : !tab) return;
    const naming = editing || action === 'create';
    const moving = action === 'move-to-group';
    const name = document.getElementById('tab-layout-name');
    const destination = document.getElementById('tab-layout-destination');
    const colors = document.getElementById('tab-layout-colors');
    const error = document.getElementById('tab-layout-error');
    tabLayoutAction = { action, id: editing ? group.id : tab.documentId };
    bindUi(document.getElementById('tab-layout-title'), { 'edit-group':'编辑分组', create:'新建分组', 'move-to-group':'移到已有分组', color:'标签颜色' }[action]);
    document.getElementById('tab-layout-name-field').hidden = name.disabled = !naming;
    document.getElementById('tab-layout-group-field').hidden = destination.disabled = !moving;
    colors.hidden = colors.disabled = moving;
    name.required = naming;
    name.value = editing ? group.name : '';
    destination.replaceChildren(...[...groups.values()].filter(item => item.id !== tab?.group?.id).map(item => new Option(item.name, item.id)));
    const choices = Object.entries(tabColors);
    const used = new Set([...groups.values()].map(item => item.color));
    const initial = editing ? group.color : naming ? (choices.find(([id]) => !used.has(id)) || choices[0])[0] : tab.color || '';
    if (!naming) choices.unshift(['', '恢复默认']);
    document.getElementById('tab-layout-swatches').replaceChildren(...choices.map(([id, label]) => {
      const option = document.createElement('label');
      option.className = 'tab-color-option';
      const radio = document.createElement('input');
      radio.type = 'radio'; radio.name = 'color'; radio.value = id; radio.checked = id === initial;
      const dot = document.createElement('span');
      dot.className = 'tab-color-dot'; dot.dataset.tabColor = id; dot.setAttribute('aria-hidden', 'true');
      option.append(radio, dot, ui(label));
      return option;
    }));
    error.hidden = true;
    dialog('tab-layout-dialog');
    (naming ? name : moving ? destination : colors.querySelector('input:checked'))?.focus();
  }
  tabLayoutForm.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = event.submitter || tabLayoutForm.querySelector('[type="submit"]');
    if (submit.disabled || !tabLayoutAction) return;
    const form = new FormData(tabLayoutForm);
    const errorLine = document.getElementById('tab-layout-error');
    const { action, id } = tabLayoutAction;
    const data = { action, id, name: form.get('name'), color: form.get('color') || null, groupId: form.get('group') };
    submit.disabled = true;
    errorLine.hidden = true;
    try {
      if (!await api().changeTabLayout(data)) return;
      tabLayoutDialog.close();
      const target = action === 'edit-group' ? document.querySelector(`[data-group-id="${id}"] .tab-group-menu`)
        : document.querySelector(`[data-document-id="${id}"] .tab-open`)
          || document.querySelector(`[data-group-id="${data.groupId}"] .tab-group-menu`);
      target?.scrollIntoView({ block:'nearest', inline:'nearest', container:'nearest' });
      target?.focus({ preventScroll:true });
    } catch (error) {
      errorLine.textContent = error.message;
      errorLine.hidden = false;
    } finally { submit.disabled = false; }
  });
  function readerContextReady() {
    const state = api().state();
    return !state.busy && !state.exporting && !state.preview.running && state.preview.current && app.dataset.mode !== 'source';
  }
  function imageMenu(target, position) {
    const anchor = target.closest('img, .desktop-diagram-open, #markdown-content a[href]');
    const image = anchor?.matches('img') ? anchor
      : anchor?.matches('.desktop-diagram-open') ? anchor.closest('.diagram-block')?.querySelector('img')
      : anchor?.childElementCount === 1 && anchor.firstElementChild.matches('img') ? anchor.firstElementChild : null;
    if (!image?.closest('#reader')) return false;
    const selected = api().state().document;
    const formats = viewer.imageContext(image, selected);
    if (!formats) return false;
    closeMenu();
    for (const button of imageMenuSection.querySelectorAll('button')) {
      button.hidden = button.dataset.imageAction !== 'copy' && !formats.includes(button.dataset.imageAction);
    }
    menu('image', image.closest('.diagram-block')?.querySelector('.desktop-diagram-open') || anchor, position);
    readerContext = { kind: 'image', element: image, selected };
    return true;
  }
  function tableMenu(target, position) {
    if (target.closest('img, .desktop-diagram-open')) return false;
    const table = target.closest('#markdown-content table') ||
      (target.matches('.desktop-table-scroll') ? target.querySelector(':scope > table') : null);
    const selected = api().state().document;
    if (!table || !viewer.tableContext(table, selected)) return false;
    closeMenu();
    menu('table', table.closest('.desktop-table-scroll'), position);
    readerContext = { kind: 'table', element: table, selected };
    return true;
  }
  function readerMenu(target, position) {
    return !readerActionPending && readerContextReady() && !document.querySelector('dialog[open]')
      && (imageMenu(target, position) || tableMenu(target, position));
  }
  const reader = document.getElementById('reader');
  reader.addEventListener('contextmenu', event => {
    if (readerMenu(event.target, { x: event.clientX, y: event.clientY })) event.preventDefault();
  });
  reader.addEventListener('scroll', () => {
    if (readerContext) closeMenu();
  }, { capture: true, passive: true });
  async function runReaderAction(context, choice) {
    if (!context || readerActionPending || !readerContextReady() || api().state().document !== context.selected) return;
    readerActionPending = true;
    const table = context.kind === 'table';
    const status = document.getElementById('status');
    bindUi(status, table ? '正在读取表格…' : '正在读取图片…');
    try {
      const result = await (table ? viewer.tableAction(context.element, context.selected, choice)
        : viewer.imageAction(context.element, context.selected, choice));
      if (api().state().document !== context.selected) return;
      if (result.copied) bindUi(status, table ? '已将表格复制到剪贴板' : '已将图片复制到剪贴板');
      else if (result.path) bindUi(status, table ? '已保存表格：{0}' : '已保存图片：{0}', result.path);
      else if (result.canceled) bindUi(status, '已取消导出');
    } catch (error) {
      if (api().state().document === context.selected) showActionError(error);
    } finally { readerActionPending = false; }
  }
  window.addEventListener('blur',()=>closeMenu());
  function dialog(id) {
    if(id==='settings-dialog'){
      showFontForm(readingPreferences);
      showExportDefaults();
      document.dispatchEvent(new Event('desktop:settings-open'));
    }
    const focused = document.activeElement;
    const previous = focused?.closest('dialog[open]');
    const trigger = !popover.hidden && popover.contains(focused) ? menuButton : (previous ? dialogReturn.get(previous) : focused);
    closeMenu();
    document.querySelectorAll('dialog[open]').forEach(node => node.close());
    const node = document.getElementById(id);
    dialogReturn.set(node, trigger);
    node.showModal();
    if (id === 'settings-dialog') highlightSettings();
    (node.querySelector('[autofocus]') || node.querySelector('[data-shell-close]'))?.focus();
  }
  document.querySelectorAll('dialog').forEach(node => node.addEventListener('close', () => {
    if (node.open || !dialogReturn.has(node)) return;
    const trigger = dialogReturn.get(node);
    dialogReturn.delete(node);
    const focused = document.activeElement;
    if (document.querySelector('dialog[open]') || (focused && focused !== document.body && !node.contains(focused))) return;
    const target = trigger?.getClientRects().length && !trigger.disabled && !trigger.closest('[inert]') ? trigger : reader;
    target.focus({ preventScroll:true });
  }));
  const sheet = document.getElementById('navigation-sheet');
  const shade = document.getElementById('nav-shade');
  const fileMenu = document.querySelector('[data-shell-action="file-menu"]');
  const background = ['app-header','document-shell','status-bar'].map(id => document.getElementById(id));
  let returnTo;
  function closeNavigation(restore = true) {
    if (sheet.hidden) return;
    sheet.hidden = shade.hidden = true;
    app.classList.remove('sidebar-drawer');
    background.forEach(node => { node.inert = false; });
    const target = restore && returnTo?.getClientRects().length ? returnTo :
      (app.dataset.mode === 'source' ? document.getElementById('markdown-editor') : reader);
    target?.focus({preventScroll:true});
  }
  shade.addEventListener('click', () => closeNavigation());
  function nav(name) {
    if (sheet.hidden) returnTo = popover.contains(document.activeElement) ? menuButton || fileMenu : document.activeElement;
    closeMenu();
    app.classList.remove('focus-mode');
    app.classList.add('sidebar-drawer');
    sheet.hidden = shade.hidden = false;
    background.forEach(node => { node.inert = true; });
    for (const section of ['files','search','recent','book']) document.getElementById(section + '-panel').hidden = name !== section;
    bindUi(document.getElementById('sidebar-title'), { files:'工作区', search:'检索', recent:'最近打开', book:'章节目录' }[name]);
    document.querySelectorAll('[data-shell-nav]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.shellNav === name)));
    const first = name === 'search' ? document.getElementById('search-query') :
      document.querySelector('#' + name + '-panel .file-tree button:not(:disabled)');
    (first || sheet.querySelector('[data-shell-nav="'+name+'"]')).focus();
  }
  sheet.addEventListener('keydown', event => {
    if (event.key === 'Tab') {
      const targets = [...sheet.querySelectorAll('button,input,select')].filter(el => !el.disabled && el.getClientRects().length);
      if (event.target === (event.shiftKey ? targets.at(0) : targets.at(-1))) {
        event.preventDefault(); (event.shiftKey ? targets.at(-1) : targets[0]).focus();
      }
    }
    const button = event.target.closest('.file-tree button');
    if (!button) return;
    const rows = [...sheet.querySelectorAll('.file-tree button:enabled')].filter(row => row.getClientRects().length);
    const index = rows.indexOf(button);
    const next = { ArrowDown:index+1, ArrowUp:index-1, Home:0, End:rows.length-1 }[event.key];
    if (next !== undefined) { event.preventDefault(); rows[Math.max(0, Math.min(next,rows.length-1))]?.focus(); }
    if (button.matches('.tree-dir') && ((event.key === 'ArrowRight' && button.getAttribute('aria-expanded') === 'false') ||
        (event.key === 'ArrowLeft' && button.getAttribute('aria-expanded') === 'true'))) {
      event.preventDefault(); button.click();
    }
  });

  const divider = document.getElementById('split-handle');
  function setSplit(percent) {
    const value = Math.min(63,Math.max(32,Math.round(percent)));
    divider.setAttribute('aria-valuenow', String(value));
    app.style.setProperty('--source-width', value + '%');
  }
  divider.addEventListener('pointerdown', event => { divider.focus(); divider.setPointerCapture(event.pointerId); });
  divider.addEventListener('pointermove', event => {
    if (!divider.hasPointerCapture(event.pointerId)) return;
    const bounds = divider.parentElement.getBoundingClientRect();
    setSplit((event.clientX - bounds.left) / bounds.width * 100);
  });
  divider.addEventListener('dblclick', () => setSplit(46));
  divider.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','Home'].includes(event.key)) return;
    event.preventDefault();
    setSplit(event.key === 'Home' ? 46 : Number(divider.getAttribute('aria-valuenow')) + (event.key === 'ArrowLeft' ? -4 : 4));
  });

  const settingsBody = document.querySelector('#settings-layout .shell-settings-body');
  const sections = [...settingsBody.querySelectorAll(':scope > section')];
  const settingsIndex = document.getElementById('settings-index');
  // Several short sections may share the same maximum scroll position.
  // Keep the explicitly selected group until the user scrolls elsewhere.
  let settingsTarget = null;
  function jumpSettings(section) {
    settingsBody.scrollTop += section.getBoundingClientRect().top - settingsBody.getBoundingClientRect().top;
    settingsTarget = { section, top: settingsBody.scrollTop };
    highlightSettings();
  }
  for (const section of sections) {
    const button = document.createElement('button');
    button.dataset.uiText = '';
    button.textContent = section.querySelector('h3').textContent;
    button.addEventListener('click', () => jumpSettings(section));
    settingsIndex.append(button);
  }
  function highlightSettings() {
    const top = settingsBody.getBoundingClientRect().top;
    if (settingsTarget && Math.abs(settingsTarget.top - settingsBody.scrollTop) > 1) settingsTarget = null;
    const active = settingsTarget ? sections.indexOf(settingsTarget.section)
      : settingsBody.scrollTop + settingsBody.clientHeight >= settingsBody.scrollHeight - 1
        ? sections.length - 1 : sections.findLastIndex(section => section.getBoundingClientRect().top <= top + 32);
    const resetGroup = document.getElementById('settings-reset-group');
    resetGroup.dataset.group = sections[active]?.id || '';
    resetGroup.hidden = !sections[active]?.querySelector('[data-setting-key]');
    [...settingsIndex.children].forEach((button,i) => button.setAttribute('aria-current', String(i === active)));
  }
  settingsBody.addEventListener('scroll', highlightSettings);
  settingsBody.addEventListener('focusin', event => {
    const section = event.target.closest('section');
    if (!sections.includes(section)) return;
    settingsTarget = { section, top: settingsBody.scrollTop };
    highlightSettings();
  });
  const isMac = navigator.platform.startsWith('Mac');
  if (isMac) for (const kbd of app.querySelectorAll('kbd')) kbd.textContent = kbd.textContent.replaceAll('Ctrl', '⌘').replaceAll('Shift','⇧');
  function visibleMode(value) {
    return value === 'split' && innerWidth <= 860 ? 'source' : value;
  }
  function mode(value) {
    document.getElementById('inspector').classList.remove('inspector-drawer');
    const current = api().state().document;
    if (!current || current.readOnly || api().state().busy) return;
    const update = () => {
      viewer.rememberDocumentMode(value);
      sync();
      if (value !== 'reading') document.getElementById('markdown-editor').focus({ preventScroll: true });
    };
    if (app.dataset.mode !== visibleMode(value)) viewer.reflowReader(update);
    else update();
    void viewer.saveReadingState().catch(showActionError);
  }
  function sync() {
    const state = api().state(), current = state.document;
    const readOnly = Boolean(current?.readOnly);
    app.dataset.mode = current && !readOnly ? visibleMode(viewer.documentMode() || 'reading') : 'reading';
    document.getElementById('editor-pane').hidden = app.dataset.mode === 'reading';
    syncReading();
    document.getElementById('export-open').disabled = document.getElementById('pdf').disabled;
    document.querySelectorAll('[data-shell-mode]').forEach(button => {
      button.disabled = state.busy || !current || readOnly;
      button.setAttribute('aria-pressed', String(button.dataset.shellMode === app.dataset.mode));
    });
    document.querySelectorAll('[data-shell-action="outline"],[data-shell-action="annotations"]').forEach(button => {
      button.disabled = !current || state.busy || readOnly;
    });
    app.classList.toggle('is-start', !current);
    if (!current) app.classList.remove('focus-mode');
    document.getElementById('welcome').hidden = Boolean(current);
    document.getElementById('markdown-page').hidden = !current;
    document.getElementById('workspace-empty').hidden = Boolean(document.querySelector('#workspaces section'));
    bindUi(document.getElementById('save-indicator'), current ? readOnly ? '只读' : current.draftError ? '暂存失败' : current.untitled ? '未命名 · 已暂存' : state.dirty ? current.draftSavedAt ? '草稿已暂存' : '未保存' : '已保存' : '就绪');
    document.getElementById('save-dot').classList.toggle('dirty', state.dirty);
    const encoding = document.querySelector('.shell-encoding');
    encoding.hidden = Boolean(current?.imageUrl);
    encoding.textContent = (current?.encoding || 'utf-8').toUpperCase();
    document.getElementById('file-status').classList.toggle('document-notice',Boolean(current?.untitled||current?.draftError||current?.recovered||current?.encodingWarning));
    document.getElementById('file-status').classList.toggle('untitled-hint',Boolean(current?.untitled&&!current?.draftError));
    const temporary = innerWidth <= 1170 || app.dataset.mode !== 'reading';
    if (!temporary || !current || readOnly) inspector.classList.remove('inspector-drawer');
    inspector.hidden = !current || readOnly || app.classList.contains('focus-mode') ||
      (temporary ? !inspector.classList.contains('inspector-drawer') : !outlineOpen);
    outlineResize.hidden = inspector.hidden || inspectorSection !== 'outline';
    syncOutlineWidth();
    for (const section of ['outline','annotations']) {
      const open = inspectorSection === section && !inspector.hidden;
      const control = document.querySelector('#desktop-toolbar [data-shell-action="' + section + '"]');
      control.setAttribute('aria-expanded', String(open));
      control.setAttribute('aria-pressed', String(open));
    }
    const focusLabel = document.getElementById('focus-label');
    const focused = app.classList.contains('focus-mode');
    bindUi(focusLabel, focused ? '退出专注' : '专注');
    const focusButton = focusLabel.closest('button');
    focusButton.title = ui(focused ? '退出专注' : '专注阅读');
    focusButton.setAttribute('aria-label', focusButton.title);
    document.querySelectorAll('[data-shell-action="focus"]').forEach(button => {
      button.disabled = !current || state.busy;
      button.setAttribute('aria-pressed', String(app.classList.contains('focus-mode')));
    });
    bindUi(document.getElementById('tasks-open'), state.exporting ? "正在导出…" : "导出任务");
    document.getElementById('task-description').textContent = state.task ? ui("{0} · {1} · 导出开始时的快照", state.task.filename, state.task.format.toUpperCase()) : ui("暂无正在执行的导出任务。");
    syncTask(state);
    const status = document.getElementById('status'); status.title = status.textContent;
    const notice = document.getElementById('operation-status');
    notice.textContent = !api().isCurrentSaveError(status.textContent)
      && (/失败|错误/.test(uiSource(status)) || /失败|错误|SAVE_CONFLICT/.test(status.textContent)) ? status.textContent : '';
  }
  const inspector = document.getElementById('inspector');
  const outlineResize = document.getElementById('outline-resize');
  const outlineMinimum = 180, outlineMaximum = 520;
  let outlineWidth = null, outlineDrag = null;
  function outlineWidthRange() {
    const drawer = inspector.classList.contains('inspector-drawer');
    return { max: drawer ? Math.min(outlineMaximum, Math.floor(innerWidth * 0.9)) : outlineMaximum,
      initial: drawer ? 320 : 217 };
  }
  function syncOutlineWidth() {
    const { max, initial } = outlineWidthRange();
    outlineResize.setAttribute('aria-valuemin', String(Math.min(outlineMinimum, max)));
    outlineResize.setAttribute('aria-valuemax', String(max));
    outlineResize.setAttribute('aria-valuenow', String(Math.min(outlineWidth ?? initial, max)));
  }
  function applyOutlineWidth(width) {
    if (width === outlineWidth) return;
    const update = () => {
      outlineWidth = width;
      if (width === null) inspector.style.removeProperty('--outline-width');
      else inspector.style.setProperty('--outline-width', width + 'px');
      syncOutlineWidth();
    };
    if (outlineResize.hidden || inspector.classList.contains('inspector-drawer')) update();
    else viewer.reflowReader(update);
  }
  function resizeOutline(width) {
    const { max } = outlineWidthRange();
    applyOutlineWidth(Math.max(outlineMinimum, Math.min(max, Math.round(width))));
  }
  function saveOutlineWidth() {
    void window.desktop.preferences('set', { outlineWidth }).catch(showActionError);
  }
  outlineResize.addEventListener('pointerdown', event => {
    if (event.button !== 0 || outlineDrag) return;
    event.preventDefault();
    outlineResize.focus({ preventScroll:true });
    outlineResize.setPointerCapture(event.pointerId);
    outlineDrag = { id:event.pointerId, x:event.clientX, startWidth:outlineWidth, panelWidth:inspector.getBoundingClientRect().width };
  });
  outlineResize.addEventListener('pointermove', event => {
    if (outlineDrag?.id === event.pointerId) resizeOutline(outlineDrag.panelWidth + outlineDrag.x - event.clientX);
  });
  outlineResize.addEventListener('pointercancel', event => {
    if (outlineDrag?.id !== event.pointerId) return;
    applyOutlineWidth(outlineDrag.startWidth);
    outlineDrag = null;
  });
  outlineResize.addEventListener('lostpointercapture', event => {
    if (outlineDrag?.id !== event.pointerId) return;
    if (outlineDrag.startWidth !== outlineWidth) saveOutlineWidth();
    outlineDrag = null;
  });
  function resetOutlineWidth() {
    applyOutlineWidth(null);
    saveOutlineWidth();
  }
  outlineResize.addEventListener('dblclick', resetOutlineWidth);
  outlineResize.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','Home'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Home') resetOutlineWidth();
    else {
      resizeOutline(Number(outlineResize.getAttribute('aria-valuenow')) + (event.key === 'ArrowLeft' ? 16 : -16));
      saveOutlineWidth();
    }
  });
  let headings = [], currentHeading, outlineFrame;
  function followHeading() {
    outlineFrame = null;
    if (inspector.hidden || inspectorSection !== 'outline' || !headings.length) return;
    const top = reader.getBoundingClientRect().top + 50;
    let lo = 0, hi = headings.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (headings[mid].heading.getBoundingClientRect().top <= top) lo = mid;
      else hi = mid;
    }
    if (reader.scrollTop && reader.scrollHeight - reader.clientHeight - reader.scrollTop <= 1) lo = headings.length-1;
    const next = headings[lo].button;
    if (currentHeading === next) return;
    currentHeading?.removeAttribute('aria-current');
    currentHeading = next;
    next.setAttribute('aria-current','true');
    if (!inspector.contains(document.activeElement)) {
      const list = document.getElementById('outline-list');
      const row = next.getBoundingClientRect(), area = list.getBoundingClientRect();
      if (row.top < area.top) list.scrollTop += row.top - area.top;
      else if (row.bottom > area.bottom) list.scrollTop += row.bottom - area.bottom;
    }
  }
  reader.addEventListener('scroll', () => { outlineFrame ??= requestAnimationFrame(followHeading); }, {passive:true});
  function dismissInspector(restore = true) {
    if (!inspector.classList.contains('inspector-drawer')) outlineOpen = false;
    inspector.classList.remove('inspector-drawer');
    sync();
    if (restore) document.querySelector('#desktop-toolbar [data-shell-action="'+inspectorSection+'"]').focus();
  }
  document.addEventListener('pointerdown', event => {
    if (inspector.classList.contains('inspector-drawer') && !event.target.closest('#inspector,#desktop-toolbar,dialog,#annotation-toolbar')) dismissInspector(false);
  });
  function outline() {
    const list = document.getElementById('outline-list'); list.replaceChildren();
    headings = [...document.querySelectorAll('#markdown-content :is(h1,h2,h3,h4,h5,h6)')].map(heading => {
      const button = document.createElement('button'); button.textContent = heading.textContent;
      button.style.paddingLeft = 8 * Number(heading.tagName[1]) + 'px';
      button.addEventListener('click', () => {
        if (inspector.classList.contains('inspector-drawer')) dismissInspector(false);
        const line = heading.closest('[data-line]')?.dataset.line;
        if (app.dataset.mode === 'source' && line !== undefined) api().revealSourceLine(Number(line)+1);
        else {
          reader.scrollTo({ top: reader.scrollTop + heading.getBoundingClientRect().top - reader.getBoundingClientRect().top - 24, behavior:'instant' });
          heading.tabIndex = -1;
          heading.focus({preventScroll:true});
        }
        followHeading();
      });
      list.append(button);
      return {heading, button};
    });
    if (!headings.length) { const empty = document.createElement('p'); bindUi(empty, "这份文档还没有章节标题。"); list.append(empty); }
    followHeading();
  }
  function showInspector(section, toggle = true) {
    const current = api().state().document;
    if (!current || current.readOnly) return;
    const open = !(toggle && !inspector.hidden && inspectorSection === section);
    viewer.reflowReader(() => {
      app.classList.remove('focus-mode');
      const temporary = innerWidth <= 1170 || app.dataset.mode !== 'reading';
      if (!temporary) outlineOpen = open;
      inspectorSection = section;
      bindUi(document.getElementById('inspector-title'), section === 'outline' ? "本文目录" : "文档批注");
      document.getElementById('outline-list').hidden = section !== 'outline';
      document.getElementById('annotations-panel').hidden = section !== 'annotations';
      inspector.classList.toggle('inspector-drawer', temporary && open);
      sync();
    });
    if (section === 'outline') outline();
    if (inspector.classList.contains('inspector-drawer')) inspector.querySelector('button').focus();
  }
  function setAppearance(value) {
    appearance = value;
    app.dataset.appearance = value === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light' : value;
    document.getElementById('appearance').value = value;
  }
  async function saveAppearance(value) { await window.desktop.preferences('set', { appearance:value }); setAppearance(value); }
  const quickDialog = document.getElementById('quick-dialog');
  const quickQuery = document.getElementById('quick-query');
  const quickRoot = document.getElementById('quick-root');
  const quickStatus = document.getElementById('quick-status');
  const quickResults = document.getElementById('quick-results');
  let quickScope = 'files', quickSearchId = null;
  function stopQuickSearch() {
    if (quickSearchId) void window.desktop.cancelSearch(quickSearchId).catch(() => {});
    quickSearchId = null;
  }
  quickDialog.addEventListener('close', stopQuickSearch);
  async function quick() {
    const tabs = api().state().tabs, recent = await window.desktop.recent();
    quickItems = [...tabs.map(item => ({ ...item, open:() => api().activate(item.documentId) })), ...recent.filter(item => !tabs.some(tab => tab.documentPath === item.documentPath)).map(item => ({ ...item, open:() => api().openRecent(item.id) }))];
    const workspaces = document.getElementById('search-workspace');
    quickRoot.replaceChildren(...Array.from(workspaces.options, option => new Option(option.text, option.value)));
    quickRoot.value = workspaces.value;
    quickQuery.value = '';
    setQuickScope('files');
    dialog('quick-dialog');
  }
  function addQuickRow(title, subtitle, run) {
    const button = document.createElement('button'), name = document.createElement('strong'), location = document.createElement('span');
    name.textContent = title;
    location.textContent = subtitle || '';
    button.title = subtitle || title;
    button.append(name, location);
    button.onclick = () => { quickDialog.close(); Promise.resolve(run()).catch(showActionError); };
    quickResults.append(button);
  }
  function setQuickScope(scope) {
    quickScope = scope;
    for (const button of document.querySelectorAll('[data-quick-scope]')) button.setAttribute('aria-pressed', String(scope === button.dataset.quickScope));
    document.getElementById('quick-workspace').hidden = scope !== 'content' || !quickRoot.options.length;
    fillQuick(quickQuery.value);
  }
  function fillQuick(query) {
    stopQuickSearch();
    quickResults.replaceChildren();
    quickStatus.textContent = '';
    const term = query.replace(/^\s*>\s*/, '').trim().toLowerCase();
    if (quickScope === 'content') {
      bindUi(quickStatus, quickRoot.options.length ? '输入关键词后按 Enter 检索正文。' : '先打开一个文件夹以检索正文。');
      return;
    }
    if (quickScope === 'commands') {
      const commands = [
        ['打开文件…', 'open file', () => actions['open-file']()],
        ['打开文件夹…', 'open folder workspace', () => actions['open-workspace']()],
        ['新建文档', 'new document', () => document.getElementById('new-document').click(), 'new-document'],
        ['设置', 'settings preferences', () => actions.settings()],
        ['快捷键', 'keyboard shortcuts', () => actions.shortcuts()],
        ['阅读排版', 'reading typography', () => actions['reading-settings']()],
        ['导出当前文档', 'export document', () => actions.export(), 'export-open'],
        ['定位当前文件', 'reveal file', () => actions['workspace-reveal'](), 'workspace-reveal'],
      ];
      for (const [label, keywords, run, id] of commands) {
        if ((!id || !document.getElementById(id).disabled) && (ui(label) + ' ' + label + ' ' + keywords).toLowerCase().includes(term)) addQuickRow(ui(label), '', run);
      }
      if (!quickResults.children.length) bindUi(quickStatus, '没有匹配的命令。');
      return;
    }
    for (const item of quickItems) {
      if ([uiFilename(item), item.documentPath, item.group?.name].join(' ').toLowerCase().includes(term)) {
        const filename = item.untitled ? ui('未命名草稿 · 尚未保存到文件') : item.documentPath;
        addQuickRow(uiFilename(item), item.group ? `${item.group.name} · ${filename}` : filename, item.open);
      }
    }
    if (!quickResults.children.length) bindUi(quickStatus, '没有匹配的已打开文件或最近记录。');
  }
  async function quickContent() {
    const query = quickQuery.value.trim(), workspaceId = quickRoot.value;
    if (!query || !workspaceId) return;
    stopQuickSearch();
    quickResults.replaceChildren();
    const id = quickSearchId = crypto.randomUUID();
    bindUi(quickStatus, '正在检索…');
    try {
      const result = await window.desktop.search({ id, workspaceId, query, mode:'content' });
      if (quickSearchId !== id || !quickDialog.open || result.canceled) return;
      bindUi(quickStatus, result.items.length ? '{0} 条匹配结果' : '没有匹配的正文。', result.items.length);
      if (result.truncated) quickStatus.append(' ' + ui('已达扫描或结果上限，请缩小范围。'));
      for (const item of result.items) addQuickRow(`${item.name}:${item.line}`, item.snippet, () => api().openSearchResult(workspaceId, item));
    } catch (error) { if (quickSearchId === id && quickDialog.open) bindUi(quickStatus,'检索失败：{0}',error.message); }
    finally { if (quickSearchId === id) quickSearchId = null; }
  }
  for (const button of document.querySelectorAll('[data-quick-scope]')) button.onclick = () => {
    if (button.dataset.quickScope !== 'commands') quickQuery.value = quickQuery.value.replace(/^\s*>\s*/, '');
    setQuickScope(button.dataset.quickScope);
    quickQuery.focus();
  };
  quickRoot.onchange = () => fillQuick(quickQuery.value);
  document.getElementById('quick-search').onclick = quickContent;
  const actions = {
    'tab-copy-path': () => copyDocumentPath(contextTabId),
    'document-copy-path': () => copyDocumentPath(api().state().document?.documentId),
    'tab-close-current':()=>api().closeTabs('current',contextTabId),
    'tab-close-others':()=>api().closeTabs('others',contextTabId),
    'tab-close-all':()=>api().closeTabs('all',contextTabId),
    'tab-color': () => tabLayoutEditor('color'),
    'tab-create-group': () => tabLayoutEditor('create'),
    'tab-move-group': () => tabLayoutEditor('move-to-group'),
    'tab-remove-from-group': () => api().changeTabLayout({ action:'move-to-group', id:contextTabId, groupId:null }),
    'tab-group-edit': () => tabLayoutEditor('edit-group'),
    'tab-group-open': () => api().openInTabGroup(contextGroupId),
    'tab-group-ungroup': () => api().changeTabLayout({ action:'ungroup', id:contextGroupId }),
    'tab-group-close': () => api().closeTabs('group', contextGroupId),
    'file-menu':button => menu('file',button), 'view-menu':button => menu('view',button), 'document-menu':button => menu('document',button),
    'reading-menu':button => menu('reading', button),
    'statistics-menu':button => menu('statistics', button),
    'reading-zoom-in':() => changeZoom(1),
    'reading-zoom-out':() => changeZoom(-1),
    'reading-zoom-reset':() => changeZoom(0),
    'workspace-reveal': async () => {
      const target = await api().revealWorkspaceFile();
      if (!target?.isConnected) return;
      viewer.reflowReader(() => { app.classList.remove('focus-mode'); nav('files'); sync(); });
      target.scrollIntoView({ block:'nearest', inline:'nearest' });
      target.focus({ preventScroll:true });
    },
    fullscreen:() => window.desktop.fullscreen('toggle'),
    'open-file':() => document.getElementById('open').click(), 'open-workspace':() => document.getElementById('open-workspace').click(),
    'open-with-encoding':async () => {
      const encodings = await window.desktop.encodings();
      if (api().state().busy) return;
      const field = document.getElementById('open-encoding');
      const preferred = field.value;
      field.replaceChildren(...encodings.map(({ id, name }) => new Option(name, id)));
      if (encodings.some(({ id }) => id === preferred)) field.value = preferred;
      dialog('encoding-dialog');
    },
    'new-document':()=>document.getElementById('new-document').click(),
    save:() => document.getElementById('save').click(), preview:() => document.getElementById('preview-draft').click(),
    sidebar:() => sheet.hidden ? nav('files') : closeNavigation(),
    'reading-settings':async () => {
      await api().cancelThemeSelection(false);
      dialog('settings-dialog');
      jumpSettings(document.getElementById('reading-font-settings'));
    },
    'mermaid-settings':async () => {
      await api().cancelThemeSelection(false);
      api().openMermaidAppearance(document.getElementById('mermaid-appearance-open'));
    },
    settings:() => dialog('settings-dialog'), tasks:() => { sync(); dialog('tasks-dialog'); }, shortcuts:() => dialog('help-dialog'),
    appearance:() => saveAppearance(app.dataset.appearance === 'dark' ? 'light' : 'dark'),
    focus:() => viewer.reflowReader(() => { app.classList.toggle('focus-mode'); sync(); }),
    start:() => { if (api().state().document) { document.getElementById('reader').scrollTo({ top:0, behavior:'instant' }); } else document.getElementById('welcome').focus(); },
    outline:() => showInspector('outline'),
    annotations:() => showInspector('annotations'),
    'inspector-close':() => viewer.reflowReader(() => dismissInspector()),
    'quick-open':quick,
    'resource-folders': () => dialog('resource-folders-dialog'),
    'html-conversion': () => dialog('html-conversion-dialog'),
    'document-assets': () => { dialog('asset-dialog'); void api().loadAssets(); },
    'document-theme': button => api().openDocumentThemes(button),
    'mermaid-appearance': button => api().openMermaidAppearance(button),
    export:() => {
      const state = api().state(), current = state.document;
      if (!current || state.themePreview) return;
      const content = byId('markdown-content');
      byId('export-heading').textContent = content.querySelector('h1,h2')?.textContent.slice(0,120) || uiFilename(current);
      byId('export-excerpt').textContent = current.slidev ? '' : [...content.querySelectorAll('p,li')].slice(0,4)
        .map(node => node.textContent.trim().slice(0,240)).join('\n').slice(0,450);
      if (current.slidev) format = 'pdf';
      syncExportChoices(current);
      dialog('export-dialog');
    },
  };
  const byId = id => document.getElementById(id);
  const sourceLineNumbers = byId('source-line-numbers');
  const sourceFontSize = byId('source-font-size');
  let sourceDisplayPreferences;
  function applySourceDisplay(prefs) {
    sourceDisplayPreferences = prefs;
    sourceLineNumbers.checked = prefs.sourceLineNumbers;
    sourceFontSize.value = prefs.sourceFontSize;
    app.dataset.sourceLineNumbers = String(prefs.sourceLineNumbers);
    app.style.setProperty('--shell-source-size', `${prefs.sourceFontSize}px`);
    window.desktopCodeEditor.configureLineNumbers(prefs.sourceLineNumbers);
  }
  for (const field of [sourceLineNumbers, sourceFontSize]) field.addEventListener('change', async () => {
    if (!field.reportValidity()) return;
    const value = field === sourceLineNumbers ? { sourceLineNumbers:field.checked } : { sourceFontSize:field.valueAsNumber };
    sourceLineNumbers.disabled = sourceFontSize.disabled = true;
    try {
      applySourceDisplay(await window.desktop.preferences('set', value));
      bindUi(byId('source-display-status'), '源码显示设置已保存。');
    } catch (error) {
      applySourceDisplay(sourceDisplayPreferences);
      bindUi(byId('source-display-status'), '设置保存失败：{0}', error.message);
    } finally { sourceLineNumbers.disabled = sourceFontSize.disabled = false; }
  });
  const exportFields = { format:'export-format', paper:'pdf-paper', orientation:'pdf-orientation', margin:'pdf-margin', pngScale:'png-scale' };
  function showExportDefaults() {
    if (!exportDefaults) return;
    for (const [key, id] of Object.entries(exportFields)) byId('default-' + id).value = exportDefaults[key];
  }
  function useExportDefaults(defaults) {
    exportDefaults = defaults;
    showExportDefaults();
    format = defaults.format;
    for (const [key, id] of Object.entries(exportFields)) if (key !== 'format') byId(id).value = defaults[key];
  }
  byId('export-preferences-save').onclick = async event => {
    const button = event.currentTarget, margin = byId('default-pdf-margin');
    if (!margin.reportValidity()) return;
    const options = Object.fromEntries(Object.entries(exportFields).map(([key, id]) => [key, byId('default-' + id).value]));
    options.margin = Number(options.margin);
    options.pngScale = Number(options.pngScale);
    button.disabled = true;
    try {
      const prefs = await window.desktop.preferences('set', { exportDefaults:options });
      useExportDefaults(prefs.exportDefaults);
      bindUi(byId('export-preferences-status'), '导出默认值已保存。');
    } catch (error) { bindUi(byId('export-preferences-status'), '设置保存失败：{0}', error.message); }
    finally { button.disabled = false; }
  };
  const compare = byId('compare-dialog');
  let comparedId, compareRequest = 0;
  const compareAction = id => {
    if (comparedId !== api().state().document?.documentId) { compare.close(); return; }
    compare.close();
    byId(id).click();
  };
  byId('conflict-copy').onclick = () => byId('save-as').click();
  byId('compare-copy').onclick = () => compareAction('save-as');
  byId('compare-reload').onclick = () => compareAction('reload-file');
  byId('compare-open').onclick = async () => {
    const current = api().state().document;
    if (!current || current.readOnly || current.untitled) return;
    const id = comparedId = current.documentId;
    const request = ++compareRequest;
    const local = byId('compare-local'), disk = byId('compare-disk');
    local.replaceChildren();
    disk.replaceChildren();
    byId('compare-reload').disabled = true;
    bindUi(byId('compare-info'), '正在读取磁盘版本…');
    dialog('compare-dialog');
    try {
      const saved = await window.desktop.compareDisk(id);
      if (request !== compareRequest || !compare.open || id !== api().state().document?.documentId) return;
      const draft = window.desktopCodeEditor.getText();
      let start = 0, end = 0;
      const shorter = Math.min(draft.length, saved.length);
      while (start < shorter && draft[start] === saved[start]) start++;
      while (end < shorter - start && draft[draft.length - end - 1] === saved[saved.length - end - 1]) end++;
      const same = draft === saved;
      let line = 1;
      for (let i = 0; i < start; i++) if (draft[i] === '\n') line++;
      if (same) bindUi(byId('compare-info'), '两份文本内容相同。');
      else bindUi(byId('compare-info'), '首处差异在第 {0} 行。高亮范围从首处到末处差异。', line);
      for (const [target, text] of [[local,draft],[disk,saved]]) {
        const mark = document.createElement('mark');
        mark.textContent = text.slice(start, text.length - end);
        target.replaceChildren(text.slice(0,start),mark,text.slice(text.length - end));
        target.scrollTop = same ? 0 : Math.max(0,mark.offsetTop - 60);
      }
      byId('compare-reload').disabled = false;
    } catch (error) { if (request === compareRequest && compare.open) bindUi(byId('compare-info'), '读取磁盘版本失败：{0}', error.message); }
  };
  compare.addEventListener('close', () => {
    if (compare.open) return;
    compareRequest++;
    byId('compare-local').replaceChildren();
    byId('compare-disk').replaceChildren();
  });
  const taskNames = {running:'正在导出', canceled:'已取消导出', complete:'导出完成', failed:'导出失败'};
  function syncTask(state) {
    const task = state.task;
    byId('tasks-dialog').dataset.state = task?.state || 'empty';
    byId('task-state').textContent = task ? ui(taskNames[task.state]) : '';
    byId('task-result').textContent = task?.message || '';
    byId('task-progress').hidden = task?.state !== 'running';
    byId('cancel-export').hidden = task?.state !== 'running';
    byId('task-path').hidden = byId('task-copy').hidden = byId('task-reveal').hidden = !task?.path;
    byId('task-path').textContent = task?.path || '';
    const sameDocument = task && state.document?.documentId === task.documentId;
    byId('task-retry').hidden = !sameDocument || !['failed','canceled'].includes(task.state);
    byId('task-retry').disabled = byId(task?.kind === 'assets' ? 'asset-open' : 'export-open').disabled;
    const canLocate = sameDocument && api().canLocateTaskIssue(task);
    byId('task-source').hidden = !sameDocument || task.state !== 'failed' || (!canLocate && state.document.readOnly);
    const sourceLabel = canLocate ? '定位源码' : '查看源码';
    if (uiSource(byId('task-source')) !== sourceLabel) bindUi(byId('task-source'), sourceLabel);
    byId('task-issues').hidden = !task?.issues?.length;
  }
  byId('task-reveal').onclick = async () => {
    try {
      if (!await window.desktop.revealLastExport()) bindUi(byId('task-result'), '文件已移动或暂时无法显示。');
    } catch (error) { showActionError(error); }
  };
  byId('task-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(byId('task-path').textContent);
      bindUi(byId('task-copy'), '已复制');
    } catch { byId('task-path').focus(); }
  };
  byId('tasks-dialog').addEventListener('close', () => bindUi(byId('task-copy'), '复制保存路径'));
  byId('task-source').onclick = () => {
    const state = api().state();
    if (state.document?.documentId !== state.task?.documentId) return;
    if (api().locateTaskIssue(state.task)) return;
    byId('tasks-dialog').close();
    mode('source');
  };
  byId('task-issues').onclick = () => api().openResourceIssues(api().state().task);
  byId('task-retry').onclick = () => {
    const state = api().state();
    if (state.document?.documentId !== state.task?.documentId || byId('task-retry').disabled) return;
    if (state.task.kind === 'assets') { actions['document-assets'](); return; }
    format = state.task.kind;
    actions.export();
  };
  byId('export-word-settings').onclick = () => {
    const id = api().state().document?.documentId;
    dialog('settings-dialog');
    jumpSettings(byId('export-settings'));
    byId('settings-dialog').addEventListener('close', () => {
      if (!document.querySelector('dialog[open]') && id === api().state().document?.documentId && !byId('export-open').disabled) {
        actions.export();
        byId('export-word-settings').focus();
      }
    }, { once:true });
  };
  function exportDetails(current) {
    byId('export-dialog').dataset.format = format;
    byId('export-word').hidden = format !== 'docx';
    byId('pdf-tools').hidden = format !== 'pdf';
    const filename = uiFilename(current);
    byId('export-filename').textContent = filename.replace(/\.[^.]+$/, '') + '.' + format;
    byId('export-source').textContent = filename + (current.dirty ? ui(' · 包含未保存的编辑稿') : '');
    byId('export-extension').textContent = format.toUpperCase();
    bindUi(byId('export-start'), '导出 {0}…', format === 'docx' ? 'Word' : format.toUpperCase());
    if (format === 'docx') {
      const list = byId('word-options');
      list.replaceChildren();
      for (const field of byId('settings-export-fields').querySelectorAll('select')) {
        const key = document.createElement('dt'), value = document.createElement('dd');
        key.textContent = field.closest('label').querySelector('span').textContent;
        const saved = api().savedSetting(field.dataset.settingKey);
        value.textContent = [...field.options].find(option => option.value === saved)?.textContent ?? field.selectedOptions[0]?.textContent;
        list.append(key, value);
      }
    }
  }
  byId('export-dialog').addEventListener('keydown', event => {
    const item = event.target.closest('[data-export-format]');
    if (!item || !['ArrowRight','ArrowLeft','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...document.querySelectorAll('[data-export-format]:enabled:not([hidden])')];
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const next = event.key === 'Home' ? buttons[0] : event.key === 'End' ? buttons.at(-1) :
      buttons[(buttons.indexOf(item) + step + buttons.length) % buttons.length];
    next?.focus();
    next?.click();
  });
  function syncExportChoices(current) {
    if (!current) { byId('export-dialog').close(); return; }
    exportDetails(current);
    const slide = Boolean(current?.slidev);
    const theme = document.getElementById('export-theme');
    const themeId = current && !slide ? api().documentThemeId() : null;
    theme.hidden = !themeId;
    if (themeId) bindUi(theme, api().documentThemeMode() === 'system' ? '文档主题 · {0}（跟随系统）' : '文档主题 · {0}', api().themeLabel(themeId));
    document.querySelectorAll('[data-export-format]').forEach(item => {
      item.hidden = slide && item.dataset.exportFormat !== 'pdf';
      item.setAttribute('aria-pressed', String(item.dataset.exportFormat === format));
    });
    document.getElementById('export-slidev-note').hidden = !slide;
    pdfPreview.sync(format === 'pdf' ? current : null);
    document.getElementById('export-html-note').hidden = slide || format !== 'html';
    byId('png-options').hidden = slide || format !== 'png';
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button?.matches('.tab-group-menu')) { groupMenu(button.closest('.tab-group')); return; }
    if (button && (imageMenuSection.contains(button) || tableMenuSection.contains(button))) {
      const context = readerContext;
      closeMenu(true);
      void runReaderAction(context, button.dataset.imageAction || button.dataset.tableAction);
      return;
    }
    // The document controller may disable the clicked item before this event bubbles.
    // Consume the menu selection even in that state, so the next open doesn't toggle it closed.
    if (button && popover.contains(button)) closeMenu(Boolean(button.closest('[data-shell-menu="reading"], #document-statistics-panel, #tab-copy-path, #document-copy-path, #tab-color, #tab-create-group, #tab-move-group, #tab-group-edit')));
    if (!button || button.disabled) { if (!popover.contains(event.target)) closeMenu(); return; }
    if (button.hasAttribute('data-shell-close')) { button.closest('dialog').close(); return; }
    if (button.dataset.exportFormat) { format = button.dataset.exportFormat; syncExportChoices(api().state().document); return; }
    if (button.id === 'export-start') {
      const options = format === 'pdf' ? pdfPreview.selection() : format === 'png' ? { pngScale:Number(byId('png-scale').value) } : undefined;
      document.getElementById('export-dialog').close();
      void api().export(format, undefined, options);
      return;
    }
    if (button.dataset.readingLayout) {
      if (canAdjustReading()) void viewer.setReadingView({ layoutMode: button.dataset.readingLayout }).catch(showActionError);
      return;
    }
    if (button.dataset.shellMode) { mode(button.dataset.shellMode); return; }
    if (button.dataset.shellNav) { nav(button.dataset.shellNav); return; }
    const action = button.dataset.shellAction;
    if (action) { if (!action.endsWith('-menu')) closeMenu(); Promise.resolve(actions[action]?.(button)).catch(showActionError); return; }
    if (popover.contains(button) || !popover.contains(event.target)) closeMenu();
  });
  document.getElementById('appearance').addEventListener('change', event => { void saveAppearance(event.target.value).catch(error => { bindUi(document.getElementById('status'), "设置失败：{0}", error.message); }); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (appearance === 'system') setAppearance('system'); });
  quickQuery.addEventListener('input', () => {
    if (quickQuery.value.trimStart().startsWith('>')) setQuickScope('commands');
    else fillQuick(quickQuery.value);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab' && !popover.hidden && popover.contains(document.activeElement)) closeMenu(true);
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      const tab = event.target.closest('.document-tab');
      if (tab) { event.preventDefault(); tabMenu(tab); return; }
      const group = event.target.closest('.tab-group');
      if (group) { event.preventDefault(); groupMenu(group); return; }
      if (readerMenu(event.target)) { event.preventDefault(); return; }
    }
    if (event.key === 'Escape') {
      if (!popover.hidden) { event.preventDefault(); closeMenu(true); }
      else if (document.querySelector('dialog[open]')) return;
      else if (!sheet.hidden) closeNavigation();
      else if (inspector.classList.contains('inspector-drawer')) dismissInspector();
      else if (app.matches('.focus-mode')) {
        viewer.reflowReader(() => { app.classList.remove('focus-mode','sidebar-drawer'); sync(); });
      }
      return;
    }
    const tabs = event.target.closest('#tabs');
    if (tabs && ['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) {
      const buttons = [...tabs.querySelectorAll('.tab-open')], index = buttons.indexOf(event.target);
      if (index >= 0) {
        event.preventDefault();
        const next = event.key === 'Home' ? buttons[0] : event.key === 'End' ? buttons.at(-1) :
          buttons[(index + (event.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length];
        const id = next.closest('.document-tab').dataset.documentId;
        if (next !== buttons[index]) void api().activate(id).then(() => {
          const focused = document.activeElement;
          if (focused === document.body || focused?.closest('#tabs') || focused === reader) {
            document.getElementById(`document-tab-${id}`)?.focus();
          }
        });
      }
      return;
    }
    if (!popover.hidden && ['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
      event.preventDefault(); const buttons = [...popover.querySelectorAll('[data-shell-menu]:not([hidden]) button:not([hidden]):not(:disabled)')], current = buttons.indexOf(document.activeElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length; buttons[next]?.focus(); return;
    }
    if (document.getElementById('quick-dialog').open && ['ArrowDown','ArrowUp','Enter'].includes(event.key)) {
      const buttons = [...document.querySelectorAll('#quick-results button')], current = buttons.indexOf(document.activeElement);
      if (event.key === 'Enter' && event.target === quickQuery) {
        if (event.isComposing) return;
        event.preventDefault();
        if (quickScope === 'content') void quickContent(); else buttons[0]?.click();
      }
      else if (event.key !== 'Enter' && (event.target === quickQuery || current >= 0) && buttons.length && !event.isComposing) {
        event.preventDefault();
        const next = current < 0 ? (event.key === 'ArrowDown' ? 0 : buttons.length - 1) : (current + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length;
        buttons[next].focus();
      } return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (event.key === 'F11' && !event.altKey && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      if (!event.repeat) void actions.fullscreen().catch(showActionError);
      return;
    }
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    if (['+','=','-','0'].includes(event.key) && canAdjustReading()
        && !event.target.closest('#editor-pane,input,textarea,select,[contenteditable]')) {
      event.preventDefault();
      Promise.resolve(changeZoom(event.key === '0' ? 0 : event.key === '-' ? -1 : 1)).catch(showActionError);
      return;
    }
    const key = event.key.toLowerCase();
    const commands = { o:actions['open-file'], k:quick, b:actions.sidebar, ',':actions.settings, f:() => { if (event.shiftKey) nav('search'); } };
    if (commands[key] && (key !== 'f' || event.shiftKey)) { event.preventDefault(); commands[key](); }
  });
  window.addEventListener('resize', () => {
    closeMenu();
    document.getElementById('inspector').classList.remove('inspector-drawer');
    if (!api().state().document?.readOnly && viewer.documentMode() === 'split' && app.dataset.mode !== visibleMode('split')) viewer.reflowReader(sync);
    else sync();
  });
  document.addEventListener('desktop:changed',()=>{
    if (api().state().busy && !document.getElementById('document-statistics-panel').hidden) closeMenu();
    if (document.getElementById('export-dialog').open) syncExportChoices(api().state().document);
    if (readerContext && (!readerContextReady() || api().state().document !== readerContext.selected
        || !readerContext.element.isConnected)) closeMenu();
    if(!popover.hidden&&!popover.querySelector('[data-shell-menu="tabs"]').hidden){
      const state=api().state();
      const selected=state.tabs.find(item=>item.documentId===contextTabId);
      if(state.busy||!selected)closeMenu();
      else {
        menuButton=document.querySelector(`.document-tab[data-document-id="${contextTabId}"] .tab-open`);
        menuButton?.setAttribute('aria-expanded','true');
        document.getElementById('tab-copy-path').disabled=!selected.documentPath;
        document.getElementById('tab-close-others').disabled=state.tabs.length<=1;
      }
    }
    if (!popover.hidden && !popover.querySelector('[data-shell-menu="tab-group"]').hidden) {
      const anchor = document.querySelector(`[data-group-id="${contextGroupId}"] .tab-group-menu`);
      if (api().state().busy || !anchor) closeMenu();
      else { menuButton = anchor; menuButton.setAttribute('aria-expanded', 'true'); }
    }
    sync();
  });
  document.addEventListener('desktop:rendered',() => { if (readerContext) closeMenu(); sync(); outline(); });
  document.addEventListener('desktop:locale-changed', sync);
  document.addEventListener('desktop:reading-view', syncReading);
  window.desktop.onFullscreen(showFullscreen);
  void window.desktop.fullscreen('get').then(showFullscreen).catch(showActionError);
  const observer = new MutationObserver(sync);
  for (const id of ['status','file-status']) observer.observe(document.getElementById(id),{ childList:true,subtree:true });
  Promise.all([window.desktop.appInfo(),window.desktop.preferences('get')]).then(([info,prefs]) => {
    document.getElementById('app-version').textContent = `${info.productName} · ${info.version} · ${info.channel.toUpperCase()}`; setAppearance(prefs.appearance);
    applyOutlineWidth(prefs.outlineWidth);
    document.getElementById('live-preview').checked=prefs.livePreview;
    document.getElementById('scroll-sync').checked=prefs.scrollSync;
    api().configurePreview(prefs);
    applySourceDisplay(prefs);
    sourceLineNumbers.disabled = sourceFontSize.disabled = false;
    readingPreferences=prefs.readingFont;readingDefaults=prefs.readingFontDefaults;showFontForm(readingPreferences);
    document.getElementById('reader-font-apply').disabled=false;bindUi(document.getElementById('reader-font-status'), "可输入字体名称，或读取本机字体列表。");
    useExportDefaults(prefs.exportDefaults);
    byId('export-preferences-save').disabled = false;
  }).catch(error => { bindUi(document.getElementById('status'), "初始化失败：{0}", error.message); });
  for(const [id,key] of [['live-preview','livePreview'],['scroll-sync','scrollSync']]) document.getElementById(id).addEventListener('change',async event=>{
    const checkbox=event.target,value=checkbox.checked;checkbox.disabled=true;
    try {const prefs=await window.desktop.preferences('set',{[key]:value});api().configurePreview(prefs);}
    catch(error){checkbox.checked=!value;bindUi(document.getElementById('status'), "设置保存失败：{0}", error.message);}
    finally{checkbox.disabled=false;}
  });
  for(const id of Object.values(fontInputs))document.getElementById(id).addEventListener('input',()=>window.desktopViewer.previewReadingFont(readFontForm()));
  document.getElementById('reader-font-reset').addEventListener('click',()=>{showFontForm(readingDefaults);bindUi(document.getElementById('reader-font-status'), "已恢复推荐组合，点击“应用并保存”生效。");});
  document.getElementById('reader-font-apply').addEventListener('click',async event=>{
    const button=event.currentTarget;button.disabled=true;
    try{
      const font=readFontForm();
      if(!['latin','cjk','mono'].every(key=>font[key].length>0&&font[key].length<=100&&/^[\p{L}\p{N} ._()+-]+$/u.test(font[key])))throw Error(ui("请输入有效的本机字体名称。"));
      if(!Number.isInteger(font.size)||font.size<12||font.size>28)throw Error(ui("正文字号应为 12–28 之间的整数。"));
      if(!Number.isFinite(font.lineHeight)||font.lineHeight<1.3||font.lineHeight>2.4)throw Error(ui("正文行高应在 1.3–2.4 之间。"));
      const prefs=await window.desktop.preferences('set',{readingFont:font});
      await window.desktopViewer.configureReadingFont(prefs.readingFont);readingPreferences=prefs.readingFont;
      bindUi(document.getElementById('reader-font-status'), "阅读字体已保存；本机未安装的字体将使用系统后备字体。");
    }catch(error){bindUi(document.getElementById('reader-font-status'), "未应用：{0}", error.message);}
    finally{button.disabled=false;}
  });
  document.getElementById('reader-font-load').addEventListener('click',async event=>{
    const button=event.currentTarget;button.disabled=true;
    try{
      if(typeof window.queryLocalFonts!=='function')throw Error(ui("当前系统无法列出字体，可直接输入已安装的字体名称。"));
      const fonts=await window.queryLocalFonts(),families=[...new Set(fonts.map(font=>font.family))].filter(name=>name.length<=100&&/^[\p{L}\p{N} ._()+-]+$/u.test(name)).sort((a,b)=>a.localeCompare(b));
      const list=document.getElementById('reader-font-families');list.replaceChildren();
      for(const family of families){const option=document.createElement('option');option.value=family;list.append(option);}
      bindUi(document.getElementById('reader-font-status'), "已读取 {0} 个本机字体，可在输入框中搜索选择。", families.length);
    }catch(error){document.getElementById('reader-font-status').textContent=error.message;}
    finally{button.disabled=false;}
  });
  window.desktopShell = { openHtmlConversion:actions['html-conversion'], dialog, sync, mode, nav, closeMenu, closeNavigation, showAnnotations:() => showInspector('annotations', false) };
  sync();
})();
