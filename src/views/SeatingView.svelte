<script lang="ts">
  import {
    addNote,
    addObservation,
    addSingleGrade,
    courseDefaultType,
    courseStudents,
    courseTypes,
    findClass,
    findCourse,
    NOTE_TOPICS,
    setSeating,
    startObservation,
    subjectOf,
    todayIso,
    yearOf,
  } from '../lib/state/actions';
  import {
    applyTemplate,
    cleanSeating,
    daysSince,
    distribute,
    lastContacts,
    MAX_COLS,
    MAX_ROWS,
    newSeating,
    pickNext,
    placeStudent,
    resize,
    STALE_DAYS,
    TEMPLATE_LABEL,
    toggleDesk,
    unplaced,
    unseat,
    type SeatingTemplate,
  } from '../lib/domain/seating';
  import type { GradeValue, NoteTopic, Seating, Stars as StarValue, Student } from '../lib/domain/types';
  import { href } from '../lib/state/router.svelte';
  import { seatingView } from '../lib/state/seatingView.svelte';
  import { toast } from '../lib/state/toast.svelte';
  import PageHeader from '../ui/PageHeader.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import SeatingGrid from '../ui/SeatingGrid.svelte';
  import Icon from '../ui/Icon.svelte';
  import Empty from '../ui/Empty.svelte';
  import Modal from '../ui/Modal.svelte';
  import Stars from '../ui/Stars.svelte';

  let { classId, courseId }: { classId: string; courseId: string } = $props();
  const cls = $derived(findClass(classId));
  const course = $derived(findCourse(cls, courseId));
  const subject = $derived(course ? subjectOf(course) : undefined);
  const students = $derived(cls && course ? courseStudents(cls, course).filter((s) => !s.leftAt) : []);
  const ids = $derived(students.map((s) => s.id));
  const byId = $derived(new Map(students.map((s) => [s.id, s])));
  /** Gespeicherter Plan, bereinigt um Ausgetretene und Schüler, die den Kurs nicht besuchen. */
  const plan = $derived(course?.seating ? cleanSeating(course.seating, ids) : null);
  const free = $derived(plan ? unplaced(plan, ids) : []);
  /** Andere Kurse der Klasse mit Sitzplan, zum Übernehmen. */
  const sources = $derived(cls && course ? cls.courses.filter((c) => c.id !== course.id && c.seating?.desks.length) : []);

  let mode = $state<'unterricht' | 'bearbeiten'>('unterricht');
  $effect(() => {
    // Ohne Platzierungen gibt es im Unterricht nichts zu tun.
    if (plan && !Object.keys(plan.seats).length) mode = 'bearbeiten';
  });
  const teacherView = $derived(seatingView.perspective === 'lehrkraft');
  // Ansicht merken, sobald sie umgeschaltet wird.
  $effect(() => {
    void seatingView.perspective;
    void seatingView.markers;
    seatingView.save();
  });

  function commit(next: Seating | undefined) {
    if (!cls || !course) return;
    setSeating(cls, course, next ? cleanSeating(next, ids) : undefined);
  }

  // ---------- Anlegen ----------
  let template = $state<SeatingTemplate>('reihen');
  function create() {
    commit(newSeating(students.length, template));
    mode = 'bearbeiten';
  }
  function copyFrom(id: string) {
    const src = cls?.courses.find((c) => c.id === id)?.seating;
    if (!src) return;
    commit(structuredClone($state.snapshot(src)));
    const missing = unplaced(cleanSeating(src, ids), ids).length;
    toast.success(`Sitzplan übernommen${missing ? ` · ${missing} ohne Platz` : ''}.`);
  }

  // ---------- Bearbeiten ----------
  /** Ausgewählter Schüler zum Setzen per Tippen (Alternative zum Ziehen, auch für Touch). */
  let selected = $state<string | null>(null);
  let dragOver = $state<string | null>(null);

  function place(studentId: string, key: string) {
    if (!plan) return;
    commit(placeStudent(plan, studentId, key));
    selected = null;
  }
  function onDeskClick(key: string, desk: boolean, sid: string | undefined) {
    if (!plan) return;
    if (!desk) {
      commit(toggleDesk(plan, key));
      return;
    }
    if (selected && selected !== sid) place(selected, key);
    else if (sid) selected = selected === sid ? null : sid;
  }
  function dragStart(e: DragEvent, sid: string) {
    e.dataTransfer?.setData('text/plain', sid);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
    selected = null;
  }
  function dropOn(e: DragEvent, key: string) {
    e.preventDefault();
    dragOver = null;
    const sid = e.dataTransfer?.getData('text/plain');
    if (sid && byId.has(sid)) place(sid, key);
  }
  function dropOff(e: DragEvent) {
    e.preventDefault();
    dragOver = null;
    const sid = e.dataTransfer?.getData('text/plain');
    if (sid && plan) commit(unseat(plan, sid));
  }
  function onUnplacedClick() {
    if (selected && plan) {
      commit(unseat(plan, selected));
      selected = null;
    }
  }

  let rowsInput = $state(0);
  let colsInput = $state(0);
  $effect(() => {
    if (plan) {
      rowsInput = plan.rows;
      colsInput = plan.cols;
    }
  });
  function applySize() {
    if (plan && (rowsInput !== plan.rows || colsInput !== plan.cols)) commit(resize(plan, rowsInput, colsInput));
  }

  let confirmDelete = $state(false);

  // ---------- Unterricht ----------
  const year = $derived(cls ? yearOf(cls) : undefined);
  const today = todayIso();
  const last = $derived(course && year ? lastContacts(course, year, today) : new Map<string, string>());
  /** Einträge der laufenden Beobachtungsphase je Schüler. */
  const running = $derived(new Map((course?.observations ?? []).filter((p) => !p.closedAt).map((p) => [p.studentId, p.entries.length])));
  function stale(id: string): boolean {
    const d = daysSince(last.get(id), today);
    return d === null || d > STALE_DAYS;
  }

  /** In dieser Stunde schon gezogen (nur im Speicher, gilt bis zum Verlassen der Seite). */
  let drawn = $state<Set<string>>(new Set());
  let picked = $state<string | null>(null);
  function draw() {
    let next = pickNext(ids, last, drawn);
    if (!next) {
      drawn = new Set();
      next = pickNext(ids, last, drawn);
    }
    picked = next;
    if (next) drawn = new Set([...drawn, next]);
  }

  // Schnelleingabe für einen Platz
  let actionFor = $state<Student | null>(null);
  let actionOpen = $state(false);
  let tab = $state<'beobachtung' | 'note' | 'notiz'>('beobachtung');
  let stars = $state<StarValue | null>(null);
  let text = $state('');
  let gradeValue = $state<GradeValue | null>(null);
  let typeId = $state('');
  let topic = $state<NoteTopic>('lob');
  const types = $derived(course ? courseTypes(course, 'quick') : []);

  function openActions(s: Student) {
    actionFor = s;
    stars = null;
    text = '';
    gradeValue = null;
    if (course && !types.some((t) => t.id === typeId)) typeId = courseDefaultType(course, 'quick');
    actionOpen = true;
  }

  const canSave = $derived(tab === 'beobachtung' ? stars !== null : tab === 'note' ? gradeValue !== null && !!typeId : text.trim().length > 0);

  function saveAction(e: Event) {
    e.preventDefault();
    if (!cls || !course || !actionFor || !canSave) return;
    const s = actionFor;
    if (tab === 'beobachtung') {
      const phase = startObservation(cls, course, s.id);
      addObservation(cls, phase, { at: today, stars: stars!, text });
      toast.success(`Beobachtung für ${s.firstName} gespeichert.`);
    } else if (tab === 'note') {
      addSingleGrade(cls, course, s.id, typeId, '', { value: gradeValue, comment: text.trim(), performedAt: new Date().toISOString() });
      toast.success(`Note ${gradeValue} für ${s.firstName} gespeichert.`);
    } else {
      addNote(cls, s.id, { at: new Date().toISOString(), topic, text });
      toast.success(`Notiz für ${s.firstName} gespeichert.`);
    }
    if (picked === s.id) picked = null;
    actionOpen = false;
  }
