import type { Erlaubnis } from './mitteilungen';
import type { Kochtimer, Mitteilungsstand } from './zustand';

/**
 * Was der Abgleich zwischen gespeicherten Timern und den beim System ausstehenden Mitteilungen
 * tun muss (Regeln K2 und K3). Der gespeicherte Zustand ist die einzige Wahrheit: Jede ausstehende
 * Mitteilung ohne laufenden Timer wird storniert, jeder laufende Timer, der eine Mitteilung haben
 * soll, bekommt eine. So bleibt nach einem Absturz, einem gescheiterten Speichern oder einer
 * gescheiterten Stornierung keine Mitteilung übrig, die zu keinem Timer gehört. Der nächste
 * Abgleich wiederholt, was beim letzten scheiterte.
 */
export type Abgleich = {
  /** Kennungen ausstehender Mitteilungen, die zu keinem Timer mit Mitteilung gehören. */
  stornieren: string[];
  /** Timer, deren Mitteilung beim System fehlt und geplant werden muss. */
  planen: Kochtimer[];
  /** Neuer Stand der Mitteilung je Timer, wo er sich ändert. */
  stand: { id: string; mitteilung: Mitteilungsstand }[];
};

export function planeAbgleich(
  timer: readonly Kochtimer[],
  ausstehend: readonly string[],
  erlaubnis: Erlaubnis | null,
  jetztMs: number
): Abgleich {
  const beimSystem = new Set(ausstehend);
  const ergebnis: Abgleich = { stornieren: [], planen: [], stand: [] };
  const behalten = new Set<string>();

  for (const t of timer) {
    if (t.mitteilung === 'keine') {
      continue;
    }
    if (erlaubnis === 'nein' || erlaubnis === 'nichtVerfuegbar') {
      // Die Erlaubnis fehlt inzwischen. Der Timer läuft nur noch in der App, und das steht an ihm.
      // Kommt sie zurück, bleibt es dabei: Er soll sich nicht plötzlich doch melden.
      ergebnis.stand.push({ id: t.id, mitteilung: 'keine' });
      continue;
    }
    if (beimSystem.has(t.id)) {
      behalten.add(t.id);
      if (t.mitteilung === 'offen') {
        ergebnis.stand.push({ id: t.id, mitteilung: 'geplant' });
      }
      continue;
    }
    if (t.endeMs <= jetztMs) {
      // Abgelaufen. Eine geplante Mitteilung ist schon gekommen. Eine offene kommt nicht mehr.
      if (t.mitteilung === 'offen') {
        ergebnis.stand.push({ id: t.id, mitteilung: 'keine' });
      }
      continue;
    }
    if (erlaubnis === 'ja') {
      // Offen oder beim System verloren gegangen: planen. Gleiche Kennung ersetzt, doppelt ist unmöglich.
      ergebnis.planen.push(t);
    }
    // Erlaubnis unbekannt: nichts ändern, der nächste Abgleich entscheidet.
  }

  for (const kennung of beimSystem) {
    if (!behalten.has(kennung)) {
      ergebnis.stornieren.push(kennung);
    }
  }
  return ergebnis;
}
