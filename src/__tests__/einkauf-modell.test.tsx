import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { de } from '@/i18n/de';
import { alsTag, plusTage } from '@/lib/datum';
import type { Rezept } from '@/lib/rezepte';
import { ausGespeichertem, STARTZUSTAND, type Zustand } from '@/lib/zustand';

/**
 * Einkauf und Vorrat am gerenderten Bildschirm, bis in den gespeicherten Zustand.
 * Jeder Fall stellt einen Befund aus der dritten Prüfrunde nach (Codex BMAD und Gemini Goldfish,
 * 29.11.2026). Die Tests sind so geschrieben, dass sie ohne die Korrektur scheitern.
 * Gespeichert wird hier im alten Format (Datenstand 2), damit auch die Umwandlung mitläuft.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: () => [true, null] }));
jest.mock('@/lib/mitteilungen', () => ({
  richteMitteilungenEin: jest.fn(),
  holeErlaubnis: jest.fn(async () => 'ja'),
  planeMitteilung: jest.fn(async () => 'm-1'),
  storniereMitteilung: jest.fn(),
}));

jest.setTimeout(60_000);

const SCHLUESSEL = 'recipster.zustand.v1';
const HEUTE = alsTag(new Date());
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

function eigenes(id: string, zutaten: Rezept['zutaten'], frei: string[] = [], portionen = 1): Rezept {
  return {
    id,
    titel: `Eigenes ${id}`,
    schwerpunkt: [],
    ernaehrung: [],
    tags: [],
    mahlzeit: 'Abendessen',
    minuten: 10,
    portionen,
    zutaten,
    schritte: [{ text: 'Zubereiten.' }],
    quelle: 'eigen',
    ...(frei.length > 0 ? { freie_zutaten: frei } : {}),
  };
}

/** Speichert im Format von Datenstand 2: Haken in einkaufAbgehakt und einkaufHakenBis. */
async function speichereAlt(zustand: Record<string, unknown>) {
  const { einkaufHaken: _neu, ...ohneNeu } = STARTZUSTAND as unknown as Record<string, unknown>;
  void _neu;
  await AsyncStorage.setItem(
    SCHLUESSEL,
    JSON.stringify({
      ...ohneNeu,
      datenstand: 2,
      einkaufAbgehakt: {},
      einkaufHakenBis: {},
      gesehen: { start: true },
      ...zustand,
    })
  );
}

async function gespeichert(): Promise<Zustand> {
  return ausGespeichertem(JSON.parse((await AsyncStorage.getItem(SCHLUESSEL)) ?? '{}'));
}

