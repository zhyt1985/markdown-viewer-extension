import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { documentMenu, launchDesktop, openFile, openSettings } from './ui-helpers.js';

const root = path.resolve(import.meta.dirname, '../..');
const require = createRequire(new URL('../package.json', import.meta.url));
const flow = 'flowchart LR\n A([Submit]) --> B{Check}\n B --> C[Publish]';
const er = 'erDiagram\n DOCUMENT ||--o{ DIAGRAM : contains\n DIAGRAM }o--|| PRESET : uses';
const sequence = 'sequenceDiagram\n participant A as Reader\n participant B as Host\n A->>+B: Read\n B-->>-A: Ready';
const gantt = 'gantt\n dateFormat YYYY-MM-DD\n todayMarker off\n section Release\n Design :a, 2026-11-16, 2d\n Ship :after a, 2d';

test('desktop Mermaid rendering resolves saved preferences, source options and real SVG/PNG output', { timeout: 120000 }, async () => {
  const artifacts = path.join(root, 'test-results/desktop/mermaid-appearance');
  await fs.mkdir(artifacts, { recursive: true });
  const folder = await fs.mkdtemp(path.join(artifacts, 'run-'));
  const source = path.join(folder, 'sample.mmd');
  await fs.writeFile(source, flow);
  const executable = process.env.MV_DESKTOP_EXECUTABLE;
  const app = await launchDesktop({
    executablePath: executable || require('electron'),
    args: ['--user-data-dir=' + path.join(folder, 'profile'), ...(executable ? [] : [path.join(root, 'dist/desktop/app')])],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined },
  });
  try {
    const page = await app.firstWindow();
    await page.waitForFunction(() => window.desktopShell && !document.getElementById('open').disabled);
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, source);
    await page.evaluate(() => window.platform.settings.set('mermaidPalette', 'forest'));
    await page.evaluate(() => window.platform.settings.set('mermaidLook', 'neo'));
    await openFile(page);
    const image = page.locator('#markdown-content .diagram-block img');
    await image.waitFor({ timeout: 20000 });
    const shown = await page.evaluate(async source => {
      const result = await window.platform.renderer.render('mermaid', source);
      const image = document.querySelector('#markdown-content .diagram-block img');
      await image.decode();
      return { appearance: result.mermaidAppearance, imageReady: image.naturalWidth > 0 };
    }, flow);
    assert.deepEqual(shown, { appearance: { palette: 'forest', look: 'neo', paletteSource: 'preference', lookSource: 'preference' }, imageReady: true });

    const markdownFile = path.join(folder, 'sample.md');
    await fs.writeFile(markdownFile, '# Drawing test\n\n```mermaid\n' + flow + '\n```');
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, markdownFile);
    await openFile(page);
    await page.locator('#markdown-content').getByRole('heading', { name: 'Drawing test' }).waitFor();

    const looks = ['classic', 'handDrawn', 'neo'];
    const results = await page.evaluate(async ({ flow, er, sequence, gantt, looks }) => {
      const { documentId, documentVersion } = window.desktopApp.state().document;
      const draw = (input, look, palette = 'forest', other = {}) => window.desktop.render({
        renderType: 'mermaid', input, documentId, documentVersion,
        themeConfig: { ...other, mermaid: { palette, look } },
      });
      const variants = await Promise.all([flow, er, sequence].map(input => Promise.all(looks.map(look => draw(input, look)))));
      const yaml = '---\nconfig:\n  theme: neutral\n---\n%% A sequence comment\n' + sequence;
      const authored = await draw(yaml, 'handDrawn', 'dark');
      const rerendered = await draw(yaml, 'handDrawn', 'dark', { fontSize: 12 });
      const authoredClassic = await draw(yaml.replace('theme: neutral', 'theme: neutral\n  look: classic'), 'handDrawn');
      const inherited = await draw(flow, 'inherit', 'inherit', { colorSchema: 'dark', diagramStyle: 'normal' });
      const dark = await draw(flow, 'classic', 'dark');
      const neutral = await draw(flow, 'classic', 'neutral');
      const standard = await draw(flow, 'classic', 'default');
      const recovered = await Promise.allSettled([draw('---\nconfig:\n  theme: invalid-palette\n---\n' + flow, 'neo'), draw(gantt, 'neo')]);
      const ganttClassic = await draw(gantt, 'classic');
      const corner = async diagram => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + diagram.base64;
        await image.decode();
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        return Array.from(context.getImageData(0, 0, 1, 1).data);
      };
      return {
        variants: variants.map(group => ({
          distinctPngs: new Set(group.map(result => result.base64)).size,
          metadata: group.map(result => result.mermaidAppearance.look),
          svgReady: group.every(result => result.svg.includes('<svg')),
        })),
        authored: authored.mermaidAppearance, authoredClassic: authoredClassic.mermaidAppearance,
        roughSvg: /stroke="none"/.test(authored.svg) && authored.base64 !== authoredClassic.base64,
        stableHandDrawing: authored.base64 === rerendered.base64 && authored.svg !== rerendered.svg,
        distinctPalettes: new Set([variants[0][0], dark, neutral, standard].map(result => result.base64)).size,
        sourceUsesTransparentBackground: (await corner(authored))[3] === 0,
        inherited: inherited.mermaidAppearance, inheritedTransparent: (await corner(inherited))[3] === 0,
        darkCorner: await corner(dark), lightCorner: await corner(variants[0][0]),
        invalid: recovered[0].status === 'rejected' && recovered[0].reason.message.includes('Unsupported Mermaid theme'),
        gantt: recovered[1].value.mermaidAppearance,
        ganttSamePng: recovered[1].value.base64 === ganttClassic.base64,
      };
    }, { flow, er, sequence, gantt, looks });
    for (const group of results.variants) assert.deepEqual(group, { distinctPngs: 3, metadata: looks, svgReady: true });
    assert.deepEqual(results.authored, { palette: 'neutral', look: 'handDrawn', paletteSource: 'source', lookSource: 'preference' });
    assert.equal(results.authoredClassic.look, 'classic');
    assert.equal(results.authoredClassic.lookSource, 'source');
    assert.ok(results.roughSvg && results.sourceUsesTransparentBackground);
    assert.ok(results.stableHandDrawing);
    assert.equal(results.distinctPalettes, 4);
    assert.deepEqual(results.inherited, { palette: 'dark', look: 'classic', paletteSource: 'document', lookSource: 'document' });
    assert.ok(results.inheritedTransparent);
    assert.deepEqual(results.darkCorner, [31, 32, 32, 255]);
    assert.deepEqual(results.lightCorner, [255, 255, 255, 255]);
    assert.ok(results.invalid);
    assert.equal(results.gantt.look, 'classic');
    assert.equal(results.gantt.lookFallback, true);
    assert.ok(results.ganttSamePng);
    assert.equal(await fs.readFile(source, 'utf8'), flow);
  } finally {
    await app.close();
  }
});

