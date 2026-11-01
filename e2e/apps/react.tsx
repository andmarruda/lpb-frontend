import { createRoot } from 'react-dom/client';
import { readEmbeddedPayload } from '@lpb/core';
import { LpbPage } from '@lpb/react';

const payload = readEmbeddedPayload();
createRoot(document.getElementById('lpb-app')!).render(<LpbPage payload={payload} />);
document.body.dataset.mounted = 'react';
