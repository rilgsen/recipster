import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SpeicherfehlerHier } from '@/components/speicherfehler';
import { Abstand, Basis, Schrift } from '@/constants/theme';
import { de } from '@/i18n/de';

type Props = {
  sichtbar: boolean;
  titel: string;
  onSchliessen: () => void;
  /**
   * Läuft einmal, wenn das Blatt nach dem Schließen ganz verschwunden ist. Erst hier darf ein
   * anderes Blatt oder ein Bildschirm aufgehen: iOS zeigt kein zweites Modal, solange das erste
   * noch hinausfährt.
   */
  onGeschlossen?: () => void;
  children: ReactNode;
};

/** Spätestens nach dieser Zeit gilt ein Blatt als geschlossen, falls iOS das Ende nicht meldet. */
export const BLATT_ZU_MS = 700;

/** Blatt, das von unten über den Bildschirm fährt. */
export function Blatt({ sichtbar, titel, onSchliessen, onGeschlossen, children }: Props) {
  const gemeldet = useRef(true);
  const offen = useRef(sichtbar);
  const danach = useRef(onGeschlossen);
  useEffect(() => {
    danach.current = onGeschlossen;
    offen.current = sichtbar;
  });

  const melde = useCallback(() => {
    // Eine verspätete Meldung eines früheren Schließens zählt nicht, wenn das Blatt wieder offen ist.
    if (gemeldet.current || offen.current) {
      return;
    }
    gemeldet.current = true;
    danach.current?.();
  }, []);

  useEffect(() => {
    if (sichtbar) {
      gemeldet.current = false;
      return;
    }
    if (Platform.OS !== 'ios') {
      // Nur iOS meldet das Ende der Animation über onDismiss.
      melde();
      return;
    }
    const zeit = setTimeout(melde, BLATT_ZU_MS);
    return () => clearTimeout(zeit);
  }, [sichtbar, melde]);

  return (
    <Modal visible={sichtbar} transparent animationType="slide" onRequestClose={onSchliessen} onDismiss={melde}>
      <View style={styles.huelle}>
        <Pressable
          style={styles.hintergrund}
          onPress={onSchliessen}
          accessibilityRole="button"
          accessibilityLabel={de.allgemein.schliessen}
        />
        <View style={styles.blatt} accessibilityViewIsModal>
          <SpeicherfehlerHier eingebettet />
          <View style={styles.kopf}>
            <Text style={styles.titel} accessibilityRole="header">
              {titel}
            </Text>
            <Pressable onPress={onSchliessen} accessibilityRole="button" hitSlop={12}>
              <Text style={styles.schliessen}>{de.allgemein.schliessen}</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.inhalt} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  huelle: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  hintergrund: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(43, 29, 20, 0.45)',
  },
  blatt: {
    maxHeight: '88%',
    backgroundColor: Basis.hintergrund,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  kopf: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Abstand.m,
    paddingHorizontal: Abstand.l,
    paddingTop: Abstand.l,
    paddingBottom: Abstand.s,
  },
  titel: {
    flex: 1,
    fontFamily: Schrift.titel,
    fontSize: 22,
    lineHeight: 28,
    color: Basis.text,
  },
  schliessen: {
    fontFamily: Schrift.textFett,
    fontSize: 16,
    color: Basis.textGedaempft,
  },
  inhalt: {
    padding: Abstand.l,
    paddingBottom: Abstand.xl * 1.5,
    gap: Abstand.m,
  },
});
