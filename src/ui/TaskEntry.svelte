<script lang="ts">
  import { ABSENT_COMMENT, allowsMakeup, gradeKeyById, setAssessmentGrade, setTaskPoints, setTotalOnly, STATUS_LABEL, typeById } from '../lib/state/actions';
  import { gradeFromPoints } from '../lib/domain/gradeKey';
  import { formatPoints, parseTaskPoints, sumTaskPoints } from '../lib/domain/tasks';
  import { pointsHint } from '../lib/domain/inputHints';
  import { RowHint } from '../lib/state/rowHint.svelte';
  import HintRow from './HintRow.svelte';
  import type { Assessment, Course, Grade, SchoolClass, Student, Task } from '../lib/domain/types';
  import { taskOrder } from '../lib/state/taskOrder.svelte';
  import GradeBadge from './GradeBadge.svelte';
  import Icon from './Icon.svelte';

  /**
   * Erfassung eines Nachweises mit Teilaufgaben: Punkte je Aufgabe, Summe und
   * Note werden laufend berechnet. ↵ springt je nach Modus zur nächsten Aufgabe
   * (zeilenweise) oder zum nächsten Schüler (spaltenweise), X = nicht teilgenommen.
   */
  let {
    cls,
    course,
    assessment,
    students,
    grades,
    onopen,
  }: {
    cls: SchoolClass;
    course: Course;
    assessment: Assessment;
    students: Student[];
    grades: Map<string, Grade>;
    onopen: (s: Student) => void;
  } = $props();

  const tasks = $derived(assessment.tasks ?? []);
  const hint = new RowHint();
  const total = $derived(assessment.maxPoints ?? 0);
  const key = $derived(gradeKeyById(assessment.gradeKeyId));
  const makeup = $derived(allowsMakeup(typeById(assessment.typeId)));

  function cell(row: number, col: number): HTMLInputElement | null {
    return document.querySelector<HTMLInputElement>(`[data-task="${row}-${col}"]`) ?? document.querySelector<HTMLInputElement>(`[data-task="${row}-total"]`);
  }

  function focusCell(row: number, col: number) {
    if (row < 0 || row >= students.length) return;
    const el = cell(row, col);
    if (el && !el.disabled) {
      el.focus();
      el.select();
    } else if (el) {
      // Gesperrte Zeile (z. B. Note 6 wegen Versäumnis) überspringen.
      focusCell(row + 1, col);
    }
  }

  /** Nächstes Feld nach ↵: zeilenweise zur nächsten Aufgabe, spaltenweise zum nächsten Schüler. */
  function next(row: number, col: number) {
    if (taskOrder.mode === 'spalte') focusCell(row + 1, col);
    else if (col + 1 < tasks.length && !grades.get(students[row].id)?.totalOnly) focusCell(row, col + 1);
    else focusCell(row + 1, 0);
  }

  function shake(el: HTMLInputElement, prev: string) {
    el.value = prev;
    el.classList.add('animate-shake', 'ring-rose-400!');
    setTimeout(() => el.classList.remove('animate-shake', 'ring-rose-400!'), 450);
  }

  function points(g: Grade | undefined): Record<string, number> {
    return g?.taskPoints ? $state.snapshot(g.taskPoints) : {};
  }

  /** Übernimmt eine Eingabe; liefert false bei ungültigem Wert. */
  function commit(st: Student, t: Task, el: HTMLInputElement): boolean {
    const g = grades.get(st.id);
    const prev = formatPoints(g?.taskPoints?.[t.id]);
    const text = el.value.trim();
    if (text === prev) return true;
    if (/^x$/i.test(text)) {
      markAbsent(st);
      el.value = '';
      return true;
    }
    const v = parseTaskPoints(text, t.maxPoints);
    if (v === undefined) return (hint.show(st.id, pointsHint(text, t.maxPoints, t.label)), shake(el, prev), false);
    hint.clear(st.id);
    const p = points(g);
    if (v === null) delete p[t.id];
    else p[t.id] = v;
    setTaskPoints(cls, course, assessment, st.id, p);
    el.value = formatPoints(v);
    return true;
  }

  function commitTotal(st: Student, el: HTMLInputElement): boolean {
    const g = grades.get(st.id);
    const prev = formatPoints(g?.points);
    const text = el.value.trim();
    if (text === prev) return true;
    const v = parseTaskPoints(text, total);
    if (v === undefined) return (hint.show(st.id, pointsHint(text, total, 'Gesamtpunkte')), shake(el, prev), false);
    hint.clear(st.id);
    if (v === null) setAssessmentGrade(cls, course, assessment, st.id, { value: null, points: null, status: 'gewertet', comment: g?.comment ?? '' });
    else setAssessmentGrade(cls, course, assessment, st.id, { value: gradeFromPoints(v, total, key), points: v, status: 'gewertet', comment: g?.comment === ABSENT_COMMENT ? '' : (g?.comment ?? '') });
    // Leerer Eintrag ohne Bemerkung wurde entfernt: dann wieder auf Teilaufgaben.
    if (v === null && !grades.get(st.id)?.comment) setTotalOnly(cls, course, assessment, st.id, false);
    return true;
  }

  function onkeydown(e: KeyboardEvent, st: Student, row: number, col: number, t: Task | null) {
    const el = e.target as HTMLInputElement;
    const ok = () => (t ? commit(st, t, el) : commitTotal(st, el));
    if (e.key === 'Enter') {
      e.preventDefault();
      if (ok()) next(row, col);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (ok()) focusCell(row + 1, col);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (ok()) focusCell(row - 1, col);
    } else if (e.key === 'Escape') {
      el.value = t ? formatPoints(grades.get(st.id)?.taskPoints?.[t.id]) : formatPoints(grades.get(st.id)?.points);
      el.blur();
    } else if ((e.key === 'x' || e.key === 'X') && !e.metaKey && !e.ctrlKey && !el.value) {
      e.preventDefault();
      markAbsent(st);
      focusCell(row + 1, col);
    }
  }

  function markAbsent(st: Student) {
    const g = grades.get(st.id);
    setAssessmentGrade(cls, course, assessment, st.id, { value: null, points: null, status: makeup ? 'nachtermin' : 'nicht_gewertet', comment: g?.comment || ABSENT_COMMENT });
  }

  /** Leere Aufgaben einer angefangenen Arbeit mit 0 Punkten füllen. */
  function fillZeros(st: Student) {
    const p = points(grades.get(st.id));
    for (const t of tasks) p[t.id] ??= 0;
    setTaskPoints(cls, course, assessment, st.id, p);
  }
