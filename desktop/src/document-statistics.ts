import type { Root, RootContent } from 'mdast';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkCjkFriendly from 'remark-cjk-friendly';
import remarkGemoji from 'remark-gemoji';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkGithubAlerts from '../../src/plugins/remark-github-alerts.ts';
import remarkInlineHtml from '../../src/plugins/remark-inline-html.ts';
import remarkTocFilter from '../../src/plugins/remark-toc-filter.ts';

const parser = unified().use(remarkParse)
  .use(remarkInlineHtml)
  .use(remarkCjkFriendly)
  .use(remarkGfm, { singleTilde: false })
  .use(remarkMath)
  .use(remarkGemoji)
  .use(remarkGithubAlerts)
  .use(remarkTocFilter);

// Han letters are individual units. Letter runs can include an internal apostrophe.
const words = /(?=\p{Script=Han})\p{L}|\p{Nd}+(?:[.．]\p{Nd}+)?|(?:(?!\p{Script=Han})\p{L}\p{M}*)+(?:['’](?:(?!\p{Script=Han})\p{L}\p{M}*)+)*/gu;

function withoutFrontmatter(markdown: string) {
  const opening = /^[^\S\n]*---[^\S\n]*\n/.exec(markdown);
  if (!opening) return markdown;
  const closing = /^[^\S\n]*---[^\S\n]*(?:\n|$)/gm;
  closing.lastIndex = opening[0].length;
  return closing.test(markdown) ? markdown.slice(closing.lastIndex) : markdown;
}

export function countDocumentWords(markdown: string): number {
  const source = withoutFrontmatter(markdown.replace(/\r\n?/g, '\n'));
  const tree = parser.runSync(parser.parse(source)) as Root;
  let total = 0;

  function collectInline(node: RootContent, text: string[]) {
    if (node.type === 'text' || node.type === 'inlineCode') {
      text.push(node.value);
      return;
    }
    if (node.type === 'link') {
      const start = node.position?.start.offset;
      if (start !== undefined && source[start] !== '[') {
        // Autolinks display the address itself.
        text.push(' ');
        return;
      }
    }
    if ('children' in node) {
      for (const child of node.children) collectInline(child, text);
    } else text.push(' ');
  }

  function countBlock(node: Root | RootContent) {
    if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'tableCell') {
      const classes = node.data?.hProperties?.className;
      if (Array.isArray(classes) && classes.includes('markdown-alert-title')) return;
      const text: string[] = [];
      for (const child of node.children) collectInline(child, text);
      words.lastIndex = 0;
      const paragraph = text.join('');
      while (words.test(paragraph)) total++;
    } else if ('children' in node) {
      for (const child of node.children) countBlock(child);
    }
  }
  countBlock(tree);
  return total;
}
