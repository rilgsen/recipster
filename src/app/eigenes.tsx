import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Abschnitt, Chip, Karte, Knopf, Zaehler } from '@/components/bausteine';
import { Abstand, Basis, Radius, Schrift } from '@/constants/theme';
import { useFarben } from '@/hooks/use-farben';
import { de } from '@/i18n/de';
import { importiere, type Importergebnis } from '@/lib/abruf';
import {
  erlaubteEinheiten,
  festeMengeIn,
  leseMenge,
  mengeFuerZuordnung,
  schlageVor,
  sucheZutaten,
  zerlegeZutat,
  type Importfehler,
  type Rohrezept,
} from '@/lib/import';
import { ohneMenge, type Rezepteinheit, type Zutat } from '@/lib/katalog';
import { formatiereZahl, MAX_REZEPTPORTIONEN, MIN_PERSONEN } from '@/lib/mengen';
import { beendeTimerVon } from '@/lib/kochtimer';
import { ERNAEHRUNGSFORMEN, MAHLZEITEN, type Mahlzeit, type Rezept } from '@/lib/rezepte';
import { EIGEN_PRAEFIX, neueId, pruefeEigenesRezept } from '@/lib/zustand';
import { useDaten, useStore } from '@/store/store';

/**
 * Eine Zutatenzeile im Formular: entweder dem Katalog zugeordnet oder freier Text (I3).
 * Bei einer freien Zeile ist der Schlüssel ihre gespeicherte Kennung (E7). Er bleibt beim Ändern
 * des Textes gleich. Bei einer zugeordneten Zeile ist `text` die Originalzeile der Quelle.
 */
type Zeile = {
  schluessel: string;
  text: string;
  zutatId?: string;
  menge: string;
  einheit: Rezepteinheit;
};

type Schrittzeile = { schluessel: string; text: string; timer_sekunden?: number };

function mengeAus(zeile: Zeile): number {
  if (zeile.einheit === 'nach Geschmack') {
    return 0;
  }
  return zeile.einheit === 'Prise' ? leseMenge(zeile.menge) || 1 : leseMenge(zeile.menge);
}

function leereZeile(): Zeile {
  return { schluessel: neueId(), text: '', menge: '', einheit: 'g' };
}

function zeileAusText(text: string, zutaten: readonly Zutat[]): Zeile {
  const vorschlag = schlageVor(text, zutaten);
  if (vorschlag.art === 'katalog') {
    return {
      schluessel: neueId(),
      text: vorschlag.text,
      zutatId: vorschlag.zutat.id,
      menge: formatiereZahl(Math.round(vorschlag.menge * 100) / 100),
      einheit: vorschlag.einheit,
    };
  }
  return { ...leereZeile(), text: vorschlag.text };
}

function zeilenAus(rezept: Rezept): Zeile[] {
  return [
    ...rezept.zutaten.map((z) => ({
      schluessel: neueId(),
      text: z.original ?? '',
      zutatId: z.zutat_id,
      // „nach Geschmack“ hat keine Menge. Eine 0 würde sonst im Feld und im freien Text stehen.
      menge: z.einheit === 'nach Geschmack' ? '' : formatiereZahl(z.menge),
      einheit: z.einheit,
    })),
    ...(rezept.freie_zutaten ?? []).map((text, stelle) => ({
      ...leereZeile(),
      schluessel: rezept.freie_ids?.[stelle] ?? `${stelle}:${text}`,
      text,
    })),
  ];
}

/** Text einer gelösten Zuordnung ohne Originalzeile, zum Beispiel „200 g Feta“ oder „Salz nach Geschmack“. */
function textAusZuordnung(zeile: Zeile, zutat: Zutat): string {
  if (zeile.einheit === 'nach Geschmack') {
    return `${zutat.name} ${de.mengen.nachGeschmack}`;
  }
  return [zeile.menge.trim(), einheitName(zeile.einheit, zutat), zutat.name].filter(Boolean).join(' ');
}

/**
 * Gilt die Originalzeile noch? Nur wenn der Nutzer Menge und Einheit seit der Zuordnung nicht geändert hat.
 * Sonst entsteht der freie Text aus den aktuellen Angaben, damit keine Änderung still verloren geht.
 */
