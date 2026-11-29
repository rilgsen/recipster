import AsyncStorage from '@react-native-async-storage/async-storage';

import { ausGespeichertem, pruefeGrundform, zumSpeichern, type Grundformfehler, type Zustand } from '@/lib/zustand';

/** Einzige Stelle, die weiß, wie der Zustand gespeichert wird (docs/entscheidungen/0002). */
const SCHLUESSEL = 'recipster.zustand.v1';
/**
 * Kopien der Rohdaten vor einem Überschreiben, das kein gewöhnliches Speichern ist. Zwei getrennte Schlüssel,
 * damit ein späteres Heilen nie die Kopie überschreibt, die vor „Leer beginnen“ entstand.
 * Je Schlüssel gibt es nur die jüngste Kopie.
 */
export const SICHERUNG = 'recipster.zustand.v1.sicherung';
export const SICHERUNG_LEER = 'recipster.zustand.v1.sicherung-leer';

/**
 * Warum nicht geladen werden konnte (docs/spec.md §2, „Laden“):
 * „lesen“, wenn der Speicher den Text nicht liefert, „format“ und „neuer“ aus `pruefeGrundform`.
 */
export type Ladefehlergrund = 'lesen' | Grundformfehler;

/**
 * Ergebnis des Laden. Ein fehlender Datensatz ist kein Fehler: Dann beginnt die App leer.
 * Bei einem Fehler darf nichts überschrieben werden, bis der Nutzer gewählt hat.
 */
export type Ladeergebnis = { art: 'ok'; zustand: Zustand } | { art: 'fehler'; grund: Ladefehlergrund };

export async function ladeZustand(): Promise<Ladeergebnis> {
  let text: string | null;
  try {
    text = await AsyncStorage.getItem(SCHLUESSEL);
  } catch {
    return { art: 'fehler', grund: 'lesen' };
  }
  if (text === null) {
    return { art: 'ok', zustand: ausGespeichertem(null) };
  }
  try {
    const roh: unknown = JSON.parse(text);
    const grund = pruefeGrundform(roh);
    if (grund) {
      return { art: 'fehler', grund };
    }
    const zustand = ausGespeichertem(roh);
    if (!gleich(roh, JSON.parse(JSON.stringify(zumSpeichern(zustand))))) {
      // Das Laden hat etwas verworfen oder umgewandelt. Der Speichereffekt schreibt gleich den neuen Stand,
      // deshalb vorher die Rohdaten sichern. Scheitert das, wird trotzdem geladen: Verworfen wurden nur
      // Einträge, mit denen die App ohnehin nicht arbeiten kann.
      await sichere(SICHERUNG, text);
    }
    return { art: 'ok', zustand };
  } catch {
    // Unlesbarer Text oder ein unerwarteter Fehler beim Prüfen: nie mit leeren Daten weitermachen.
    return { art: 'fehler', grund: 'format' };
  }
}

/** Sichert die gerade gespeicherten Rohdaten vor „Leer beginnen“. Liefert false, wenn das nicht ging. */
export async function sichereRohdaten(): Promise<boolean> {
  try {
    const text = await AsyncStorage.getItem(SCHLUESSEL);
    return text === null ? true : await sichere(SICHERUNG_LEER, text);
  } catch {
    return false;
  }
}

async function sichere(schluessel: string, text: string): Promise<boolean> {
  try {
    await AsyncStorage.setItem(schluessel, text);
    return true;
  } catch {
    return false;
  }
}

/** Vergleicht zwei JSON-Werte ohne Rücksicht auf die Reihenfolge der Schlüssel. */
function gleich(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return false;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }
  const schluesselA = Object.keys(a);
  const schluesselB = Object.keys(b);
  return (
    schluesselA.length === schluesselB.length &&
    schluesselA.every((k) => Object.prototype.hasOwnProperty.call(b, k) && gleich((a as never)[k], (b as never)[k]))
  );
}

/** Liefert false, wenn das Speichern gescheitert ist, zum Beispiel bei vollem Gerät. Der Store zeigt das an. */
export async function speichereZustand(zustand: Zustand): Promise<boolean> {
  try {
    await AsyncStorage.setItem(SCHLUESSEL, JSON.stringify(zumSpeichern(zustand)));
    return true;
  } catch {
    return false;
  }
}
