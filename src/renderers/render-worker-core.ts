/**
 * Shared Render Worker Core
 * 
 * Platform-agnostic rendering logic shared between:
 * - Chrome extension's offscreen document (render-worker-chrome.js)
 * - Mobile WebView's render iframe (render-worker-mobile.js)
 * 
 * Each platform provides its own message adapter that calls these functions.
 */

import { renderers } from './index';
import type { BaseRenderer } from './base-renderer';
import type { RendererThemeConfig, RenderResult } from '../types/index';

// ============================================================================
// Type Definitions
// ============================================================================

/**
 * Render request options
 */
export interface RenderRequest {
  renderType: string;
  input: string | object;
  themeConfig?: RendererThemeConfig | null;
}

/**
 * Init options
 */
interface InitOptions {
  canvas?: HTMLCanvasElement;
}

// ============================================================================
// State and Maps
// ============================================================================

// Create renderer map for quick lookup
const rendererMap = new Map<string, BaseRenderer>(
  renderers.map(r => [r.type, r])
);

// Store current theme configuration
let currentThemeConfig: RendererThemeConfig | null = null;

const fontLoads = new Map<string, Promise<void>>();

// ============================================================================
// Functions
// ============================================================================

/**
 * Inject external font stylesheet <link> into the document.
 * Deduplicates by URL.
 */
function injectFontUrl(url: string | undefined): Promise<void> | undefined {
  if (!url || typeof document === 'undefined') return;
  const pending = fontLoads.get(url);
  if (pending) return pending;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = url;
  // Wait for the stylesheet to load, then wait for fonts to finish loading
  const loaded = new Promise<void>((resolve) => {
    link.onload = () => {
      (document.fonts?.ready ?? Promise.resolve()).then(() => resolve());
    };
    link.onerror = () => {
      resolve();
    };
  });
  fontLoads.set(url, loaded);
  document.head.appendChild(link);
  return loaded;
}

/**
 * Set theme configuration
 * @param config - Theme configuration
 */
export function setThemeConfig(config: RendererThemeConfig): void {
  currentThemeConfig = config;
  injectFontUrl(config.fontUrl);
}

/**
 * Get current theme configuration
 * @returns Current theme config
 */
export function getThemeConfig(): RendererThemeConfig | null {
  return currentThemeConfig;
}

/**
 * Handle render request
 * @param options - Render options
 * @returns Render result with base64, width, height
 */
export async function handleRender({ renderType, input, themeConfig }: RenderRequest): Promise<RenderResult> {
  // Omitted config uses the host default. A supplied config belongs to this request only.
  const requestConfig = themeConfig === undefined ? currentThemeConfig : themeConfig;
  await injectFontUrl(requestConfig?.fontUrl);

  // Find renderer
  const renderer = rendererMap.get(renderType);
  if (!renderer) {
    throw new Error(`No renderer found for type: ${renderType}`);
  }

  // Perform render with current theme config
  const result = await renderer.render(input, requestConfig);
  if (!result) {
    throw new Error('Renderer returned empty result');
  }
  return result;
}

/**
 * Get list of available renderer types
 * @returns Array of renderer type names
 */
export function getAvailableRenderers(): string[] {
  return Array.from(rendererMap.keys());
}

/**
 * Check if a renderer type is available
 * @param type - Renderer type
 * @returns True if renderer exists
 */
export function hasRenderer(type: string): boolean {
  return rendererMap.has(type);
}

/**
 * Initialize render environment
 * Call this on DOM ready to optimize canvas performance
 * @param options - Initialization options
 */
export function initRenderEnvironment({ canvas }: InitOptions = {}): void {
  // Pre-initialize canvas context for better performance
  if (canvas) {
    canvas.getContext('2d', { willReadFrequently: true });
  }

  // Initialize Mermaid if available
  if (typeof window !== 'undefined') {
    const win = window as unknown as { mermaid?: { initialize: (config: object) => void } };
    if (win.mermaid && typeof win.mermaid.initialize === 'function') {
      win.mermaid.initialize({
        startOnLoad: false,
        theme: 'default',
        securityLevel: 'loose',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
      });
    }
  }
}

// Message type constants for consistency
export const MessageTypes = {
  // Requests
  RENDER_DIAGRAM: 'RENDER_DIAGRAM',
  SET_THEME_CONFIG: 'SET_THEME_CONFIG',
  PING: 'PING',
  
  // Responses
  RESPONSE: 'RESPONSE',
  
  // Lifecycle
  READY: 'READY',
  READY_ACK: 'READY_ACK',
  ERROR: 'ERROR'
} as const;

export type MessageType = typeof MessageTypes[keyof typeof MessageTypes];
