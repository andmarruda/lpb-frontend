import { describe, expect, it } from 'vitest';
import { safeUrl, sanitizeHtml } from '../src/index.js';

describe('sanitizeHtml', () => {
  it('keeps allowed markup', () => {
    expect(sanitizeHtml('<p>Hello <strong>world</strong> <a href="/x" title="t">link</a></p>')).toBe('<p>Hello <strong>world</strong> <a href="/x" title="t">link</a></p>');
    expect(sanitizeHtml('<ul><li>a</li><li>b &amp; c</li></ul>')).toBe('<ul><li>a</li><li>b &amp; c</li></ul>');
  });

  it.each([
    ['<script>alert(1)</script><p>x</p>', '<p>x</p>'],
    ['<img src=x onerror=alert(1)>', '<img src="x">'],
    ['<a href="javascript:alert(1)">x</a>', '<a>x</a>'],
    ['<a href="jav&#x09;ascript:alert(1)">x</a>', '<a>x</a>'],
    ['<a href="&#106;avascript:alert(1)">x</a>', '<a>x</a>'],
    ['<a href=" JAVASCRIPT:alert(1)">x</a>', '<a>x</a>'],
    ['<a href="data:text/html,<script>">x</a>', '<a>x</a>'],
    ['<svg onload=alert(1)><circle/></svg>', ''],
    ['<iframe src="//evil"></iframe>after', 'after'],
    ['<style>body{}</style><p style="color:red">x</p>', '<p>x</p>'],
    ['<p>a<b>b</p>', '<p>a<b>b</b></p>'],
    ['</p>stray<', 'stray'],
    ['<p title="a&quot; onmouseover=&quot;x">y</p>', '<p>y</p>'],
    ['<abbr title="a&quot; onmouseover=&quot;x">y</abbr>', '<abbr title="a&quot; onmouseover=&quot;x">y</abbr>'],
    ['<<script>x</script>p>', 'xp&gt;'],
    ['<!-- <script>x</script> -->ok', 'ok'],
  ])('neutralises %s', (input, expected) => {
    expect(sanitizeHtml(input)).toBe(expected);
  });

  it('adds rel to links that open a new window', () => {
    expect(sanitizeHtml('<a href="https://x.dev" target="_blank" rel="opener">x</a>')).toBe('<a href="https://x.dev" target="_blank" rel="noopener noreferrer">x</a>');
  });
});

describe('safeUrl', () => {
  it('accepts web, mail and relative URLs only', () => {
    expect(safeUrl('https://example.com')).toBe('https://example.com');
    expect(safeUrl('/about')).toBe('/about');
    expect(safeUrl('mailto:a@b.c')).toBe('mailto:a@b.c');
    expect(safeUrl('#top')).toBe('#top');
    expect(safeUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeUrl('vbscript:x')).toBeUndefined();
    expect(safeUrl('//evil.example')).toBeUndefined();
    expect(safeUrl('/\\evil.example')).toBeUndefined();
    expect(safeUrl('foo/bar')).toBe('foo/bar');
    expect(safeUrl(undefined)).toBeUndefined();
  });
});
