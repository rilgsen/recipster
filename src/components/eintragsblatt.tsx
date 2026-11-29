import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Blatt } from '@/components/blatt';
import { Abschnitt, Chip, Knopf, Zaehler } from '@/components/bausteine';
import { Abstand, Basis, Schrift } from '@/constants/theme';
import { de } from '@/i18n/de';
import { kurzesDatum, plusTage, tageAb, tageZwischen, wochentagKurz, type Tag } from '@/lib/datum';
import { MAX_PERSONEN, MIN_PERSONEN } from '@/lib/mengen';
import type { Planeintrag } from '@/lib/zustand';
import { useDaten, useStore } from '@/store/store';

/** So weit reicht die Woche nach vorn (wie auf der Seite Woche: acht Wochen nach dieser). */
export const LETZTER_PLANTAG = 8 * 7 + 6;
/** So viele Tage zeigt das Verschieben auf einmal. */
const FENSTER = 14;

/**
 * Der erste Tag, den das Verschieben zeigt: der Anfang der Woche, in der der Eintrag steht
 * (Wochen beginnen wie auf der Seite Woche mit heute). Liegt der Eintrag in der Vergangenheit,
 * beginnt die Auswahl bei ihm, damit sein Tag sichtbar bleibt.
 */
export function verschiebeStart(datum: Tag, heute: Tag): Tag {
  const abstand = tageZwischen(heute, datum);
  if (abstand < 0) {
    return datum;
  }
  return plusTage(heute, Math.min(Math.floor(abstand / 7) * 7, LETZTER_PLANTAG + 1 - FENSTER));
}

type Props = {
  eintrag: Planeintrag | null;
  heute: Tag;
  onSchliessen: () => void;
  /** Wird gerufen, wenn „Fertig gekocht“ gewählt wurde. */
  onGekocht?: (eintrag: Planeintrag) => void;
};

