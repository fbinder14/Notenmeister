/**
 * Sitzplan: Raster mit Tischen und Plätzen je Kurs. Reine Funktionen ohne
 * Seiteneffekte; jede Änderung liefert einen neuen Plan.
 */
import type { Course, ID, SchoolYear, Seating } from './types';
import { halfOf } from './grading';

export const MIN_SIZE = 1;
export const MAX_ROWS = 10;
export const MAX_COLS = 12;

export type SeatingTemplate = 'reihen' | 'u' | 'gruppen' | 'leer';

export const TEMPLATE_LABEL: Record<SeatingTemplate, string> = {
  reihen: 'Reihen mit Zweiertischen',
  u: 'U-Form',
  gruppen: 'Gruppentische',
  leer: 'Leer (Tische selbst setzen)',
};

export const seatKey = (r: number, c: number) => `${r},${c}`;

export function parseKey(k: string): [number, number] {
  const [r, c] = k.split(',').map(Number);
  return [r, c];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v) || lo));

/** Tische einer Vorlage für ein Raster der Größe rows × cols. Zeile 0 liegt an der Tafel. */
export function templateDesks(t: SeatingTemplate, rows: number, cols: number): string[] {
  const out: string[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let desk = false;
      if (t === 'reihen') desk = c % 3 !== 2; // Zweiertisch, Gang, Zweiertisch …
      else if (t === 'gruppen') desk = r % 3 !== 2 && c % 3 !== 2; // Viererblöcke mit Gängen
      else if (t === 'u') desk = c === 0 || c === cols - 1 || r === rows - 1; // offen zur Tafel
      if (desk) out.push(seatKey(r, c));
    }
  }
  return out;
}

/** Vorschlag für einen neuen Plan: Reihen mit Zweiertischen, groß genug für alle. */
export function newSeating(students: number, t: SeatingTemplate = 'reihen'): Seating {
  const cols = 8; // drei Zweiertische je Reihe
  const perRow = templateDesks('reihen', 1, cols).length;
  const rows = clamp(Math.ceil(Math.max(students, 1) / perRow), 4, MAX_ROWS);
  return { rows, cols, desks: templateDesks(t, rows, cols), seats: {} };
}

/** Wendet eine Vorlage an; Schüler auf weggefallenen Plätzen verlieren ihren Platz. */
export function applyTemplate(s: Seating, t: SeatingTemplate): Seating {
  const desks = templateDesks(t, s.rows, s.cols);
  return keepSeats({ ...s, desks }, s.seats);
}

function inBounds(s: Pick<Seating, 'rows' | 'cols'>, k: string): boolean {
  const [r, c] = parseKey(k);
  return Number.isInteger(r) && Number.isInteger(c) && r >= 0 && c >= 0 && r < s.rows && c < s.cols;
}

/** Übernimmt nur Plätze, die im neuen Plan noch einen Tisch haben. */
function keepSeats(s: Seating, seats: Record<string, ID>): Seating {
  const desks = new Set(s.desks);
  const next: Record<string, ID> = {};
  for (const [k, id] of Object.entries(seats)) if (desks.has(k)) next[k] = id;
  return { ...s, seats: next };
}

/** Ändert die Größe; Tische und Plätze außerhalb fallen weg. */
export function resize(s: Seating, rows: number, cols: number): Seating {
  const size = { rows: clamp(rows, MIN_SIZE, MAX_ROWS), cols: clamp(cols, MIN_SIZE, MAX_COLS) };
  const desks = s.desks.filter((k) => inBounds(size, k));
  return keepSeats({ ...s, ...size, desks }, s.seats);
}

/**
 * Bereinigt einen Plan: nur Schüler aus `validIds`, jeder höchstens einmal,
 * nur auf vorhandenen Tischen innerhalb des Rasters.
 */
export function cleanSeating(s: Seating, validIds: Iterable<ID>): Seating {
  const valid = new Set(validIds);
  const rows = clamp(s.rows, MIN_SIZE, MAX_ROWS);
  const cols = clamp(s.cols, MIN_SIZE, MAX_COLS);
  const desks = [...new Set(s.desks)].filter((k) => inBounds({ rows, cols }, k));
  const deskSet = new Set(desks);
  const seen = new Set<ID>();
  const seats: Record<string, ID> = {};
  for (const [k, id] of Object.entries(s.seats)) {
    if (!deskSet.has(k) || !valid.has(id) || seen.has(id)) continue;
    seen.add(id);
    seats[k] = id;
  }
  return { rows, cols, desks, seats };
}

export function seatOf(s: Seating, studentId: ID): string | undefined {
  return Object.keys(s.seats).find((k) => s.seats[k] === studentId);
}

/** Schüler ohne Platz, in der Reihenfolge von `ids`. */
export function unplaced(s: Seating, ids: ID[]): ID[] {
  const placed = new Set(Object.values(s.seats));
  return ids.filter((id) => !placed.has(id));
}

