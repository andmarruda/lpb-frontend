<script lang="ts">
  import type { PagePayload } from '@andmarruda/lpb-core';
  import LpbPage from './LpbPage.svelte';

  /**
   * Page component for the Inertia flow: Lpb::inertia() renders the
   * configured component (default "Lpb/Page") with the payload as `page`.
   */
  let { page, ...rest }: { page: PagePayload; [key: string]: any } = $props();
</script>

<LpbPage payload={page} {...rest} />
