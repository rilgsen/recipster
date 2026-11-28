import { tageZwischen, type Tag } from './datum';
import type { Basiseinheit, Rezeptzutat, Zutat } from './katalog';
import { basismengeFuer, portionsfaktor } from './mengen';
import type { Rezept } from './rezepte';
import { istVorhanden } from './vorrat';
import type { Planeintrag, Vorratseintrag } from './zustand';

export const ABTEILUNGEN = [
  'Gemüse',
  'Obst',
  'Brot',
  'Kühlregal',
  'Fleisch',
  'Fisch',
  'Tiefkühl',
  'Konserven',
  'Vorrat',
] as const;

export type Posten = {
  zutat: Zutat;
  /** Summe in der Basiseinheit. null, wenn die Zutat nur als Prise gebraucht wird. */
  menge: number | null;
  einheit: Basiseinheit;
  /** Titel der Rezepte, die diese Zutat brauchen. */
  rezepte: string[];
};

export type Einkaufsanfrage = {
  plan: readonly Planeintrag[];
  rezeptNach: ReadonlyMap<string, Rezept>;
  katalog: ReadonlyMap<string, Zutat>;
  vorrat: Readonly<Record<string, Vorratseintrag>>;
  von: Tag;
  bis: Tag;
  /** true lässt vorhandene Zutaten in der Liste, für den Vorratscheck. */
  mitVorhandenen?: boolean;
};

/**
 * Berechnet die Einkaufsliste aus dem Plan (Spec Abschnitt 3):
 * gleiche Zutaten werden in der Basiseinheit zusammengezählt, Vorhandenes fehlt,
 * sortiert wird nach Abteilung und Name. Gekochte Gerichte zählen nicht mehr.
 * Summiert werden die Mengen, die die Rezepte anzeigen (je Kochvorgang gerundet),
 * erst die Summe wird auf ganze Stück aufgerundet, weil man ganze Stück kauft.
 */
export function berechneEinkaufsliste(anfrage: Einkaufsanfrage): Posten[] {
  const { plan, rezeptNach, katalog, vorrat, von, bis } = anfrage;
  const summe = new Map<string, Posten>();

  for (const eintrag of plan) {
    if (eintrag.gekocht || !eintrag.rezeptId) {
      continue;
    }
    if (tageZwischen(von, eintrag.datum) < 0 || tageZwischen(eintrag.datum, bis) < 0) {
      continue;
    }
    const rezept = rezeptNach.get(eintrag.rezeptId);
    if (!rezept) {
      continue;
    }
    const faktor = portionsfaktor(eintrag.portionen, rezept.portionen);
    for (const zeile of rezept.zutaten) {
      const zutat = katalog.get(zeile.zutat_id);
      if (!zutat) {
        continue;
      }
      const basis = sichereBasismenge(zutat, zeile, faktor);
      if (basis === 'unberechenbar') {
        // Steht in nichtBerechenbar und wird dem Nutzer genannt, statt die ganze Liste abzubrechen.
        continue;
      }
      const posten = summe.get(zutat.id) ?? { zutat, menge: null, einheit: zutat.basis_einheit, rezepte: [] };
      if (basis) {
        posten.menge = (posten.menge ?? 0) + basis.menge;
      }
      if (!posten.rezepte.includes(rezept.titel)) {
        posten.rezepte.push(rezept.titel);
      }
      summe.set(zutat.id, posten);
    }
  }

  return [...summe.values()]
    .filter((posten) => anfrage.mitVorhandenen || !istVorhanden(posten.zutat, vorrat))
    .map((posten) => ({
      ...posten,
      menge:
        posten.menge === null
          ? null
          : posten.einheit === 'Stück'
            ? Math.ceil(posten.menge - 1e-9)
            : posten.menge,
    }))
    .sort(nachAbteilungUndName);
}

function rang(abteilung: string): number {
  const index = (ABTEILUNGEN as readonly string[]).indexOf(abteilung);
  return index === -1 ? ABTEILUNGEN.length : index;
}

