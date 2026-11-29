import { tageZwischen, type Tag } from './datum';
import { ohneMenge, type Basiseinheit, type Rezeptzutat, type Zutat } from './katalog';
import { basismengeFuer, portionsfaktor, rundeFuerAnzeige } from './mengen';
import type { Rezept } from './rezepte';
import { istVorhanden } from './vorrat';
import type { Handeintrag, Planeintrag, Vorratseintrag } from './zustand';

/**
 * Einkaufsliste, Haken und Abschluss (Spec Abschnitt 3, Regeln E1 bis E7).
 *
 * Das Modell in einem Satz: Gespeichert werden nur Haken, die Liste wird jedes Mal neu berechnet,
 * und `einkaufsstand` ist die einzige Stelle, die aus beidem ableitet, was der Nutzer sieht und was
 * „Einkauf abschließen“ bucht. Bildschirm und Reducer rufen dieselbe Funktion auf. Daraus folgen
 * zwei Zusagen, die Tests festhalten:
 * - Jeder gespeicherte Haken ist auf der Liste sichtbar, entweder am Posten oder im Abschnitt
 *   „Abgehakt, aber nicht mehr auf der Liste“. Es gibt keine unsichtbaren Haken.
 * - Gebucht wird genau, was dort abgehakt steht, außer der Bedarf ist unklar. Ein zweiter Abschluss
 *   findet keine Haken mehr und bucht nichts.
 */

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
  /**
   * Bedarf in der Basiseinheit, so wie die Liste ihn zeigt (Regel E2): Stück auf ganze Stück
   * aufgerundet, g und ml ungerundet summiert und dann nach M1 gerundet. null, wenn die Zutat nur
   * als Prise oder „nach Geschmack“ gebraucht wird.
   */
  menge: number | null;
  einheit: Basiseinheit;
  /** true, wenn neben der Menge noch ein Rezept die Zutat ohne Menge braucht (Prise, nach Geschmack). */
  auchOhneMenge: boolean;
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
 * Die Rechenbasis der Liste (Regeln E2 und E4): die Menge, die die Liste anzeigt.
 * Stück auf ganze Stück aufgerundet, g und ml nach M1 (ab 10 ganze Zahl, darunter eine Nachkommastelle).
 * Haken merken sich diesen Wert, und der offene Rest ist die Differenz zweier solcher Werte.
 * So öffnet ein Bedarf, der in der Anzeige gleich bleibt, nie einen Rest.
 */
export function listenmenge(menge: number, einheit: Basiseinheit): number {
  if (menge <= 0) {
    return 0;
  }
  if (einheit === 'Stück') {
    return Math.ceil(menge - 1e-9);
  }
  return rundeFuerAnzeige(menge, einheit);
}

function imZeitraum(eintrag: Planeintrag, von: Tag, bis: Tag): boolean {
  return tageZwischen(von, eintrag.datum) >= 0 && tageZwischen(eintrag.datum, bis) >= 0;
}

/**
 * Berechnet die Einkaufsliste aus dem Plan (Regeln E1 bis E3): gleiche Zutaten werden in der
 * Basiseinheit zusammengezählt, Vorhandenes fehlt, sortiert wird nach Abteilung und Name.
 * Gekochte Gerichte und Notizen zählen nicht. Summiert werden die Mengen, die die Rezepte anzeigen
 * (je Zeile nach M3 gerundet, Löffel auf Viertel), erst die Summe wird nach `listenmenge` gerundet.
 */