/** Aktionen für ein geplantes Gericht: ansehen, verschieben, Personen, entfernen. */
export function Eintragsblatt({ eintrag, heute, onSchliessen, onGekocht }: Props) {
  const router = useRouter();
  const { rezeptNach } = useDaten();
  const { zustand, aktion } = useStore();
  const rezept = eintrag?.rezeptId ? rezeptNach.get(eintrag.rezeptId) : undefined;
  const titel = eintrag ? (rezept?.titel ?? eintrag.notiz ?? de.woche.rezeptFehlt) : '';

  // Die Auswahl zum Verschieben beginnt in der Woche des Eintrags und lässt sich wochenweise blättern.
  const eintragId = eintrag?.id;
  // Geblättert wird je Eintrag. Ein anderer Eintrag beginnt wieder in seiner eigenen Woche.
  const [geblaettert, setGeblaettert] = useState<{ fuer: string; start: Tag } | null>(null);
  const start = eintragId && geblaettert?.fuer === eintragId ? geblaettert.start : null;
  const erster = eintrag && eintrag.datum < heute ? eintrag.datum : heute;
  const letzter = plusTage(heute, LETZTER_PLANTAG);
  const ab = start ?? (eintrag ? verschiebeStart(eintrag.datum, heute) : heute);
  const tage = tageAb(ab, FENSTER).filter((tag) => tageZwischen(tag, letzter) >= 0);
  const frueher = tageZwischen(erster, ab) > 0;
  const spaeter = tageZwischen(tage[tage.length - 1], letzter) > 0;
  const blaettern = (richtung: -1 | 1) => {
    const neu = plusTage(ab, richtung * 7);
    if (eintragId) {
      setGeblaettert({ fuer: eintragId, start: tageZwischen(erster, neu) < 0 ? erster : neu });
    }
  };

  // W2 sperrt nur Vorschläge. Wer von Hand verschiebt, sieht, wo dasselbe Rezept schon steht.
  const schonGeplant = new Set(
    eintrag?.rezeptId
      ? zustand.plan.filter((e) => e.id !== eintrag.id && e.rezeptId === eintrag.rezeptId).map((e) => e.datum)
      : []
  );

  // Ein Bildschirm oder ein zweites Blatt öffnet erst, wenn dieses Blatt ganz zu ist (iOS).
  const danach = useRef<(() => void) | null>(null);
  // Beim nächsten Öffnen beginnt die Auswahl wieder in der Woche des Eintrags.
  const schliessen = () => {
    setGeblaettert(null);
    onSchliessen();
  };
  const schliessenUnd = (weiter: () => void) => {
    danach.current = weiter;
    schliessen();
  };
  // Öffnet das Blatt neu, bevor das alte Schließen gemeldet wurde, gilt die alte Absicht nicht mehr.
  useEffect(() => {
    if (eintragId) danach.current = null;
  }, [eintragId]);

  return (
    <Blatt
      sichtbar={eintrag !== null}
      titel={titel}
      onSchliessen={schliessen}
      onGeschlossen={() => {
        const weiter = danach.current;
        danach.current = null;
        weiter?.();
      }}>
      {eintrag ? (
        <>
          {rezept ? (
            <Knopf
              titel={de.woche.oeffnen}
              onPress={() =>
                schliessenUnd(() =>
                  router.push({ pathname: '/rezept/[id]', params: { id: rezept.id, plan: eintrag.id } })
                )
              }
            />
          ) : null}

          {rezept && !eintrag.gekocht ? (
            <Knopf
              titel={de.kochen.start}
              art="neben"
              onPress={() =>
                schliessenUnd(() =>
                  router.push({ pathname: '/kochen/[id]', params: { id: rezept.id, plan: eintrag.id } })
                )
              }
            />
          ) : null}

          {rezept && !eintrag.gekocht && onGekocht ? (
            <Knopf
              titel={de.gekocht.knopf}
              art="neben"
              onPress={() => schliessenUnd(() => onGekocht(eintrag))}
            />
          ) : null}

          {eintrag.rezeptId ? (
            <View style={styles.zeile}>
              <Text style={styles.text}>{de.woche.personen}</Text>
              <Zaehler
                wert={eintrag.portionen}
                min={MIN_PERSONEN}
                max={MAX_PERSONEN}
                onAendern={(portionen) => aktion({ typ: 'planPortionen', id: eintrag.id, portionen })}
                beschriftung={de.woche.personen}
              />
            </View>
          ) : null}

          <Abschnitt titel={de.woche.verschieben}>
            <View style={styles.wechsel}>
              <Knopf
                titel={de.zeichen.zurueck}
                art="neben"
                beschriftung={de.woche.verschiebenFrueher}
                deaktiviert={!frueher}
                onPress={() => blaettern(-1)}
              />
              <Text style={styles.zeitraum}>
                {de.woche.verschiebenZeitraum(kurzesDatum(tage[0]), kurzesDatum(tage[tage.length - 1]))}
              </Text>
              <Knopf
                titel={de.zeichen.weiter}
                art="neben"
                beschriftung={de.woche.verschiebenSpaeter}
                deaktiviert={!spaeter}
                onPress={() => blaettern(1)}
              />
            </View>
            <View style={styles.chips}>
              {tage.map((tag) => {
                const name = `${wochentagKurz(tag)} ${kurzesDatum(tag)}`;
                const doppelt = schonGeplant.has(tag);
                return (
                  <Chip
                    key={tag}
                    titel={doppelt ? `${name}${de.zeichen.trenner}${de.woche.schonGeplant}` : name}
                    beschriftung={doppelt ? de.woche.schonGeplantTag(name) : undefined}
                    aktiv={tag === eintrag.datum}
                    onPress={() => {
                      aktion({ typ: 'planVerschieben', id: eintrag.id, datum: tag });
                      schliessen();
                    }}
                  />
                );
              })}
            </View>
            {tage.some((tag) => schonGeplant.has(tag)) ? (
              <Text style={styles.hinweis}>{de.woche.schonGeplantHinweis}</Text>
            ) : null}
          </Abschnitt>

          <Knopf
            titel={de.woche.entfernen}
            art="warnung"
            onPress={() => {
              aktion({ typ: 'planEntfernen', id: eintrag.id });
              schliessen();
            }}
          />
        </>
      ) : null}
    </Blatt>
  );
}

const styles = StyleSheet.create({
  zeile: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Abstand.s,
  },
  wechsel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Abstand.s,
  },
  zeitraum: {
    flex: 1,
    textAlign: 'center',
    fontFamily: Schrift.textMittel,
    fontSize: 15,
    color: Basis.textGedaempft,
  },
  hinweis: {
    fontFamily: Schrift.text,
    fontSize: 14,
    lineHeight: 20,
    color: Basis.textGedaempft,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Abstand.s,
  },
  text: {
    fontFamily: Schrift.textMittel,
    fontSize: 17,
    color: Basis.text,
  },
});
