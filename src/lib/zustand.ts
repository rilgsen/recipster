import { istTag, type Tag } from './datum';
import { begrenzePersonen, begrenzeRezeptportionen } from './mengen';
import { REZEPTEINHEITEN, type Rezeptzutat } from './katalog';
import { ERNAEHRUNGSFORMEN, MAHLZEITEN, type Mahlzeit, type Rezept } from './rezepte';

/**
 * Alles, was der Nutzer erzeugt. Mitgelieferte Rezepte und der Katalog gehören nicht dazu,
 * deshalb kann ein App-Update sie ersetzen, ohne diese Daten zu berühren (S8-2).
 */
export type Zustand = {
  version: 1;
  einstellungen: Einstellungen;
  rezeptstatus: Record<string, Rezeptstatus>;
  plan: Planeintrag[];
  vorrat: Record<string, Vorratseintrag>;
  /**
   * Haken an berechneten Posten, nach Zutatenkennung. Gemerkt wird die Menge in der Basiseinheit,
   * die beim Abhaken auf der Liste stand, null bei einem Posten ohne Menge.
   */
  /** Fassung des gespeicherten Formats. Ältere Stände werden beim Laden einmal umgewandelt. */
  datenstand: number;
  einkaufAbgehakt: Record<string, number | null>;
  /** Bis zu welchem Tag die Liste reichte, als die Zutat abgehakt wurde (Regel E4). */
  einkaufHakenBis: Record<string, Tag>;
  /** Einträge von Hand. Sie überstehen jede Neuberechnung. */
  einkaufHand: Handeintrag[];
  /** Wie oft etwas gekauft wurde, für „Häufig gekauft“. Schlüssel ist der Name in Kleinbuchstaben. */
  kaufzaehler: Record<string, { name: string; zahl: number }>;
  /**
   * Laufende Kochtimer (Regel K2): mehrere gleichzeitig, höchstens einer je Rezept und Schritt.
   * Gespeichert wird die Endzeit, nicht die Restzeit.
   */
  timer: Kochtimer[];
  /** Importierte und von Hand angelegte Rezepte (Regeln I1 bis I5). */
  eigeneRezepte: Rezept[];
  /** Hinweise, die nur einmal erscheinen. */
  gesehen: { stummHinweis?: true; start?: true };
};

export type Kochtimer = {
  rezeptId: string;
  schritt: number;
  /** Zeitpunkt des Endes in Millisekunden seit 1970. */
  endeMs: number;
  /** Kennung der geplanten Mitteilung, falls eine geplant wurde. */
  mitteilungId?: string;
  /** Dauer in Sekunden, mit der der Timer gestartet wurde. Die Anzeige zeigt nie mehr als das. */
  dauer?: number;
};

export type Handeintrag = {
  id: string;
  text: string;
  abgehakt: boolean;
};

/** Ein Gericht oder eine Notiz an einem Tag. Genau eines von rezeptId und notiz ist gesetzt. */
export type Planeintrag = {
  id: string;
  datum: Tag;
  mahlzeit: Mahlzeit;
  rezeptId?: string;
  notiz?: string;
  /** Personen, für die gekocht wird. */
  portionen: number;
  gekocht: boolean;
  /**
   * Freie Zutatenzeilen eines eigenen Rezepts, die schon eingekauft sind (Regel E7),
   * als Kennung aus Stelle und Text, zum Beispiel „0:1 Becher Schmand“.
   */
  freiErledigt?: string[];
};

export type Vorratseintrag = {
  vorhanden: boolean;
  gekauftAm?: Tag;
};

export type Einstellungen = {
  personen: number;
  ernaehrung: string[];
  /** Kennung der gewählten Kochwelt aus src/constants/theme.ts, zum Beispiel „kuerbis-1“. */
  kochwelt: string;
};

export type Rezeptstatus = {
  magIchNicht?: boolean;
  zuletztGekocht?: string;
};

/** 2: Freie Zeilen werden über Stelle und Text gemerkt („0:1 Becher Schmand“), nicht mehr nur über den Text. */
const DATENSTAND = 2;

