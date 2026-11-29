import { useKeepAwake } from 'expo-keep-awake';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Karte, Knopf } from '@/components/bausteine';
import { Gekochtblatt } from '@/components/gekochtblatt';
import { Kochfigur } from '@/components/kochfigur';
import { Abstand, Basis, Schrift } from '@/constants/theme';
import { useFarben } from '@/hooks/use-farben';
import { useHeute } from '@/hooks/use-heute';
import { useJetzt } from '@/hooks/use-jetzt';
import { de } from '@/i18n/de';
import { festeMengeIn } from '@/lib/import';
import { type Zutat } from '@/lib/katalog';
import {
  begrenzePersonen,
  formatiereMenge,
  istUmrechenbar,
  mengeImRezept,
  portionsfaktor,
  zutatName,
} from '@/lib/mengen';
import { holeErlaubnis, type Erlaubnis } from '@/lib/mitteilungen';
import { type Rezept } from '@/lib/rezepte';
import { anzeigeRest, endzeit, formatiereRest, neueTimerId, restSekunden } from '@/lib/timer';
import { neueId, type Kochtimer, type Planeintrag } from '@/lib/zustand';
import { useDaten, useStore } from '@/store/store';

/** Wird nur aus Aktionen gerufen, nie beim Zeichnen. */
function endeAbJetzt(sekunden: number): number {
  return endzeit(Date.now(), sekunden);
}

/** Hält den Bildschirm an (K1). Steht nur dort, wo wirklich gekocht wird, nicht auf einer Fehlermeldung. */
function Wachhalten() {
  useKeepAwake();
  return null;
}

/** Ohne Mitteilung läuft ein Timer nur in der App. Das steht an jeder Stelle, die ihn zeigt (K3). */
function ohneMitteilung(timer: Kochtimer, erlaubnis: Erlaubnis | null): boolean {
  return timer.mitteilung === 'keine' || erlaubnis === 'nein' || erlaubnis === 'nichtVerfuegbar';
}

