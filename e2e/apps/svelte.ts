import { mount } from 'svelte';
import { readEmbeddedPayload } from '@andmarruda/lpb-core';
import { LpbPage } from '@andmarruda/lpb-svelte';

mount(LpbPage, { target: document.getElementById('lpb-app')!, props: { payload: readEmbeddedPayload() } });
document.body.dataset.mounted = 'svelte';
