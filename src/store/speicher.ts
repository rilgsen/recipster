import AsyncStorage from '@react-native-async-storage/async-storage';

import { ausGespeichertem, type Zustand } from '@/lib/zustand';

/** Einzige Stelle, die weiß, wie der Zustand gespeichert wird (docs/entscheidungen/0002). */
const SCHLUESSEL = 'recipster.zustand.v1';

/**
 * Ergebnis des Ladens. Ein fehlender Datensatz ist kein Fehler: Dann beginnt die App leer.
 * Ein Lesefehler oder unlesbare Daten sind ein Fehler: Dann darf nichts überschrieben werden.
 */
export type Ladeergebnis = { art: 'ok'; zustand: Zustand } | { art: 'fehler' };

export async function ladeZustand(): Promise<Ladeergebnis> {
  try {
    const text = await AsyncStorage.getItem(SCHLUESSEL);
    if (text === null) {
      return { art: 'ok', zustand: ausGespeichertem(null) };
    }
    const roh: unknown = JSON.parse(text);
    if (!roh || typeof roh !== 'object') {
      return { art: 'fehler' };
    }
    return { art: 'ok', zustand: ausGespeichertem(roh) };
  } catch {
    return { art: 'fehler' };
  }
}

/** Liefert false, wenn das Speichern gescheitert ist, zum Beispiel bei vollem Gerät. Der Store zeigt das an. */
export async function speichereZustand(zustand: Zustand): Promise<boolean> {
  try {
    await AsyncStorage.setItem(SCHLUESSEL, JSON.stringify(zustand));
    return true;
  } catch {
    return false;
  }
}
