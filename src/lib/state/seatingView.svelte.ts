/**
 * Ansicht des Sitzplans: Tafel oben (Sicht der Klasse) oder unten (Sicht der
 * Lehrkraft vom Pult aus) und ob Markierungen gezeigt werden. Gespeichert wird
 * unverschlüsselt im Browser (localStorage): Es sind nur Vorlieben.
 */

export type SeatingPerspective = 'klasse' | 'lehrkraft';

const KEY = 'notenmeister.seatingView';

function read(): { perspective: SeatingPerspective; markers: boolean } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { perspective: v.perspective === 'klasse' ? 'klasse' : 'lehrkraft', markers: v.markers === true };
  } catch {
    return { perspective: 'lehrkraft', markers: false };
  }
}

class SeatingViewState {
  perspective = $state<SeatingPerspective>(read().perspective);
  /** Markierungen (Beobachtungen, „lange nicht dran“); standardmäßig aus, damit am Beamer nichts verrät. */
  markers = $state(read().markers);

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ perspective: this.perspective, markers: this.markers }));
    } catch {
      // Nicht speicherbar: gilt dann nur bis zum Neuladen.
    }
  }
}

export const seatingView = new SeatingViewState();
