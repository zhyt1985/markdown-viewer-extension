import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countDocumentWords } from '../src/document-statistics.ts';

test('counts Markdown prose and skips structural syntax and embedded sources', () => {
  const markdown = [
    '---', 'title: Hidden metadata', '---', '',
    '# 中文 Markdown 2.0', '',
    '[阅读说明](https://example.com/private) 与 [参考][ref]、![替代文字](image.png)',
    '<https://example.com> https://example.com bare@example.com', '',
    '> 引文[^注]', '',
    '- [x] 任务', '',
    '| 字段 | 值 |', '| --- | --- |', '| 状态 | 3.14 |', '',
    '```js', 'const ignored = 123;', '```', '',
    '```mermaid', 'graph TD; A --> B', '```', '',
    '$x + y$', '', '$$', 'a + b', '$$', '',
    '[TOC]', '',
    '[ref]: https://example.com/reference', '',
    '[^注]: 脚注正文', '',
  ].join('\r\n');
  assert.equal(countDocumentWords(markdown), 25);
});

test('keeps inline wording intact and handles empty text, Han characters and decimals', () => {
  assert.equal(countDocumentWords(''), 0);
  assert.equal(countDocumentWords('\n !？ ， :smile:'), 0);
  assert.equal(countDocumentWords('**Mark**down <b>hello</b> don’t ２０．５ 𠀀'), 5);
  assert.equal(countDocumentWords('> [!NOTE]\n> 说明'), 2);
  assert.equal(countDocumentWords('---\n\n内容'), 2);
});