export const STARTZUSTAND: Zustand = {
  version: 1,
  einstellungen: { personen: 2, ernaehrung: [], kochwelt: 'kuerbis-1' },
  rezeptstatus: {},
  plan: [],
  vorrat: {},
  datenstand: DATENSTAND,
  einkaufAbgehakt: {},
  einkaufHakenBis: {},
  einkaufHand: [],
  kaufzaehler: {},
  timer: [],
  eigeneRezepte: [],
  gesehen: {},
};

export type Aktion =
  | { typ: 'geladen'; zustand: Zustand }
  | { typ: 'personen'; personen: number }
  | { typ: 'ernaehrung'; form: string; aktiv: boolean }
  | { typ: 'magIchNicht'; rezeptId: string; aktiv: boolean }
  | { typ: 'planHinzu'; eintrag: Planeintrag }
  | { typ: 'planEntfernen'; id: string }
  | { typ: 'planVerschieben'; id: string; datum: Tag; mahlzeit?: Mahlzeit }
  | { typ: 'planPortionen'; id: string; portionen: number }
  | { typ: 'einkaufHaken'; zutatId: string; aktiv: boolean; menge: number | null; bis?: Tag }
  | { typ: 'einkaufHandHinzu'; id: string; text: string }
  | { typ: 'einkaufHandHaken'; id: string; aktiv: boolean }
  | { typ: 'einkaufHandEntfernen'; id: string }
  | {
      typ: 'einkaufAbschliessen';
      heute: Tag;
      gekauft: { zutatId: string; name: string }[];
      freiGekauft?: { planId: string; zeile: string; text?: string }[];
      /** Haken, die stehen bleiben, weil der Posten nur zum Teil gekauft ist (Regel E5). */
      behalten?: string[];
    }
  | { typ: 'eigenesRezeptSpeichern'; rezept: Rezept }
  | { typ: 'eigenesRezeptLoeschen'; id: string }
  | { typ: 'vorratSetzen'; zutatId: string; vorhanden: boolean; heute?: Tag }
  | { typ: 'gekocht'; planId: string; heute: Tag; aufgebraucht: string[] }
  | { typ: 'timerStart'; timer: Kochtimer }
  | { typ: 'timerStopp'; rezeptId: string; schritt: number }
  | { typ: 'stummHinweisGesehen' }
  | { typ: 'kochwelt'; id: string }
  | { typ: 'startGesehen' };

