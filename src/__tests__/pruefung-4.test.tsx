import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { de } from '@/i18n/de';
import { importiere, MAX_ZEICHEN } from '@/lib/abruf';
import { alsTag, plusTage } from '@/lib/datum';
import { berechneEinkaufsliste, berechneListeMitHaken, nichtBerechenbar, planeAbschluss } from '@/lib/einkauf';
import {
  leseRezept,
  lesePortionen,
  leseSeite,
  mengeFuerZuordnung,
  pruefeAdresse,
  schlageVor,
  zerlegeZutat,
} from '@/lib/import';
import * as mitteilungen from '@/lib/mitteilungen';
import { alsKarte, MITGELIEFERTE_REZEPTE, MITGELIEFERTE_ZUTATEN, type Rezept } from '@/lib/rezepte';
import { ausGespeichertem, STARTZUSTAND, type Zustand } from '@/lib/zustand';

/**
 * Befunde der zweiten Nachprüfung von Pull Request 14 durch Codex (28.11.2026).
 * Wo der Befund am Bildschirm entstand, prüft der Test am gerenderten Bildschirm.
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

// Der erste gerenderte Test lädt alle Bildschirme und braucht dafür länger als die Vorgabe.
jest.setTimeout(20_000);

const SCHLUESSEL = 'recipster.zustand.v1';
const HEUTE = alsTag(new Date());
const katalog = alsKarte(MITGELIEFERTE_ZUTATEN);
const rezeptNach = alsKarte(MITGELIEFERTE_REZEPTE);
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
const OMELETT = 'omelett-spinat-feta';
const LACHS = 'lachs-brokkoli-zitronenbutter';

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

/** Siehe pruefung-3: `waitFor` mit asynchroner Prüfung hinterlässt offene Zeitgeber. */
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

/** Eier, die ein Omelett-Termin für eine Portion braucht. */
const eierJeTermin = berechneEinkaufsliste({
  plan: [eintrag('x', OMELETT, 0, 1)],
  rezeptNach,
  katalog,
  vorrat: {},
  von: HEUTE,
  bis: HEUTE,
}).find((p) => p.zutat.id === 'ei')!.menge as number;

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  mock.holeErlaubnis.mockImplementation(async () => 'ja');
  systemNachbauen();
});

describe('Einkaufsrest beim Wechsel des Zeitraums (E4, E5)', () => {
  // Heute ein Omelett, an Tag 10 noch eines, dazu Lachs für heute, damit es etwas abzuschließen gibt.
  const plan = [eintrag('p1', OMELETT, 0, 1), eintrag('p2', OMELETT, 10, 1), eintrag('p3', LACHS)];

  it('merkt sich beim Abhaken, wie weit die Liste reichte', async () => {
    await speichere({ plan });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await fireEvent.press(await screen.findByText(de.einkauf.zeitraum(14)));
    await fireEvent.press(await screen.findByRole('checkbox', { name: /Eier/ }));
    await bis(async () => expect((await gespeichert()).einkaufAbgehakt.ei).toBe(2 * eierJeTermin));
    expect((await gespeichert()).einkaufHakenBis.ei).toBe(plusTage(HEUTE, 13));
  });

  it('zeigt einen in der 14-Tage-Ansicht festgestellten Rest auch in der 7-Tage-Ansicht und bucht ihn nicht', async () => {
    // In der 14-Tage-Ansicht waren die Eier für einen Termin abgehakt, danach kam der zweite Termin dazu.
    await speichere({
      plan,
      einkaufAbgehakt: { ei: eierJeTermin },
      einkaufHakenBis: { ei: plusTage(HEUTE, 13) },
    });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    // Vorgabe ist die 7-Tage-Ansicht. Der Rest für Tag 10 steht trotzdem offen da.
    const eier = await screen.findByRole('checkbox', { name: /Ei/ });
    expect(eier.props.accessibilityState.checked).toBe(false);
    await fireEvent.press(screen.getByRole('checkbox', { name: /Lachsfilet/ }));
    await fireEvent.press(await screen.findByText(de.einkauf.abschliessen));
    await bis(async () => expect((await gespeichert()).vorrat.lachsfilet?.vorhanden).toBe(true));
    const danach = await gespeichert();
    expect(danach.vorrat.ei).toBeUndefined();
    expect(danach.einkaufAbgehakt).toEqual({ ei: eierJeTermin });
    expect(danach.einkaufHakenBis).toEqual({ ei: plusTage(HEUTE, 13) });
    // Zurück in der 14-Tage-Ansicht steht das fehlende Ei weiter auf der Liste.
    await fireEvent.press(screen.getByText(de.einkauf.zeitraum(14)));
    expect((await screen.findByRole('checkbox', { name: /Ei/ })).props.accessibilityState.checked).toBe(false);
  });

  it('lässt einen Termin, der nie Teil dieses Einkaufs war, den Abschluss nicht aufhalten', async () => {
    // Abgehakt in der 7-Tage-Ansicht: Der Termin an Tag 10 gehörte nicht zu diesem Einkauf.
    await speichere({
      plan,
      einkaufAbgehakt: { ei: eierJeTermin },
      einkaufHakenBis: { ei: plusTage(HEUTE, 6) },
    });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    expect((await screen.findByRole('checkbox', { name: /Ei/ })).props.accessibilityState.checked).toBe(true);
    await fireEvent.press(await screen.findByText(de.einkauf.abschliessen));
    await bis(async () => expect((await gespeichert()).vorrat.ei?.vorhanden).toBe(true));
    expect((await gespeichert()).einkaufAbgehakt).toEqual({});
    expect((await gespeichert()).einkaufHakenBis).toEqual({});
  });
});

