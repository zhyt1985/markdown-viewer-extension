import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { strFromU8, unzipSync, unzlibSync } from 'fflate';
import type { PlatformAPI, RendererThemeConfig } from '../../../src/types/index';
import { evalJs, launchExtensionContext, POST_OPEN_DOCUMENT_JS, SET_STORAGE_JS, VIEWER_EMBED_READY_JS, waitFor } from '../../helpers/extension-e2e.ts';

test('Chromium keeps Mermaid cache results tied to the request during an appearance change', {
  timeout: 90000,
  skip: process.env.MV_SKIP_EXT_TESTS === '1',
}, async () => {
  const harness = await launchExtensionContext('documd-mermaid-appearance-');
  try {
    const { context, extensionId } = harness;
    const reader = await context.newPage();
    const origin = 'chrome-extension://' + extensionId;
    await reader.goto(origin + '/ui/popup/popup.html');
    await evalJs(reader, SET_STORAGE_JS, { themeId: 'midnight', mermaidPalette: 'forest', mermaidLook: 'handDrawn' });
    await reader.goto(origin + '/ui/workspace/viewer-embed.html');
    await waitFor(reader, VIEWER_EMBED_READY_JS);
    const code = 'flowchart LR\n A([Submit]) --> B{Check}\n B --> C[Publish]';
    await evalJs(reader, POST_OPEN_DOCUMENT_JS, {
      type: 'OPEN_DOCUMENT', content: '# Drawing test\n\n```mermaid\n' + code + '\n```', filename: 'drawing.md', fileDir: '',
    });
    await reader.locator('#markdown-content .diagram-block img').waitFor({ timeout: 20000 });
    const result = await reader.evaluate(async input => {
      const platform = (window as unknown as { platform: PlatformAPI }).platform;
      const { cache, renderer } = platform;
      const original = renderer.getThemeConfig()!;
      const shown = await renderer.render('mermaid', input);

      const forest: RendererThemeConfig = { ...original, mermaid: { palette: 'forest', look: 'classic' } };
      const dark: RendererThemeConfig = { ...original, mermaid: { palette: 'dark', look: 'neo' } };
      const newInput = input + '\n B --> D[Revise]';
      renderer.setThemeConfig(forest);
      const first = renderer.render('mermaid', newInput);
      renderer.setThemeConfig(dark);
      const second = renderer.render('mermaid', newInput);
      const [a, b] = await Promise.all([first, second]);
      const forestKey = await cache.generateKey(newInput, 'MERMAID_PNG', forest);
      const darkKey = await cache.generateKey(newInput, 'MERMAID_PNG', dark);
      for (let attempt = 0; attempt < 40 && !await cache.get(forestKey); attempt++) {
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      renderer.setThemeConfig(forest);
      const repeated = await renderer.render('mermaid', newInput);
      const authored = await renderer.render('mermaid', '---\nconfig:\n  theme: base\n  look: handDrawn\n---\n'
        + '%%{init: {"theme":"neutral"}}%%\n' + newInput);
      const unrelatedKeyUnchanged = await cache.generateKey(newInput, 'DOT_PNG', forest) === await cache.generateKey(newInput, 'DOT_PNG', dark);
      return {
        shown: shown.mermaidAppearance, a: a.mermaidAppearance, b: b.mermaidAppearance,
        authored: authored.mermaidAppearance, differentPngs: a.base64 !== b.base64,
        cacheHit: a.svg === repeated.svg && Boolean(a.svg), separateKeys: forestKey !== darkKey,
        unrelatedKeyUnchanged,
      };
    }, code);
    assert.deepEqual(result.shown, { palette: 'forest', look: 'handDrawn', paletteSource: 'preference', lookSource: 'preference' });
    assert.deepEqual(result.a, { palette: 'forest', look: 'classic', paletteSource: 'preference', lookSource: 'preference' });
    assert.deepEqual(result.b, { palette: 'dark', look: 'neo', paletteSource: 'preference', lookSource: 'preference' });
    assert.deepEqual(result.authored, { palette: 'neutral', look: 'handDrawn', paletteSource: 'source', lookSource: 'source' });
    assert.ok(result.separateKeys && result.cacheHit && result.differentPngs && result.unrelatedKeyUnchanged);
  } finally {
    await harness.close();
  }
});

test('Chromium exports the captured document and Mermaid appearance into DOCX, HTML, EPUB and PDF', {
  timeout: 120000,
  skip: process.env.MV_SKIP_EXT_TESTS === '1',
}, async () => {
  const harness = await launchExtensionContext('documd-mermaid-export-');
  try {
    const { context, extensionId } = harness;
    const origin = 'chrome-extension://' + extensionId;
    const popup = await context.newPage();
    await popup.goto(origin + '/ui/popup/popup.html');
    const initial = { themeId: 'default', language: 'en', mermaidPalette: 'forest', mermaidLook: 'handDrawn' };
    await evalJs(popup, SET_STORAGE_JS, initial);
    const reader = await context.newPage();
    await reader.goto(origin + '/ui/workspace/viewer-embed.html');
    await waitFor(reader, VIEWER_EMBED_READY_JS);
    const flow = 'flowchart LR\n A[Start] --> B[Review] --> C[Finish]';
    const content = (title: string) => '# ' + title + '\n\n```mermaid\n' + flow + '\n```';
    const open = async (filename: string, markdown: string) => {
      await evalJs(reader, POST_OPEN_DOCUMENT_JS, { type: 'OPEN_DOCUMENT', filename, content: markdown, fileDir: '' });
      await waitFor(reader, `() => document.documentElement.dataset.viewerFilename === ${JSON.stringify(filename)}`);
      await reader.locator('#markdown-wrapper .diagram-block img').waitFor();
    };
    const painted = (palette: string, look: string) => waitFor(reader, `() => {
      const figure = document.querySelector('#markdown-content .diagram-block');
      return figure?.dataset.mermaidPalette === '${palette}' && figure.dataset.mermaidLook === '${look}';
    }`);
    const shown = () => reader.locator('#markdown-content .diagram-block img').getAttribute('src').then(src => src!.split(',')[1]);
    const choose = async (label: RegExp) => {
      await evalJs(reader, '() => { window.gateExportPermission = true; }');
      await reader.click('#download-btn');
      await reader.getByRole('menuitem', { name: label }).click();
    };
    await open('original.md', content('Original document'));
    await painted('forest', 'handDrawn');
    const originalImage = await shown();
    await evalJs(reader, `() => {
      const send = chrome.runtime.sendMessage.bind(chrome.runtime);
      chrome.runtime.sendMessage = (message, ...args) => {
        if (message?.type !== 'REQUEST_DOWNLOADS_PERMISSION') return send(message, ...args);
        if (!window.gateExportPermission) return Promise.resolve({ granted: false });
        window.gateExportPermission = false;
        return new Promise(resolve => { window.finishExportPermission = () => {
          window.finishExportPermission = null;
          resolve({ granted: false });
        }; });
      };
      const capture = async (blob, filename) => {
        window.exportedFile = { bytes: Array.from(new Uint8Array(await blob.arrayBuffer())), filename };
      };
      window.platform.file.download = capture;
      const create = URL.createObjectURL.bind(URL);
      const revoke = URL.revokeObjectURL.bind(URL);
      const urls = new Map();
      URL.createObjectURL = blob => {
        const url = create(blob);
        urls.set(url, blob);
        return url;
      };
      URL.revokeObjectURL = url => {
        urls.delete(url);
        revoke(url);
      };
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        const blob = urls.get(this.href);
        if (!this.download || !blob) return click.call(this);
        void capture(blob, this.download);
      };
    }`);
    const waitPermission = () => waitFor(reader, '() => Boolean(window.finishExportPermission)');
    const collectFile = async () => {
      await waitFor(reader, '() => Boolean(window.exportedFile) && !document.getElementById("download-btn").disabled');
      const file = await evalJs<{ filename: string; bytes: number[] }>(reader, `() => {
        const file = window.exportedFile;
        window.exportedFile = null;
        return file;
      }`);
      return { filename: file.filename, bytes: Uint8Array.from(file.bytes) };
    };
    const finish = async () => {
      await evalJs(reader, '() => window.finishExportPermission()');
      return collectFile();
    };
    const saveFigure = async (format: 'PNG' | 'SVG') => {
      const labels = await reader.evaluate(type => {
        const image = document.querySelector('#markdown-wrapper .diagram-block img')!;
        image.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 100, clientY: 100 }));
        const items = Array.from(document.querySelectorAll<HTMLButtonElement>('.mv-action-menu-item'));
        items.find(item => item.textContent?.includes(type))?.click();
        return items.map(item => item.textContent);
      }, format);
      assert.ok(labels.some(label => label?.includes(format)), JSON.stringify(labels));
      const file = await collectFile();
      assert.equal(file.filename, `mermaid.${format.toLowerCase()}`);
      return Buffer.from(file.bytes);
    };
    const sampleSvg = () => reader.evaluate(async code => {
      const platform = (window as unknown as { platform: PlatformAPI }).platform;
      return (await platform.renderer.render('mermaid', code)).svg;
    }, flow);
    assert.equal((await saveFigure('PNG')).toString('base64'), originalImage);
    const originalSvg = await saveFigure('SVG');
    assert.equal(String(originalSvg), await sampleSvg());
    await choose(/DOCX/);
    await waitPermission();
    await evalJs(popup, SET_STORAGE_JS, { ...initial, mermaidPalette: 'dark', mermaidLook: 'neo' });
    await open('replacement.md', content('Replacement document'));
    const first = await finish();
    assert.match(first.filename, /original.*\.docx$/i);
    const docx = unzipSync(first.bytes);
    assert.match(strFromU8(docx['word/document.xml']), /Original document/);
    const originalDocxImage = Object.entries(docx).find(([name]) => name.startsWith('word/media/') && name.endsWith('.png'));
    assert.ok(originalDocxImage);
    assert.equal(Buffer.from(originalDocxImage[1]).toString('base64'), originalImage);
    await painted('dark', 'neo');
    const neoImage = await shown();
    assert.notEqual(neoImage, originalImage);
    assert.equal((await saveFigure('PNG')).toString('base64'), neoImage);
    const neoSvg = await saveFigure('SVG');
    assert.equal(String(neoSvg), await sampleSvg());
    assert.notDeepEqual(neoSvg, originalSvg);

    await choose(/HTML/);
    await waitPermission();
    await open('third.md', content('Third document'));
    const html = await finish();
    assert.match(html.filename, /replacement.*\.html$/i);
    assert.match(strFromU8(html.bytes), /Replacement document/);
    assert.ok(strFromU8(html.bytes).includes(neoImage));
    assert.doesNotMatch(strFromU8(html.bytes), />Third document</);

    await choose(/EPUB/i);
    await waitPermission();
    const epub = unzipSync((await finish()).bytes);
    const epubImages = Object.entries(epub).filter(([name]) => name.endsWith('.png'));
    assert.ok(epubImages.some(([, bytes]) => Buffer.from(bytes).toString('base64') === neoImage));

    await evalJs(reader, `() => {
      window.print = () => window.dispatchEvent(new Event('beforeprint'));
      window.postMessage({ type: 'EXPORT_REQUEST', requestId: 'mermaid-pdf', format: 'pdf' }, '*');
    }`);
    await reader.locator('#mv-print-snapshot').waitFor({ state: 'attached' });
    await evalJs(popup, SET_STORAGE_JS, initial);
    await open('fourth.md', content('Fourth document'));
    assert.match(await reader.locator('#mv-print-snapshot h1').textContent() ?? '', /Third document/);
    assert.equal(await reader.locator('#mv-print-snapshot .diagram-block img').getAttribute('src'), 'data:image/png;base64,' + neoImage);
    const cdp = await context.newCDPSession(reader);
    const printed = await cdp.send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true });
    await cdp.detach();
    await evalJs(reader, "() => window.dispatchEvent(new Event('afterprint'))");
    await reader.locator('#mv-print-snapshot').waitFor({ state: 'detached' });
    await painted('forest', 'handDrawn');
    const pdfBytes = Buffer.from(printed.data, 'base64');
    const artifacts = path.resolve('test-results', 'browser-mermaid-export');
    await fs.mkdir(artifacts, { recursive: true });
    const browser = process.env.MV_CHROME_EXECUTABLE?.toLowerCase().includes('msedge') ? 'edge' : 'chrome';
    await fs.writeFile(path.join(artifacts, `${browser}.pdf`), pdfBytes);
    const pdf = pdfBytes.toString('latin1');
    assert.ok(pdf.startsWith('%PDF-'));
    // Skia stores the opaque Mermaid PNG as a Flate-compressed PDF image.
    // Its first pixel carries the dark palette's background color.
    const images = Array.from(pdf.matchAll(/\d+ 0 obj\r?\n<<((?:(?!endobj)[\s\S])*?)>>\s+stream\r?\n/g))
      .filter(([, fields]) => fields.includes('/Subtype /Image') && fields.includes('/Filter /FlateDecode'));
    assert.equal(images.length, 1);
    const [header, fields] = images[0];
    const length = Number(fields.match(/\/Length (\d+)/)?.[1]);
    assert.ok(length > 0);
    const start = images[0].index! + header.length;
    const pixels = unzlibSync(Buffer.from(pdf.slice(start, start + length), 'latin1'));
    assert.deepEqual(Array.from(pixels.slice(0, 3)), [31, 32, 32]);
  } finally {
    await harness.close();
  }
});

