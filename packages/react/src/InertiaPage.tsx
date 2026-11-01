import type { PagePayload } from '@andmarruda/lpb-core';
import { LpbPage, type LpbPageProps } from './LpbPage.js';

/**
 * Page component for the Inertia flow: Lpb::inertia() renders the
 * configured component (default "Lpb/Page") with the payload as `page`.
 *
 *     // resources/js/Pages/Lpb/Page.tsx
 *     import { InertiaPage } from '@andmarruda/lpb-react';
 *     export default (props) => <InertiaPage {...props} components={{ hero: Hero }} />;
 */
export function InertiaPage({ page, ...props }: { page: PagePayload } & Omit<LpbPageProps, 'payload'>) {
  return <LpbPage payload={page} {...props} />;
}
