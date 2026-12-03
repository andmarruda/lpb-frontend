/** Value helpers shared by widget renderers. */
import type { Media } from '../types.js';

const TOKEN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COLOR = /^[#a-z0-9(),.%\s/+-]+$/i;

export const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

/** A colour field as a CSS value: a safe colour string or var(--lpb-{token}); undefined otherwise. */
export function colorValue(value: unknown): string | undefined {
  if (value && typeof value === 'object' && '$var' in value) {
    const token = (value as { $var: unknown }).$var;
    return typeof token === 'string' && TOKEN.test(token) ? `var(--lpb-${token})` : undefined;
  }
  if (typeof value !== 'string' || value.length > 40 || !COLOR.test(value) || value.includes('/*')) return undefined;
  return value.trim() || undefined;
}

export function isImage(media: Media | null): media is Media & { url: string } {
  return !!media?.url && (!media.mime_type || media.mime_type.startsWith('image/'));
}

/** A positive integer (image width or height), or undefined. */
export function dimension(value: unknown): number | undefined {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
}