export function reduziere(zustand: Zustand, aktion: Aktion): Zustand {
  switch (aktion.typ) {
    case 'geladen':
      return aktion.zustand;
    case 'personen':
      return {
        ...zustand,
        einstellungen: { ...zustand.einstellungen, personen: begrenzePersonen(aktion.personen) },
      };
    case 'ernaehrung': {
      const ohne = zustand.einstellungen.ernaehrung.filter((form) => form !== aktion.form);
      return {
        ...zustand,
        einstellungen: {
          ...zustand.einstellungen,
          ernaehrung: aktion.aktiv ? [...ohne, aktion.form] : ohne,
        },
      };
    }
    case 'magIchNicht': {
      const bisher = zustand.rezeptstatus[aktion.rezeptId] ?? {};
      return {
        ...zustand,
        rezeptstatus: {
          ...zustand.rezeptstatus,
          [aktion.rezeptId]: { ...bisher, magIchNicht: aktion.aktiv },
        },
      };
    }
    case 'planHinzu': {
      const eintrag = pruefePlaneintrag(aktion.eintrag);
      if (!eintrag || zustand.plan.some((e) => e.id === eintrag.id)) {
        return zustand;
      }
      return { ...zustand, plan: [...zustand.plan, eintrag] };
    }
    case 'planEntfernen':
      return { ...zustand, plan: zustand.plan.filter((e) => e.id !== aktion.id) };
    case 'planVerschieben':
      return {
        ...zustand,
        plan: zustand.plan.map((e) =>
          e.id === aktion.id ? { ...e, datum: aktion.datum, mahlzeit: aktion.mahlzeit ?? e.mahlzeit } : e
        ),
      };
    case 'planPortionen':
      return {
        ...zustand,
        plan: zustand.plan.map((e) =>
          e.id === aktion.id ? { ...e, portionen: begrenzePersonen(aktion.portionen) } : e
        ),
      };
    case 'einkaufHaken': {
      const abgehakt = { ...zustand.einkaufAbgehakt };
      const hakenBis = { ...zustand.einkaufHakenBis };
      if (aktion.aktiv) {
        abgehakt[aktion.zutatId] = aktion.menge;
        // Der Haken reicht so weit wie die weiteste Liste, auf der er gesetzt wurde.
        const bisher = hakenBis[aktion.zutatId];
        if (aktion.bis && (!bisher || bisher < aktion.bis)) {
          hakenBis[aktion.zutatId] = aktion.bis;
        }
      } else {
        delete abgehakt[aktion.zutatId];
        delete hakenBis[aktion.zutatId];
      }
      return { ...zustand, einkaufAbgehakt: abgehakt, einkaufHakenBis: hakenBis };
    }
    case 'einkaufHandHinzu': {
      const text = aktion.text.trim();
      if (!text || zustand.einkaufHand.some((e) => e.id === aktion.id)) {
        return zustand;
      }
      if (zustand.einkaufHand.some((e) => !e.abgehakt && e.text.toLowerCase() === text.toLowerCase())) {
        return zustand;
      }
      return { ...zustand, einkaufHand: [...zustand.einkaufHand, { id: aktion.id, text, abgehakt: false }] };
    }
    case 'einkaufHandHaken':
      return {
        ...zustand,
        einkaufHand: zustand.einkaufHand.map((e) => (e.id === aktion.id ? { ...e, abgehakt: aktion.aktiv } : e)),
      };
    case 'einkaufHandEntfernen':
      return { ...zustand, einkaufHand: zustand.einkaufHand.filter((e) => e.id !== aktion.id) };
    case 'einkaufAbschliessen': {
      const vorrat = { ...zustand.vorrat };
      const kaufzaehler = { ...zustand.kaufzaehler };
      const zaehle = (name: string) => {
        const schluessel = name.toLowerCase();
        kaufzaehler[schluessel] = { name, zahl: (kaufzaehler[schluessel]?.zahl ?? 0) + 1 };
      };
      for (const kauf of aktion.gekauft) {
        vorrat[kauf.zutatId] = { vorhanden: true, gekauftAm: aktion.heute };
        zaehle(kauf.name);
      }
      for (const eintrag of zustand.einkaufHand) {
        if (eintrag.abgehakt) {
          zaehle(eintrag.text);
        }
      }
      const frei = aktion.freiGekauft ?? [];
      for (const zeile of frei) {
        if (zeile.text) {
          zaehle(zeile.text);
        }
      }
      return {
        ...zustand,
        plan:
          frei.length === 0
            ? zustand.plan
            : zustand.plan.map((e) => {
                const texte = frei.filter((f) => f.planId === e.id).map((f) => f.zeile);
                return texte.length === 0
                  ? e
                  : { ...e, freiErledigt: [...new Set([...(e.freiErledigt ?? []), ...texte])] };
              }),
        vorrat,
        kaufzaehler,
        einkaufAbgehakt: Object.fromEntries(
          (aktion.behalten ?? [])
            .filter((schluessel) => schluessel in zustand.einkaufAbgehakt)
            .map((schluessel) => [schluessel, zustand.einkaufAbgehakt[schluessel]])
        ),
        einkaufHakenBis: Object.fromEntries(
          (aktion.behalten ?? [])
            .filter((schluessel) => schluessel in zustand.einkaufAbgehakt && schluessel in zustand.einkaufHakenBis)
            .map((schluessel) => [schluessel, zustand.einkaufHakenBis[schluessel]])
        ),
        einkaufHand: zustand.einkaufHand.filter((e) => !e.abgehakt),
      };
    }
    case 'vorratSetzen':
      return {
        ...zustand,
        vorrat: {
          ...zustand.vorrat,
          [aktion.zutatId]: aktion.vorhanden
            ? { vorhanden: true, ...(aktion.heute ? { gekauftAm: aktion.heute } : {}) }
            : { vorhanden: false },
        },
      };
    case 'gekocht': {
      const eintrag = zustand.plan.find((e) => e.id === aktion.planId);
      if (!eintrag) {
        return zustand;
      }
      const vorrat = { ...zustand.vorrat };
      for (const zutatId of aktion.aufgebraucht) {
        vorrat[zutatId] = { vorhanden: false };
      }
      const rezeptstatus = eintrag.rezeptId
        ? {
            ...zustand.rezeptstatus,
            [eintrag.rezeptId]: { ...zustand.rezeptstatus[eintrag.rezeptId], zuletztGekocht: aktion.heute },
          }
        : zustand.rezeptstatus;
      return {
        ...zustand,
        vorrat,
        rezeptstatus,
        plan: zustand.plan.map((e) => (e.id === aktion.planId ? { ...e, gekocht: true } : e)),
        // Das Gericht ist fertig, egal von wo aus es bestätigt wurde. Seine Timer enden.
        timer: eintrag.rezeptId ? zustand.timer.filter((t) => t.rezeptId !== eintrag.rezeptId) : zustand.timer,
      };
    }
    case 'timerStart':
      return {
        ...zustand,
        timer: [...zustand.timer.filter((t) => !gleicherTimer(t, aktion.timer)), aktion.timer],
      };
    case 'timerStopp': {
      const timer = zustand.timer.filter((t) => !gleicherTimer(t, aktion));
      return timer.length === zustand.timer.length ? zustand : { ...zustand, timer };
    }
    case 'stummHinweisGesehen':
      return zustand.gesehen.stummHinweis ? zustand : { ...zustand, gesehen: { ...zustand.gesehen, stummHinweis: true } };
    case 'eigenesRezeptSpeichern': {
      const rezept = pruefeEigenesRezept(aktion.rezept);
      if (!rezept) {
        return zustand;
      }
      const ohne = zustand.eigeneRezepte.filter((r) => r.id !== rezept.id);
      // Timer hängen an der Stelle des Schritts. Nach einer Änderung passen sie nicht mehr sicher.
      return {
        ...zustand,
        eigeneRezepte: [...ohne, rezept],
        timer: zustand.timer.filter((t) => t.rezeptId !== rezept.id),
      };
    }
    case 'eigenesRezeptLoeschen': {
      const rezeptstatus = { ...zustand.rezeptstatus };
      delete rezeptstatus[aktion.id];
      return {
        ...zustand,
        rezeptstatus,
        eigeneRezepte: zustand.eigeneRezepte.filter((r) => r.id !== aktion.id),
        timer: zustand.timer.filter((t) => t.rezeptId !== aktion.id),
      };
    }
    case 'kochwelt':
      return { ...zustand, einstellungen: { ...zustand.einstellungen, kochwelt: aktion.id } };
    case 'startGesehen':
      return zustand.gesehen.start ? zustand : { ...zustand, gesehen: { ...zustand.gesehen, start: true } };
    default:
      return zustand;
  }
}

