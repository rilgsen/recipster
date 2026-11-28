import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Abstand, Basis, Radius, Schrift } from '@/constants/theme';
import { de } from '@/i18n/de';

type Props = {
  onErneut: () => void;
};

/**
 * Steht über der App, solange der letzte Stand nicht gespeichert werden konnte.
 * Die App läuft weiter, aber was seitdem geändert wurde, wäre nach einem Neustart weg.
 */
export function Speicherfehler({ onErneut }: Props) {
  const rand = useSafeAreaInsets();
  return (
    <View style={[styles.leiste, { paddingTop: rand.top + Abstand.s }]} accessibilityRole="alert">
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
    alignItems: 'center',
    gap: Abstand.m,
    paddingHorizontal: Abstand.l,
    paddingBottom: Abstand.s,
    backgroundColor: Basis.warnung,
  },
  text: {
    flex: 1,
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
