import AsyncStorage from '@react-native-async-storage/async-storage';
import { useKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AppState } from 'react-native';

import { de } from '@/i18n/de';
import { alsTag } from '@/lib/datum';
import { mitGrenze, planeAbgleich } from '@/lib/kochtimer';
import * as mitteilungen from '@/lib/mitteilungen';
import { alsKarte, MITGELIEFERTE_REZEPTE } from '@/lib/rezepte';
import { ausGespeichertem, reduziere, STARTZUSTAND, type Kochtimer, type Zustand } from '@/lib/zustand';

/**
 * Kochmodus und Timer nach der dritten Prüfrunde (Codex BMAD und Gemini Goldfish, 29.11.2026).
 * Regeln K1 bis K5, M2, M5 und V2. Wo der Befund am Bildschirm entstand, prüft der Test dort.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: () => [true, null] }));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
jest.mock('@/lib/mitteilungen', () => ({
  richteMitteilungenEin: jest.fn(),
  holeErlaubnis: jest.fn(async () => 'ja'),
  leseErlaubnis: jest.fn(async () => 'ja'),
  planeMitteilung: jest.fn(async () => true),
  storniereMitteilung: jest.fn(async () => true),
  ausstehendeMitteilungen: jest.fn(async () => []),
}));

jest.setTimeout(20_000);

const SCHLUESSEL = 'recipster.zustand.v1';
const HEUTE = alsTag(new Date());
const mock = mitteilungen as jest.Mocked<typeof mitteilungen>;
const wach = useKeepAwake as jest.Mock;
const rezeptNach = alsKarte(MITGELIEFERTE_REZEPTE);
const OMELETT = 'omelett-spinat-feta';
const LACHS = 'lachs-brokkoli-zitronenbutter';

/** Nachbau der beim System ausstehenden Mitteilungen. */
const beimSystem = new Set<string>();

const eintrag = (id: string, rezeptId: string, portionen = 2, gekocht = false) => ({
  id,
  datum: HEUTE,
  mahlzeit: 'Abendessen' as const,
  rezeptId,
  portionen,
  gekocht,
});

const timer = (teil: Partial<Kochtimer> & { id: string; rezeptId: string; schritt: number }): Kochtimer => ({
  endeMs: Date.now() + 600_000,
  dauer: 600,
  mitteilung: 'geplant',
  ...teil,
});

async function speichere(zustand: Partial<Zustand>) {
  await AsyncStorage.setItem(SCHLUESSEL, JSON.stringify({ ...STARTZUSTAND, gesehen: { start: true }, ...zustand }));
}

async function gespeichert(): Promise<Zustand> {
  return ausGespeichertem(JSON.parse((await AsyncStorage.getItem(SCHLUESSEL)) ?? '{}'));
}

/** `waitFor` mit asynchroner Prüfung hinterlässt offene Zeitgeber. Deshalb diese Schleife. */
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

