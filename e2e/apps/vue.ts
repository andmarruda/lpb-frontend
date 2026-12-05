import { createApp, h } from 'vue';
import { readEmbeddedPayload } from '@andmarruda/lpb-core';
import '@andmarruda/lpb-core/scene-lottie';
import '@andmarruda/lpb-core/scene-model';
import { LpbLive, LpbPage } from '@andmarruda/lpb-vue';

// ?live={viewer url} follows a live session instead (ADR 16)
const live = new URLSearchParams(location.search).get('live');
const payload = readEmbeddedPayload();
createApp({ render: () => (live ? h(LpbLive, { url: live, frame: '16:9' }) : h(LpbPage, { payload })) }).mount('#lpb-app');
document.body.dataset.mounted = 'vue';
