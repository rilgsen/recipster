import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { de } from '@/i18n/de';
import { alsTag } from '@/lib/datum';
import { formatiereZahl } from '@/lib/mengen';
import type { Rezept } from '@/lib/rezepte';
import { ausGespeichertem, pruefeGrundform, reduziere, STARTZUSTAND, zumSpeichern, type Zustand } from '@/lib/zustand';
import { ladeZustand, SICHERUNG, speichereZustand } from '@/store/speicher';

/**
 * Wege, die erst entstehen, wenn die fünf Bereiche der dritten Prüfrunde zusammenkommen
 * (Laden und Speichern, Einkauf, Kochmodus und Timer, Import und Editor, Planung und Oberfläche).
 * Jeder Test hier geht über mindestens zwei Bereiche.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: () => [true, null],
}));
jest.mock('@/lib/mitteilungen', () => ({
  richteMitteilungenEin: jest.fn(),
  holeErlaubnis: jest.fn(async () => 'ja'),
  leseErlaubnis: jest.fn(async () => 'ja'),
  planeMitteilung: jest.fn(async () => true),
  storniereMitteilung: jest.fn(async () => true),
  ausstehendeMitteilungen: jest.fn(async () => []),
}));

jest.setTimeout(60_000);

const SCHLUESSEL = 'recipster.zustand.v1';
const HEUTE = alsTag(new Date());

function eigenes(id: string, teile: Partial<Rezept>): Rezept {
  return {
    id,
    titel: `Eigenes ${id}`,
    schwerpunkt: [],
    ernaehrung: [],
    tags: [],
    mahlzeit: 'Abendessen',
    minuten: 10,
    portionen: 2,
    zutaten: [],
    schritte: [{ text: 'Zubereiten.', timer_sekunden: 600 }],
    quelle: 'eigen',
    ...teile,
  };
}

async function roh(): Promise<Record<string, unknown>> {
  return JSON.parse((await AsyncStorage.getItem(SCHLUESSEL)) ?? '{}');
}

async function gespeichert(): Promise<Zustand> {
  return ausGespeichertem(await roh());
}

/** `waitFor` mit asynchroner Prüfung hinterlässt offene Zeitgeber, deshalb eine eigene Schleife. */
async function bis(pruefe: () => Promise<void> | void) {
  for (let versuch = 0; versuch < 80; versuch += 1) {
    try {
      await pruefe();
      return;
    } catch {
      await act(async () => {
        await new Promise((weiter) => setTimeout(weiter, 20));
      });
    }
  }
  await pruefe();
}