/**
 * Grundtyp jeder gespeicherten Tabelle. Fehlt eine Tabelle, ist das kein Fehler (ältere Stände kannten
 * sie noch nicht). Ist sie vorhanden, aber vom falschen Grundtyp, gilt der ganze Datensatz als unlesbar.
 * Felder, die beim Laden ohnehin verworfen werden, stehen hier nicht.
 */
const GRUNDTYPEN: Record<Exclude<keyof Zustand, 'version' | 'datenstand'>, 'objekt' | 'liste'> = {
  einstellungen: 'objekt',
  rezeptstatus: 'objekt',
  plan: 'liste',
  vorrat: 'objekt',
  einkaufAbgehakt: 'objekt',
  einkaufHakenBis: 'objekt',
  einkaufHand: 'liste',
  kaufzaehler: 'objekt',
  timer: 'liste',
  eigeneRezepte: 'liste',
  gesehen: 'objekt',
};

/** Warum ein gespeicherter Datensatz nicht geladen werden darf. */
export type Grundformfehler = 'format' | 'neuer';

/**
 * Erste Stufe beim Laden (docs/spec.md §2, „Laden“): Passt die Grundform nicht, wird nichts normalisiert
 * und nichts geschrieben. Die App fragt dann den Nutzer. Liefert null, wenn die Grundform passt.
 *
 * - „neuer“: version oder datenstand sind höher als bekannt. Diese App würde unbekannte Felder beim
 *   nächsten Speichern abschneiden.
 * - „format“: Die Wurzel ist kein Objekt, version fehlt oder ist unbekannt, datenstand ist keine ganze Zahl
 *   ab 1, oder eine vorhandene Tabelle hat den falschen Grundtyp.
 */
