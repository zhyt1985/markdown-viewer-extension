import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import { evalJs, launchExtensionContext, POST_OPEN_DOCUMENT_JS, VIEWER_EMBED_READY_JS, waitFor } from '../../helpers/extension-e2e.ts';

test('Chromium shares persisted theme pairs between popup and reader without saving trials', {
  timeout: 90000,
  skip: process.env.MV_SKIP_EXT_TESTS === '1',
}, async () => {
  const harness = await launchExtensionContext('documd-theme-pair-');
  try {
    const { context, extensionId } = harness;
    const popup = await context.newPage();
    await popup.goto('chrome-extension://' + extensionId + '/ui/popup/popup.html');
    await evalJs(popup, "() => chrome.storage.local.set({ selectedTheme: 'technical', markdownViewerSettings: { firstLineIndent: 3 } })");
    const reader = await context.newPage();
    await reader.emulateMedia({ colorScheme: 'light' });
    await reader.goto('chrome-extension://' + extensionId + '/ui/workspace/viewer-embed.html');
    await waitFor(reader, VIEWER_EMBED_READY_JS);
    await evalJs(reader, POST_OPEN_DOCUMENT_JS, {
      type: 'OPEN_DOCUMENT',
      content: '# Theme sample\n\nA preview with **styled text**.',
      filename: 'theme-sample.md',
      fileDir: '',
    });
    await reader.locator('#markdown-content h1').waitFor();
    const themeButton = reader.locator('#document-theme-btn');
    await themeButton.waitFor();
    await themeButton.click();
    const dialog = reader.locator('#browser-document-theme-dialog');
    const field = (root: typeof dialog, key: string) => root.locator('[data-document-theme-field="' + key + '"]');
    assert.equal(await field(dialog, 'themeId').inputValue(), 'technical');
    await field(dialog, 'themeId').selectOption('midnight');
    await waitFor(reader, "() => document.documentElement.classList.contains('dark')");
    assert.deepEqual(await evalJs(popup, "() => chrome.storage.local.get('markdownViewerSettings')"), {
      markdownViewerSettings: { firstLineIndent: 3 },
    });
    await reader.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await waitFor(reader, "() => document.documentElement.classList.contains('light')");

    await popup.click('[data-tab="theme"]');
    const popupControls = popup.locator('#document-theme-controls');
    await field(popupControls, 'documentThemeMode').selectOption('system');
    await waitFor(popup, "async () => (await chrome.storage.local.get('markdownViewerSettings')).markdownViewerSettings.documentThemeMode === 'system'");
    await field(popupControls, 'darkThemeId').selectOption('midnight');
    await waitFor(popup, "async () => (await chrome.storage.local.get('markdownViewerSettings')).markdownViewerSettings.darkThemeId === 'midnight'");
    await reader.emulateMedia({ colorScheme: 'dark' });
    await waitFor(reader, "() => document.getElementById('theme-dynamic-style')?.textContent.includes('#0b0f19')");
    assert.deepEqual(await evalJs(popup, "async () => (await chrome.storage.local.get('markdownViewerSettings')).markdownViewerSettings"), {
      firstLineIndent: 3, themeId: 'technical', documentThemeMode: 'system', lightThemeId: 'vscode', darkThemeId: 'midnight',
    });
    await evalJs(reader, `() => {
      const send = chrome.runtime.sendMessage.bind(chrome.runtime);
      chrome.runtime.sendMessage = (message, ...args) => {
        if (message?.type !== 'REQUEST_DOWNLOADS_PERMISSION') return send(message, ...args);
        return new Promise(resolve => { window.finishThemeExportPermission = () => resolve({ granted: false }); });
      };
      window.platform.file.download = async blob => {
        window.exportedThemeDocx = Array.from(new Uint8Array(await blob.arrayBuffer()));
      };
    }`);
    await reader.click('#download-btn');
    assert.match(await reader.locator('.mv-action-menu').innerText(), /Midnight|深夜蓝/);
    await reader.keyboard.press('Escape');
    await reader.click('#export-details-btn');
    assert.match(await reader.locator('#reader-export section').innerText(), /Midnight|深夜蓝/);
    await reader.locator('#reader-export input[value="Word"]').check();
    await reader.locator('#reader-export footer button:last-child').click();
    await waitFor(reader, "() => Boolean(window.finishThemeExportPermission)");
    await reader.emulateMedia({ colorScheme: 'light' });
    await evalJs(reader, "() => window.finishThemeExportPermission()");
    await waitFor(reader, "() => Boolean(window.exportedThemeDocx)");
    const bytes = await evalJs<number[]>(reader, "() => window.exportedThemeDocx");
    const document = unzipSync(Uint8Array.from(bytes));
    assert.match(strFromU8(document['word/document.xml']), /w:background[^>]*0b0f19/i);
    await waitFor(reader, "() => document.documentElement.classList.contains('light')");
    await themeButton.click();
    assert.equal(await field(dialog, 'documentThemeMode').inputValue(), 'system');
    assert.equal(await field(dialog, 'darkThemeId').inputValue(), 'midnight');
    await field(dialog, 'documentThemeMode').selectOption('fixed');
    await field(dialog, 'themeId').selectOption('business');
    await dialog.locator('footer button').last().click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await evalJs(popup, "async () => (await chrome.storage.local.get('markdownViewerSettings')).markdownViewerSettings.themeId"), 'business');
    assert.equal(await evalJs(popup, "async () => (await chrome.storage.local.get('markdownViewerSettings')).markdownViewerSettings.documentThemeMode"), 'fixed');
    await reader.emulateMedia({ colorScheme: 'light' });
    await waitFor(reader, "() => document.documentElement.classList.contains('light')");

    // A screen preference must not be serialized into HTML, even on retry.
    await reader.click('#reader-more');
    await reader.click('#reader-typography summary');
    await reader.click('#reader-desktop-preset');
    assert.equal(await reader.locator('#reader-size').inputValue(), '16px');
    assert.equal(await reader.locator('#reader-leading').inputValue(), '1.8');
    await reader.selectOption('#reader-size', '22px');
    await reader.selectOption('#reader-leading', '1.9');
    assert.equal(await reader.locator('#markdown-content p').first().evaluate(node => getComputedStyle(node).fontSize), '22px');
    await reader.keyboard.press('Escape');
    await evalJs(reader, `() => {
      chrome.runtime.sendMessage = async () => ({ granted: false });
      window.platform.file.download = async () => { throw new Error('Download unavailable'); };
    }`);
    await reader.click('#export-details-btn');
    await reader.locator('#reader-export input[value="HTML"]').check();
    await reader.click('#reader-export footer button:last-child');
    await reader.locator('#reader-export-result[role=alert]').waitFor();
    await evalJs(reader, `() => {
      window.platform.file.download = async blob => { window.savedHtml = await blob.text(); };
    }`);
    await reader.click('#reader-export-result button:first-of-type');
    assert.equal(await reader.locator('#reader-export input:checked').inputValue(), 'HTML');
    await reader.click('#reader-export footer button:last-child');
    await waitFor(reader, '() => Boolean(window.savedHtml)');
    const html = await evalJs<string>(reader, '() => window.savedHtml');
    assert.match(html, /Theme sample/);
    assert.doesNotMatch(html, /reader-custom-size|--reader-size:\s*22px/);
  } finally {
    await harness.close();
  }
});