</script>

<div class="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-2 text-[0.75rem] text-slate-500 dark:border-line-dark">
  <span>Eingabe</span>
  <div class="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-white/5" role="radiogroup" aria-label="Reihenfolge der Eingabe">
    {#each [{ v: 'zeile', l: 'zeilenweise', h: '↵ springt zur nächsten Aufgabe desselben Schülers' }, { v: 'spalte', l: 'spaltenweise', h: '↵ springt zum nächsten Schüler in derselben Aufgabe – praktisch, wenn Aufgabe für Aufgabe korrigiert wird' }] as o (o.v)}
      <button
        type="button"
        role="radio"
        aria-checked={taskOrder.mode === o.v}
        title={o.h}
        class="rounded-md px-2.5 py-1 font-medium transition {taskOrder.mode === o.v ? 'bg-white text-slate-800 shadow-sm dark:bg-white/10 dark:text-slate-100' : 'hover:text-slate-700 dark:hover:text-slate-300'}"
        onclick={() => taskOrder.set(o.v as 'zeile' | 'spalte')}>{o.l}</button
      >
    {/each}
  </div>
  <span class="hidden sm:inline">{taskOrder.mode === 'spalte' ? 'Aufgabe für Aufgabe durch den Stapel' : 'Arbeit für Arbeit'}</span>
</div>
<div class="overflow-x-auto">
  <table class="w-full text-[0.8125rem]">
    <thead class="text-left text-[0.6875rem] uppercase tracking-wider text-slate-400">
      <tr>
        <th class="w-10 px-5 py-2 font-semibold">#</th>
        <th class="px-2 py-2 font-semibold">Name</th>
        {#each tasks as t, i (t.id)}
          <th class="px-0.5 py-2 text-center font-semibold normal-case tracking-normal {i === 0 ? 'border-l border-slate-100 dark:border-line-dark' : ''}">
            <div class="text-slate-600 dark:text-slate-300">{t.label}</div>
            <div class="text-[0.625rem] font-medium text-slate-400">{formatPoints(t.maxPoints)} P</div>
          </th>
        {/each}
        <th class="w-16 border-l border-slate-100 px-2 py-2 text-center font-semibold dark:border-line-dark">Σ<div class="text-[0.625rem] font-medium normal-case tracking-normal">{formatPoints(total)} P</div></th>
        <th class="w-16 px-2 py-2 text-center font-semibold">Note</th>
        <th class="w-28"></th>
      </tr>
    </thead>
    <tbody>
      {#each students as st, row (st.id)}
        {@const g = grades.get(st.id)}
        {@const s = sumTaskPoints(tasks, g?.taskPoints)}
        {@const off = !!g && g.status !== 'gewertet'}
        {@const locked = off && g?.status !== 'nachtermin'}
        <tr class="group border-t border-slate-100 transition dark:border-line-dark {off ? 'bg-slate-50/60 dark:bg-white/[0.02]' : 'hover:bg-brand-50/40 dark:hover:bg-white/[0.02]'}">
          <td class="px-5 py-1.5 tabular-nums text-slate-400">{row + 1}</td>
          <td class="whitespace-nowrap px-2 py-1.5 font-medium">{st.lastName}, <span class="font-normal text-slate-500">{st.firstName}</span></td>
          {#if g?.totalOnly}
            <td colspan={tasks.length} class="border-l border-slate-100 px-1.5 py-1 dark:border-line-dark">
              <div class="flex items-center gap-2">
                <input
                  data-task="{row}-total"
                  class="h-8 w-[4.5rem] rounded-lg border-0 bg-transparent text-center text-[0.8125rem] tabular-nums outline-none ring-1 ring-inset ring-slate-200/70 transition placeholder:text-slate-300 hover:ring-slate-300 focus:bg-white focus:shadow-glow focus:ring-brand-400 disabled:opacity-40 dark:ring-line-dark dark:focus:bg-white/10"
                  inputmode="decimal"
                  autocomplete="off"
                  placeholder="·"
                  value={formatPoints(g.points)}
                  disabled={locked}
                  onfocus={(e) => (e.target as HTMLInputElement).select()}
                  onchange={(e) => commitTotal(st, e.target as HTMLInputElement)}
                  onkeydown={(e) => onkeydown(e, st, row, 0, null)}
                  aria-label="{st.firstName} {st.lastName}: Gesamtpunkte"
                />
                <span class="text-[0.6875rem] text-slate-500">Gesamtpunkte · abweichende Arbeit, zählt nicht in die Aufgabenanalyse</span>
              </div>
            </td>
          {:else}
            {#each tasks as t, col (t.id)}
              {@const v = g?.taskPoints?.[t.id]}
              <td class="px-0.5 py-1 text-center {col === 0 ? 'border-l border-slate-100 pl-1.5 dark:border-line-dark' : ''}">
                <input
                  data-task="{row}-{col}"
                  class="h-8 w-12 rounded-lg border-0 bg-transparent text-center text-[0.8125rem] tabular-nums outline-none ring-1 ring-inset ring-slate-200/70 transition placeholder:text-slate-300 hover:ring-slate-300 focus:bg-white focus:shadow-glow focus:ring-brand-400 disabled:opacity-40 dark:ring-line-dark dark:placeholder:text-slate-600 dark:focus:bg-white/10
                    {v != null && v === t.maxPoints ? 'text-emerald-700 dark:text-emerald-300' : ''} {v === 0 ? 'text-rose-600 dark:text-rose-400' : ''}"
                  inputmode="decimal"
                  autocomplete="off"
                  placeholder="·"
                  title="{t.label}: 0–{formatPoints(t.maxPoints)} Punkte"
                  value={formatPoints(v)}
                  disabled={locked}
                  onfocus={(e) => (e.target as HTMLInputElement).select()}
                  onchange={(e) => commit(st, t, e.target as HTMLInputElement)}
                  onkeydown={(e) => onkeydown(e, st, row, col, t)}
                  aria-label="{st.firstName} {st.lastName}: {t.label}"
                />
              </td>
            {/each}
          {/if}
          <td class="border-l border-slate-100 px-2 py-1 text-center tabular-nums dark:border-line-dark">
            {#if g?.totalOnly}
              <span class="font-medium">{formatPoints(g.points)}</span>
            {:else if s.filled}
              <span class={s.complete ? 'font-medium' : 'text-slate-400'} title={s.complete ? '' : `${s.filled} von ${tasks.length} Aufgaben eingetragen`}>{formatPoints(s.sum)}</span>
            {/if}
          </td>
          <td class="px-2 py-1 text-center">
            {#if g && (g.value || g.status !== 'gewertet')}
              <GradeBadge value={g.value} status={g.status} title={g.status !== 'gewertet' ? g.comment || STATUS_LABEL[g.status] : ''} pop={g.status === 'gewertet'} />
            {:else if s.filled}
              <span class="text-[0.6875rem] text-amber-600" title="Es fehlen noch Aufgaben">offen</span>
            {/if}
          </td>
          <td class="whitespace-nowrap px-2 py-1 text-right">
            {#if !g?.totalOnly && s.filled && !s.complete && !locked}
              <button
                class="rounded-md px-1.5 py-0.5 text-[0.6875rem] font-medium text-slate-500 ring-1 ring-inset ring-slate-200 transition hover:bg-slate-50 dark:ring-line-dark dark:hover:bg-white/5"
                title="Nicht bearbeitete Aufgaben mit 0 Punkten eintragen"
                onclick={() => fillZeros(st)}>Rest = 0</button
              >
            {/if}
            <button
              class="rounded-md px-1.5 py-0.5 text-[0.6875rem] font-medium ring-1 ring-inset transition {g?.totalOnly
                ? 'bg-sky-100 text-sky-800 ring-sky-300 dark:bg-sky-500/15 dark:text-sky-200'
                : 'text-slate-500 ring-slate-200 opacity-0 hover:bg-slate-50 group-hover:opacity-100 focus:opacity-100 dark:ring-line-dark dark:hover:bg-white/5'}"
              title={g?.totalOnly ? 'Zurück zu Punkten je Aufgabe' : 'Abweichende Arbeit (z. B. Nachschrift): nur Gesamtpunkte erfassen'}
              onclick={() => setTotalOnly(cls, course, assessment, st.id, !g?.totalOnly)}>nur Σ</button
            >
            <button class="btn btn-ghost h-7 w-7 px-0 opacity-0 transition group-hover:opacity-100 focus:opacity-100" title="Status, Bemerkung, Verlauf" onclick={() => onopen(st)}>
              <Icon name="edit" size={14} />
            </button>
          </td>
        </tr>
        {#if hint.id === st.id}<HintRow text={hint.text} cols={tasks.length + 5} />{/if}
      {/each}
    </tbody>
  </table>
</div>