function originalNochGueltig(zeile: Zeile, zutat: Zutat): boolean {
  if (!zeile.text.trim()) {
    return false;
  }
  const vorschlag = mengeFuerZuordnung(zerlegeZutat(zeile.text), zutat);
  if (!vorschlag) {
    return zeile.menge.trim() === '' || zeile.einheit === 'nach Geschmack';
  }
  return vorschlag.einheit === zeile.einheit && Math.abs(vorschlag.menge - leseMenge(zeile.menge)) < 0.01;
}

/**
 * Text einer Zeile, deren Zutat der Katalog nicht mehr kennt. Ohne Originalzeile entsteht er aus den
 * gespeicherten Angaben, damit beim Umwandeln in freien Text nichts verloren geht.
 */
function ersatztext(zeile: Zeile): string {
  if (zeile.text.trim()) {
    return zeile.text;
  }
  const id = zeile.zutatId ?? '';
  return zeile.einheit === 'nach Geschmack'
    ? `${id} ${de.mengen.nachGeschmack}`
    : [zeile.menge.trim(), zeile.einheit, id].filter(Boolean).join(' ');
}

/** Mehrere Rezepte zur Wahl, mit dem Stand des Entwurfs, als die Auswahl erschien. */
type Wahl = { rezepte: Rohrezept[]; link: string; entwurf: string };

function einheitName(einheit: Rezepteinheit, zutat: Zutat): string {
  if (einheit === 'nach Geschmack') {
    return de.mengen.nachGeschmack;
  }
  return einheit === 'Stück' && zutat.stueck_name ? zutat.stueck_name : einheit;
}

