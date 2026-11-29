import { alsTag, type Tag } from './datum';
import type { Einkaufshaken, Kaufzaehler } from './einkauf';
import {
  DATENSTAND_EINKAUF,
  freieZeilenNachAenderung,
  hakeAb,
  hakeFreieZeile,
  leseHaken,
  leseKaufzaehler,
  leseZeilen,
  schliesseEinkaufAb,
  vorratGesetzt,
  wandleEinkaufUm,
} from './einkaufszustand';
import type { Basiseinheit, Zutat } from './katalog';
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
  /** Fassung des gespeicherten Formats. Ältere Stände werden beim Laden einmal umgewandelt. */
  datenstand: number;
  /**
   * Haken an Katalogzutaten, nach Zutatenkennung (Regel E4): die Menge, die beim Abhaken auf der Liste
   * stand, ihre Basiseinheit und bis zu welchem Tag die Liste reichte. Haken an freien Zeilen stehen
   * am Planeintrag (`freiAbgehakt`).
   */
  einkaufHaken: Record<string, Einkaufshaken>;
  /** Einträge von Hand. Sie überstehen jede Neuberechnung. */
  einkaufHand: Handeintrag[];
  /** Wie oft etwas gekauft wurde, für „Häufig gekauft“ (siehe `Kaufzaehler` in einkauf.ts). */
  kaufzaehler: Kaufzaehler;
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
   * Freie Zutatenzeilen eines eigenen Rezepts (Regel E7), als Kennung der Zeile (siehe
   * `freieZeilenIds`). Eine Zeile ist offen, abgehakt oder eingekauft, nie zwei davon zugleich.
   */
  freiAbgehakt?: string[];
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

/**
 * 2: Freie Zeilen werden über Stelle und Text gemerkt („0:1 Becher Schmand“), nicht mehr nur über den Text.
 * 3: Haken mit Einheit und eigenem Ende in `einkaufHaken`, freie Haken am Planeintrag, Kaufzähler nach Kennung.
 */
const DATENSTAND = DATENSTAND_EINKAUF;

