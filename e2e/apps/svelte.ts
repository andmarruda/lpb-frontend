import { mount } from 'svelte';
import { readEmbeddedPayload } from '@andmarruda/lpb-core';
import '@andmarruda/lpb-core/scene-lottie';
import '@andmarruda/lpb-core/scene-model';
import { LpbPage } from '@andmarruda/lpb-svelte';

mount(LpbPage, { target: document.getElementById('lpb-app')!, props: { payload: readEmbeddedPayload() } });
document.body.dataset.mounted = 'svelte';
