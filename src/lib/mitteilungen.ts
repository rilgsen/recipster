import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/**
 * Lokale Mitteilungen für Kochtimer (Regel K3). Alles ist so gebaut, dass ein Fehler
 * oder eine Ablehnung den Timer in der App nicht verhindert.
 *
 * Jede Mitteilung trägt die Kennung ihres Timers. Die App plant Mitteilungen nur für Timer.
 * Welche Mitteilungen beim System liegen sollen, entscheidet allein der gespeicherte Zustand;
 * den Abgleich macht src/components/timerabgleich.tsx.
 */

export type Erlaubnis = 'ja' | 'nein' | 'nichtVerfuegbar';

const VERFUEGBAR = Platform.OS === 'ios' || Platform.OS === 'android';

export function richteMitteilungenEin(): void {
  if (!VERFUEGBAR) {
    return;
  }
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Fragt beim ersten Mal nach der Erlaubnis. Nur im Kochmodus. null heißt: Das Lesen ist
 * gescheitert, der Stand ist unbekannt. Das ist keine Vorschau ohne Mitteilungen.
 */
export async function holeErlaubnis(): Promise<Erlaubnis | null> {
  if (!VERFUEGBAR) {
    return 'nichtVerfuegbar';
  }
  try {
    const stand = await Notifications.getPermissionsAsync();
    if (stand.granted) {
      return 'ja';
    }
    if (!stand.canAskAgain) {
      return 'nein';
    }
    const antwort = await Notifications.requestPermissionsAsync();
    return antwort.granted ? 'ja' : 'nein';
  } catch {
    return null;
  }
}

/**
 * Liest die Erlaubnis, ohne zu fragen. null heißt: unbekannt, weil das Lesen gescheitert ist.
 * Der Abgleich ändert dann nichts.
 */
export async function leseErlaubnis(): Promise<Erlaubnis | null> {
  if (!VERFUEGBAR) {
    return 'nichtVerfuegbar';
  }
  try {
    const stand = await Notifications.getPermissionsAsync();
    return stand.granted ? 'ja' : 'nein';
  } catch {
    return null;
  }
}

/**
 * Plant eine Mitteilung mit Ton zur Endzeit unter der Kennung des Timers. Eine zweite Planung
 * mit derselben Kennung ersetzt die erste, deshalb ist Wiederholen unschädlich.
 * Liefert false, wenn die Planung gescheitert ist.
 */
export async function planeMitteilung(kennung: string, titel: string, text: string, endeMs: number): Promise<boolean> {
  if (!VERFUEGBAR) {
    return false;
  }
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: kennung,
      content: { title: titel, body: text, sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(endeMs) },
    });
    return true;
  } catch {
    return false;
  }
}

/** Storniert eine geplante Mitteilung. Liefert false, wenn das gescheitert ist; der nächste Abgleich versucht es erneut. */
export async function storniereMitteilung(kennung: string): Promise<boolean> {
  if (!VERFUEGBAR) {
    return true;
  }
  try {
    await Notifications.cancelScheduledNotificationAsync(kennung);
    return true;
  } catch {
    return false;
  }
}

/** Kennungen aller Mitteilungen, die beim System noch ausstehen. null, wenn das Lesen gescheitert ist. */
export async function ausstehendeMitteilungen(): Promise<string[] | null> {
  if (!VERFUEGBAR) {
    return [];
  }
  try {
    const liste = await Notifications.getAllScheduledNotificationsAsync();
    return liste.map((eintrag) => eintrag.identifier);
  } catch {
    return null;
  }
}
