import { resourceIssues } from '../../../../src/core/resource-issues';

export function mountResourceIssues(locale: () => string, jumpToLine: (line: number) => Promise<void>): () => void {
  const content = document.getElementById('markdown-content')!;
  const issues = document.createElement('details');
  issues.id = 'reader-resource-issues';
  issues.hidden = true;
  const summary = document.createElement('summary');
  const list = document.createElement('ul');
  issues.append(summary);
  document.getElementById('markdown-wrapper')!.prepend(issues);
  let frame = 0;
  let identity = '';
  const update = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const zh = locale().startsWith('zh');
      const entries = document.documentElement.dataset.sourceView === '1' ? [] : resourceIssues(content,
        label => zh ? `图片无法加载：${label}` : `Could not load image: ${label}`);
      const key = JSON.stringify([zh, entries]);
      if (identity === key) return;
      identity = key;
      issues.hidden = !entries.length;
      if (!entries.length) {
        issues.open = false;
        list.remove();
        return;
      }
      if (!list.isConnected) issues.append(list);
      summary.textContent = zh ? `资源问题（${entries.length}）` : `Resource issues (${entries.length})`;
      list.replaceChildren(...entries.map(issue => {
        const row = document.createElement('li');
        const message = document.createElement('span'); message.textContent = issue.message;
        row.append(message);
        if (issue.line && document.getElementById('toggle-source-view-btn')?.getClientRects().length) {
          const line = issue.line;
          const jump = document.createElement('button');
          jump.textContent = zh ? `定位源码第 ${line} 行` : `Go to source line ${line}`;
          jump.onclick = async () => {
            jump.disabled = true;
            try { await jumpToLine(line); }
            catch { jump.focus(); }
            finally { jump.disabled = false; }
          };
          row.append(jump);
        }
        return row;
      }));
    });
  };
  const renderObserver = new MutationObserver(update);
  renderObserver.observe(content, { childList:true, subtree:true, attributes:true, attributeFilter:['src','srcset'] });
  renderObserver.observe(document.documentElement, { attributes:true, attributeFilter:['data-source-view','data-viewer-filename','data-viewer-workspace-file-path'] });
  content.addEventListener('load', update, true);
  content.addEventListener('error', update, true);
  return update;
}
