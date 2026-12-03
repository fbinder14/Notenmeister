import { describe, expect, it } from 'vitest';
import {
  applyTemplate,
  cleanSeating,
  daysSince,
  distribute,
  lastContacts,
  newSeating,
  pickNext,
  placeStudent,
  resize,
  seatOf,
  templateDesks,
  toggleDesk,
  unplaced,
  unseat,
} from '../src/lib/domain/seating';
import type { Course, SchoolYear, Seating } from '../src/lib/domain/types';

const base = (): Seating => ({ rows: 2, cols: 3, desks: ['0,0', '0,1', '1,0', '1,1'], seats: { '0,0': 'a', '0,1': 'b' } });

/** Deterministischer Zufall für Tests. */
function seeded(seed = 1) {
  let x = seed;
  return () => {
    x = (x * 16807) % 2147483647;
    return (x - 1) / 2147483646;
  };
}

describe('Sitzplan: Vorlagen', () => {
  it('Reihen: Zweiertische mit Gang', () => {
    expect(templateDesks('reihen', 1, 8)).toEqual(['0,0', '0,1', '0,3', '0,4', '0,6', '0,7']);
  });
  it('U-Form ist zur Tafel offen', () => {
    const d = templateDesks('u', 3, 4);
    expect(d).toContain('0,0');
    expect(d).toContain('0,3');
    expect(d).not.toContain('0,1');
    expect(d).toContain('2,1');
  });
  it('neuer Plan reicht für alle Schüler', () => {
    const s = newSeating(28);
    expect(s.desks.length).toBeGreaterThanOrEqual(28);
    expect(newSeating(3).rows).toBe(4);
  });
  it('Vorlage wechseln behält nur Plätze mit Tisch', () => {
    const s = applyTemplate({ rows: 2, cols: 3, desks: ['0,2'], seats: { '0,2': 'a' } }, 'reihen');
    expect(s.seats).toEqual({});
  });
});

describe('Sitzplan: Plätze', () => {
  it('Setzen auf freien Platz', () => {
    const s = placeStudent(base(), 'c', '1,0');
    expect(s.seats['1,0']).toBe('c');
  });
  it('Ziehen auf belegten Platz tauscht', () => {
    const s = placeStudent(base(), 'a', '0,1');
    expect(s.seats).toEqual({ '0,1': 'a', '0,0': 'b' });
  });
  it('Neuer auf belegtem Platz: Bisheriger ist ohne Platz', () => {
    const s = placeStudent(base(), 'c', '0,0');
    expect(s.seats['0,0']).toBe('c');
    expect(unplaced(s, ['a', 'b', 'c'])).toEqual(['a']);
  });
  it('kein Platz ohne Tisch', () => {
    expect(placeStudent(base(), 'c', '0,2')).toEqual(base());
  });
  it('Platz räumen und Tisch entfernen', () => {
    expect(seatOf(unseat(base(), 'a'), 'a')).toBeUndefined();
    const s = toggleDesk(base(), '0,1');
    expect(s.desks).not.toContain('0,1');
    expect(unplaced(s, ['a', 'b'])).toEqual(['b']);
    expect(toggleDesk(s, '0,2').desks).toContain('0,2');
  });
  it('Verkleinern entfernt Tische außerhalb', () => {
    const s = resize(base(), 1, 3);
    expect(s.desks).toEqual(['0,0', '0,1']);
    expect(resize(base(), 0, 99).cols).toBe(12);
  });
  it('Bereinigen: Ausgetretene, Doppelte, Plätze ohne Tisch', () => {
    const s = cleanSeating({ rows: 2, cols: 2, desks: ['0,0', '0,1', '0,1', '5,5'], seats: { '0,0': 'a', '0,1': 'a', '1,1': 'b', '5,5': 'c' } }, ['a', 'b', 'c']);
    expect(s.desks).toEqual(['0,0', '0,1']);
    expect(s.seats).toEqual({ '0,0': 'a' });
    expect(cleanSeating(base(), ['b']).seats).toEqual({ '0,1': 'b' });
  });
});

describe('Sitzplan: zufällig verteilen', () => {
  it('alle verteilt, jeder einmal', () => {
    const s = distribute(base(), ['a', 'b', 'c', 'd'], seeded());
    expect(Object.values(s.seats).sort()).toEqual(['a', 'b', 'c', 'd']);
  });
  it('zu wenig Tische: Rest ohne Platz', () => {
    const s = distribute(base(), ['a', 'b', 'c', 'd', 'e'], seeded());
    expect(Object.keys(s.seats)).toHaveLength(4);
  });
  it('nur freie Plätze: Sitzende bleiben', () => {
    const s = distribute(base(), ['a', 'b', 'c'], seeded(), true);
    expect(s.seats['0,0']).toBe('a');
    expect(s.seats['0,1']).toBe('b');
    expect(Object.values(s.seats)).toContain('c');
  });
});

describe('Sitzplan: Wer ist dran?', () => {
  const year = { id: 'y', name: '', start: '2026-09-15', halfSwitch: '2027-02-20', end: '2027-07-30' } as SchoolYear;
  const grade = (studentId: string, performedAt: string, assessmentId: string | null = null) =>
    ({ studentId, performedAt, assessmentId }) as Course['grades'][number];
  const course = {
    grades: [grade('a', '2026-10-01T09:00:00Z'), grade('a', '2026-11-20T09:00:00Z'), grade('b', '2026-11-01T09:00:00Z', 'ln'), grade('c', '2026-06-01T09:00:00Z')],
    observations: [{ studentId: 'b', entries: [{ at: '2026-11-10' }] }],
  } as unknown as Course;

  it('letzter Kontakt: Einzelnoten und Beobachtungen im Halbjahr', () => {
    const m = lastContacts(course, year, '2026-12-03');
    expect(m.get('a')).toBe('2026-11-20');
    expect(m.get('b')).toBe('2026-11-10'); // Leistungsnachweis zählt nicht
    expect(m.has('c')).toBe(false); // voriges Schuljahr/Halbjahr
  });
  it('bevorzugt, wer am längsten nicht dran war', () => {
    const last = new Map([['a', '2026-11-20'], ['b', '2026-11-10']]);
    for (let i = 1; i < 20; i++) expect(pickNext(['a', 'b', 'c'], last, new Set(), seeded(i))).toBe('c');
    expect(pickNext(['a', 'b', 'c'], last, new Set(['c']), seeded())).toBe('b');
    expect(pickNext(['a'], last, new Set(['a']))).toBeNull();
  });
  it('Tage seit dem letzten Kontakt', () => {
    expect(daysSince('2026-11-26', '2026-12-03')).toBe(7);
    expect(daysSince(undefined, '2026-12-03')).toBeNull();
  });
});