describe('Abschluss bei Zutaten, die sich nicht berechnen lassen', () => {
  const milchreis: Rezept = {
    id: 'eigen-milch',
    titel: 'Milchsuppe',
    schwerpunkt: [],
    ernaehrung: [],
    tags: [],
    mahlzeit: 'Abendessen',
    minuten: 10,
    portionen: 2,
    zutaten: [{ zutat_id: 'milch', menge: 2, einheit: 'EL' }],
    schritte: [{ text: 'Kochen.' }],
  };
  const nach = alsKarte([milchreis]);
  const plan = [eintrag('p1', milchreis.id)];
  // Katalogupdate: Milch hat keinen Esslöffel-Faktor mehr.
  const ohneEl = new Map(katalog);
  ohneEl.set('milch', { ...katalog.get('milch')!, umrechnung: {} });

  const abschluss = (kat: typeof ohneEl, haken: Record<string, number | null>) => {
    const anfrage = { plan, rezeptNach: nach, katalog: kat, vorrat: {}, von: HEUTE, bis: plusTage(HEUTE, 6) };
    return planeAbschluss({
      haken,
      posten: berechneListeMitHaken(anfrage, haken, {}),
      plan,
      rezeptNach: nach,
      katalog: kat,
      ungeklaert: new Set(nichtBerechenbar(anfrage).map((l) => l.zutatId)),
    });
  };

  it('bucht eine abgehakte Zutat nicht, solange ihr Bedarf nicht berechenbar ist', () => {
    const ergebnis = abschluss(ohneEl, { milch: 15 });
    expect(ergebnis.gekauft).toEqual([]);
    expect(ergebnis.behalten).toEqual(['milch']);
  });

  it('behält den Haken einer Zutat, die es im Katalog nicht mehr gibt', () => {
    const ohneMilch = new Map(katalog);
    ohneMilch.delete('milch');
    const ergebnis = abschluss(ohneMilch, { milch: 15 });
    expect(ergebnis.gekauft).toEqual([]);
    expect(ergebnis.behalten).toEqual(['milch']);
  });

  it('bucht wie bisher, wenn der Katalog die Umrechnung kennt', () => {
    expect(abschluss(new Map(katalog), { milch: 30 }).gekauft).toEqual([{ zutatId: 'milch', name: 'Milch' }]);
  });
});

