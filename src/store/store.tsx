import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
} from 'react';

import { StyleSheet, View } from 'react-native';

import { Basis } from '@/constants/theme';
import { alsKarte, MITGELIEFERTE_REZEPTE, MITGELIEFERTE_ZUTATEN, type Rezept } from '@/lib/rezepte';
import type { Zutat } from '@/lib/katalog';
import { reduziere, STARTZUSTAND, type Aktion, type Zustand } from '@/lib/zustand';

import { Ladefehler } from '@/components/ladefehler';
import { SpeicherfehlerHier } from '@/components/speicherfehler';

import { ladeZustand, sichereRohdaten, speichereZustand, type Ladefehlergrund } from './speicher';

type Inhalt = {
  zustand: Zustand;
  aktion: Dispatch<Aktion>;
  geladen: boolean;
};

const Kontext = createContext<Inhalt | null>(null);

type Speicherstand = { ungesichert: boolean; erneutSpeichern: () => void };
const SpeicherKontext = createContext<Speicherstand>({ ungesichert: false, erneutSpeichern: () => undefined });

export function ZustandsAnbieter({ children }: { children: ReactNode }) {
  const [zustand, aktion] = useReducer(reduziere, STARTZUSTAND);
  const [geladen, setGeladen] = useState(false);
  const [ladefehler, setLadefehler] = useState<Ladefehlergrund | null>(null);
  const [sicherungFehlt, setSicherungFehlt] = useState(false);
  /** Läuft die Sicherung vor „Leer beginnen“, sind die Knöpfe gesperrt. Sonst könnten sich Laden und Leeren überholen. */
  const [sichertGerade, setSichertGerade] = useState(false);
  const beschaeftigt = useRef(false);
  const [versuch, setVersuch] = useState(0);

  useEffect(() => {
    let aktiv = true;
    ladeZustand().then((ergebnis) => {
      if (!aktiv) {
        return;
      }
      if (ergebnis.art === 'fehler') {
        // Nicht speichern: Sonst würde der leere Startzustand die gespeicherten Daten ersetzen.
        setLadefehler(ergebnis.grund);
        return;
      }
      aktion({ typ: 'geladen', zustand: ergebnis.zustand });
      setLadefehler(null);
      setGeladen(true);
    });
    return () => {
      aktiv = false;
    };
  }, [versuch]);

  const [ungesichert, setUngesichert] = useState(false);
  const [speicherversuch, setSpeicherversuch] = useState(0);
  const schreibnummer = useRef(0);

  useEffect(() => {
    if (!geladen) {
      return;
    }
    // Nur das Ergebnis des jüngsten Schreibvorgangs zählt.
    const nummer = ++schreibnummer.current;
    speichereZustand(zustand).then((gesichert) => {
      if (nummer === schreibnummer.current) {
        setUngesichert(!gesichert);
      }
    });
  }, [zustand, geladen, speicherversuch]);
  const erneutSpeichern = useCallback(() => setSpeicherversuch((n) => n + 1), []);

  const neuLaden = useCallback(() => {
    if (beschaeftigt.current) {
      return;
    }
    setLadefehler(null);
    setSicherungFehlt(false);
    setVersuch((n) => n + 1);
  }, []);
  /**
   * Nur auf ausdrücklichen Wunsch: beginnt leer und überschreibt beim nächsten Speichern die alten Daten.
   * Vorher werden die Rohdaten gesichert. Geht das nicht, fragt der Ladefehler-Bildschirm noch einmal.
   */
  const leerBeginnen = useCallback(async (ohneSicherung: boolean) => {
    if (beschaeftigt.current) {
      return;
    }
    if (!ohneSicherung) {
      beschaeftigt.current = true;
      setSichertGerade(true);
      const gesichert = await sichereRohdaten();
      beschaeftigt.current = false;
      setSichertGerade(false);
      if (!gesichert) {
        setSicherungFehlt(true);
        return;
      }
    }
    aktion({ typ: 'geladen', zustand: STARTZUSTAND });
    setLadefehler(null);
    setSicherungFehlt(false);
    setGeladen(true);
  }, []);

  const inhalt = useMemo(() => ({ zustand, aktion, geladen }), [zustand, geladen]);
  const speicherstand = useMemo(() => ({ ungesichert, erneutSpeichern }), [ungesichert, erneutSpeichern]);
  if (ladefehler) {
    return (
      <Ladefehler
        grund={ladefehler}
        sicherungFehlt={sicherungFehlt}
        gesperrt={sichertGerade}
        onNeuLaden={neuLaden}
        onLeerBeginnen={() => void leerBeginnen(false)}
        onLeerOhneSicherung={() => void leerBeginnen(true)}
      />
    );
  }
  if (!geladen) {
    // Kein Bildschirm arbeitet mit dem leeren Startzustand, solange die gespeicherten Daten noch laden.
    // Sonst könnte ein Formular leer starten und beim Speichern ein vorhandenes Rezept ersetzen.
    return <View style={styles.leer} />;
  }
  return (
    <Kontext.Provider value={inhalt}>
      <SpeicherKontext.Provider value={speicherstand}>
        {/* Über der App. Modals und Blätter zeigen dieselbe Warnung selbst, weil sie diese verdecken. */}
        <SpeicherfehlerHier />
        {children}
      </SpeicherKontext.Provider>
    </Kontext.Provider>
  );
}

const styles = StyleSheet.create({
  leer: { flex: 1, backgroundColor: Basis.hintergrund },
});

/** Ob der letzte Stand gesichert ist, und der Knopf für einen neuen Versuch (S8-2). */
export function useSpeicherstand(): Speicherstand {
  return useContext(SpeicherKontext);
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
