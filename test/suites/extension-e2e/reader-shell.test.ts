import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { test } from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import { launchExtensionContext, MOCK_DIRECTORY_PICKER_JS } from '../../helpers/extension-e2e.ts';

test('workspace export downloads Word and HTML without the downloads permission', {
  timeout: 45000, skip: process.env.MV_SKIP_EXT_TESTS === '1',
}, async () => {
  const harness = await launchExtensionContext('documd-workspace-export-', { acceptDownloads: true });
  try {
    const { context, extensionId } = harness;
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const filename = '工作区导出.md';
    const heading = '工作区导出验证';
    const paragraph = '核对下载文件的正文';
    await page.addInitScript({ content: `(${MOCK_DIRECTORY_PICKER_JS})(${JSON.stringify({
      [filename]: `# ${heading}\n\n${paragraph}`,
    })})` });
    await page.goto(`chrome-extension://${extensionId}/ui/workspace/workspace.html`);
    await page.locator('#pick-directory').press('Enter');
    await page.locator('#workspace-drawer').getByRole('button', { name: filename }).press('Enter');
    const frame = page.frameLocator('#preview-frame');
    await frame.getByRole('heading', { name: heading }).waitFor();
    // A fresh install can run with the optional permission denied.
    const permissions = () => page.evaluate(() => chrome.permissions.contains({ permissions: ['downloads'] }));
    assert.equal(await permissions(), false);
    const dialog = frame.locator('#reader-export');
    for (const format of ['Word', 'HTML']) {
      await frame.locator('#export-details-btn').press('Enter');
      await dialog.locator(`input[value="${format}"]`).check();
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 12000 }),
        dialog.getByRole('button', { name: new RegExp(`(?:导出|Export) ${format}`) }).press('Enter'),
      ]);
      const extension = format === 'Word' ? 'docx' : 'html';
      assert.equal(download.suggestedFilename(), `工作区导出.${extension}`);
      const bytes = await fs.readFile((await download.path())!);
      const content = format === 'Word' ? strFromU8(unzipSync(bytes)['word/document.xml']) : strFromU8(bytes);
      assert.ok(content.includes(heading));
      assert.ok(content.includes(paragraph));
      assert.equal(await permissions(), false);
    }
  } finally {
    await harness.close();
  }
});