describe('Timer: Kennung und Mitteilung (K2, K3)', () => {
  const zumTimer = async () => {
    await fireEvent.press(await screen.findByText(de.kochen.weiter));
  };

  it('startet denselben Schritt nicht zweimal, auch bei zwei Tipps vor dem nächsten Zeichnen', async () => {
    await speichere({ plan: [eintrag('p1', OMELETT)] });
    await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}?plan=p1` });
    await zumTimer();
    const start = await screen.findByText(/Timer starten/);
    // Beide Tipps treffen denselben, noch nicht neu gezeichneten Knopf.
    await act(async () => {
      fireEvent.press(start);
      fireEvent.press(start);
    });
    await bis(async () => expect((await gespeichert()).timer).toHaveLength(1));
    await waitFor(() => expect(mock.planeMitteilung).toHaveBeenCalledTimes(1));
    expect(beimSystem.size).toBe(1);
  });

  it('plant die Mitteilung unter der Kennung des gespeicherten Timers und storniert sie beim Beenden', async () => {
    await speichere({ plan: [eintrag('p1', OMELETT)] });
    await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}?plan=p1` });
    await zumTimer();
    await fireEvent.press(await screen.findByText(/Timer starten/));
    await bis(async () => expect((await gespeichert()).timer[0]?.mitteilung).toBe('geplant'));
    const timer = (await gespeichert()).timer[0];
    // Vor dem Beenden: Die Mitteilung liegt beim System unter der Kennung des Timers.
    expect(mock.planeMitteilung.mock.calls[0][0]).toBe(timer.id);
    expect([...beimSystem]).toEqual([timer.id]);
    expect(timer.planId).toBe('p1');
    await fireEvent.press(await screen.findByText(de.kochen.timerStopp));
    await waitFor(() => expect(mock.storniereMitteilung).toHaveBeenCalledWith(timer.id));
    expect(beimSystem.size).toBe(0);
    // Der Schritt ist wieder frei.
    await fireEvent.press(await screen.findByText(/Timer starten/));
    await waitFor(() => expect(mock.planeMitteilung).toHaveBeenCalledTimes(2));
  });

  it('storniert beim Start eine Mitteilung, deren Timer nie gespeichert wurde', async () => {
    // Die App wurde beendet, nachdem die Mitteilung geplant, aber bevor der Timer gesichert war.
    beimSystem.add('verwaist-1');
    await speichere({ plan: [eintrag('p1', OMELETT)] });
    await renderRouter('./src/app', { initialUrl: '/' });
    await waitFor(() => expect(mock.storniereMitteilung).toHaveBeenCalledWith('verwaist-1'));
    expect(beimSystem.size).toBe(0);
  });
});

describe('Hinweise zu Mitteilungen folgen der aktuellen Erlaubnis (K3)', () => {
  it('zeigt nach neu erteilter Erlaubnis erst den Hinweis und plant dann', async () => {
    mock.holeErlaubnis.mockImplementation(async () => 'nein');
    await speichere({ plan: [eintrag('p1', OMELETT)] });
    await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}?plan=p1` });
    await fireEvent.press(await screen.findByText(de.kochen.weiter));
    expect(await screen.findByText(de.kochen.ohneMitteilung)).toBeTruthy();
    // In den iOS-Einstellungen wurde die Erlaubnis inzwischen erteilt.
    mock.holeErlaubnis.mockImplementation(async () => 'ja');
    await fireEvent.press(screen.getByText(/Timer starten/));
    expect(await screen.findByText(de.kochen.stummHinweis)).toBeTruthy();
    expect(mock.planeMitteilung).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText(/Timer starten/));
    await waitFor(() => expect(mock.planeMitteilung).toHaveBeenCalledTimes(1));
    await bis(async () => expect((await gespeichert()).gesehen.stummHinweis).toBe(true));
  });

  it('warnt an laufenden Timern, wenn die Erlaubnis inzwischen fehlt', async () => {
    mock.holeErlaubnis.mockImplementation(async () => 'nein');
    await speichere({
      plan: [eintrag('p1', OMELETT)],
      timer: [
        { id: 'alt-1', rezeptId: OMELETT, schritt: 1, endeMs: Date.now() + 600_000, dauer: 600, mitteilung: 'geplant' },
        { id: 'alt-2', rezeptId: LACHS, schritt: 0, endeMs: Date.now() + 900_000, dauer: 900, mitteilung: 'geplant' },
      ],
    });
    await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}?plan=p1` });
    await waitFor(() => expect(screen.getAllByText(de.kochen.timerOhneMitteilung)).toHaveLength(2));
  });

  it('fragt bei einem direkten Kochaufruf vor der Erstauswahl nicht nach Mitteilungen', async () => {
    const app = await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}` });
    await waitFor(() => expect(app.getPathname()).toBe('/start'));
    expect(mock.holeErlaubnis).not.toHaveBeenCalled();
  });
});

describe('Koch-Direktlink mit fremdem Planeintrag', () => {
  it('schließt nicht den Planeintrag eines anderen Rezepts ab', async () => {
    await speichere({ plan: [eintrag('pB', LACHS, 0, 6)] });
    await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}?plan=pB` });
    const schritte = rezeptNach.get(OMELETT)!.schritte.length;
    for (let i = 1; i < schritte; i += 1) {
      await fireEvent.press(await screen.findByText(de.kochen.weiter));
    }
    await fireEvent.press(await screen.findByText(de.gekocht.knopf));
    await fireEvent.press(await screen.findByText(de.gekocht.bestaetigen));
    await bis(async () => expect((await gespeichert()).plan).toHaveLength(2));
    const danach = await gespeichert();
    expect(danach.plan.find((e) => e.id === 'pB')?.gekocht).toBe(false);
    expect(danach.plan.find((e) => e.id !== 'pB')).toMatchObject({ rezeptId: OMELETT, gekocht: true });
  });
});