export function pruefeGrundform(roh: unknown): Grundformfehler | null {
  if (!istObjekt(roh)) {
    return 'format';
  }
  const daten = roh as Record<string, unknown>;
  if (typeof daten.version === 'number' && Number.isInteger(daten.version) && daten.version > 1) {
    return 'neuer';
  }
  if (daten.version !== 1) {
    return 'format';
  }
  if (daten.datenstand !== undefined) {
    if (typeof daten.datenstand !== 'number' || !Number.isInteger(daten.datenstand) || daten.datenstand < 1) {
      return 'format';
    }
    if (daten.datenstand > DATENSTAND) {
      return 'neuer';
    }
  }
  for (const [feld, typ] of Object.entries(GRUNDTYPEN)) {
    const wert = daten[feld];
    if (wert === undefined) {
      continue;
    }
    if (typ === 'liste' ? !Array.isArray(wert) : !istObjekt(wert)) {
      return 'format';
    }
  }
  return null;
}

function istObjekt(wert: unknown): wert is object {
  return typeof wert === 'object' && wert !== null && !Array.isArray(wert);
}

/**
 * Zweite Stufe beim Laden, nur nach bestandener `pruefeGrundform`: Macht aus gespeicherten Daten einen
 * gültigen Zustand. Ein einzelner kaputter Eintrag fällt weg, ein kaputtes Einzelfeld bekommt seinen
 * Startwert, alles Gültige bleibt erhalten. Fehlende Tabellen beginnen leer.
 */
export function ausGespeichertem(roh: unknown): Zustand {
  return mitZeilenkennungen(leseGespeichertes(roh));
}

/**
 * Wandelt Stände um, in denen freie Zutatenzeilen nur über ihren Text gemerkt waren.
 * Heute gehört die Stelle der Zeile dazu („0:1 Becher Schmand“), damit zwei gleichlautende Zeilen
 * getrennte Haken haben. Ein alter Eintrag gilt für jede Zeile mit diesem Text, so wie früher.
 */
function mitZeilenkennungen(zustand: Zustand): Zustand {
  if (zustand.datenstand >= DATENSTAND) {
    return zustand;
  }
  const zeilenVon = (rezeptId: string | undefined) =>
    (zustand.eigeneRezepte.find((r) => r.id === rezeptId)?.freie_zutaten ?? []).map((text, index) => ({
      text,
      kennung: `${index}:${text}`,
    }));
  const neu = (eintrag: string, zeilen: { text: string; kennung: string }[]) => {
    const alsKennung = zeilen.some((z) => z.kennung === eintrag);
    const alsText = zeilen.filter((z) => z.text === eintrag).map((z) => z.kennung);
    if (alsKennung && alsText.length > 0) {
      // Mehrdeutig: Der alte Text sieht aus wie eine neue Kennung. Die Zeile bleibt offen, statt die falsche abzuhaken.
      return [];
    }
    return alsKennung ? [eintrag] : alsText;
  };

  const plan = zustand.plan.map((e) => {
    if (!e.freiErledigt || e.freiErledigt.length === 0) {
      return e;
    }
    const zeilen = zeilenVon(e.rezeptId);
    const freiErledigt = [...new Set(e.freiErledigt.flatMap((eintrag) => neu(eintrag, zeilen)))];
    // Eine leere Liste fällt weg, so wie beim Laden. Sonst wäre der Stand beim nächsten Laden wieder „geheilt“.
    if (freiErledigt.length === 0) {
      const { freiErledigt: _weg, ...ohne } = e;
      return ohne;
    }
    return { ...e, freiErledigt };
  });
  const einkaufAbgehakt: Record<string, number | null> = {};
  for (const [schluessel, wert] of Object.entries(zustand.einkaufAbgehakt)) {
    const eintrag = schluessel.startsWith('frei:')
      ? zustand.plan.find((e) => schluessel.startsWith(`frei:${e.id}:`))
      : undefined;
    if (!eintrag) {
      einkaufAbgehakt[schluessel] = wert;
      continue;
    }
    const vorn = `frei:${eintrag.id}:`;
    for (const kennung of neu(schluessel.slice(vorn.length), zeilenVon(eintrag.rezeptId))) {
      einkaufAbgehakt[vorn + kennung] = wert;
    }
  }
  return { ...zustand, plan, einkaufAbgehakt, datenstand: DATENSTAND };
}

