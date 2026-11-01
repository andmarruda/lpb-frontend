import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { FRAMEWORKS, editor, open, ulid } from './helpers';

const API = '/lpb/api';
const svg = (color: string) => Buffer.from(readFileSync(new URL('../laravel/public/demo/img/lake.svg', import.meta.url), 'utf8').replace('#22c55e', color));

// A 2x1 PNG and a 1x3 GIF
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP8z8Dwn4GBgQEADwMBAP2jx2kAAAAASUVORK5CYII=', 'base64');
const gif = Buffer.from('R0lGODlhAQADAIAAAP///wAAACH5BAAAAAAALAAAAAABAAMAAAICRF4AOw==', 'base64');

test('uploaded images are stored, served and replaced in every renderer', async ({ request, page }) => {
  const headers = await editor(request);

  const upload = await request.post(`${API}/editor/media/upload`, { headers, multipart: { file: { name: 'photo.png', mimeType: 'image/png', buffer: png }, alt: 'Uploaded photo' } });
  expect(upload.status()).toBe(201);
  const media = await upload.json();
  expect(media.disk).toBe('database');
  expect(media.meta).toMatchObject({ width: 2, height: 1, alt: 'Uploaded photo' });

  const file = await request.get(media.url);
  expect(file.headers()['content-type']).toBe('image/png');
  expect(file.headers()['x-content-type-options']).toBe('nosniff');

  // A script dressed up as an image is refused
  const script = await request.post(`${API}/editor/media/upload`, { headers, multipart: { file: { name: 'x.png', mimeType: 'image/png', buffer: svg('#000') } } });
  expect(script.status()).toBe(422);

  const slug = `media-${Date.now()}`;
  const created = await (await request.post(`${API}/editor/pages`, { headers, data: { title: 'Media', slug } })).json();
  const tree = { blocks: [{ id: ulid(), type: 'flex', styles: [], children: [], widgets: [{ id: ulid(), widget: 'image', schema_version: 1, config: { image: { $media: media.id } }, styles: [] }] }] };
  await request.put(`${API}/editor/pages/${created.id}/tree`, { headers, data: { tree, expected_version: created.tree_version } });
  await request.post(`${API}/editor/pages/${created.id}/publish`, { headers });

  for (const framework of FRAMEWORKS) {
    await open(page, `/${framework}/${slug}`, framework);
    const image = page.getByRole('img', { name: 'Uploaded photo' });
    await expect(image).toHaveAttribute('src', media.url);
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(2);
  }

  const replaced = await (await request.post(`${API}/editor/media/${media.id}/replace`, { headers, multipart: { file: { name: 'other.gif', mimeType: 'image/gif', buffer: gif } } })).json();
  expect(replaced.id).toBe(media.id);
  expect(replaced.url).not.toBe(media.url);
  expect((await request.get(media.url)).status()).toBe(404);

  await open(page, `/react/${slug}`, 'react');
  const image = page.getByRole('img', { name: 'Uploaded photo' });
  await expect(image).toHaveAttribute('src', replaced.url);
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalHeight)).toBe(3);
});