describe('Schreibfehler sind sichtbar', () => {
  it('meldet einen gescheiterten Schreibvorgang und sichert beim erneuten Versuch', async () => {
    await speichere({ plan: [eintrag('p1', LACHS)] });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    const lachs = await screen.findByRole('checkbox', { name: /Lachsfilet/ });
    (AsyncStorage.setItem as jest.Mock).mockImplementationOnce(async () => {
      throw new Error('voll');
    });
    await fireEvent.press(lachs);
    expect(await screen.findByText(de.speicherfehler.titel)).toBeTruthy();
    expect((await gespeichert()).einkaufAbgehakt).toEqual({});
    await fireEvent.press(screen.getByText(de.speicherfehler.erneut));
    await bis(async () => expect((await gespeichert()).einkaufAbgehakt).toHaveProperty('lachsfilet'));
    await waitFor(() => expect(screen.queryByText(de.speicherfehler.titel)).toBeNull());
  });
});

describe('Import: Portionen, Füllmengen, Grenzen (I2, I4)', () => {
  const zutaten = MITGELIEFERTE_ZUTATEN;
  const kichererbsen = zutaten.find((z) => z.name === 'Kichererbsen')!;

  it('meldet Kommazahlen und Spannen als unsicher und liest die benannte Portionszahl', () => {
    expect(lesePortionen('2,5 Portionen')).toEqual({ portionen: 3, unsicher: true });
    expect(lesePortionen('4–6 Portionen')).toEqual({ portionen: 6, unsicher: true });
    expect(lesePortionen('2 bis 3 Portionen')).toEqual({ portionen: 3, unsicher: true });
    expect(lesePortionen('1 Stück (12 Portionen)')).toEqual({ portionen: 12, unsicher: false });
    expect(lesePortionen('1 Blech (12 Portionen)')).toEqual({ portionen: 12, unsicher: false });
    expect(lesePortionen('12 Stück')).toEqual({ portionen: 12, unsicher: false });
    expect(lesePortionen('1 Stück (2 Bleche)')).toEqual({ portionen: 1, unsicher: true });
    expect(lesePortionen('4')).toEqual({ portionen: 4, unsicher: false });
    expect(lesePortionen('ein Blech')).toEqual({ portionen: 2, unsicher: true });
  });

  it('übernimmt keine Katalogdose, wenn die Zeile eine andere Füllmenge nennt', () => {
    expect(kichererbsen.stueck_inhalt).toBe('400 g Füllmenge');
    for (const zeile of ['1 Dose Kichererbsen, 100 g Füllmenge', '1 Dose Kichererbsen (100 g Füllmenge)']) {
      expect(schlageVor(zeile, zutaten).art).toBe('frei');
      // Auch beim Antippen von Hand wird keine Menge vorbelegt.
      expect(mengeFuerZuordnung(zerlegeZutat(zeile), kichererbsen)).toBeNull();
    }
    expect(schlageVor('1 Dose Kichererbsen (ca. 400 g)', zutaten)).toMatchObject({ art: 'katalog', menge: 1 });
    expect(schlageVor('1 Dose Kichererbsen, abgetropft', zutaten)).toMatchObject({ art: 'katalog', menge: 1 });
  });

  it('meldet einen gekürzten Titel', () => {
    const rezept = leseRezept({ name: 'T'.repeat(121), recipeIngredient: ['1 Ei'] });
    expect(rezept?.titel).toHaveLength(120);
    expect(rezept?.gekuerzt).toBe(true);
    expect(leseRezept({ name: 'T'.repeat(120), recipeIngredient: ['1 Ei'] })?.gekuerzt).toBeUndefined();
  });

  it('findet ein gültiges Rezept auch hinter 50 leeren Rezeptknoten', () => {
    const leer = Array.from({ length: 50 }, () => ({ '@type': 'Recipe' }));
    const html = `<script type="application/ld+json">${JSON.stringify([
      ...leer,
      { '@type': 'Recipe', name: 'Spät', recipeIngredient: ['1 Ei'] },
    ])}</script>`;
    expect(leseSeite(html)?.titel).toBe('Spät');
  });

  it('weist ungültige Adressen vor dem Abruf zurück', async () => {
    for (const adresse of ['https://a.de:99999/x', 'https://a.de:/x', 'http://a..de', 'https://a.de/x y', 'ftp://a.de']) {
      expect(pruefeAdresse(adresse)).toBeNull();
    }
    expect(pruefeAdresse(' https://beispiel.de:8080/rezept?id=1 ')).toBe('https://beispiel.de:8080/rezept?id=1');
    const abruf = jest.fn();
    globalThis.fetch = abruf as unknown as typeof fetch;
    expect(await importiere('https://a.de:99999/x')).toEqual({ fehler: 'adresse' });
    expect(abruf).not.toHaveBeenCalled();
  });

  it('bricht eine zu große Antwort ohne Längenangabe schon beim Lesen ab', async () => {
    const stueck = new Uint8Array(1_000_000);
    let gelesen = 0;
    const text = jest.fn();
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      url: 'https://beispiel.de/gross',
      headers: { get: () => null },
      body: {
        getReader: () => ({
          read: async () => {
            gelesen += 1;
            return { done: false, value: stueck };
          },
        }),
      },
      text,
    })) as unknown as typeof fetch;
    expect(await importiere('https://beispiel.de/gross')).toEqual({ fehler: 'zuGross' });
    expect(gelesen).toBe(Math.floor(MAX_ZEICHEN / stueck.length) + 1);
    expect(text).not.toHaveBeenCalled();
  });

  it('behält die Hinweise zum eingelesenen Entwurf, wenn ein zweiter Abruf scheitert', async () => {
    await speichere({});
    const seite = `<script type="application/ld+json">${JSON.stringify({
      '@type': 'Recipe',
      name: 'Suppe',
      recipeYield: '4–6 Portionen',
      recipeIngredient: ['1 Ei'],
      recipeInstructions: ['Kochen.'],
    })}</script>`;
    const abruf = jest
      .fn()
      .mockResolvedValueOnce({ ok: true, url: 'https://beispiel.de/suppe', headers: { get: () => null }, text: async () => seite })
      .mockResolvedValueOnce({ ok: false, status: 404, url: 'https://beispiel.de/weg', headers: { get: () => null } });
    globalThis.fetch = abruf as unknown as typeof fetch;
    await renderRouter('./src/app', { initialUrl: '/eigenes' });
    await fireEvent.changeText(await screen.findByPlaceholderText(de.eigenes.linkPlatzhalter), 'https://beispiel.de/suppe');
    await fireEvent.press(screen.getByText(de.eigenes.importieren));
    expect(await screen.findByText(new RegExp(de.eigenes.portionenPruefen))).toBeTruthy();
    await fireEvent.press(screen.getByText(de.eigenes.importieren));
    expect(await screen.findByText(de.eigenes.fehler.seite)).toBeTruthy();
    expect(screen.getByText(new RegExp(de.eigenes.portionenPruefen))).toBeTruthy();
  });
});