function nachAbteilungUndName(a: Posten, b: Posten): number {
  return rang(a.zutat.abteilung) - rang(b.zutat.abteilung) || a.zutat.name.localeCompare(b.zutat.name, 'de');
}

/** Bis zu welchem Tag die Liste reichte, als die Zutat abgehakt wurde. */
export type Hakenhorizont = Readonly<Record<string, Tag>>;

/** Der späteste Tag, bis zu dem ein Haken reicht, mindestens `bis`. */
export function weitesterHorizont(bis: Tag, haken: Haken, horizont: Hakenhorizont): Tag {
  let weit = bis;
  for (const schluessel of Object.keys(haken)) {
    const tag = horizont[schluessel];
    if (tag && tageZwischen(weit, tag) > 0) {
      weit = tag;
    }
  }
  return weit;
}

/**
 * Die Einkaufsliste des gewählten Zeitraums. Für abgehakte Zutaten zählt der Zeitraum, in dem sie
 * abgehakt wurden, wenn er weiter reicht (Regel E4): Wer in der 14-Tage-Ansicht drei von vier Eiern
 * abgehakt hat, sieht das vierte Ei auch in der 7-Tage-Ansicht als offen. So kann ein Wechsel des
 * Zeitraums keinen offenen Rest verstecken. Termine jenseits dieses Zeitraums zählen nicht.
 */
export function berechneListeMitHaken(
  anfrage: Einkaufsanfrage,
  haken: Haken,
  horizont: Hakenhorizont
): Listenposten[] {
  const liste = new Map(berechneEinkaufsliste(anfrage).map((p) => [p.zutat.id, p]));
  const weiter = new Map<Tag, string[]>();
  for (const schluessel of Object.keys(haken)) {
    const tag = horizont[schluessel];
    if (tag && tageZwischen(anfrage.bis, tag) > 0) {
      weiter.set(tag, [...(weiter.get(tag) ?? []), schluessel]);
    }
  }
  for (const [tag, schluessel] of weiter) {
    const weit = new Map(berechneEinkaufsliste({ ...anfrage, bis: tag }).map((p) => [p.zutat.id, p]));
    for (const id of schluessel) {
      const posten = weit.get(id);
      if (posten) {
        liste.set(id, posten);
      }
    }
  }
  return mitHaken([...liste.values()].sort(nachAbteilungUndName), haken);
}

function sichereBasismenge(zutat: Zutat, zeile: Rezeptzutat, faktor: number) {
  try {
    return basismengeFuer(zutat, zeile, faktor);
  } catch {
    return 'unberechenbar' as const;
  }
}

export type Luecke = {
  schluessel: string;
  /** Kennung der Zutat im Katalog, wie sie im Rezept steht. */
  zutatId: string;
  /** Name der Zutat, oder ihre Kennung, wenn es sie im Katalog nicht mehr gibt. */
  kennung: string;
  rezept: string;
};

/**
 * Zutatenzeilen im Zeitraum, die die Liste nicht berechnen kann: Die Zutat gibt es im Katalog
 * nicht mehr, oder ihre Einheit lässt sich nach einer Katalogänderung nicht mehr umrechnen.
 * Die App nennt sie auf der Einkaufsliste, damit nichts stillschweigend fehlt.
 */
export function nichtBerechenbar(anfrage: Pick<Einkaufsanfrage, 'plan' | 'rezeptNach' | 'katalog' | 'von' | 'bis'>): Luecke[] {
  const liste = new Map<string, Luecke>();
  for (const eintrag of anfrage.plan) {
    if (eintrag.gekocht || !eintrag.rezeptId) {
      continue;
    }
    if (tageZwischen(anfrage.von, eintrag.datum) < 0 || tageZwischen(eintrag.datum, anfrage.bis) < 0) {
      continue;
    }
    const rezept = anfrage.rezeptNach.get(eintrag.rezeptId);
    if (!rezept) {
      continue;
    }
    for (const zeile of rezept.zutaten) {
      const zutat = anfrage.katalog.get(zeile.zutat_id);
      if (!zutat || sichereBasismenge(zutat, zeile, 1) === 'unberechenbar') {
        const schluessel = `${rezept.id}:${zeile.zutat_id}`;
        liste.set(schluessel, { schluessel, zutatId: zeile.zutat_id, kennung: zutat?.name ?? zeile.zutat_id, rezept: rezept.titel });
      }
    }
  }
  return [...liste.values()];
}

