import { createApp, h } from 'vue';
import { readEmbeddedPayload } from '@andmarruda/lpb-core';
import { LpbPage } from '@andmarruda/lpb-vue';

const payload = readEmbeddedPayload();
createApp({ render: () => h(LpbPage, { payload }) }).mount('#lpb-app');
document.body.dataset.mounted = 'vue';
