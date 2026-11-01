import { createApp, h } from 'vue';
import { readEmbeddedPayload } from '@lpb/core';
import { LpbPage } from '@lpb/vue';

const payload = readEmbeddedPayload();
createApp({ render: () => h(LpbPage, { payload }) }).mount('#lpb-app');
document.body.dataset.mounted = 'vue';
