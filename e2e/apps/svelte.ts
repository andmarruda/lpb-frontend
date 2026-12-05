import { mount } from 'svelte';
import { readEmbeddedPayload } from '@andmarruda/lpb-core';
import '@andmarruda/lpb-core/scene-lottie';
import '@andmarruda/lpb-core/scene-model';
import { LpbLive, LpbPage } from '@andmarruda/lpb-svelte';

// ?live={viewer url} follows a live session instead (ADR 16)
const live = new URLSearchParams(location.search).get('live');
const target = document.getElementById('lpb-app')!;
if (live) mount(LpbLive, { target, props: { url: live, frame: '16:9' } });
else mount(LpbPage, { target, props: { payload: readEmbeddedPayload() } });
document.body.dataset.mounted = 'svelte';
