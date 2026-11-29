import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hatRezeptbild, Rezeptbild } from '@/components/rezeptbild';
import { Abstand, Basis, Radius, Schrift } from '@/constants/theme';
import { useFarben } from '@/hooks/use-farben';
import { de } from '@/i18n/de';
import { mahlzeitName } from '@/lib/begriffe';
import type { Rezept } from '@/lib/rezepte';

type Props = {
  rezept: Rezept;
  onPress: () => void;
  zusatz?: string;
};

export function Rezeptkarte({ rezept, onPress, zusatz }: Props) {
  const farben = useFarben();
  const angaben = [
    de.rezept.minuten(rezept.minuten),
    rezept.naehrwerte ? de.rezept.kcal(rezept.naehrwerte.kcal) : null,
    mahlzeitName(rezept.mahlzeit),
  ].filter(Boolean);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      // Die Karte ist für VoiceOver ein Element. Der KI-Hinweis des Bildes gehört deshalb in ihr Label (S2-5).
      accessibilityLabel={[rezept.titel, ...angaben, hatRezeptbild(rezept.id) ? de.rezept.bildHinweis : null]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [styles.karte, pressed && styles.gedrueckt]}>
      <Rezeptbild rezept={rezept} art="klein" />
      <View style={styles.text}>
        <Text style={styles.titel}>{rezept.titel}</Text>
        <Text style={styles.angaben}>{angaben.join(de.zeichen.trenner)}</Text>
        {zusatz ? <Text style={[styles.zusatz, { color: farben.primaer }]}>{zusatz}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  karte: {
    flexDirection: 'row',
    gap: Abstand.m,
    alignItems: 'center',
    backgroundColor: Basis.flaeche,
    borderRadius: Radius.karte,
    borderWidth: 1,
    borderColor: Basis.linie,
    padding: Abstand.m,
  },
  gedrueckt: {
    opacity: 0.7,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  titel: {
    fontFamily: Schrift.titel,
    fontSize: 18,
    lineHeight: 23,
    color: Basis.text,
  },
  angaben: {
    fontFamily: Schrift.text,
    fontSize: 14,
    lineHeight: 20,
    color: Basis.textGedaempft,
  },
  zusatz: {
    fontFamily: Schrift.textMittel,
    fontSize: 13,
  },
});
