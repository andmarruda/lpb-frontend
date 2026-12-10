import { payloadOf, widgetFixtures } from '@andmarruda/lpb-conformance';
import type { PagePayload } from '@andmarruda/lpb-core';

const tabs = widgetFixtures.find((f) => f.name === 'tabs')!.payload.blocks[0];

/** The tabs fixture plus a widget whose behaviour counts its initialisations. */
export const probePayload: PagePayload = payloadOf([{ ...tabs, widgets: [...tabs.widgets, { id: '01JBPROBE00000000000000000', widget: 'probe', schema_version: 1, config: {}, styles: [] }] }]);