/** Eigenes Rezept anlegen, aus einem Link holen oder ändern (Regeln I1 bis I5). */
export default function Eigenes() {
  const router = useRouter();
  const farben = useFarben();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { katalog, zutaten } = useDaten();
  const { zustand, aktion } = useStore();
  const vorhanden = id ? zustand.eigeneRezepte.find((r) => r.id === id) : undefined;

  const [link, setLink] = useState(vorhanden?.quellenlink ?? '');
  // Die Quelle gehört zu den eingelesenen Daten, nicht zum Eingabefeld. Sie wechselt nur mit einem neuen Import.
  const [importQuelle, setImportQuelle] = useState<string | undefined>(undefined);
  const [mengeFehlt, setMengeFehlt] = useState(false);
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState<Importfehler | null>(null);
  const [meldung, setMeldung] = useState('');
  const [titel, setTitel] = useState(vorhanden?.titel ?? '');
  const [mahlzeit, setMahlzeit] = useState<Mahlzeit>(vorhanden?.mahlzeit ?? 'Abendessen');
  const [minuten, setMinuten] = useState(vorhanden?.minuten ? String(vorhanden.minuten) : '');
  const [portionen, setPortionen] = useState(vorhanden?.portionen ?? zustand.einstellungen.personen);
  const [ernaehrung, setErnaehrung] = useState<string[]>(vorhanden?.ernaehrung ?? []);
  const [zeilen, setZeilen] = useState<Zeile[]>(() => (vorhanden ? zeilenAus(vorhanden) : [leereZeile()]));
  const [schritte, setSchritte] = useState<Schrittzeile[]>(() =>
    vorhanden
      ? vorhanden.schritte.map((s) => ({ schluessel: neueId(), text: s.text, timer_sekunden: s.timer_sekunden }))
      : [{ schluessel: neueId(), text: '' }]
  );
  const [titelFehlt, setTitelFehlt] = useState(false);
  const [inhaltFehlt, setInhaltFehlt] = useState(false);
  const [loeschen, setLoeschen] = useState(false);
  // Unsichere Portionen aus dem Import: Hinweis, bis der Nutzer sie bestätigt (I2, M2).
  const [portionenPruefen, setPortionenPruefen] = useState<string | null>(null);
  const [portionenOffen, setPortionenOffen] = useState(false);
  // Mehrere Rezepte auf der Seite: Der Nutzer wählt eines (I1).
  const [wahl, setWahl] = useState<Wahl | null>(null);
  // Ein Abruf, der fertig wurde, nachdem der Nutzer den Entwurf geändert hat. Er ersetzt nichts ungefragt.
  const [wartend, setWartend] = useState<Exclude<Importergebnis, { fehler: unknown }> | null>(null);

  // Der aktuelle Entwurf als Text, um zu erkennen, ob er sich während eines Abrufs geändert hat.
  const entwurf = JSON.stringify([titel, mahlzeit, minuten, portionen, ernaehrung, zeilen, schritte]);
  const entwurfJetzt = useRef(entwurf);
  useEffect(() => {
    entwurfJetzt.current = entwurf;
  }, [entwurf]);
  const abruf = useRef(0);

  const aendereZeile = (schluessel: string, teile: Partial<Zeile>) =>
    setZeilen((alt) => alt.map((z) => (z.schluessel === schluessel ? { ...z, ...teile } : z)));

  /**
   * Ein neues Rezept von der Seite ersetzt den ganzen Entwurf. Was der Nutzer zum vorigen Entwurf
   * angegeben hat (Ernährungsformen, Mahlzeit), gilt nicht für ein anderes Rezept und wird zurückgesetzt.
   */
  const uebernimm = (rezept: Rohrezept, quelle: string) => {
    const neueZeilen = rezept.zutaten.map((text) => zeileAusText(text, zutaten));
    setLink(quelle);
    setImportQuelle(quelle);
    setTitel(rezept.titel);
    setMahlzeit('Abendessen');
    setErnaehrung([]);
    setPortionen(rezept.portionen);
    setMinuten(rezept.minuten ? String(rezept.minuten) : '');
    setZeilen(neueZeilen.length > 0 ? neueZeilen : [leereZeile()]);
    setSchritte(
      rezept.schritte.length > 0
        ? rezept.schritte.map((text) => ({ schluessel: neueId(), text }))
        : [{ schluessel: neueId(), text: '' }]
    );
    setPortionenPruefen(
      rezept.portionenQuelle !== undefined
        ? de.eigenes.portionenZuViele(rezept.portionenQuelle, MAX_REZEPTPORTIONEN)
        : rezept.portionenUnsicher
          ? de.eigenes.portionenPruefen
          : null
    );
    setPortionenOffen(false);
    setTitelFehlt(false);
    setInhaltFehlt(false);
    setMengeFehlt(false);
    setWahl(null);
    setWartend(null);
    const zugeordnet = neueZeilen.filter((z) => z.zutatId).length;
    const mitMenge = rezept.schritte.filter((text) => festeMengeIn(text, zutaten)).length;
    setMeldung(
      de.eigenes.gefunden(zugeordnet, neueZeilen.length - zugeordnet) +
        (mitMenge > 0 ? ` ${de.eigenes.schritteMitMenge(mitMenge)}` : '') +
        (rezept.gekuerzt ? ` ${de.eigenes.gekuerzt}` : '')
    );
  };

  const anwenden = (ergebnis: Exclude<Importergebnis, { fehler: unknown }>) => {
    setWartend(null);
    if ('auswahl' in ergebnis) {
      setWahl({ rezepte: ergebnis.auswahl, link: ergebnis.link, entwurf: entwurfJetzt.current });
      return;
    }
    uebernimm(ergebnis.rezept, ergebnis.link);
  };

  const holen = async () => {
    const nummer = abruf.current + 1;
    abruf.current = nummer;
    const vorher = entwurfJetzt.current;
    setLaedt(true);
    setFehler(null);
    // Die Hinweise zum schon eingelesenen Entwurf bleiben stehen, bis ein neuer Abruf gelingt.
    let ergebnis: Importergebnis;
    try {
      ergebnis = await importiere(link);
    } catch {
      ergebnis = { fehler: 'keineDaten' };
    } finally {
      setLaedt(false);
    }
    if (nummer !== abruf.current) {
      return;
    }
    if ('fehler' in ergebnis) {
      setFehler(ergebnis.fehler);
      return;
    }
    // Hat der Nutzer während des Abrufs etwas geändert, entscheidet er, ob das Ergebnis den Entwurf ersetzt.
    if (entwurfJetzt.current !== vorher) {
      setWartend(ergebnis);
      return;
    }
    anwenden(ergebnis);
  };

  // Laufende Timer hängen an den alten Schritten. Ihre Mitteilungen dürfen nicht übrig bleiben,
  // auch nicht die eines Starts, der gerade noch geplant wird.
  const verwerfeTimer = (rezeptId: string) => beendeTimerVon(rezeptId, zustand.timer);

  const speichern = () => {
    const frei = zeilen.filter((z) => !z.zutatId);
    const rezept = pruefeEigenesRezept({
      id: vorhanden?.id ?? `${EIGEN_PRAEFIX}${neueId()}`,
      titel,
      mahlzeit,
      minuten: Number(minuten) || 0,
      portionen,
      ernaehrung,
      zutaten: zeilen
        .filter((z) => z.zutatId)
        .map((z) => ({
          zutat_id: z.zutatId as string,
          menge: mengeAus(z),
          einheit: z.einheit,
          ...(z.text.trim() ? { original: z.text } : {}),
        })),
      freie_zutaten: frei.map((z) => z.text),
      freie_ids: frei.map((z) => z.schluessel),
      schritte: schritte.map((s) => ({ text: s.text, timer_sekunden: s.timer_sekunden })),
      // Die Quelle ist die Adresse, von der die Daten wirklich kamen, oder die schon gespeicherte.
      quellenlink: importQuelle ?? vorhanden?.quellenlink,
    });
    const ohneZahl = zeilen.some((z) => z.zutatId && !ohneMenge(z.einheit) && !(leseMenge(z.menge) > 0));
    const ohneTitel = !titel.trim();
    const ohneInhalt = !zeilen.some((z) => z.zutatId || z.text.trim()) && !schritte.some((s) => s.text.trim());
    setMengeFehlt(ohneZahl);
    setTitelFehlt(ohneTitel);
    setInhaltFehlt(ohneInhalt);
    setPortionenOffen(portionenPruefen !== null);
    if (!rezept || ohneZahl || ohneTitel || ohneInhalt || portionenPruefen !== null) {
      return;
    }
    verwerfeTimer(rezept.id);
    aktion({ typ: 'eigenesRezeptSpeichern', rezept });
    router.back();
  };

  return (
    <ScrollView style={styles.seite} contentContainerStyle={styles.inhalt} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: vorhanden ? de.eigenes.titelAendern : de.eigenes.titelNeu }} />

      {vorhanden ? null : (
        <Karte style={styles.block}>
          <Text style={styles.label}>{de.eigenes.link}</Text>
          <TextInput
            value={link}
            onChangeText={setLink}
            placeholder={de.eigenes.linkPlatzhalter}
            placeholderTextColor={Basis.textGedaempft}
            accessibilityLabel={de.eigenes.link}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            style={styles.eingabe}
          />
          <Knopf
            titel={laedt ? de.eigenes.laedt : de.eigenes.importieren}
            art="neben"
            deaktiviert={laedt || !link.trim()}
            onPress={() => {
              void holen();
            }}
          />
          {fehler ? (
            <Text style={[styles.hinweis, { color: Basis.warnung }]} accessibilityLiveRegion="polite">
              {de.eigenes.fehler[fehler]}
            </Text>
          ) : null}
          {meldung ? (
            <Text style={[styles.hinweis, { color: farben.primaer }]} accessibilityLiveRegion="polite">
              {meldung}
            </Text>
          ) : null}
          {wartend ? (
            <View style={styles.block}>
              <Text style={[styles.hinweis, { color: Basis.warnung }]} accessibilityLiveRegion="polite">
                {de.eigenes.importWartet}
              </Text>
              <Knopf titel={de.eigenes.importErsetzen} art="neben" onPress={() => anwenden(wartend)} />
              <Knopf titel={de.eigenes.importBehalten} art="neben" onPress={() => setWartend(null)} />
            </View>
          ) : null}
          {wahl ? (
            <View style={styles.block}>
              <Text style={styles.label} accessibilityLiveRegion="polite">
                {de.eigenes.mehrere}
              </Text>
              {wahl.rezepte.map((rezept, stelle) => (
                <Knopf
                  key={`${stelle}-${rezept.titel}`}
                  titel={rezept.titel}
                  art="neben"
                  onPress={() => {
                    // Wurde der Entwurf geändert, seit die Auswahl erschien, fragt die App vor dem Ersetzen.
                    if (entwurfJetzt.current !== wahl.entwurf) {
                      setWahl(null);
                      setWartend({ rezept, link: wahl.link });
                      return;
                    }
                    uebernimm(rezept, wahl.link);
                  }}
                />
              ))}
            </View>
          ) : null}
          <Text style={styles.hinweis}>{de.eigenes.importHinweis}</Text>
        </Karte>
      )}

      <Karte style={styles.block}>
        <Text style={styles.label}>{de.eigenes.name}</Text>
        <TextInput
          value={titel}
          onChangeText={setTitel}
          accessibilityLabel={de.eigenes.name}
          maxLength={120}
          style={styles.eingabe}
        />
        <Text style={styles.label}>{de.eigenes.mahlzeit}</Text>
        <View style={styles.chips}>
          {MAHLZEITEN.map((m) => (
            <Chip key={m} titel={m} aktiv={m === mahlzeit} onPress={() => setMahlzeit(m)} />
          ))}
        </View>
        <View style={styles.zeile}>
          <Text style={styles.label}>{de.eigenes.portionen}</Text>
          <Zaehler
            wert={portionen}
            min={MIN_PERSONEN}
            max={MAX_REZEPTPORTIONEN}
            onAendern={setPortionen}
            beschriftung={de.eigenes.portionen}
          />
        </View>
        {portionenPruefen ? (
          <View style={styles.block}>
            <Text style={[styles.hinweis, { color: Basis.warnung }]} accessibilityLiveRegion="polite">
              {portionenPruefen}
            </Text>
            <Knopf
              titel={de.eigenes.portionenStimmen}
              art="neben"
              onPress={() => {
                setPortionenPruefen(null);
                setPortionenOffen(false);
              }}
            />
          </View>
        ) : null}
        <View style={styles.zeile}>
          <Text style={styles.label}>{de.eigenes.minuten}</Text>
          <TextInput
            value={minuten}
            onChangeText={(text) => setMinuten(text.replace(/[^0-9]/g, '').slice(0, 4))}
            accessibilityLabel={de.eigenes.minuten}
            keyboardType="number-pad"
            style={[styles.eingabe, styles.kurz]}
          />
        </View>
        <Text style={styles.label}>{de.eigenes.ernaehrung}</Text>
        <View style={styles.chips}>
          {ERNAEHRUNGSFORMEN.map((form) => (
            <Chip
              key={form}
              titel={form}
              aktiv={ernaehrung.includes(form)}
              onPress={() =>
                setErnaehrung((alt) => (alt.includes(form) ? alt.filter((f) => f !== form) : [...alt, form]))
              }
            />
          ))}
        </View>
      </Karte>

      <Abschnitt titel={de.eigenes.zutaten}>
        {zeilen.map((zeile) => {
          const zutat = zeile.zutatId ? katalog.get(zeile.zutatId) : undefined;
          const treffer = zutat ? [] : sucheZutaten(zeile.text, zutaten);
          // Auswahl aus dem Katalog. Menge und Einheit nur übernehmen, wenn sie zur Zutat passen.
          const zuordnen = (kandidat: Zutat) => {
            const menge = mengeFuerZuordnung(zerlegeZutat(zeile.text), kandidat);
            aendereZeile(zeile.schluessel, {
              zutatId: kandidat.id,
              menge: menge ? formatiereZahl(Math.round(menge.menge * 100) / 100) : '',
              einheit: menge ? menge.einheit : kandidat.basis_einheit,
            });
          };
          const vorschlaege =
            treffer.length > 0 ? (
              <View style={styles.chips}>
                <Text style={styles.hinweis}>{de.eigenes.zuordnen}</Text>
                {treffer.map((kandidat) => (
                  <Chip key={kandidat.id} titel={kandidat.name} onPress={() => zuordnen(kandidat)} />
                ))}
              </View>
            ) : null;
          if (zeile.zutatId && !zutat) {
            // Die Zutat fehlt nach einem Katalogupdate. Die Zeile bleibt unverändert gespeichert,
            // bis der Nutzer sie bewusst neu zuordnet, als freien Text behält oder entfernt (S8-2, I5).
            return (
              <Karte key={zeile.schluessel} style={styles.block}>
                <View style={styles.zeile}>
                  <Text style={[styles.hinweis, styles.flex, { color: Basis.warnung }]}>
                    {de.eigenes.zutatFehlt(ersatztext(zeile))}
                  </Text>
                  <Entfernen
                    name={ersatztext(zeile)}
                    onPress={() => setZeilen((alt) => alt.filter((z) => z.schluessel !== zeile.schluessel))}
                  />
                </View>
                {vorschlaege}
                <Knopf
                  titel={de.eigenes.loesen}
                  art="neben"
                  onPress={() =>
                    aendereZeile(zeile.schluessel, {
                      zutatId: undefined,
                      schluessel: neueId(),
                      text: ersatztext(zeile),
                      menge: '',
                      einheit: 'g',
                    })
                  }
                />
              </Karte>
            );
          }
          return (
            <Karte key={zeile.schluessel} style={styles.block}>
              {zutat ? (
                <>
                  <View style={styles.zeile}>
                    <Text style={styles.zutat}>{zutat.name}</Text>
                    <Entfernen
                      name={zutat.name}
                      onPress={() => setZeilen((alt) => alt.filter((z) => z.schluessel !== zeile.schluessel))}
                    />
                  </View>
                  {zeile.text ? <Text style={styles.hinweis}>{zeile.text}</Text> : null}
                  <View style={styles.zeile}>
                    {zeile.einheit === 'nach Geschmack' ? null : (
                      <TextInput
                        value={zeile.menge}
                        onChangeText={(menge) => aendereZeile(zeile.schluessel, { menge })}
                        placeholder={de.eigenes.menge}
                        placeholderTextColor={Basis.textGedaempft}
                        accessibilityLabel={`${de.eigenes.menge} ${zutat.name}`}
                        keyboardType="numbers-and-punctuation"
                        maxLength={7}
                        style={[styles.eingabe, styles.kurz]}
                      />
                    )}
                    <View style={[styles.chips, styles.flex]}>
                      {erlaubteEinheiten(zutat).map((einheit) => (
                        <Chip
                          key={einheit}
                          titel={einheitName(einheit, zutat)}
                          aktiv={einheit === zeile.einheit}
                          onPress={() => aendereZeile(zeile.schluessel, { einheit })}
                        />
                      ))}
                    </View>
                  </View>
                  <Knopf
                    titel={de.eigenes.loesen}
                    art="neben"
                    onPress={() =>
                      aendereZeile(zeile.schluessel, {
                        zutatId: undefined,
                        // Eine freie Zeile bekommt eine neue Kennung. Der Originaltext der Quelle bleibt.
                        schluessel: neueId(),
                        text: originalNochGueltig(zeile, zutat) ? zeile.text : textAusZuordnung(zeile, zutat),
                      })
                    }
                  />
                </>
              ) : (
                <>
                  <View style={styles.zeile}>
                    <TextInput
                      value={zeile.text}
                      onChangeText={(text) => aendereZeile(zeile.schluessel, { text })}
                      placeholder={de.eigenes.zutatPlatzhalter}
                      placeholderTextColor={Basis.textGedaempft}
                      accessibilityLabel={de.eigenes.zutaten}
                      maxLength={160}
                      style={[styles.eingabe, styles.flex]}
                    />
                    <Entfernen
                      name={zeile.text}
                      onPress={() => setZeilen((alt) => alt.filter((z) => z.schluessel !== zeile.schluessel))}
                    />
                  </View>
                  {vorschlaege}
                  {zeile.text.trim() ? <Text style={styles.hinweis}>{de.eigenes.freiHinweis}</Text> : null}
                </>
              )}
            </Karte>
          );
        })}
        <Knopf
          titel={de.eigenes.zutatHinzu}
          art="neben"
          onPress={() => setZeilen((alt) => [...alt, leereZeile()])}
        />
      </Abschnitt>

      <Abschnitt titel={de.eigenes.schritte}>
        {schritte.map((schritt, index) => (
          <View key={schritt.schluessel} style={styles.block}>
            <View style={styles.zeile}>
              <Text style={[styles.nummer, { color: farben.primaer }]}>{index + 1}</Text>
              <TextInput
                value={schritt.text}
                onChangeText={(text) =>
                  setSchritte((alt) => alt.map((s) => (s.schluessel === schritt.schluessel ? { ...s, text } : s)))
                }
                placeholder={de.eigenes.schrittPlatzhalter}
                placeholderTextColor={Basis.textGedaempft}
                accessibilityLabel={de.kochen.schritt(index + 1, schritte.length)}
                multiline
                maxLength={600}
                style={[styles.eingabe, styles.flex, styles.mehrzeilig]}
              />
              <Entfernen
                name={de.kochen.schritt(index + 1, schritte.length)}
                onPress={() => setSchritte((alt) => alt.filter((s) => s.schluessel !== schritt.schluessel))}
              />
            </View>
            {festeMengeIn(schritt.text, zutaten) ? (
              <Text style={[styles.hinweis, { color: Basis.warnung }]}>{de.eigenes.schrittMenge}</Text>
            ) : null}
          </View>
        ))}
        <Knopf
          titel={de.eigenes.schrittHinzu}
          art="neben"
          onPress={() => setSchritte((alt) => [...alt, { schluessel: neueId(), text: '' }])}
        />
      </Abschnitt>

      {mengeFehlt ? (
        <Text style={[styles.hinweis, { color: Basis.warnung }]} accessibilityLiveRegion="polite">
          {de.eigenes.mengeFehlt}
        </Text>
      ) : null}
      {titelFehlt ? (
        <Text style={[styles.hinweis, { color: Basis.warnung }]} accessibilityLiveRegion="polite">
          {de.eigenes.titelFehlt}
        </Text>
      ) : null}
      {inhaltFehlt ? (
        <Text style={[styles.hinweis, { color: Basis.warnung }]} accessibilityLiveRegion="polite">
          {de.eigenes.inhaltFehlt}
        </Text>
      ) : null}
      {portionenOffen ? (
        <Text style={[styles.hinweis, { color: Basis.warnung }]} accessibilityLiveRegion="polite">
          {de.eigenes.portionenOffen}
        </Text>
      ) : null}
      <Knopf titel={de.eigenes.speichern} onPress={speichern} />

      {vorhanden ? (
        loeschen ? (
          <Karte style={styles.block}>
            <Text style={styles.label}>{de.eigenes.loeschenFrage}</Text>
            <Knopf
              titel={de.eigenes.loeschenJa}
              art="warnung"
              onPress={() => {
                verwerfeTimer(vorhanden.id);
                aktion({ typ: 'eigenesRezeptLoeschen', id: vorhanden.id });
                router.dismissTo('/rezepte');
              }}
            />
          </Karte>
        ) : (
          <Knopf titel={de.eigenes.loeschen} art="warnung" onPress={() => setLoeschen(true)} />
        )
      ) : null}
    </ScrollView>
  );
}

