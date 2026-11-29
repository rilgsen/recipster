import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { Kochfigur } from '@/components/kochfigur';
import { Abstand, Radius, Schrift } from '@/constants/theme';
import { useFarben } from '@/hooks/use-farben';
import { de } from '@/i18n/de';
import { schwerpunktName } from '@/lib/begriffe';
import { REZEPTBILDER } from '@/lib/rezeptbilder';
import type { Rezept } from '@/lib/rezepte';

type Props = {
  rezept: Rezept;
  /** klein: Kachel in Listen. gross: Kopf der Rezeptseite. */
  art: 'klein' | 'gross';
};

/** Ob es zu diesem Rezept ein mitgeliefertes Bild gibt. */
export function hatRezeptbild(rezeptId: string): boolean {
  return rezeptId in REZEPTBILDER;
}

/**
 * Bild zu einem Rezept. Fehlt das Bild, steht ein Platzhalter in der Farbwelt:
 * klein mit dem Schwerpunkt (eigene Rezepte ohne Schwerpunkt mit der Kochfigur), groß mit der Kochfigur. Das Bild ist Schmuck, der Titel steht daneben.
 */
export function Rezeptbild({ rezept, art }: Props) {
  const farben = useFarben();
  const quelle = REZEPTBILDER[rezept.id];
  const rahmen = art === 'klein' ? styles.klein : styles.gross;

  if (quelle) {
    const bild = (
      <Image
        source={quelle}
        style={rahmen}
        contentFit="cover"
        transition={150}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
    );
    if (art === 'gross') {
      // Auf der Rezeptseite steht der volle Hinweis unter dem Bild.
      return bild;
    }
    // In Listen trägt jedes Bild ein kurzes Zeichen, VoiceOver liest den vollen Hinweis (S2-5).
    return (
      <View style={rahmen}>
        {bild}
        <View style={styles.ki} accessible accessibilityLabel={de.rezept.bildHinweis}>
          <Text style={styles.kiText}>{de.rezept.bildMarke}</Text>
        </View>
      </View>
    );
  }
  return (
    <View
      style={[rahmen, styles.platzhalter, { backgroundColor: farben.ton }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {art === 'klein' && rezept.schwerpunkt[0] ? (
        <Text style={[styles.marke, { color: farben.primaer }]}>{schwerpunktName(rezept.schwerpunkt[0])}</Text>
      ) : (
        <Kochfigur style={art === 'klein' ? styles.figurKlein : styles.figur} />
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
  ki: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    paddingHorizontal: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(43, 29, 20, 0.72)',
  },
  kiText: {
    fontFamily: Schrift.textFett,
    fontSize: 10,
    lineHeight: 14,
    color: '#FFFFFF',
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
  figurKlein: {
    width: 48,
    height: 48,
  },
});