function leseGespeichertes(roh: unknown): Zustand {
  if (!roh || typeof roh !== 'object') {
    return STARTZUSTAND;
  }
  const daten = roh as Partial<Zustand>;
  const einstellungen: Partial<Einstellungen> =
    daten.einstellungen && typeof daten.einstellungen === 'object' ? daten.einstellungen : {};
  return {
    version: 1,
    datenstand: typeof daten.datenstand === 'number' ? daten.datenstand : 1,
    einstellungen: {
      personen: begrenzePersonen(
        typeof einstellungen.personen === 'number' ? einstellungen.personen : STARTZUSTAND.einstellungen.personen
      ),
      ernaehrung: Array.isArray(einstellungen.ernaehrung)
        ? // Nur Formen, die sich in den Einstellungen auch wieder abwählen lassen. Ein alter Wert wie
          // „glutenfrei“ würde sonst unsichtbar alle Rezepte ausfiltern.
          einstellungen.ernaehrung.filter(
            (form): form is string => typeof form === 'string' && (ERNAEHRUNGSFORMEN as readonly string[]).includes(form)
          )
        : [],
      kochwelt:
        typeof einstellungen.kochwelt === 'string' ? einstellungen.kochwelt : STARTZUSTAND.einstellungen.kochwelt,
    },
    rezeptstatus: eintraege(daten.rezeptstatus, (wert): Rezeptstatus | null =>
      wert && typeof wert === 'object' && !Array.isArray(wert)
        ? {
            // Ein abgewähltes „Mag ich nicht“ bleibt als false stehen, damit gültige Daten unverändert durchgehen.
            ...(typeof (wert as Rezeptstatus).magIchNicht === 'boolean'
              ? { magIchNicht: (wert as Rezeptstatus).magIchNicht }
              : {}),
            ...(istTag((wert as Rezeptstatus).zuletztGekocht)
              ? { zuletztGekocht: (wert as Rezeptstatus).zuletztGekocht }
              : {}),
          }
        : null
    ),
    plan: Array.isArray(daten.plan)
      ? ersteJeKennung(daten.plan.map(pruefePlaneintrag).filter((e): e is Planeintrag => e !== null))
      : [],
    vorrat: eintraege(daten.vorrat, (wert): Vorratseintrag | null => {
      if (!wert || typeof wert !== 'object' || Array.isArray(wert)) {
        return null;
      }
      const eintrag = wert as Partial<Vorratseintrag>;
      const gekauftAm = istTag(eintrag.gekauftAm) ? eintrag.gekauftAm : undefined;
      return { vorhanden: Boolean(eintrag.vorhanden), ...(gekauftAm ? { gekauftAm } : {}) };
    }),
    einkaufAbgehakt:
      daten.einkaufAbgehakt && typeof daten.einkaufAbgehakt === 'object'
        ? Object.fromEntries(
            Object.entries(daten.einkaufAbgehakt as Record<string, unknown>).filter(
              (paar): paar is [string, number | null] =>
                paar[1] === null || (typeof paar[1] === 'number' && Number.isFinite(paar[1]) && paar[1] >= 0)
            )
          )
        : {},
    einkaufHakenBis: eintraege(daten.einkaufHakenBis, (wert) => (istTag(wert) ? wert : null)),
    einkaufHand: Array.isArray(daten.einkaufHand)
      ? ersteJeKennung(
          daten.einkaufHand
            .filter((e) => e && typeof e.id === 'string' && typeof e.text === 'string' && e.text.trim())
            .map((e) => ({ id: e.id, text: e.text, abgehakt: Boolean(e.abgehakt) }))
        )
      : [],
    kaufzaehler: eintraege(daten.kaufzaehler, (wert): { name: string; zahl: number } | null => {
      const eintrag = wert as { name?: unknown; zahl?: unknown } | null;
      return eintrag &&
        typeof eintrag === 'object' &&
        typeof eintrag.name === 'string' &&
        eintrag.name.trim() &&
        typeof eintrag.zahl === 'number' &&
        Number.isFinite(eintrag.zahl) &&
        eintrag.zahl > 0
        ? { name: eintrag.name, zahl: eintrag.zahl }
        : null;
    }),
    timer: Array.isArray(daten.timer)
      ? daten.timer
          .filter(
            (t) =>
              t &&
              typeof t === 'object' &&
              typeof t.rezeptId === 'string' &&
              typeof t.schritt === 'number' &&
              typeof t.endeMs === 'number'
          )
          .map((t) => ({
            rezeptId: t.rezeptId,
            schritt: t.schritt,
            endeMs: t.endeMs,
            ...(typeof t.mitteilungId === 'string' ? { mitteilungId: t.mitteilungId } : {}),
            ...(typeof t.dauer === 'number' && t.dauer > 0 ? { dauer: t.dauer } : {}),
          }))
      : [],
    eigeneRezepte: Array.isArray(daten.eigeneRezepte)
      ? ersteJeKennung(daten.eigeneRezepte.map(pruefeEigenesRezept).filter((r): r is Rezept => r !== null))
      : [],
    gesehen:
      daten.gesehen && typeof daten.gesehen === 'object'
        ? {
            ...(daten.gesehen.stummHinweis ? { stummHinweis: true as const } : {}),
            ...(daten.gesehen.start ? { start: true as const } : {}),
          }
        : {},
  };
}