/** Fängt die Abos auf Rückkehr in die App ab, um sie im Test auszulösen. */
let rueckkehr: ((status: string) => void)[] = [];
async function kehreZurueck() {
  await act(async () => {
    for (const abo of rueckkehr) {
      abo('active');
    }
  });
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  beimSystem.clear();
  rueckkehr = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_art, abo) => {
    rueckkehr.push(abo as (status: string) => void);
    return { remove: () => (rueckkehr = rueckkehr.filter((a) => a !== abo)) } as never;
  });
  mock.holeErlaubnis.mockImplementation(async () => 'ja');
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
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Abgleich zwischen Timern und Mitteilungen (K2, K3)', () => {
  const jetzt = 1_800_000_000_000;
  const t = (id: string, mitteilung: Kochtimer['mitteilung'], endeMs = jetzt + 60_000): Kochtimer => ({
    id,
    rezeptId: 'r',
    schritt: Number(id.replace(/\D/g, '')) || 0,
    endeMs,
    mitteilung,
  });

  it('storniert jede ausstehende Mitteilung ohne Timer und lässt die eigenen stehen', () => {
    expect(planeAbgleich([t('a1', 'geplant')], ['a1', 'fremd'], 'ja', jetzt)).toEqual({
      stornieren: ['fremd'],
      planen: [],
      stand: [],
    });
  });

  it('plant offene Mitteilungen und meldet gefundene als geplant', () => {
    const plan = planeAbgleich([t('a1', 'offen'), t('a3', 'offen')], ['a3'], 'ja', jetzt);
    expect(plan.planen.map((x) => x.id)).toEqual(['a1']);
    expect(plan.stand).toEqual([{ id: 'a3', mitteilung: 'geplant' }]);
  });

  it('plant eine schon gekommene Mitteilung nicht neu, auch wenn die Uhr zurückgestellt wurde', () => {
    // Geplant und nicht mehr beim System heißt: Sie kam. Die Endzeit liegt nach dem Zurückstellen wieder vorn.
    expect(planeAbgleich([t('a2', 'geplant')], [], 'ja', jetzt)).toEqual({ stornieren: [], planen: [], stand: [] });
  });

  it('nimmt bei fehlender Erlaubnis allen Timern die Mitteilung und storniert sie', () => {
    const plan = planeAbgleich([t('a1', 'geplant'), t('a2', 'offen')], ['a1'], 'nein', jetzt);
    expect(plan.stand).toEqual([
      { id: 'a1', mitteilung: 'keine' },
      { id: 'a2', mitteilung: 'keine' },
    ]);
    expect(plan.stornieren).toEqual(['a1']);
    expect(plan.planen).toEqual([]);
  });

  it('ändert bei unbekannter Erlaubnis nichts außer verwaisten Mitteilungen', () => {
    expect(planeAbgleich([t('a1', 'offen'), t('a2', 'geplant')], ['a2', 'alt'], null, jetzt)).toEqual({
      stornieren: ['alt'],
      planen: [],
      stand: [],
    });
  });

  it('plant für einen abgelaufenen Timer nichts mehr und behauptet nicht, dass keine Mitteilung kam', () => {
    // Abbruch nach dem Planen, vor dem Speichern von „geplant“: Ob sie kam, weiß die App nicht.
    const plan = planeAbgleich([t('a1', 'offen', jetzt - 1), t('a2', 'geplant', jetzt - 1)], [], 'ja', jetzt);
    expect(plan).toEqual({ stornieren: [], planen: [], stand: [] });
  });

  it('wartet nicht länger als die Grenze auf eine hängende Antwort des Systems', async () => {
    jest.useFakeTimers();
    try {
      const haengt = new Promise<boolean>(() => {});
      const ergebnis = mitGrenze(haengt, false, 1000);
      jest.advanceTimersByTime(1000);
      await expect(ergebnis).resolves.toBe(false);
      await expect(mitGrenze(Promise.resolve(true), false, 1000)).resolves.toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('storniert die Mitteilung eines Timers, der ohne Mitteilung läuft', () => {
    expect(planeAbgleich([t('a1', 'keine')], ['a1'], 'ja', jetzt).stornieren).toEqual(['a1']);
  });
});

describe('Timer und Mitteilung am echten Bildschirm (K2, K3)', () => {
  it('versucht eine gescheiterte Stornierung bei der Rückkehr in die App erneut', async () => {
    beimSystem.add('verwaist-1');
    let erster = true;
    mock.storniereMitteilung.mockImplementation(async (kennung: string) => {
      if (erster) {
        erster = false;
        return false;
      }
      beimSystem.delete(kennung);
      return true;
    });
    await speichere({});
    await renderRouter('./src/app', { initialUrl: '/' });
    await waitFor(() => expect(mock.storniereMitteilung).toHaveBeenCalledTimes(1));
    expect(beimSystem.has('verwaist-1')).toBe(true);
    await kehreZurueck();
    await waitFor(() => expect(mock.storniereMitteilung).toHaveBeenCalledTimes(2));
    expect(beimSystem.size).toBe(0);
  });

  it('plant nach einem Neustart die Mitteilung eines gespeicherten Timers, dessen Planung nie fertig wurde', async () => {
    await speichere({ timer: [timer({ id: 'k-offen', rezeptId: OMELETT, schritt: 1, mitteilung: 'offen' })] });
    await renderRouter('./src/app', { initialUrl: '/' });
    await waitFor(() => expect(mock.planeMitteilung).toHaveBeenCalledTimes(1));
    expect(mock.planeMitteilung.mock.calls[0][0]).toBe('k-offen');
    await bis(async () => expect((await gespeichert()).timer[0].mitteilung).toBe('geplant'));
  });

  it('verwirft einen Start, der vor „Fertig gekocht“ begann und erst danach ankommt (K2)', async () => {
    await speichere({ plan: [eintrag('p1', OMELETT)] });
    await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}?plan=p1` });
    await fireEvent.press(await screen.findByText(de.kochen.weiter));
    const start = await screen.findByText(/Timer starten/);
    // Die Erlaubnisabfrage hängt, zum Beispiel weil iOS gerade fragt.
    let antworte: (e: mitteilungen.Erlaubnis) => void = () => {};
    mock.holeErlaubnis.mockImplementationOnce(() => new Promise((ja) => (antworte = ja)));
    // Nicht auf den Tipp warten: Er hängt bis zur Antwort.
    await act(async () => {
      fireEvent.press(start);
    });
    await fireEvent.press(screen.getByText(de.kochen.weiter));
    await fireEvent.press(screen.getByText(de.kochen.weiter));
    await fireEvent.press(await screen.findByText(de.gekocht.knopf));
    await fireEvent.press(await screen.findByText(de.gekocht.bestaetigen));
    await bis(async () => expect((await gespeichert()).plan[0].gekocht).toBe(true));
    await act(async () => {
      antworte('ja');
      for (let i = 0; i < 10; i += 1) {
        await Promise.resolve();
      }
    });
    expect((await gespeichert()).timer).toEqual([]);
    expect(mock.planeMitteilung).not.toHaveBeenCalled();
  });

  it('startet nach einem Abschluss sofort neu, auch wenn die alte Mitteilung noch geplant wird (K2)', async () => {
    // Erstes Kochen aus p1: Die Planung der Mitteilung hängt.
    await speichere({ plan: [eintrag('p1', OMELETT), eintrag('p2', OMELETT)] });
    const haengend: { kennung: string; weiter: () => void }[] = [];
    mock.planeMitteilung.mockImplementationOnce(
      (kennung: string) =>
        new Promise((ja) =>
          haengend.push({
            kennung,
            weiter: () => {
              beimSystem.add(kennung);
              ja(true);
            },
          })
        )
    );
    await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}?plan=p1` });
    await fireEvent.press(await screen.findByText(de.kochen.weiter));
    await fireEvent.press(await screen.findByText(/Timer starten/));
    await waitFor(() => expect(haengend).toHaveLength(1));
    await fireEvent.press(screen.getByText(de.kochen.weiter));
    await fireEvent.press(screen.getByText(de.kochen.weiter));
    await fireEvent.press(await screen.findByText(de.gekocht.knopf));
    await fireEvent.press(await screen.findByText(de.gekocht.bestaetigen));
    await bis(async () => expect((await gespeichert()).timer).toEqual([]));

    // Zweites Kochen aus p2, derselbe Schritt, während die alte Planung noch hängt.
    await act(async () => router.push(`/kochen/${OMELETT}?plan=p2`));
    await fireEvent.press(await screen.findByText(de.kochen.weiter));
    await fireEvent.press(await screen.findByText(/Timer starten/));
    await bis(async () => expect((await gespeichert()).timer).toHaveLength(1));
    const neu = (await gespeichert()).timer[0];
    expect(neu.planId).toBe('p2');

    // Die alte Planung kommt verspätet an: ihre Mitteilung wird storniert, die neue bleibt.
    await act(async () => haengend[0].weiter());
    await waitFor(() => expect(mock.storniereMitteilung).toHaveBeenCalledWith(haengend[0].kennung));
    await waitFor(() => expect([...beimSystem]).toEqual([neu.id]));
  });

  it('verwirft einen zweiten Tipp, solange der erste noch auf die Erlaubnis wartet, und legt nur einen Timer an (K2)', async () => {
    await speichere({ plan: [eintrag('p1', OMELETT)] });
    await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}?plan=p1` });
    await fireEvent.press(await screen.findByText(de.kochen.weiter));
    const start = await screen.findByText(/Timer starten/);
    let antworte: (e: mitteilungen.Erlaubnis) => void = () => {};
    mock.holeErlaubnis.mockImplementationOnce(() => new Promise((ja) => (antworte = ja)));
    await act(async () => {
      // Zwei Tipps. Der erste wartet auf die Erlaubnis, der zweite trifft auf den wartenden ersten.
      fireEvent.press(start);
      fireEvent.press(start);
    });
    await act(async () => {
      antworte('ja');
      for (let i = 0; i < 10; i += 1) {
        await Promise.resolve();
      }
    });
    await bis(async () => expect((await gespeichert()).timer).toHaveLength(1));
    await fireEvent.press(await screen.findByText(de.kochen.timerStopp));
    await bis(async () => expect((await gespeichert()).timer).toHaveLength(0));
    await act(async () => {
      for (let i = 0; i < 10; i += 1) {
        await Promise.resolve();
      }
    });
    expect(mock.holeErlaubnis).toHaveBeenCalledTimes(2);
    expect((await gespeichert()).timer).toEqual([]);
  });

  it('zeigt bei einem Lesefehler der Erlaubnis keinen Vorschau-Text und startet mit dem gezeigten Stand (K3)', async () => {
    await speichere({ plan: [eintrag('p1', OMELETT)], gesehen: { start: true, stummHinweis: true } });
    await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}?plan=p1` });
    await fireEvent.press(await screen.findByText(de.kochen.weiter));
    const start = await screen.findByText(/Timer starten/);
    mock.holeErlaubnis.mockImplementation(async () => null);
    await fireEvent.press(start);
    await bis(async () => expect((await gespeichert()).timer).toHaveLength(1));
    expect(screen.queryByText(de.kochen.ohneMitteilungHier)).toBeNull();
    await waitFor(() => expect(mock.planeMitteilung).toHaveBeenCalledTimes(1));
  });

  it('zeigt nach wieder erteilter Erlaubnis erst einen Hinweis, auch wenn der Stummhinweis schon gesehen war (K3)', async () => {
    mock.holeErlaubnis.mockImplementation(async () => 'nein');
    await speichere({ plan: [eintrag('p1', OMELETT)], gesehen: { start: true, stummHinweis: true } });
    await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}?plan=p1` });
    await fireEvent.press(await screen.findByText(de.kochen.weiter));
    expect(await screen.findByText(de.kochen.ohneMitteilung)).toBeTruthy();
    mock.holeErlaubnis.mockImplementation(async () => 'ja');
    await fireEvent.press(screen.getByText(/Timer starten/));
    expect(await screen.findByText(de.kochen.mitteilungWiederAn)).toBeTruthy();
    expect((await gespeichert()).timer).toEqual([]);
    await fireEvent.press(screen.getByText(/Timer starten/));
    await bis(async () => expect((await gespeichert()).timer).toHaveLength(1));
    await waitFor(() => expect(mock.planeMitteilung).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(de.kochen.mitteilungWiederAn)).toBeNull();
  });

  it('nimmt laufenden Timern die Mitteilung, wenn die Erlaubnis inzwischen fehlt, und sagt es auf Heute', async () => {
    beimSystem.add('k1');
    await speichere({ timer: [timer({ id: 'k1', rezeptId: OMELETT, schritt: 1 })] });
    mock.leseErlaubnis.mockImplementation(async () => 'nein');
    await renderRouter('./src/app', { initialUrl: '/' });
    await bis(async () => expect((await gespeichert()).timer[0].mitteilung).toBe('keine'));
    expect(beimSystem.size).toBe(0);
    expect(await screen.findByText(de.kochen.timerOhneMitteilung)).toBeTruthy();
  });
});

describe('Laufende Timer nach einem Neustart (K5)', () => {
  it('zeigt sie auf Heute und führt in den Kochmodus des Planeintrags zurück', async () => {
    await speichere({
      plan: [eintrag('p1', OMELETT)],
      timer: [timer({ id: 'k1', rezeptId: OMELETT, schritt: 1, planId: 'p1', endeMs: Date.now() + 300_000, dauer: 300 })],
    });
    beimSystem.add('k1');
    const app = await renderRouter('./src/app', { initialUrl: '/' });
    expect(await screen.findByText(de.kochen.laufend)).toBeTruthy();
    expect(screen.getByText(/nächster in [45]:\d\d/)).toBeTruthy();
    await fireEvent.press(screen.getByText(de.kochen.weiterkochen));
    await waitFor(() => expect(app.getPathname()).toBe(`/kochen/${OMELETT}`));
    expect(app.getSearchParams()).toMatchObject({ plan: 'p1' });
  });

  it('lässt Timer eines nicht mehr vorhandenen Rezepts auf Heute beenden', async () => {
    beimSystem.add('k1');
    await speichere({ timer: [timer({ id: 'k1', rezeptId: 'gibt-es-nicht', schritt: 0 })] });
    await renderRouter('./src/app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByText(de.kochen.timerStopp));
    await bis(async () => expect((await gespeichert()).timer).toEqual([]));
    await waitFor(() => expect(beimSystem.size).toBe(0));
  });

  it('zeigt auf Heute nichts, wenn kein Timer läuft', async () => {
    await speichere({ plan: [eintrag('p1', OMELETT)] });
    await renderRouter('./src/app', { initialUrl: '/' });
    expect(await screen.findByText(de.heute.titel)).toBeTruthy();
    expect(screen.queryByText(de.kochen.laufend)).toBeNull();
  });
});

describe('Anzeige der Restzeit (K2)', () => {
  it('zeigt auch bei anderen Timern nie mehr als die Startdauer', async () => {
    // Die Uhr wurde zurückgestellt: Bis zur Endzeit sind es zehn Stunden, gestartet wurde mit zehn Minuten.
    await speichere({
      timer: [timer({ id: 'k1', rezeptId: LACHS, schritt: 1, endeMs: Date.now() + 36_000_000, dauer: 600 })],
    });
    await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}` });
    expect(await screen.findByText(de.kochen.timerSchritt(2, '10:00'))).toBeTruthy();
  });
});