/**
 * Setzt einen Schüler auf einen Tisch. Ist der Platz belegt, tauschen beide:
 * Der bisherige Inhaber bekommt den alten Platz (oder ist danach ohne Platz).
 */
export function placeStudent(s: Seating, studentId: ID, key: string): Seating {
  if (!s.desks.includes(key)) return s;
  const seats = { ...s.seats };
  const from = seatOf(s, studentId);
  const other = seats[key];
  if (from === key) return s;
  if (from) delete seats[from];
  seats[key] = studentId;
  if (other && other !== studentId && from) seats[from] = other;
  return { ...s, seats };
}

export function unseat(s: Seating, studentId: ID): Seating {
  const k = seatOf(s, studentId);
  if (!k) return s;
  const seats = { ...s.seats };
  delete seats[k];
  return { ...s, seats };
}

/** Setzt oder entfernt einen Tisch; wer dort saß, ist danach ohne Platz. */
export function toggleDesk(s: Seating, key: string): Seating {
  if (!inBounds(s, key)) return s;
  if (s.desks.includes(key)) {
    const seats = { ...s.seats };
    delete seats[key];
    return { ...s, desks: s.desks.filter((k) => k !== key), seats };
  }
  return { ...s, desks: [...s.desks, key] };
}

/** Tische in Lesereihenfolge (Tafel zuerst, dann von links nach rechts). */
export function orderedDesks(s: Seating): string[] {
  return [...s.desks].sort((a, b) => {
    const [ra, ca] = parseKey(a);
    const [rb, cb] = parseKey(b);
    return ra - rb || ca - cb;
  });
}

function shuffled<T>(list: T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Verteilt Schüler zufällig. `onlyFree`: Wer schon sitzt, bleibt sitzen;
 * nur die übrigen kommen auf freie Tische. Reichen die Tische nicht, bleiben
 * die restlichen ohne Platz.
 */
export function distribute(s: Seating, ids: ID[], rand: () => number = Math.random, onlyFree = false): Seating {
  const seats: Record<string, ID> = onlyFree ? { ...s.seats } : {};
  const taken = new Set(Object.keys(seats));
  const free = shuffled(
    orderedDesks(s).filter((k) => !taken.has(k)),
    rand,
  );
  const todo = shuffled(onlyFree ? unplaced(s, ids) : ids, rand);
  todo.forEach((id, i) => {
    if (i < free.length) seats[free[i]] = id;
  });
  return { ...s, seats };
}

// ---------- Unterricht: Wer ist dran? ----------

/**
 * Letzter Kontakt je Schüler im Halbjahr von `today`: jüngste Beobachtung oder
 * Einzelnote (Unterrichtsbeitrag, Abfrage …). Leistungsnachweise zählen nicht,
 * weil dort alle gleichzeitig dran sind.
 */
export function lastContacts(course: Course, year: SchoolYear, today: string): Map<ID, string> {
  const half = halfOf(today, year);
  const m = new Map<ID, string>();
  const note = (id: ID, day: string) => {
    if (day > today || day < year.start || halfOf(day, year) !== half) return;
    if ((m.get(id) ?? '') < day) m.set(id, day);
  };
  for (const g of course.grades) if (!g.assessmentId) note(g.studentId, g.performedAt.slice(0, 10));
  for (const p of course.observations ?? []) for (const o of p.entries) note(p.studentId, o.at.slice(0, 10));
  return m;
}

/**
 * Zufällige Auswahl, bevorzugt wer am längsten nicht dran war: gelost wird
 * unter dem Drittel mit dem ältesten letzten Kontakt (ohne Kontakt zuerst).
 * `exclude`: in dieser Stunde schon gezogen.
 */
export function pickNext(ids: ID[], last: Map<ID, string>, exclude: Set<ID> = new Set(), rand: () => number = Math.random): ID | null {
  const pool = ids.filter((id) => !exclude.has(id));
  if (!pool.length) return null;
  const sorted = shuffled(pool, rand).sort((a, b) => (last.get(a) ?? '').localeCompare(last.get(b) ?? ''));
  const cut = Math.max(1, Math.ceil(sorted.length / 3));
  const oldest = last.get(sorted[cut - 1]) ?? '';
  // Gleichstand an der Grenze: alle mit demselben Datum gehören dazu.
  const candidates = sorted.filter((id, i) => i < cut || (last.get(id) ?? '') === oldest);
  return candidates[Math.floor(rand() * candidates.length)];
}

/** Tage seit dem letzten Kontakt (null: in diesem Halbjahr noch nie). */
export function daysSince(day: string | undefined, today: string): number | null {
  if (!day) return null;
  return Math.round((Date.parse(`${today}T12:00:00`) - Date.parse(`${day}T12:00:00`)) / 86_400_000);
}

/** Ab so vielen Tagen ohne Kontakt gilt jemand als „lange nicht dran“. */
export const STALE_DAYS = 21;
