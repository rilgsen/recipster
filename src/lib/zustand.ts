import { alsTag, istTag, type Tag } from './datum';
import type { Einkaufshaken, Kaufzaehler } from './einkauf';
import {
  DATENSTAND_EINKAUF,
  freieZeilenNachAenderung,
  hakeAb,
  hakeFreieZeile,
  leseHaken,
  leseKaufzaehler,
  freieZeilenStand,
  schliesseEinkaufAb,
  vorratGesetzt,
  wandleEinkaufUm,
} from './einkaufszustand';
import { begrenzePersonen, begrenzeRezeptportionen } from './mengen';
import { REZEPTEINHEITEN, type Basiseinheit, type Rezeptzutat, type Zutat } from './katalog';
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
   * Gespeichert wird die Endzeit, nicht die Restzeit. Welche Mitteilungen beim System liegen sollen,
   * folgt allein aus dieser Liste (Abgleich in src/components/timerabgleich.tsx).
   */
  timer: Kochtimer[];
  /**
   * Zählt je Rezept die beendeten Kochvorgänge (Regel K2). Ein Timerstart, der vor einem Abschluss
   * begann, trägt die alte Zahl und wird verworfen. Gilt nur für die laufende Sitzung: Beim Laden
   * beginnt die Zählung neu, weil es dann keinen halb fertigen Start mehr gibt.
   */
  kochrunde: Record<string, number>;
  /** Importierte und von Hand angelegte Rezepte (Regeln I1 bis I5). */
  eigeneRezepte: Rezept[];
  /** Hinweise, die nur einmal erscheinen. */
  gesehen: { stummHinweis?: true; start?: true };
};

export type Kochtimer = {
  /** Kennung des Timers. Seine Mitteilung trägt dieselbe Kennung. */
  id: string;
  rezeptId: string;
  /** Stelle des Schritts im Rezept, ab 0. */
  schritt: number;
  /** Planeintrag, aus dem gekocht wird. Fehlt beim Kochen ohne Plan. */
  planId?: string;
  /** Zeitpunkt des Endes in Millisekunden seit 1970. */
  endeMs: number;
  /** Dauer in Sekunden, mit der der Timer gestartet wurde. Die Anzeige zeigt nie mehr als das. */
  dauer?: number;
  /**
   * Stand der Mitteilung (Regel K3): „offen“ soll eine bekommen, die Planung steht noch aus;
   * „geplant“ liegt beim System; „keine“ heißt, der Timer meldet sich nur in der App.
   */
  mitteilung: Mitteilungsstand;
};

