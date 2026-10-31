import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Media, PagePayload, WidgetInstance } from '../src/index.js';

export interface WidgetFixture {
  name: string;
  version: number;
  label: string;
  category: string | null;
  schema: Record<string, any>;
  example: Record<string, unknown>;
}

export const widgets: WidgetFixture[] = JSON.parse(readFileSync(resolve(process.cwd(), '../../fixtures/widgets.json'), 'utf8')).widgets;

export const media = (id: string | number): Media => ({ id, url: `https://cdn.example/${id}.jpg`, mime_type: 'image/jpeg', meta: { alt: `Image ${id}` } });

let counter = 0;
export function instance(widget: string, config: Record<string, unknown>): WidgetInstance {
  counter++;
  return { id: `01JB${String(counter).padStart(22, '0')}`, widget, schema_version: 1, config, styles: [] };
}

export function payload(blocks: PagePayload['blocks']): PagePayload {
  return { format_version: 1, page: { id: 'p', slug: 'home', title: 'Home', seo: null, metatags: [] }, template: null, revision_id: 'r', design_version: 1, blocks };
}
