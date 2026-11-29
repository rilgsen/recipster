import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { de } from '@/i18n/de';
import { istTag } from '@/lib/datum';
import { alsKarte, MITGELIEFERTE_ZUTATEN, type Rezept } from '@/lib/rezepte';
import { ausGespeichertem, pruefeGrundform, reduziere, STARTZUSTAND, type Aktion, type Zustand } from '@/lib/zustand';
import { SICHERUNG, SICHERUNG_LEER } from '@/store/speicher';
import { useStore, ZustandsAnbieter } from '@/store/store';

/**
 * Laden und Speichern nach der dritten Prüfrunde (Codex BMAD und Gemini Goldfish, 29.11.2026).
 * Regel: docs/spec.md §2 „Laden“ und docs/entscheidungen/0002-datenhaltung.md.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: () => [true, null] }));
jest.mock('@/lib/mitteilungen', () => ({
  richteMitteilungenEin: jest.fn(),
  holeErlaubnis: jest.fn(async () => 'ja'),
  leseErlaubnis: jest.fn(async () => 'ja'),
  planeMitteilung: jest.fn(async () => true),
  storniereMitteilung: jest.fn(async () => true),
  ausstehendeMitteilungen: jest.fn(async () => []),
}));
jest.setTimeout(30_000);

const SCHLUESSEL = 'recipster.zustand.v1';
const GESPEICHERT: Zustand = {
  ...STARTZUSTAND,
  plan: [
    { id: 'p1', datum: '2026-12-01', mahlzeit: 'Abendessen', rezeptId: 'shakshuka-feta', portionen: 4, gekocht: false },
  ],
  vorrat: { ei: { vorhanden: true, gekauftAm: '2026-11-28' } },
};

const EIGENES: Rezept = {
  id: 'eigen-x',
  titel: 'Linsensuppe',
  schwerpunkt: [],
  ernaehrung: ['vegan'],
  tags: [],
  mahlzeit: 'Mittagessen',
  minuten: 30,
  portionen: 4,
  zutaten: [
    { zutat_id: 'ei', menge: 2, einheit: 'Stück' },
    { zutat_id: 'salz', menge: 0, einheit: 'nach Geschmack' },
  ],
  schritte: [{ text: 'Kochen', timer_sekunden: 600 }, { text: 'Essen' }],
  quelle: 'import',
  quellenlink: 'https://example.org/suppe',
  freie_zutaten: ['1 Becher Schmand'],
};

function Probe() {
  const { zustand } = useStore();
  return <Text>{`plan:${zustand.plan.length}`}</Text>;
}

async function starte() {
  await render(
    <ZustandsAnbieter>
      <Probe />
    </ZustandsAnbieter>
  );
}

const setItem = () => AsyncStorage.setItem as jest.Mock;

/** Ein gespeicherter Text, der zum Ladefehler führen muss: nichts wird geschrieben, der Text bleibt. */
async function erwarteLadefehler(text: string, hinweis: string) {
  await AsyncStorage.setItem(SCHLUESSEL, text);
  setItem().mockClear();
  await starte();
  await screen.findByText(de.ladefehler.titel);
  expect(screen.getByText(hinweis)).toBeTruthy();
  expect(screen.queryByText(/plan:/)).toBeNull();
  // Kurz warten, damit ein Speichereffekt Gelegenheit hätte zu laufen.
  await new Promise((weiter) => setTimeout(weiter, 30));
  expect(setItem()).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem(SCHLUESSEL)).toBe(text);
}

