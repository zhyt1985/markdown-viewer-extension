import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { closeDialogs, launchDesktop, openFile, openSettings } from './ui-helpers.js';

const require = createRequire(new URL('../package.json', import.meta.url));
const root = fileURLToPath(new URL('../../', import.meta.url));
const executable = process.env.MV_DESKTOP_EXECUTABLE;
const ready = page => page.waitForFunction(() => !!window.desktopApp && !window.desktopApp.state().busy);

async function launch(profile) {
  const app = await launchDesktop({ executablePath:executable || require('electron'),
    args:[`--user-data-dir=${profile}`, ...(executable ? [] : [path.join(root,'dist/desktop/app')])],
    env:{ ...process.env, ELECTRON_RUN_AS_NODE:undefined }, timeout:30000 });
  const page = await app.firstWindow();
  page.setDefaultTimeout(9000);
  await ready(page);
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response:1 }); });
  return { app, page };
}

async function chooseFiles(app, files) {
  await app.evaluate(({ dialog }, files) => {
    dialog.showOpenDialog = async () => ({ canceled:!files.length, filePaths:files });
  }, files);
}
async function gracefulClose(app) {
  const exited = app.waitForEvent('close');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(win => win.webContents.getURL().endsWith('/index.html')).close());
  await exited;
}

test('desktop backup review and restart restore owned data while preserving source, cache and previous drafts', { timeout:90000 }, async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'documd-backup-ui-'));
  const profile = path.join(folder,'profile');
  const source = path.join(folder,'source.md');
  const archive = path.join(folder,'saved.documd-backup');
  await fs.writeFile(source,'# Disk original\n');
  let { app, page } = await launch(profile);
  try {
    await chooseFiles(app,[source]);
    await openFile(page);
    await page.locator('#markdown-content h1').waitFor();
    await page.click('[data-shell-mode="source"]');
    await page.fill('#markdown-editor','# Draft inside backup');
    await page.evaluate(() => window.desktop.preferences('set',{ appearance:'dark' }));
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled:false, filePath });
    }, archive);
    await openSettings(page);
    await app.evaluate(({ shell }) => {
      shell.openPath = async directory => { globalThis.backupFolderOpened = directory; return ''; };
    });
    await page.click('#profile-backup-location');
    await page.locator('#profile-backup-location:enabled').waitFor();
    assert.equal(await app.evaluate(() => globalThis.backupFolderOpened), await fs.realpath(profile));
    await page.click('#profile-backup-save');
    await page.waitForFunction(() => document.getElementById('profile-backup-status').textContent.includes('备份已保存'));
    const savedBytes = await fs.readFile(archive);
    await closeDialogs(page);
    await page.fill('#markdown-editor','# Draft before restore');
    await page.evaluate(() => window.desktop.preferences('set',{ appearance:'light' }));
    await fs.mkdir(path.join(profile,'cache'),{ recursive:true });
    await fs.writeFile(path.join(profile,'cache','marker'),'keep me');
    const invalid = path.join(folder,'invalid.documd-backup');
    const malformed = JSON.parse(savedBytes);
    malformed.files['../source.md'] = Object.values(malformed.files)[0];
    await fs.writeFile(invalid,JSON.stringify(malformed));
    await chooseFiles(app,[invalid]);
    await openSettings(page);
    await page.click('#profile-backup-open');
    await page.waitForFunction(() => document.getElementById('profile-backup-status').textContent.includes('Invalid backup entry'));
    assert.equal(await page.locator('#profile-restore-dialog').isVisible(),false);

    await chooseFiles(app,[archive]);
    await page.click('#profile-backup-open');
    await page.locator('#profile-restore-dialog').waitFor();
    assert.match(await page.locator('#profile-restore-details').innerText(),/草稿\s+1/);
    await page.keyboard.press('Escape');
    await page.locator('#profile-restore-dialog').waitFor({ state:'hidden' });
    assert.equal(await page.evaluate(() => window.desktopCodeEditor.getText()), '# Draft before restore');
    await assert.rejects(fs.access(path.join(profile,'pending-profile-restore.json')), { code:'ENOENT' });
    await openSettings(page);
    await page.click('#profile-backup-open');
    await page.locator('#profile-restore-dialog').waitFor().catch(async error => {
      const status = await page.locator('#profile-backup-status').textContent();
      throw Error(`${error.message}\nBackup status: ${status}`);
    });
    // Run the real exit path without spawning a second instance outside this test harness.
    await app.evaluate(({ app }) => { app.relaunch = () => {}; });
    const exited = app.waitForEvent('close');
    await page.click('#profile-restore-confirm', { noWaitAfter:true });
    await exited;
    ({ app, page } = await launch(profile));
    assert.match(await page.locator('#session-status').innerText(),/已恢复备份/);
    assert.equal((await page.evaluate(() => window.desktop.preferences('get'))).appearance,'dark');
    assert.equal(await page.evaluate(() => window.desktopCodeEditor.getText()),'# Draft inside backup');
    assert.equal(await fs.readFile(source,'utf8'),'# Disk original\n');
    assert.equal(await fs.readFile(path.join(profile,'cache','marker'),'utf8'),'keep me');
    assert.deepEqual(await fs.readFile(archive),savedBytes);
    const safety = (await fs.readdir(profile)).filter(file => file.startsWith('before-restore-'));
    assert.equal(safety.length,1);
    const previous = JSON.parse(await fs.readFile(path.join(profile,safety[0]),'utf8'));
    const priorDraft = Object.entries(previous.files).find(([name]) => name.startsWith('drafts/'))[1];
    assert.equal(JSON.parse(Buffer.from(priorDraft,'base64')).markdown,'# Draft before restore');
    await assert.rejects(fs.access(path.join(profile,'pending-profile-restore.json')), { code:'ENOENT' });
  } finally { await app?.close(); }
});

