export { LpbPageComponent } from './lpb-page.component';
export { LpbLiveComponent } from './lpb-live.component';
export { buildNodes } from './dom';
export { readEmbeddedPayload, LpbClient } from '@andmarruda/lpb-core';
/**
 * Server rendering (ADR 23): the core's DOM-free renderer. Angular widget
 * components are not rendered on the server (they become empty slot
 * placeholders); LpbPageComponent rebuilds the page on the client.
 */
export { prerender, isPrerendered, type PrerenderOptions } from '@andmarruda/lpb-core';