test('workspace drawer, tabs, compact toolbar and focus mode work with the installed extension', {
  timeout: 60000, skip: process.env.MV_SKIP_EXT_TESTS === '1',
}, async () => {
  const harness = await launchExtensionContext('documd-workspace-shell-');
  try {
    const { context, extensionId } = harness;
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    const documents = {
      docs: { 'intro.md': '# Introduction\n\n## Overview\n\nA local document.' },
      'second.md': '# Second\n\n## Details\n\nAnother document.',
    };
    await page.addInitScript({ content: `(${MOCK_DIRECTORY_PICKER_JS})(${JSON.stringify(documents)})` });
    await page.goto(`chrome-extension://${extensionId}/ui/workspace/workspace.html`);
    const drawer = page.locator('#workspace-drawer');
    const frame = page.frameLocator('#preview-frame');
    const browse = page.locator('#browse-workspace');
    assert.equal(await drawer.isVisible(), false);
    await page.click('#pick-directory');
    const folder = drawer.locator('[title="docs/"]');
    await folder.press('ArrowRight');
    await drawer.locator('[title="docs/intro.md"]').waitFor();
    assert.equal(await folder.getAttribute('aria-expanded'), 'true');
    assert.equal(await folder.evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await frame.getByRole('heading', { name: 'Introduction' }).waitFor();
    assert.equal(await drawer.isVisible(), false);
    await browse.click();
    await page.keyboard.press('Escape');
    assert.equal(await browse.evaluate(el => el === document.activeElement), true);
    await page.click('#find-file');
    await page.fill('#file-search-input', 'second');
    await drawer.locator('.tree-item').filter({ hasText: 'second.md' }).click();
    await frame.getByRole('heading', { name: 'Second' }).waitFor();
    const tabs = page.locator('#workspace-tabs');
    assert.equal(await tabs.locator('div').count(), 2);
    await tabs.locator('[title="docs/intro.md"]').click();
    await frame.getByRole('heading', { name: 'Introduction' }).waitFor();
    for (const width of [720, 375]) {
      await page.setViewportSize({ width, height: 700 });
      await frame.locator('#reader-tools .toolbar-center').waitFor({ state: 'attached' });
      assert.equal(await page.locator('#preview-frame').evaluate(el => el.clientWidth), width);
      assert.equal(await frame.locator('#toolbar').evaluate(el => el.scrollWidth <= el.clientWidth), true);
      await frame.locator('#toggle-toc-btn').click();
      await frame.locator('#table-of-contents a').last().click();
      await frame.locator('#table-of-contents').waitFor({ state: 'hidden' });
      const details = frame.locator('#export-details-btn');
      await details.click();
      const sheet = frame.locator('#reader-export');
      assert.equal(await sheet.locator('input:checked').inputValue(), 'PDF');
      assert.equal(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth), true);
      await sheet.locator('input[value="EPUB"]').check();
      assert.match(await sheet.locator('footer button:last-child').innerText(), /EPUB/);
      await page.keyboard.press('Escape');
      await sheet.waitFor({ state: 'hidden' });
      assert.equal(await details.evaluate(el => el === document.activeElement), true);
      await frame.locator('#download-btn').click();
      const bounds = await frame.locator('.mv-action-menu').boundingBox();
      assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width + 1);
      await page.keyboard.press('Escape');
    }
    await frame.locator('#reader-more').click();
    await frame.locator('#reader-focus').click();
    await tabs.waitFor({ state: 'hidden' });
    await page.keyboard.press('Escape');
    await tabs.waitFor({ state: 'visible' });
    await frame.locator('#reader-more').click();
    await frame.locator('#document-theme-btn').click();
    const panel = frame.locator('#browser-document-theme-dialog');
    await panel.locator('input[type="search"]').fill('midnight');
    assert.equal(await panel.locator('.reader-theme-cards button:visible').count(), 1);
    await panel.locator('.reader-theme-cards button:visible').click();
    await panel.locator('footer button:last-child:enabled').waitFor();
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    await tabs.locator('[aria-current] + button').click();
    await frame.getByRole('heading', { name: 'Second' }).waitFor();
    assert.equal(await tabs.locator('div').count(), 1);
    await tabs.locator('[aria-current] + button').click();
    await page.locator('#preview-empty').waitFor();
    assert.equal(await drawer.isVisible(), false);
    await page.evaluate(`window.showOpenFilePicker = async () => [{
      kind: 'file', name: 'picked.md', getFile: async () => new File(['# Picked'], 'picked.md')
    }];`);
    await page.click('#open-file');
    await frame.getByRole('heading', { name: 'Picked' }).waitFor();
    assert.equal(await drawer.isVisible(), false);
  } finally {
    await harness.close();
  }
});

test('popup tabs, file URL access and canceling maintenance work from the keyboard', {
  timeout: 30000, skip: process.env.MV_SKIP_EXT_TESTS === '1',
}, async () => {
  const harness = await launchExtensionContext('documd-popup-interactions-');
  try {
    const { context, extensionId } = harness;
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    await page.setViewportSize({ width: 380, height: 530 });
    await page.goto(`chrome-extension://${extensionId}/ui/popup/popup.html`);
    await page.locator('[role=tab][aria-selected=true]').press('End');
    await page.locator('#file-access-status').waitFor();
    assert.equal(await page.locator('[data-tab=settings]').getAttribute('aria-selected'), 'true');
    await page.click('#clear-cache');
    await page.locator('#confirm-modal[open]').waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'modal-cancel');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'clear-cache');
    await page.locator('[data-tab=settings]').press('Home');
    await page.locator('#open-file-btn').waitFor();
    // Exercise revocation without changing the user's real browser permission.
    await page.addInitScript(() => {
      localStorage.setItem('fileSchemePreviouslyAllowed', '1');
      chrome.extension.isAllowedFileSchemeAccess = async () => false;
    });
    await page.reload();
    await page.locator('#file-access-warning').waitFor();
    assert.match(await page.locator('#file-access-warning .warning-title').innerText(), /撤销|Revoked/i);
    assert.equal(await page.locator('#open-file-btn').isEnabled(), true);
    assert.equal(await page.locator('#open-project-btn').isEnabled(), true);
  } finally { await harness.close(); }
});

