import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { unzipSync } from 'fflate';
import { getDocument } from '../node_modules/pdfjs-dist/legacy/build/pdf.mjs';
import { launchDesktop, openFile } from './ui-helpers.js';

const require = createRequire(new URL('../package.json', import.meta.url));
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const root = path.resolve(import.meta.dirname, '../..');
const flow = 'flowchart LR\n A[Start] --> B[Review] --> C[Finish]';
const authored = '---\nconfig:\n  theme: forest\n  look: classic\n---\n' + flow;
const fence = code => '\n\n```mermaid\n' + code + '\n```';
const pngData = /data:image\/png;base64,([a-zA-Z0-9+/=]+)/g;

function corner(canvas) {
  return Array.from(canvas.getContext('2d').getImageData(0, 0, 1, 1).data);
}

async function imageCorner(bytes) {
  const image = await loadImage(bytes);
  const canvas = createCanvas(1, 1);
  canvas.getContext('2d').drawImage(image, 0, 0);
  return corner(canvas);
}

function countDarkMermaidPixels(canvas) {
  const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let count = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i] === 31 && pixels[i + 1] === 32 && pixels[i + 2] === 32 && pixels[i + 3] === 255) count++;
  }
  return count;
}

test('desktop exports retain the captured Mermaid drawing and invalidate old PDF previews', { timeout: 120000 }, async () => {
  const artifacts = path.join(root, 'test-results/desktop/mermaid-export');
  await fs.mkdir(artifacts, { recursive: true });
  const folder = await fs.mkdtemp(path.join(artifacts, 'run-'));
  const source = path.join(folder, 'drawing.md');
  await fs.writeFile(source, '# Export sample' + fence(flow) + fence(authored));
  const executable = process.env.MV_DESKTOP_EXECUTABLE;
  const app = await launchDesktop({
    executablePath: executable || require('electron'),
    args: ['--user-data-dir=' + path.join(folder, 'profile'), '--lang=zh-CN', ...(executable ? [] : [path.join(root, 'dist/desktop/app')])],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined },
  });
  try {
    const page = await app.firstWindow();
    await page.waitForFunction(() => window.desktopApp && !document.getElementById('open').disabled);
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, source);
    const setAppearance = (palette, look) => page.evaluate(
      ({ mermaidPalette, mermaidLook }) => window.desktopViewer.saveSettings({ mermaidPalette, mermaidLook }),
      { mermaidPalette: palette, mermaidLook: look },
    );
    const shown = () => page.locator('#markdown-content .diagram-block img').evaluateAll(
      images => images.map(image => image.getAttribute('src').split(',')[1]),
    );
    const painted = (palette, look) => page.waitForFunction(({ palette, look }) =>
      document.querySelector('#markdown-content .diagram-block')?.dataset.mermaidPalette === palette
      && document.querySelector('#markdown-content .diagram-block')?.dataset.mermaidLook === look
      && !document.getElementById('export-open').disabled, { palette, look });
    const openExport = async format => {
      await page.click('#export-open');
      await page.click(`[data-export-format="${format}"]`);
    };
    const saveAt = (file, gated = false) => app.evaluate(({ dialog }, { filePath, gated }) => {
      dialog.showSaveDialog = () => {
        const result = { canceled: false, filePath };
        if (!gated) return Promise.resolve(result);
        return new Promise(resolve => { globalThis.finishMermaidSave = () => resolve(result); });
      };
    }, { filePath: file, gated });
    const waitForExport = () => page.waitForFunction(() => {
      const state = window.desktopApp.state();
      return !state.busy && state.task?.state === 'complete';
    });
    const save = async (format, filename) => {
      const target = path.join(folder, filename);
      await saveAt(target);
      await openExport(format);
      await page.click('#export-start');
      await waitForExport();
      return fs.readFile(target);
    };
    const saveFigure = async (format, filename) => {
      const target = path.join(folder, filename);
      await saveAt(target);
      await page.locator('#markdown-content .diagram-block img').first().evaluate(
        (image, type) => window.desktopViewer.imageAction(image, window.desktopApp.state().document, type), format,
      );
      return fs.readFile(target);
    };
    const sampleSvg = () => page.evaluate(async code => (await window.platform.renderer.render('mermaid', code)).svg, flow);

    await setAppearance('forest', 'handDrawn');
    await openFile(page);
    await page.locator('#markdown-content .diagram-block img').last().waitFor();
    await painted('forest', 'handDrawn');
    const oldImages = await shown();
    assert.deepEqual(await saveFigure('png', 'handdrawn-diagram.png'), Buffer.from(oldImages[0], 'base64'));
    const handDrawnSvg = await saveFigure('svg', 'handdrawn-diagram.svg');
    assert.equal(String(handDrawnSvg), await sampleSvg());
    const htmlA = path.join(folder, 'handdrawn.html');
    await saveAt(htmlA, true);
    await openExport('html');
    await page.click('#export-start');
    await app.evaluate(async () => {
      for (let attempt = 0; !globalThis.finishMermaidSave && attempt < 100; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      if (!globalThis.finishMermaidSave) throw Error('Export did not reach the save dialog');
    });
    await setAppearance('dark', 'neo');
    assert.deepEqual(await shown(), oldImages);
    await app.evaluate(() => { globalThis.finishMermaidSave(); });
    await waitForExport();
    await painted('dark', 'neo');
    const newImages = await shown();
    assert.notEqual(newImages[0], oldImages[0]);
    assert.equal(newImages[1], oldImages[1], 'source-declared appearance stays fixed');
    assert.deepEqual(await saveFigure('png', 'neo-diagram.png'), Buffer.from(newImages[0], 'base64'));
    const neoSvg = await saveFigure('svg', 'neo-diagram.svg');
    assert.equal(String(neoSvg), await sampleSvg());
    assert.notDeepEqual(neoSvg, handDrawnSvg);
    const extract = html => Array.from(String(html).matchAll(pngData), match => match[1]);
    assert.deepEqual(extract(await fs.readFile(htmlA)), oldImages);
    assert.deepEqual(extract(await save('html', 'neo.html')), newImages);

    const docx = unzipSync(await save('docx', 'neo.docx'));
    const media = Object.entries(docx).filter(([key]) => key.startsWith('word/media/') && key.endsWith('.png'));
    assert.equal(media.length, 2);
    assert.deepEqual((await Promise.all(media.map(([, bytes]) => imageCorner(Buffer.from(bytes))))).sort(),
      [[0, 0, 0, 0], [31, 32, 32, 255]]);

    const png = await loadImage(await save('png', 'neo.png'));
    const longImage = createCanvas(png.width, png.height);
    longImage.getContext('2d').drawImage(png, 0, 0);
    assert.ok(countDarkMermaidPixels(longImage) > 500);

    await openExport('pdf');
    const generated = () => page.waitForFunction(() => /第 1 \/ \d+ 页/.test(document.getElementById('pdf-preview-status').textContent));
    await page.click('#pdf-preview-start');
    await generated();
    const oldPreview = await page.evaluate(() => {
      const { documentId, documentVersion } = window.desktopApp.state().document;
      return {
        documentId, documentVersion, themeId: window.desktopApp.documentThemeId(),
        pdfOptions: {
          paper: document.getElementById('pdf-paper').value,
          orientation: document.getElementById('pdf-orientation').value,
          margin: document.getElementById('pdf-margin').valueAsNumber,
        },
      };
    });
    const cached = await page.evaluate(options => window.desktop.exportDocument({
      ...options, format: 'pdf', previewRequest: crypto.randomUUID(),
    }), oldPreview);
    await setAppearance('dark', 'handDrawn');
    await page.waitForFunction(() => document.getElementById('pdf-preview-status').textContent.includes('请重新生成分页预览'));
    assert.ok(await page.locator('#export-start').isDisabled());
    await assert.rejects(page.evaluate(options => window.desktop.exportDocument(options),
      { ...oldPreview, format: 'pdf', previewId: cached.id }), /请重新生成分页预览/);
    await page.click('#pdf-preview-start');
    await generated();
    const pdfTarget = path.join(folder, 'handdrawn-dark.pdf');
    await saveAt(pdfTarget);
    await page.click('#export-start');
    await waitForExport();
    const loading = getDocument({ data: new Uint8Array(await fs.readFile(pdfTarget)), useSystemFonts: true });
    try {
      const pdf = await loading.promise;
      const first = await pdf.getPage(1);
      const viewport = first.getViewport({ scale: 1 });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await first.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
      assert.ok(countDarkMermaidPixels(canvas) > 500);
    } finally {
      await loading.destroy();
    }
  } finally {
    await app.close();
  }
});
