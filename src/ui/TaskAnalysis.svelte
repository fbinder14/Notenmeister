<script lang="ts">
  import { formatPoints, taskAnalysis, WEAK_RATE } from '../lib/domain/tasks';
  import type { Grade, Task } from '../lib/domain/types';

  /**
   * Aufgabenanalyse: Lösungsquote je Teilaufgabe. Schwach gelöste Aufgaben
   * (unter 50 %) sind hervorgehoben; aufgeklappt nach Notengruppen getrennt.
   */
  let { tasks, grades }: { tasks: Task[]; grades: Grade[] } = $props();

  const stats = $derived(taskAnalysis(tasks, grades));
  const n = $derived(stats[0]?.n ?? 0);
  const pct = (r: number | null) => (r === null ? '–' : `${Math.round(r * 100)} %`);
  let byBand = $state(false);
  const BANDS = ['1–2', '3–4', '5–6'];
</script>

<div class="card p-5">
  <div class="mb-1 flex items-baseline justify-between gap-2">
    <h2 class="text-[0.875rem] font-semibold">Aufgabenanalyse</h2>
    {#if n}<span class="text-[0.6875rem] text-slate-500">{n} Arbeit{n === 1 ? '' : 'en'}</span>{/if}
  </div>
  {#if !n}
    <p class="text-[0.75rem] text-slate-500">Erscheint, sobald die erste Arbeit vollständig eingetragen ist.</p>
  {:else}
    <p class="mb-3 text-[0.6875rem] text-slate-500">Lösungsquote: Durchschnitt in Prozent der Höchstpunktzahl.</p>
    <ul class="grid gap-2.5">
      {#each stats as s (s.task.id)}
        {@const weak = s.rate !== null && s.rate < WEAK_RATE}
        <li>
          <div class="flex items-baseline justify-between gap-2 text-[0.75rem]">
            <span class="font-semibold {weak ? 'text-rose-700 dark:text-rose-300' : ''}">{s.task.label}</span>
            <span class="tabular-nums text-slate-500">
              Ø {formatPoints(s.avg)} / {formatPoints(s.task.maxPoints)} P ·
              <span class="font-semibold {weak ? 'text-rose-700 dark:text-rose-300' : 'text-slate-700 dark:text-slate-200'}">{pct(s.rate)}</span>
            </span>
          </div>
          <div class="mt-1 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/5" role="img" aria-label="{s.task.label}: {pct(s.rate)} gelöst">
            <div class="h-full rounded-full transition-all duration-500 {weak ? 'bg-rose-400' : 'bg-brand-500'}" style="width: {Math.round((s.rate ?? 0) * 100)}%"></div>
          </div>
          {#if byBand}
            <div class="mt-1 grid grid-cols-3 gap-1 text-center text-[0.65625rem] tabular-nums text-slate-500">
              {#each s.bands as b, i (i)}
                <span class="rounded bg-slate-50 py-0.5 dark:bg-white/[0.03] {b !== null && b < WEAK_RATE ? 'text-rose-700 dark:text-rose-300' : ''}">Note {BANDS[i]}: {pct(b)}</span>
              {/each}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    <label class="mt-3 flex items-center gap-2 text-[0.75rem] text-slate-600 dark:text-slate-300">
      <input type="checkbox" class="h-3.5 w-3.5 accent-brand-600" bind:checked={byBand} />
      Nach Notengruppen aufschlüsseln
    </label>
  {/if}
</div>
