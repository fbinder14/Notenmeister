import { describe, expect, it } from 'vitest';
import { gradeHint, measureHint, partGradeHint, pointsHint } from '../src/lib/domain/inputHints';

describe('Hinweistexte bei abgelehnten Eingaben', () => {
  it('Note', () => {
    expect(gradeHint('7')).toBe('„7“ ist keine Note: nur 1 bis 6 eintippen, x für nicht teilgenommen.');
    expect(partGradeHint('0', 'Technik')).toBe('Technik: „0“ ist keine Teilnote – nur 1 bis 6.');
  });
  it('Punkte: krummer Wert schlägt die Nachbarn vor', () => {
    expect(pointsHint('4,3', 20)).toBe('„4,3“ geht nicht – nur ganze oder halbe Punkte, also 4 oder 4,5.');
    expect(pointsHint('5,8', 6, 'A2')).toBe('A2: „5,8“ geht nicht – nur ganze oder halbe Punkte, also 5,5 oder 6.');
  });
  it('Punkte: zu viel, negativ, keine Zahl', () => {
    expect(pointsHint('25', 20)).toBe('höchstens 20 Punkte – „25“ ist zu viel.');
    expect(pointsHint('7', 6, 'A1')).toBe('A1: höchstens 6 Punkte – „7“ ist zu viel.');
    expect(pointsHint('-2', 20)).toBe('Punkte können nicht negativ sein. Erlaubt sind 0 bis 20.');
    expect(pointsHint('abc', 20)).toMatch(/^„abc“ ist keine Punktzahl\. Beispiel: 14 oder 13,5/);
    expect(pointsHint('1e1', 6, 'A3')).toMatch(/^A3: „1e1“ ist keine Punktzahl\. Beispiel: 6 oder 5,5/);
  });
  it('Messwerte im Sport', () => {
    expect(measureHint('3:75', 's', '1000 m')).toBe('1000 m: Nach dem Doppelpunkt höchstens 59 Sekunden, z. B. 3:45.');
    expect(measureHint('schnell', 's', '50 m')).toMatch(/keine Zeit/);
    expect(measureHint('4m', 'm', 'Weitsprung')).toBe('Weitsprung: „4m“ ist keine Weite – Meter wie 4,35.');
    expect(measureHint('viele', 'n', 'Seilspringen')).toMatch(/keine Anzahl/);
  });
});
