import { plusTage, tageZwischen, type Tag } from './datum';
import { passtZurErnaehrung } from './filter';
import type { Zutat } from './katalog';
import type { Mahlzeit, Rezept } from './rezepte';
import { istVorhanden } from './vorrat';
import type { Planeintrag, Rezeptstatus, Vorratseintrag } from './zustand';

export const SPERRE_TAGE = 14;
export const SPERRE_TAGE_DANACH = 6;

export type Vorschlagsanfrage = {
  rezepte: readonly Rezept[];
  datum: Tag;
  mahlzeit: Mahlzeit;
  ernaehrung: readonly string[];
  rezeptstatus: Readonly<Record<string, Rezeptstatus>>;
  plan: readonly Planeintrag[];
  vorrat: Readonly<Record<string, Vorratseintrag>>;
  katalog: ReadonlyMap<string, Zutat>;
};

export type Vorschlagsergebnis = {
  rezepte: Rezept[];
  /** true, wenn nur durch Lockern der Wiederholungssperre etwas gefunden wurde. */
  gelockert: boolean;
  /**
   * Gesetzt, wenn es gar keinen Vorschlag gibt (W4). Genannt wird der Filter, der als erster
   * alles ausschließt: keine Rezepte zur Mahlzeit, dann die Ernährungsform, dann „Mag ich nicht“.
   */
  grund?: Vorschlagsgrund;
};

export type Vorschlagsgrund = 'keineZurMahlzeit' | 'ernaehrung' | 'magIchNicht';

/**
 * Wie viele Zutaten eines Rezepts vorhanden sind (Regel W3). Gezählt wird wie beim Einkauf (E3):
 * „immer im Haus“ gilt als vorhanden, solange der Nutzer nichts anderes angegeben hat,
 * und jede Zutat zählt einmal, auch wenn sie in mehreren Zeilen steht.
 */
export function zutatenImVorrat(
  rezept: Rezept,
  vorrat: Readonly<Record<string, Vorratseintrag>>,
  katalog: ReadonlyMap<string, Zutat>
): { vorhanden: number; von: number } {
  const ids = [...new Set(rezept.zutaten.map((z) => z.zutat_id))];
  const bekannt = ids.map((id) => katalog.get(id)).filter((zutat): zutat is Zutat => zutat !== undefined);
  // Eine Zutat, die es im Katalog nicht mehr gibt, zählt mit und gilt als nicht vorhanden.
  return { vorhanden: bekannt.filter((zutat) => istVorhanden(zutat, vorrat)).length, von: ids.length };
}

/**
 * Vorschläge nach Spec Abschnitt 3:
 * 1. harte Filter, 2. Wiederholungssperre, 3. Reihenfolge, 4. Sperre lockern oder Grund nennen.
 */
export function vorschlaege(anfrage: Vorschlagsanfrage): Vorschlagsergebnis {
  const { rezepte, datum, mahlzeit, ernaehrung, rezeptstatus, plan, vorrat, katalog } = anfrage;
  const imVorrat = (rezept: Rezept) => zutatenImVorrat(rezept, vorrat, katalog).vorhanden;

  const zurMahlzeit = rezepte.filter((rezept) => rezept.mahlzeit === mahlzeit);
  const zurErnaehrung = zurMahlzeit.filter((rezept) => passtZurErnaehrung(rezept, ernaehrung));
  const passend = zurErnaehrung.filter((rezept) => !rezeptstatus[rezept.id]?.magIchNicht);

  // Gesperrt ist, was vom 14. Tag davor bis zum 6. Tag danach geplant ist, beide Grenzen
  // eingeschlossen, auch gekochte Einträge und andere Mahlzeiten. So schlägt die App in einer Woche
  // kein Rezept doppelt vor. Von Hand gewählte oder verschobene Gerichte prüft die Sperre nicht (W2).
  const von = plusTage(datum, -SPERRE_TAGE);
  const bis = plusTage(datum, SPERRE_TAGE_DANACH);
  const gesperrt = new Set(
    plan
      .filter((e) => e.rezeptId && tageZwischen(von, e.datum) >= 0 && tageZwischen(e.datum, bis) >= 0)
      .map((e) => e.rezeptId as string)
  );

  const sortiere = (liste: Rezept[]) =>
    [...liste].sort(
      (a, b) =>
        // Zuerst zählt der Vorrat (absolute Zahl vorhandener Zutaten), erst bei Gleichstand die Zeit.
        imVorrat(b) - imVorrat(a) ||
        // Eine fehlende Kochzeit (0) ist unbekannt, nicht kurz. Bei gleichem Vorrat steht sie hinten.
        (a.minuten > 0 ? a.minuten : Number.POSITIVE_INFINITY) - (b.minuten > 0 ? b.minuten : Number.POSITIVE_INFINITY) ||
        a.titel.localeCompare(b.titel, 'de')
    );

  const frei = passend.filter((rezept) => !gesperrt.has(rezept.id));
  if (frei.length > 0) {
    return { rezepte: sortiere(frei), gelockert: false };
  }
  if (passend.length > 0) {
    return { rezepte: sortiere(passend), gelockert: true };
  }
  const grund: Vorschlagsgrund =
    zurMahlzeit.length === 0 ? 'keineZurMahlzeit' : zurErnaehrung.length === 0 ? 'ernaehrung' : 'magIchNicht';
  return { rezepte: [], gelockert: false, grund };
}
