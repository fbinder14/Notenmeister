import { describe, expect, it } from 'vitest';
import { yearIssues } from '../src/lib/domain/calendar';
import { customWeight } from '../src/lib/domain/grading';
import { parsePoints } from '../src/lib/domain/tasks';
import type { SchoolYear } from '../src/lib/domain/types';

const year = (patch: Partial<SchoolYear> = {}): SchoolYear => ({
  id: 'y',
  name: '2026/27',
  start: '2026-09-15',
  halfSwitch: '2027-02-13',
  end: '2027-07-30',
  reportDays: { zwischen: '2027-02-12' },
  reportDeadlines: { zwischen: '2027-02-05', jahr: '2027-07-16' },
  holidays: [{ name: 'Weihnachten', start: '2026-12-23', end: '2027-01-08' }],
  finalExam: { start: '2027-06-22', end: '2027-07-01', deadline: '2027-06-18' },
  ...patch,
});

describe('Punkte eingeben', () => {
  it('akzeptiert ganze und halbe Punkte mit Komma oder Punkt', () => {
    expect(parsePoints('4', 10)).toBe(4);
    expect(parsePoints('4,5', 10)).toBe(4.5);
    expect(parsePoints('4.5', 10)).toBe(4.5);
    expect(parsePoints(' ', 10)).toBeNull();
  });
  it('lehnt krumme, negative, zu große und exotische Eingaben ab', () => {
    for (const t of ['4,3', '-1', '11', '1e1', '0x5', 'abc', '4,5,5']) expect(parsePoints(t, 10)).toBeUndefined();
  });
});

describe('Abweichendes Gewicht', () => {
  it('leer, keine Zahl, negativ oder Standard ergibt null', () => {
    expect(customWeight(null, 1)).toBeNull();
    expect(customWeight(NaN, 1)).toBeNull();
    expect(customWeight(-1, 1)).toBeNull();
    expect(customWeight(1, 1)).toBeNull();
    expect(customWeight(0, 1)).toBe(0);
    expect(customWeight(2.5, 1)).toBe(2.5);
  });
});

describe('Termine des Schuljahres', () => {
  it('ein stimmiges Schuljahr hat keine Hinweise', () => {
    expect(yearIssues(year())).toEqual([]);
  });
  it('erkennt falsche Reihenfolge der Zeugnisse', () => {
    expect(yearIssues(year({ end: '2027-01-01' })).join()).toMatch(/Reihenfolge/);
  });
  it('erkennt Notenschluss nach der Ausgabe', () => {
    expect(yearIssues(year({ reportDeadlines: { zwischen: '2027-02-20' } })).join()).toMatch(/Zwischenzeugnis/);
    expect(yearIssues(year({ reportDeadlines: { jahr: '2027-08-01' } })).join()).toMatch(/Jahreszeugnis/);
  });
  it('erkennt verdrehte oder fremde Ferien', () => {
    expect(yearIssues(year({ holidays: [{ name: 'Ostern', start: '2027-04-10', end: '2027-03-29' }] })).join()).toMatch(/Ostern: Der erste Ferientag/);
    expect(yearIssues(year({ holidays: [{ name: 'Sommer', start: '2027-08-02', end: '2027-09-13' }] })).join()).toMatch(/außerhalb/);
    expect(yearIssues(year({ holidays: [{ name: '', start: '', end: '' }] })).join()).toMatch(/Ferien: Beginn und Ende/);
  });
  it('prüft die Abschlussprüfung', () => {
    expect(yearIssues(year({ finalExam: { start: '2027-07-02', end: '2027-06-22' } })).join()).toMatch(/Beginn liegt nach dem Ende/);
    expect(yearIssues(year({ finalExam: { start: '2027-06-22', end: '' } })).join()).toMatch(/ausfüllen/);
    expect(yearIssues(year({ finalExam: { start: '2027-06-22', end: '2027-07-01', deadline: '2026-12-01' } })).join()).toMatch(/Notenschluss/);
  });
  it('fehlende Eckdaten', () => {
    expect(yearIssues(year({ end: '' }))).toHaveLength(1);
  });
});

describe('Vorschläge laut Ferienordnung', () => {
  it('erzeugen keine Hinweise', async () => {
    const { bavarianYear } = await import('../src/lib/domain/calendar');
    for (let y = 2024; y <= 2030; y++) {
      const t = bavarianYear(y);
      if (!t) continue;
      expect(yearIssues({ id: 'x', name: '', ...t } as SchoolYear), String(y)).toEqual([]);
    }
  });
});
