import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { Karte, Knopf } from '@/components/bausteine';
import { Abstand, Basis, Schrift } from '@/constants/theme';
import { useFarben } from '@/hooks/use-farben';
import { useJetzt } from '@/hooks/use-jetzt';
import { de } from '@/i18n/de';
import { leseErlaubnis, type Erlaubnis } from '@/lib/mitteilungen';
import { anzeigeRest, formatiereRest, naechsterTimer } from '@/lib/timer';
import type { Kochtimer } from '@/lib/zustand';
import { useDaten, useStore } from '@/store/store';

/**
 * Laufende Timer auf der Seite Heute (Regel K5): Nach einem Neustart beginnt die App auf Heute.
 * Hier steht, dass noch Timer laufen, mit dem Weg zurück in den Kochmodus. Je Rezept eine Zeile.
 */
export function LaufendeTimer() {
  const { zustand, aktion } = useStore();
  const { rezeptNach } = useDaten();
  const farben = useFarben();
  const router = useRouter();
  const timer = zustand.timer;
  const laeuft = timer.length > 0;
  const jetzt = useJetzt(laeuft);
  // Fehlt die Erlaubnis inzwischen, steht das auch hier, nicht erst nach dem Abgleich (K3).
  const [erlaubnis, setErlaubnis] = useState<Erlaubnis | null>(null);
  useEffect(() => {
    if (!laeuft) {
      return;
    }
    let aktiv = true;
    const lies = () =>
      leseErlaubnis().then((stand) => {
        if (aktiv && stand !== null) {
          setErlaubnis(stand);
        }
      });
    lies();
    const abo = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        lies();
      }
    });
    return () => {
      aktiv = false;
      abo.remove();
    };
  }, [laeuft]);
  if (!laeuft) {
    return null;
  }

  const jeRezept = new Map<string, Kochtimer[]>();
  for (const t of timer) {
    jeRezept.set(t.rezeptId, [...(jeRezept.get(t.rezeptId) ?? []), t]);
  }

  return (
    <Karte style={styles.karte}>
      <Text style={[styles.titel, { color: farben.primaer }]} accessibilityRole="header">
        {de.kochen.laufend}
      </Text>
      {[...jeRezept].map(([rezeptId, liste]) => {
        const rezept = rezeptNach.get(rezeptId);
        const offen = liste.filter((t) => anzeigeRest(t, jetzt) > 0);
        const naechster = naechsterTimer(offen);
        // Zurück in den Planeintrag, aus dem gekocht wird, solange er noch offen ist.
        const planId = liste
          .map((t) => t.planId)
          .find((p) => p && zustand.plan.some((e) => e.id === p && !e.gekocht && e.rezeptId === rezeptId));
        return (
          <View key={rezeptId} style={styles.zeile}>
            <Text style={styles.text}>{rezept?.titel ?? de.rezept.nichtGefunden}</Text>
            <Text style={styles.hinweis}>
              {de.kochen.laufendHeute(liste.length)}
              {de.zeichen.trenner}
              {naechster && offen.length === liste.length
                ? de.kochen.naechsterIn(formatiereRest(anzeigeRest(naechster, jetzt)))
                : de.kochen.abgelaufenHeute}
            </Text>
            {liste.some((t) => t.mitteilung === 'keine') || erlaubnis === 'nein' || erlaubnis === 'nichtVerfuegbar' ? (
              <Text style={styles.hinweis}>{de.kochen.timerOhneMitteilung}</Text>
            ) : null}
            {rezept ? (
              <Knopf
                titel={de.kochen.weiterkochen}
                art="neben"
                onPress={() =>
                  router.push({
                    pathname: '/kochen/[id]',
                    params: planId ? { id: rezeptId, plan: planId } : { id: rezeptId },
                  })
                }
              />
            ) : (
              // Das Rezept gibt es nicht mehr, „Fertig gekocht“ ist nicht erreichbar. Hier lassen sich die Timer beenden.
              <Knopf
                titel={de.kochen.timerStopp}
                art="neben"
                onPress={() => liste.forEach((t) => aktion({ typ: 'timerStopp', id: t.id }))}
              />
            )}
          </View>
        );
      })}
    </Karte>
  );
}

const styles = StyleSheet.create({
  karte: {
    gap: Abstand.m,
  },
  titel: {
    fontFamily: Schrift.textFett,
    fontSize: 15,
  },
  zeile: {
    gap: Abstand.xs,
  },
  text: {
    fontFamily: Schrift.textFett,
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
});
