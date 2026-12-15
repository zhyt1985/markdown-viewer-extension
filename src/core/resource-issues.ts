import type { RenderDiagnostic } from './render-diagnostics';

export interface ResourceIssue {
  line: number | null;
  label: string;
  message: string;
}

export function sourceLineOf(node: HTMLElement, relative = false): number | null {
  const line = Number(node.dataset.sourceLine);
  if (!Number.isSafeInteger(line) || line < 1) return null;
  const start = relative ? Number(node.closest('.md-block[data-line]')?.getAttribute('data-line')) || 0 : 0;
  return line + start;
}

export function resourceIssues(content: HTMLElement, imageError: (label: string) => string,
  diagnostics?: readonly RenderDiagnostic[]): ResourceIssue[] {
  const issues: ResourceIssue[] = [];
  for (const image of content.querySelectorAll<HTMLImageElement>('img[src], img[srcset]')) {
    if (!image.complete || image.naturalWidth) continue;
    const diagram = image.closest<HTMLElement>('[data-plugin-rendered],.diagram-block');
    const source = image.getAttribute('src') || image.getAttribute('srcset') || '';
    const label = (/^(?:data|blob):/i.test(source) ? image.alt : source.replace(/^(?:documd:\/\/viewer\/document\/[a-f0-9-]+\/)/i, ''))
      .slice(0, 320) || image.alt || 'Image';
    issues.push({ line: diagram ? sourceLineOf(diagram) : sourceLineOf(image, true), label, message: imageError(image.alt || label) });
  }
  if (diagnostics) {
    for (const diagnostic of diagnostics) {
      if (diagnostic.kind === 'block-superseded') continue;
      issues.push({ line:diagnostic.line ?? null, label:diagnostic.type || '', message:diagnostic.message });
    }
  } else {
    for (const error of content.querySelectorAll<HTMLElement>('.mv-plugin-error')) {
      issues.push({ line:sourceLineOf(error), label:error.dataset.pluginType || '', message:error.textContent?.trim() || '' });
    }
  }
  return issues.slice(0, 100);
}
