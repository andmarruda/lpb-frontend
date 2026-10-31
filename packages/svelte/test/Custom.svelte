<script lang="ts">
  let { config }: { config: { text: string }; instance: unknown } = $props();
</script>

<strong class="custom">{config.text}!</strong>
