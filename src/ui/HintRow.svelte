<script lang="ts">
  import Icon from './Icon.svelte';

  /** Tabellenzeile mit dem Hinweis zu einer abgelehnten Eingabe darüber. */
  let { text, cols }: { text: string; cols: number } = $props();
</script>

<tr class="hint-row">
  <td colspan={cols} class="px-5 pb-1.5 pt-0">
    <div
      role="status"
      aria-live="polite"
      class="animate-hint sticky left-3 flex w-fit max-w-60 xl:max-w-80 items-start gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1 text-[0.75rem] text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
    >
      <span class="mt-px"><Icon name="alert" size={13} /></span>
      <span>{text}</span>
    </div>
  </td>
</tr>