/** Kochmodus: ein Schritt je Bildschirm, Timer, Tipp vom Koch (Spec Abschnitt 3, K1 bis K4). */
export default function Kochen() {
  const router = useRouter();
  const { id, plan, personen: personenText } = useLocalSearchParams<{ id: string; plan?: string; personen?: string }>();
  const { rezeptNach, katalog } = useDaten();
  const { zustand, aktion } = useStore();
  const farben = useFarben();
  const heute = useHeute();
  const [index, setIndex] = useState(0);
  const [zutatenOffen, setZutatenOffen] = useState(false);
  const [erlaubnis, setErlaubnisRoh] = useState<Erlaubnis | null>(null);
  // Die Erlaubnis kam gerade zurück. Der Hinweis dazu steht, bis ein Timer startet (K3).
  const [wiederAn, setWiederAn] = useState(false);
  const [abschluss, setAbschluss] = useState<Planeintrag | null>(null);
  // Schritte, deren Start gerade auf die Erlaubnis wartet.
  const startetGerade = useRef(new Set<number>());

  // Der zuletzt angezeigte Stand. Ein Wechsel von „nein“ auf „ja“ bekommt einen eigenen Hinweis.
  const angezeigt = useRef<Erlaubnis | null>(null);
  const setErlaubnis = (neu: Erlaubnis) => {
    const alt = angezeigt.current;
    angezeigt.current = neu;
    setErlaubnisRoh(neu);
    if (alt !== null && alt !== 'ja' && neu === 'ja') {
      setWiederAn(true);
    } else if (neu !== 'ja') {
      setWiederAn(false);
    }
  };

  const rezept = rezeptNach.get(id);
  // Ein Planeintrag zählt nur, wenn er zu diesem Rezept gehört. Sonst würde ein falscher Link ein anderes Gericht abschließen.
  const passend = plan ? zustand.plan.find((e) => e.id === plan && e.rezeptId === id) : undefined;
  // Ein schon gekochter Eintrag wird nicht ein zweites Mal abgeschlossen. Wer ihn erneut kocht, kocht ein
  // neues Mal mit seinen Portionen, wie beim Weg über die Rezeptseite (M2, V2).
  const planeintrag = passend && !passend.gekocht ? passend : undefined;
  const personen = begrenzePersonen(
    passend?.portionen ?? (personenText ? Number(personenText) : zustand.einstellungen.personen)
  );
  const meineTimer = zustand.timer.filter((t) => t.rezeptId === id);
  // Der Takt läuft immer, damit ein frisch gestarteter Timer nicht mit einer alten Zeit rechnet.
  const jetzt = useJetzt(true);

  const startGesehen = zustand.gesehen.start;
  useEffect(() => {
    if (!startGesehen) {
      // Vor der Erstauswahl fragt die App nicht nach Mitteilungen.
      return;
    }
    let aktiv = true;
    const pruefe = () =>
      holeErlaubnis().then((antwort) => {
        if (aktiv) {
          // Scheitert das Lesen, bleibt der gezeigte Stand. Ist noch keiner gezeigt, gilt vorsichtig „aus“.
          setErlaubnis(antwort ?? angezeigt.current ?? 'nein');
        }
      });
    pruefe();
    // Die Erlaubnis kann sich in den iOS-Einstellungen ändern, während die App im Hintergrund ist.
    const abo = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        pruefe();
      }
    });
    return () => {
      aktiv = false;
      abo.remove();
    };
  }, [startGesehen]);

  if (!rezept) {
    return (
      <View style={styles.seite}>
        <Stack.Screen options={{ title: '' }} />
        <View style={styles.inhalt}>
          <Text style={styles.text}>{de.rezept.nichtGefunden}</Text>
        </View>
      </View>
    );
  }

  // Timer laufen weiter, bis „Fertig gekocht“ bestätigt ist. Wer das Blatt schließt, kocht weiter.
  const fertig = () => {
    setAbschluss(
      planeintrag ?? {
        id: neueId(),
        datum: heute,
        mahlzeit: rezept.mahlzeit,
        rezeptId: rezept.id,
        portionen: personen,
        gekocht: false,
      }
    );
  };
  const blatt = (
    <Gekochtblatt
      eintrag={abschluss}
      neu={!planeintrag}
      onSchliessen={() => setAbschluss(null)}
      onFertig={() => router.back()}
    />
  );
  const zutatenliste = <Zutatenliste rezept={rezept} katalog={katalog} personen={personen} />;

  if (rezept.schritte.length === 0) {
    // Ohne Schritte gibt es nichts zu blättern. Zutaten und Abschluss stehen direkt da (V2).
    return (
      <View style={styles.seite}>
        <Wachhalten />
        <Stack.Screen options={{ title: rezept.titel }} />
        <ScrollView contentContainerStyle={styles.inhalt}>
          <Text style={styles.text}>{de.kochen.ohneSchritte}</Text>
          {zutatenliste}
        </ScrollView>
        <View style={styles.leiste}>
          <Knopf titel={de.gekocht.knopf} style={styles.halb} onPress={fertig} />
        </View>
        {blatt}
      </View>
    );
  }

  const anzahl = rezept.schritte.length;
  const schritt = rezept.schritte[Math.min(index, anzahl - 1)];
  const letzter = index >= anzahl - 1;
  const timerHier = meineTimer.find((t) => t.schritt === index);
  // Alle anderen laufenden Timer, auch die anderer Rezepte: Wer zwei Gerichte kocht, sieht beide.
  const andereTimer = zustand.timer.filter((t) => t !== timerHier).sort((a, b) => a.endeMs - b.endeMs);
  const figurName = de.koch.figuren[farben.figur];

  const starteTimer = async (sekunden: number) => {
    const schrittIndex = index;
    const gezeigt = erlaubnis;
    if (startetGerade.current.has(schrittIndex)) {
      // Ein zweiter Tipp, während der erste noch auf die Erlaubnis wartet, tut nichts. Die Sperre gehört
      // zu diesem Bildschirm und endet mit dem Tipp, nicht mit einer Mitteilung (K2).
      return;
    }
    startetGerade.current.add(schrittIndex);
    try {
      await starte(sekunden, schrittIndex, gezeigt);
    } finally {
      startetGerade.current.delete(schrittIndex);
    }
  };

  const starte = async (sekunden: number, schrittIndex: number, gezeigt: Erlaubnis | null) => {
    // Beginnt vor dem Warten auf die Erlaubnis. Endet der Kochvorgang inzwischen, verwirft der Zustand den Start (K2).
    const runde = zustand.kochrunde[rezept.id] ?? 0;
    // Vor jedem Start neu fragen: Die Erlaubnis kann sich inzwischen geändert haben.
    // Scheitert das Lesen, gilt der gezeigte Stand. Der Abgleich prüft die Mitteilung danach selbst.
    const stand = (await holeErlaubnis()) ?? gezeigt ?? 'nein';
    setErlaubnis(stand);
    if (stand !== gezeigt) {
      // Der Hinweis zum neuen Stand stand noch nicht auf dem Bildschirm: erst zeigen.
      // Der Timer startet beim nächsten Tipp. Das gilt in beide Richtungen.
      return;
    }
    // Ein zweiter Tipp auf denselben Schritt kommt im Zustand an und wird dort verworfen.
    aktion({
      typ: 'timerStart',
      runde,
      timer: {
        id: neueTimerId(),
        rezeptId: rezept.id,
        schritt: schrittIndex,
        ...(planeintrag ? { planId: planeintrag.id } : {}),
        endeMs: endeAbJetzt(sekunden),
        dauer: sekunden,
        // Die Mitteilung plant der Abgleich unter der Kennung des Timers, erst nachdem der Timer im Zustand steht.
        mitteilung: stand === 'ja' ? 'offen' : 'keine',
      },
    });
    setWiederAn(false);
    // Der Hinweis stand auf dem Bildschirm, denn die Erlaubnis war schon vor dem Tipp „ja“.
    if (stand === 'ja' && !zustand.gesehen.stummHinweis) {
      aktion({ typ: 'stummHinweisGesehen' });
    }
  };

  const stoppeTimer = (timer: Kochtimer) => {
    // Die Mitteilung storniert der Abgleich, sobald der Timer aus dem Zustand ist.
    aktion({ typ: 'timerStopp', id: timer.id });
  };

  return (
    <View style={styles.seite}>
      <Wachhalten />
      <Stack.Screen options={{ title: rezept.titel }} />
      <ScrollView contentContainerStyle={styles.inhalt}>
        <Text style={[styles.zaehler, { color: farben.primaer }]} accessibilityRole="header">
          {de.kochen.schritt(index + 1, anzahl)}
        </Text>
        <View style={styles.balken} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {rezept.schritte.map((_, i) => (
            <View
              key={i}
              style={[styles.balkenTeil, { backgroundColor: i <= index ? farben.primaer : Basis.linie }]}
            />
          ))}
        </View>

        {index === 0 && personen !== rezept.portionen ? (
          // M5: Wer direkt mit anderen Portionen kocht, erfährt es vor dem ersten Schritt, nicht erst bei den Zutaten.
          <Text style={styles.hinweis}>{de.kochen.portionenHinweis(personen)}</Text>
        ) : null}

        <Text style={styles.schritt}>{schritt.text}</Text>

        {personen !== rezept.portionen && rezept.quelle && festeMengeIn(schritt.text, [...katalog.values()]) ? (
          // M4: Eigene und eingelesene Schritte ändert die App nicht. Eine feste Menge darin gilt für die Rezeptbasis.
          <Text style={styles.hinweis}>{de.kochen.festeMenge(rezept.portionen)}</Text>
        ) : null}

        {schritt.timer_sekunden ? (
          <Karte style={styles.block}>
            {timerHier ? (
              <>
                <Text style={[styles.uhr, { color: farben.primaer }]} accessibilityLiveRegion="polite">
                  {restSekunden(timerHier.endeMs, jetzt) > 0
                    ? formatiereRest(anzeigeRest(timerHier, jetzt))
                    : de.kochen.timerFertig}
                </Text>
                {ohneMitteilung(timerHier, erlaubnis) ? (
                  <Text style={styles.hinweis}>{de.kochen.timerOhneMitteilung}</Text>
                ) : null}
                <Knopf titel={de.kochen.timerStopp} art="neben" onPress={() => stoppeTimer(timerHier)} />
              </>
            ) : (
              <>
                {erlaubnis === 'nein' ? <Text style={styles.hinweis}>{de.kochen.ohneMitteilung}</Text> : null}
                {erlaubnis === 'nichtVerfuegbar' ? (
                  <Text style={styles.hinweis}>{de.kochen.ohneMitteilungHier}</Text>
                ) : null}
                {erlaubnis === 'ja' && wiederAn ? <Text style={styles.hinweis}>{de.kochen.mitteilungWiederAn}</Text> : null}
                {erlaubnis === 'ja' && !zustand.gesehen.stummHinweis ? (
                  <Text style={styles.hinweis}>{de.kochen.stummHinweis}</Text>
                ) : null}
                <Knopf
                  titel={de.kochen.timerStart(formatiereRest(schritt.timer_sekunden))}
                  deaktiviert={erlaubnis === null}
                  onPress={() => starteTimer(schritt.timer_sekunden as number)}
                />
              </>
            )}
          </Karte>
        ) : null}

        {andereTimer.length > 0 ? (
          <Karte style={styles.block}>
            <Text style={[styles.klein, { color: farben.primaer }]}>{de.kochen.laufend}</Text>
            {andereTimer.map((timer) => {
              const rest = anzeigeRest(timer, jetzt);
              return (
                <View key={timer.id} style={styles.timerzeile}>
                  <View style={styles.tippText}>
                    {timer.rezeptId === rezept.id ? null : (
                      <Text style={styles.hinweis}>{rezeptNach.get(timer.rezeptId)?.titel ?? ''}</Text>
                    )}
                    <Text style={styles.text}>
                      {rest > 0
                        ? de.kochen.timerSchritt(timer.schritt + 1, formatiereRest(rest))
                        : de.kochen.timerSchrittFertig(timer.schritt + 1)}
                    </Text>
                    {ohneMitteilung(timer, erlaubnis) ? (
                      <Text style={styles.hinweis}>{de.kochen.timerOhneMitteilung}</Text>
                    ) : null}
                  </View>
                  <Knopf titel={de.kochen.timerStopp} art="neben" onPress={() => stoppeTimer(timer)} />
                </View>
              );
            })}
          </Karte>
        ) : null}

        {schritt.tipp ? (
          <View style={[styles.tipp, { backgroundColor: farben.ton }]}>
            <Kochfigur style={styles.koch} />
            <View style={styles.tippText}>
              {/* K4: Der Tipp kommt von der gewählten Figur, auch für VoiceOver. */}
              <Text style={[styles.klein, { color: farben.primaer }]}>{de.kochen.tipp(figurName)}</Text>
              <Text style={styles.text}>{schritt.tipp}</Text>
            </View>
          </View>
        ) : null}

        <Knopf
          titel={zutatenOffen ? de.kochen.zutatenAus : de.kochen.zutaten}
          art="neben"
          onPress={() => setZutatenOffen((offen) => !offen)}
        />
        {zutatenOffen ? zutatenliste : null}
      </ScrollView>

      <View style={styles.leiste}>
        <Knopf
          titel={de.kochen.zurueck}
          art="neben"
          deaktiviert={index === 0}
          style={styles.halb}
          onPress={() => setIndex((i) => Math.max(0, i - 1))}
        />
        {letzter ? (
          <Knopf titel={de.gekocht.knopf} style={styles.halb} onPress={fertig} />
        ) : (
          <Knopf
            titel={de.kochen.weiter}
            style={styles.halb}
            onPress={() => setIndex((i) => Math.min(anzahl - 1, i + 1))}
          />
        )}
      </View>

      {blatt}
    </View>
  );
}

