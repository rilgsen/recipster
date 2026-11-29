import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { de } from '@/i18n/de';
import { importiere } from '@/lib/abruf';
import { alsTag, plusTage } from '@/lib/datum';
import { filtereRezepte } from '@/lib/filter';
import { leseSeite, schlageVor } from '@/lib/import';
import * as mitteilungen from '@/lib/mitteilungen';
import { alsKarte, MITGELIEFERTE_REZEPTE, MITGELIEFERTE_ZUTATEN, type Rezept } from '@/lib/rezepte';
import { vorschlaege, zutatenImVorrat } from '@/lib/vorschlaege';
import { ausGespeichertem, STARTZUSTAND, type Zustand } from '@/lib/zustand';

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

const SCHLUESSEL = 'recipster.zustand.v1';
const HEUTE = alsTag(new Date());
const katalog = alsKarte(MITGELIEFERTE_ZUTATEN);
const mock = mitteilungen as jest.Mocked<typeof mitteilungen>;

/** Nachbau der beim System ausstehenden Mitteilungen: planen legt ab, stornieren nimmt weg. */
const beimSystem = new Set<string>();
function systemNachbauen() {
  beimSystem.clear();
  mock.leseErlaubnis.mockImplementation(async () => 'ja');
  mock.planeMitteilung.mockImplementation(async (kennung: string) => {
    beimSystem.add(kennung);
    return true;
  });
  mock.storniereMitteilung.mockImplementation(async (kennung: string) => {
    beimSystem.delete(kennung);
    return true;
  });
  mock.ausstehendeMitteilungen.mockImplementation(async () => [...beimSystem]);
}

const eintrag = (id: string, rezeptId: string, tage = 0, portionen = 2) => ({
  id,
  datum: plusTage(HEUTE, tage),
  mahlzeit: 'Abendessen' as const,
  rezeptId,
  portionen,
  gekocht: false,
});

async function speichere(zustand: Partial<Zustand>) {
  await AsyncStorage.setItem(SCHLUESSEL, JSON.stringify({ ...STARTZUSTAND, gesehen: { start: true }, ...zustand }));
}

async function gespeichert(): Promise<Zustand> {
  return ausGespeichertem(JSON.parse((await AsyncStorage.getItem(SCHLUESSEL)) ?? '{}'));
}

/**
 * Wartet, bis eine Prüfung mit gespeicherten Daten stimmt. `waitFor` mit einer asynchronen Prüfung
 * hinterlässt offene Zeitgeber, mit denen Jest nicht endet.
 */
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

const haken = (teil: string) => screen.getByRole('checkbox', { name: new RegExp(teil) });

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  mock.holeErlaubnis.mockImplementation(async () => 'ja');
  systemNachbauen();
});

describe('Einkauf abschließen am echten Bildschirm (E4, E5)', () => {
  it('hält Salz zurück, wenn nach dem Haken „nach Geschmack“ eine Menge dazukommt', async () => {
    // Salz war „nach Geschmack“ abgehakt (Haken ohne Menge). Danach kam ein Gericht mit Salzmenge dazu.
    await speichere({
      vorrat: { salz: { vorhanden: false } },
      einkaufHaken: { salz: { menge: null, bis: plusTage(HEUTE, 6) } },
      plan: [eintrag('p1', 'zucchini-nudeln-garnelen'), eintrag('p2', 'lachs-brokkoli-zitronenbutter')],
    });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    expect((await screen.findByRole('checkbox', { name: /Salz/ })).props.accessibilityState.checked).toBe(false);
    // Etwas anderes abhaken, damit es etwas abzuschließen gibt.
    await fireEvent.press(haken('Lachsfilet'));
    await fireEvent.press(await screen.findByText(de.einkauf.abschliessen));

    await bis(async () => expect((await gespeichert()).vorrat.lachsfilet?.vorhanden).toBe(true));
    const danach = await gespeichert();
    expect(danach.vorrat.salz).toEqual({ vorhanden: false });
    expect(danach.einkaufHaken).toHaveProperty('salz');
    expect(screen.getByRole('checkbox', { name: /Salz/ })).toBeTruthy();
  });

  it('lässt den Abschluss zu, auch wenn ein späterer Termin mehr von derselben Zutat braucht', async () => {
    await speichere({
      plan: [eintrag('p1', 'omelett-spinat-feta', 0, 1), eintrag('p2', 'omelett-spinat-feta', 20, 1)],
    });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await fireEvent.press(await screen.findByRole('checkbox', { name: /Eier/ }));
    await fireEvent.press(await screen.findByText(de.einkauf.abschliessen));
    await bis(async () => expect((await gespeichert()).vorrat.ei?.vorhanden).toBe(true));
    expect((await gespeichert()).einkaufHaken).toEqual({});
  });
});

