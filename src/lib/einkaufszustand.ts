import type { Tag } from './datum';
import {
  einkaufsstand,
  freieZeilenIds,
  zaehlerSchluessel,
  ZAEHLER_TEXT,
  ZAEHLER_ZUTAT,
  type Einkaufshaken,
  type Kaufzaehler,
} from './einkauf';
import type { Basiseinheit, Zutat } from './katalog';
import type { Rezept } from './rezepte';
import type { Planeintrag, Zustand } from './zustand';

/**
 * Einkaufsteil der Nutzerdaten: Prüfen beim Laden, Umwandeln alter Stände und die Änderungen,
 * die der Reducer an Haken, Kaufzähler und freien Zeilen vornimmt. Die Rechnung selbst steht in
 * einkauf.ts (`einkaufsstand`).
 */

/** Ab diesem Datenstand liegen Haken in `einkaufHaken` und freie Haken am Planeintrag. */
export const DATENSTAND_EINKAUF = 3;

const BASISEINHEITEN: readonly Basiseinheit[] = ['g', 'ml', 'Stück'];

/** Ein echter Kalendertag im Format JJJJ-MM-TT. 2026-02-30 fällt durch. */
function istKalendertag(wert: unknown): wert is Tag {
  if (typeof wert !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(wert)) {
    return false;
  }
  const [jahr, monat, tag] = wert.split('-').map(Number);
  const datum = new Date(jahr, monat - 1, tag);
  return datum.getFullYear() === jahr && datum.getMonth() === monat - 1 && datum.getDate() === tag;
}

function istObjekt(wert: unknown): wert is Record<string, unknown> {
  return Boolean(wert) && typeof wert === 'object' && !Array.isArray(wert);
}

/** Gemerkte Menge eines Hakens: null (ohne Menge) oder eine Zahl über null. Ein Haken über 0 g sagt nichts. */
function istMenge(wert: unknown): wert is number | null {
  return wert === null || (typeof wert === 'number' && Number.isFinite(wert) && wert > 0);
}

/** Prüft gespeicherte Haken einzeln. Kaputte fallen weg, der Rest bleibt. */
export function leseHaken(roh: unknown, ersatzBis: Tag | undefined): Record<string, Einkaufshaken> {
  const haken: Record<string, Einkaufshaken> = {};
  if (!istObjekt(roh)) {
    return haken;
  }
  for (const [zutatId, wert] of Object.entries(roh)) {
    if (!istObjekt(wert) || !istMenge(wert.menge)) {
      continue;
    }
    const bis = istKalendertag(wert.bis) ? wert.bis : ersatzBis;
    if (!bis) {
      continue;
    }
    const einheit = BASISEINHEITEN.find((e) => e === wert.einheit);
    haken[zutatId] = { menge: wert.menge, ...(einheit ? { einheit } : {}), bis };
  }
  return haken;
}

/**
 * Kaufzähler. Ab Datenstand 3 heißen die Schlüssel „zutat:<Kennung>“ oder „text:<Name>“.
 * Ältere Stände zählten nach dem Namen in Kleinbuchstaben, sie werden zu Texteinträgen.
 * Ein alter Texteintrag, der wie eine Katalogzutat heißt, wird bei der Anzeige mit ihr zusammengezählt.
 */
export function leseKaufzaehler(roh: unknown, datenstand: number): Kaufzaehler {
  const zaehler: Kaufzaehler = {};
  if (!istObjekt(roh)) {
    return zaehler;
  }
  for (const [schluessel, wert] of Object.entries(roh)) {
    if (!istObjekt(wert) || typeof wert.zahl !== 'number' || !Number.isFinite(wert.zahl) || wert.zahl <= 0) {
      continue;
    }
    const name = typeof wert.name === 'string' && wert.name.trim() ? wert.name.trim() : undefined;
    if (datenstand >= DATENSTAND_EINKAUF && schluessel.startsWith(ZAEHLER_ZUTAT) && schluessel.length > ZAEHLER_ZUTAT.length) {
      zaehler[schluessel] = { zahl: wert.zahl };
      continue;
    }
    if (!name || (datenstand >= DATENSTAND_EINKAUF && !schluessel.startsWith(ZAEHLER_TEXT))) {
      continue;
    }
    // Vor Datenstand 3 war der Schlüssel der Name in Kleinbuchstaben. Er wird zum Texteintrag.
    const neu = zaehlerSchluessel('text', name);
    zaehler[neu] = { name, zahl: (zaehler[neu]?.zahl ?? 0) + wert.zahl };
  }
  return zaehler;
}

