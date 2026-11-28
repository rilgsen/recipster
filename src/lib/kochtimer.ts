import { storniereMitteilung } from './mitteilungen';
import { entwerteStarts } from './timer';
import type { Kochtimer } from './zustand';

/**
 * Räumt die Timer eines Rezepts auf, wenn es fertig gekocht, geändert oder gelöscht ist:
 * Mitteilungen laufender Timer werden storniert, und ein Start, dessen Mitteilung gerade
 * noch geplant wird, legt danach keinen Timer mehr an. Die Timer selbst entfernt der Zustand.
 */
export function beendeTimerVon(rezeptId: string, timer: readonly Kochtimer[]): void {
  entwerteStarts(rezeptId);
  for (const eintrag of timer) {
    if (eintrag.rezeptId === rezeptId) {
      storniereMitteilung(eintrag.mitteilungId);
    }
  }
}
