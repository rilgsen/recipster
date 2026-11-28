import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Abstand, Basis, Radius, Schrift } from '@/constants/theme';
import { de } from '@/i18n/de';

type Props = {
  onNeuLaden: () => void;
  onLeerBeginnen: () => void;
};

/**
 * Steht anstelle der App, wenn die gespeicherten Daten nicht gelesen werden konnten.
 * Solange dieser Bildschirm steht, speichert die App nichts. Er nutzt bewusst keine Farbwelt,
 * weil die Auswahl zu den Daten gehört, die gerade fehlen.
 */
export function Ladefehler({ onNeuLaden, onLeerBeginnen }: Props) {
  return (
    <View style={styles.seite}>
      <Text style={styles.titel} accessibilityRole="header">
        {de.ladefehler.titel}
      </Text>
      <Text style={styles.text}>{de.ladefehler.text}</Text>
      <Pressable onPress={onNeuLaden} accessibilityRole="button" style={[styles.knopf, styles.haupt]}>
        <Text style={[styles.knopfText, styles.hauptText]}>{de.ladefehler.neuLaden}</Text>
      </Pressable>
      <Pressable onPress={onLeerBeginnen} accessibilityRole="button" style={styles.knopf}>
        <Text style={[styles.knopfText, styles.warnText]}>{de.ladefehler.leerBeginnen}</Text>
      </Pressable>
      <Text style={styles.hinweis}>{de.ladefehler.leerHinweis}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  seite: {
    flex: 1,
    justifyContent: 'center',
    padding: Abstand.l,
    gap: Abstand.m,
    backgroundColor: Basis.hintergrund,
  },
  titel: {
    fontFamily: Schrift.titel,
    fontSize: 26,
    lineHeight: 32,
    color: Basis.text,
  },
  text: {
    fontFamily: Schrift.text,
    fontSize: 17,
    lineHeight: 24,
    color: Basis.text,
  },
  hinweis: {
    fontFamily: Schrift.text,
    fontSize: 14,
    lineHeight: 20,
    color: Basis.textGedaempft,
  },
  knopf: {
    minHeight: 48,
    borderRadius: Radius.knopf,
    borderWidth: 1.5,
    borderColor: Basis.warnung,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Abstand.m,
  },
  haupt: {
    backgroundColor: Basis.text,
    borderColor: Basis.text,
  },
  knopfText: {
    fontFamily: Schrift.textFett,
    fontSize: 16,
  },
  hauptText: {
    color: Basis.hintergrund,
  },
  warnText: {
    color: Basis.warnung,
  },
});
