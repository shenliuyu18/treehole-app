import test from 'node:test';
import assert from 'node:assert/strict';
import { isOpenableUrl, linkifyMarkdown, urlDisplayText } from '../src/utils/links';

test('bare https URL becomes a markdown link', () => {
  assert.equal(
    linkifyMarkdown('看这个 https://example.com/a?b=1 好'),
    '看这个 [https://example.com/a?b=1](https://example.com/a?b=1) 好',
  );
});

test('www. URL links to https', () => {
  assert.equal(linkifyMarkdown('去 www.example.com 看'), '去 [www.example.com](https://www.example.com) 看');
});

test('trailing punctuation and unbalanced brackets stay outside', () => {
  assert.equal(
    linkifyMarkdown('(see https://example.com/x).'),
    '(see [https://example.com/x](https://example.com/x)).',
  );
  assert.equal(linkifyMarkdown('链接：https://example.com/x。'), '链接：[https://example.com/x](https://example.com/x)。');
});

test('balanced parentheses in URL are kept and encoded in href', () => {
  const out = linkifyMarkdown('https://en.wikipedia.org/wiki/A_(b)');
  assert.equal(out, '[https://en.wikipedia.org/wiki/A_(b)](https://en.wikipedia.org/wiki/A_%28b%29)');
});

test('URL glued to Chinese prose stops before the prose', () => {
  assert.equal(linkifyMarkdown('https://example.com看看这个'), '[https://example.com](https://example.com)看看这个');
});

test('existing markdown links, autolinks and code are untouched', () => {
  const md = '[点我](https://example.com) <https://a.com> `https://b.com`';
  assert.equal(linkifyMarkdown(md), md);
  const fenced = '```\nhttps://example.com\n```\nhttps://c.com';
  assert.equal(linkifyMarkdown(fenced), '```\nhttps://example.com\n```\n[https://c.com](https://c.com)');
});

test('long URLs are display-truncated but href stays full', () => {
  const url = `https://example.com/${'a'.repeat(80)}`;
  const out = linkifyMarkdown(url);
  assert.ok(out.endsWith(`](${url})`));
  const display = out.slice(1, out.indexOf(']'));
  assert.ok(display.length <= 48 && display.includes('…'));
});

test('non-URL text and scheme-only fragments are unchanged', () => {
  assert.equal(linkifyMarkdown('没有链接的正文'), '没有链接的正文');
  assert.equal(linkifyMarkdown('https:// 只有协议'), 'https:// 只有协议');
  assert.equal(linkifyMarkdown(''), '');
});

test('urlDisplayText keeps short URLs intact', () => {
  assert.equal(urlDisplayText('https://example.com'), 'https://example.com');
});

test('isOpenableUrl only allows http/https/mailto', () => {
  assert.equal(isOpenableUrl('https://example.com'), true);
  assert.equal(isOpenableUrl('mailto:a@b.com'), true);
  assert.equal(isOpenableUrl('javascript:alert(1)'), false);
  assert.equal(isOpenableUrl('treehole-auth://callback'), false);
});
