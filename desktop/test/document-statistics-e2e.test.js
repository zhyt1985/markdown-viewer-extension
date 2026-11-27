import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { launchDesktop, openFile, openSettings, closeDialogs } from './ui-helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(new URL('../package.json', import.meta.url));

test('document statistics follow the active draft in reading, split and source modes', { timeout: 90000 }, async () => {
  const artifacts = path.join(root, 'test-results/desktop', process.env.MV_DESKTOP_EXECUTABLE ? 'packaged' : 'development', 'statistics');
  await fs.mkdir(artifacts, { recursive: true });
  const folder = await fs.mkdtemp(path.join(artifacts, 'run-'));
  const first = path.join(folder, 'first.md');
  const empty = path.join(folder, 'empty.md');
  const html = path.join(folder, 'standalone.html');
  const original = '## 中文 Markdown 2.0\r\n\r\n正文。&amp;\r\n';
  await Promise.all([fs.writeFile(first, original), fs.writeFile(empty, ''), fs.writeFile(html, '<p>Standalone</p>')]);
  const packaged = process.env.MV_DESKTOP_EXECUTABLE;
  const app = await launchDesktop({
    executablePath: packaged || require('electron'),
    args: [`--user-data-dir=${path.join(folder, 'profile')}`, ...(packaged ? [] : [path.join(root, 'dist/desktop/app')])],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined }, timeout: 60000,
  });
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 2 }); });
    const ready = () => page.waitForFunction(() => Boolean(window.desktopShell) && !document.getElementById('open').disabled);
    const statistics = page.locator('#document-statistics-open');
    const panel = page.locator('#document-statistics-panel');
    const pick = async file => {
      await app.evaluate(({ dialog }, filePath) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] });
      }, file);
      await openFile(page);
      await ready();
    };
    const expectCounts = async (words, lines) => {
      try {
        await page.waitForFunction(([wordCount, lineCount]) =>
          document.getElementById('document-statistics-words').textContent === String(wordCount)
            && document.getElementById('document-statistics-lines').textContent === String(lineCount), [words, lines], { timeout: 6000 });
      } catch {
        const received = await page.locator('#document-statistics-summary').textContent();
        assert.fail(`Expected ${words} words and ${lines} lines, got ${received}`);
      }
    };

    await ready();
    assert.ok(await statistics.isHidden());
    await pick(first);
    await expectCounts(6, 4);
    await statistics.click();
    assert.ok(await panel.isVisible());
    const [popup, button] = await Promise.all([panel.boundingBox(), statistics.boundingBox()]);
    assert.ok(popup.y + popup.height <= button.y);
    await page.keyboard.press('Escape');
    assert.ok(await panel.isHidden());
    assert.ok(await statistics.evaluate(node => node === document.activeElement));

    await openSettings(page);
    await page.uncheck('#live-preview');
    await page.waitForFunction(() => !window.desktopApp.state().preview.live);
    await closeDialogs(page);
    await page.locator('[data-shell-mode="split"]').click();
    await expectCounts(6, 4);
    await page.locator('[data-shell-mode="source"]').click();
    await page.locator('#markdown-editor').fill('# 草稿\n\nHello 42\n\n');
    assert.equal(await page.locator('#document-statistics-lines').textContent(), '5');
    await expectCounts(4, 5);
    assert.equal(await fs.readFile(first, 'utf8'), original);

    await pick(empty);
    await expectCounts(0, 1);
    await page.locator('.tab-open',{hasText:'first.md'}).click();
    await ready();
    await expectCounts(4, 5);
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows().find(window => window.webContents.getURL().endsWith('/index.html')).setContentSize(980, 700);
    });
    await page.locator('#document-statistics-compact').waitFor();
    assert.ok(await page.locator('#document-statistics-summary').isHidden());
    await statistics.click();
    assert.ok(await panel.isVisible());
    await panel.getByRole('button', { name:'关闭文档统计' }).click();
    assert.ok(await panel.isHidden());

    await pick(html);
    assert.ok(await statistics.isHidden());
  } finally {
    await app.close();
  }
});
