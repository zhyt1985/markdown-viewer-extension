/**
 * Diagram Export Registry
 *
 * Global registry for diagram intermediate formats (SVG, DrawIO XML).
 * Populated during render, consumed by image context menu for export options.
 * Keyed by sourceHash (content-hash used for DOM diff matching).
 */

export interface DiagramExportData {
  pluginType: string;
  svg?: string;
  drawioXml?: string;
}

const registry = new Map<string, DiagramExportData>();
const mermaidFigures = new WeakMap<Element, DiagramExportData>();

/**
 * Register export data for a rendered diagram
 */
export function registerDiagramExport(sourceHash: string, data: DiagramExportData, figure?: Element | null): void {
  registry.set(sourceHash, data);
  if (figure && data.pluginType === 'mermaid') mermaidFigures.set(figure, data);
}

/**
 * Get export data for a diagram by sourceHash
 */
export function getDiagramExport(sourceHash: string, figure?: Element | null): DiagramExportData | undefined {
  const rendered = figure && mermaidFigures.get(figure);
  if (rendered) return rendered;
  return registry.get(sourceHash);
}

/**
 * Clear all export data (e.g., on document change)
 */
export function clearDiagramExports(): void {
  registry.clear();
}
