import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Abstand, Basis, Radius, Schrift } from '@/constants/theme';
import { de } from '@/i18n/de';
import { useSpeicherstand } from '@/store/store';

type Props = {
  onErneut: () => void;
  /** In einem Blatt oder Modal: ohne Abstand für die Statusleiste. */
  eingebettet?: boolean;
};

/**
 * Die Warnung für die Stelle, an der sie steht: über der App, in jedem Modal und in jedem Blatt.
 * Ein Modal deckt die Warnung über der App ab, deshalb braucht jedes seine eigene (S8-2).
 */
export function SpeicherfehlerHier({ eingebettet }: { eingebettet?: boolean }) {
  const { ungesichert, erneutSpeichern } = useSpeicherstand();
  return ungesichert ? <Speicherfehler onErneut={erneutSpeichern} eingebettet={eingebettet} /> : null;
}

/**
 * Steht über der App, solange der letzte Stand nicht gespeichert werden konnte.
 * Die App läuft weiter, aber was seitdem geändert wurde, wäre nach einem Neustart weg.
 */
export function Speicherfehler({ onErneut, eingebettet }: Props) {
  const rand = useSafeAreaInsets();
  return (
    <View
      style={[styles.leiste, { paddingTop: (eingebettet ? 0 : rand.top) + Abstand.s }]}
      accessibilityRole="alert">
      <View style={styles.text}>
        <Text style={styles.titel}>{de.speicherfehler.titel}</Text>
        <Text style={styles.hinweis}>{de.speicherfehler.text}</Text>
      </View>
      <Pressable onPress={onErneut} accessibilityRole="button" hitSlop={8} style={styles.knopf}>
        <Text style={styles.knopfText}>{de.speicherfehler.erneut}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  leiste: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Abstand.m,
    paddingHorizontal: Abstand.l,
    paddingBottom: Abstand.s,
    backgroundColor: Basis.warnung,
  },
  text: {
    // Bei großer Schrift rutscht der Knopf unter den Text, statt ihn zusammenzudrücken (S8-1).
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 180,
  },
  titel: {
    fontFamily: Schrift.textFett,
    fontSize: 15,
    lineHeight: 20,
    color: '#FFFFFF',
  },
  hinweis: {
    fontFamily: Schrift.text,
    fontSize: 13,
    lineHeight: 18,
    color: '#FFFFFF',
  },
  knopf: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Abstand.m,
    borderRadius: Radius.knopf,
    backgroundColor: '#FFFFFF',
  },
  knopfText: {
    fontFamily: Schrift.textFett,
    fontSize: 15,
    color: Basis.warnung,
  },
});