describe('Direkter Einstieg (Datenverlust beim Kaltstart)', () => {
  const eigen: Rezept = {
    id: 'eigen-suppe',
    titel: 'Omas Suppe',
    schwerpunkt: [],
    ernaehrung: [],
    tags: [],
    mahlzeit: 'Abendessen',
    minuten: 30,
    portionen: 4,
    zutaten: [{ zutat_id: 'karotte', menge: 3, einheit: 'Stück' }],
    freie_zutaten: ['1 Bund Suppengrün'],
    schritte: [{ text: 'Alles kochen.' }],
    quelle: 'eigen',
  };

  it('öffnet den Editor mit dem gespeicherten Rezept, auch wenn der Speicher langsam antwortet', async () => {
    await speichere({ eigeneRezepte: [eigen] });
    let antworte: () => void = () => {};
    const echt = AsyncStorage.getItem;
    (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(
      (schluessel: string) =>
        new Promise((ja) => {
          antworte = () => ja(echt(schluessel));
        })
    );
    await renderRouter('./src/app', { initialUrl: `/eigenes?id=${eigen.id}` });
    // Solange nichts geladen ist, gibt es kein Formular, in das jemand tippen könnte.
    expect(screen.queryByText(de.eigenes.speichern)).toBeNull();
    await act(async () => {
      antworte();
    });
    expect(await screen.findByDisplayValue('Omas Suppe')).toBeTruthy();
    await fireEvent.changeText(screen.getByDisplayValue('Omas Suppe'), 'Omas beste Suppe');
    await fireEvent.press(screen.getByText(de.eigenes.speichern));
    await bis(async () => expect((await gespeichert()).eigeneRezepte[0]?.titel).toBe('Omas beste Suppe'));
    const danach = (await gespeichert()).eigeneRezepte[0];
    expect(danach.zutaten).toEqual(eigen.zutaten);
    expect(danach.freie_zutaten).toEqual(eigen.freie_zutaten);
  });

  it('zeigt beim ersten Start auch bei direktem Aufruf einer Rezeptseite zuerst die Erstauswahl', async () => {
    const app = await renderRouter('./src/app', { initialUrl: '/rezept/shakshuka-feta' });
    await waitFor(() => expect(app.getPathname()).toBe('/start'));
    expect(await screen.findByText(de.koch.allergene)).toBeTruthy();
  });
});

describe('Timer an den echten Bildschirmen (K2, K3)', () => {
  const REZEPT = 'omelett-spinat-feta';
  const zumTimer = async () => {
    await fireEvent.press(await screen.findByText(de.kochen.weiter));
  };

  it('legt keinen Timer mehr an, wenn die Mitteilung erst nach „Fertig gekocht“ geplant ist', async () => {
    await speichere({ plan: [eintrag('p1', REZEPT)] });
    let liefere: (ok: boolean) => void = () => {};
    mock.planeMitteilung.mockImplementation(
      (kennung: string) =>
        new Promise((ja) => {
          liefere = (ok) => {
            beimSystem.add(kennung);
            ja(ok);
          };
        })
    );
    await renderRouter('./src/app', { initialUrl: `/kochen/${REZEPT}?plan=p1` });
    await zumTimer();
    await fireEvent.press(await screen.findByText(/Timer starten/));
    await waitFor(() => expect(mock.planeMitteilung).toHaveBeenCalledTimes(1));
    const kennung = mock.planeMitteilung.mock.calls[0][0];
    // Bis zum letzten Schritt blättern und fertig melden, während die Planung noch aussteht.
    await fireEvent.press(screen.getByText(de.kochen.weiter));
    await fireEvent.press(screen.getByText(de.kochen.weiter));
    await fireEvent.press(await screen.findByText(de.gekocht.knopf));
    await fireEvent.press(await screen.findByText(de.gekocht.bestaetigen));
    await bis(async () => expect((await gespeichert()).plan[0].gekocht).toBe(true));
    await act(async () => {
      liefere(true);
    });
    await waitFor(() => expect(mock.storniereMitteilung).toHaveBeenCalledWith(kennung));
    expect(beimSystem.size).toBe(0);
    expect((await gespeichert()).timer).toEqual([]);
  });

  it('beendet laufende Timer samt Mitteilung, wenn auf „Heute“ bestätigt wird', async () => {
    beimSystem.add('alt-1');
    await speichere({
      plan: [eintrag('p1', REZEPT)],
      timer: [
        { id: 'alt-1', rezeptId: REZEPT, schritt: 1, endeMs: Date.now() + 600_000, dauer: 600, mitteilung: 'geplant' },
      ],
    });
    await renderRouter('./src/app', { initialUrl: '/' });
    // Planeintrag antippen, im Blatt „Fertig gekocht“ wählen. Der Titel steht auch in der Karte der laufenden
    // Timer über dem Plan (K5), der Planeintrag ist der zweite.
    await screen.findByText(de.kochen.weiterkochen);
    await fireEvent.press(screen.getAllByText('Omelett mit Spinat und Feta')[1]);
    await fireEvent.press(await screen.findByText(de.gekocht.knopf));
    await fireEvent.press(await screen.findByText(de.gekocht.bestaetigen));
    await bis(async () => expect((await gespeichert()).timer).toEqual([]));
    await waitFor(() => expect(mock.storniereMitteilung).toHaveBeenCalledWith('alt-1'));
    expect(beimSystem.size).toBe(0);
  });

  it('zeigt bei frisch entzogener Erlaubnis erst den Hinweis und startet nicht lautlos', async () => {
    await speichere({ plan: [eintrag('p1', REZEPT)] });
    await renderRouter('./src/app', { initialUrl: `/kochen/${REZEPT}?plan=p1` });
    await zumTimer();
    const start = await screen.findByText(/Timer starten/);
    mock.holeErlaubnis.mockImplementation(async () => 'nein');
    await fireEvent.press(start);
    expect(await screen.findByText(de.kochen.ohneMitteilung)).toBeTruthy();
    expect((await gespeichert()).timer).toEqual([]);
    // Der zweite Tipp startet den Timer bewusst ohne Mitteilung, und das steht am Timer.
    await fireEvent.press(screen.getByText(/Timer starten/));
    expect(await screen.findByText(de.kochen.timerOhneMitteilung)).toBeTruthy();
    expect(mock.planeMitteilung).not.toHaveBeenCalled();
  });
});

describe('Import: Zusätze, Portionen, Weiterleitung (I2, I4)', () => {
  it('ordnet nichts zu, wenn ein Zusatz die Ware oder die Menge ändert', () => {
    expect(schlageVor('200 g Feta (vegan)', MITGELIEFERTE_ZUTATEN).art).toBe('frei');
    expect(schlageVor('200 g Pesto (rot)', MITGELIEFERTE_ZUTATEN).art).toBe('frei');
    expect(schlageVor('1 Dose Kichererbsen (100 g Füllmenge)', MITGELIEFERTE_ZUTATEN).art).toBe('frei');
    expect(schlageVor('200 g Feta, vegan', MITGELIEFERTE_ZUTATEN).art).toBe('frei');
    // Zubereitungshinweise und der Klammerzusatz aus dem Katalognamen bleiben erlaubt.
    expect(schlageVor('200 g Feta, gewürfelt', MITGELIEFERTE_ZUTATEN).art).toBe('katalog');
    expect(schlageVor('200 g Erbsen (TK)', MITGELIEFERTE_ZUTATEN).art).toBe('katalog');
  });

  const seite = (daten: object) => `<script type="application/ld+json">${JSON.stringify(daten)}</script>`;

  it('liest ausdrücklich genannte Portionen und meldet mehrdeutige Angaben', () => {
    const basis = { '@type': 'Recipe', name: 'Kuchen', recipeIngredient: ['1 Ei'] };
    expect(leseSeite(seite({ ...basis, recipeYield: '1 Blech (12 Portionen)' }))).toMatchObject({ portionen: 12 });
    expect(leseSeite(seite({ ...basis, recipeYield: '1 Blech (12 Portionen)' }))?.portionenUnsicher).toBeUndefined();
    expect(leseSeite(seite({ ...basis, recipeYield: '1 Blech' }))).toMatchObject({ portionen: 1, portionenUnsicher: true });
    expect(leseSeite(seite({ ...basis, recipeYield: 4 }))?.portionenUnsicher).toBeUndefined();
  });

  it('meldet gekürzte Rezepte und findet ein Rezept hinter vielen unvollständigen', () => {
    const viele = Array.from({ length: 61 }, (_, i) => `${i + 1} g Zutat`);
    expect(leseSeite(seite({ '@type': 'Recipe', name: 'Viel', recipeIngredient: viele }))).toMatchObject({ gekuerzt: true });
    const leer = Array.from({ length: 10 }, () => ({ '@type': 'Recipe', name: '' }));
    expect(leseSeite(seite([...leer, { '@type': 'Recipe', name: 'Elftes', recipeIngredient: ['1 Ei'] }]))?.titel).toBe('Elftes');
  });

  it('nimmt nach einer Weiterleitung die Adresse, von der gelesen wurde', async () => {
    const echt = globalThis.fetch;
    globalThis.fetch = jest.fn(
      async () =>
        ({
          ok: true,
          url: 'https://beispiel.de/endfassung',
          headers: { get: () => null },
          text: async () => seite({ '@type': 'Recipe', name: 'Suppe', recipeYield: '2', recipeIngredient: ['1 Ei'] }),
        }) as unknown as Response
    );
    await expect(importiere('https://beispiel.de/start')).resolves.toMatchObject({ link: 'https://beispiel.de/endfassung' });
    globalThis.fetch = echt;
  });
});

describe('Altstände und unbekannte Angaben', () => {
  const eigen = {
    id: 'eigen-a',
    titel: 'Auflauf',
    zutaten: [],
    freie_zutaten: ['1 Becher Schmand', 'Käse', '1 Becher Schmand'],
    schritte: [{ text: 'Backen.' }],
  };

  it('wandelt erledigte freie Zeilen und Haken aus dem alten Format um', () => {
    const geladen = ausGespeichertem({
      eigeneRezepte: [eigen],
      plan: [{ ...eintrag('p1', 'eigen-a'), freiErledigt: ['Käse'] }],
      einkaufAbgehakt: { 'frei:p1:1 Becher Schmand': null, feta: 200 },
    });
    expect(geladen.plan[0].freiErledigt).toEqual(['1:Käse']);
    // Seit Datenstand 3 stehen Haken an freien Zeilen am Planeintrag.
    expect(geladen.plan[0].freiAbgehakt).toEqual(['0:1 Becher Schmand', '2:1 Becher Schmand']);
    expect(geladen.einkaufHaken).toEqual({ feta: { menge: 200, bis: expect.any(String) } });
    // Ein Stand im neuen Format bleibt, wie er ist.
    expect(ausGespeichertem(JSON.parse(JSON.stringify(geladen)))).toEqual(geladen);
  });

  it('entfernt eine Ernährungsform, die sich nicht mehr abwählen lässt', () => {
    const geladen = ausGespeichertem({ einstellungen: { ernaehrung: ['glutenfrei', 'vegetarisch'] } });
    expect(geladen.einstellungen.ernaehrung).toEqual(['vegetarisch']);
  });

  it('behandelt eine fehlende Kochzeit als unbekannt, nicht als schnell', () => {
    const ohneZeit: Rezept = { ...MITGELIEFERTE_REZEPTE[0], id: 'eigen-x', titel: 'Aaa ohne Zeit', minuten: 0 };
    const schnell: Rezept = { ...MITGELIEFERTE_REZEPTE[0], id: 'eigen-y', titel: 'Zzz schnell', minuten: 15 };
    expect(filtereRezepte([ohneZeit, schnell], { maxMinuten: 20 }, katalog).map((r) => r.id)).toEqual(['eigen-y']);
    const ergebnis = vorschlaege({
      rezepte: [ohneZeit, schnell],
      datum: HEUTE,
      mahlzeit: ohneZeit.mahlzeit,
      ernaehrung: [],
      rezeptstatus: {},
      plan: [],
      vorrat: {},
      katalog,
    });
    expect(ergebnis.rezepte.map((r) => r.id)).toEqual(['eigen-y', 'eigen-x']);
  });

  it('zählt eine Zutat, die es nicht mehr gibt, bei den Vorschlägen mit', () => {
    const rezept: Rezept = {
      ...MITGELIEFERTE_REZEPTE[0],
      zutaten: [
        { zutat_id: 'salz', menge: 0, einheit: 'nach Geschmack' },
        { zutat_id: 'gibt-es-nicht', menge: 1, einheit: 'Stück' },
      ],
    };
    expect(zutatenImVorrat(rezept, {}, katalog)).toEqual({ vorhanden: 1, von: 2 });
  });
});
