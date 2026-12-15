import type { ExportMenuOptions } from '../../../../src/ui/export-menu';

// Keep the quick menu and detail view on the same document and export pipeline.
export function installExportDialog(quick: HTMLButtonElement, source: () => string, actions: ExportMenuOptions): void {
  const trigger = document.querySelector<HTMLButtonElement>('#export-details-btn');
  if (!trigger) return;
  const syncDisabled = () => { trigger.disabled = quick.disabled; };
  new MutationObserver(syncDisabled).observe(quick, { attributes: true, attributeFilter: ['disabled'] });
  syncDisabled();
  trigger.onclick = () => {
    if (quick.disabled || document.getElementById('reader-export')) return;
    document.getElementById('reader-export-result')?.remove();
    const chinese = document.documentElement.lang.startsWith('zh');
    const label = (zh: string, en: string) => chinese ? zh : en;
    const dialog = document.createElement('dialog');
    dialog.id = 'reader-export';
    dialog.setAttribute('aria-labelledby', 'reader-export-title');
    dialog.setAttribute('aria-describedby', 'reader-export-file');
    const title = document.createElement('h2');
    title.id = 'reader-export-title';
    title.textContent = label('导出文档', 'Export document');
    const file = document.createElement('p');
    file.id = 'reader-export-file';
    file.textContent = source();
    const formats = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = label('导出格式', 'Format');
    formats.append(legend);
    const detail = document.createElement('section');
    detail.setAttribute('aria-live', 'polite');
    const theme = document.createElement('strong');
    theme.textContent = label('当前主题 · ', 'Current theme · ') + actions.getThemeLabel?.();
    const hint = document.createElement('p');
    detail.append(theme, hint);
    const footer = document.createElement('footer');
    const save = document.createElement('button');
    save.textContent = label('保存源文件', 'Save source');
    const cancel = document.createElement('button');
    cancel.textContent = label('取消', 'Cancel');
    cancel.onclick = () => dialog.close();
    const run = document.createElement('button');
    footer.append(save, cancel, run);
    const blocked = actions.getPrintDisabledTitle?.();
    const choices = [
      ['PDF', label('浏览器打印', 'Browser print'), blocked || label('在 Chrome 打印窗口中选择「另存为 PDF」，并设置纸张、边距和背景图形。', 'Choose “Save as PDF” in Chrome’s print dialog and set paper size, margins and background graphics.'), actions.onPrint],
      ['Word', '.docx', label('生成可编辑的 Word 文档。字体、图表与分页效果可能因阅读软件而异。', 'Create an editable Word document. Font, chart and page layout may vary by application.'), actions.onExportDocx],
      ['HTML', '.html', label('将当前渲染结果与文档样式导出为网页，可在浏览器中打开。', 'Export the rendered document with its styles for viewing in a browser.'), actions.onExportHtml],
      ['EPUB', '.epub', label('生成可重排的电子书。阅读器可以调整字体、字号和分页。', 'Create a reflowable book. Reading apps can adjust fonts, size and pagination.'), actions.onExportEpub],
    ] as const;
    let action: typeof actions.onPrint;
    for (const [format, extension, description, command] of choices) {
      if (!command) continue;
      const tile = document.createElement('label');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'export-format';
      radio.value = format;
      const note = document.createElement('small');
      note.textContent = extension;
      tile.append(radio, format, note);
      formats.append(tile);
      radio.onchange = () => {
        hint.textContent = description;
        run.disabled = format === 'PDF' && Boolean(blocked);
        run.textContent = format === 'PDF' ? label('打开打印…', 'Print…') : label('导出 ', 'Export ') + format;
        action = command;
      };
      if (!action) {
        radio.autofocus = true;
        radio.checked = true;
        radio.dispatchEvent(new Event('change'));
      }
    }
    const finish = (command: typeof action) => {
      if (!dialog.open || quick.disabled) return;
      dialog.close();
      void command?.();
    };
    save.onclick = () => finish(actions.onSaveFile);
    run.onclick = () => finish(action);
    dialog.append(title, file, formats, detail, footer);
    document.body.append(dialog);
    const changes = new MutationObserver(() => dialog.close());
    changes.observe(document.documentElement, {
      attributes: true, attributeFilter: ['data-viewer-filename', 'data-viewer-file-path', 'data-viewer-workspace-file-path'],
    });
    dialog.onclose = () => {
      changes.disconnect();
      dialog.remove();
      trigger.setAttribute('aria-expanded', 'false');
      if (document.activeElement === document.body && !trigger.disabled && trigger.getClientRects().length) {
        trigger.focus({ preventScroll:true });
      }
    };
    trigger.setAttribute('aria-expanded', 'true');
    dialog.showModal();
  };
}

// Capture identity before the permission prompt. A completed download belongs
// to the original file even if the workspace has moved to another tab.
export function exportReporter(format: string, filename: string) {
  const root = document.documentElement;
  const path = root.dataset.viewerWorkspaceFilePath;
  const file = root.dataset.viewerFilename;
  const sameFile = () => root.dataset.viewerWorkspaceFilePath === path && root.dataset.viewerFilename === file;
  return (error?: string) => {
    const trigger = document.getElementById('export-details-btn');
    if (!trigger) { if (error) alert(error); return; }
    document.getElementById('reader-export-result')?.remove();
    const notice = document.createElement('aside');
    notice.id = 'reader-export-result';
    notice.setAttribute('role', error ? 'alert' : 'status');
    const zh = root.lang.startsWith('zh');
    const heading = document.createElement('strong');
    heading.textContent = format + (error ? (zh ? ' 导出失败' : ' export failed') : (zh ? ' 已交由浏览器下载' : ' sent to browser downloads'));
    const detail = document.createElement('p');
    detail.textContent = filename + (error ? '\n' + error : '');
    notice.append(heading, detail);
    if (error && sameFile()) {
      const retry = document.createElement('button');
      retry.textContent = zh ? '重新导出…' : 'Export again…';
      retry.onclick = () => {
        notice.remove();
        if (!sameFile()) return;
        trigger.focus();
        trigger.click();
        document.querySelector<HTMLInputElement>('#reader-export input[value="' + format + '"]')?.click();
      };
      notice.append(retry);
    }
    const close = document.createElement('button');
    close.textContent = zh ? '关闭' : 'Close';
    close.onclick = () => { notice.remove(); trigger.focus(); };
    notice.append(close);
    document.body.append(notice);
    if (!error) setTimeout(() => { if (!notice.matches(':focus-within')) notice.remove(); }, 4500);
  };
}
