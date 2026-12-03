import { createRoot } from 'react-dom/client';
import { readEmbeddedPayload } from '@andmarruda/lpb-core';
import '@andmarruda/lpb-core/scene-lottie';
import '@andmarruda/lpb-core/scene-model';
import { LpbPage } from '@andmarruda/lpb-react';

const payload = readEmbeddedPayload();
createRoot(document.getElementById('lpb-app')!).render(<LpbPage payload={payload} />);
document.body.dataset.mounted = 'react';