const schmand = () => screen.getAllByRole('checkbox', { name: /Schmand/ });
const abgehakt = (knoten: { props: { accessibilityState?: { checked?: boolean } } }) =>
  Boolean(knoten.props.accessibilityState?.checked);

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('Freie Zeilen über Editor und Einkaufsliste (E7, Bereiche 2 und 4)', () => {
  it('lässt Haken und Kaufstatus an der richtigen Zeile, wenn im Editor eine gleichlautende Zeile davor gelöscht wird', async () => {
    // Altes Rezept ohne freie_ids: Die Kennungen entstehen beim Laden aus Stelle und Text.
    await AsyncStorage.setItem(
      SCHLUESSEL,
      JSON.stringify({
        ...STARTZUSTAND,
        gesehen: { start: true },
        eigeneRezepte: [
          eigenes('eigen-z', {
            freie_zutaten: ['1 Becher Schmand', '1 Becher Schmand', 'Kresse'],
          }),
        ],
        plan: [
          {
            id: 'p1',
            datum: HEUTE,
            mahlzeit: 'Abendessen',
            rezeptId: 'eigen-z',
            portionen: 2,
            gekocht: false,
          },
        ],
      })
    );

    // 1. Einkaufsliste: Kresse kaufen und abschließen, danach die zweite Schmand-Zeile abhaken.
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await screen.findByText(de.einkauf.titel, {}, { timeout: 10_000 });
    expect(schmand()).toHaveLength(2);
    await fireEvent.press(screen.getByRole('checkbox', { name: /Kresse/ }));
    await fireEvent.press(screen.getByText(de.einkauf.abschliessen));
    await bis(async () => expect((await gespeichert()).plan[0].freiErledigt).toEqual(['2:Kresse']));
    await fireEvent.press(schmand()[1]);
    await bis(async () => expect((await gespeichert()).plan[0].freiAbgehakt).toEqual(['1:1 Becher Schmand']));

    // 2. Editor: die erste Schmand-Zeile löschen und speichern. Die Stelle der übrigen Zeilen verschiebt sich.
    await act(async () => router.push('/eigenes?id=eigen-z'));
    const weg = await screen.findAllByLabelText(`${de.eigenes.entfernen}: 1 Becher Schmand`, {}, { timeout: 10_000 });
    await fireEvent.press(weg[0]);
    await fireEvent.press(screen.getByText(de.eigenes.speichern));
    await bis(async () =>
      expect((await gespeichert()).eigeneRezepte[0].freie_zutaten).toEqual(['1 Becher Schmand', 'Kresse'])
    );
    const nachLoeschen = await gespeichert();
    expect(nachLoeschen.eigeneRezepte[0].freie_ids).toEqual(['1:1 Becher Schmand', '2:Kresse']);
    expect(nachLoeschen.plan[0].freiAbgehakt).toEqual(['1:1 Becher Schmand']);
    expect(nachLoeschen.plan[0].freiErledigt).toEqual(['2:Kresse']);

    // 3. Einkaufsliste: Die verbliebene Schmand-Zeile ist abgehakt, Kresse ist gekauft und steht nicht offen da.
    await bis(() => expect(screen.queryByText(de.eigenes.speichern)).toBeNull());
    await screen.findByText(de.einkauf.titel, {}, { timeout: 10_000 });
    await bis(() => expect(schmand()).toHaveLength(1));
    expect(abgehakt(schmand()[0])).toBe(true);
    expect(screen.queryByRole('checkbox', { name: /Kresse/ })).toBeNull();

    // 4. Editor: Text der gekauften Zeile ändern. Das ist eine andere Zutat, ihr Kaufstatus verfällt.
    await act(async () => router.push('/eigenes?id=eigen-z'));
    await fireEvent.changeText(await screen.findByDisplayValue('Kresse', {}, { timeout: 10_000 }), 'Gartenkresse');
    await fireEvent.press(screen.getByText(de.eigenes.speichern));
    await bis(async () =>
      expect((await gespeichert()).eigeneRezepte[0].freie_zutaten).toEqual(['1 Becher Schmand', 'Gartenkresse'])
    );
    const nachText = await gespeichert();
    expect(nachText.eigeneRezepte[0].freie_ids).toEqual(['1:1 Becher Schmand', '2:Kresse']);
    expect(nachText.plan[0].freiErledigt).toBeUndefined();
    expect(nachText.plan[0].freiAbgehakt).toEqual(['1:1 Becher Schmand']);
  });
});

