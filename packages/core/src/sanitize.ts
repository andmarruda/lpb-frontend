/**
 * Allowlist sanitiser for rich text (x-lpb-type: richText).
 *
 * The output is rebuilt from tokens: text is escaped, only allowed tags and
 * attributes are emitted, attribute values are escaped and URLs must use a
 * safe scheme. Anything not recognised is dropped, so malformed input cannot
 * produce markup that was not allowed. Works the same on the server and in
 * the browser.
 */
import { escapeHtml } from './vnode.js';

const TAGS: Record<string, string[]> = {
  a: ['href', 'title', 'target', 'rel'],
  abbr: ['title'], b: [], blockquote: ['cite'], br: [], code: [], del: [], div: [], em: [],
  h1: [], h2: [], h3: [], h4: [], h5: [], h6: [], hr: [], i: [], img: ['src', 'alt', 'title', 'width', 'height'],
  li: [], mark: [], ol: ['start'], p: [], pre: [], s: [], small: [], span: [], strong: [], sub: [], sup: [],
  table: [], tbody: [], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan', 'scope'], thead: [], tr: [], u: [], ul: [],
};
const GLOBAL_ATTRS = ['class', 'id', 'dir', 'lang'];
const VOID = new Set(['br', 'hr', 'img']);
const DROP_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'template', 'noscript', 'textarea', 'select', 'title']);
const URL_ATTRS = new Set(['href', 'src', 'cite']);
// The same rule as Laravel's SafeUrl: http(s), mailto, tel, relative paths, fragments
// and queries, or no scheme at all; "//host" and "/\host" are refused
const SAFE_URL = /^(?:(?:https?|mailto|tel):|[#?]|\.{1,2}\/|\/(?![/\\])|[^:/\\?#]+(?:[/\\?#]|$))/i;

const TOKEN = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|<!?[^>]*>?/g;
const ATTR = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

export function sanitizeHtml(input: string): string {
  let out = '';
  let last = 0;
  let dropping: string | null = null;
  const open: string[] = [];

  for (const match of input.matchAll(TOKEN)) {
    const index = match.index ?? 0;
    if (dropping === null) out += escapeText(input.slice(last, index));
    last = index + match[0].length;

    const tag = match[2]?.toLowerCase();
    if (!tag) continue; // comment, doctype or stray "<"
    const closing = match[1] === '/';

    if (dropping !== null) {
      if (closing && tag === dropping) dropping = null;
      continue;
    }
    if (DROP_CONTENT.has(tag)) {
      if (!closing && match[4] !== '/') dropping = tag;
      continue;
    }
    if (!(tag in TAGS)) continue;

    if (closing) {
      const at = open.lastIndexOf(tag);
      if (at === -1) continue;
      for (const name of open.splice(at).reverse()) out += `</${name}>`;
      continue;
    }

    out += `<${tag}${attributes(tag, match[3] ?? '')}>`;
    if (!VOID.has(tag)) open.push(tag);
  }

  if (dropping === null) out += escapeText(input.slice(last));
  for (const name of open.reverse()) out += `</${name}>`;
  return out;
}

function attributes(tag: string, source: string): string {
  const allowed = new Set([...GLOBAL_ATTRS, ...(TAGS[tag] ?? [])]);
  let out = '';
  let target: string | null = null;
  for (const match of source.matchAll(ATTR)) {
    const name = match[1].toLowerCase();
    if (!allowed.has(name)) continue;
    const value = decodeEntities(match[2] ?? match[3] ?? match[4] ?? '');
    if (URL_ATTRS.has(name) && !SAFE_URL.test(value.replace(/[\u0000- ]/g, ''))) continue;
    if (name === 'target') {
      if (value !== '_blank' && value !== '_self') continue;
      target = value;
    }
    if (name === 'rel') continue; // set below
    out += ` ${name}="${escapeHtml(value)}"`;
  }
  if (tag === 'a' && target === '_blank') out += ' rel="noopener noreferrer"';
  return out;
}

function escapeText(value: string): string {
  // Text between tags keeps its entities but cannot open new markup
  return value.replace(/&(?!(?:[a-zA-Z][a-zA-Z0-9]{1,31}|#[0-9]{1,7}|#x[0-9a-fA-F]{1,6});)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff)))
    .replace(/&#([0-9]+);?/g, (_, dec: string) => String.fromCodePoint(Math.min(parseInt(dec, 10), 0x10ffff)))
    .replace(/&(quot|apos|amp|lt|gt|colon|tab|newline);/gi, (_, name: string) => ({ quot: '"', apos: "'", amp: '&', lt: '<', gt: '>', colon: ':', tab: '\t', newline: '\n' })[name.toLowerCase()] ?? '');
}

/** A URL safe for href/src, or undefined. */
export function safeUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  return SAFE_URL.test(url.replace(/[\u0000- ]/g, '')) ? url : undefined;
}