/**
 * Behält je Kennung nur den ersten Eintrag. Zwei Einträge mit derselben Kennung würden sonst von
 * jeder Aktion gemeinsam getroffen, zum Beispiel löscht „Entfernen“ dann zwei Gerichte.
 */
function ersteJeKennung<T extends { id: string }>(liste: T[]): T[] {
  const gesehen = new Set<string>();
  return liste.filter((e) => !gesehen.has(e.id) && Boolean(gesehen.add(e.id)));
}

/** Prüft eine gespeicherte Tabelle Eintrag für Eintrag. Kaputte Einträge fallen weg, der Rest bleibt. */
function eintraege<T>(roh: unknown, pruefe: (wert: unknown) => T | null): Record<string, T> {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) {
    return {};
  }
  const ergebnis: Record<string, T> = {};
  for (const [schluessel, wert] of Object.entries(roh as Record<string, unknown>)) {
    const geprueft = pruefe(wert);
    if (geprueft !== null) {
      ergebnis[schluessel] = geprueft;
    }
  }
  return ergebnis;
}

function gleicherTimer(a: { rezeptId: string; schritt: number }, b: { rezeptId: string; schritt: number }) {
  return a.rezeptId === b.rezeptId && a.schritt === b.schritt;
}

/** Liefert einen gültigen Planeintrag oder null. */
export function pruefePlaneintrag(roh: unknown): Planeintrag | null {
  if (!roh || typeof roh !== 'object') {
    return null;
  }
  const e = roh as Partial<Planeintrag>;
  if (typeof e.id !== 'string' || !istTag(e.datum)) {
    return null;
  }
  if (!e.mahlzeit || !MAHLZEITEN.includes(e.mahlzeit)) {
    return null;
  }
  const rezeptId = typeof e.rezeptId === 'string' && e.rezeptId ? e.rezeptId : undefined;
  // Erst filtern, dann auf leer prüfen. Sonst bliebe aus [1] eine leere Liste stehen.
  const freiErledigt = Array.isArray(e.freiErledigt)
    ? e.freiErledigt.filter((t): t is string => typeof t === 'string')
    : [];
  const notiz = typeof e.notiz === 'string' && e.notiz.trim() ? e.notiz.trim() : undefined;
  if (!rezeptId && !notiz) {
    return null;
  }
  return {
    id: e.id,
    datum: e.datum,
    mahlzeit: e.mahlzeit,
    ...(rezeptId ? { rezeptId } : { notiz }),
    portionen: begrenzePersonen(typeof e.portionen === 'number' ? e.portionen : 2),
    gekocht: Boolean(e.gekocht),
    ...(freiErledigt.length > 0 ? { freiErledigt } : {}),
  };
}