test('workspace permission guide rechecks Chrome without disabling the pickers', {
  timeout: 30000, skip: process.env.MV_SKIP_EXT_TESTS === '1',
}, async () => {
  const harness = await launchExtensionContext('documd-workspace-permission-');
  try {
    const { context, extensionId } = harness;
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    await page.addInitScript(() => {
      Object.assign(window, { testFileAccess:false });
      chrome.extension.isAllowedFileSchemeAccess = async () => (window as Window & { testFileAccess:boolean }).testFileAccess;
    });
    await page.goto(`chrome-extension://${extensionId}/ui/workspace/workspace.html`);
    await page.click('#workspace-file-access-guide');
    const guide = page.locator('#workspace-access-dialog');
    await guide.waitFor();
    assert.equal(await guide.locator('li').count(), 3);
    await page.setViewportSize({ width:375, height:740 });
    assert.equal(await guide.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      return Math.abs(bounds.left + bounds.width / 2 - innerWidth / 2) < 1
        && Math.abs(bounds.top + bounds.height / 2 - innerHeight / 2) < 1;
    }), true);
    await page.evaluate(() => { Object.assign(window, { testFileAccess:true }); });
    await page.click('#workspace-access-recheck');
    await page.locator('#workspace-file-access').waitFor({state:'hidden'});
    await page.keyboard.press('Escape');
    await guide.waitFor({state:'hidden'});
    await page.waitForFunction(() => document.activeElement?.id === 'pick-file');
  } finally { await harness.close(); }
});

test('Chrome recovers a missing workspace file on refresh and jumps from a broken image to its source', {
  timeout:45000, skip:process.env.MV_SKIP_EXT_TESTS === '1',
}, async () => {
  const harness = await launchExtensionContext('documd-workspace-recovery-');
  try {
    const { context, extensionId } = harness;
    const page = await context.newPage();
    page.setDefaultTimeout(8500);
    await page.addInitScript(() => {
      const pickerWindow = window as Window & {
        showDirectoryPicker: () => Promise<FileSystemDirectoryHandle>;
        showOpenFilePicker: () => Promise<FileSystemFileHandle[]>;
      };
      pickerWindow.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('restore-fixture');
      pickerWindow.showOpenFilePicker = async () => {
        if (sessionStorage.getItem('cancel-replacement')) throw new DOMException('Canceled', 'AbortError');
        const directory = await (await navigator.storage.getDirectory()).getDirectoryHandle('restore-fixture');
        return [await directory.getFileHandle('relocated.md')];
      };
    });
    await page.goto(`chrome-extension://${extensionId}/ui/workspace/workspace.html`);
    await page.evaluate(async () => {
      const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('restore-fixture',{ create:true });
      for (const [name, text] of [['before.md','# Before'], ['relocated.md','# Relocated\n\nPreview still works.\n\n![Broken sample](data:image/png;base64,AAAA)']]) {
        const file = await root.getFileHandle(name,{ create:true });
        const writer = await file.createWritable();
        await writer.write(text); await writer.close();
      }
    });
    await page.click('#pick-directory');
    await page.locator('#workspace-drawer [title="before.md"]').click();
    const frame = page.frameLocator('#preview-frame');
    await frame.getByRole('heading',{ name:'Before' }).waitFor();
    await page.evaluate(async () => {
      const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('restore-fixture');
      await root.removeEntry('before.md');
      sessionStorage.setItem('cancel-replacement','1');
    });
    await page.reload();
    const notice = page.locator('#workspace-recovery');
    await notice.waitFor();
    assert.match(await notice.innerText(),/before\.md/);
    assert.equal(await page.locator('#workspace-drawer').isVisible(),false);
    await page.click('#workspace-recovery-pick');
    assert.equal(await notice.isVisible(),true);
    await page.evaluate(() => sessionStorage.removeItem('cancel-replacement'));
    await page.click('#workspace-recovery-pick');
    await frame.getByRole('heading',{ name:'Relocated' }).waitFor();
    await notice.waitFor({ state:'hidden' });
    assert.equal(await page.locator('#workspace-drawer').isVisible(),false);
    const report = frame.locator('#reader-resource-issues');
    await report.locator('summary').click();
    await report.locator('button').click();
    const line = frame.locator('#mv-source-view [data-line-number="5"]');
    await line.waitFor();
    assert.match(await line.innerText(),/Broken sample/);
    assert.equal(await line.evaluate(el => el === document.activeElement),true);
  } finally { await harness.close(); }
});