export type Mitteilungsstand = 'offen' | 'geplant' | 'keine';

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
  kochrunde: {},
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
  /** runde: Stand von kochrunde für das Rezept, als der Start begann. */
  | { typ: 'timerStart'; timer: Kochtimer; runde: number }
  | { typ: 'timerStopp'; id: string }
  | { typ: 'timerMitteilung'; id: string; mitteilung: Mitteilungsstand }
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
        // Das Gericht ist fertig, egal von wo aus es bestätigt wurde. Sein Kochvorgang endet samt Timern.
        ...(eintrag.rezeptId ? beendeKochvorgang(zustand, eintrag.rezeptId) : {}),
      };
    }
    case 'timerStart': {
      const neu = aktion.timer;
      if (
        aktion.runde !== (zustand.kochrunde[neu.rezeptId] ?? 0) ||
        zustand.timer.some((t) => t.id === neu.id || gleicherTimer(t, neu))
      ) {
        // Der Start begann vor einem Abschluss, oder der Schritt hat schon einen Timer (doppeltes Tippen).
        return zustand;
      }
      return { ...zustand, timer: [...zustand.timer, neu] };
    }
    case 'timerStopp': {
      const timer = zustand.timer.filter((t) => t.id !== aktion.id);
      return timer.length === zustand.timer.length ? zustand : { ...zustand, timer };
    }
    case 'timerMitteilung': {
      const alt = zustand.timer.find((t) => t.id === aktion.id);
      if (!alt || alt.mitteilung === aktion.mitteilung || alt.mitteilung === 'keine') {
        // „Keine“ bleibt keine: Wer ohne Mitteilung gestartet hat, bekommt nicht später doch eine.
        return zustand;
      }
      return {
        ...zustand,
        timer: zustand.timer.map((t) => (t.id === aktion.id ? { ...t, mitteilung: aktion.mitteilung } : t)),
      };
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
        ...beendeKochvorgang(zustand, rezept.id),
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
        ...beendeKochvorgang(zustand, aktion.id),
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

/** Was gespeichert wird: der Zustand ohne die Felder, die nur für die laufende Sitzung gelten. */
export type GespeicherterZustand = Omit<Zustand, 'kochrunde'>;

/**
 * Lässt `kochrunde` weg (Regel K2: gilt nur für die Sitzung). Würde sie gespeichert, sähe jedes Laden nach
 * einem Kochabschluss wie ein geheilter Stand aus und überschriebe die Sicherung der Rohdaten (§2 „Laden“).
 */
export function zumSpeichern(zustand: Zustand): GespeicherterZustand {
  const { kochrunde: _sitzung, ...gespeichert } = zustand;
  void _sitzung;
  return gespeichert;
}

/**
 * Grundtyp jeder gespeicherten Tabelle. Fehlt eine Tabelle, ist das kein Fehler (ältere Stände kannten
 * sie noch nicht). Ist sie vorhanden, aber vom falschen Grundtyp, gilt der ganze Datensatz als unlesbar.
 * Felder, die beim Laden ohnehin verworfen werden, stehen hier nicht.
 */
const GRUNDTYPEN: Record<Exclude<keyof Zustand, 'version' | 'datenstand' | 'kochrunde'>, 'objekt' | 'liste'> = {
  einstellungen: 'objekt',
  rezeptstatus: 'objekt',
  plan: 'liste',
  vorrat: 'objekt',
  einkaufHaken: 'objekt',
  einkaufHand: 'liste',
  kaufzaehler: 'objekt',
  timer: 'liste',
  eigeneRezepte: 'liste',
  gesehen: 'objekt',
};

/**
 * Tabellen älterer Datenstände, die beim Laden noch umgewandelt werden (Datenstand unter 3, siehe
 * `wandleEinkaufUm`). Auch für sie gilt: falscher Grundtyp heißt unlesbar, nicht still verwerfen.
 */
const ALTE_GRUNDTYPEN: Record<string, 'objekt' | 'liste'> = {
  einkaufAbgehakt: 'objekt',
  einkaufHakenBis: 'objekt',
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
  for (const [feld, typ] of [...Object.entries(GRUNDTYPEN), ...Object.entries(ALTE_GRUNDTYPEN)]) {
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
    const freiErledigt = [...new Set(e.freiErledigt.flatMap((eintrag) => neu(eintrag, zeilen)))];
    // Eine leere Liste fällt weg, so wie beim Laden. Sonst wäre der Stand beim nächsten Laden wieder „geheilt“.
    if (freiErledigt.length === 0) {
      const { freiErledigt: _weg, ...ohne } = e;
      return ohne;
    }
    return { ...e, freiErledigt };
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
    // Ältere Stände (Datenstand unter 3) wandelt wandleEinkaufUm danach um.
    einkaufHaken: leseHaken(daten.einkaufHaken, undefined),
    einkaufHand: Array.isArray(daten.einkaufHand)
      ? ersteJeKennung(
          daten.einkaufHand
            .filter((e) => e && typeof e.id === 'string' && typeof e.text === 'string' && e.text.trim())
            .map((e) => ({ id: e.id, text: e.text, abgehakt: Boolean(e.abgehakt) }))
        )
      : [],
    kaufzaehler: leseKaufzaehler(daten.kaufzaehler, typeof daten.datenstand === 'number' ? daten.datenstand : 1),
    timer: leseTimer(daten.timer),
    // Ein halb fertiger Start überlebt keinen Neustart. Deshalb beginnt die Zählung leer.
    kochrunde: {},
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

/**
 * Beendet den Kochvorgang eines Rezepts (Regel K2): Seine Timer enden, und ein Start, der noch
 * läuft, legt danach keinen Timer mehr an. Die Mitteilungen storniert der Abgleich.
 */
function beendeKochvorgang(zustand: Zustand, rezeptId: string): Pick<Zustand, 'timer' | 'kochrunde'> {
  return {
    timer: zustand.timer.filter((t) => t.rezeptId !== rezeptId),
    kochrunde: { ...zustand.kochrunde, [rezeptId]: (zustand.kochrunde[rezeptId] ?? 0) + 1 },
  };
}

const MITTEILUNGSSTAENDE: readonly Mitteilungsstand[] = ['offen', 'geplant', 'keine'];

/**
 * Liest gespeicherte Timer. Kaputte fallen weg, ebenso ein zweiter Timer für denselben Schritt
 * oder mit derselben Kennung. Ältere Stände hatten keine eigene Kennung, sondern höchstens die
 * vom System vergebene Kennung der Mitteilung: Sie wird zur Kennung des Timers.
 */
function leseTimer(roh: unknown): Kochtimer[] {
  if (!Array.isArray(roh)) {
    return [];
  }
  const ergebnis: Kochtimer[] = [];
  for (const wert of roh) {
    if (!wert || typeof wert !== 'object' || Array.isArray(wert)) {
      continue;
    }
    const t = wert as Record<string, unknown>;
    if (
      typeof t.rezeptId !== 'string' ||
      !t.rezeptId ||
      typeof t.schritt !== 'number' ||
      !Number.isInteger(t.schritt) ||
      t.schritt < 0 ||
      typeof t.endeMs !== 'number' ||
      !Number.isFinite(t.endeMs) ||
      t.endeMs <= 0
    ) {
      continue;
    }
    const alteMitteilung = typeof t.mitteilungId === 'string' && t.mitteilungId ? t.mitteilungId : undefined;
    const id =
      typeof t.id === 'string' && t.id ? t.id : (alteMitteilung ?? `kochtimer-alt-${t.schritt}-${t.rezeptId}`);
    const mitteilung: Mitteilungsstand =
      typeof t.id === 'string' && t.id
        ? MITTEILUNGSSTAENDE.includes(t.mitteilung as Mitteilungsstand)
          ? (t.mitteilung as Mitteilungsstand)
          : // Unbekannter Stand: Der Abgleich prüft beim System nach, ob eine Mitteilung da ist.
            'offen'
        : alteMitteilung
          ? 'geplant'
          : 'keine';
    const timer: Kochtimer = {
      id,
      rezeptId: t.rezeptId,
      schritt: t.schritt,
      ...(typeof t.planId === 'string' && t.planId ? { planId: t.planId } : {}),
      endeMs: t.endeMs,
      ...(typeof t.dauer === 'number' && Number.isFinite(t.dauer) && t.dauer > 0 ? { dauer: t.dauer } : {}),
      mitteilung,
    };
    if (!ergebnis.some((da) => da.id === timer.id || gleicherTimer(da, timer))) {
      ergebnis.push(timer);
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
    // Eine freie Zeile ist offen, abgehakt oder eingekauft, nie zwei davon zugleich. Eingekauft gewinnt.
    ...freieZeilenStand(e.freiAbgehakt, e.freiErledigt),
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
          // Erst kürzen, dann trimmen: Sonst bliebe ein Leerzeichen am Ende, das erst das nächste Laden entfernt.
          ...(typeof z.original === 'string' && z.original.slice(0, 160).trim()
            ? { original: z.original.slice(0, 160).trim() }
            : {}),
        }))
    : [];
  const { frei, freieIds } = freieZeilen(r.freie_zutaten, r.freie_ids);
  const schritte = Array.isArray(r.schritte)
    ? r.schritte
        .filter((s) => s && typeof s.text === 'string' && s.text.trim())
        .map((s) => ({
          text: s.text.trim(),
          // Erst runden, dann prüfen: 0,4 Sekunden würden sonst als 0 gespeichert und erst beim nächsten Laden entfernt.
          ...(typeof s.timer_sekunden === 'number' && Number.isFinite(s.timer_sekunden) && Math.round(s.timer_sekunden) > 0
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
    titel: titel.slice(0, 120).trim(),
    schwerpunkt: [],
    ernaehrung: texte(r.ernaehrung),
    tags: [],
    mahlzeit: r.mahlzeit && MAHLZEITEN.includes(r.mahlzeit) ? r.mahlzeit : 'Abendessen',
    minuten: typeof r.minuten === 'number' && Number.isFinite(r.minuten) && r.minuten > 0 ? Math.round(r.minuten) : 0,
    portionen: begrenzeRezeptportionen(typeof r.portionen === 'number' ? r.portionen : 2),
    zutaten,
    schritte,
    quelle: link ? 'import' : 'eigen',
    ...(link ? { quellenlink: link } : {}),
    ...(frei.length > 0 ? { freie_zutaten: frei, freie_ids: freieIds } : {}),
  };
}

/**
 * Freie Zeilen eines eigenen Rezepts mit ihren Kennungen (E7). Leere Zeilen fallen weg, ihre Kennung mit.
 * Fehlt eine Kennung, entsteht sie rein aus Stelle und Text („2:Kresse“), dem Schlüssel, unter dem
 * ältere Stände den Einkaufsstatus führen. Doppelte Kennungen bekommen „#2“, „#3“ angehängt.
 */
function freieZeilen(texte: unknown, ids: unknown): { frei: string[]; freieIds: string[] } {
  const frei: string[] = [];
  const freieIds: string[] = [];
  const liste = Array.isArray(texte) ? texte : [];
  const kennungen = Array.isArray(ids) ? ids : [];
  liste.forEach((text, stelle) => {
    if (typeof text !== 'string' || !text.trim()) {
      return;
    }
    const sauber = text.trim();
    const gegeben = kennungen[stelle];
    let id = typeof gegeben === 'string' && gegeben.trim() ? gegeben.trim() : `${frei.length}:${sauber}`;
    if (freieIds.includes(id)) {
      let nummer = 2;
      while (freieIds.includes(`${id}#${nummer}`)) {
        nummer += 1;
      }
      id = `${id}#${nummer}`;
    }
    frei.push(sauber);
    freieIds.push(id);
  });
  return { frei, freieIds };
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
