import { useEffect, useState, type Dispatch } from 'react';
import { AppState } from 'react-native';

import { de } from '@/i18n/de';
import { mitGrenze, planeAbgleich } from '@/lib/kochtimer';
import { ausstehendeMitteilungen, leseErlaubnis, planeMitteilung, storniereMitteilung } from '@/lib/mitteilungen';
import type { Rezept } from '@/lib/rezepte';
import type { Aktion, Kochtimer } from '@/lib/zustand';
import { useDaten, useStore } from '@/store/store';

type Stand = { timer: readonly Kochtimer[]; rezeptNach: ReadonlyMap<string, Rezept> };

/**
 * Führt Abgleiche nacheinander aus, nie zwei gleichzeitig. Kommt ein Anlass während eines Laufs,
 * folgt danach ein weiterer Lauf mit dem dann neuesten Stand.
 */
class Abgleicher {
  private stand: Stand = { timer: [], rezeptNach: new Map() };
  private laeuft = false;
  private nochmal = false;

  constructor(private readonly aktion: Dispatch<Aktion>) {}

  /** Neuester Stand aus dem Zustand. Ein laufender Abgleich liest ihn nach jedem Warten neu. */
  setzeStand(stand: Stand): void {
    this.stand = stand;
  }

  async anstossen(): Promise<void> {
    if (this.laeuft) {
      this.nochmal = true;
      return;
    }
    this.laeuft = true;
    try {
      do {
        this.nochmal = false;
        await this.einLauf();
      } while (this.nochmal);
    } finally {
      this.laeuft = false;
    }
  }

  private async einLauf(): Promise<void> {
    try {
      const [ausstehend, erlaubnis] = await Promise.all([
        mitGrenze(ausstehendeMitteilungen(), null),
        mitGrenze(leseErlaubnis(), null),
      ]);
      if (ausstehend === null) {
        // Ohne die Liste des Systems lässt sich nichts sicher entscheiden. Der nächste Anlass versucht es neu.
        return;
      }
      const plan = planeAbgleich(this.stand.timer, ausstehend, erlaubnis, Date.now());
      for (const kennung of plan.stornieren) {
        // Scheitert es, steht die Mitteilung beim nächsten Lauf wieder in der Liste.
        await mitGrenze(storniereMitteilung(kennung), false);
      }
      for (const { id, mitteilung } of plan.stand) {
        this.aktion({ typ: 'timerMitteilung', id, mitteilung });
      }
      for (const timer of plan.planen) {
        const titel = this.stand.rezeptNach.get(timer.rezeptId)?.titel ?? '';
        // Kommt die Planung zu spät doch noch durch, steht der Timer auf „keine“, und der nächste Lauf storniert sie.
        const geplant = await mitGrenze(
          planeMitteilung(timer.id, de.kochen.mitteilungTitel(titel), de.kochen.mitteilungText(timer.schritt + 1), timer.endeMs),
          false
        );
        if (!this.stand.timer.some((t) => t.id === timer.id && t.mitteilung !== 'keine')) {
          // Während der Planung ist der Timer geendet (fertig gekocht, beendet, Rezept geändert).
          // Steht das Ende erst im Zustand und noch nicht hier, fängt es der Lauf ab, den diese Änderung anstößt.
          await mitGrenze(storniereMitteilung(timer.id), false);
          continue;
        }
        this.aktion({ typ: 'timerMitteilung', id: timer.id, mitteilung: geplant ? 'geplant' : 'keine' });
      }
    } catch {
      // Ein Fehler beim System hält die App nicht an. Der nächste Anlass gleicht erneut ab.
    }
  }
}

/**
 * Hält die Mitteilungen beim System im Einklang mit den gespeicherten Timern (Regeln K2 und K3).
 * Läuft nach dem Laden, nach jeder Änderung an den Timern und bei jeder Rückkehr in die App.
 * Zeigt nichts an.
 */
export function Timerabgleich() {
  const { zustand, aktion } = useStore();
  const { rezeptNach } = useDaten();
  const aktiv = Boolean(zustand.gesehen.start);
  const [abgleicher] = useState(() => new Abgleicher(aktion));

  useEffect(() => {
    abgleicher.setzeStand({ timer: zustand.timer, rezeptNach });
    if (aktiv) {
      abgleicher.anstossen();
    }
  }, [abgleicher, aktiv, zustand.timer, rezeptNach]);

  useEffect(() => {
    if (!aktiv) {
      return;
    }
    const abo = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        abgleicher.anstossen();
      }
    });
    return () => abo.remove();
  }, [abgleicher, aktiv]);

  return null;
}
