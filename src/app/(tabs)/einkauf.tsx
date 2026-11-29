import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Abschnitt, Chip, Karte, Knopf } from '@/components/bausteine';
import { Hakenzeile } from '@/components/hakenzeile';
import { Abstand, Basis, Radius, Schrift } from '@/constants/theme';
import { useHeute } from '@/hooks/use-heute';
import { de } from '@/i18n/de';
import { alsTag, plusTage } from '@/lib/datum';
import { einkaufsstand, haeufigGekauft, nachAbteilung, type Grund, type Listenposten } from '@/lib/einkauf';
import { formatiereMenge, zutatName } from '@/lib/mengen';
import { neueId } from '@/lib/zustand';
import { useDaten, useStore } from '@/store/store';

const ZEITRAEUME = [7, 14];

const GRUND: Record<Grund, string> = {
  nichtGebraucht: de.einkauf.grundNichtGebraucht,
  unklar: de.einkauf.grundUnklar,
  unbekannt: de.einkauf.grundUnbekannt,
};

export default function Einkauf() {
  const router = useRouter();
  const heute = useHeute();
  const { rezeptNach, katalog } = useDaten();
  const { zustand, aktion } = useStore();
  const [tage, setTage] = useState(7);
  const [eingabe, setEingabe] = useState('');

  const bis = plusTage(heute, tage - 1);
  // Eine Rechnung für alles, was diese Seite zeigt und was der Abschluss bucht (Regeln E1 bis E7).
  const stand = useMemo(
    () =>
      einkaufsstand({
        plan: zustand.plan,
        rezeptNach,
        katalog,
        vorrat: zustand.vorrat,
        von: heute,
        bis,
        haken: zustand.einkaufHaken,
        hand: zustand.einkaufHand,
      }),
    [zustand.plan, zustand.vorrat, zustand.einkaufHaken, zustand.einkaufHand, rezeptNach, katalog, heute, bis]
  );
  const { posten, ohnePosten, frei, luecken, abschluss } = stand;
  const gruppen = nachAbteilung(posten);
  const unklar = new Set(abschluss.behalten.filter((b) => b.grund === 'unklar').map((b) => b.zutatId));
  const offenBehalten = abschluss.behalten.filter((b) => b.grund === 'rest').length;
  const unklarBehalten = abschluss.behalten.length - offenBehalten;
  const inVorrat = abschluss.gekauft.length;
  const sonst = abschluss.freiGekauft.length + abschluss.hand.length;
  // Derselbe gefilterte Plan wie für die Liste: im Zeitraum, nicht gekocht, Rezept vorhanden.
  const hatGeplantes = zustand.plan.some(
    (e) => e.rezeptId && !e.gekocht && e.datum >= heute && e.datum <= bis && rezeptNach.has(e.rezeptId)
  );
  const nichtsBerechnet = posten.length === 0 && frei.length === 0 && luecken.length === 0 && ohnePosten.length === 0;

  const aufListe = [
    ...posten.map((p) => p.zutat.name),
    ...ohnePosten.flatMap((h) => (h.zutat ? [h.zutat.name] : [])),
    ...frei.map((f) => f.text),
    ...zustand.einkaufHand.map((e) => e.text),
  ];
  const haeufig = haeufigGekauft(zustand.kaufzaehler, katalog, aufListe);

  const hinzu = (text: string) => aktion({ typ: 'einkaufHandHinzu', id: neueId(), text });
  const hinzuAusFeld = () => {
    hinzu(eingabe);
    setEingabe('');
  };
  const hake = (p: Listenposten) =>
    aktion({
      typ: 'einkaufHaken',
      zutatId: p.zutat.id,
      aktiv: !p.abgehakt,
      // Gemerkt wird der ganze Bedarf, so wie die Liste ihn zeigt, auch wenn nur die Differenz offen war.
      menge: p.bedarf,
      einheit: p.einheit,
      bis: p.bis,
    });

  return (
    <ScrollView style={styles.seite} contentContainerStyle={styles.inhalt} keyboardShouldPersistTaps="handled">
      <Text style={styles.titel} accessibilityRole="header">
        {de.einkauf.titel}
      </Text>
      <View style={styles.chips}>
        {ZEITRAEUME.map((z) => (
          <Chip key={z} titel={de.einkauf.zeitraum(z)} aktiv={z === tage} onPress={() => setTage(z)} />
        ))}
      </View>

      <Knopf
        titel={de.einkauf.vorratPruefen}
        art="neben"
        hinweis={de.einkauf.vorratHinweis}
        onPress={() => router.push({ pathname: '/vorrat', params: { tage: String(tage) } })}
      />

      {luecken.length > 0 ? (
        <Karte style={styles.block}>
          <Text style={styles.textFett}>{de.einkauf.lueckenTitel}</Text>
          {luecken.map((luecke) => (
            <Text key={luecke.schluessel} style={styles.hinweis}>
              {de.einkauf.luecke(luecke.kennung, luecke.rezept)}
            </Text>
          ))}
        </Karte>
      ) : null}

      {nichtsBerechnet && (hatGeplantes || zustand.einkaufHand.length === 0) ? (
        <Karte style={styles.block}>
          <Text style={styles.textFett}>{hatGeplantes ? de.einkauf.allesDa : de.einkauf.leer}</Text>
          {hatGeplantes ? null : <Text style={styles.hinweis}>{de.einkauf.leerTipp}</Text>}
        </Karte>
      ) : null}

      {gruppen.map((gruppe) => (
        <Abschnitt key={gruppe.abteilung} titel={gruppe.abteilung}>
          <Karte style={styles.liste}>
            {gruppe.posten.map((p) => {
              const menge = p.menge;
              const zahl = menge === null ? de.einkauf.nachGeschmack : formatiereMenge(p.zutat, menge, p.einheit);
              return (
                <Hakenzeile
                  key={p.zutat.id}
                  titel={menge === null ? p.zutat.name : zutatName(p.zutat, menge, p.einheit)}
                  zusatz={
                    p.abgehakt && unklar.has(p.zutat.id)
                      ? de.einkauf.hakenUnklar
                      : p.frueherAbgehakt
                        ? de.einkauf.frueherAbgehakt
                        : p.schonAbgehakt === undefined
                        ? de.einkauf.fuer(p.rezepte.join(', ')) +
                          (p.zutat.stueck_inhalt ? de.einkauf.jeStueck(p.zutat.stueck_inhalt) : '')
                        : de.einkauf.nochDazu(formatiereMenge(p.zutat, p.schonAbgehakt, p.einheit))
                  }
                  rechts={p.auchOhneMenge ? de.einkauf.mitBedarf(zahl) : zahl}
                  aktiv={p.abgehakt}
                  onPress={() => hake(p)}
                />
              );
            })}
          </Karte>
        </Abschnitt>
      ))}

      {ohnePosten.length > 0 ? (
        <Abschnitt titel={de.einkauf.nichtAufListe}>
          <Karte style={styles.liste}>
            <Text style={styles.hinweis}>{de.einkauf.nichtAufListeHinweis}</Text>
            {ohnePosten.map((h) => (
              <Hakenzeile
                key={h.zutatId}
                titel={h.zutat?.name ?? h.zutatId}
                zusatz={GRUND[h.grund]}
                aktiv
                onPress={() =>
                  aktion({ typ: 'einkaufHaken', zutatId: h.zutatId, aktiv: false, menge: null, bis })
                }
              />
            ))}
          </Karte>
        </Abschnitt>
      ) : null}

      {frei.length > 0 ? (
        <Abschnitt titel={de.eigenes.sonstiges}>
          <Karte style={styles.liste}>
            {frei.map((f) => (
              <Hakenzeile
                key={f.schluessel}
                titel={f.text}
                zusatz={de.einkauf.fuer(f.rezept)}
                aktiv={f.abgehakt}
                onPress={() => aktion({ typ: 'einkaufFreiHaken', planId: f.planId, zeile: f.zeile, aktiv: !f.abgehakt })}
              />
            ))}
          </Karte>
        </Abschnitt>
      ) : null}

      <Abschnitt titel={de.einkauf.eigene}>
        <Karte style={styles.liste}>
          {zustand.einkaufHand.map((e) => (
            <View key={e.id} style={styles.handzeile}>
              <View style={styles.flex}>
                <Hakenzeile
                  titel={e.text}
                  aktiv={e.abgehakt}
                  onPress={() => aktion({ typ: 'einkaufHandHaken', id: e.id, aktiv: !e.abgehakt })}
                />
              </View>
              <Pressable
                onPress={() => aktion({ typ: 'einkaufHandEntfernen', id: e.id })}
                accessibilityRole="button"
                accessibilityLabel={de.einkauf.entfernen(e.text)}
                hitSlop={10}
                style={styles.weg}>
                <Text style={styles.wegText}>{de.zeichen.entfernen}</Text>
              </Pressable>
            </View>
          ))}
          <View style={styles.eingabezeile}>
            <TextInput
              value={eingabe}
              onChangeText={setEingabe}
              onSubmitEditing={hinzuAusFeld}
              placeholder={de.einkauf.eigenePlatzhalter}
              placeholderTextColor={Basis.textGedaempft}
              accessibilityLabel={de.einkauf.eigenePlatzhalter}
              returnKeyType="done"
              maxLength={60}
              style={styles.eingabe}
            />
            <Knopf titel={de.einkauf.hinzufuegen} deaktiviert={!eingabe.trim()} onPress={hinzuAusFeld} />
          </View>
        </Karte>
      </Abschnitt>

      {haeufig.length > 0 ? (
        <Abschnitt titel={de.einkauf.haeufig}>
          <View style={styles.chips}>
            {haeufig.map((name) => (
              <Chip key={name} titel={`${de.zeichen.plus} ${name}`} onPress={() => hinzu(name)} />
            ))}
          </View>
        </Abschnitt>
      ) : null}

      {stand.abschliessbar ? (
        <View style={styles.block}>
          <Knopf
            titel={de.einkauf.abschliessen}
            onPress={() =>
              // Was gebucht wird, bestimmt der Reducer aus dem aktuellen Stand. Gekauft ist heute, frisch bestimmt.
              aktion({ typ: 'einkaufAbschliessen', heute, bis, kaufdatum: alsTag(new Date()), rezeptNach, katalog })
            }
          />
          <Text style={styles.hinweis}>{de.einkauf.abschliessenHinweis(inVorrat, sonst)}</Text>
          {offenBehalten > 0 ? <Text style={styles.hinweis}>{de.einkauf.abschliessenOffen(offenBehalten)}</Text> : null}
          {unklarBehalten > 0 ? <Text style={styles.hinweis}>{de.einkauf.abschliessenUnklar(unklarBehalten)}</Text> : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  seite: {
    flex: 1,
    backgroundColor: Basis.hintergrund,
  },
  inhalt: {
    padding: Abstand.l,
    paddingBottom: Abstand.xl * 2,
    gap: Abstand.m,
  },
  titel: {
    fontFamily: Schrift.titel,
    fontSize: 32,
    lineHeight: 38,
    color: Basis.text,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Abstand.s,
  },
  block: {
    gap: Abstand.s,
  },
  liste: {
    gap: Abstand.xs,
    paddingVertical: Abstand.s,
  },
  flex: {
    flex: 1,
  },
  handzeile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Abstand.s,
  },
  weg: {
    // Mindestens 44 × 44 als Tippfläche, und mitwachsend bei großer Schrift.
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wegText: {
    fontSize: 16,
    color: Basis.textGedaempft,
  },
  eingabezeile: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Abstand.s,
    alignItems: 'center',
    paddingVertical: Abstand.xs,
  },
  eingabe: {
    flexGrow: 1,
    flexBasis: 160,
    minHeight: 48,
    borderRadius: Radius.knopf,
    borderWidth: 1,
    borderColor: Basis.linie,
    backgroundColor: Basis.hintergrund,
    paddingHorizontal: Abstand.m,
    fontFamily: Schrift.text,
    fontSize: 17,
    color: Basis.text,
  },
  textFett: {
    fontFamily: Schrift.textFett,
    fontSize: 17,
    lineHeight: 23,
    color: Basis.text,
  },
  hinweis: {
    fontFamily: Schrift.text,
    fontSize: 14,
    lineHeight: 20,
    color: Basis.textGedaempft,
  },
});