</script>

{#snippet name(s: Student, small = false)}
  <span class="block truncate font-semibold leading-tight {small ? 'text-[0.71875rem]' : 'text-[0.8125rem]'}">{s.firstName}</span>
  <span class="block truncate text-[0.65625rem] leading-tight text-slate-500 print:text-black">{s.lastName}</span>
{/snippet}

{#if !cls || !course}
  <div class="p-8"><Empty icon="book" title="Unterricht nicht gefunden" /></div>
{:else}
  <PageHeader title="Sitzplan" eyebrow="Klasse {cls.name} · {subject?.name ?? 'Fach'}" back={href.course(cls.id, course.id)}>
    {#snippet actions()}
      {#if plan}
        <Segmented bind:value={mode} options={[{ value: 'unterricht', label: 'Unterricht' }, { value: 'bearbeiten', label: 'Bearbeiten' }]} />
        <button class="btn btn-ghost" onclick={() => window.print()}><Icon name="print" size={15} /> Drucken</button>
      {/if}
    {/snippet}
    {#if plan}
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Segmented
          bind:value={seatingView.perspective}
          options={[
            { value: 'lehrkraft', label: 'Sicht vom Pult' },
            { value: 'klasse', label: 'Sicht der Klasse' },
          ]}
        />
        {#if mode === 'unterricht'}
          <label class="flex items-center gap-2 text-[0.78125rem] text-slate-600 dark:text-slate-300" title="Beobachtungen und „lange nicht dran“ zeigen. Am Beamer besser aus.">
            <input type="checkbox" class="h-3.5 w-3.5 accent-brand-600" bind:checked={seatingView.markers} />
            Markierungen
          </label>
          <button class="btn btn-soft ml-auto" onclick={draw}><Icon name="sparkles" size={15} /> Wer ist dran?</button>
        {:else}
          <span class="text-[0.75rem] text-slate-500">Namen auf Tische ziehen oder antippen und dann den Tisch antippen. Leeres Feld antippen: Tisch setzen.</span>
        {/if}
      </div>
    {/if}
  </PageHeader>

  <div class="px-8 py-6">
    {#if !students.length}
      <Empty icon="users" title="Keine Schülerinnen und Schüler" text="Füge zuerst Schülerinnen und Schüler zur Klasse hinzu." />
    {:else if !plan}
      <div class="card mx-auto grid max-w-xl gap-4 p-6">
        <div>
          <h2 class="text-[1rem] font-semibold">Sitzplan anlegen</h2>
          <p class="mt-1 text-[0.8125rem] text-slate-500">
            Der Plan gilt für diesen Unterricht. Im Unterricht tippst du dann auf einen Platz, um eine Beobachtung, eine Note oder eine Notiz einzutragen.
          </p>
        </div>
        <label>
          <span class="label">Vorlage</span>
          <select class="field" bind:value={template}>
            {#each Object.entries(TEMPLATE_LABEL) as [k, l] (k)}<option value={k}>{l}</option>{/each}
          </select>
        </label>
        <div class="flex flex-wrap gap-2">
          <button class="btn btn-primary" onclick={create}><Icon name="plus" size={15} /> Anlegen</button>
          {#each sources as src (src.id)}
            <button class="btn btn-soft" onclick={() => copyFrom(src.id)}>Aus {subjectOf(src)?.name ?? 'Kurs'} übernehmen</button>
          {/each}
        </div>
      </div>
    {:else}
      <div class="print-only mb-4">
        <h1 class="text-[1.25rem] font-semibold">Sitzplan Klasse {cls.name} · {subject?.name}</h1>
      </div>
      <div class="grid items-start gap-6 {mode === 'bearbeiten' ? 'xl:grid-cols-[1fr_16rem]' : ''}">
        <div class="card overflow-x-auto p-5 print:border-0 print:p-0 print:shadow-none">
          {#if mode === 'unterricht' && picked && byId.get(picked)}
            {@const p = byId.get(picked)!}
            <div class="no-print mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-brand-50 px-4 py-2.5 text-brand-900 dark:bg-brand-500/15 dark:text-brand-100">
              <Icon name="sparkles" size={16} />
              <span class="text-[0.9375rem]">Dran: <strong>{p.firstName} {p.lastName}</strong></span>
              <span class="ml-auto flex gap-2">
                <button class="btn btn-ghost h-8" onclick={() => openActions(p)}>Eintragen</button>
                <button class="btn btn-ghost h-8" onclick={draw}>Nächster</button>
                <button class="btn btn-ghost h-8 w-8 px-0" aria-label="Schließen" onclick={() => (picked = null)}><Icon name="x" size={14} /></button>
              </span>
            </div>
          {/if}
          <div>
            <SeatingGrid seating={plan} {teacherView} compact={mode === 'unterricht'}>
              {#snippet cell({ key, desk, studentId })}
                {@const s = studentId ? byId.get(studentId) : undefined}
                {#if mode === 'bearbeiten'}
                  {#if desk}
                    <div
                      class="group relative h-14 rounded-lg border text-left transition {dragOver === key
                        ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15'
                        : s && selected === s.id
                          ? 'border-brand-500 bg-white ring-2 ring-brand-500/40 dark:bg-white/10'
                          : s
                            ? 'border-slate-200 bg-white dark:border-line-dark dark:bg-white/[0.06]'
                            : selected
                              ? 'border-dashed border-brand-300 bg-brand-50/50 dark:border-brand-500/40 dark:bg-brand-500/5'
                              : 'border-dashed border-slate-300 bg-slate-50 dark:border-line-dark dark:bg-white/[0.02]'}"
                      role="gridcell"
                      tabindex="-1"
                      ondragover={(e) => {
                        e.preventDefault();
                        dragOver = key;
                      }}
                      ondragleave={() => dragOver === key && (dragOver = null)}
                      ondrop={(e) => dropOn(e, key)}
                    >
                      <button
                        type="button"
                        class="h-full w-full cursor-pointer px-2 py-1 text-left"
                        draggable={!!s}
                        ondragstart={(e) => s && dragStart(e, s.id)}
                        onclick={() => onDeskClick(key, true, s?.id)}
                        aria-label={s ? `${s.firstName} ${s.lastName}` : 'Freier Platz'}
                      >
                        {#if s}{@render name(s, true)}{:else}<span class="text-[0.6875rem] text-slate-400">frei</span>{/if}
                      </button>
                      {#if plan}
                        <button
                          type="button"
                          class="absolute -right-1.5 -top-1.5 hidden h-5 w-5 place-items-center rounded-full bg-slate-700 text-white shadow group-hover:grid dark:bg-slate-500"
                          title={s ? 'Platz räumen' : 'Tisch entfernen'}
                          aria-label={s ? 'Platz räumen' : 'Tisch entfernen'}
                          onclick={() => plan && commit(s ? unseat(plan, s.id) : toggleDesk(plan, key))}><Icon name="x" size={11} stroke={2.5} /></button
                        >
                      {/if}
                    </div>
                  {:else}
                    <button
                      type="button"
                      class="h-14 rounded-lg border border-transparent text-slate-300 transition hover:border-dashed hover:border-slate-300 hover:text-slate-400 dark:text-white/10 dark:hover:border-line-dark"
                      title="Tisch setzen"
                      aria-label="Tisch setzen"
                      onclick={() => onDeskClick(key, false, undefined)}>+</button
                    >
                  {/if}
                {:else if desk}
                  {#if s}
                    {@const isStale = seatingView.markers && stale(s.id)}
                    {@const obs = running.get(s.id) ?? 0}
                    <button
                      type="button"
                      class="relative h-16 rounded-lg border px-2 py-1.5 text-left transition hover:-translate-y-0.5 hover:shadow-lift active:scale-[0.98] print:h-14 print:border-black print:shadow-none {picked === s.id
                        ? 'border-brand-500 bg-brand-50 ring-4 ring-brand-500/30 dark:bg-brand-500/20'
                        : isStale
                          ? 'border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10'
                          : 'border-slate-200 bg-white dark:border-line-dark dark:bg-white/[0.06]'}"
                      onclick={() => openActions(s)}
                      title={seatingView.markers ? `${obs ? `${obs} Beobachtung${obs === 1 ? '' : 'en'} in laufender Phase · ` : ''}${last.get(s.id) ? `zuletzt dran am ${new Date(`${last.get(s.id)}T12:00:00`).toLocaleDateString('de-DE')}` : 'in diesem Halbjahr noch nicht dran'}` : `${s.firstName} ${s.lastName}`}
                    >
                      {@render name(s)}
                      {#if seatingView.markers && obs}
                        <span class="no-print absolute bottom-1 right-1.5 rounded-full bg-brand-100 px-1.5 text-[0.625rem] font-semibold tabular-nums text-brand-700 dark:bg-brand-500/25 dark:text-brand-200">{obs}</span>
                      {/if}
                    </button>
                  {:else}
                    <div class="h-16 rounded-lg border border-dashed border-slate-200 print:h-14 print:border-slate-400 dark:border-line-dark"></div>
                  {/if}
                {:else}
                  <div class="h-16 print:h-14"></div>
                {/if}
              {/snippet}
            </SeatingGrid>
          </div>
          {#if mode === 'unterricht' && free.length}
            <div class="no-print mt-5 border-t border-slate-100 pt-4 dark:border-line-dark">
              <div class="mb-2 text-[0.6875rem] font-semibold uppercase tracking-wider text-slate-400">Ohne Platz</div>
              <div class="flex flex-wrap gap-1.5">
                {#each free as id (id)}
                  {@const s = byId.get(id)!}
                  <button class="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[0.78125rem] transition hover:border-brand-300 dark:border-line-dark dark:bg-white/5" onclick={() => openActions(s)}>{s.firstName} {s.lastName}</button>
                {/each}
              </div>
            </div>
          {/if}
          {#if mode === 'unterricht' && seatingView.markers}
            <p class="no-print mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.6875rem] text-slate-500">
              <span class="flex items-center gap-1.5"><span class="h-3 w-3 rounded border border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10"></span> seit über {STALE_DAYS} Tagen oder in diesem Halbjahr noch nicht dran</span>
              <span class="flex items-center gap-1.5"><span class="rounded-full bg-brand-100 px-1.5 font-semibold text-brand-700 dark:bg-brand-500/25 dark:text-brand-200">2</span> Beobachtungen in laufender Phase</span>
            </p>
          {/if}
        </div>

        {#if mode === 'bearbeiten'}
          <aside class="no-print grid gap-4">
            <div
              class="card p-4 transition {dragOver === 'off' ? 'ring-2 ring-brand-400' : ''}"
              role="group"
              aria-label="Ohne Platz"
              ondragover={(e) => {
                e.preventDefault();
                dragOver = 'off';
              }}
              ondragleave={() => dragOver === 'off' && (dragOver = null)}
              ondrop={dropOff}
            >
              <div class="mb-2 flex items-baseline justify-between">
                <h2 class="text-[0.8125rem] font-semibold">Ohne Platz</h2>
                <span class="text-[0.6875rem] tabular-nums text-slate-500">{free.length} von {students.length}</span>
              </div>
              {#if free.length}
                <div class="flex flex-wrap gap-1.5">
                  {#each free as id (id)}
                    {@const s = byId.get(id)!}
                    <button
                      type="button"
                      draggable="true"
                      ondragstart={(e) => dragStart(e, id)}
                      onclick={() => (selected = selected === id ? null : id)}
                      class="cursor-grab rounded-lg border px-2.5 py-1 text-[0.78125rem] transition active:cursor-grabbing {selected === id
                        ? 'border-brand-500 bg-brand-50 text-brand-800 ring-2 ring-brand-500/30 dark:bg-brand-500/15 dark:text-brand-100'
                        : 'border-slate-200 bg-white hover:border-brand-300 dark:border-line-dark dark:bg-white/5'}">{s.firstName} {s.lastName}</button
                    >
                  {/each}
                </div>
              {:else}
                <p class="text-[0.75rem] text-slate-500">Alle haben einen Platz.</p>
              {/if}
              {#if selected && !free.includes(selected)}
                <button class="btn btn-ghost mt-2 h-8 w-full text-[0.75rem]" onclick={onUnplacedClick}>Platz von {byId.get(selected)?.firstName} räumen</button>
              {/if}
            </div>

            <div class="card grid gap-3 p-4">
              <h2 class="text-[0.8125rem] font-semibold">Verteilen</h2>
              <button class="btn btn-soft" disabled={!free.length} onclick={() => plan && commit(distribute(plan, ids, Math.random, true))}>Übrige zufällig setzen</button>
              <button class="btn btn-ghost" onclick={() => plan && commit(distribute(plan, ids))}>Alle neu zufällig verteilen</button>
              <button class="btn btn-ghost" disabled={!Object.keys(plan.seats).length} onclick={() => plan && commit({ ...plan, seats: {} })}>Alle Plätze räumen</button>
            </div>

            <div class="card grid gap-3 p-4">
              <h2 class="text-[0.8125rem] font-semibold">Raum</h2>
              <div class="grid grid-cols-2 gap-2">
                <label><span class="label">Reihen</span><input class="field" type="number" min="1" max={MAX_ROWS} bind:value={rowsInput} onchange={applySize} /></label>
                <label><span class="label">Spalten</span><input class="field" type="number" min="1" max={MAX_COLS} bind:value={colsInput} onchange={applySize} /></label>
              </div>
              <label>
                <span class="label">Vorlage</span>
                <select class="field" bind:value={template}>
                  {#each Object.entries(TEMPLATE_LABEL) as [k, l] (k)}<option value={k}>{l}</option>{/each}
                </select>
              </label>
              <button class="btn btn-ghost" onclick={() => plan && commit(applyTemplate(plan, template))}>Tische nach Vorlage setzen</button>
              <p class="text-[0.6875rem] text-slate-500">Wer auf einem weggefallenen Tisch saß, steht danach bei „Ohne Platz“.</p>
              {#each sources as src (src.id)}
                <button class="btn btn-ghost" onclick={() => copyFrom(src.id)}>Aus {subjectOf(src)?.name ?? 'Kurs'} übernehmen</button>
              {/each}
              <button class="btn btn-ghost text-rose-600" onclick={() => (confirmDelete = true)}><Icon name="trash" size={15} /> Sitzplan löschen</button>
            </div>
          </aside>
        {/if}
      </div>
    {/if}
  </div>

  <Modal bind:open={confirmDelete} title="Sitzplan löschen?" subtitle="Noten, Beobachtungen und Notizen bleiben erhalten." width="max-w-sm">
    <p class="text-[0.8125rem] text-slate-600 dark:text-slate-300">Der Sitzplan dieses Unterrichts wird entfernt.</p>
    {#snippet footer()}
      <button type="button" class="btn btn-ghost" onclick={() => (confirmDelete = false)}>Abbrechen</button>
      <button
        type="button"
        class="btn btn-primary bg-rose-600 hover:bg-rose-700"
        onclick={() => {
          commit(undefined);
          confirmDelete = false;
        }}>Löschen</button
      >
    {/snippet}
  </Modal>

  {#if actionFor}
    <Modal bind:open={actionOpen} title="{actionFor.firstName} {actionFor.lastName}" subtitle={subject?.name ?? ''} width="max-w-md">
      <form id="seat-action" onsubmit={saveAction} class="grid gap-4">
        <Segmented
          bind:value={tab}
          options={[
            { value: 'beobachtung', label: 'Beobachtung' },
            { value: 'note', label: 'Note' },
            { value: 'notiz', label: 'Notiz' },
          ]}
        />
        {#if tab === 'beobachtung'}
          <div>
            <span class="label">Eindruck heute</span>
            <div class="flex items-center gap-3">
              <Stars value={stars} size={28} onchange={(v) => (stars = v)} />
              <span class="text-[0.75rem] text-slate-500">Tasten 1–5</span>
            </div>
            {#if running.get(actionFor.id)}
              <p class="mt-1.5 text-[0.75rem] text-slate-500">
                Laufende Beobachtung: {running.get(actionFor.id)} Eintr{running.get(actionFor.id) === 1 ? 'ag' : 'äge'} ·
                <a class="text-brand-600 hover:underline" href={href.observation(cls.id, course.id, actionFor.id)}>öffnen</a>
              </p>
            {:else}
              <p class="mt-1.5 text-[0.75rem] text-slate-500">Startet eine neue Beobachtungsphase.</p>
            {/if}
          </div>
        {:else if tab === 'note'}
          <div class="grid grid-cols-6 gap-1.5">
            {#each [1, 2, 3, 4, 5, 6] as v (v)}
              <button
                type="button"
                class="h-11 rounded-xl text-[1rem] font-semibold ring-1 ring-inset transition active:scale-95 {gradeValue === v
                  ? 'bg-brand-600 text-white ring-brand-600'
                  : 'bg-white text-slate-700 ring-slate-200 hover:ring-brand-300 dark:bg-white/5 dark:text-slate-200 dark:ring-line-dark'}"
                onclick={() => (gradeValue = v as GradeValue)}>{v}</button
              >
            {/each}
          </div>
          <label>
            <span class="label">Art</span>
            <select class="field" bind:value={typeId}>
              {#each types as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
            </select>
          </label>
        {:else}
          <label>
            <span class="label">Art der Notiz</span>
            <select class="field" bind:value={topic}>
              {#each Object.entries(NOTE_TOPICS) as [k, l] (k)}<option value={k}>{l}</option>{/each}
            </select>
          </label>
        {/if}
        <label>
          <span class="label">{tab === 'notiz' ? 'Notiz' : tab === 'note' ? 'Bemerkung' : 'Satz zur Beobachtung'}</span>
          <input class="field" bind:value={text} placeholder={tab === 'notiz' ? 'z. B. hilft anderen bei der Gruppenarbeit' : 'optional'} />
        </label>
      </form>
      {#snippet footer()}
        <button type="button" class="btn btn-ghost" onclick={() => (actionOpen = false)}>Abbrechen</button>
        <button form="seat-action" class="btn btn-primary" disabled={!canSave}><Icon name="check" size={15} /> Speichern</button>
      {/snippet}
    </Modal>
  {/if}
{/if}