/** Siehe pruefung-3: `waitFor` mit asynchroner Prüfung hinterlässt offene Zeitgeber. */
async function bis(pruefe: () => Promise<void> | void) {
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

async function warteAufLaden() {
  await screen.findByText(de.einkauf.titel, {}, { timeout: 10_000 });
}

const checkbox = (name: RegExp) => screen.getByRole('checkbox', { name });
const istAbgehakt = (name: RegExp) => checkbox(name).props.accessibilityState.checked as boolean;

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('Keine unsichtbaren Haken (Gemini W2, Codex E3)', () => {
  it('nimmt den Haken weg, wenn die Zutat in „Vorrat prüfen“ als vorhanden markiert wird', async () => {
    await speichereAlt({
      plan: [eintrag('p1', OMELETT, 0, 1)],
      einkaufAbgehakt: { ei: 1 },
      einkaufHakenBis: { ei: plusTage(HEUTE, 6) },
    });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await warteAufLaden();
    await fireEvent.press(screen.getByText(de.einkauf.vorratPruefen));
    await fireEvent.press(await screen.findByRole('checkbox', { name: /^Fehlt, Ei,/ }, { timeout: 10_000 }));
    await bis(async () => expect((await gespeichert()).vorrat.ei).toEqual({ vorhanden: true }));
    // Der Haken ist weg. Er kann beim Abschluss nicht mehr als Kauf mit heutigem Datum gebucht werden.
    const danach = (await gespeichert()) as unknown as Record<string, Record<string, unknown>>;
    expect(danach.einkaufHaken ?? {}).not.toHaveProperty('ei');
    expect(danach.einkaufAbgehakt ?? {}).not.toHaveProperty('ei');
  });

  it('nimmt auch einen Teilhaken weg, wenn die Zutat von Hand als vorhanden markiert wird', async () => {
    // Für zwei Omeletts abgehakt war nur ein Teil der Eier.
    await speichereAlt({
      plan: [eintrag('p1', OMELETT, 0, 1), eintrag('p2', OMELETT, 1, 1)],
      einkaufAbgehakt: { ei: 1 },
      einkaufHakenBis: { ei: plusTage(HEUTE, 6) },
    });
    await renderRouter('./src/app', { initialUrl: '/vorrat?tage=7' });
    await fireEvent.press(await screen.findByRole('checkbox', { name: /^Fehlt, Ei,/ }, { timeout: 10_000 }));
    await bis(async () => expect((await gespeichert()).vorrat.ei).toEqual({ vorhanden: true }));
    const danach = (await gespeichert()) as unknown as Record<string, Record<string, unknown>>;
    expect(danach.einkaufHaken ?? {}).not.toHaveProperty('ei');
    expect(danach.einkaufAbgehakt ?? {}).not.toHaveProperty('ei');
  });

  it('zeigt einen abgehakten Posten weiter an, nachdem sein Gericht aus dem Plan entfernt wurde', async () => {
    await speichereAlt({
      plan: [eintrag('p3', LACHS)],
      einkaufAbgehakt: { ei: 2 },
      einkaufHakenBis: { ei: plusTage(HEUTE, 6) },
    });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await warteAufLaden();
    expect(istAbgehakt(/Ei/)).toBe(true);
    // Was abgehakt zu sehen ist, wird gebucht. Abgehakt heißt gekauft.
    await fireEvent.press(screen.getByText(de.einkauf.abschliessen));
    await bis(async () => expect((await gespeichert()).vorrat.ei).toEqual({ vorhanden: true, gekauftAm: HEUTE }));
  });

  it('lässt einen solchen Haken abwählen, dann wird nichts gebucht', async () => {
    await speichereAlt({
      plan: [],
      einkaufAbgehakt: { ei: 2 },
      einkaufHakenBis: { ei: plusTage(HEUTE, 6) },
    });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await warteAufLaden();
    await fireEvent.press(checkbox(/Ei/));
    await bis(() => expect(screen.queryByText(de.einkauf.abschliessen)).toBeNull());
    expect((await gespeichert()).vorrat).toEqual({});
  });

  it('zeigt einen Haken an einer Zutat, die es im Katalog nicht mehr gibt', async () => {
    await speichereAlt({ einkaufAbgehakt: { 'gibt-es-nicht': 1 } });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await warteAufLaden();
    expect(istAbgehakt(/gibt-es-nicht/)).toBe(true);
  });

  it('zeigt eine in der 14-Tage-Ansicht abgehakte freie Zeile auch in der 7-Tage-Ansicht', async () => {
    await speichereAlt({
      eigeneRezepte: [eigenes('eigen-f', [], ['1 Becher Schmand'])],
      plan: [eintrag('p1', 'eigen-f', 10)],
      einkaufAbgehakt: { 'frei:p1:0:1 Becher Schmand': null },
    });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await warteAufLaden();
    expect(istAbgehakt(/Schmand/)).toBe(true);
    await fireEvent.press(screen.getByText(de.einkauf.abschliessen));
    await bis(async () => expect((await gespeichert()).plan[0].freiErledigt).toEqual(['0:1 Becher Schmand']));
  });
});

describe('Lücken je Zutat statt längster Frist aller Haken (Codex E5)', () => {
  it('bucht Eier, obwohl eine andere Zutat bis Tag 14 abgehakt ist und an Tag 10 ein Eierbedarf unklar ist', async () => {
    await speichereAlt({
      // Ein Ei in Esslöffeln lässt sich nicht umrechnen: Der Bedarf an Tag 10 ist unklar.
      eigeneRezepte: [eigenes('eigen-gap', [{ zutat_id: 'ei', menge: 1, einheit: 'EL' }])],
      plan: [eintrag('p1', OMELETT, 0, 1), eintrag('p2', 'eigen-gap', 10), eintrag('p3', LACHS, 12)],
      // Beide Haken decken den angezeigten Bedarf.
      einkaufAbgehakt: { ei: 10, lachsfilet: 10_000 },
      einkaufHakenBis: { ei: plusTage(HEUTE, 6), lachsfilet: plusTage(HEUTE, 13) },
    });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await warteAufLaden();
    await fireEvent.press(screen.getByText(de.einkauf.abschliessen));
    await bis(async () => expect((await gespeichert()).vorrat.lachsfilet?.vorhanden).toBe(true));
    expect((await gespeichert()).vorrat.ei).toEqual({ vorhanden: true, gekauftAm: HEUTE });
  });

  it('nennt den richtigen Grund, wenn ein Haken wegen eines unklaren Bedarfs stehen bleibt', async () => {
    await speichereAlt({
      eigeneRezepte: [eigenes('eigen-gap', [{ zutat_id: 'ei', menge: 1, einheit: 'EL' }])],
      plan: [eintrag('p2', 'eigen-gap', 0), eintrag('p3', LACHS)],
      einkaufAbgehakt: { ei: 1, lachsfilet: 2 },
      einkaufHakenBis: { ei: plusTage(HEUTE, 6), lachsfilet: plusTage(HEUTE, 6) },
    });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await warteAufLaden();
    expect(screen.queryByText(/weil noch ein Rest fehlt/)).toBeNull();
    expect(screen.getByText(/nicht berechnen/, { exact: false })).toBeTruthy();
  });
});

describe('Gemeinsame Rechenbasis für Anzeige, Haken und Rest (Codex E4, Gemini B2)', () => {
  it('öffnet keinen Rest, solange die angezeigte Menge gleich bleibt', async () => {
    await speichereAlt({
      eigeneRezepte: [
        eigenes('eigen-m1', [{ zutat_id: 'mozzarella', menge: 125, einheit: 'g' }], [], 2),
        eigenes('eigen-m2', [{ zutat_id: 'mozzarella', menge: 0.4, einheit: 'g' }]),
      ],
      // 62,5 g wurden als 63 g abgehakt. Danach kommen 0,4 g dazu: 62,9 g, angezeigt weiter 63 g.
      plan: [eintrag('p1', 'eigen-m1', 0, 1), eintrag('p2', 'eigen-m2', 1, 1)],
      einkaufAbgehakt: { mozzarella: 62.5 },
      einkaufHakenBis: { mozzarella: plusTage(HEUTE, 6) },
    });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await warteAufLaden();
    expect(istAbgehakt(/Mozzarella/)).toBe(true);
  });

  it('öffnet den Rest, sobald die angezeigte Menge steigt, und zeigt ihn in ganzen Gramm', async () => {
    await speichereAlt({
      eigeneRezepte: [
        eigenes('eigen-m1', [{ zutat_id: 'mozzarella', menge: 125, einheit: 'g' }], [], 2),
        eigenes('eigen-m2', [{ zutat_id: 'mozzarella', menge: 1.2, einheit: 'g' }]),
      ],
      // 62,5 g (angezeigt 63) abgehakt, dazu 1,2 g: 63,7 g, angezeigt 64 g. Offen ist 1 g.
      plan: [eintrag('p1', 'eigen-m1', 0, 1), eintrag('p2', 'eigen-m2', 1, 1)],
      einkaufAbgehakt: { mozzarella: 62.5 },
      einkaufHakenBis: { mozzarella: plusTage(HEUTE, 6) },
    });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await warteAufLaden();
    expect(istAbgehakt(/Mozzarella/)).toBe(false);
    expect(checkbox(/Mozzarella/).props.accessibilityLabel).toMatch(/^1 g, Mozzarella/);
  });
});

describe('Gemischter Bedarf mit und ohne Menge (Codex E2)', () => {
  it('zeigt am Summenposten, dass zusätzlich „nach Bedarf“ gebraucht wird', async () => {
    await speichereAlt({
      eigeneRezepte: [
        eigenes('eigen-s1', [{ zutat_id: 'salz', menge: 2, einheit: 'g' }]),
        eigenes('eigen-s2', [{ zutat_id: 'salz', menge: 0, einheit: 'nach Geschmack' }]),
      ],
      vorrat: { salz: { vorhanden: false } },
      plan: [eintrag('p1', 'eigen-s1', 0, 1), eintrag('p2', 'eigen-s2', 0, 1)],
    });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await warteAufLaden();
    expect(checkbox(/Salz/).props.accessibilityLabel).toMatch(/2 g/);
    expect(checkbox(/Salz/).props.accessibilityLabel).toMatch(/nach Bedarf/);
  });
});

describe('Vorratscheck mit derselben Frist wie die Liste (Codex V1)', () => {
  it('zeigt eine Zutat, deren Rest aus einem 14-Tage-Haken auch auf der 7-Tage-Liste steht', async () => {
    await speichereAlt({
      // Kein Ei in den nächsten 7 Tagen. Aus der 14-Tage-Ansicht ist ein Teil abgehakt, der Rest steht offen.
      plan: [eintrag('p1', OMELETT, 10, 1), eintrag('p2', OMELETT, 12, 1)],
      einkaufAbgehakt: { ei: 1 },
      einkaufHakenBis: { ei: plusTage(HEUTE, 13) },
    });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await warteAufLaden();
    expect(istAbgehakt(/Ei/)).toBe(false);
    await fireEvent.press(screen.getByText(de.einkauf.vorratPruefen));
    expect(await screen.findByRole('checkbox', { name: /^Fehlt, Ei,/ }, { timeout: 10_000 })).toBeTruthy();
  });
});

describe('Häufig gekauft und eigene Einträge (Codex E6, Gemini H3, de.ts:141)', () => {
  it('schlägt „Eier“ nicht vor, wenn Eier schon auf der Liste stehen', async () => {
    await speichereAlt({
      plan: [eintrag('p1', OMELETT, 0, 1)],
      kaufzaehler: { eier: { name: 'Eier', zahl: 3 } },
    });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await warteAufLaden();
    expect(screen.queryByText('+ Eier')).toBeNull();
    expect(screen.queryByText('+ Ei')).toBeNull();
  });

  it('löscht beim Tipp auf einen Vorschlag nicht den Text, der gerade im Feld steht', async () => {
    await speichereAlt({ kaufzaehler: { milch: { name: 'Milch', zahl: 2 } } });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await warteAufLaden();
    const feld = screen.getByPlaceholderText(de.einkauf.eigenePlatzhalter);
    await fireEvent.changeText(feld, 'Brot');
    await fireEvent.press(screen.getByText('+ Milch'));
    await bis(async () => expect((await gespeichert()).einkaufHand.map((e) => e.text)).toEqual(['Milch']));
    expect(screen.getByPlaceholderText(de.einkauf.eigenePlatzhalter).props.value).toBe('Brot');
  });

  it('sagt nicht „Deine Liste ist leer“, wenn Einträge von Hand darauf stehen', async () => {
    await speichereAlt({ einkaufHand: [{ id: 'h1', text: 'Brot', abgehakt: false }] });
    await renderRouter('./src/app', { initialUrl: '/einkauf' });
    await warteAufLaden();
    expect(screen.getByText('Brot')).toBeTruthy();
    expect(screen.queryByText(de.einkauf.leer)).toBeNull();
  });
});

describe('Fertig gekocht ohne Katalogzutaten (V2, Gemini H3)', () => {
  it('erklärt, warum es nichts auszubuchen gibt, statt eine leere Fläche zu zeigen', async () => {
    await speichereAlt({
      eigeneRezepte: [eigenes('eigen-f', [], ['1 Becher Schmand'])],
      plan: [eintrag('p1', 'eigen-f', 0)],
    });
    await renderRouter('./src/app', { initialUrl: '/kochen/eigen-f?plan=p1' });
    await fireEvent.press(await screen.findByText(de.gekocht.knopf, {}, { timeout: 10_000 }));
    expect(await screen.findByText(de.gekocht.keineZutaten)).toBeTruthy();
  });
});