describe('Kochrunde und Sicherung beim Laden (K2, §2 „Laden“, Bereiche 1 und 3)', () => {
  it('speichert die Kochrunde nicht, damit ein Neustart nach dem Kochen nicht als Heilung gilt', async () => {
    const rezept = eigenes('eigen-k', {});
    let zustand = reduziere({ ...STARTZUSTAND, gesehen: { start: true } }, { typ: 'eigenesRezeptSpeichern', rezept });
    zustand = reduziere(zustand, {
      typ: 'timerStart',
      timer: {
        id: 't1',
        rezeptId: 'eigen-k',
        schritt: 0,
        endeMs: Date.now() + 600_000,
        dauer: 600,
        mitteilung: 'offen',
      },
      runde: 1,
    });
    zustand = reduziere(zustand, {
      typ: 'eigenesRezeptSpeichern',
      rezept: { ...rezept, titel: 'Neu' },
    });
    expect(zustand.kochrunde['eigen-k']).toBe(2);

    // Eine ältere Sicherung aus einer echten Heilung darf ein gewöhnlicher Neustart nicht überschreiben.
    await AsyncStorage.setItem(SICHERUNG, 'alte Sicherung');
    expect(await speichereZustand(zustand)).toBe(true);
    expect(await roh()).not.toHaveProperty('kochrunde');
    const geladen = await ladeZustand();
    expect(geladen.art).toBe('ok');
    expect(await AsyncStorage.getItem(SICHERUNG)).toBe('alte Sicherung');
    if (geladen.art === 'ok') {
      expect(geladen.zustand.kochrunde).toEqual({});
      expect(zumSpeichern(geladen.zustand)).toEqual(zumSpeichern(zustand));
    }
  });
});

describe('Alter Stand mit Timern, Haken und freien Zeilen (Bereiche 1, 2, 3 und 4)', () => {
  const ALT = {
    version: 1,
    datenstand: 2,
    einstellungen: STARTZUSTAND.einstellungen,
    gesehen: { start: true },
    eigeneRezepte: [eigenes('eigen-a', { freie_zutaten: ['Kresse', 'Kresse'] })],
    plan: [
      {
        id: 'p1',
        datum: HEUTE,
        mahlzeit: 'Abendessen',
        rezeptId: 'eigen-a',
        portionen: 2,
        gekocht: false,
      },
    ],
    einkaufAbgehakt: { ei: 2, 'frei:p1:1:Kresse': null },
    einkaufHakenBis: { ei: HEUTE },
    kaufzaehler: { eier: { name: 'Eier', zahl: 2 } },
    timer: [
      {
        rezeptId: 'eigen-a',
        schritt: 0,
        endeMs: 1_900_000_000_000,
        mitteilungId: 'm-alt',
        dauer: 600,
      },
    ],
  };

  it('wandelt alles in einem Ladevorgang um, und ein zweites Laden ändert nichts mehr', () => {
    expect(pruefeGrundform(ALT)).toBeNull();
    const einmal = ausGespeichertem(ALT, HEUTE);
    expect(einmal.datenstand).toBe(3);
    expect(einmal.eigeneRezepte[0].freie_ids).toEqual(['0:Kresse', '1:Kresse']);
    expect(einmal.plan[0].freiAbgehakt).toEqual(['1:Kresse']);
    expect(einmal.einkaufHaken.ei).toMatchObject({ menge: 2, bis: HEUTE });
    expect(einmal.timer).toEqual([
      expect.objectContaining({
        id: 'm-alt',
        rezeptId: 'eigen-a',
        schritt: 0,
        mitteilung: 'geplant',
      }),
    ]);
    const gespeichertesJson = JSON.parse(JSON.stringify(zumSpeichern(einmal)));
    expect(pruefeGrundform(gespeichertesJson)).toBeNull();
    expect(JSON.parse(JSON.stringify(zumSpeichern(ausGespeichertem(gespeichertesJson, HEUTE))))).toEqual(
      gespeichertesJson
    );
  });

  it('meldet einen alten Stand mit Haken im falschen Grundtyp als Ladefehler, statt sie still zu verwerfen', () => {
    expect(pruefeGrundform({ ...ALT, einkaufAbgehakt: ['ei'] })).toBe('format');
    expect(pruefeGrundform({ ...ALT, einkaufHakenBis: 'heute' })).toBe('format');
    expect(pruefeGrundform({ ...ALT, datenstand: 3, einkaufHaken: [] })).toBe('format');
  });
});