describe('Altstand: freie Zeilen mit mehrdeutigem Schlüssel', () => {
  const eigen = {
    id: 'eigen-s',
    titel: 'Nudeln',
    zutaten: [],
    freie_zutaten: ['Sauce: rot', '0:Sauce: rot', '0:Sauce: rot'],
    schritte: [{ text: 'Kochen.' }],
  };

  it('lässt einen Haken offen, der zugleich alter Text und neue Kennung sein kann', () => {
    const geladen = ausGespeichertem({
      eigeneRezepte: [eigen],
      plan: [eintrag('p1', 'eigen-s')],
      einkaufAbgehakt: { 'frei:p1:0:Sauce: rot': null },
    });
    // Weder die erste Zeile noch die beiden gleichlautenden werden geraten.
    expect(geladen.einkaufAbgehakt).toEqual({});
  });

  it('rührt einen Stand im neuen Format nicht mehr an', () => {
    const neu = ausGespeichertem({
      datenstand: 2,
      eigeneRezepte: [eigen],
      plan: [eintrag('p1', 'eigen-s')],
      einkaufAbgehakt: { 'frei:p1:0:Sauce: rot': null },
    });
    expect(neu.einkaufAbgehakt).toEqual({ 'frei:p1:0:Sauce: rot': null });
  });
});