function Zutatenliste({
  rezept,
  katalog,
  personen,
}: {
  rezept: Rezept;
  katalog: ReadonlyMap<string, Zutat>;
  personen: number;
}) {
  const faktor = portionsfaktor(personen, rezept.portionen);
  return (
    <Karte style={styles.block}>
      <Text style={styles.hinweis}>{de.kochen.portionenHinweis(personen)}</Text>
      {rezept.zutaten.map((zeile, i) => {
        const zutat = katalog.get(zeile.zutat_id);
        if (!zutat) {
          return (
            <Text key={`${zeile.zutat_id}-${i}`} style={styles.hinweis}>
              {de.rezept.zutatFehlt(zeile.zutat_id)}
            </Text>
          );
        }
        const menge = mengeImRezept(zutat, zeile, faktor);
        return (
          <Text key={`${zeile.zutat_id}-${i}`} style={styles.text}>
            {zeile.einheit === 'nach Geschmack'
              ? `${zutat.name}, ${formatiereMenge(zutat, menge, zeile.einheit)}`
              : `${formatiereMenge(zutat, menge, zeile.einheit)} ${zutatName(zutat, menge, zeile.einheit)}`}
            {zeile.zusatz ? ` (${zeile.zusatz})` : ''}
            {istUmrechenbar(zutat, zeile) ? '' : `\n${de.rezept.nichtUmrechenbar(zutat.name)}`}
          </Text>
        );
      })}
      {(rezept.freie_zutaten ?? []).map((text, i) => (
        <Text key={`${i}-${text}`} style={styles.text}>
          {text}
        </Text>
      ))}
    </Karte>
  );
}