/** Kennungen eigener Rezepte beginnen so. Damit können sie nie ein mitgeliefertes Rezept überdecken. */
export const EIGEN_PRAEFIX = 'eigen-';

/**
 * Liefert ein gültiges eigenes Rezept oder null. Ein Rezept braucht einen Titel
 * und mindestens eine Zutat oder einen Schritt.
 */
export function pruefeEigenesRezept(roh: unknown): Rezept | null {
  if (!roh || typeof roh !== 'object') {
    return null;
  }
  const r = roh as Partial<Rezept>;
  const titel = typeof r.titel === 'string' ? r.titel.trim() : '';
  if (typeof r.id !== 'string' || !r.id.startsWith(EIGEN_PRAEFIX) || !titel) {
    return null;
  }
  const texte = (liste: unknown): string[] =>
    Array.isArray(liste)
      ? liste.filter((t): t is string => typeof t === 'string').map((t) => t.trim()).filter(Boolean)
      : [];
  const zutaten: Rezeptzutat[] = Array.isArray(r.zutaten)
    ? r.zutaten
        .filter(
          (z) =>
            z &&
            typeof z.zutat_id === 'string' &&
            typeof z.menge === 'number' &&
            Number.isFinite(z.menge) &&
            REZEPTEINHEITEN.includes(z.einheit) &&
            (z.einheit === 'nach Geschmack' || z.menge > 0)
        )
        .map((z) => ({
          zutat_id: z.zutat_id,
          menge: z.einheit === 'nach Geschmack' ? 0 : z.menge,
          einheit: z.einheit,
        }))
    : [];
  const frei = texte(r.freie_zutaten);
  const schritte = Array.isArray(r.schritte)
    ? r.schritte
        .filter((s) => s && typeof s.text === 'string' && s.text.trim())
        .map((s) => ({
          text: s.text.trim(),
          ...(typeof s.timer_sekunden === 'number' && s.timer_sekunden > 0
            ? { timer_sekunden: Math.round(s.timer_sekunden) }
            : {}),
        }))
    : [];
  if (zutaten.length + frei.length + schritte.length === 0) {
    return null;
  }
  const link = typeof r.quellenlink === 'string' && /^https?:\/\//i.test(r.quellenlink) ? r.quellenlink : undefined;
  return {
    id: r.id,
    titel: titel.slice(0, 120),
    schwerpunkt: [],
    ernaehrung: texte(r.ernaehrung),
    tags: [],
    mahlzeit: r.mahlzeit && MAHLZEITEN.includes(r.mahlzeit) ? r.mahlzeit : 'Abendessen',
    minuten: typeof r.minuten === 'number' && r.minuten > 0 ? Math.round(r.minuten) : 0,
    portionen: begrenzeRezeptportionen(typeof r.portionen === 'number' ? r.portionen : 2),
    zutaten,
    schritte,
    quelle: link ? 'import' : 'eigen',
    ...(link ? { quellenlink: link } : {}),
    ...(frei.length > 0 ? { freie_zutaten: frei } : {}),
  };
}

const REIHENFOLGE: Record<Mahlzeit, number> = { Frühstück: 0, Mittagessen: 1, Abendessen: 2, Snack: 3 };

export function planFuerTag(zustand: Zustand, datum: Tag): Planeintrag[] {
  return zustand.plan
    .filter((e) => e.datum === datum)
    .sort((a, b) => REIHENFOLGE[a.mahlzeit] - REIHENFOLGE[b.mahlzeit]);
}

let zaehler = 0;
/** Kennung für neue Einträge. Wird außerhalb der reinen Funktionen erzeugt. */
export function neueId(): string {
  zaehler += 1;
  return `${Date.now().toString(36)}-${zaehler.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function magIchNichtIds(zustand: Zustand): string[] {
  return Object.entries(zustand.rezeptstatus)
    .filter(([, status]) => status.magIchNicht)
    .map(([id]) => id);
}