test('desktop previews Mermaid locally, merges saved fields and restores a cancelled trial', { timeout: 120000 }, async () => {
  const artifacts = path.join(root, 'test-results/desktop/mermaid-appearance');
  await fs.mkdir(artifacts, { recursive: true });
  const folder = await fs.mkdtemp(path.join(artifacts, 'ui-'));
  const source = path.join(folder, 'sample.mmd');
  await fs.writeFile(source, flow);
  const executable = process.env.MV_DESKTOP_EXECUTABLE;
  const app = await launchDesktop({
    executablePath: executable || require('electron'),
    args: ['--user-data-dir=' + path.join(folder, 'profile'), ...(executable ? [] : [path.join(root, 'dist/desktop/app')])],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined },
  });
  try {
    const page = await app.firstWindow();
    await page.waitForFunction(() => window.desktopShell && !document.getElementById('open').disabled);
    await app.evaluate(({ BrowserWindow, dialog }, file) => {
      const win = BrowserWindow.getAllWindows().find(window => window.webContents.getURL().endsWith('/index.html'));
      win.setContentSize(960, 650);
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, source);
    await openFile(page);
    const figure = page.locator('#markdown-content .diagram-block');
    await figure.locator('img').waitFor();
    await documentMenu(page, '#mermaid-appearance-menu');
    const panel = page.locator('#mermaid-appearance-dialog');
    const palette = panel.locator('[data-mermaid-field="palette"]');
    const look = panel.locator('[data-mermaid-field="look"]');
    await panel.locator('img').waitFor();
    const painted = (palette, look) => page.waitForFunction(({ palette, look }) => {
      const block = document.querySelector('#markdown-content .diagram-block');
      return block?.dataset.mermaidPalette === palette && block.dataset.mermaidLook === look;
    }, { palette, look });
    await palette.selectOption('forest');
    await look.selectOption('handDrawn');
    await painted('forest', 'handDrawn');
    await panel.screenshot({ path: path.join(folder, 'appearance-preview.png'), scale: 'css' });
    assert.equal(await page.evaluate(() => window.platform.settings.get('mermaidPalette')), 'inherit');
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    await painted('inherit', 'inherit');

    await documentMenu(page, '#mermaid-appearance-menu');
    await palette.selectOption('neutral');
    await page.evaluate(() => window.desktopViewer.saveSettings({ mermaidLook: 'neo' }));
    await painted('neutral', 'neo');
    assert.equal(await palette.inputValue(), 'neutral');
    assert.equal(await look.inputValue(), 'neo');
    await panel.locator('footer button').last().click();
    await panel.waitFor({ state: 'hidden' });
    assert.deepEqual(await page.evaluate(async () => {
      const { mermaidPalette, mermaidLook } = await window.platform.settings.getAll();
      return { mermaidPalette, mermaidLook };
    }), { mermaidPalette: 'neutral', mermaidLook: 'neo' });
    await openSettings(page);
    assert.equal(await page.locator('#setting-mermaidPalette').inputValue(), 'neutral');
    assert.equal(await page.locator('#setting-mermaidLook').inputValue(), 'neo');
    assert.equal(await fs.readFile(source, 'utf8'), flow);
  } finally { await app.close(); }
});
