import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { documentMenu, launchDesktop, openFile } from './ui-helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(new URL('../package.json', import.meta.url));
const registry = require(path.join(root, 'src/themes/registry.json'));

test('document theme trial is local, follows the latest choice, and exports the applied theme', { timeout: 150000 }, async () => {
  const executable = process.env.MV_DESKTOP_EXECUTABLE;
  const artifacts = path.join(root, 'test-results/desktop', executable ? 'packaged' : 'development', 'document-themes');
  await fs.mkdir(artifacts, { recursive: true });
  const folder = await fs.mkdtemp(path.join(artifacts, 'run-'));
  const source = path.join(folder, 'Theme sample.md');
  const markdown = '# Theme sample\n\n' + Array.from({ length: 24 }, (_, index) =>
    '## Section ' + (index + 1) + '\n\n中英混排与主题验证。A paragraph in the current document.\n\n').join('')
    + '```mermaid\ngraph LR\n A[Start] --> B[Finish]\n```\n';
  await fs.writeFile(source, markdown);
  const app = await launchDesktop({
    executablePath: executable || require('electron'),
    args: ['--user-data-dir=' + path.join(folder, 'profile'), ...(executable ? [] : [path.join(root, 'dist/desktop/app')])],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined }, timeout: 60000,
  });
  try {
    const page = await app.firstWindow();
    await page.waitForFunction(() => window.desktopShell && !document.getElementById('open').disabled);
    await app.evaluate(({ BrowserWindow, dialog }, source) => {
      const viewer = BrowserWindow.getAllWindows().find(window => window.webContents.getURL().endsWith('/index.html'));
      viewer.setContentSize(1280, 840);
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [source] });
    }, source);
    await openFile(page);
    await page.waitForFunction(() => !document.getElementById('document-theme-open').disabled);
    const shell = await page.locator('#app-header').evaluate(element => getComputedStyle(element).backgroundColor);
    const storedTheme = () => page.evaluate(() => window.platform.settings.get('themeId'));
    const shownTheme = id => page.waitForFunction(id => window.desktopApp.documentThemeId() === id &&
      !document.getElementById('document-theme-status').textContent.includes('正在加载'), id);
    const sourceLine = () => page.evaluate(() => window.desktopViewer.sourceLine());
    const choice = id => page.locator('.theme-choice[data-theme-id="' + id + '"]').first();

    await page.locator('#reader').evaluate(reader => { reader.scrollTop = 760; });
    const anchor = await sourceLine();
    assert.ok(anchor > 10);
    await page.click('#document-theme-open');
    assert.deepEqual(await page.locator('.theme-choice').evaluateAll(items =>
      [...new Set(items.map(item => item.dataset.themeId))].sort()), registry.themes.map(theme => theme.id).sort());
    await page.fill('#document-theme-query', '不匹配的主题');
    assert.match(await page.locator('#document-theme-list').innerText(), /没有匹配/);
    await page.fill('#document-theme-query', 'midnight');
    assert.equal(await page.locator('.theme-choice').count(), 1);
    await page.fill('#document-theme-query', '');

    await page.evaluate(() => {
      const viewer = window.desktopViewer, prepare = viewer.prepareTheme;
      viewer.prepareTheme = async id => {
        if (id === 'technical') await new Promise(resolve => { window.releaseSlowTheme = resolve; });
        if (id === 'business') throw Error('theme asset unavailable');
        const result = await prepare(id);
        if (id === 'technical') window.slowThemePrepared = true;
        return result;
      };
    });
    await choice('technical').click();
    await page.waitForFunction(() => Boolean(window.releaseSlowTheme));
    assert.equal(await page.locator('#document-theme-apply').isDisabled(), true);
    await choice('midnight').click();
    await shownTheme('midnight');
    await page.evaluate(() => window.releaseSlowTheme());
    await page.waitForFunction(() => window.slowThemePrepared === true);
    assert.equal(await page.evaluate(() => window.desktopApp.documentThemeId()), 'midnight');
    await choice('business').click();
    await page.waitForFunction(() => document.getElementById('document-theme-status').textContent.includes('theme asset unavailable'));
    assert.equal(await page.evaluate(() => window.desktopApp.documentThemeId()), 'midnight');
    assert.equal(await storedTheme(), 'default');
    assert.equal(await page.locator('#export-open').isDisabled(), true);
    assert.equal(await page.locator('#app-header').evaluate(element => getComputedStyle(element).backgroundColor), shell);
    assert.ok(Math.abs(await sourceLine() - anchor) < 2);
    await page.keyboard.press('Escape');
    await page.locator('#document-theme-dialog').waitFor({ state: 'hidden' });
    await shownTheme('default');
    assert.ok(Math.abs(await sourceLine() - anchor) < 2);

    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows().find(window => window.webContents.getURL().endsWith('/index.html')).setContentSize(960, 640);
    });
    await page.locator('#document-theme-open').waitFor({ state: 'hidden' });
    await documentMenu(page, '#document-theme-menu');
    await choice('midnight').click();
    await shownTheme('midnight');
    const color = await choice('midnight').locator('.theme-swatch').evaluate(element => getComputedStyle(element).backgroundColor);
    assert.equal(color, 'rgb(11, 15, 25)');
    await page.screenshot({ path: path.join(folder, 'theme-preview-960.png'), scale: 'css' });
    await page.click('#document-theme-apply');
    await page.locator('#document-theme-dialog').waitFor({ state: 'hidden' });
    assert.equal(await storedTheme(), 'midnight');

    await page.click('#export-open');
    assert.match(await page.locator('#export-theme').textContent(), /深夜蓝/);
    await page.keyboard.press('Escape');
    const previewId = await page.evaluate(async () => {
      const { documentId, documentVersion } = window.desktopApp.state().document;
      const preview = await window.desktop.exportDocument({ format: 'pdf', documentId, documentVersion,
        previewRequest: crypto.randomUUID(), themeId: 'midnight' });
      return preview.id;
    });

    const destination = path.join(folder, 'theme-snapshot.html');
    await app.evaluate(({ dialog }) => {
      dialog.showSaveDialog = () => new Promise(resolve => { globalThis.finishThemeExport = resolve; });
    });
    await page.click('#export-open');
    await page.click('#html');
    await page.click('#export-start');
    await page.waitForFunction(() => window.desktopApp.state().exporting);
    await documentMenu(page, '#document-theme-menu');
    await choice('default').click();
    await shownTheme('default');
    await page.click('#document-theme-apply');
    await page.locator('#document-theme-dialog').waitFor({ state: 'hidden' });
    assert.equal(await storedTheme(), 'default');
    await app.evaluate((_electron, filePath) => {
      globalThis.finishThemeExport({ canceled: false, filePath });
      delete globalThis.finishThemeExport;
    }, destination);
    await page.waitForFunction(() => window.desktopApp.state().task?.state === 'complete');
    assert.match(await fs.readFile(destination, 'utf8'), /#0b0f19/i);

    const error = await page.evaluate(async previewId => {
      const { documentId, documentVersion } = window.desktopApp.state().document;
      try { await window.desktop.exportDocument({ format: 'pdf', documentId, documentVersion, previewId, themeId: 'default' }); }
      catch (error) { return error.message; }
    }, previewId);
    assert.match(error, /主题或排版已变化|theme or layout changed/i);
    await page.evaluate(() => window.platform.settings.set('themeId', 'retired-theme'));
    await documentMenu(page, '#reload-file');
    await page.waitForFunction(() => document.getElementById('status').textContent.includes('原文档主题不可用'));
    assert.equal(await page.evaluate(() => window.desktopApp.documentThemeId()), 'default');
    assert.equal(await storedTheme(), 'retired-theme');

    await app.evaluate(({ nativeTheme }) => { nativeTheme.themeSource = 'light'; });
    await documentMenu(page, '#document-theme-menu');
    await page.selectOption('#document-theme-mode', 'system');
    await shownTheme('vscode');
    await page.click('#document-theme-dark');
    await shownTheme('vscode-dark');
    await choice('midnight').click();
    await shownTheme('midnight');
    await page.click('#document-theme-apply');
    await page.locator('#document-theme-dialog').waitFor({ state: 'hidden' });
    await shownTheme('vscode');
    const savedPair = await page.evaluate(() => window.platform.settings.getAll());
    assert.equal(savedPair.documentThemeMode, 'system');
    assert.equal(savedPair.lightThemeId, 'vscode');
    assert.equal(savedPair.darkThemeId, 'midnight');
    await app.evaluate(({ nativeTheme }) => { nativeTheme.themeSource = 'dark'; });
    await shownTheme('midnight');
    await page.click('#export-open');
    assert.match(await page.locator('#export-theme').textContent(), /深夜蓝.*跟随系统/);
    await page.keyboard.press('Escape');
    await app.evaluate(({ nativeTheme }) => { nativeTheme.themeSource = 'light'; });
    await shownTheme('vscode');
    assert.equal(await page.locator('#app-header').evaluate(element => getComputedStyle(element).backgroundColor), shell);
    assert.equal(await fs.readFile(source, 'utf8'), markdown);
  } finally { await app.close(); }
});