export function berechneEinkaufsliste(anfrage: Einkaufsanfrage): Posten[] {
  const { plan, rezeptNach, katalog, vorrat, von, bis } = anfrage;
  const summe = new Map<string, { posten: Posten; roh: number | null }>();

  for (const eintrag of plan) {
    if (eintrag.gekocht || !eintrag.rezeptId || !imZeitraum(eintrag, von, bis)) {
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
      const bisher = summe.get(zutat.id) ?? {
        posten: { zutat, menge: null, einheit: zutat.basis_einheit, auchOhneMenge: false, rezepte: [] },
        roh: null,
      };
      if (basis) {
        bisher.roh = (bisher.roh ?? 0) + basis.menge;
      } else if (ohneMenge(zeile.einheit)) {
        bisher.posten.auchOhneMenge = true;
      }
      if (!bisher.posten.rezepte.includes(rezept.titel)) {
        bisher.posten.rezepte.push(rezept.titel);
      }
      summe.set(zutat.id, bisher);
    }
  }

  return [...summe.values()]
    .filter(({ posten }) => anfrage.mitVorhandenen || !istVorhanden(posten.zutat, vorrat))
    .map(({ posten, roh }) => ({
      ...posten,
      menge: roh === null ? null : listenmenge(roh, posten.einheit),
      // Nur ein Hinweis, wenn es auch eine Menge gibt. Ohne Menge zeigt der Posten ohnehin „nach Bedarf“.
      auchOhneMenge: roh !== null && posten.auchOhneMenge,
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

function sichereBasismenge(zutat: Zutat, zeile: Rezeptzutat, faktor: number) {
  try {
    return basismengeFuer(zutat, zeile, faktor);
  } catch {
    return 'unberechenbar' as const;
  }
}

/** Ein Haken an einer Katalogzutat (Regel E4). */
export type Einkaufshaken = {
  /** Die Menge, die beim Abhaken auf der Liste stand (siehe `listenmenge`). null bei einem Posten ohne Menge. */
  menge: number | null;
  /** Basiseinheit der Zutat beim Abhaken. Ändert ein Katalogupdate sie, ist die Menge nicht mehr vergleichbar. */
  einheit?: Basiseinheit;
  /** Bis zu welchem Tag die Liste beim Abhaken reichte. */
  bis: Tag;
};

export type Haken = Readonly<Record<string, Einkaufshaken>>;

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
    if (eintrag.gekocht || !eintrag.rezeptId || !imZeitraum(eintrag, anfrage.von, anfrage.bis)) {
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

/**
 * Stabile Kennungen der freien Zeilen eines eigenen Rezepts (Regel E7). Der Editor vergibt sie
 * und behält sie über jede Bearbeitung (Feld `freie_ids`). Fehlt das Feld, gilt „Stelle:Text“,
 * bei gleicher Kennung mit Zusatz „#2“, „#3“. Das ist das Format, unter dem ältere Stände den
 * Kaufstatus gemerkt haben, deshalb braucht es dafür keine Umwandlung.
 */
export function freieZeilenIds(rezept: Pick<Rezept, 'freie_zutaten'> & { freie_ids?: readonly string[] }): string[] {
  const texte = rezept.freie_zutaten ?? [];
  const vorhanden = rezept.freie_ids;
  if (vorhanden && vorhanden.length === texte.length && new Set(vorhanden).size === vorhanden.length) {
    return [...vorhanden];
  }
  const vergeben = new Set<string>();
  return texte.map((text, index) => {
    const basis = `${index}:${text}`;
    let id = basis;
    for (let nummer = 2; vergeben.has(id); nummer += 1) {
      id = `${basis}#${nummer}`;
    }
    vergeben.add(id);
    return id;
  });
}

export type FreierPosten = {
  /** Eindeutig auf der Liste: Planeintrag und Zeile. */
  schluessel: string;
  planId: string;
  /** Kennung der Zeile im Rezept (siehe `freieZeilenIds`). */
  zeile: string;
  text: string;
  rezept: string;
  abgehakt: boolean;
};

/**
 * Freie Zutatenzeilen eigener Rezepte (Regel E7). Sie stehen als Text auf der Liste, werden nicht
 * zusammengezählt und nicht mit dem Vorrat abgeglichen. Auf der Liste steht eine Zeile, wenn ihr
 * Planeintrag im Zeitraum liegt, oder wenn sie abgehakt ist, egal wann ihr Planeintrag liegt. So kann
 * ein Wechsel des Zeitraums keinen Haken verstecken. Eingekaufte Zeilen und gekochte Einträge fehlen.
 */
export function freiePosten(
  anfrage: Pick<Einkaufsanfrage, 'plan' | 'rezeptNach'> & { von?: Tag; bis?: Tag }
): FreierPosten[] {
  const liste: FreierPosten[] = [];
  for (const eintrag of anfrage.plan) {
    if (eintrag.gekocht || !eintrag.rezeptId) {
      continue;
    }
    const rezept = anfrage.rezeptNach.get(eintrag.rezeptId);
    if (!rezept) {
      continue;
    }
    const zeitraum =
      (!anfrage.von || tageZwischen(anfrage.von, eintrag.datum) >= 0) &&
      (!anfrage.bis || tageZwischen(eintrag.datum, anfrage.bis) >= 0);
    const ids = freieZeilenIds(rezept);
    (rezept.freie_zutaten ?? []).forEach((text, index) => {
      const zeile = ids[index];
      const abgehakt = Boolean(eintrag.freiAbgehakt?.includes(zeile));
      if (eintrag.freiErledigt?.includes(zeile) || (!zeitraum && !abgehakt)) {
        return;
      }
      liste.push({ schluessel: `${eintrag.id}:${zeile}`, planId: eintrag.id, zeile, text, rezept: rezept.titel, abgehakt });
    });
  }
  return liste;
}

export type Listenposten = Posten & {
  abgehakt: boolean;
  /** Menge, die schon abgehakt war, wenn der Bedarf danach gestiegen ist. */
  schonAbgehakt?: number;
  /** Der ganze Bedarf, wie ein neuer Haken ihn merkt. Bei einem offenen Rest größer als `menge`. */
  bedarf: number | null;
  /** Bis zu welchem Tag der Bedarf gezählt ist. So weit reicht ein neuer Haken. */
  bis: Tag;
  /**
   * Es gibt einen gespeicherten Haken, dessen Menge sich nicht mit dem Bedarf vergleichen lässt
   * (andere Basiseinheit, oder ohne Menge abgehakt und jetzt mit Menge gebraucht). Der Posten ist
   * ganz offen, die Liste sagt aber, dass er schon einmal abgehakt war. So bleibt kein Haken unsichtbar.
   */
  frueherAbgehakt?: boolean;
};

/**
 * Verbindet einen berechneten Posten mit seinem Haken (Regel E4). Verglichen wird auf der Rechenbasis
 * der Liste. Steigt der Bedarf nach dem Abhaken, ist der Posten wieder offen und zeigt die Differenz.
 * Sinkt er, bleibt der Haken. Ein Haken ohne Menge passt nicht mehr, sobald eine Menge dazukommt.
 * Ein Haken in einer anderen Basiseinheit ist nicht vergleichbar: Der Posten ist ganz offen.
 */
export function mitHaken(p: Posten, haken: Einkaufshaken | undefined, bis: Tag): Listenposten {
  const offen: Listenposten = { ...p, abgehakt: false, bedarf: p.menge, bis };
  if (!haken) {
    return offen;
  }
  if (haken.einheit && haken.einheit !== p.einheit) {
    return { ...offen, frueherAbgehakt: true };
  }
  if (p.menge === null) {
    return { ...offen, abgehakt: true };
  }
  if (haken.menge === null) {
    return { ...offen, frueherAbgehakt: true };
  }
  const gemerkt = listenmenge(haken.menge, p.einheit);
  if (p.menge <= gemerkt + 1e-9) {
    return { ...offen, abgehakt: true };
  }
  // Der Rest liegt wie jede Listenmenge auf dem Raster aus M1. Ab 10 g oder ml wird aufgerundet,
  // damit Rest und abgehakte Menge nie weniger ergeben als den Bedarf.
  const differenz = Math.round((p.menge - gemerkt) * 10) / 10;
  const rest = p.einheit === 'Stück' ? p.menge - gemerkt : differenz >= 10 ? Math.ceil(differenz - 1e-9) : differenz;
  return { ...offen, menge: rest, schonAbgehakt: gemerkt };
}

/** Warum ein Haken nicht an einem Posten der Liste steht. */
export type Grund =
  /** Die Zutat wird im Zeitraum des Hakens nicht mehr gebraucht oder gilt inzwischen als vorhanden. */
  | 'nichtGebraucht'
  /** Ein Teil des Bedarfs lässt sich nach einer Katalogänderung nicht berechnen. */
  | 'unklar'
  /** Die Zutat gibt es im Katalog nicht mehr. */
  | 'unbekannt';

export type HakenOhnePosten = {
  zutatId: string;
  zutat?: Zutat;
  grund: Grund;
};

export type Abschluss = {
  /** Zutaten, die in den Vorrat gebucht werden. */
  gekauft: string[];
  /** Freie Zeilen, die als eingekauft gelten. */
  freiGekauft: { planId: string; zeile: string; text: string }[];
  /** Abgehakte Einträge von Hand. */
  hand: Handeintrag[];
  /** Haken, die stehen bleiben, und warum. */
  behalten: { zutatId: string; grund: 'rest' | 'unklar' | 'unbekannt' }[];
};

export type Einkaufsstand = {
  /** Die berechneten Posten mit ihren Haken, nach Abteilung sortiert. */
  posten: Listenposten[];
  /** Haken, die an keinem Posten stehen. Sie erscheinen in einem eigenen Abschnitt. */
  ohnePosten: HakenOhnePosten[];
  frei: FreierPosten[];
  /** Nicht berechenbare Zeilen im Zeitraum und im Zeitraum jedes Hakens. */
  luecken: Luecke[];
  abschluss: Abschluss;
  /** Gibt es etwas abzuschließen? */
  abschliessbar: boolean;
};

/**
 * Die Einkaufsliste mit allen Haken und dem, was „Einkauf abschließen“ jetzt buchen würde
 * (Regeln E1 bis E7). Grundlage für Bildschirm, Vorratscheck und Reducer.
 *
 * Zeitraum: Die Liste zählt den Bedarf von `von` bis `bis`. Für eine abgehakte Zutat zählt sie bis
 * zum Ende des Hakens, wenn das später liegt (E4): Wer in der 14-Tage-Ansicht drei von vier Eiern
 * abgehakt hat, sieht das vierte Ei auch in der 7-Tage-Ansicht. Lücken werden genauso je Zutat
 * geprüft, nicht bis zum spätesten Haken aller Zutaten.
 */
export function einkaufsstand(anfrage: Einkaufsanfrage & { haken: Haken; hand?: readonly Handeintrag[] }): Einkaufsstand {
  const { haken, von, bis } = anfrage;
  const ende = (zutatId: string): Tag => {
    const eigen = haken[zutatId]?.bis;
    return eigen && tageZwischen(bis, eigen) > 0 ? eigen : bis;
  };

  // Je Ende eine Rechnung: zuerst der gewählte Zeitraum, dann jedes spätere Hakenende.
  const enden = new Set<Tag>([bis, ...Object.keys(haken).map(ende)]);
  const listen = new Map<Tag, Map<string, Posten>>();
  const luecken = new Map<Tag, Luecke[]>();
  for (const tag of enden) {
    listen.set(tag, new Map(berechneEinkaufsliste({ ...anfrage, bis: tag }).map((p) => [p.zutat.id, p])));
    luecken.set(tag, nichtBerechenbar({ ...anfrage, bis: tag }));
  }

  const posten: Listenposten[] = [];
  for (const p of listen.get(bis)!.values()) {
    if (!(p.zutat.id in haken)) {
      posten.push(mitHaken(p, undefined, bis));
    }
  }
  const ohnePosten: HakenOhnePosten[] = [];
  const unklar = new Set<string>();
  const sichtbareLuecken = new Map(luecken.get(bis)!.map((l) => [l.schluessel, l]));
  for (const zutatId of Object.keys(haken).sort()) {
    const tag = ende(zutatId);
    const eigeneLuecken = luecken.get(tag)!.filter((l) => l.zutatId === zutatId);
    for (const luecke of eigeneLuecken) {
      sichtbareLuecken.set(luecke.schluessel, luecke);
    }
    if (eigeneLuecken.length > 0) {
      unklar.add(zutatId);
    }
    const p = listen.get(tag)!.get(zutatId);
    const zutat = anfrage.katalog.get(zutatId);
    if (p) {
      posten.push(mitHaken(p, haken[zutatId], tag));
    } else {
      ohnePosten.push({ zutatId, zutat, grund: !zutat ? 'unbekannt' : unklar.has(zutatId) ? 'unklar' : 'nichtGebraucht' });
    }
  }
  posten.sort(nachAbteilungUndName);

  const frei = freiePosten({ plan: anfrage.plan, rezeptNach: anfrage.rezeptNach, von, bis });

  const gekauft: string[] = [];
  const behalten: Abschluss['behalten'] = [];
  for (const zutatId of Object.keys(haken).sort()) {
    const p = posten.find((x) => x.zutat.id === zutatId);
    if (!anfrage.katalog.has(zutatId)) {
      behalten.push({ zutatId, grund: 'unbekannt' });
    } else if (unklar.has(zutatId)) {
      behalten.push({ zutatId, grund: 'unklar' });
    } else if (p && !p.abgehakt) {
      behalten.push({ zutatId, grund: 'rest' });
    } else {
      gekauft.push(zutatId);
    }
  }
  const freiGekauft = frei.filter((f) => f.abgehakt).map((f) => ({ planId: f.planId, zeile: f.zeile, text: f.text }));
  const hand = (anfrage.hand ?? []).filter((e) => e.abgehakt);

  return {
    posten,
    ohnePosten,
    frei,
    luecken: [...sichtbareLuecken.values()],
    abschluss: { gekauft, freiGekauft, hand, behalten },
    abschliessbar: gekauft.length + freiGekauft.length + hand.length > 0,
  };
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

/**
 * Kaufzähler (Regeln E5 und E6). Katalogzutaten zählen über ihre Kennung („zutat:ei“), ohne Text,
 * weil Nutzerdaten keine Katalogtexte enthalten. Einträge von Hand und freie Zeilen zählen über
 * ihren Text („text:brot“), der Name wird mitgespeichert.
 */
export type Kaufzaehler = Record<string, { name?: string; zahl: number }>;

export const ZAEHLER_ZUTAT = 'zutat:';
export const ZAEHLER_TEXT = 'text:';

export function zaehlerSchluessel(art: 'zutat' | 'text', wert: string): string {
  return art === 'zutat' ? `${ZAEHLER_ZUTAT}${wert}` : `${ZAEHLER_TEXT}${wert.trim().toLowerCase()}`;
}

/** Vergleichsform eines Namens: klein, ohne Leerzeichen am Rand. */
function vergleich(text: string): string {
  return text.trim().toLowerCase();
}

/**
 * Die meistgekauften Einträge, ohne die, die schon auf der Liste stehen (Regel E6).
 * Eine Katalogzutat erscheint unter ihrem Namen aus dem Katalog, in der Mehrzahl, wenn es eine gibt. Ein Texteintrag, der wie eine
 * Katalogzutat heißt (Einzahl oder Mehrzahl, etwa „Eier“), wird mit ihr zusammengezählt.
 * Auf der Liste steht etwas, wenn sein Name, in Einzahl oder Mehrzahl, dort schon vorkommt.
 */
export function haeufigGekauft(
  zaehler: Kaufzaehler,
  katalog: ReadonlyMap<string, Zutat>,
  schonAufListe: Iterable<string>,
  anzahl = HAEUFIG_ANZAHL
): string[] {
  // Auf der Liste stehen Stück-Zutaten in der Mehrzahl („Eier“), so heißen sie auch hier.
  const anzeige = (zutat: Zutat) => zutat.name_mehrzahl ?? zutat.name;
  const nachName = new Map<string, Zutat>();
  for (const zutat of katalog.values()) {
    nachName.set(vergleich(zutat.name), zutat);
    if (zutat.name_mehrzahl) {
      nachName.set(vergleich(zutat.name_mehrzahl), zutat);
    }
  }
  const belegt = new Set<string>();
  for (const name of schonAufListe) {
    const zutat = nachName.get(vergleich(name));
    belegt.add(vergleich(name));
    if (zutat) {
      belegt.add(vergleich(zutat.name));
      if (zutat.name_mehrzahl) {
        belegt.add(vergleich(zutat.name_mehrzahl));
      }
    }
  }

  const summe = new Map<string, { name: string; zahl: number }>();
  for (const [schluessel, eintrag] of Object.entries(zaehler)) {
    let name: string | undefined;
    if (schluessel.startsWith(ZAEHLER_ZUTAT)) {
      const zutat = katalog.get(schluessel.slice(ZAEHLER_ZUTAT.length));
      name = zutat && anzeige(zutat);
    } else if (eintrag.name) {
      const zutat = nachName.get(vergleich(eintrag.name));
      name = zutat ? anzeige(zutat) : eintrag.name.trim();
    }
    if (!name || belegt.has(vergleich(name))) {
      continue;
    }
    const bisher = summe.get(vergleich(name));
    summe.set(vergleich(name), { name, zahl: (bisher?.zahl ?? 0) + eintrag.zahl });
  }
  return [...summe.values()]
    .sort((a, b) => b.zahl - a.zahl || a.name.localeCompare(b.name, 'de'))
    .slice(0, anzahl)
    .map((eintrag) => eintrag.name);
}
