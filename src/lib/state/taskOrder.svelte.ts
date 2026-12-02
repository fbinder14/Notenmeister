/**
 * Reihenfolge der Punkteingabe bei Teilaufgaben: zeilenweise (Arbeit für Arbeit)
 * oder spaltenweise (Aufgabe für Aufgabe). Gespeichert wird unverschlüsselt im
 * Browser (localStorage) wie die Schriftgröße: Es ist nur eine Vorliebe, keine
 * schützenswerte Angabe.
 */

export type TaskOrder = 'zeile' | 'spalte';

const KEY = 'notenmeister.taskOrder';

function read(): TaskOrder {
  try {
    return localStorage.getItem(KEY) === 'spalte' ? 'spalte' : 'zeile';
  } catch {
    return 'zeile';
  }
}

class TaskOrderState {
  mode = $state<TaskOrder>(read());

  set(mode: TaskOrder) {
    this.mode = mode;
    try {
      localStorage.setItem(KEY, mode);
    } catch {
      // Nicht speicherbar: gilt dann nur bis zum Neuladen.
    }
  }
}

export const taskOrder = new TaskOrderState();
