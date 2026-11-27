import type { RenderResult } from '../types/render';
import { sameMermaidPreferences, type MermaidAppearance, type MermaidPreferences } from '../utils/mermaid-appearance';
import { registerDiagramExport } from './diagram-export-registry';

type MermaidFigureResult = Pick<RenderResult, 'base64' | 'width' | 'svg' | 'mermaidAppearance' | 'mermaidPreferences'>;
const sources = new WeakMap<Element, Map<string, string>>();

export function resetMermaidFigures(container: HTMLElement): void {
  sources.delete(container);
}

function setAppearance(element: HTMLElement, result: MermaidFigureResult): void {
  const { mermaidAppearance: appearance, mermaidPreferences } = result;
  if (!appearance || !mermaidPreferences) return;
  element.dataset.mermaidAppearance = JSON.stringify(appearance);
  element.dataset.mermaidPalette = mermaidPreferences.palette;
  element.dataset.mermaidLook = mermaidPreferences.look;
}

export function trackMermaidFigure(element: HTMLElement, content: string, result: MermaidFigureResult): void {
  const root = element.closest('.markdown-viewer-content, #markdown-content');
  const key = element.dataset.sourceHash;
  if (!root || !key || !result.mermaidAppearance) return;
  let entries = sources.get(root);
  if (!entries) sources.set(root, entries = new Map());
  entries.set(key, content);
  setAppearance(element, result);
}

export function figureMermaidAppearance(element: Element): MermaidAppearance | undefined {
  const json = (element as HTMLElement).dataset.mermaidAppearance;
  if (!json) return;
  try { return JSON.parse(json); } catch { return undefined; }
}

export function mermaidFigureNotes(root: HTMLElement, describe: (value: MermaidAppearance) => string): string[] {
  const notes = new Set<string>();
  for (const figure of root.querySelectorAll<HTMLElement>('.diagram-block[data-mermaid-appearance]')) {
    const appearance = figureMermaidAppearance(figure);
    const text = appearance ? describe(appearance) : '';
    const image = figure.querySelector('img');
    if (text) {
      image?.setAttribute('aria-description', text);
      notes.add(text);
    } else image?.removeAttribute('aria-description');
  }
  return [...notes];
}

export async function refreshMermaidFigures(
  root: HTMLElement,
  preferences: MermaidPreferences,
  render: (code: string) => Promise<MermaidFigureResult>,
  current: () => boolean,
  commit: (apply: () => void) => void,
  imageReplaced?: (oldImage: HTMLImageElement) => void,
): Promise<number> {
  const entries = sources.get(root);
  if (!entries) return 0;
  const figures = Array.from(root.querySelectorAll<HTMLElement>('.diagram-block[data-mermaid-appearance]'));
  const results = new Map<string, MermaidFigureResult | null>();
  const changes: (() => void)[] = [];
  let failures = 0;
  for (const figure of figures) {
    if (!current()) return 0;
    const { sourceHash, mermaidPalette, mermaidLook } = figure.dataset;
    const image = figure.querySelector('img');
    const code = entries.get(sourceHash ?? '');
    if (!sourceHash || !code || !image || (mermaidPalette === preferences.palette && mermaidLook === preferences.look)) continue;
    if (!results.has(sourceHash)) {
      try { results.set(sourceHash, await render(code)); }
      catch { results.set(sourceHash, null); }
    }
    if (!current()) return 0;
    const result = results.get(sourceHash);
    if (!result?.base64 || !sameMermaidPreferences(result.mermaidPreferences, preferences)) { failures++; continue; }
    const replacement = image.cloneNode(false) as HTMLImageElement;
    replacement.src = `data:image/png;base64,${result.base64}`;
    // Desktop may have temporarily downsampled the previous reading image.
    replacement.style.removeProperty('aspect-ratio');
    try { await replacement.decode(); }
    catch { failures++; continue; }
    changes.push(() => {
      if (!root.contains(figure) || image.parentElement !== figure) return;
      figure.style.width = `${Math.round(result.width / 4)}px`;
      image.replaceWith(replacement);
      imageReplaced?.(image);
      setAppearance(figure, result);
      registerDiagramExport(sourceHash, { pluginType: 'mermaid', svg: result.svg }, figure);
    });
  }
  if (current() && changes.length) commit(() => changes.forEach(apply => apply()));
  return failures;
}

export function keepDiagramScroll(root: HTMLElement, scroller: HTMLElement | null, change: () => void): void {
  const viewportTop = scroller?.getBoundingClientRect().top ?? 0;
  const anchor = Array.from(root.querySelectorAll('.md-block')).find(block => block.getBoundingClientRect().bottom > viewportTop);
  const top = anchor?.getBoundingClientRect().top;
  change();
  if (scroller && anchor && top !== undefined) scroller.scrollTop += anchor.getBoundingClientRect().top - top;
}
