import { describe, expect, it } from 'vitest';
import { defaultGradeKeys } from '../src/lib/domain/defaults';
import {
  highestEntered,
  nextTaskLabel,
  parseTaskPoints,
  pruneTaskPoints,
  sumTaskPoints,
  taskAnalysis,
  taskOutcome,
  taskTotal,
  validateTasks,
} from '../src/lib/domain/tasks';
import type { Grade, GradeValue, Task } from '../src/lib/domain/types';

const tasks: Task[] = [
  { id: 'a1', label: 'A1', maxPoints: 6 },
  { id: 'a2', label: 'A2', maxPoints: 10 },
  { id: 'a3', label: 'A3', maxPoints: 4 },
];
const key = defaultGradeKeys()[0];

function grade(value: GradeValue | null, taskPoints: Record<string, number> | undefined, extra: Partial<Grade> = {}): Grade {
  return {
    id: Math.random().toString(36),
    studentId: 's',
    assessmentId: 'a',
    typeId: null,
    weight: null,
    title: '',
    value,
    points: null,
    status: 'gewertet',
    comment: '',
    performedAt: '2026-12-01T08:00:00Z',
    recordedAt: '2026-12-01T08:00:00Z',
    history: [],
    taskPoints,
    ...extra,
  };
}

describe('Teilaufgaben', () => {
  it('summiert die Höchstpunktzahlen', () => {
    expect(taskTotal(tasks)).toBe(20);
    expect(taskTotal([{ id: 'x', label: 'A1', maxPoints: 2.5 }, { id: 'y', label: 'A2', maxPoints: 0.5 }])).toBe(3);
  });

  it('prüft die Aufgabenliste', () => {
    expect(validateTasks(tasks)).toBeNull();
    expect(validateTasks([])).toMatch(/Mindestens/);
    expect(validateTasks([{ id: 'x', label: ' ', maxPoints: 2 }])).toMatch(/Bezeichnung/);
    expect(validateTasks([{ id: 'x', label: 'A1', maxPoints: 2 }, { id: 'y', label: 'a1', maxPoints: 2 }])).toMatch(/verschieden/);
    expect(validateTasks([{ id: 'x', label: 'A1', maxPoints: 0 }])).toMatch(/Höchstpunktzahl/);
    expect(validateTasks([{ id: 'x', label: 'A1', maxPoints: 1.25 }])).toMatch(/halbe/);
  });

  it('schlägt die nächste Bezeichnung vor', () => {
    expect(nextTaskLabel([])).toBe('A1');
    expect(nextTaskLabel(tasks)).toBe('A4');
    expect(nextTaskLabel([{ id: 'x', label: 'A2', maxPoints: 1 }])).toBe('A3');
  });

  it('liest Punkteingaben mit Komma und halben Punkten', () => {
    expect(parseTaskPoints('4,5', 6)).toBe(4.5);
    expect(parseTaskPoints('4.5', 6)).toBe(4.5);
    expect(parseTaskPoints(' 0 ', 6)).toBe(0);
    expect(parseTaskPoints('', 6)).toBeNull();
    expect(parseTaskPoints('7', 6)).toBeUndefined();
    expect(parseTaskPoints('-1', 6)).toBeUndefined();
    expect(parseTaskPoints('2,25', 6)).toBeUndefined();
    expect(parseTaskPoints('abc', 6)).toBeUndefined();
  });

  it('berechnet die Note erst, wenn alle Aufgaben eingetragen sind', () => {
    expect(sumTaskPoints(tasks, { a1: 5, a2: 8 })).toEqual({ sum: 13, filled: 2, complete: false });
    expect(taskOutcome(tasks, { a1: 5, a2: 8 }, key)).toEqual({ points: null, value: null });
    const o = taskOutcome(tasks, { a1: 5, a2: 8.5, a3: 4 }, key);
    expect(o.points).toBe(17.5);
    expect(o.value).not.toBeNull();
    expect(taskOutcome(tasks, { a1: 6, a2: 10, a3: 4 }, key).value).toBe(1);
    expect(taskOutcome(tasks, { a1: 0, a2: 0, a3: 0 }, key).value).toBe(6);
  });

  it('entfernt Punkte zu gelöschten Aufgaben', () => {
    expect(pruneTaskPoints(tasks.slice(0, 2), { a1: 3, a2: 4, a3: 1 })).toEqual({ a1: 3, a2: 4 });
    expect(pruneTaskPoints(tasks, undefined)).toEqual({});
  });

  it('kennt die höchste eingetragene Punktzahl je Aufgabe', () => {
    const gs = [grade(2, { a1: 5, a2: 3 }), grade(3, { a1: 4, a2: 9 }), grade(1, { a1: 6 }, { totalOnly: true })];
    expect(highestEntered(tasks, gs)).toEqual({ a1: 5, a2: 9 });
  });

  it('wertet die Lösungsquote je Aufgabe aus', () => {
    const gs = [
      grade(1, { a1: 6, a2: 10, a3: 4 }),
      grade(3, { a1: 6, a2: 5, a3: 2 }),
      grade(5, { a1: 3, a2: 2, a3: 0 }),
      // zählen nicht: unvollständig, abweichende Arbeit, nicht gewertet
      grade(null, { a1: 6 }),
      grade(2, { a1: 0, a2: 0, a3: 0 }, { totalOnly: true }),
      grade(null, undefined, { status: 'nachtermin' }),
    ];
    const [a1, a2, a3] = taskAnalysis(tasks, gs);
    expect(a1.n).toBe(3);
    expect(a1.avg).toBe(5);
    expect(a1.rate).toBeCloseTo(5 / 6);
    expect(a2.rate).toBeCloseTo(17 / 30);
    expect(a3.rate).toBeCloseTo(0.5);
    expect(a2.bands).toEqual([1, 0.5, 0.2]);
    expect(taskAnalysis(tasks, [])[0]).toMatchObject({ n: 0, avg: null, rate: null, bands: [null, null, null] });
  });
});
