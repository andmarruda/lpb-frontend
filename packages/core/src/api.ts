/**
 * Client of the Laravel Page Builder HTTP API (docs/openapi.yaml of the
 * Laravel package): delivery for renderers, editor endpoints for editors.
 */
import type { PagePayload, Seo, WorkingTree } from './types.js';

export interface ClientOptions {
  /** Default /lpb/api */
  baseUrl?: string;
  fetch?: typeof fetch;
  headers?: Record<string, string>;
  /** Default same-origin: editor routes use the session cookie */
  credentials?: RequestCredentials;
}

export interface PageSummary {
  id: string;
  title: string;
  slug: string;
  status: 'draft' | 'published' | 'archived';
  template_id: string | null;
  tree_version: number;
  published_revision_id: string | null;
  has_unpublished_changes: boolean;
  updated_at: string | null;
}

export interface PageDetail extends PageSummary {
  tree: WorkingTree;
}

export interface RevisionSummary {
  id: string;
  tree_version: number;
  created_by: string | null;
  created_at: string | null;
  is_published: boolean;
}

export interface WidgetDefinition {
  name: string;
  version: number;
  label: string;
  category: string | null;
  schema: Record<string, any>;
  example: Record<string, unknown>;
}

export interface MediaRecord {
  id: string | number;
  disk: string;
  path: string;
  filename: string;
  mime_type: string;
  size: number;
  meta: Record<string, unknown> | null;
  collection: string | null;
  /** Public URL of the file */
  url: string | null;
}

export interface TreeError {
  path: string;
  message: string;
}

export class ApiError extends Error {
  constructor(public readonly status: number, message: string, public readonly body: unknown) {
    super(message);
  }
}

/** 409 on a tree save: someone else saved first. */
export class ConflictError extends ApiError {
  constructor(public readonly currentVersion: number | null, message: string, body: unknown) {
    super(409, message, body);
  }
}

/** 422 with JSON pointer paths into the submitted tree. */
export class ValidationError extends ApiError {
  constructor(public readonly errors: TreeError[] | Record<string, string[]>, message: string, body: unknown) {
    super(422, message, body);
  }
}

export class LpbClient {
  private readonly baseUrl: string;
  private readonly fetcher: typeof fetch;