export type FreierPosten = {
  schluessel: string;
  planId: string;
  /** Kennung der Zeile im Rezept: Stelle und Text. Zwei gleichlautende Zeilen bleiben so getrennt. */
  zeile: string;
  text: string;
  rezept: string;
};

/** So beginnt der Schlüssel eines Hakens an einer freien Zeile. */
export const FREI_VORSATZ = 'frei:';

/** Kennung einer freien Zutatenzeile innerhalb ihres Rezepts. */
export function freieZeile(index: number, text: string): string {
  return `${index}:${text}`;
}

/**
 * Freie Zutatenzeilen eigener Rezepte im Zeitraum (Regel E7). Sie stehen als Text auf der Liste,
 * werden nicht zusammengezählt und nicht mit dem Vorrat abgeglichen.
 */
export function freiePosten(
  anfrage: Pick<Einkaufsanfrage, 'plan' | 'rezeptNach'> & { von?: Tag; bis?: Tag }
): FreierPosten[] {
  const liste: FreierPosten[] = [];
  for (const eintrag of anfrage.plan) {
    if (eintrag.gekocht || !eintrag.rezeptId) {
      continue;
    }
    if (anfrage.von && tageZwischen(anfrage.von, eintrag.datum) < 0) {
      continue;
    }
    if (anfrage.bis && tageZwischen(eintrag.datum, anfrage.bis) < 0) {
      continue;
    }
    const rezept = anfrage.rezeptNach.get(eintrag.rezeptId);
    (rezept?.freie_zutaten ?? []).forEach((text, index) => {
      const zeile = freieZeile(index, text);
      if (!eintrag.freiErledigt?.includes(zeile)) {
        liste.push({ schluessel: `${FREI_VORSATZ}${eintrag.id}:${zeile}`, planId: eintrag.id, zeile, text, rezept: rezept!.titel });
      }
    });
  }
  return liste;
}

/** Abgehakte Menge je Zutat in der Basiseinheit. null steht für einen Posten ohne Menge. */
export type Haken = Readonly<Record<string, number | null>>;

export type Listenposten = Posten & {
  abgehakt: boolean;
  /** Menge, die schon abgehakt war, wenn der Bedarf danach gestiegen ist. */
  schonAbgehakt?: number;
};

/**
 * Verbindet die berechnete Liste mit den Haken (Regel E4). Ein Haken merkt sich die Menge,
 * die beim Abhaken auf der Liste stand. Steigt der Bedarf danach, ist der Posten wieder offen
 * und zeigt nur noch die Differenz. Sinkt der Bedarf, bleibt der Haken.
 */
export function mitHaken(posten: readonly Posten[], haken: Haken): Listenposten[] {
  return posten.map((p) => {
    if (!(p.zutat.id in haken)) {
      return { ...p, abgehakt: false };
    }
    const gemerkt = haken[p.zutat.id];
    if (p.menge === null || gemerkt === null || p.menge <= gemerkt + 1e-9) {
      // Kommt zu einem Haken ohne Menge später eine Menge dazu, ist der Posten wieder offen.
      return p.menge !== null && gemerkt === null ? { ...p, abgehakt: false } : { ...p, abgehakt: true };
    }
    return { ...p, menge: p.menge - gemerkt, abgehakt: false, schonAbgehakt: gemerkt };
  });
}

export type Abschluss = {
  /** Zutaten, die in den Vorrat gebucht werden. */
  gekauft: { zutatId: string; name: string }[];
  /** Freie Zeilen, die als eingekauft gelten. Der Text zählt für „Häufig gekauft“. */
  freiGekauft: { planId: string; zeile: string; text: string }[];
  /** Haken, die stehen bleiben, weil der Posten auf der Liste noch offen ist. */
  behalten: string[];
};

