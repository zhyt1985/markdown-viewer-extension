import type { Mermaid, MermaidConfig } from 'mermaid';
import type { RendererThemeConfig, RenderResult } from '../types/render';
import { hashCode } from '../utils/hash';
import { mermaidDocumentAppearance, normalizeMermaidDiagramType, resolveMermaidAppearance } from '../utils/mermaid-appearance';
import { BaseRenderer } from './base-renderer';
import { applyRoughEffect } from './libs/rough-svg';

type MermaidAPI = Pick<Mermaid, 'initialize' | 'parse' | 'render'>;
const DEFAULT_FONT = "'SimSun', 'Times New Roman', Times, serif";
// Mermaid.render handles oversize diagrams itself. Avoid parsing those twice.
const MAX_PARSE_SIZE = 50_000;
// Mermaid.initialize and the diagram parsers share state within this host.
let pendingMermaidRender = Promise.resolve();

function getMermaid(): MermaidAPI {
  const mermaid = (window as unknown as { mermaid?: MermaidAPI }).mermaid;
  if (!mermaid) throw new Error('Mermaid library not loaded');
  return mermaid;
}

function nextFrame(): Promise<void> {
  return new Promise(resolve => {
    // Offscreen Chromium can suspend requestAnimationFrame.
    const fallback = setTimeout(resolve, 16);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        clearTimeout(fallback);
        resolve();
      });
    }
  });
}

async function waitForSvgSize(svg: SVGSVGElement): Promise<{ width: number; height: number }> {
  const deadline = Date.now() + 1000;
  while (Date.now() < deadline) {
    svg.getBoundingClientRect();
    const bounds = svg.viewBox.baseVal;
    const width = bounds.width || Number.parseFloat(svg.getAttribute('width') || '');
    const height = bounds.height || Number.parseFloat(svg.getAttribute('height') || '');
    if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) return { width, height };
    await nextFrame();
  }
  throw new Error('Mermaid SVG size is not ready');
}

export class MermaidRenderer extends BaseRenderer {
  constructor() {
    super('mermaid');
  }

  render(code: string, themeConfig: RendererThemeConfig | null): Promise<RenderResult> {
    const result = pendingMermaidRender.then(() => this.renderDiagram(code, themeConfig)).catch((error: unknown) => {
      if (error instanceof Error) throw error;
      const detail = typeof error === 'object' && error !== null
        ? (error as { message?: unknown; str?: unknown }).message ?? (error as { str?: unknown }).str : error;
      throw new Error(typeof detail === 'string' && detail ? detail : 'Mermaid could not render the diagram');
    });
    pendingMermaidRender = result.then(() => {}, () => {});
    return result;
  }

  private async renderDiagram(code: string, themeConfig: RendererThemeConfig | null): Promise<RenderResult> {
    this.validateInput(code);
    code = code.replace(/\\n/g, '<br>');
    const mermaid = getMermaid();
    const inherited = mermaidDocumentAppearance(themeConfig);
    const preferences = themeConfig?.mermaid;
    const fontFamily = themeConfig?.fontFamily || DEFAULT_FONT;
    const handDrawnSeed = preferences ? (Number.parseInt(hashCode(code), 16) >>> 1) || 1 : undefined;
    const config: MermaidConfig = {
      startOnLoad: false,
      securityLevel: 'loose',
      theme: preferences && preferences.palette !== 'inherit' ? preferences.palette : inherited.palette,
      look: preferences && preferences.look !== 'inherit' ? preferences.look : inherited.look,
      ...(handDrawnSeed === undefined ? {} : { handDrawnSeed }),
      themeVariables: { fontFamily, background: 'transparent' },
      flowchart: { htmlLabels: true, curve: 'basis' },
    };
    mermaid.initialize(config);
    this._initialized = true;

    const parsed = preferences && code.length <= MAX_PARSE_SIZE ? await mermaid.parse(code) : undefined;
    const type = parsed && normalizeMermaidDiagramType(parsed.diagramType);
    const resolved = parsed && type ? resolveMermaidAppearance(themeConfig, type, parsed.config) : undefined;
    if (resolved && resolved.hostLook !== config.look) mermaid.initialize({ ...config, look: resolved.hostLook });

    const container = this.createContainer();
    container.style.cssText = 'position: absolute; left: -9999px; top: -9999px; display: inline-block; background: transparent; padding: 0; margin: 0;';
    try {
      const id = 'mermaid-diagram-' + Date.now() + '-' + Math.random().toString(36).slice(2, 11);
      const { svg } = await mermaid.render(id, code, container);
      container.innerHTML = svg;
      const svgElement = container.querySelector('svg');
      if (!svgElement || svg.length < 100) throw new Error('Generated Mermaid SVG is missing or empty');

      const serializer = new XMLSerializer();
      // XML serialization preserves the namespaces required when SVG is loaded as an image.
      const vector = serializer.serializeToString(svgElement);
      const size = await waitForSvgSize(svgElement);
      if (document.fonts?.ready) {
        await Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 800))]);
      }
      const width = Math.ceil(size.width);
      const height = Math.ceil(size.height);
      const scale = this.clampCanvasDimensions(width, height, this.calculateCanvasScale(themeConfig));

      const appearance = resolved?.appearance;
      const look = appearance?.look ?? inherited.look;
      const legacyHeader = type ? '' : code.trimStart().toLowerCase();
      const sequence = type === 'sequence' || legacyHeader.startsWith('sequencediagram');
      const hasArrows = type ? ['flowchart', 'class', 'state'].includes(type)
        : /^(flowchart|graph|classdiagram|statediagram)/.test(legacyHeader);
      const roughSeed = parsed?.config.handDrawnSeed ?? handDrawnSeed ?? 0;
      let processedSvg = look === 'handDrawn' && (sequence || hasArrows)
        ? applyRoughEffect(vector, { markersOnly: !sequence, seed: roughSeed }) : vector;

      if (appearance?.paletteSource === 'preference' && parsed?.config.themeVariables?.background === undefined) {
        // Insert after RoughSVG so the paper itself never receives sketch strokes.
        container.innerHTML = processedSvg;
        const root = container.querySelector('svg')!;
        const bounds = root.viewBox.baseVal;
        const background = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        background.setAttribute('x', String(bounds.x));
        background.setAttribute('y', String(bounds.y));
        background.setAttribute('width', String(bounds.width || size.width));
        background.setAttribute('height', String(bounds.height || size.height));
        background.style.fill = appearance.palette === 'dark' ? '#1f2020' : '#ffffff';
        root.prepend(background);
        processedSvg = serializer.serializeToString(root);
      }

      const canvas = await this.renderSvgToCanvas(processedSvg, width * scale, height * scale, fontFamily);
      return {
        base64: canvas.toDataURL('image/png', 1.0).replace(/^data:image\/png;base64,/, ''),
        width: canvas.width,
        height: canvas.height,
        format: 'png',
        svg: processedSvg,
        ...(appearance ? { mermaidAppearance: appearance, mermaidPreferences: preferences } : {}),
      };
    } finally {
      this.removeContainer(container);
    }
  }
}
