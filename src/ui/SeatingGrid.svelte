<script lang="ts">
  import type { Snippet } from 'svelte';
  import { seatKey } from '../lib/domain/seating';
  import type { Seating } from '../lib/domain/types';

  /**
   * Raster eines Sitzplans. Zeile 0 liegt an der Tafel; aus Sicht der Lehrkraft
   * wird der Plan um 180° gedreht (Tafel unten, links und rechts vertauscht).
   */
  let {
    seating,
    teacherView = false,
    cell,
    compact = false,
  }: {
    seating: Seating;
    teacherView?: boolean;
    cell: Snippet<[{ key: string; desk: boolean; studentId: string | undefined }]>;
    compact?: boolean;
  } = $props();

  const desks = $derived(new Set(seating.desks));
  const rows = $derived(Array.from({ length: seating.rows }, (_, i) => (teacherView ? seating.rows - 1 - i : i)));
  const cols = $derived(Array.from({ length: seating.cols }, (_, i) => (teacherView ? seating.cols - 1 - i : i)));
  /** Spalten ganz ohne Tisch sind Gänge und werden schmal dargestellt. */
  const aisle = $derived(cols.map((c) => !seating.desks.some((k) => k.endsWith(`,${c}`))));
  /** Gänge dürfen beim Bearbeiten nicht zu schmal werden, sonst trifft man das Feld nicht. */
  const template = $derived(aisle.map((a) => (a ? (compact ? 'minmax(1.25rem, 0.3fr)' : 'minmax(2rem, 0.35fr)') : 'minmax(4.25rem, 1fr)')).join(' '));
  const minWidth = $derived(aisle.reduce((sum, a) => sum + (a ? (compact ? 1.25 : 2) : 4.25), 0) + seating.cols * 0.375);
</script>

{#snippet board()}
  <div class="mx-auto w-2/5 min-w-32 rounded-md bg-slate-700 py-1 text-center text-[0.6875rem] font-semibold uppercase tracking-wider text-white/90 dark:bg-slate-600 print:border print:border-black print:bg-white print:text-black">Tafel</div>
{/snippet}

<div class="grid gap-3" style="min-width: {minWidth}rem">
  {#if !teacherView}{@render board()}{/if}
  <div class="grid {compact ? 'gap-1' : 'gap-1.5'}" style="grid-template-columns: {template}; min-width: {minWidth}rem" role="grid" aria-label="Sitzplan">
    {#each rows as r (r)}
      {#each cols as c (c)}
        {@const key = seatKey(r, c)}
        {@render cell({ key, desk: desks.has(key), studentId: seating.seats[key] })}
      {/each}
    {/each}
  </div>
  {#if teacherView}{@render board()}{/if}
</div>