/** Kennungen freier Zeilen an einem Planeintrag. */
export function leseZeilen(roh: unknown): string[] | undefined {
  if (!Array.isArray(roh)) {
    return undefined;
  }
  const zeilen = [...new Set(roh.filter((t): t is string => typeof t === 'string' && t.length > 0))];
  return zeilen.length > 0 ? zeilen : undefined;
}

/** Stand der freien Zeilen eines Planeintrags beim Laden: abgehakt und eingekauft getrennt, eingekauft gewinnt. */
export function freieZeilenStand(
  abgehakt: unknown,
  erledigt: unknown
): { freiAbgehakt?: string[]; freiErledigt?: string[] } {
  const freiErledigt = leseZeilen(erledigt);
  const freiAbgehakt = leseZeilen(Array.isArray(abgehakt) ? abgehakt.filter((z) => !freiErledigt?.includes(z)) : abgehakt);
  return { ...(freiAbgehakt ? { freiAbgehakt } : {}), ...(freiErledigt ? { freiErledigt } : {}) };
}

/**
 * Umwandlung von Datenstand 2 auf 3. Bis Datenstand 2 lagen alle Haken in `einkaufAbgehakt`
 * (Zutat → Menge, freie Zeile „frei:<Planeintrag>:<Zeile>“ → null) und das Ende des Zeitraums in
 * `einkaufHakenBis`. Jetzt hat jeder Haken an einer Katalogzutat sein Ende selbst, und Haken an
 * freien Zeilen stehen am Planeintrag. Alte Haken ohne gültiges Ende gelten bis `heute`. Weil die
 * Liste immer mindestens bis zum Ende des gewählten Zeitraums rechnet, verkürzt das nichts.
 */
export function wandleEinkaufUm(
  zustand: Zustand,
  alt: { einkaufAbgehakt?: unknown; einkaufHakenBis?: unknown },
  heute: Tag
): Zustand {
  if (zustand.datenstand >= DATENSTAND_EINKAUF) {
    return zustand;
  }
  const abgehakt = istObjekt(alt.einkaufAbgehakt) ? alt.einkaufAbgehakt : {};
  const bisNach = istObjekt(alt.einkaufHakenBis) ? alt.einkaufHakenBis : {};
  const einkaufHaken: Record<string, Einkaufshaken> = {};
  const freiAbgehakt = new Map<string, string[]>();
  for (const [schluessel, menge] of Object.entries(abgehakt)) {
    if (!istMenge(menge)) {
      continue;
    }
    if (schluessel.startsWith('frei:')) {
      const eintrag = zustand.plan.find((e) => schluessel.startsWith(`frei:${e.id}:`));
      if (eintrag) {
        const zeile = schluessel.slice(`frei:${eintrag.id}:`.length);
        freiAbgehakt.set(eintrag.id, [...(freiAbgehakt.get(eintrag.id) ?? []), zeile]);
      }
      continue;
    }
    const bis = bisNach[schluessel];
    einkaufHaken[schluessel] = { menge, bis: istKalendertag(bis) ? bis : heute };
  }
  return {
    ...zustand,
    einkaufHaken,
    plan: zustand.plan.map((e) => {
      const zeilen = freiAbgehakt.get(e.id);
      if (!zeilen) {
        return e;
      }
      const neu = [...new Set([...(e.freiAbgehakt ?? []), ...zeilen])].filter((z) => !e.freiErledigt?.includes(z));
      return neu.length > 0 ? { ...e, freiAbgehakt: neu } : e;
    }),
    datenstand: DATENSTAND_EINKAUF,
  };
}

