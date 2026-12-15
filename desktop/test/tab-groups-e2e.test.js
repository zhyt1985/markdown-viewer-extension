import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { launchDesktop, openFile } from './ui-helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(new URL('../package.json', import.meta.url));

test('tab colors and groups work across navigation, closing and a desktop restart', { timeout: 120000 }, async () => {
  const packaged = process.env.MV_DESKTOP_EXECUTABLE;
  const artifacts = path.join(root, 'test-results/desktop', packaged ? 'packaged' : 'development', 'tab-groups');
  await fs.mkdir(artifacts, { recursive: true });
  const folder = await fs.mkdtemp(path.join(artifacts, 'group-'));
  const profile = path.join(folder, 'profile');
  const filenames = Array.from({ length: 21 }, (_, index) => `Doc-${String(index + 1).padStart(2, '0')}.md`);
  const files = filenames.map(name => path.join(folder, name));
  await Promise.all(files.map((file, index) => fs.writeFile(file, `# ${filenames[index]}\n`)));
  const launch = () => launchDesktop({ executablePath: packaged || require('electron'),
    args: [`--user-data-dir=${profile}`, ...(packaged ? [] : [path.join(root, 'dist/desktop/app')])],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined } });
  let app = await launch();
  let page = await app.firstWindow();
  const ready = () => page.waitForFunction(() => Boolean(window.desktopShell) && !window.desktopApp.state().busy);
  const tab = number => page.locator('.tab-open').filter({ hasText: filenames[number - 1] });
  const group = name => page.locator('.tab-group').filter({ has: page.getByText(name, { exact: true }) });
  const layout = () => page.evaluate(() => window.desktopApp.state().tabs.map(({ filename, group, color }) => ({ filename, group, color })));
  const tabMenu = async (number, command) => {
    await tab(number).click({ button: 'right' });
    await page.locator(`#${command}`).click();
  };
  const groupMenu = async (name, command) => {
    await group(name).locator('.tab-group-menu').click();
    await page.locator(`#${command}`).click();
  };
  const picker = selection => app.evaluate(({ dialog }, filePaths) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths });
  }, selection);
  const submit = async () => {
    await page.locator('#tab-layout-form [type=submit]').click();
    await page.locator('#tab-layout-dialog').waitFor({ state: 'hidden' });
    await ready();
  };
  const create = async (number, name, color) => {
    await tabMenu(number, 'tab-create-group');
    await page.locator('#tab-layout-name').fill(name);
    await page.getByRole('radio', { name: color }).check();
    await submit();
  };
  const move = async (number, name) => {
    await tabMenu(number, 'tab-move-group');
    await page.locator('#tab-layout-destination').selectOption({ label: name });
    await submit();
  };
  const drag = async (source, target, position) => {
    await target.scrollIntoViewIfNeeded();
    await source.hover();
    const box = await target.boundingBox();
    assert.ok(box);
    const x = position === 'before' ? box.x + 5 : box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.down();
    try {
      await page.mouse.move(x, y, { steps: 10 });
      await page.mouse.move(x, y + 1);
      await target.locator(`xpath=self::*[@data-drop-position="${position}"]`).waitFor({ timeout: 3000 });
    } finally { await page.mouse.up(); }
    await ready();
  };

  try {
    await ready();
    await picker(files.slice(0, 20));
    await openFile(page);
    await ready();
    await tabMenu(2, 'tab-color');
    await page.getByRole('radio', { name: '鸢尾紫' }).check();
    await submit();
    assert.equal((await layout())[1].color, 'violet');

    await create(1, '交付二期', '海蓝');
    await move(2, '交付二期');
    await create(3, '施工导入', '森林绿');
    await create(4, '验收', '南瓜橙');
    await tabMenu(5, 'tab-create-group');
    await page.locator('#tab-layout-name').fill('验收');
    await page.locator('#tab-layout-form [type=submit]').click();
    await page.locator('#tab-layout-error').waitFor({ state: 'visible' });
    assert.match(await page.locator('#tab-layout-error').innerText(), /已存在同名分组/);
    await page.keyboard.press('Escape');
    await groupMenu('验收', 'tab-group-edit');
    await page.locator('#tab-layout-name').fill('项目验收');
    await page.getByRole('radio', { name: '琥珀' }).check();
    await submit();
    assert.equal(await group('项目验收').getAttribute('data-tab-color'), 'amber');

    await drag(tab(2), tab(1).locator('..'), 'before');
    await page.waitForFunction(() => window.desktopApp.state().tabs[0].filename === 'Doc-02.md');
    await drag(group('施工导入').locator('.tab-group-toggle'), group('交付二期'), 'before');
    await page.waitForFunction(() => window.desktopApp.state().tabs[0].group?.name === '施工导入');
    await drag(tab(5), group('项目验收'), 'inside');
    await page.waitForFunction(() => window.desktopApp.state().tabs.find(tab => tab.filename === 'Doc-05.md')?.group?.name === '项目验收');

    await group('交付二期').locator('.tab-group-toggle').click();
    await ready();
    assert.equal(await tab(1).getAttribute('aria-selected'), 'true');
    assert.equal(await tab(2).count(), 0);
    await page.keyboard.press('Control+k');
    await page.locator('#quick-query').fill('交付二期');
    await page.locator('#quick-results button').filter({ hasText: filenames[1] }).click();
    await ready();
    assert.equal(await group('交付二期').locator('.tab-group-toggle').getAttribute('aria-expanded'), 'true');
    assert.equal(await tab(2).getAttribute('aria-selected'), 'true');
    assert.equal(await tab(2).locator('..').getAttribute('data-tab-color'), 'violet');

    await picker([files[20]]);
    await groupMenu('项目验收', 'tab-group-open');
    await ready();
    assert.equal((await layout()).find(item => item.filename === filenames[20]).group.name, '项目验收');
    await tab(2).click();
    await ready();
    await page.locator('[data-shell-mode="split"]').click();
    await page.locator('#markdown-editor').focus();
    await page.keyboard.press('Control+End');
    await page.keyboard.insertText('\n未保存的验收记录');
    await app.evaluate(({ dialog }) => {
      globalThis.__groupPrompts = [];
      dialog.showMessageBox = async (_window, options) => {
        globalThis.__groupPrompts.push(options);
        return { response: options.buttons.length === 3 ? 1 : 0 };
      };
    });
    await groupMenu('交付二期', 'tab-group-close');
    await ready();
    assert.equal((await layout()).length, 21);
    const prompts = await app.evaluate(() => globalThis.__groupPrompts);
    assert.equal(prompts.length, 1);
    assert.match(prompts[0].detail, /Doc-02\.md/);
    await group('交付二期').locator('.tab-group-toggle').click();
    await ready();
    const before = await layout();
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await ready();
    assert.deepEqual(await layout(), before);
    assert.equal(await tab(2).getAttribute('aria-selected'), 'true');
    assert.equal(await tab(1).count(), 0);
    assert.match(await page.evaluate(() => window.desktopCodeEditor.getText()), /未保存的验收记录/);
    await page.screenshot({ path: path.join(artifacts, 'restored-groups.png'), scale: 'css' });

    await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); });
    await page.keyboard.press('Control+w');
    await ready();
    assert.equal(await tab(1).getAttribute('aria-selected'), 'true');
    assert.equal(await group('交付二期').locator('.tab-group-toggle').getAttribute('aria-expanded'), 'false');
    await tabMenu(1, 'tab-remove-from-group');
    await ready();
    assert.equal(await group('交付二期').count(), 0);

    await tab(5).click();
    await ready();
    await tabMenu(5, 'tab-color');
    await page.getByRole('radio', { name: '湖青' }).check();
    await submit();
    const copiedName = 'Doc-05-copy.md';
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath });
    }, path.join(folder, copiedName));
    await page.keyboard.press('Control+Shift+s');
    await ready();
    const copied = (await layout()).find(item => item.filename === copiedName);
    assert.equal(copied.group.name, '项目验收');
    assert.equal(copied.color, 'cyan');
    await groupMenu('项目验收', 'tab-group-ungroup');
    await ready();
    assert.equal(await group('项目验收').count(), 0);
    for (const name of [filenames[3], copiedName, filenames[20]]) assert.equal((await layout()).find(item => item.filename === name).group, null);
    await groupMenu('施工导入', 'tab-group-close');
    await ready();
    assert.equal((await layout()).some(item => item.filename === filenames[2]), false);
    assert.equal(await fs.readFile(files[1], 'utf8'), '# Doc-02.md\n');
    await picker([files[1]]);
    await openFile(page);
    await ready();
    assert.deepEqual((await layout()).find(item => item.filename === filenames[1]), { filename: filenames[1], group: null, color: null });
  } finally {
    await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); }).catch(() => {});
    await app.close();
  }
});
