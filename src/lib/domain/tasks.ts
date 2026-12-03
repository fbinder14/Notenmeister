import { gradeFromPoints } from './gradeKey';
import type { Grade, GradeKey, GradeValue, Task } from './types';

/**
 * Teilaufgaben eines Leistungsnachweises: Punkte je Aufgabe, Summe, Note und
 * Aufgabenanalyse (Lösungsquote je Aufgabe).
 */

/** Kleinste Punkteinheit bei Teilaufgaben. */
export const TASK_STEP = 0.5;

/** Summe der Höchstpunktzahlen. */
export function taskTotal(tasks: Task[]): number {
  return round(tasks.reduce((s, t) => s + t.maxPoints, 0));
}

/** Ob die Aufgabenliste gespeichert werden kann; sonst eine Meldung. */
export function validateTasks(tasks: Task[]): string | null {
  if (!tasks.length) return 'Mindestens eine Aufgabe anlegen.';
  if (tasks.some((t) => !t.label.trim())) return 'Jede Aufgabe braucht eine Bezeichnung.';
  if (new Set(tasks.map((t) => t.label.trim().toLowerCase())).size !== tasks.length) return 'Die Bezeichnungen der Aufgaben müssen verschieden sein.';
  if (tasks.some((t) => !(t.maxPoints > 0) || !onStep(t.maxPoints))) return 'Jede Aufgabe braucht eine Höchstpunktzahl (ganze oder halbe Punkte).';
  return null;
}

/** Vorschlag für die Bezeichnung der nächsten Aufgabe („A1“, „A2“ …). */
export function nextTaskLabel(tasks: Task[]): string {
  const used = new Set(tasks.map((t) => t.label.trim().toUpperCase()));
  let n = tasks.length + 1;
  while (used.has(`A${n}`)) n++;
  return `A${n}`;
}

/**
 * Liest eine Punkteingabe („4“, „4,5“, „4.5“). Liefert null bei leerer Eingabe,
 * undefined bei ungültiger (keine Zahl, negativ, über dem Maximum, kein halber Schritt).
 */
export function parseTaskPoints(text: string, max: number): number | null | undefined {
  return parsePoints(text, max);
}

/**
 * Liest Punkte („4“, „4,5“, „4.5“) für Teilaufgaben und Gesamtpunkte:
 * null bei leerer Eingabe, undefined bei ungültiger (keine Zahl, negativ,
 * über `max`, kein halber Schritt).
 */
export function parsePoints(text: string, max: number): number | null | undefined {
  const t = text.trim().replace(',', '.');
  if (!t) return null;
  if (!/^\d+(\.\d+)?$/.test(t)) return undefined;
  const v = Number(t);
  if (v > max + 1e-9 || !onStep(v)) return undefined;
  return v;
}

export function formatPoints(v: number | null | undefined): string {
  return v == null ? '' : String(v).replace('.', ',');
}

export interface TaskSum {
  /** Summe der eingetragenen Punkte. */
  sum: number;
  /** Anzahl eingetragener Aufgaben. */
  filled: number;
  /** Alle Aufgaben eingetragen. */
  complete: boolean;
}

export function sumTaskPoints(tasks: Task[], points: Record<string, number> | undefined): TaskSum {
  let sum = 0;
  let filled = 0;
  for (const t of tasks) {
    const v = points?.[t.id];
    if (v == null) continue;
    sum += v;
    filled++;
  }
  return { sum: round(sum), filled, complete: filled === tasks.length && tasks.length > 0 };
}

/** Gesamtpunkte und Note aus den Teilpunkten; beides null, solange Aufgaben fehlen. */
export function taskOutcome(tasks: Task[], points: Record<string, number> | undefined, key: GradeKey): { points: number | null; value: GradeValue | null } {
  const s = sumTaskPoints(tasks, points);
  if (!s.complete) return { points: null, value: null };
  return { points: s.sum, value: gradeFromPoints(s.sum, taskTotal(tasks), key) };
}

/** Teilpunkte ohne Einträge zu Aufgaben, die es nicht mehr gibt. */
export function pruneTaskPoints(tasks: Task[], points: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of tasks) if (points?.[t.id] != null) out[t.id] = points[t.id];
  return out;
}

/** Höchste eingetragene Punktzahl je Aufgabe (darunter darf das Maximum nicht sinken). */
export function highestEntered(tasks: Task[], grades: Grade[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const g of grades) {
    if (!g.taskPoints || g.totalOnly) continue;
    for (const t of tasks) {
      const v = g.taskPoints[t.id];
      if (v != null && v > (out[t.id] ?? -1)) out[t.id] = v;
    }
  }
  return out;
}

export interface TaskStat {
  task: Task;
  /** Anzahl ausgewerteter Arbeiten. */
  n: number;
  /** Durchschnittliche Punkte. */
  avg: number | null;
  /** Lösungsquote 0–1 (Durchschnitt / Höchstpunktzahl). */
  rate: number | null;
  /** Lösungsquote nach Notengruppen 1–2, 3–4, 5–6 (null, wenn niemand in der Gruppe). */
  bands: [number | null, number | null, number | null];
}

/** Ab dieser Lösungsquote gilt eine Aufgabe als schwach gelöst. */
export const WEAK_RATE = 0.5;

/**
 * Aufgabenanalyse: Lösungsquote je Aufgabe über alle gewerteten, vollständig
 * eingetragenen Arbeiten. Abweichende Arbeiten (nur Gesamtpunkte) zählen nicht mit.
 */
export function taskAnalysis(tasks: Task[], grades: Grade[]): TaskStat[] {
  const used = grades.filter((g) => g.status === 'gewertet' && !g.totalOnly && g.value !== null && sumTaskPoints(tasks, g.taskPoints).complete);
  const bandOf = (v: GradeValue) => (v <= 2 ? 0 : v <= 4 ? 1 : 2);
  return tasks.map((task) => {
    const all: number[] = [];
    const bands: number[][] = [[], [], []];
    for (const g of used) {
      const v = g.taskPoints![task.id];
      all.push(v);
      bands[bandOf(g.value!)].push(v);
    }
    const rate = (list: number[]) => (list.length ? mean(list) / task.maxPoints : null);
    return {
      task,
      n: all.length,
      avg: all.length ? round(mean(all), 2) : null,
      rate: rate(all),
      bands: [rate(bands[0]), rate(bands[1]), rate(bands[2])],
    };
  });
}

const mean = (list: number[]) => list.reduce((s, v) => s + v, 0) / list.length;
const round = (v: number, digits = 1) => Math.round(v * 10 ** digits) / 10 ** digits;
/** Ganze oder halbe Punkte. */
export const onStep = (v: number) => Math.abs(v / TASK_STEP - Math.round(v / TASK_STEP)) < 1e-9;
