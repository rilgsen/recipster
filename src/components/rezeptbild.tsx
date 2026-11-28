import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { Kochfigur } from '@/components/kochfigur';
import { Abstand, Radius, Schrift } from '@/constants/theme';
import { useFarben } from '@/hooks/use-farben';
import { REZEPTBILDER } from '@/lib/rezeptbilder';
import type { Rezept } from '@/lib/rezepte';

type Props = {
  rezept: Rezept;
  /** klein: Kachel in Listen. gross: Kopf der Rezeptseite. */
  art: 'klein' | 'gross';
};

/**
 * Bild zu einem Rezept. Fehlt das Bild, steht ein Platzhalter in der Farbwelt:
 * klein mit dem Schwerpunkt, groß mit der Kochfigur. Das Bild ist Schmuck, der Titel steht daneben.
 */
export function Rezeptbild({ rezept, art }: Props) {
  const farben = useFarben();
  const quelle = REZEPTBILDER[rezept.id];
  const rahmen = art === 'klein' ? styles.klein : styles.gross;

  if (quelle) {
    return (
      <Image
        source={quelle}
        style={rahmen}
        contentFit="cover"
        transition={150}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
    );
  }
  return (
    <View
      style={[rahmen, styles.platzhalter, { backgroundColor: farben.ton }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {art === 'klein' ? (
        <Text style={[styles.marke, { color: farben.primaer }]}>{rezept.schwerpunkt[0] ?? ''}</Text>
      ) : (
        <Kochfigur style={styles.figur} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  klein: {
    width: 72,
    height: 72,
    borderRadius: 16,
  },
  gross: {
    width: '100%',
    aspectRatio: 16 / 10,
    borderRadius: Radius.karte,
  },
  platzhalter: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: Abstand.xs,
  },
  marke: {
    fontFamily: Schrift.textFett,
    fontSize: 12,
    textAlign: 'center',
  },
  figur: {
    width: 96,
    height: 96,
  },
});