function Entfernen({ name, onPress }: { name: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${de.eigenes.entfernen}: ${name}`}
      hitSlop={10}
      style={styles.weg}>
      <Text style={styles.wegText}>✕</Text>
    </Pressable>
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
  block: {
    gap: Abstand.s,
  },
  zeile: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Abstand.s,
  },
  flex: {
    flex: 1,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Abstand.s,
  },
  label: {
    fontFamily: Schrift.textFett,
    fontSize: 15,
    color: Basis.text,
  },
  zutat: {
    flex: 1,
    fontFamily: Schrift.textFett,
    fontSize: 17,
    color: Basis.text,
  },
  eingabe: {
    minHeight: 48,
    borderRadius: Radius.knopf,
    borderWidth: 1,
    borderColor: Basis.linie,
    backgroundColor: Basis.hintergrund,
    paddingHorizontal: Abstand.m,
    paddingVertical: Abstand.s,
    fontFamily: Schrift.text,
    fontSize: 17,
    color: Basis.text,
  },
  kurz: {
    minWidth: 96,
  },
  mehrzeilig: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  nummer: {
    width: 20,
    fontFamily: Schrift.textFett,
    fontSize: 17,
  },
  hinweis: {
    fontFamily: Schrift.text,
    fontSize: 14,
    lineHeight: 20,
    color: Basis.textGedaempft,
  },
  weg: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wegText: {
    fontSize: 18,
    color: Basis.textGedaempft,
  },
});