test('Chromium previews Mermaid per reader and synchronizes only saved changes', {
  timeout: 120000,
  skip: process.env.MV_SKIP_EXT_TESTS === '1',
}, async () => {
  const harness = await launchExtensionContext('documd-mermaid-preview-');
  try {
    const { context, extensionId } = harness;
    const origin = 'chrome-extension://' + extensionId;
    const popup = await context.newPage();
    await popup.goto(origin + '/ui/popup/popup.html');
    await evalJs(popup, SET_STORAGE_JS, { themeId: 'default', mermaidPalette: 'inherit', mermaidLook: 'inherit' });
    await popup.click('[data-tab="theme"]');
    const popupLook = popup.locator('#mermaid-appearance-settings [data-mermaid-field="look"]');
    await popupLook.waitFor();
    const code = 'flowchart LR\n A([Submit]) --> B{Check}\n B --> C[Publish]';
    const documentCode = '# Drawing test\n\n```mermaid\n' + code + '\n```\n\n'
      + '```mermaid\n---\nconfig:\n  theme: forest\n---\n' + code + '\n```\n\n'
      + '```dot\ndigraph Sample { a -> b }\n```';
    async function reader(filename: string, content: string) {
      const page = await context.newPage();
      await page.goto(origin + '/ui/workspace/viewer-embed.html');
      await waitFor(page, VIEWER_EMBED_READY_JS);
      await evalJs(page, POST_OPEN_DOCUMENT_JS, { type: 'OPEN_DOCUMENT', filename, content, fileDir: '' });
      await page.locator('#markdown-content .diagram-block img').first().waitFor();
      return page;
    }
    const first = await reader('drawing.md', documentCode);
    const second = await reader('diagram.mmd', code);
    const paint = async (page: typeof first, palette: string, look: string) => {
      await waitFor(page, `() => {
        const figure = document.querySelector('#markdown-content .diagram-block');
        return figure?.dataset.mermaidPalette === ${JSON.stringify(palette)} && figure.dataset.mermaidLook === ${JSON.stringify(look)};
      }`);
    };
    const panel = first.locator('#mermaid-appearance-dialog');
    const palette = panel.locator('[data-mermaid-field="palette"]');
    const look = panel.locator('[data-mermaid-field="look"]');
    await first.locator('#markdown-content [data-plugin-type="dot"] img').waitFor();
    await evalJs(first, `() => {
      window.originalHeading = document.querySelector('#markdown-content h1');
      window.originalDot = document.querySelector('#markdown-content [data-plugin-type="dot"] img');
    }`);
    await first.click('#mermaid-appearance-btn');
    await panel.locator('img').waitFor();
    await palette.selectOption('dark');
    await look.selectOption('handDrawn');
    await paint(first, 'dark', 'handDrawn');
    await paint(second, 'inherit', 'inherit');
    assert.equal(await evalJs(first, `() => document.querySelector('#markdown-content h1') === window.originalHeading`), true);
    assert.equal(await evalJs(first, `() => document.querySelector('#markdown-content [data-plugin-type="dot"] img') === window.originalDot`), true);
    await waitFor(first, `() => /source|源码/i.test(document.querySelector('#mermaid-appearance-dialog .mermaid-appearance-notes')?.textContent ?? '')`);
    await first.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    await paint(first, 'inherit', 'inherit');

    await first.click('#mermaid-appearance-btn');
    await palette.selectOption('neutral');
    await popupLook.selectOption('neo');
    await paint(first, 'neutral', 'neo');
    await paint(second, 'inherit', 'neo');
    assert.equal(await palette.inputValue(), 'neutral');
    assert.equal(await look.inputValue(), 'neo');
    await panel.locator('footer button').last().click();
    await panel.waitFor({ state: 'hidden' });
    await paint(second, 'neutral', 'neo');

    await first.click('#mermaid-appearance-btn');
    await palette.selectOption('dark');
    await paint(first, 'dark', 'neo');
    await evalJs(first, POST_OPEN_DOCUMENT_JS, { type: 'OPEN_DOCUMENT', filename: 'next.mmd', content: code + '\n B --> D[Revise]', fileDir: '' });
    await panel.waitFor({ state: 'hidden' });
    await waitFor(first, `() => document.documentElement.dataset.viewerFilename === 'next.mmd'`);
    await paint(first, 'neutral', 'neo');
    await first.locator('#mermaid-appearance-btn').waitFor();

    await first.emulateMedia({ colorScheme: 'light' });
    await evalJs(popup, SET_STORAGE_JS, {
      themeId: 'default', documentThemeMode: 'system', lightThemeId: 'default', darkThemeId: 'midnight',
      mermaidPalette: 'inherit', mermaidLook: 'neo',
    });
    const actualPalette = (palette: 'default' | 'dark') => waitFor(first, `() => {
      const figure = document.querySelector('#markdown-content .diagram-block');
      return JSON.parse(figure?.dataset.mermaidAppearance ?? '{}').palette === '${palette}';
    }`);
    await actualPalette('default');
    await first.emulateMedia({ colorScheme: 'dark' });
    await actualPalette('dark');
    await paint(first, 'inherit', 'neo');
  } finally { await harness.close(); }
});