/** Haken setzen oder entfernen (Regel E4). */
export function hakeAb(
  zustand: Zustand,
  aktion: { zutatId: string; aktiv: boolean; menge: number | null; einheit?: Basiseinheit; bis: Tag }
): Zustand {
  const einkaufHaken = { ...zustand.einkaufHaken };
  if (aktion.aktiv) {
    const bisher = einkaufHaken[aktion.zutatId]?.bis;
    einkaufHaken[aktion.zutatId] = {
      menge: aktion.menge,
      ...(aktion.einheit ? { einheit: aktion.einheit } : {}),
      // Ein Haken reicht nie weniger weit als vorher. Die Menge gilt für den angezeigten Zeitraum.
      bis: bisher && bisher > aktion.bis ? bisher : aktion.bis,
    };
  } else {
    delete einkaufHaken[aktion.zutatId];
  }
  return { ...zustand, einkaufHaken };
}

/** Haken an einer freien Zeile eines Planeintrags setzen oder entfernen (Regel E7). */
export function hakeFreieZeile(zustand: Zustand, aktion: { planId: string; zeile: string; aktiv: boolean }): Zustand {
  return {
    ...zustand,
    plan: zustand.plan.map((e) => {
      if (e.id !== aktion.planId) {
        return e;
      }
      const ohne = (e.freiAbgehakt ?? []).filter((z) => z !== aktion.zeile);
      const freiAbgehakt = aktion.aktiv ? [...ohne, aktion.zeile] : ohne;
      const { freiAbgehakt: _alt, ...rest } = e;
      void _alt;
      return freiAbgehakt.length > 0 ? { ...rest, freiAbgehakt } : rest;
    }),
  };
}

/**
 * Wer in „Vorrat prüfen“ angibt, eine Zutat zu haben, entscheidet über den Vorrat, nicht über einen
 * Kauf (Regel E3). Ein Haken an dieser Zutat, auch ein Teilhaken, ist damit erledigt und wird entfernt.
 * Sonst stünde er unsichtbar weiter und würde beim Abschluss als Kauf von heute gebucht.
 */
export function vorratGesetzt(zustand: Zustand, zutatId: string, vorhanden: boolean): Zustand {
  if (!vorhanden || !(zutatId in zustand.einkaufHaken)) {
    return zustand;
  }
  const einkaufHaken = { ...zustand.einkaufHaken };
  delete einkaufHaken[zutatId];
  return { ...zustand, einkaufHaken };
}

/**
 * „Einkauf abschließen“ (Regel E5). Was gebucht wird, leitet der Reducer selbst aus dem aktuellen
 * Zustand ab, mit derselben Rechnung wie der Bildschirm. Ein zweiter, gleicher Aufruf findet keine
 * Haken mehr und bucht nichts.
 *
 * `heute` und `bis` sind der Zeitraum der Liste, die der Nutzer sah. `kaufdatum` ist der Tag des
 * Tippens, frisch bestimmt, damit ein Abschluss kurz nach Mitternacht das richtige Datum bekommt.
 */
