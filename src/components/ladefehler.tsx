import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Abstand, Basis, Radius, Schrift } from '@/constants/theme';
import { de } from '@/i18n/de';
import type { Ladefehlergrund } from '@/store/speicher';

type Props = {
  grund: Ladefehlergrund;
  /** Die Sicherung vor „Leer beginnen“ ist gescheitert. Dann braucht es einen zweiten, bewussten Tipp. */
  sicherungFehlt: boolean;
  /** Während die Rohdaten gesichert werden, reagiert kein Knopf. */
  gesperrt: boolean;
  onNeuLaden: () => void;
  onLeerBeginnen: () => void;
  onLeerOhneSicherung: () => void;
};

/**
 * Steht anstelle der App, wenn die gespeicherten Daten nicht gelesen werden konnten.
 * Solange dieser Bildschirm steht, speichert die App nichts. Er nutzt bewusst keine Farbwelt,
 * weil die Auswahl zu den Daten gehört, die gerade fehlen.
 */
export function Ladefehler({
  grund,
  sicherungFehlt,
  gesperrt,
  onNeuLaden,
  onLeerBeginnen,
  onLeerOhneSicherung,
}: Props) {
  // Scrollbar, damit bei großer Systemschrift kein Knopf aus dem Bild rutscht (S8-1). SafeAreaView statt
  // des Hooks, weil dieser Bildschirm auch ohne SafeAreaProvider darüber stehen kann.
  return (
    <SafeAreaView style={styles.flaeche}>
      <ScrollView contentContainerStyle={styles.seite}>
        <Text style={styles.titel} accessibilityRole="header">
          {de.ladefehler.titel}
        </Text>
        <Text style={styles.text}>{de.ladefehler.text[grund]}</Text>
        <Pressable
          onPress={onNeuLaden}
          accessibilityRole="button"
          disabled={gesperrt}
          accessibilityState={{ disabled: gesperrt }}
          style={[styles.knopf, styles.haupt]}>
          <Text style={[styles.knopfText, styles.hauptText]}>{de.ladefehler.neuLaden}</Text>
        </Pressable>
        {sicherungFehlt ? (
          <>
            <Text style={[styles.text, styles.warnText]} accessibilityRole="alert">
              {de.ladefehler.sicherungFehlt}
            </Text>
            <Pressable
              onPress={onLeerOhneSicherung}
              accessibilityRole="button"
              disabled={gesperrt}
              accessibilityState={{ disabled: gesperrt }}
              style={styles.knopf}>
              <Text style={[styles.knopfText, styles.warnText]}>{de.ladefehler.leerOhneSicherung}</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Pressable
              onPress={onLeerBeginnen}
              accessibilityRole="button"
              disabled={gesperrt}
              accessibilityState={{ disabled: gesperrt }}
              style={styles.knopf}>
              <Text style={[styles.knopfText, styles.warnText]}>{de.ladefehler.leerBeginnen}</Text>
            </Pressable>
            <Text style={styles.hinweis}>{de.ladefehler.leerHinweis}</Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flaeche: {
    flex: 1,
    backgroundColor: Basis.hintergrund,
  },
  seite: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: Abstand.l,
    gap: Abstand.m,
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
