<script lang="ts">
  import { untrack } from 'svelte';
  import Modal from '../ui/Modal.svelte';
  import { app } from '../lib/state/app.svelte';
  import { addAssessment, courseDefaultType, courseTypes, isSport, removeAssessment, sportGroupOf, todayIso, updateAssessment } from '../lib/state/actions';
  import { disciplinesFor, templateSpec, validThresholds } from '../lib/domain/sport';
  import SportSpecEditor from '../ui/SportSpecEditor.svelte';
  import { pointRanges } from '../lib/domain/gradeKey';
  import { highestEntered, nextTaskLabel, onStep, taskTotal, validateTasks } from '../lib/domain/tasks';
  import { customWeight } from '../lib/domain/grading';
  import { randomId } from '../lib/crypto/encoding';
  import Icon from '../ui/Icon.svelte';
  import { go, href } from '../lib/state/router.svelte';
  import { toast } from '../lib/state/toast.svelte';
  import type { Assessment, Course, SchoolClass, SportSpec, Task } from '../lib/domain/types';
  import { GRADE_CLASS } from '../ui/colors';

  let {
    open = $bindable(false),
    cls,
    course,
    assessment = null,
  }: { open?: boolean; cls: SchoolClass; course: Course; assessment?: Assessment | null } = $props();

  let typeId = $state('');
  let title = $state('');
  let date = $state(todayIso());
  let weight = $state<number | null>(null);
  let usePoints = $state(false);
  let maxPoints = $state<number | null>(null);
  let gradeKeyId = $state('');
  /** Punkte je Teilaufgabe statt nur Gesamtpunkte. */
  let useTasks = $state(false);
  let tasks = $state<Task[]>([]);
  let confirmDelete = $state(false);
  /** Sport: Bewertung mit Messwerten und Teilnoten (sonst einfache Note 1–6). */
  let useSport = $state(false);
  let spec = $state<SportSpec>({ field: 'leichtathletik', parts: [] });
  let specKey = $state(0);
  let titleTouched = $state(false);
  const sport = $derived(isSport(course));
  const group = $derived(sportGroupOf(course));
  const specOk = $derived(
    !useSport || (spec.parts.length > 0 && spec.parts.every((p) => p.kind === 'note' || validThresholds(p.thresholds, p.better)) && spec.parts.some((p) => p.weight > 0)),
  );

  const types = $derived(courseTypes(course, 'assessment'));
  const type = $derived(app.core.types.find((t) => t.id === typeId));
  const key = $derived(app.core.gradeKeys.find((k) => k.id === gradeKeyId) ?? app.core.gradeKeys[0]);
  const total = $derived(useTasks ? taskTotal(tasks) : maxPoints);
  const ranges = $derived(usePoints && total && total > 0 ? pointRanges(key, total) : []);
  const hasGrades = $derived(!!assessment && course.grades.some((g) => g.assessmentId === assessment!.id));
  const myGrades = $derived(assessment ? course.grades.filter((g) => g.assessmentId === assessment!.id) : []);
  /** Höchste schon eingetragene Punkte je Aufgabe: darunter darf das Maximum nicht sinken. */
  const entered = $derived(assessment?.tasks ? highestEntered(assessment.tasks, myGrades) : {});
  /** Gesamtpunkte ohne Teilaufgaben: positiv, ganze oder halbe Punkte. */
  const maxError = $derived(
    usePoints && !useTasks && maxPoints !== null && !Number.isNaN(maxPoints) && !(maxPoints > 0 && onStep(maxPoints)) ? 'Die Höchstpunktzahl muss größer als 0 sein (ganze oder halbe Punkte).' : null,
  );
  const taskError = $derived.by(() => {
    if (!usePoints || !useTasks) return null;
    const err = validateTasks(tasks);
    if (err) return err;
    const low = tasks.find((t) => entered[t.id] != null && t.maxPoints < entered[t.id]);
    return low ? `${low.label}: Es wurden bereits ${String(entered[low.id]).replace('.', ',')} Punkte vergeben.` : null;
  });
  /** Hinweise, was eine Änderung der Aufgaben mit bereits erfassten Arbeiten macht. */
  const taskNotes = $derived.by(() => {
    const out: string[] = [];
    if (!assessment || !usePoints) return out;
    const old = assessment.tasks ?? [];
    const withTasks = myGrades.filter((g) => g.taskPoints && !g.totalOnly && Object.keys(g.taskPoints).length);
    if (useTasks) {
      const removed = old.filter((t) => !tasks.some((n) => n.id === t.id));
      const lost = withTasks.filter((g) => removed.some((t) => g.taskPoints![t.id] != null)).length;
      if (lost) out.push(`Die Punkte zu ${removed.map((t) => t.label).join(', ')} werden bei ${lost} Arbeit${lost === 1 ? '' : 'en'} entfernt.`);
      const added = tasks.filter((n) => !old.some((t) => t.id === n.id));
      if (added.length && old.length && withTasks.length) out.push(`${withTasks.length} Arbeit${withTasks.length === 1 ? ' ist' : 'en sind'} unvollständig, bis ${added.map((t) => t.label).join(', ')} eingetragen ${added.length === 1 ? 'ist' : 'sind'}.`);
      const legacy = myGrades.filter((g) => !g.taskPoints && g.points !== null).length;
      if (!old.length && legacy) out.push(`${legacy} bereits erfasste Gesamtpunktzahl${legacy === 1 ? '' : 'en'} ${legacy === 1 ? 'bleibt' : 'bleiben'} als „nur Gesamtpunkte“ erhalten.`);
    } else if (old.length && withTasks.length) {
      out.push(`Die Punkte je Aufgabe werden entfernt; vollständige Arbeiten behalten ihre Gesamtpunkte.`);
    }
    return out;
  });

  function addTask() {
    tasks.push({ id: randomId().slice(0, 8), label: nextTaskLabel(tasks), maxPoints: 0 });
    // Fokus auf das Punktefeld der neuen Aufgabe.
    queueMicrotask(() => document.querySelector<HTMLInputElement>(`[data-task-max="${tasks.length - 1}"]`)?.focus());
  }

  $effect(() => {
    if (!open) return;
    confirmDelete = false;
    typeId = assessment?.typeId ?? courseDefaultType(course, 'assessment');
    title = assessment?.title ?? '';
    date = assessment?.date ?? todayIso();
    weight = assessment?.weight ?? null;
    usePoints = !!assessment?.maxPoints;
    maxPoints = assessment?.maxPoints ?? null;
    useTasks = !!assessment?.tasks?.length;
    tasks = assessment?.tasks ? $state.snapshot(assessment.tasks) : [];
    gradeKeyId = assessment?.gradeKeyId ?? app.core.settings.defaultGradeKeyId;
    titleTouched = !!assessment;
    // Nur lokale Werte lesen: geschriebene Zustände hier zu lesen, würde den Effekt erneut auslösen.
    const withSport = assessment ? !!assessment.sport : isSport(course);
    const next = assessment?.sport
      ? $state.snapshot(assessment.sport)
      : templateSpec('leistung', 'leichtathletik', disciplinesFor('leichtathletik').find((d) => d.levels[cls.gradeLevel]) ?? null, cls.gradeLevel, sportGroupOf(course));
    useSport = withSport;
    spec = next;
    untrack(() => specKey++);
    const m = next.parts.find((p) => p.kind !== 'note');
    if (!assessment && withSport && m?.label) title = m.label;
  });

  function nextTitle(): string {
    if (!type) return '';
    const n = course.assessments.filter((a) => a.typeId === type.id).length + 1;
    return `${n}. ${type.name.replace(/ \(.*\)$/, '')}`;
  }

  function save(e: Event) {
    e.preventDefault();
    if (!type) return;
    const data = {
      typeId,
      title: title.trim() || nextTitle(),
      date,
      weight: customWeight(weight, type.weight),
      maxPoints: usePoints && total ? total : null,
      gradeKeyId: usePoints ? gradeKeyId : null,
      tasks: usePoints && useTasks ? tasks.map((t) => ({ ...t, label: t.label.trim() })) : undefined,
      sport: sport && useSport ? $state.snapshot(spec) : undefined,
    };
    if (data.sport) {
      data.maxPoints = null;
      data.gradeKeyId = null;
      data.tasks = undefined;
    }
    if (assessment) {
      updateAssessment(cls, course, assessment.id, data);
      toast.success('Leistungsnachweis gespeichert.');
    } else {
      const a = addAssessment(cls, course, data);
      go(href.assessment(cls.id, course.id, a.id));
    }
    open = false;
  }

  function del() {
    if (!assessment) return;
    removeAssessment(cls, course, assessment.id);
    open = false;
    toast.info('Leistungsnachweis gelöscht.');
    go(href.course(cls.id, course.id));
  }
