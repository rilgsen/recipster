import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { de } from '@/i18n/de';
import { ausGespeichertem, STARTZUSTAND, type Zustand } from '@/lib/zustand';

/**
 * Dritte Prüfrunde (Codex BMAD und Gemini Goldfish zu e528851), Bereich Import und Editor.
 * Jeder Fall läuft am gerenderten Editor bis ins gespeicherte Rezept.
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
  planeMitteilung: jest.fn(async () => 'm-1'),
  storniereMitteilung: jest.fn(),
}));

jest.setTimeout(20_000);

const SCHLUESSEL = 'recipster.zustand.v1';

async function speichere(zustand: Partial<Zustand>) {
  await AsyncStorage.setItem(SCHLUESSEL, JSON.stringify({ ...STARTZUSTAND, gesehen: { start: true }, ...zustand }));
}

async function gespeichert(): Promise<Zustand> {
  return ausGespeichertem(JSON.parse((await AsyncStorage.getItem(SCHLUESSEL)) ?? '{}'));
}

async function bis(pruefe: () => Promise<void>) {
  for (let versuch = 0; versuch < 60; versuch += 1) {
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

const html = (...knoten: object[]) =>
  knoten.map((k) => `<script type="application/ld+json">${JSON.stringify(k)}</script>`).join('');

const antwort = (url: string, inhalt: string) => ({
  ok: true,
  url,
  headers: { get: () => null },
  text: async () => inhalt,
});

const SUPPE = {
  '@type': 'Recipe',
  name: 'Gemüsesuppe',
  recipeYield: '4',
  recipeIngredient: ['200 g Feta, gewürfelt', '1 Prise Salz'],
  recipeInstructions: ['Alles kochen.'],
};
const BRATEN = {
  '@type': 'Recipe',
  name: 'Schweinebraten',
  recipeYield: '4',
  recipeIngredient: ['2 Eier'],
  recipeInstructions: ['Braten.'],
};

const echt = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = echt;
});

async function oeffneNeu() {
  await renderRouter('./src/app', { initialUrl: '/eigenes' });
  await fireEvent.changeText(await screen.findByPlaceholderText(de.eigenes.linkPlatzhalter), 'https://beispiel.de/a');
}

describe('Neuer Abruf ersetzt den ganzen Entwurf', () => {
  it('übernimmt keine Ernährungsformen und keine Mahlzeit aus dem vorigen Entwurf', async () => {
    await speichere({});
    globalThis.fetch = jest
      .fn()
      .mockResolvedValueOnce(antwort('https://beispiel.de/a', html(SUPPE)))
      .mockResolvedValueOnce(antwort('https://beispiel.de/b', html(BRATEN))) as unknown as typeof fetch;
    await oeffneNeu();
    await fireEvent.press(screen.getByText(de.eigenes.importieren));
    expect(await screen.findByDisplayValue('Gemüsesuppe')).toBeTruthy();
    await fireEvent.press(screen.getByText('vegan'));
    await fireEvent.press(screen.getByText('Frühstück'));
    await fireEvent.changeText(screen.getByDisplayValue('https://beispiel.de/a'), 'https://beispiel.de/b');
    await fireEvent.press(screen.getByText(de.eigenes.importieren));
    expect(await screen.findByDisplayValue('Schweinebraten')).toBeTruthy();
    await fireEvent.press(screen.getByText(de.eigenes.speichern));
    await bis(async () => expect((await gespeichert()).eigeneRezepte[0]?.titel).toBe('Schweinebraten'));
    const rezept = (await gespeichert()).eigeneRezepte[0];
    expect(rezept.ernaehrung).toEqual([]);
    expect(rezept.mahlzeit).toBe('Abendessen');
    expect(rezept.quellenlink).toBe('https://beispiel.de/b');
  });

  it('überschreibt keine Eingaben, die während des Abrufs gemacht wurden', async () => {
    await speichere({});
    let liefere: () => void = () => {};
    globalThis.fetch = jest.fn(
      () =>
        new Promise((ja) => {
          liefere = () => ja(antwort('https://beispiel.de/a', html(SUPPE)));
        })
    ) as unknown as typeof fetch;
    await oeffneNeu();
    await fireEvent.press(screen.getByText(de.eigenes.importieren));
    // Während des Abrufs tippt der Nutzer einen eigenen Titel.
    await fireEvent.changeText(screen.getByLabelText(de.eigenes.name), 'Meine Suppe');
    await act(async () => {
      liefere();
    });
    expect(await screen.findByText(de.eigenes.importWartet)).toBeTruthy();
    expect(screen.getByDisplayValue('Meine Suppe')).toBeTruthy();
    // Erst die bewusste Übernahme ersetzt den Entwurf.
    await fireEvent.press(screen.getByText(de.eigenes.importErsetzen));
    expect(await screen.findByDisplayValue('Gemüsesuppe')).toBeTruthy();
    expect(screen.queryByText(de.eigenes.importWartet)).toBeNull();
  });

  it('lässt bei mehreren Rezepten auf der Seite wählen', async () => {
    await speichere({});
    globalThis.fetch = jest.fn(async () =>
      antwort('https://beispiel.de/a', html(SUPPE, BRATEN))
    ) as unknown as typeof fetch;
    await oeffneNeu();
    await fireEvent.press(screen.getByText(de.eigenes.importieren));
    expect(await screen.findByText(de.eigenes.mehrere)).toBeTruthy();
    expect(screen.queryByDisplayValue('Gemüsesuppe')).toBeNull();
    await fireEvent.press(screen.getByText('Schweinebraten'));
    expect(await screen.findByDisplayValue('Schweinebraten')).toBeTruthy();
  });

  it('verlangt eine Bestätigung unsicherer Portionen, bevor gespeichert wird', async () => {
    await speichere({});
    globalThis.fetch = jest.fn(async () =>
      antwort('https://beispiel.de/a', html({ ...SUPPE, recipeYield: '4 Portionen oder 2 Portionen' }))
    ) as unknown as typeof fetch;
    await oeffneNeu();
    await fireEvent.press(screen.getByText(de.eigenes.importieren));
    expect(await screen.findByDisplayValue('Gemüsesuppe')).toBeTruthy();
    await fireEvent.press(screen.getByText(de.eigenes.speichern));
    expect(await screen.findByText(de.eigenes.portionenOffen)).toBeTruthy();
    expect((await gespeichert()).eigeneRezepte).toEqual([]);
    await fireEvent.press(screen.getByText(de.eigenes.portionenStimmen));
    await fireEvent.press(screen.getByText(de.eigenes.speichern));
    await bis(async () => expect((await gespeichert()).eigeneRezepte[0]?.portionen).toBe(4));
  });

  it('kennzeichnet Schritte mit festen Mengen', async () => {
    await speichere({});
    globalThis.fetch = jest.fn(async () =>
      antwort(
        'https://beispiel.de/a',
        html({
          ...SUPPE,
          recipeInstructions: ['2 TL Salz zugeben.', '10 Minuten kochen.'],
        })
      )
    ) as unknown as typeof fetch;
    await oeffneNeu();
    await fireEvent.press(screen.getByText(de.eigenes.importieren));
    expect(await screen.findByDisplayValue('2 TL Salz zugeben.')).toBeTruthy();
    expect(screen.getAllByText(de.eigenes.schrittMenge)).toHaveLength(1);
  });

  it('meldet eine fehlende Herkunft mit eigener Meldung und übernimmt nichts', async () => {
    await speichere({});
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      headers: { get: () => null },
      text: async () => html(SUPPE),
    })) as unknown as typeof fetch;
    await oeffneNeu();
    await fireEvent.press(screen.getByText(de.eigenes.importieren));
    expect(await screen.findByText(de.eigenes.fehler.herkunft)).toBeTruthy();
    expect(screen.queryByDisplayValue('Gemüsesuppe')).toBeNull();
  });
});

describe('Zuordnung lösen und fehlende Katalogzutaten (I3, I5)', () => {
  it('behält den Originaltext über das Speichern hinaus', async () => {
    await speichere({});
    globalThis.fetch = jest.fn(async () => antwort('https://beispiel.de/a', html(SUPPE))) as unknown as typeof fetch;
    await oeffneNeu();
    await fireEvent.press(screen.getByText(de.eigenes.importieren));
    expect(await screen.findByDisplayValue('Gemüsesuppe')).toBeTruthy();
    await fireEvent.press(screen.getByText(de.eigenes.speichern));
    await bis(async () => expect((await gespeichert()).eigeneRezepte).toHaveLength(1));
    const id = (await gespeichert()).eigeneRezepte[0].id;
    await renderRouter('./src/app', { initialUrl: `/eigenes?id=${id}` });
    expect(await screen.findByDisplayValue('Gemüsesuppe')).toBeTruthy();
    await fireEvent.press(screen.getAllByText(de.eigenes.loesen)[0]);
    expect(await screen.findByDisplayValue('200 g Feta, gewürfelt')).toBeTruthy();
  });

  it('nimmt beim Lösen die geänderte Menge statt der alten Originalzeile', async () => {
    await speichere({});
    globalThis.fetch = jest.fn(async () => antwort('https://beispiel.de/a', html(SUPPE))) as unknown as typeof fetch;
    await oeffneNeu();
    await fireEvent.press(screen.getByText(de.eigenes.importieren));
    await fireEvent.changeText(await screen.findByDisplayValue('200'), '300');
    await fireEvent.press(screen.getAllByText(de.eigenes.loesen)[0]);
    expect(await screen.findByDisplayValue('300 g Feta')).toBeTruthy();
  });

  it('nimmt „1.000“ nicht als Menge an', async () => {
    await speichere({});
    globalThis.fetch = jest.fn(async () => antwort('https://beispiel.de/a', html(SUPPE))) as unknown as typeof fetch;
    await oeffneNeu();
    await fireEvent.press(screen.getByText(de.eigenes.importieren));
    await fireEvent.changeText(await screen.findByDisplayValue('200'), '1.000');
    await fireEvent.press(screen.getByText(de.eigenes.speichern));
    expect(await screen.findByText(de.eigenes.mengeFehlt)).toBeTruthy();
  });

  it('schreibt beim Lösen von „nach Geschmack“ keine 0', async () => {
    await speichere({
      eigeneRezepte: [
        {
          id: 'eigen-salz',
          titel: 'Salzig',
          schwerpunkt: [],
          ernaehrung: [],
          tags: [],
          mahlzeit: 'Abendessen',
          minuten: 0,
          portionen: 2,
          zutaten: [{ zutat_id: 'salz', menge: 0, einheit: 'nach Geschmack' }],
          schritte: [{ text: 'Salzen.' }],
          quelle: 'eigen',
        },
      ],
    });
    await renderRouter('./src/app', { initialUrl: '/eigenes?id=eigen-salz' });
    await fireEvent.press(await screen.findByText(de.eigenes.loesen));
    expect(await screen.findByDisplayValue(`Salz ${de.mengen.nachGeschmack}`)).toBeTruthy();
  });

  it('zeigt eine entfallene Katalogzutat und verwirft keinen Ersatztext', async () => {
    await speichere({
      eigeneRezepte: [
        {
          id: 'eigen-alt',
          titel: 'Altes Rezept',
          schwerpunkt: [],
          ernaehrung: [],
          tags: [],
          mahlzeit: 'Abendessen',
          minuten: 0,
          portionen: 2,
          zutaten: [
            {
              zutat_id: 'gibt-es-nicht',
              menge: 100,
              einheit: 'g',
              original: '100 g Yuzu-Paste',
            },
            { zutat_id: 'feta', menge: 200, einheit: 'g' },
          ],
          schritte: [{ text: 'Mischen.' }],
          quelle: 'eigen',
        } as Zustand['eigeneRezepte'][number],
      ],
    });
    await renderRouter('./src/app', { initialUrl: '/eigenes?id=eigen-alt' });
    expect(await screen.findByText(de.eigenes.zutatFehlt('100 g Yuzu-Paste'))).toBeTruthy();
    // Ohne Änderung bleibt die Zeile beim Speichern unverändert erhalten (S8-2).
    await fireEvent.press(screen.getByText(de.eigenes.speichern));
    await bis(async () => expect((await gespeichert()).eigeneRezepte[0].zutaten[0].zutat_id).toBe('gibt-es-nicht'));

    await renderRouter('./src/app', { initialUrl: '/eigenes?id=eigen-alt' });
    expect(await screen.findByText(de.eigenes.zutatFehlt('100 g Yuzu-Paste'))).toBeTruthy();
    await fireEvent.press(screen.getAllByText(de.eigenes.loesen)[0]);
    const feld = await screen.findByDisplayValue('100 g Yuzu-Paste');
    await fireEvent.changeText(feld, '100 g Zitronenpaste');
    await fireEvent.press(screen.getByText(de.eigenes.speichern));
    await bis(async () =>
      expect((await gespeichert()).eigeneRezepte[0].freie_zutaten).toEqual(['100 g Zitronenpaste'])
    );
    const rezept = (await gespeichert()).eigeneRezepte[0];
    expect(rezept.zutaten.map((z) => z.zutat_id)).toEqual(['feta']);
  });
});

describe('Befunde des unabhängigen Prüfers (Goldfish) zu diesem Stand', () => {
  it('behält bei einer entfallenen Zutat ohne Originalzeile die gespeicherten Angaben als Text', async () => {
    await speichere({
      eigeneRezepte: [
        {
          id: 'eigen-ohne',
          titel: 'Ohne Original',
          schwerpunkt: [],
          ernaehrung: [],
          tags: [],
          mahlzeit: 'Abendessen',
          minuten: 0,
          portionen: 2,
          zutaten: [{ zutat_id: 'gibt-es-nicht', menge: 100, einheit: 'g' }],
          schritte: [{ text: 'Mischen.' }],
          quelle: 'eigen',
        },
      ],
    });
    await renderRouter('./src/app', { initialUrl: '/eigenes?id=eigen-ohne' });
    expect(await screen.findByText(de.eigenes.zutatFehlt('100 g gibt-es-nicht'))).toBeTruthy();
    await fireEvent.press(screen.getByText(de.eigenes.loesen));
    expect(await screen.findByDisplayValue('100 g gibt-es-nicht')).toBeTruthy();
    await fireEvent.press(screen.getByText(de.eigenes.speichern));
    await bis(async () =>
      expect((await gespeichert()).eigeneRezepte[0].freie_zutaten).toEqual(['100 g gibt-es-nicht'])
    );
  });

  it('fragt auch bei der Auswahl nach, wenn der Entwurf inzwischen geändert wurde', async () => {
    await speichere({});
    globalThis.fetch = jest.fn(async () => antwort('https://beispiel.de/a', html(SUPPE, BRATEN))) as unknown as typeof fetch;
    await oeffneNeu();
    await fireEvent.press(screen.getByText(de.eigenes.importieren));
    expect(await screen.findByText(de.eigenes.mehrere)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(de.eigenes.name), 'Mein Titel');
    await fireEvent.press(screen.getByText('Schweinebraten'));
    expect(await screen.findByText(de.eigenes.importWartet)).toBeTruthy();
    expect(screen.getByDisplayValue('Mein Titel')).toBeTruthy();
    await fireEvent.press(screen.getByText(de.eigenes.importErsetzen));
    expect(await screen.findByDisplayValue('Schweinebraten')).toBeTruthy();
  });
});

describe('Pflichtfelder und Zeilen-IDs (I5, E7)', () => {
  it('nennt genau, was fehlt', async () => {
    await speichere({});
    await renderRouter('./src/app', { initialUrl: '/eigenes' });
    await fireEvent.changeText(await screen.findByLabelText(de.eigenes.zutaten), 'Kresse');
    await fireEvent.press(screen.getByText(de.eigenes.speichern));
    expect(await screen.findByText(de.eigenes.titelFehlt)).toBeTruthy();
    expect(screen.queryByText(de.eigenes.inhaltFehlt)).toBeNull();
  });

  it('behält die ID einer freien Zeile beim Ändern ihres Textes', async () => {
    await speichere({
      eigeneRezepte: [
        {
          id: 'eigen-frei',
          titel: 'Frei',
          schwerpunkt: [],
          ernaehrung: [],
          tags: [],
          mahlzeit: 'Abendessen',
          minuten: 0,
          portionen: 2,
          zutaten: [],
          freie_zutaten: ['Kresse', 'Kresse'],
          freie_ids: ['id-a', 'id-b'],
          schritte: [{ text: 'Mischen.' }],
          quelle: 'eigen',
        },
      ],
    });
    await renderRouter('./src/app', { initialUrl: '/eigenes?id=eigen-frei' });
    const felder = await screen.findAllByDisplayValue('Kresse');
    await fireEvent.changeText(felder[1], 'Gartenkresse');
    await fireEvent.press(screen.getByText(de.eigenes.zutatHinzu));
    await fireEvent.changeText(screen.getAllByLabelText(de.eigenes.zutaten)[2], 'Senf');
    await fireEvent.press(screen.getByText(de.eigenes.speichern));
    await bis(async () =>
      expect((await gespeichert()).eigeneRezepte[0].freie_zutaten).toEqual(['Kresse', 'Gartenkresse', 'Senf'])
    );
    const ids = (await gespeichert()).eigeneRezepte[0].freie_ids ?? [];
    expect(ids.slice(0, 2)).toEqual(['id-a', 'id-b']);
    expect(ids[2]).toMatch(/.+/);
    expect(new Set(ids).size).toBe(3);
  });
});
