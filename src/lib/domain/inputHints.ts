/**
 * Hinweistexte für abgelehnte Eingaben in den Erfassungstabellen. Sie nennen
 * den verworfenen Wert, den Grund und ein Beispiel für eine gültige Eingabe.
 */
import { TASK_STEP } from './tasks';
import type { SportUnit } from './types';

const de = (v: number) => String(v).replace('.', ',');
const quote = (text: string) => `„${text.trim()}“`;

/** Note 1–6 in der Notentabelle. */
export function gradeHint(text: string): string {
  return `${quote(text)} ist keine Note: nur 1 bis 6 eintippen, x für nicht teilgenommen.`;
}

/** Teilnote im Sport. */
export function partGradeHint(text: string, label: string): string {
  return `${label}: ${quote(text)} ist keine Teilnote – nur 1 bis 6.`;
}

/**
 * Punkte (Gesamtpunkte oder Teilaufgabe), die `parsePoints` abgelehnt hat.
 * `label` z. B. „A2“ bei Teilaufgaben.
 */
export function pointsHint(text: string, max: number, label?: string): string {
  const pre = label ? `${label}: ` : '';
  const raw = text.trim().replace(/\s+/g, '').replace(',', '.');
  const v = Number(raw);
  if (/^-\d+([.,]\d+)?$/.test(text.trim())) return `${pre}Punkte können nicht negativ sein. Erlaubt sind 0 bis ${de(max)}.`;
  if (!/^\d+(\.\d+)?$/.test(raw) || !Number.isFinite(v)) {
    return `${pre}${quote(text)} ist keine Punktzahl. Beispiel: ${de(Math.min(max, 14))} oder ${de(Math.min(max, 14) - 0.5)} – x für nicht teilgenommen.`;
  }
  if (v > max) return `${pre}höchstens ${de(max)} Punkte – ${quote(text)} ist zu viel.`;
  const down = Math.floor(v / TASK_STEP) * TASK_STEP;
  const up = Math.min(max, Math.ceil(v / TASK_STEP) * TASK_STEP);
  const choice = down === up ? de(down) : `${de(down)} oder ${de(up)}`;
  return `${pre}${quote(text)} geht nicht – nur ganze oder halbe Punkte, also ${choice}.`;
}

/** Messwert im Sport, den `parseMeasure` abgelehnt hat. */
export function measureHint(text: string, unit: SportUnit, label: string): string {
  const raw = text.trim().replace(/\s+/g, '').replace(/,/g, '.');
  const m = /^(\d+):(\d+(?:\.\d+)?)$/.exec(raw);
  if (unit === 's' && m && Number(m[2]) >= 60) {
    return `${label}: Nach dem Doppelpunkt höchstens 59 Sekunden, z. B. 3:45.`;
  }
  if (unit === 's') return `${label}: ${quote(text)} ist keine Zeit – Sekunden wie 8,4 oder Minuten:Sekunden wie 3:45.`;
  if (unit === 'm') return `${label}: ${quote(text)} ist keine Weite – Meter wie 4,35.`;
  return `${label}: ${quote(text)} ist keine Anzahl – eine Zahl wie 42.`;
}