export const STARTZUSTAND: Zustand = {
  version: 1,
  einstellungen: { personen: 2, ernaehrung: [], kochwelt: 'kuerbis-1' },
  rezeptstatus: {},
  plan: [],
  vorrat: {},
  datenstand: DATENSTAND,
  einkaufHaken: {},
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
  | { typ: 'einkaufHaken'; zutatId: string; aktiv: boolean; menge: number | null; einheit?: Basiseinheit; bis: Tag }
  | { typ: 'einkaufFreiHaken'; planId: string; zeile: string; aktiv: boolean }
  | { typ: 'einkaufHandHinzu'; id: string; text: string }
  | { typ: 'einkaufHandHaken'; id: string; aktiv: boolean }
  | { typ: 'einkaufHandEntfernen'; id: string }
  | {
      /** Was gebucht wird, leitet der Reducer aus dem aktuellen Zustand ab (Regel E5). */
      typ: 'einkaufAbschliessen';
      /** Zeitraum der Liste, die der Nutzer sah. */
      heute: Tag;
      bis: Tag;
      /** Tag des Kaufs, beim Tippen frisch bestimmt. */
      kaufdatum: Tag;
      rezeptNach: ReadonlyMap<string, Rezept>;
      katalog: ReadonlyMap<string, Zutat>;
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
    case 'einkaufHaken':
      return hakeAb(zustand, aktion);
    case 'einkaufFreiHaken':
      return hakeFreieZeile(zustand, aktion);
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
    case 'einkaufAbschliessen':
      return schliesseEinkaufAb(zustand, aktion, EIGEN_PRAEFIX);
    case 'vorratSetzen':
      return vorratGesetzt(
        {
          ...zustand,
          vorrat: {
            ...zustand.vorrat,
            [aktion.zutatId]: aktion.vorhanden
              ? { vorhanden: true, ...(aktion.heute ? { gekauftAm: aktion.heute } : {}) }
              : { vorhanden: false },
          },
        },
        aktion.zutatId,
        aktion.vorhanden
      );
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
      const alt = zustand.eigeneRezepte.find((r) => r.id === rezept.id);
      // Timer hängen an der Stelle des Schritts. Nach einer Änderung passen sie nicht mehr sicher.
      return {
        ...zustand,
        // Kaufstatus freier Zeilen hängt an ihrer Kennung, nicht an ihrer Stelle (Regel E7).
        plan: alt ? freieZeilenNachAenderung(zustand.plan, rezept.id, alt, rezept) : zustand.plan,
        eigeneRezepte: [...ohne, rezept],
        timer: zustand.timer.filter((t) => t.rezeptId !== rezept.id),
      };
    }
    case 'eigenesRezeptLoeschen': {
      const rezeptstatus = { ...zustand.rezeptstatus };
      delete rezeptstatus[aktion.id];
      const alt = zustand.eigeneRezepte.find((r) => r.id === aktion.id);
      return {
        ...zustand,
        rezeptstatus,
        // Der Planeintrag bleibt als „nicht mehr verfügbar“, seine freien Haken verfallen (Regel E7).
        plan: alt ? freieZeilenNachAenderung(zustand.plan, aktion.id, alt, undefined) : zustand.plan,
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
 * Macht aus gespeicherten Daten einen gültigen Zustand. Unbekanntes oder Kaputtes
 * wird durch Startwerte ersetzt, bekannte Teile bleiben erhalten.
 */
export function ausGespeichertem(roh: unknown, heute: Tag = alsTag(new Date())): Zustand {
  const alt = roh && typeof roh === 'object' && !Array.isArray(roh) ? (roh as Record<string, unknown>) : {};
  const v2 = mitZeilenkennungen(leseGespeichertes(roh), {
    einkaufAbgehakt: alt.einkaufAbgehakt,
    einkaufHakenBis: alt.einkaufHakenBis,
  });
  return wandleEinkaufUm(v2.zustand, v2.alt, heute);
}

/**
 * Wandelt Stände um, in denen freie Zutatenzeilen nur über ihren Text gemerkt waren.
 * Heute gehört die Stelle der Zeile dazu („0:1 Becher Schmand“), damit zwei gleichlautende Zeilen
 * getrennte Haken haben. Ein alter Eintrag gilt für jede Zeile mit diesem Text, so wie früher.
 */
type AlteHaken = { einkaufAbgehakt?: unknown; einkaufHakenBis?: unknown };

function mitZeilenkennungen(zustand: Zustand, alt: AlteHaken): { zustand: Zustand; alt: AlteHaken } {
  if (zustand.datenstand >= 2) {
    return { zustand, alt };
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
    return { ...e, freiErledigt: [...new Set(e.freiErledigt.flatMap((eintrag) => neu(eintrag, zeilen)))] };
  });
  const einkaufAbgehakt: Record<string, unknown> = {};
  const alteHaken =
    alt.einkaufAbgehakt && typeof alt.einkaufAbgehakt === 'object' ? (alt.einkaufAbgehakt as Record<string, unknown>) : {};
  for (const [schluessel, wert] of Object.entries(alteHaken)) {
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
  return { zustand: { ...zustand, plan, datenstand: 2 }, alt: { ...alt, einkaufAbgehakt } };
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
            ...((wert as Rezeptstatus).magIchNicht ? { magIchNicht: true } : {}),
            ...(typeof (wert as Rezeptstatus).zuletztGekocht === 'string' &&
            TAG_MUSTER.test((wert as Rezeptstatus).zuletztGekocht as string)
              ? { zuletztGekocht: (wert as Rezeptstatus).zuletztGekocht }
              : {}),
          }
        : null
    ),
    plan: Array.isArray(daten.plan)
      ? daten.plan.map(pruefePlaneintrag).filter((e): e is Planeintrag => e !== null)
      : [],
    vorrat: eintraege(daten.vorrat, (wert): Vorratseintrag | null => {
      if (!wert || typeof wert !== 'object' || Array.isArray(wert)) {
        return null;
      }
      const eintrag = wert as Partial<Vorratseintrag>;
      const gekauftAm =
        typeof eintrag.gekauftAm === 'string' && TAG_MUSTER.test(eintrag.gekauftAm) ? eintrag.gekauftAm : undefined;
      return { vorhanden: Boolean(eintrag.vorhanden), ...(gekauftAm ? { gekauftAm } : {}) };
    }),
    // Ältere Stände (Datenstand unter 3) wandelt wandleEinkaufUm danach um.
    einkaufHaken: leseHaken(daten.einkaufHaken, undefined),
    einkaufHand: Array.isArray(daten.einkaufHand)
      ? daten.einkaufHand
          .filter((e) => e && typeof e.id === 'string' && typeof e.text === 'string' && e.text.trim())
          .map((e) => ({ id: e.id, text: e.text, abgehakt: Boolean(e.abgehakt) }))
      : [],
    kaufzaehler: leseKaufzaehler(daten.kaufzaehler, typeof daten.datenstand === 'number' ? daten.datenstand : 1),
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
      ? daten.eigeneRezepte.map(pruefeEigenesRezept).filter((r): r is Rezept => r !== null)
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

const TAG_MUSTER = /^\d{4}-\d{2}-\d{2}$/;

/** Liefert einen gültigen Planeintrag oder null. */
export function pruefePlaneintrag(roh: unknown): Planeintrag | null {
  if (!roh || typeof roh !== 'object') {
    return null;
  }
  const e = roh as Partial<Planeintrag>;
  if (typeof e.id !== 'string' || typeof e.datum !== 'string' || !TAG_MUSTER.test(e.datum)) {
    return null;
  }
  if (!e.mahlzeit || !MAHLZEITEN.includes(e.mahlzeit)) {
    return null;
  }
  const rezeptId = typeof e.rezeptId === 'string' && e.rezeptId ? e.rezeptId : undefined;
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
    ...(leseZeilen(e.freiAbgehakt) ? { freiAbgehakt: leseZeilen(e.freiAbgehakt) } : {}),
    ...(leseZeilen(e.freiErledigt) ? { freiErledigt: leseZeilen(e.freiErledigt) } : {}),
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