const styles = StyleSheet.create({
  seite: {
    flex: 1,
    backgroundColor: Basis.hintergrund,
  },
  inhalt: {
    padding: Abstand.l,
    paddingBottom: Abstand.xl,
    gap: Abstand.m,
  },
  zaehler: {
    fontFamily: Schrift.textFett,
    fontSize: 15,
  },
  balken: {
    flexDirection: 'row',
    gap: Abstand.xs,
  },
  balkenTeil: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  schritt: {
    fontFamily: Schrift.titel,
    fontSize: 26,
    lineHeight: 34,
    color: Basis.text,
  },
  block: {
    gap: Abstand.s,
  },
  uhr: {
    fontFamily: Schrift.titel,
    fontSize: 44,
    lineHeight: 52,
    textAlign: 'center',
  },
  timerzeile: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Abstand.s,
  },
  tipp: {
    flexDirection: 'row',
    gap: Abstand.m,
    padding: Abstand.m,
    borderRadius: 20,
    alignItems: 'center',
  },
  koch: {
    width: 64,
    height: 64,
  },
  tippText: {
    flex: 1,
    gap: Abstand.xs,
  },
  klein: {
    fontFamily: Schrift.textFett,
    fontSize: 14,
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
  leiste: {
    flexDirection: 'row',
    gap: Abstand.m,
    padding: Abstand.l,
    borderTopWidth: 1,
    borderTopColor: Basis.linie,
    backgroundColor: Basis.hintergrund,
  },
  halb: {
    flex: 1,
  },
});
