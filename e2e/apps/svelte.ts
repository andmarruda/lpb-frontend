import { mount } from 'svelte';
import { readEmbeddedPayload } from '@lpb/core';
import { LpbPage } from '@lpb/svelte';

mount(LpbPage, { target: document.getElementById('lpb-app')!, props: { payload: readEmbeddedPayload() } });
document.body.dataset.mounted = 'svelte';