test('desktop re-locates one missing session file without losing unrelated tabs or reopening the file drawer', { timeout:60000 }, async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'documd-session-ui-'));
  const profile = path.join(folder,'profile');
  const files = ['remaining.md','one.md','two.md'].map(name => path.join(folder,name));
  await Promise.all(files.map((file,i) => fs.writeFile(file,`# Document ${i}\n`)));
  const replacement = path.join(folder,'one moved.md');
  let { app, page } = await launch(profile);
  try {
    await chooseFiles(app,files);
    await openFile(page);
    await page.waitForFunction(() => window.desktopApp.state().tabs.length === 3);
    await ready(page);
    await gracefulClose(app);
    await fs.rename(files[1],replacement);
    await fs.unlink(files[2]);
    ({ app, page } = await launch(profile));
    assert.equal(await page.locator('.document-tab').count(),1);
    await page.click('#session-recovery-open');
    const rows = page.locator('#session-recovery-rows li');
    assert.equal(await rows.count(),2);
    const item = rows.filter({ hasText:'one.md' }).locator('button').first();
    await chooseFiles(app,[]);
    await item.click();
    await ready(page);
    assert.equal(await rows.count(),2);
    await chooseFiles(app,[replacement]);
    await item.click();
    await page.waitForFunction(() => document.querySelectorAll('#session-recovery-rows li').length === 1);
    assert.match(await rows.innerText(),/two.md/);
    await closeDialogs(page);
    assert.equal(await page.locator('#navigation-sheet').isVisible(),false);
    assert.equal(await page.locator('.document-tab').count(),2);
    assert.equal(await page.locator('#markdown-content h1').innerText(),'Document 1');
    await gracefulClose(app);
    ({ app, page } = await launch(profile));
    await page.click('#session-recovery-open');
    const restoredRows = page.locator('#session-recovery-rows li');
    assert.match(await restoredRows.innerText(),/two.md/);
    await restoredRows.locator('button').last().click();
    await restoredRows.first().waitFor({ state:'detached' });
    assert.equal(await page.locator('.document-tab').count(),2);
  } finally { await app?.close(); }
});