  constructor(private readonly options: ClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? '/lpb/api').replace(/\/$/, '');
    this.fetcher = options.fetch ?? ((...args) => globalThis.fetch(...args));
  }

  // Delivery

  /**
   * The published payload, or null when the page is not published. With a
   * locale, the page's version in that language (ADR 22 of the Laravel package).
   */
  async page(slug: string, locale?: string): Promise<PagePayload | null> {
    const query = locale ? `?locale=${encodeURIComponent(locale)}` : '';
    return this.request<PagePayload>('GET', `/pages/${encodeURIComponent(slug)}${query}`, undefined, true);
  }

  async menu(location: string): Promise<any | null> {
    return this.request('GET', `/menus/${encodeURIComponent(location)}`, undefined, true);
  }

  /** A preview payload from a signed URL issued by previewToken(). */
  async preview(url: string): Promise<PagePayload | null> {
    return this.request<PagePayload>('GET', url, undefined, true);
  }

  // Editor

  widgets(): Promise<WidgetDefinition[]> {
    return this.request<{ data: WidgetDefinition[] }>('GET', '/editor/widgets').then((r) => r!.data);
  }

  pages(): Promise<PageSummary[]> {
    return this.request<{ data: PageSummary[] }>('GET', '/editor/pages').then((r) => r!.data);
  }

  createPage(data: { title: string; slug: string }): Promise<PageDetail> {
    return this.request<PageDetail>('POST', '/editor/pages', data) as Promise<PageDetail>;
  }

  getPage(id: string): Promise<PageDetail> {
    return this.request<PageDetail>('GET', `/editor/pages/${id}`) as Promise<PageDetail>;
  }

  updatePage(id: string, data: { title?: string; slug?: string; seo?: Seo | null; metatags?: Array<{ name: string; content: string }>; template_id?: string | null }): Promise<PageDetail> {
    return this.request<PageDetail>('PATCH', `/editor/pages/${id}`, data) as Promise<PageDetail>;
  }

  async deletePage(id: string): Promise<void> {
    await this.request('DELETE', `/editor/pages/${id}`);
  }

  /** @throws ConflictError | ValidationError */
  /** Save the working tree; `narration` is shown with the change in an open live session. */
  saveTree(id: string, tree: Pick<WorkingTree, 'blocks'>, expectedVersion: number, narration?: string): Promise<WorkingTree> {
    return this.request<WorkingTree>('PUT', `/editor/pages/${id}/tree`, { tree: { blocks: tree.blocks }, expected_version: expectedVersion, ...(narration ? { narration } : {}) }) as Promise<WorkingTree>;
  }

  publish(id: string): Promise<PageDetail & { revision_id: string }> {
    return this.request('POST', `/editor/pages/${id}/publish`) as Promise<PageDetail & { revision_id: string }>;
  }

  unpublish(id: string): Promise<PageDetail> {
    return this.request<PageDetail>('POST', `/editor/pages/${id}/unpublish`) as Promise<PageDetail>;
  }

  archive(id: string): Promise<PageDetail> {
    return this.request<PageDetail>('POST', `/editor/pages/${id}/archive`) as Promise<PageDetail>;
  }

  unarchive(id: string): Promise<PageDetail> {
    return this.request<PageDetail>('POST', `/editor/pages/${id}/unarchive`) as Promise<PageDetail>;
  }

  revisions(id: string): Promise<RevisionSummary[]> {
    return this.request<{ data: RevisionSummary[] }>('GET', `/editor/pages/${id}/revisions`).then((r) => r!.data);
  }

  rollback(id: string, revisionId: string): Promise<PageDetail> {
    return this.request<PageDetail>('POST', `/editor/pages/${id}/rollback/${revisionId}`) as Promise<PageDetail>;
  }

  restore(id: string, revisionId: string, expectedVersion: number): Promise<WorkingTree> {
    return this.request<WorkingTree>('POST', `/editor/pages/${id}/restore/${revisionId}`, { expected_version: expectedVersion }) as Promise<WorkingTree>;
  }

  /**
   * Upload an image, video or audio file. It goes to the configured media
   * disk (local, S3, R2, ... or the database) unless `disk` names another
   * allowed one. Reference it in widget configs as {"$media": record.id}.
   */
  uploadMedia(file: Blob, options: { filename?: string; alt?: string; collection?: string; disk?: string } = {}): Promise<MediaRecord> {
    const form = new FormData();
    form.append('file', file, options.filename ?? (file instanceof File ? file.name : 'upload'));
    for (const key of ['alt', 'collection', 'disk'] as const) if (options[key]) form.append(key, options[key]!);
    return this.request<MediaRecord>('POST', '/editor/media/upload', form) as Promise<MediaRecord>;
  }

  /** Replace the file of a media record; every page using it shows the new file. */
  replaceMedia(id: string | number, file: Blob, filename?: string): Promise<MediaRecord> {
    const form = new FormData();
    form.append('file', file, filename ?? (file instanceof File ? file.name : 'upload'));
    return this.request<MediaRecord>('POST', `/editor/media/${id}/replace`, form) as Promise<MediaRecord>;
  }

  async deleteMedia(id: string | number): Promise<void> {
    await this.request('DELETE', `/editor/media/${id}`);
  }

  previewToken(id: string): Promise<{ url: string; expires_at: string }> {
    return this.request('POST', `/editor/pages/${id}/preview-token`) as Promise<{ url: string; expires_at: string }>;
  }

  /** Start a live build session (ADR 16); viewers open the returned url with <LpbLive>. */
  startLive(id: string): Promise<{ id: string; url: string; expires_at: string }> {
    return this.request('POST', `/editor/pages/${id}/live`) as Promise<{ id: string; url: string; expires_at: string }>;
  }

  /** Narration in the open live session, without a save. */
  async sayLive(id: string, text: string): Promise<void> {
    await this.request('POST', `/editor/pages/${id}/live/say`, { text });
  }

  async endLive(id: string): Promise<void> {
    await this.request('DELETE', `/editor/pages/${id}/live`);
  }

  private async request<T>(method: string, path: string, body?: unknown, nullOn404 = false): Promise<T | null> {
    const url = /^https?:\/\//.test(path) || path.startsWith(this.baseUrl) ? path : `${this.baseUrl}${path}`;
    const headers: Record<string, string> = { Accept: 'application/json', ...this.options.headers };
    const multipart = typeof FormData !== 'undefined' && body instanceof FormData;
    if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json';
    const xsrf = method !== 'GET' ? xsrfToken() : null;
    if (xsrf) headers['X-XSRF-TOKEN'] = xsrf;

    const response = await this.fetcher(url, { method, headers, credentials: this.options.credentials ?? 'same-origin', body: body === undefined ? undefined : multipart ? (body as FormData) : JSON.stringify(body) });
    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (response.ok) return data as T;
    if (response.status === 404 && nullOn404) return null;

    const message = (data as { message?: string } | null)?.message ?? `Request failed with status ${response.status}`;
    if (response.status === 409) throw new ConflictError((data as { current_version?: number })?.current_version ?? null, message, data);
    if (response.status === 422) throw new ValidationError((data as { errors?: TreeError[] })?.errors ?? [], message, data);
    throw new ApiError(response.status, message, data);
  }
}

/** Laravel's XSRF-TOKEN cookie, sent back as X-XSRF-TOKEN on editor writes. */
function xsrfToken(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}