</script>

<Modal bind:open title={assessment ? 'Leistungsnachweis bearbeiten' : 'Neuer Leistungsnachweis'} width="max-w-xl">
  <form id="assess-form" onsubmit={save} class="grid gap-4">
    <div class="grid grid-cols-[1fr_11rem] gap-3">
      <label>
        <span class="label">Art</span>
        <select class="field" bind:value={typeId}>
          {#each types as t (t.id)}<option value={t.id}>{t.name} · {t.category === 'gross' ? 'groß' : 'klein'}</option>{/each}
        </select>
      </label>
      <label><span class="label">Datum</span><input class="field" type="date" bind:value={date} /></label>
    </div>
    <div class="grid grid-cols-[1fr_8rem] gap-3">
      <label><span class="label">Titel</span><input class="field" bind:value={title} placeholder={nextTitle()} oninput={() => (titleTouched = true)} /></label>
      <label>
        <span class="label">Gewicht</span>
        <input class="field" type="number" min="0" step="0.5" bind:value={weight} placeholder={String(type?.weight ?? 1)} />
      </label>
    </div>
    {#if type?.category === 'gross' && weight !== null && weight !== 2}
      <p class="-mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[0.75rem] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">Laut RSO § 23 Abs. 2 Satz 3 haben Schulaufgaben und angesagte Tests doppeltes Gewicht.</p>
    {/if}

    {#if sport}
      <label class="flex items-center gap-2.5 text-[0.8125rem]">
        <input type="checkbox" class="h-4 w-4 accent-brand-600" bind:checked={useSport} disabled={hasGrades && !!assessment?.sport} />
        Mit Messwerten und Teilnoten bewerten <span class="text-slate-500">(sonst Note 1–6 direkt)</span>
      </label>
      {#if useSport}
        {#key specKey}
          <SportSpecEditor bind:spec gradeLevel={cls.gradeLevel} {group} locked={hasGrades && !!assessment?.sport} ontitle={(t) => { if (!titleTouched) title = t; }} />
        {/key}
      {/if}
    {:else}
    <label class="flex items-center gap-2.5 text-[0.8125rem]"><input type="checkbox" class="h-4 w-4 accent-brand-600" bind:checked={usePoints} /> Mit Punkten und Notenschlüssel bewerten</label>
    {/if}

    {#if usePoints && !sport}
      <label class="-mt-1 flex items-center gap-2.5 text-[0.8125rem]">
        <input type="checkbox" class="h-4 w-4 accent-brand-600" bind:checked={useTasks} onchange={() => { if (useTasks && !tasks.length) addTask(); }} />
        Punkte je Teilaufgabe erfassen <span class="text-slate-500">(mit Aufgabenanalyse)</span>
      </label>
      {#if useTasks}
        <div class="rounded-xl border border-slate-200 p-3 dark:border-line-dark">
          <div class="flex flex-wrap gap-2">
            {#each tasks as t, i (t.id)}
              <div class="flex items-center gap-1 rounded-lg bg-slate-50 py-1 pl-1 pr-0.5 ring-1 ring-inset ring-slate-200 dark:bg-white/5 dark:ring-line-dark">
                <input class="h-7 w-14 rounded-md border-0 bg-transparent px-1.5 text-[0.8125rem] font-semibold outline-none focus:bg-white focus:ring-1 focus:ring-brand-400 dark:focus:bg-white/10" bind:value={t.label} aria-label="Bezeichnung Aufgabe {i + 1}" />
                <input
                  data-task-max={i}
                  class="h-7 w-14 rounded-md border-0 bg-white px-1.5 text-right text-[0.8125rem] tabular-nums outline-none ring-1 ring-inset ring-slate-200 focus:ring-brand-400 dark:bg-white/10 dark:ring-line-dark"
                  type="number"
                  min="0.5"
                  step="0.5"
                  bind:value={t.maxPoints}
                  aria-label="Höchstpunktzahl {t.label}"
                  onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTask(); } }}
                />
                <span class="text-[0.6875rem] text-slate-400">P</span>
                <button type="button" class="btn btn-ghost h-6 w-6 px-0 text-slate-400 hover:text-rose-600" title="Aufgabe entfernen" onclick={() => tasks.splice(i, 1)}><Icon name="x" size={12} /></button>
              </div>
            {/each}
            <button type="button" class="btn btn-soft h-9 px-2.5 text-[0.75rem]" onclick={addTask}><Icon name="plus" size={13} /> Aufgabe</button>
          </div>
          <p class="mt-2 text-[0.6875rem] text-slate-500">Ganze oder halbe Punkte. <span class="kbd">↵</span> im Punktefeld legt die nächste Aufgabe an.</p>
        </div>
        {#if taskError}<p class="-mt-2 text-[0.75rem] text-rose-600">{taskError}</p>{/if}
      {/if}
      {#each taskNotes as n (n)}<p class="-mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[0.75rem] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">{n}</p>{/each}
      <div class="grid grid-cols-2 gap-3">
        <label>
          <span class="label">Höchstpunktzahl{useTasks ? ' (Summe)' : ''}</span>
          {#if useTasks}<input class="field tabular-nums" value={String(total ?? 0).replace('.', ',')} disabled />{:else}<input class="field" type="number" min="1" step="0.5" bind:value={maxPoints} />{/if}
        </label>
        <label>
          <span class="label">Notenschlüssel</span>
          <select class="field" bind:value={gradeKeyId}>
            {#each app.core.gradeKeys as k (k.id)}<option value={k.id}>{k.name} ({k.thresholds.join(' / ')} %)</option>{/each}
          </select>
        </label>
      </div>
      {#if maxError}<p class="-mt-2 text-[0.75rem] text-rose-600">{maxError}</p>{/if}
      {#if ranges.length}
        <div class="grid grid-cols-6 gap-1.5">
          {#each ranges as r (r.grade)}
            <div class="rounded-xl px-2 py-2 text-center ring-1 ring-inset {GRADE_CLASS[r.grade]}">
              <div class="text-[0.9375rem] font-semibold">{r.grade}</div>
              <div class="text-[0.6875rem] tabular-nums opacity-80">{String(r.from).replace('.', ',')}–{String(r.to).replace('.', ',')}</div>
            </div>
          {/each}
        </div>
      {/if}
    {/if}
  </form>
  {#snippet footer()}
    {#if assessment}
      {#if confirmDelete}
        <span class="mr-auto flex items-center gap-2 text-[0.75rem] text-rose-600">
          {hasGrades ? 'Alle Noten dazu werden gelöscht.' : 'Wirklich löschen?'}
          <button type="button" class="btn btn-danger h-8" onclick={del}>Löschen</button>
        </span>
      {:else}
        <button type="button" class="btn btn-ghost mr-auto text-rose-600" onclick={() => (confirmDelete = true)}>Löschen</button>
      {/if}
    {/if}
    <button type="button" class="btn btn-ghost" onclick={() => (open = false)}>Abbrechen</button>
    <button form="assess-form" class="btn btn-primary" disabled={!typeId || (!sport && usePoints && !(total && total > 0)) || (!sport && !!maxError) || (!sport && !!taskError) || (sport && !specOk)}>{assessment ? 'Speichern' : 'Anlegen und Noten erfassen'}</button>
  {/snippet}
</Modal>
