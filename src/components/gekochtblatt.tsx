import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Blatt } from '@/components/blatt';
import { Chip, Knopf } from '@/components/bausteine';
import { Abstand, Basis, Schrift } from '@/constants/theme';
import { useHeute } from '@/hooks/use-heute';
import { de } from '@/i18n/de';
import { beendeTimerVon } from '@/lib/kochtimer';
import { aufgebrauchtVorschlag } from '@/lib/vorrat';
import type { Planeintrag } from '@/lib/zustand';
import { useDaten, useStore } from '@/store/store';

type Props = {
  eintrag: Planeintrag | null;
  onSchliessen: () => void;
  onFertig?: () => void;
  /** true, wenn der Eintrag noch nicht im Plan steht und erst beim Bestätigen angelegt wird. */
  neu?: boolean;
};

/** Fragt nach dem Kochen, welche Zutaten aufgebraucht sind (Spec Abschnitt 3, Vorrat). */
export function Gekochtblatt({ eintrag, onSchliessen, onFertig, neu }: Props) {
  const heute = useHeute();
  const { rezeptNach, katalog } = useDaten();
  const { zustand, aktion } = useStore();
  const rezept = eintrag?.rezeptId ? rezeptNach.get(eintrag.rezeptId) : undefined;
  const vorschlag = rezept ? aufgebrauchtVorschlag(rezept, katalog) : [];
  const [geaendert, setGeaendert] = useState<Record<string, boolean>>({});

  const gewaehlt = (id: string, vorgewaehlt: boolean) => geaendert[id] ?? vorgewaehlt;

  return (
    <Blatt
      sichtbar={eintrag !== null}
      titel={de.gekocht.titel}
      onSchliessen={() => {
        setGeaendert({});
        onSchliessen();
      }}>
      <Text style={styles.hinweis}>{vorschlag.length > 0 ? de.gekocht.hinweis : de.gekocht.keineZutaten}</Text>
      <View style={styles.chips}>
        {vorschlag.map(({ zutat, vorgewaehlt }) => (
          <Chip
            key={zutat.id}
            titel={zutat.name}
            aktiv={gewaehlt(zutat.id, vorgewaehlt)}
            onPress={() => setGeaendert((alt) => ({ ...alt, [zutat.id]: !gewaehlt(zutat.id, vorgewaehlt) }))}
          />
        ))}
      </View>
      <Knopf
        titel={de.gekocht.bestaetigen}
        onPress={() => {
          if (eintrag) {
            if (neu) {
              aktion({ typ: 'planHinzu', eintrag });
            }
            if (eintrag.rezeptId) {
              // Gilt für jeden Weg zu „Fertig gekocht“: Heute, Woche und Kochmodus.
              beendeTimerVon(eintrag.rezeptId, zustand.timer);
            }
            aktion({
              typ: 'gekocht',
              planId: eintrag.id,
              heute,
              aufgebraucht: vorschlag.filter((v) => gewaehlt(v.zutat.id, v.vorgewaehlt)).map((v) => v.zutat.id),
            });
          }
          setGeaendert({});
          onSchliessen();
          onFertig?.();
        }}
      />
    </Blatt>
  );
}

const styles = StyleSheet.create({
  hinweis: {
    fontFamily: Schrift.text,
    fontSize: 15,
    lineHeight: 21,
    color: Basis.textGedaempft,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Abstand.s,
  },
});