beforeEach(async () => {
  await AsyncStorage.clear();
  setItem().mockClear();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('Ladefehler statt Überschreiben (Codex Blocker B, Gemini H3)', () => {
  it.each([
    ['ein JSON-Array', '[]'],
    ['ein Array mit Inhalt', JSON.stringify([GESPEICHERT])],
    ['eine Zahl', '5'],
    ['ein Text', '"hallo"'],
    ['null', 'null'],
    ['unlesbarer Text', '{kaputt'],
  ])('sperrt bei %s als Wurzel', async (_name, text) => {
    await erwarteLadefehler(text, de.ladefehler.text.format);
  });

  it('sperrt ohne Versionsangabe', async () => {
    const { version: _weg, ...ohne } = GESPEICHERT;
    await erwarteLadefehler(JSON.stringify(ohne), de.ladefehler.text.format);
  });

  it('sperrt bei einer neueren Version und sagt, dass die App zu alt ist', async () => {
    await erwarteLadefehler(JSON.stringify({ ...GESPEICHERT, version: 2 }), de.ladefehler.text.neuer);
  });

  it('sperrt bei einem neueren Datenstand, statt dessen Felder beim Speichern abzuschneiden', async () => {
    await erwarteLadefehler(JSON.stringify({ ...GESPEICHERT, datenstand: 99 }), de.ladefehler.text.neuer);
  });

  it.each([
    ['plan als Objekt', { plan: { p1: GESPEICHERT.plan[0] } }],
    ['vorrat als Liste', { vorrat: [] }],
    ['einstellungen als Liste', { einstellungen: [] }],
    ['eigeneRezepte als Objekt', { eigeneRezepte: {} }],
    ['timer als Zahl', { timer: 3 }],
    ['einkaufAbgehakt als null', { einkaufAbgehakt: null }],
    ['datenstand als Text', { datenstand: 'zwei' }],
    ['datenstand als Bruch', { datenstand: 1.5 }],
  ])('sperrt bei falscher Grundstruktur: %s', async (_name, kaputt) => {
    await erwarteLadefehler(JSON.stringify({ ...GESPEICHERT, ...kaputt }), de.ladefehler.text.format);
  });

  it('nennt bei einem Lesefehler des Speichers den passenden Grund', async () => {
    await AsyncStorage.setItem(SCHLUESSEL, JSON.stringify(GESPEICHERT));
    setItem().mockClear();
    (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(() => Promise.reject(new Error('nicht bereit')));
    await starte();
    await screen.findByText(de.ladefehler.text.lesen);
    await new Promise((weiter) => setTimeout(weiter, 30));
    expect(setItem()).not.toHaveBeenCalled();
  });

  it('sichert die Rohdaten, bevor „Leer beginnen“ sie ersetzt', async () => {
    const roh = JSON.stringify({ ...GESPEICHERT, version: 2 });
    await AsyncStorage.setItem(SCHLUESSEL, roh);
    await starte();
    setItem().mockClear();
    await fireEvent.press(await screen.findByText(de.ladefehler.leerBeginnen));
    await screen.findByText('plan:0');
    await waitFor(async () => expect(JSON.parse((await AsyncStorage.getItem(SCHLUESSEL)) as string).plan).toEqual([]));
    expect(await AsyncStorage.getItem(SICHERUNG_LEER)).toBe(roh);
    // Reihenfolge: erst die Sicherung, dann der leere Stand.
    const schluessel = setItem().mock.calls.map(([k]) => k);
    expect(schluessel.indexOf(SICHERUNG_LEER)).toBeGreaterThanOrEqual(0);
    expect(schluessel.indexOf(SICHERUNG_LEER)).toBeLessThan(schluessel.indexOf(SCHLUESSEL));
  });

  it('lässt die Wahl, wenn die Sicherung vor „Leer beginnen“ scheitert, und überschreibt dann nichts', async () => {
    const roh = '{kaputt';
    await AsyncStorage.setItem(SCHLUESSEL, roh);
    await starte();
    setItem().mockImplementationOnce(async () => {
      throw new Error('voll');
    });
    await fireEvent.press(await screen.findByText(de.ladefehler.leerBeginnen));
    await screen.findByText(de.ladefehler.sicherungFehlt);
    expect(await AsyncStorage.getItem(SCHLUESSEL)).toBe(roh);
    // Zweiter, bewusster Tipp: jetzt ohne Sicherung leer beginnen.
    await fireEvent.press(screen.getByText(de.ladefehler.leerOhneSicherung));
    await screen.findByText('plan:0');
  });
});

describe('Sicherung und Knöpfe', () => {
  it('sperrt „Erneut laden“, solange die Sicherung vor „Leer beginnen“ läuft', async () => {
    const roh = JSON.stringify({ ...GESPEICHERT, version: 2 });
    await AsyncStorage.setItem(SCHLUESSEL, roh);
    await starte();
    await screen.findByText(de.ladefehler.titel);
    const echt = setItem().getMockImplementation() as (k: string, v: string) => Promise<void>;
    let freigeben: () => void = () => {};
    setItem().mockImplementationOnce(
      (k: string, v: string) =>
        new Promise<void>((fertig) => {
          freigeben = () => void echt(k, v).then(fertig);
        })
    );
    const getItem = AsyncStorage.getItem as jest.Mock;
    await fireEvent.press(screen.getByText(de.ladefehler.leerBeginnen));
    const leseVorher = getItem.mock.calls.length;
    await fireEvent.press(screen.getByText(de.ladefehler.neuLaden));
    expect(getItem.mock.calls.length).toBe(leseVorher);
    expect(screen.getByRole('button', { name: de.ladefehler.neuLaden })).toBeDisabled();
    await act(async () => {
      freigeben();
    });
    await screen.findByText('plan:0');
  });

  it('überschreibt beim Heilen nie die Sicherung von „Leer beginnen“', async () => {
    const original = JSON.stringify({ ...GESPEICHERT, version: 2 });
    await AsyncStorage.setItem(SCHLUESSEL, original);
    await starte();
    await fireEvent.press(await screen.findByText(de.ladefehler.leerBeginnen));
    await screen.findByText('plan:0');
    screen.unmount();
    // Später: ein Stand mit kaputtem Eintrag wird geheilt.
    const kaputt = JSON.stringify({ ...STARTZUSTAND, plan: [{ id: 'x' }] });
    await AsyncStorage.setItem(SCHLUESSEL, kaputt);
    await starte();
    await screen.findByText('plan:0');
    await waitFor(async () => expect(await AsyncStorage.getItem(SICHERUNG)).toBe(kaputt));
    expect(await AsyncStorage.getItem(SICHERUNG_LEER)).toBe(original);
  });
});

describe('Ladefehler in der ganzen App', () => {
  it('zeigt bei einem gespeicherten Array den Ladefehler statt der App und schreibt nichts', async () => {
    await AsyncStorage.setItem(SCHLUESSEL, '[]');
    setItem().mockClear();
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await screen.findByText(de.ladefehler.titel);
    expect(screen.queryByText(de.einkauf.titel)).toBeNull();
    // renderRouter stellt auf künstliche Zeitgeber um. Ausstehende Effekte hier gesammelt ausführen.
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    expect(setItem()).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(SCHLUESSEL)).toBe('[]');
  });
});

describe('Einzelne kaputte Einträge in gültiger Grundform', () => {
  it('lädt den Rest, sichert vorher die Rohdaten und meldet keinen Ladefehler', async () => {
    const roh = JSON.stringify({ ...GESPEICHERT, plan: [...GESPEICHERT.plan, { id: 'kaputt' }] });
    await AsyncStorage.setItem(SCHLUESSEL, roh);
    await starte();
    await screen.findByText('plan:1');
    await waitFor(async () => expect(await AsyncStorage.getItem(SICHERUNG)).toBe(roh));
  });

  it('legt bei unveränderten Daten keine Sicherung an', async () => {
    await AsyncStorage.setItem(SCHLUESSEL, JSON.stringify(ausGespeichertem(GESPEICHERT)));
    await starte();
    await screen.findByText('plan:1');
    await waitFor(() => expect(setItem()).toHaveBeenCalled());
    expect(await AsyncStorage.getItem(SICHERUNG)).toBeNull();
  });

  it('startet leer und speichert, wenn noch nichts gespeichert ist', async () => {
    await starte();
    await screen.findByText('plan:0');
    await waitFor(() => expect(setItem()).toHaveBeenCalled());
    expect(await AsyncStorage.getItem(SICHERUNG)).toBeNull();
  });
});

describe('pruefeGrundform', () => {
  it('lässt gültige Stände und ältere Stände ohne datenstand durch', () => {
    expect(pruefeGrundform(JSON.parse(JSON.stringify(STARTZUSTAND)))).toBeNull();
    const { datenstand: _weg, ...alt } = STARTZUSTAND;
    expect(pruefeGrundform(alt)).toBeNull();
    // Fehlende Tabellen sind kein Fehler: Ältere Stände kannten sie noch nicht.
    expect(pruefeGrundform({ version: 1 })).toBeNull();
    const nurVersion = ausGespeichertem({ version: 1 });
    expect(nurVersion.plan).toEqual([]);
    expect(nurVersion.vorrat).toEqual({});
    expect(nurVersion.eigeneRezepte).toEqual([]);
    expect(nurVersion.einstellungen).toEqual(STARTZUSTAND.einstellungen);
  });
});

describe('Kalendertage beim Laden (Codex V3)', () => {
  it('erkennt nur echte Kalendertage', () => {
    expect(istTag('2026-02-28')).toBe(true);
    expect(istTag('2028-02-29')).toBe(true);
    for (const falsch of [
      '2026-02-30',
      '2026-02-29',
      '2026-13-01',
      '2026-00-10',
      '2026-04-31',
      '0099-01-01',
      '2026-1-01',
      20261201,
      null,
    ]) {
      expect(istTag(falsch)).toBe(false);
    }
  });

  it('verwirft unmögliche Tage einzeln, statt sie in den nächsten Monat zu schieben', () => {
    const geladen = ausGespeichertem({
      ...GESPEICHERT,
      vorrat: { ei: { vorhanden: true, gekauftAm: '2026-02-30' }, milch: { vorhanden: true, gekauftAm: '2026-02-27' } },
      rezeptstatus: { a: { zuletztGekocht: '2026-04-31', magIchNicht: true } },
      einkaufHaken: { ei: { menge: 4, einheit: 'Stück', bis: '2026-13-01' }, milch: { menge: 500, bis: '2026-12-01' } },
      plan: [
        ...GESPEICHERT.plan,
        { id: 'p2', datum: '2026-02-30', mahlzeit: 'Abendessen', rezeptId: 'x', portionen: 2, gekocht: false },
      ],
    });
    expect(geladen.vorrat.ei).toEqual({ vorhanden: true });
    expect(geladen.vorrat.milch).toEqual({ vorhanden: true, gekauftAm: '2026-02-27' });
    expect(geladen.rezeptstatus.a).toEqual({ magIchNicht: true });
    expect(geladen.einkaufHaken).toEqual({ milch: { menge: 500, bis: '2026-12-01' } });
    expect(geladen.plan.map((e) => e.id)).toEqual(['p1']);
  });
});

describe('Doppelte Kennungen beim Laden', () => {
  it('behält je Kennung nur den ersten Eintrag, damit eine Aktion nie zwei Einträge trifft', () => {
    const rezept = { id: 'eigen-1', titel: 'Suppe', zutaten: [], schritte: [{ text: 'Kochen' }], portionen: 2 };
    const geladen = ausGespeichertem({
      ...GESPEICHERT,
      plan: [GESPEICHERT.plan[0], { ...GESPEICHERT.plan[0], portionen: 6 }],
      einkaufHand: [
        { id: 'h1', text: 'Kaffee', abgehakt: false },
        { id: 'h1', text: 'Tee', abgehakt: true },
      ],
      eigeneRezepte: [rezept, { ...rezept, titel: 'Andere Suppe' }],
    });
    expect(geladen.plan).toHaveLength(1);
    expect(geladen.plan[0].portionen).toBe(4);
    expect(geladen.einkaufHand).toEqual([{ id: 'h1', text: 'Kaffee', abgehakt: false }]);
    expect(geladen.eigeneRezepte.map((r) => r.titel)).toEqual(['Suppe']);
  });
});

describe('Laden ist beim zweiten Mal ohne Wirkung', () => {
  it.each([
    [
      'alter Datenstand mit gelöschtem eigenen Rezept',
      {
        version: 1,
        datenstand: 1,
        plan: [{ ...GESPEICHERT.plan[0], rezeptId: 'eigen-weg', freiErledigt: ['Schmand'] }],
      },
    ],
    ['freiErledigt ohne Texte', { ...GESPEICHERT, plan: [{ ...GESPEICHERT.plan[0], freiErledigt: [1] }] }],
    [
      'kaputte Einträge überall',
      {
        ...GESPEICHERT,
        vorrat: { a: 5, b: { vorhanden: true, gekauftAm: '2026-02-30' } },
        einkaufHand: [null, { id: 'h', text: ' ' }],
      },
    ],
  ])('%s', (_name, roh) => {
    const einmal = JSON.parse(JSON.stringify(ausGespeichertem(roh)));
    expect(JSON.parse(JSON.stringify(ausGespeichertem(einmal)))).toEqual(einmal);
  });
});

describe('Gültige Daten übersteht das Laden unverändert', () => {
  it('ändert einen benutzten Zustand beim erneuten Laden nicht', () => {
    const schritte: Aktion[] = [
      { typ: 'personen', personen: 4 },
      { typ: 'ernaehrung', form: 'vegetarisch', aktiv: true },
      { typ: 'magIchNicht', rezeptId: 'a', aktiv: true },
      { typ: 'magIchNicht', rezeptId: 'b', aktiv: true },
      { typ: 'magIchNicht', rezeptId: 'b', aktiv: false },
      { typ: 'planHinzu', eintrag: GESPEICHERT.plan[0] },
      {
        typ: 'planHinzu',
        eintrag: { id: 'n', datum: '2026-12-02', mahlzeit: 'Snack', notiz: 'Obst', portionen: 2, gekocht: false },
      },
      { typ: 'einkaufHaken', zutatId: 'ei', aktiv: true, menge: 4, bis: '2026-12-07' },
      { typ: 'einkaufHaken', zutatId: 'salz', aktiv: true, menge: null, bis: '2026-12-07' },
      { typ: 'einkaufHandHinzu', id: 'h1', text: 'Kaffee' },
      { typ: 'einkaufHandHaken', id: 'h1', aktiv: true },
      { typ: 'vorratSetzen', zutatId: 'milch', vorhanden: true, heute: '2026-11-29' },
      { typ: 'vorratSetzen', zutatId: 'butter', vorhanden: false },
      { typ: 'gekocht', planId: 'p1', heute: '2026-12-01', aufgebraucht: ['milch'] },
      { typ: 'planVerschieben', id: 'n', datum: '2026-12-03', mahlzeit: 'Frühstück' },
      { typ: 'planPortionen', id: 'n', portionen: 3 },
      { typ: 'eigenesRezeptSpeichern', rezept: { ...EIGENES } },
      {
        typ: 'timerStart',
        timer: { id: 't1', rezeptId: 'eigen-x', schritt: 0, endeMs: 1_800_000_000_000, dauer: 600, mitteilung: 'geplant' },
        // Jedes Speichern des eigenen Rezepts beendet seinen Kochvorgang und zählt die Runde hoch.
        runde: 1,
      },
      {
        typ: 'timerStart',
        timer: { id: 't2', rezeptId: 'eigen-x', schritt: 1, endeMs: 1_800_000_000_000, dauer: 60, mitteilung: 'offen' },
        runde: 1,
      },
      { typ: 'timerStopp', id: 't2' },
      {
        typ: 'planHinzu',
        eintrag: {
          id: 'e',
          datum: '2026-12-04',
          mahlzeit: 'Abendessen',
          rezeptId: 'eigen-x',
          portionen: 2,
          gekocht: false,
        },
      },
      { typ: 'einkaufFreiHaken', planId: 'e', zeile: '0:1 Becher Schmand', aktiv: true },
      {
        typ: 'einkaufAbschliessen',
        heute: '2026-11-30',
        bis: '2026-12-07',
        kaufdatum: '2026-11-30',
        rezeptNach: alsKarte([EIGENES]),
        katalog: alsKarte(MITGELIEFERTE_ZUTATEN),
      },
      { typ: 'einkaufHaken', zutatId: 'milch', aktiv: true, menge: 500, einheit: 'ml', bis: '2026-12-07' },
      { typ: 'eigenesRezeptSpeichern', rezept: { ...EIGENES, titel: 'Linsensuppe mit Ei' } },
      {
        typ: 'timerStart',
        timer: { id: 't3', rezeptId: 'eigen-x', schritt: 0, endeMs: 1_800_000_000_000, dauer: 600, mitteilung: 'keine' },
        runde: 2,
      },
      { typ: 'kochwelt', id: 'avocado-1' },
      { typ: 'stummHinweisGesehen' },
      { typ: 'startGesehen' },
    ];
    const benutzt = schritte.reduce(reduziere, STARTZUSTAND);
    // Der Weg muss wirklich etwas hinterlassen haben, sonst prüft der Vergleich nur leere Tabellen.
    expect(benutzt.timer.map((t) => t.id)).toEqual(['t3']);
    expect(benutzt.plan.find((e) => e.id === 'e')?.freiErledigt).toEqual(['0:1 Becher Schmand']);
    expect(Object.keys(benutzt.einkaufHaken)).toEqual(['milch']);
    expect(Object.keys(benutzt.kaufzaehler).length).toBeGreaterThan(0);
    // kochrunde gilt nur für die Sitzung und beginnt nach dem Laden leer (Regel K2).
    const { kochrunde: _sitzung, ...gespeichert } = benutzt;
    const roh = JSON.parse(JSON.stringify({ ...gespeichert, kochrunde: {} }));
    expect(pruefeGrundform(roh)).toBeNull();
    expect(JSON.parse(JSON.stringify(ausGespeichertem(roh)))).toEqual(roh);
  });
});
