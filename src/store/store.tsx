import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
  type Dispatch,
  type ReactNode,
} from 'react';

import { alsKarte, MITGELIEFERTE_REZEPTE, MITGELIEFERTE_ZUTATEN, type Rezept } from '@/lib/rezepte';
import type { Zutat } from '@/lib/katalog';
import { reduziere, STARTZUSTAND, type Aktion, type Zustand } from '@/lib/zustand';

import { Ladefehler } from '@/components/ladefehler';

import { ladeZustand, speichereZustand } from './speicher';

type Inhalt = {
  zustand: Zustand;
  aktion: Dispatch<Aktion>;
  geladen: boolean;
};

const Kontext = createContext<Inhalt | null>(null);

export function ZustandsAnbieter({ children }: { children: ReactNode }) {
  const [zustand, aktion] = useReducer(reduziere, STARTZUSTAND);
  const [geladen, setGeladen] = useState(false);
  const [ladefehler, setLadefehler] = useState(false);
  const [versuch, setVersuch] = useState(0);

  useEffect(() => {
    let aktiv = true;
    ladeZustand().then((ergebnis) => {
      if (!aktiv) {
        return;
      }
      if (ergebnis.art === 'fehler') {
        // Nicht speichern: Sonst würde der leere Startzustand die gespeicherten Daten ersetzen.
        setLadefehler(true);
        return;
      }
      aktion({ typ: 'geladen', zustand: ergebnis.zustand });
      setLadefehler(false);
      setGeladen(true);
    });
    return () => {
      aktiv = false;
    };
  }, [versuch]);

  useEffect(() => {
    if (geladen) {
      speichereZustand(zustand);
    }
  }, [zustand, geladen]);

  const neuLaden = useCallback(() => {
    setLadefehler(false);
    setVersuch((n) => n + 1);
  }, []);
  /** Nur auf ausdrücklichen Wunsch: beginnt leer und überschreibt beim nächsten Speichern die alten Daten. */
  const leerBeginnen = useCallback(() => {
    aktion({ typ: 'geladen', zustand: STARTZUSTAND });
    setLadefehler(false);
    setGeladen(true);
  }, []);

  const inhalt = useMemo(() => ({ zustand, aktion, geladen }), [zustand, geladen]);
  if (ladefehler) {
    return <Ladefehler onNeuLaden={neuLaden} onLeerBeginnen={leerBeginnen} />;
  }
  return <Kontext.Provider value={inhalt}>{children}</Kontext.Provider>;
}

export function useStore(): Inhalt {
  const inhalt = useContext(Kontext);
  if (!inhalt) {
    throw new Error('useStore braucht den ZustandsAnbieter');
  }
  return inhalt;
}

/** Mitgelieferte Daten als Nachschlagetabellen. */
export function useDaten(): {
  rezepte: readonly Rezept[];
  rezeptNach: ReadonlyMap<string, Rezept>;
  katalog: ReadonlyMap<string, Zutat>;
  zutaten: readonly Zutat[];
} {
  const { zustand } = useStore();
  const eigene = zustand.eigeneRezepte;
  return useMemo(() => {
    if (eigene.length === 0) {
      return DATEN;
    }
    const rezepte = [...eigene, ...MITGELIEFERTE_REZEPTE];
    return { ...DATEN, rezepte, rezeptNach: alsKarte(rezepte) };
  }, [eigene]);
}

const DATEN = {
  rezepte: MITGELIEFERTE_REZEPTE,
  rezeptNach: alsKarte(MITGELIEFERTE_REZEPTE),
  katalog: alsKarte(MITGELIEFERTE_ZUTATEN),
  zutaten: MITGELIEFERTE_ZUTATEN,
};