test('Chrome exposes keyboard focus, accessible names and selected states in forced colors', {
  timeout:45000, skip:process.env.MV_SKIP_EXT_TESTS === '1',
}, async () => {
  const harness = await launchExtensionContext('documd-forced-colors-');
  try {
    const { context, extensionId } = harness;
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.setViewportSize({ width:720, height:740 });
    await page.emulateMedia({ forcedColors:'active', colorScheme:'light' });
    await page.addInitScript({ content:`(${MOCK_DIRECTORY_PICKER_JS})(${JSON.stringify({
      'first.md':'# First\n\n[A link](https://example.invalid)', 'second.md':'# Second',
    })})` });
    await page.goto(`chrome-extension://${extensionId}/ui/workspace/workspace.html`);
    assert.equal(await page.evaluate(() => matchMedia('(forced-colors: active)').matches),true);
    const drawer = page.locator('#workspace-drawer');
    await page.locator('#pick-directory').press('Enter');
    await drawer.getByRole('button',{ name:'first.md' }).press('Enter');
    const frame = page.frameLocator('#preview-frame');
    await frame.getByRole('heading',{ name:'First' }).waitFor();
    await drawer.waitFor({ state:'hidden' });
    assert.match(await page.locator('#preview-frame').getAttribute('title') || '',/文档预览|Document preview/);
    assert.match(await page.locator('#workspace-tabs').ariaSnapshot(), /打开的文档|Opened documents/);
    await page.locator('#browse-workspace').press('Enter');
    assert.equal(await drawer.getByRole('separator',{ name:/文件面板宽度|File panel width/ }).count(),1);
    await drawer.getByRole('button',{ name:'second.md' }).press('Enter');
    await frame.getByRole('heading',{ name:'Second' }).waitFor();
    const first = page.locator('#workspace-tabs [title="first.md"]');
    await page.locator('#workspace-tabs [aria-current]').press('Home');
    assert.equal(await first.evaluate(button => button === document.activeElement),true);
    await first.press('Enter');
    await frame.getByRole('heading',{ name:'First' }).waitFor();
    assert.equal(await first.evaluate(button => getComputedStyle(button).textDecorationLine),'underline');
    await first.locator('xpath=following-sibling::button').press('Enter');
    await frame.getByRole('heading',{ name:'Second' }).waitFor();
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-current') === 'page');
    const exportButton = frame.locator('#export-details-btn');
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ forcedColors:'active', colorScheme });
      const { actual, expected } = await exportButton.evaluate(button => {
        const reference = document.createElement('button');
        reference.style.color = 'ButtonText';
        reference.style.backgroundColor = 'ButtonFace';
        document.body.append(reference);
        const { color, backgroundColor } = getComputedStyle(reference);
        reference.remove();
        const style = getComputedStyle(button);
        const caption = getComputedStyle(button, '::after');
        return {
          actual: { text: style.color, background: style.backgroundColor, caption: caption.color },
          expected: { text: color, background: backgroundColor, caption: color },
        };
      });
      assert.deepEqual(actual, expected, `${colorScheme} forced colors use the system button palette`);
    }
    await exportButton.press('Enter');
    const dialog = frame.getByRole('dialog',{ name:/导出文档|Export document/ });
    await dialog.waitFor();
    assert.match(await dialog.ariaSnapshot(),/radio .*PDF.*\[checked\]/);
    assert.equal(await dialog.evaluate(node => getComputedStyle(node).borderTopWidth),'1px');
    assert.equal(await dialog.locator('section').evaluate(details => {
      const surface = getComputedStyle(details.closest('dialog')!);
      const detail = getComputedStyle(details);
      const text = getComputedStyle(details.querySelector('p')!);
      return detail.backgroundColor === surface.backgroundColor && text.color === surface.color;
    }),true);
    assert.equal(await dialog.locator('footer button:last-child').evaluate(button => {
      const reference = document.createElement('button');
      reference.style.color = 'ButtonText';
      reference.style.backgroundColor = 'ButtonFace';
      document.body.append(reference);
      const style = getComputedStyle(button);
      const expected = getComputedStyle(reference);
      const matches = matchMedia('(forced-colors: active)').matches && style.color === expected.color
        && style.backgroundColor === expected.backgroundColor;
      reference.remove();
      return matches;
    }),true);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state:'hidden' });
    assert.equal(await frame.locator('#export-details-btn').evaluate(button => button === document.activeElement),true);
    assert.equal(await drawer.isVisible(),false);
    await page.goto(`chrome-extension://${extensionId}/ui/popup/popup.html`);
    await page.getByRole('tab',{ selected:true }).press('End');
    const tab = page.getByRole('tab',{ selected:true });
    assert.equal(await tab.evaluate(button => getComputedStyle(button).textDecorationLine),'underline');
    await page.locator('#clear-cache').press('Enter');
    const confirm = page.locator('#confirm-modal[open]');
    await confirm.waitFor();
    assert.match(await confirm.ariaSnapshot(),/dialog/);
    assert.equal(await confirm.evaluate(node => getComputedStyle(node).borderTopWidth),'1px');
    await page.keyboard.press('Escape');
    await confirm.waitFor({ state:'hidden' });
    await page.waitForFunction(() => document.activeElement?.id === 'clear-cache');
  } finally { await harness.close(); }
});