describe('Editor mit Mengenregel M1 (Bereiche 4 und 5)', () => {
  it('zeigt Gramm im Editor als Dezimalzahl und Löffel als Bruch', async () => {
    await AsyncStorage.setItem(
      SCHLUESSEL,
      JSON.stringify({
        ...STARTZUSTAND,
        gesehen: { start: true },
        eigeneRezepte: [
          eigenes('eigen-m', {
            zutaten: [
              { zutat_id: 'feta', menge: 2.5, einheit: 'g' },
              { zutat_id: 'olivenoel', menge: 1.5, einheit: 'EL' },
            ],
          }),
        ],
      })
    );
    await renderRouter('./src/app', { initialUrl: '/eigenes?id=eigen-m' });
    expect(await screen.findByDisplayValue('2,5', {}, { timeout: 10_000 })).toBeTruthy();
    expect(screen.queryByDisplayValue(formatiereZahl(2.5))).toBeNull();
    expect(screen.getByDisplayValue('1 ½')).toBeTruthy();
  });
});

describe('Feste Mengen in eigenen Schritten im Kochmodus (M4, Bereiche 3 und 4)', () => {
  const MIT_MENGE = eigenes('eigen-s', {
    portionen: 2,
    zutaten: [{ zutat_id: 'olivenoel', menge: 2, einheit: 'EL' }],
    schritte: [{ text: '2 EL Olivenöl erhitzen.' }, { text: 'Servieren.' }],
  });

  async function oeffne(personen: number) {
    await AsyncStorage.setItem(
      SCHLUESSEL,
      JSON.stringify({ ...STARTZUSTAND, gesehen: { start: true, stumm: true }, eigeneRezepte: [MIT_MENGE] })
    );
    await renderRouter('./src/app', { initialUrl: `/kochen/eigen-s?personen=${personen}` });
    await screen.findByText('2 EL Olivenöl erhitzen.', {}, { timeout: 10_000 });
  }

  it('sagt bei anderer Portionszahl, für welche Basis die Menge im Schritt gilt', async () => {
    await oeffne(4);
    expect(screen.getByText(de.kochen.festeMenge(2))).toBeTruthy();
  });

  it('schweigt, wenn mit der Rezeptbasis gekocht wird', async () => {
    await oeffne(2);
    expect(screen.queryByText(de.kochen.festeMenge(2))).toBeNull();
  });
});

describe('Weiterleitung bis ins gespeicherte Rezept (I4, Codex Teil B Hinweis)', () => {
  const echt = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = echt;
  });

  it('speichert als Quellenlink die Adresse, von der nach der Weiterleitung gelesen wurde', async () => {
    await AsyncStorage.setItem(SCHLUESSEL, JSON.stringify({ ...STARTZUSTAND, gesehen: { start: true } }));
    const rezept = {
      '@type': 'Recipe',
      name: 'Linsensuppe',
      recipeYield: '4',
      recipeIngredient: ['2 Eier'],
      recipeInstructions: ['Kochen.'],
    };
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      url: 'https://beispiel.de/endfassung',
      redirected: true,
      headers: { get: () => null },
      text: async () => `<script type="application/ld+json">${JSON.stringify(rezept)}</script>`,
    })) as unknown as typeof fetch;
    await renderRouter('./src/app', { initialUrl: '/eigenes' });
    await fireEvent.changeText(
      await screen.findByPlaceholderText(de.eigenes.linkPlatzhalter, {}, { timeout: 10_000 }),
      'https://beispiel.de/start'
    );
    await fireEvent.press(screen.getByText(de.eigenes.importieren));
    expect(await screen.findByDisplayValue('Linsensuppe', {}, { timeout: 10_000 })).toBeTruthy();
    await fireEvent.press(screen.getByText(de.eigenes.speichern));
    await bis(async () => expect((await gespeichert()).eigeneRezepte[0]?.titel).toBe('Linsensuppe'));
    const gespeichertesRezept = (await gespeichert()).eigeneRezepte[0];
    expect(gespeichertesRezept.quellenlink).toBe('https://beispiel.de/endfassung');
    expect(gespeichertesRezept.quelle).toBe('import');
  });
});
