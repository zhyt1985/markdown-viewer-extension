import type { RenderResult } from '../types/render';
import { mermaidSettingsPatch, sameMermaidPreferences, type MermaidAppearance, type MermaidPreferences, type MermaidSettingsPatch } from '../utils/mermaid-appearance';

const palettes = {
  inherit: ['跟随文档主题', 'Follow document theme'], default: ['默认', 'Default'],
  forest: ['森林', 'Forest'], neutral: ['黑白', 'Monochrome'], dark: ['深色', 'Dark'],
} satisfies Record<MermaidPreferences['palette'], string[]>;
const looks = {
  inherit: palettes.inherit, classic: ['经典', 'Classic'], handDrawn: ['手绘', 'Hand-drawn'], neo: ['现代', 'Neo'],
} satisfies Record<MermaidPreferences['look'], string[]>;

export function mermaidAppearanceTitle(locale: string): string {
  return locale.toLowerCase().startsWith('zh') ? 'Mermaid 图表外观' : 'Mermaid appearance';
}

export function describeMermaidAppearance(appearance: MermaidAppearance, locale: string): string {
  const chinese = locale.toLowerCase().startsWith('zh');
  const look = (looks[appearance.look] ?? looks.classic)[chinese ? 0 : 1];
  const notes = [];
  if (appearance.paletteSource === 'source') notes.push(chinese ? '配色由图表源码指定' : 'Palette set in diagram source');
  if (appearance.lookSource === 'source') notes.push(chinese ? '画法由图表源码指定' : 'Drawing style set in diagram source');
  if (appearance.lookFallback) notes.push(chinese ? `此图使用${look}画法` : `This diagram uses ${look}`);
  return notes.join(chinese ? '。' : '. ');
}

export function mountMermaidControls(
  root: HTMLElement, locale: string, initial: MermaidPreferences, changed: (values: MermaidPreferences) => void,
) {
  const language = locale.toLowerCase().startsWith('zh') ? 0 : 1;
  function field(name: 'palette' | 'look', title: string, options: Record<string, string[]>) {
    const label = document.createElement('label');
    label.className = 'mermaid-appearance-control';
    const caption = document.createElement('span');
    caption.textContent = title;
    const select = document.createElement('select');
    select.dataset.mermaidField = name;
    for (const [value, labels] of Object.entries(options)) select.add(new Option(labels[language], value));
    label.append(caption, select);
    root.append(label);
    select.onchange = () => changed({ palette: palette.value as MermaidPreferences['palette'], look: look.value as MermaidPreferences['look'] });
    return select;
  }
  const palette = field('palette', language === 0 ? '配色' : 'Palette', palettes);
  const look = field('look', language === 0 ? '画法' : 'Drawing style', looks);
  function setValues(values: MermaidPreferences) {
    palette.value = values.palette;
    look.value = values.look;
  }
  setValues(initial);
  return { setValues, setDisabled(disabled: boolean) { palette.disabled = look.disabled = disabled; } };
}

interface MermaidDialogOptions {
  launcher: HTMLElement;
  locale: string;
  saved: MermaidPreferences;
  className?: string;
  preview(values: MermaidPreferences, code: string, current: () => boolean): Promise<{ sample: RenderResult; notes: string[]; failures: number }>;
  save(patch: MermaidSettingsPatch): Promise<void>;
  onClose(): void;
}

export function openMermaidAppearanceDialog(options: MermaidDialogOptions) {
  const { launcher, locale } = options;
  const chinese = locale.toLowerCase().startsWith('zh');
  const dialog = document.createElement('dialog');
  dialog.id = 'mermaid-appearance-dialog';
  dialog.className = options.className ?? '';
  const title = document.createElement('h2');
  title.textContent = mermaidAppearanceTitle(locale);
  title.id = 'mermaid-appearance-title';
  dialog.setAttribute('aria-labelledby', title.id);
  const body = document.createElement('div');
  const sample = document.createElement('img');
  sample.className = 'mermaid-appearance-sample';
  sample.alt = chinese ? '流程图外观示例' : 'Flowchart appearance sample';
  sample.hidden = true;
  const notes = document.createElement('ul');
  notes.className = 'mermaid-appearance-notes';
  notes.hidden = true;
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const footer = document.createElement('footer');
  const cancel = document.createElement('button');
  cancel.textContent = chinese ? '取消' : 'Cancel';
  cancel.className = 'shell-secondary';
  const apply = document.createElement('button');
  apply.textContent = chinese ? '应用' : 'Apply';
  apply.className = 'shell-primary';
  footer.append(cancel, apply);
  dialog.append(title, body, sample, notes, status, footer);

  const code = chinese
    ? 'flowchart LR\n A([提交]) --> B{审核}\n B -->|通过| C[发布]\n B -->|退回| D[修订]'
    : 'flowchart LR\n A([Submit]) --> B{Review}\n B -->|Approve| C[Publish]\n B -->|Return| D[Revise]';
  let saved = options.saved;
  let draft = { ...saved };
  let revision = 0;
  let saving = false;
  const controls = mountMermaidControls(body, locale, draft, values => { draft = values; void preview(); });

  async function preview() {
    const request = ++revision;
    const current = () => dialog.open && request === revision;
    apply.disabled = true;
    status.textContent = chinese ? '正在试览…' : 'Updating preview…';
    try {
      const result = await options.preview(draft, code, current);
      if (!current()) return;
      if (!result.sample.base64) throw Error('Missing Mermaid sample');
      sample.src = `data:image/png;base64,${result.sample.base64}`;
      sample.dataset.dark = String(result.sample.mermaidAppearance?.palette === 'dark');
      sample.hidden = false;
      notes.replaceChildren(...result.notes.map(text => {
        const li = document.createElement('li');
        li.textContent = text;
        return li;
      }));
      notes.hidden = !notes.childElementCount;
      if (result.failures) throw Error('Mermaid figure could not be updated');
      status.textContent = '';
      apply.disabled = saving || sameMermaidPreferences(saved, draft);
    } catch {
      if (current()) status.textContent = chinese ? '图表试览失败，已保留上次可用的图表。' : 'Preview failed. The last working diagrams are still displayed.';
    }
  }

  cancel.onclick = () => dialog.close();
  dialog.oncancel = event => { if (saving) event.preventDefault(); };
  dialog.onclose = () => {
    revision++;
    dialog.remove();
    if (launcher.isConnected) launcher.focus({ preventScroll: true });
    options.onClose();
  };
  apply.onclick = async () => {
    saving = true;
    apply.disabled = cancel.disabled = true;
    controls.setDisabled(true);
    try {
      await options.save(mermaidSettingsPatch(saved, draft));
      dialog.close();
    } catch {
      if (dialog.open) status.textContent = chinese ? '保存失败，请重试。' : 'Could not save. Try again.';
    } finally {
      saving = false;
      controls.setDisabled(false);
      cancel.disabled = false;
      apply.disabled = sameMermaidPreferences(saved, draft);
    }
  };
  document.body.append(dialog);
  dialog.showModal();
  void preview();
  return {
    close() { dialog.close(); },
    refresh() { if (!saving && dialog.open) void preview(); },
    updateSaved(values: MermaidPreferences) {
      draft = {
        palette: draft.palette === saved.palette ? values.palette : draft.palette,
        look: draft.look === saved.look ? values.look : draft.look,
      };
      saved = values;
      controls.setValues(draft);
      if (!saving) void preview();
    },
  };
}
