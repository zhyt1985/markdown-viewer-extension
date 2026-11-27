import type { MermaidConfig } from 'mermaid';
import type { RendererThemeConfig } from '../types/render';
import { normalizeSetting, type SettingTypes } from '../types/settings';

export interface MermaidPreferences {
  palette: SettingTypes['mermaidPalette'];
  look: SettingTypes['mermaidLook'];
}
export const mermaidSettingsKeys = ['mermaidPalette', 'mermaidLook'] as const;
export type MermaidSettingsPatch = Partial<Pick<SettingTypes, typeof mermaidSettingsKeys[number]>>;

export function sameMermaidPreferences(a?: MermaidPreferences, b?: MermaidPreferences): boolean {
  return a?.palette === b?.palette && a?.look === b?.look;
}

export function mermaidSettingsPatch(before: MermaidPreferences, after: MermaidPreferences): MermaidSettingsPatch {
  return {
    ...(before.palette !== after.palette ? { mermaidPalette: after.palette } : {}),
    ...(before.look !== after.look ? { mermaidLook: after.look } : {}),
  };
}

type MermaidPalette = NonNullable<MermaidConfig['theme']>;
type MermaidLook = NonNullable<MermaidConfig['look']>;
type AppearanceSource = 'document' | 'preference' | 'source';

export interface MermaidAppearance {
  palette: MermaidPalette;
  look: MermaidLook;
  paletteSource: AppearanceSource;
  lookSource: AppearanceSource;
  lookFallback?: true;
}

const sourcePalettes: ReadonlySet<MermaidPalette> = new Set([
  'default', 'forest', 'neutral', 'dark', 'base', 'neo', 'neo-dark',
  'redux', 'redux-dark', 'redux-color', 'redux-dark-color', 'null',
]);

export function readMermaidPreferences(settings: { mermaidPalette?: unknown; mermaidLook?: unknown }): MermaidPreferences {
  return {
    palette: normalizeSetting('mermaidPalette', settings.mermaidPalette),
    look: normalizeSetting('mermaidLook', settings.mermaidLook),
  };
}

export function mermaidCacheIdentity(config?: RendererThemeConfig | null) {
  const prefs = config?.mermaid;
  return prefs ? ['mermaid-appearance-v2', prefs.palette, prefs.look, config.fontUrl ?? ''] as const : undefined;
}

export function normalizeMermaidDiagramType(type: string): string {
  switch (type) {
    case 'flowchart-v2':
    case 'flowchart-elk': return 'flowchart';
    case 'classDiagram':
    case 'classDiagram-v2': return 'class';
    case 'stateDiagram':
    case 'stateDiagram-v2': return 'state';
    default: return type;
  }
}

export function mermaidDocumentAppearance(config: RendererThemeConfig | null) {
  return {
    palette: config?.colorSchema === 'dark' ? 'dark' : 'default',
    look: config?.diagramStyle === 'handDrawn' ? 'handDrawn' : 'classic',
  } as const;
}

export function resolveMermaidAppearance(
  config: RendererThemeConfig | null,
  diagramType: string,
  source: Pick<MermaidConfig, 'theme' | 'look'>,
): { appearance: MermaidAppearance; hostLook: MermaidLook } {
  if (source.theme !== undefined && !sourcePalettes.has(source.theme)) {
    throw new Error('Unsupported Mermaid theme in diagram source');
  }
  if (source.look !== undefined && source.look !== 'classic' && source.look !== 'handDrawn' && source.look !== 'neo') {
    throw new Error('Unsupported Mermaid look in diagram source');
  }

  const inherited = mermaidDocumentAppearance(config);
  const preferences = config?.mermaid;
  const palette = preferences?.palette === 'inherit' ? undefined : preferences?.palette;
  const look = preferences?.look === 'inherit' ? undefined : preferences?.look;
  const supportsLook = look === 'classic' || ['flowchart', 'er', 'sequence'].includes(diagramType);
  const hostLook = diagramType === 'gantt' ? 'classic' : (supportsLook ? look : undefined) ?? inherited.look;
  const requestedLook = source.look ?? look;
  const actualLook = diagramType === 'gantt' ? 'classic' : source.look ?? hostLook;
  const lookFallback = requestedLook !== undefined && actualLook !== requestedLook;
  return {
    hostLook,
    appearance: {
      palette: source.theme ?? palette ?? inherited.palette,
      look: actualLook,
      paletteSource: source.theme !== undefined ? 'source' : palette !== undefined ? 'preference' : 'document',
      lookSource: source.look !== undefined ? 'source' : look !== undefined && !lookFallback ? 'preference' : 'document',
      ...(lookFallback ? { lookFallback: true } : {}),
    },
  };
}
