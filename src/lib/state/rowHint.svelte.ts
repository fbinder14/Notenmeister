/**
 * Hinweis zu einer abgelehnten Eingabe, angezeigt als Zeile unter dem
 * betroffenen Schüler. Verschwindet nach einigen Sekunden oder sobald in
 * dieser Zeile eine gültige Eingabe übernommen wird.
 */
export class RowHint {
  id = $state<string | null>(null);
  text = $state('');
  #timer: ReturnType<typeof setTimeout> | undefined;

  show(id: string, text: string, ms = 6000) {
    this.id = id;
    this.text = text;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.clear(), ms);
  }

  /** Blendet den Hinweis aus; mit `id` nur, wenn er zu dieser Zeile gehört. */
  clear(id?: string) {
    if (id !== undefined && id !== this.id) return;
    clearTimeout(this.#timer);
    this.id = null;
    this.text = '';
  }
}
