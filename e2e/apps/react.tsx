import { createRoot } from 'react-dom/client';
import { readEmbeddedPayload } from '@andmarruda/lpb-core';
import '@andmarruda/lpb-core/scene-lottie';
import '@andmarruda/lpb-core/scene-model';
import { LpbLive, LpbPage } from '@andmarruda/lpb-react';

// ?live={viewer url} follows a live session instead (ADR 16)
const live = new URLSearchParams(location.search).get('live');
const payload = readEmbeddedPayload();
createRoot(document.getElementById('lpb-app')!).render(live ? <LpbLive url={live} frame="16:9" /> : <LpbPage payload={payload} />);
document.body.dataset.mounted = 'react';