describe('Kochmodus: Einstieg und Abschluss (K1, K4, M2, M5, V2)', () => {
  it('hält den Bildschirm auf der Meldung „nicht gefunden“ nicht an (K1)', async () => {
    await speichere({});
    await renderRouter('./src/app', { initialUrl: '/kochen/gibt-es-nicht' });
    expect(await screen.findByText(de.rezept.nichtGefunden)).toBeTruthy();
    expect(wach).not.toHaveBeenCalled();
  });

  it('hält den Bildschirm an, solange gekocht wird (K1)', async () => {
    await speichere({});
    await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}` });
    expect(await screen.findByText(de.kochen.schritt(1, rezeptNach.get(OMELETT)!.schritte.length))).toBeTruthy();
    expect(wach).toHaveBeenCalled();
  });

  it('nennt den gewählten Koch als Tippgeber, sichtbar und für VoiceOver (K4)', async () => {
    await speichere({ einstellungen: { ...STARTZUSTAND.einstellungen, kochwelt: 'pilz-1' } });
    await renderRouter('./src/app', { initialUrl: `/kochen/${LACHS}` });
    expect(await screen.findByText(de.kochen.tipp(de.koch.figuren.pilz))).toBeTruthy();
  });

  it('zeigt abweichende Portionen schon beim ersten Schritt und sagt, dass Zeiten bleiben (M5)', async () => {
    await speichere({ plan: [eintrag('p1', OMELETT, 4)] });
    await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}?plan=p1` });
    expect(await screen.findByText(de.kochen.portionenHinweis(4))).toBeTruthy();
    // Die Timerdauer bleibt die des Rezepts.
    await fireEvent.press(screen.getByText(de.kochen.weiter));
    const sekunden = rezeptNach.get(OMELETT)!.schritte[1].timer_sekunden!;
    expect(
      await screen.findByText(de.kochen.timerStart(`${Math.floor(sekunden / 60)}:${String(sekunden % 60).padStart(2, '0')}`))
    ).toBeTruthy();
    expect(screen.queryByText(de.kochen.portionenHinweis(4))).toBeNull();
  });

  it('zeigt beim ersten Schritt keinen Portionenhinweis, wenn die Portionen stimmen (M5)', async () => {
    await speichere({ plan: [eintrag('p1', OMELETT, 2)] });
    await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}?plan=p1` });
    expect(await screen.findByText(rezeptNach.get(OMELETT)!.schritte[0].text)).toBeTruthy();
    expect(screen.queryByText(de.kochen.portionenHinweis(2))).toBeNull();
  });

  it('schließt einen schon gekochten Planeintrag über den Direktlink nicht ein zweites Mal ab (M2)', async () => {
    await speichere({ plan: [eintrag('p1', OMELETT, 3, true)] });
    await renderRouter('./src/app', { initialUrl: `/kochen/${OMELETT}?plan=p1` });
    // Gekocht wird mit den Portionen des Eintrags, wie beim Weg über die Rezeptseite.
    expect(await screen.findByText(de.kochen.portionenHinweis(3))).toBeTruthy();
    const anzahl = rezeptNach.get(OMELETT)!.schritte.length;
    for (let i = 1; i < anzahl; i += 1) {
      await fireEvent.press(await screen.findByText(de.kochen.weiter));
    }
    await fireEvent.press(await screen.findByText(de.gekocht.knopf));
    await fireEvent.press(await screen.findByText(de.gekocht.bestaetigen));
    await bis(async () => expect((await gespeichert()).plan).toHaveLength(2));
    const plan = (await gespeichert()).plan;
    expect(plan.find((e) => e.id === 'p1')).toMatchObject({ gekocht: true, portionen: 3 });
    expect(plan.find((e) => e.id !== 'p1')).toMatchObject({ rezeptId: OMELETT, gekocht: true, portionen: 3 });
  });

  it('bietet bei einem Rezept ohne Schritte Zutaten und „Fertig gekocht“ direkt an (V2)', async () => {
    const rezept = {
      id: 'eigen-ohne-schritte',
      titel: 'Salat aus dem Kühlschrank',
      mahlzeit: 'Abendessen',
      minuten: 0,
      portionen: 2,
      ernaehrung: [],
      zutaten: [{ zutat_id: 'salatgurke', menge: 1, einheit: 'Stück' }],
      freie_zutaten: [],
      schritte: [],
    };
    await speichere({
      eigeneRezepte: [rezept as never],
      plan: [eintrag('p1', rezept.id)],
      vorrat: { salatgurke: { vorhanden: true } },
    });
    await renderRouter('./src/app', { initialUrl: `/kochen/${rezept.id}?plan=p1` });
    expect(await screen.findByText(de.kochen.ohneSchritte)).toBeTruthy();
    expect(screen.getByText(/Salatgurke/)).toBeTruthy();
    expect(wach).toHaveBeenCalled();
    await fireEvent.press(screen.getByText(de.gekocht.knopf));
    await fireEvent.press(await screen.findByText(de.gekocht.bestaetigen));
    await bis(async () => expect((await gespeichert()).plan[0].gekocht).toBe(true));
    expect((await gespeichert()).vorrat.salatgurke).toEqual({ vorhanden: false });
  });

  it('erklärt im Abschlussblatt, wenn es nichts aus dem Vorrat zu nehmen gibt', async () => {
    const rezept = {
      id: 'eigen-frei',
      titel: 'Omas Suppe',
      mahlzeit: 'Abendessen',
      minuten: 0,
      portionen: 2,
      ernaehrung: [],
      zutaten: [],
      freie_zutaten: ['1 Suppenhuhn'],
      schritte: [{ text: 'Alles kochen.' }],
    };
    await speichere({ eigeneRezepte: [rezept as never] });
    await renderRouter('./src/app', { initialUrl: `/kochen/${rezept.id}` });
    await fireEvent.press(await screen.findByText(de.gekocht.knopf));
    expect(await screen.findByText(de.gekocht.keineZutaten)).toBeTruthy();
  });
});

describe('Gespeicherte Timer laden (K2)', () => {
  it('wandelt Timer aus dem alten Format um und verwirft kaputte und doppelte', () => {
    const geladen = ausGespeichertem({
      timer: [
        // Altes Format mit der Kennung, die das System vergeben hatte.
        { rezeptId: 'a', schritt: 0, endeMs: 5000, dauer: 60, mitteilungId: 'sys-1' },
        // Altes Format ohne Mitteilung.
        { rezeptId: 'a', schritt: 1, endeMs: 6000 },
        // Doppelt: derselbe Schritt, dieselbe Kennung.
        { id: 'neu-1', rezeptId: 'a', schritt: 0, endeMs: 7000, mitteilung: 'geplant' },
        { id: 'sys-1', rezeptId: 'b', schritt: 0, endeMs: 7000, mitteilung: 'geplant' },
        // Kaputt.
        { id: 'x1', rezeptId: 'c', schritt: 1.5, endeMs: 7000, mitteilung: 'offen' },
        { id: 'x2', rezeptId: 'c', schritt: -1, endeMs: 7000, mitteilung: 'offen' },
        { id: 'x3', rezeptId: '', schritt: 0, endeMs: 7000, mitteilung: 'offen' },
        { id: 'x4', rezeptId: 'c', schritt: 0, endeMs: Number.NaN, mitteilung: 'offen' },
        { id: 'x5', rezeptId: 'c', schritt: 0, endeMs: 0, mitteilung: 'offen' },
        // Unbekannter Stand der Mitteilung: Der Abgleich prüft nach.
        { id: 'neu-2', rezeptId: 'd', schritt: 2, endeMs: 8000, mitteilung: 'irgendwas', planId: 'p9' },
      ],
    });
    expect(geladen.timer).toEqual([
      { id: 'sys-1', rezeptId: 'a', schritt: 0, endeMs: 5000, dauer: 60, mitteilung: 'geplant' },
      { id: 'kochtimer-alt-1-a', rezeptId: 'a', schritt: 1, endeMs: 6000, mitteilung: 'keine' },
      { id: 'neu-2', rezeptId: 'd', schritt: 2, planId: 'p9', endeMs: 8000, mitteilung: 'offen' },
    ]);
  });

  it('beginnt die Zählung der Kochvorgänge nach dem Laden neu', () => {
    const z = reduziere(STARTZUSTAND, { typ: 'gekocht', planId: 'x', heute: HEUTE, aufgebraucht: [] });
    expect(z).toBe(STARTZUSTAND);
    const mitPlan = reduziere(STARTZUSTAND, { typ: 'planHinzu', eintrag: eintrag('p1', OMELETT) });
    const gekocht = reduziere(mitPlan, { typ: 'gekocht', planId: 'p1', heute: HEUTE, aufgebraucht: [] });
    expect(gekocht.kochrunde[OMELETT]).toBe(1);
    expect(ausGespeichertem(JSON.parse(JSON.stringify(gekocht))).kochrunde).toEqual({});
  });

  it('lässt „keine Mitteilung“ nicht nachträglich zu „geplant“ werden', () => {
    let z = reduziere(STARTZUSTAND, {
      typ: 'timerStart',
      runde: 0,
      timer: timer({ id: 'k1', rezeptId: 'a', schritt: 0, mitteilung: 'keine' }),
    });
    z = reduziere(z, { typ: 'timerMitteilung', id: 'k1', mitteilung: 'geplant' });
    expect(z.timer[0].mitteilung).toBe('keine');
  });
});

describe('Texte zum Timer (K3)', () => {
  it('sagt nicht, dass der Timer bei geschlossener App stehen bleibt', () => {
    // Der Timer rechnet über die gespeicherte Endzeit weiter. Es fehlt nur die Mitteilung.
    expect(de.kochen.ohneMitteilung).not.toMatch(/solange die App offen ist/);
    expect(de.kochen.ohneMitteilungHier).not.toMatch(/solange die Seite offen ist/);
    expect(de.kochen.timerOhneMitteilung).not.toMatch(/läuft nur in der App/);
  });
});