export function schliesseEinkaufAb(
  zustand: Zustand,
  aktion: {
    heute: Tag;
    bis: Tag;
    kaufdatum: Tag;
    rezeptNach: ReadonlyMap<string, Rezept>;
    katalog: ReadonlyMap<string, Zutat>;
  },
  eigenPraefix: string
): Zustand {
  // Eigene Rezepte gelten so, wie sie jetzt im Zustand stehen, nicht wie beim letzten Zeichnen.
  const rezeptNach = new Map<string, Rezept>();
  for (const [id, rezept] of aktion.rezeptNach) {
    if (!id.startsWith(eigenPraefix)) {
      rezeptNach.set(id, rezept);
    }
  }
  for (const rezept of zustand.eigeneRezepte) {
    rezeptNach.set(rezept.id, rezept);
  }
  const stand = einkaufsstand({
    plan: zustand.plan,
    rezeptNach,
    katalog: aktion.katalog,
    vorrat: zustand.vorrat,
    von: aktion.heute,
    bis: aktion.bis,
    haken: zustand.einkaufHaken,
    hand: zustand.einkaufHand,
  });
  if (!stand.abschliessbar) {
    return zustand;
  }
  const { gekauft, freiGekauft, hand, behalten } = stand.abschluss;

  const vorrat = { ...zustand.vorrat };
  const kaufzaehler = { ...zustand.kaufzaehler };
  const zaehle = (schluessel: string, name?: string) => {
    kaufzaehler[schluessel] = { ...(name ? { name } : {}), zahl: (kaufzaehler[schluessel]?.zahl ?? 0) + 1 };
  };
  for (const zutatId of gekauft) {
    vorrat[zutatId] = { vorhanden: true, gekauftAm: aktion.kaufdatum };
    zaehle(zaehlerSchluessel('zutat', zutatId));
  }
  for (const eintrag of hand) {
    zaehle(zaehlerSchluessel('text', eintrag.text), eintrag.text.trim());
  }
  for (const zeile of freiGekauft) {
    zaehle(zaehlerSchluessel('text', zeile.text), zeile.text.trim());
  }

  const einkaufHaken: Record<string, Einkaufshaken> = {};
  for (const { zutatId } of behalten) {
    einkaufHaken[zutatId] = zustand.einkaufHaken[zutatId];
  }
  const handIds = new Set(hand.map((e) => e.id));

  return {
    ...zustand,
    plan: zustand.plan.map((e) => {
      const erledigt = freiGekauft.filter((f) => f.planId === e.id).map((f) => f.zeile);
      if (erledigt.length === 0 && !e.freiAbgehakt) {
        return e;
      }
      // Was abgehakt war und gebucht wurde, gilt als eingekauft. Verwaiste Haken (Zeile gibt es nicht mehr) verfallen.
      const { freiAbgehakt: _alt, ...rest } = e;
      void _alt;
      return erledigt.length === 0 ? rest : { ...rest, freiErledigt: [...new Set([...(e.freiErledigt ?? []), ...erledigt])] };
    }),
    vorrat,
    kaufzaehler,
    einkaufHaken,
    einkaufHand: zustand.einkaufHand.filter((e) => !handIds.has(e.id)),
  };
}

/**
 * Nach dem Ändern oder Löschen eines eigenen Rezepts (Regel E7): Der Kaufstatus freier Zeilen hängt
 * an ihrer Kennung. Gibt es die Kennung nicht mehr, oder hat sich der Text der Zeile unter derselben
 * Kennung geändert, ist es ein anderer Einkauf: Haken und „eingekauft“ fallen für diese Zeile weg.
 * Alle anderen Zeilen behalten ihren Stand, auch wenn sie im Rezept an eine andere Stelle rücken.
 * `neu` fehlt beim Löschen: Dann verfallen alle freien Haken der Planeinträge dieses Rezepts, die
 * Planeinträge selbst bleiben als „nicht mehr verfügbar“ stehen.
 */
export function freieZeilenNachAenderung(
  plan: readonly Planeintrag[],
  rezeptId: string,
  alt: Rezept | undefined,
  neu: Rezept | undefined
): Planeintrag[] {
  const textAlt = new Map<string, string>();
  if (alt) {
    const ids = freieZeilenIds(alt);
    (alt.freie_zutaten ?? []).forEach((text, index) => textAlt.set(ids[index], text));
  }
  const gueltig = new Set<string>();
  if (neu) {
    const ids = freieZeilenIds(neu);
    (neu.freie_zutaten ?? []).forEach((text, index) => {
      const vorher = textAlt.get(ids[index]);
      if (vorher === undefined || vorher === text) {
        gueltig.add(ids[index]);
      }
    });
  }
  const behalte = (zeilen: string[] | undefined) => {
    const rest = (zeilen ?? []).filter((z) => gueltig.has(z));
    return rest.length > 0 ? rest : undefined;
  };
  return plan.map((e) => {
    if (e.rezeptId !== rezeptId || (!e.freiAbgehakt && !e.freiErledigt)) {
      return e;
    }
    const { freiAbgehakt: _a, freiErledigt: _e, ...rest } = e;
    void _a;
    void _e;
    const freiAbgehakt = behalte(e.freiAbgehakt);
    const freiErledigt = behalte(e.freiErledigt);
    return { ...rest, ...(freiAbgehakt ? { freiAbgehakt } : {}), ...(freiErledigt ? { freiErledigt } : {}) };
  });
}