/**
 * Leitet den Abschluss des Einkaufs ab (Regeln E4 und E5). Maßgeblich ist die Liste, die der
 * Nutzer gerade sieht (siehe berechneListeMitHaken), zusammen mit den gespeicherten Haken:
 * - Ein Posten, der auf der Liste offen ist, wird nie gebucht. Hat er einen Haken (Teilkauf,
 *   oder „nach Geschmack“ abgehakt und später kam eine Menge dazu), bleibt der Haken stehen.
 * - Ein Haken an einer Zutat, deren Bedarf sich gerade nicht berechnen lässt (`ungeklaert`),
 *   bleibt stehen und wird nicht gebucht. Dasselbe gilt für einen Haken, dessen Zutat es im
 *   Katalog nicht mehr gibt. Niemand weiß dann, ob die abgehakte Menge reicht.
 * - Jeder andere Haken an einer Katalogzutat wird in den Vorrat gebucht. Abgehakt heißt gekauft.
 * - Haken an freien Zeilen gelten für ihren Planeintrag, auch außerhalb des Zeitraums.
 *   Gibt es Planeintrag oder Zeile nicht mehr, verfällt der Haken.
 *
 * Bedarf, der erst nach dem Zeitraum der Liste und nach dem Zeitraum der Haken anfällt, hält den
 * Abschluss nicht auf.
 */
export function planeAbschluss(anfrage: {
  haken: Haken;
  posten: readonly Listenposten[];
  plan: readonly Planeintrag[];
  rezeptNach: ReadonlyMap<string, Rezept>;
  katalog: ReadonlyMap<string, Zutat>;
  /** Kennungen der Zutaten, deren Bedarf sich nicht berechnen lässt (aus nichtBerechenbar). */
  ungeklaert?: ReadonlySet<string>;
}): Abschluss {
  const { haken, posten, katalog } = anfrage;
  const offen = new Set(posten.filter((p) => !p.abgehakt).map((p) => p.zutat.id));
  const gekauft: Abschluss['gekauft'] = [];
  const behalten: string[] = [];
  for (const schluessel of Object.keys(haken)) {
    if (schluessel.startsWith(FREI_VORSATZ)) {
      continue;
    }
    const zutat = katalog.get(schluessel);
    if (!zutat || offen.has(schluessel) || anfrage.ungeklaert?.has(schluessel)) {
      behalten.push(schluessel);
    } else {
      gekauft.push({ zutatId: zutat.id, name: zutat.name });
    }
  }
  const freiGekauft = freiePosten({ plan: anfrage.plan, rezeptNach: anfrage.rezeptNach })
    .filter((f) => f.schluessel in haken)
    .map((f) => ({ planId: f.planId, zeile: f.zeile, text: f.text }));
  return { gekauft, freiGekauft, behalten };
}

export function nachAbteilung<T extends Posten>(posten: readonly T[]): { abteilung: string; posten: T[] }[] {
  const gruppen: { abteilung: string; posten: T[] }[] = [];
  for (const p of posten) {
    const letzte = gruppen[gruppen.length - 1];
    if (letzte && letzte.abteilung === p.zutat.abteilung) {
      letzte.posten.push(p);
    } else {
      gruppen.push({ abteilung: p.zutat.abteilung, posten: [p] });
    }
  }
  return gruppen;
}

/** So viele Einträge zeigt „Häufig gekauft“ höchstens (Kriterium S4-3). */
export const HAEUFIG_ANZAHL = 8;

export type Kaufzaehler = Record<string, { name: string; zahl: number }>;

/** Die meistgekauften Einträge, ohne die, die schon auf der Liste stehen. */
export function haeufigGekauft(zaehler: Kaufzaehler, schonAufListe: ReadonlySet<string>, anzahl = HAEUFIG_ANZAHL): string[] {
  return Object.values(zaehler)
    .filter((eintrag) => !schonAufListe.has(eintrag.name.toLowerCase()))
    .sort((a, b) => b.zahl - a.zahl || a.name.localeCompare(b.name, 'de'))
    .slice(0, anzahl)
    .map((eintrag) => eintrag.name);
}
