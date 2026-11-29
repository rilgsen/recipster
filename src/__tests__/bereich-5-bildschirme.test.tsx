import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { BLATT_ZU_MS } from '@/components/blatt';
import { verschiebeStart } from '@/components/eintragsblatt';
import { Basis } from '@/constants/theme';
import { de } from '@/i18n/de';
import { alsTag, kurzesDatum, plusTage, wochentagKurz } from '@/lib/datum';
import { formatiereRest } from '@/lib/timer';
import { ausGespeichertem, STARTZUSTAND, type Zustand } from '@/lib/zustand';

/**
 * Dritte Prüfrunde (Codex und Gemini, 29.11.2026), Bereich 5, am gerenderten Bildschirm:
 * Wechsel zwischen Blättern und Modals (Gemini B1), Speicherwarnung in Modals (Codex Teil B),
 * Verschieben ab Woche 3 (Gemini W5), Grund im leeren Vorschlag (W4), fehlende Rezepte in den
 * Einstellungen (W5), KI-Hinweis in Listen (S2-5), Hinweis zu Zeiten aus dem Plan (M5).
 *
 * Das Verhalten der nativen iOS-Modals selbst lässt sich hier nicht prüfen. Geprüft wird, dass
 * die App das zweite Modal erst öffnet, nachdem das erste sein Schließen gemeldet hat.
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

jest.setTimeout(20_000);

const SCHLUESSEL = 'recipster.zustand.v1';
const echtesSetItem = (AsyncStorage.setItem as jest.Mock).getMockImplementation();
const HEUTE = alsTag(new Date());
const LACHS = 'lachs-brokkoli-zitronenbutter';
const LACHS_TITEL = 'Lachs mit Brokkoli und Zitronenbutter';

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

/** renderRouter schaltet auf künstliche Zeitgeber. Gewartet wird deshalb, indem die Zeit vorrückt. */
async function bis(pruefe: () => void | Promise<void>, versuche = 60) {
  for (let versuch = 0; versuch < versuche; versuch += 1) {
    try {
      await pruefe();
      return;
    } catch {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(20);
      });
    }
  }
  await pruefe();
}

/** Das Modal, in dem ein Text steht. Seine onDismiss-Meldung spielt den Moment nach, in dem iOS es ganz geschlossen hat. */
function modalUm(text: string) {
  let knoten = screen.getByText(text).parent;
  while (knoten && typeof knoten.props.onDismiss !== 'function') {
    knoten = knoten.parent;
  }
  if (!knoten) {
    throw new Error(`Kein Modal um „${text}“`);
  }
  return knoten;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  // Erstauswahl schon gesehen. Tests mit eigenem Stand überschreiben das.
  await speichere({});
});

describe('Ein zweites Modal öffnet erst, wenn das erste zu ist (Gemini B1)', () => {
  it('öffnet „Was ist aufgebraucht?“ auf Heute erst nach dem Schließen des Eintragsblatts', async () => {
    await speichere({ plan: [eintrag('p1', LACHS)] });
    await renderRouter('./src/app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByText(LACHS_TITEL));
    const geschlossen = modalUm(de.gekocht.knopf).props.onDismiss as () => void;
    await fireEvent.press(screen.getByText(de.gekocht.knopf));

    // Das Eintragsblatt fährt hinaus, das Gekochtblatt wartet.
    expect(screen.queryByText(de.gekocht.titel)).toBeNull();
    await act(async () => geschlossen());
    expect(await screen.findByText(de.gekocht.titel)).toBeTruthy();
  });

  it('öffnet das Gekochtblatt auch dann, wenn iOS das Schließen nicht meldet', async () => {
    await speichere({ plan: [eintrag('p1', LACHS)] });
    await renderRouter('./src/app', { initialUrl: '/woche' });
    await fireEvent.press(await screen.findByText(LACHS_TITEL));
    await fireEvent.press(screen.getByText(de.gekocht.knopf));
    expect(screen.queryByText(de.gekocht.titel)).toBeNull();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(BLATT_ZU_MS - 50);
    });
    expect(screen.queryByText(de.gekocht.titel)).toBeNull();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(100);
    });
    expect(await screen.findByText(de.gekocht.titel)).toBeTruthy();
  });

  it('öffnet „Aus Rezepten wählen“ erst nach dem Schließen des Planblatts', async () => {
    await renderRouter('./src/app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByText(de.heute.planen));
    const geschlossen = modalUm(de.woche.ausRezepten).props.onDismiss as () => void;
    await fireEvent.press(screen.getByText(de.woche.ausRezepten));

    expect(screen.queryByPlaceholderText(de.rezepte.suche)).toBeNull();
    await act(async () => geschlossen());
    expect(await screen.findByPlaceholderText(de.rezepte.suche)).toBeTruthy();
    // Die Mahlzeit aus dem Planblatt kommt an: Ein gewähltes Rezept landet als Abendessen im Plan.
    await fireEvent.press(await screen.findByText(LACHS_TITEL));
    await bis(async () => expect((await gespeichert()).plan).toHaveLength(1));
    expect((await gespeichert()).plan[0]).toMatchObject({ rezeptId: LACHS, mahlzeit: 'Abendessen', datum: HEUTE });
  });

  it('öffnet die Rezeptseite aus dem Eintragsblatt erst nach dem Schließen', async () => {
    await speichere({ plan: [eintrag('p1', LACHS, 0, 4)] });
    await renderRouter('./src/app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByText(LACHS_TITEL));
    const geschlossen = modalUm(de.woche.oeffnen).props.onDismiss as () => void;
    await fireEvent.press(screen.getByText(de.woche.oeffnen));
    expect(screen.queryByText(de.rezept.zubereitung)).toBeNull();
    await act(async () => geschlossen());
    expect(await screen.findByText(de.rezept.zubereitung)).toBeTruthy();
  });

  it('vergisst „Rezept ansehen“, wenn das Blatt vor der Schließmeldung neu geöffnet und dann nur geschlossen wird', async () => {
    await speichere({ plan: [eintrag('p1', LACHS, 0, 4)] });
    await renderRouter('./src/app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByText(LACHS_TITEL));
    await fireEvent.press(screen.getByText(de.woche.oeffnen));
    // Noch bevor iOS das Schließen meldet, öffnet derselbe Eintrag wieder und wird nur geschlossen.
    await fireEvent.press(screen.getByText(LACHS_TITEL));
    await fireEvent.press(screen.getByText(de.allgemein.schliessen));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(BLATT_ZU_MS + 100);
    });
    expect(screen.queryByText(de.rezept.zubereitung)).toBeNull();
  });

  it('vergisst „Aus Rezepten wählen“, wenn das Planblatt vor der Schließmeldung neu geöffnet und dann nur geschlossen wird', async () => {
    await renderRouter('./src/app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByText(de.heute.planen));
    await fireEvent.press(screen.getByText(de.woche.ausRezepten));
    await fireEvent.press(screen.getByText(de.heute.planen));
    await fireEvent.press(screen.getByText(de.allgemein.schliessen));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(BLATT_ZU_MS + 100);
    });
    expect(screen.queryByPlaceholderText(de.rezepte.suche)).toBeNull();
  });

  it('verlässt den Kochmodus nach „Fertig gekocht“ erst, wenn das Blatt zu ist', async () => {
    await renderRouter('./src/app', { initialUrl: `/rezept/${LACHS}` });
    await fireEvent.press(await screen.findByText(de.kochen.start));
    for (let schritt = 1; schritt < 5; schritt += 1) {
      await fireEvent.press(await screen.findByText(de.kochen.weiter));
    }
    await fireEvent.press(await screen.findByText(de.gekocht.knopf));
    const geschlossen = modalUm(de.gekocht.bestaetigen).props.onDismiss as () => void;
    await fireEvent.press(screen.getByText(de.gekocht.bestaetigen));
    // Noch im Kochmodus.
    expect(screen.getByText(de.kochen.schritt(5, 5))).toBeTruthy();
    await act(async () => geschlossen());
    await bis(() => expect(screen.queryByText(de.kochen.schritt(5, 5))).toBeNull());
    expect(screen.getByText(de.rezept.zubereitung)).toBeTruthy();
  });
});

describe('Die Speicherwarnung ist auch in Blättern und Modals erreichbar (S8-4)', () => {
  const scheitern = () =>
    (AsyncStorage.setItem as jest.Mock).mockImplementation(async () => {
      throw new Error('voll');
    });

  afterEach(() => {
    (AsyncStorage.setItem as jest.Mock).mockImplementation(echtesSetItem);
  });

  it('zeigt Warnung und Knopf im geöffneten Blatt und sichert von dort', async () => {
    await speichere({});
    await renderRouter('./src/app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByText(de.heute.planen));
    scheitern();
    await fireEvent.press(screen.getByText(de.woche.notiz));
    await fireEvent.changeText(screen.getByPlaceholderText(de.woche.notizPlatzhalter), 'Reste');
    // Speichern schließt das Planblatt. Darum ein zweites Blatt öffnen und dort die Warnung suchen.
    await fireEvent.press(screen.getByText(de.woche.notizSpeichern));
    await bis(() => expect(screen.getAllByText(de.speicherfehler.titel).length).toBeGreaterThan(0));
    await fireEvent.press(screen.getByText('Reste'));
    const blatt = modalUm(de.woche.entfernen);
    expect(within(blatt).getByText(de.speicherfehler.titel)).toBeTruthy();

    (AsyncStorage.setItem as jest.Mock).mockImplementation(echtesSetItem);
    await fireEvent.press(within(blatt).getByText(de.speicherfehler.erneut));
    await bis(async () => expect((await gespeichert()).plan[0]).toMatchObject({ notiz: 'Reste' }));
    await bis(() => expect(screen.queryByText(de.speicherfehler.titel)).toBeNull());
  });

  it('zeigt die Warnung auch im Modal der Einstellungen', async () => {
    await speichere({});
    scheitern();
    await renderRouter('./src/app', { initialUrl: '/einstellungen' });
    await screen.findByText(de.einstellungen.haushalt);
    await fireEvent.press(screen.getByLabelText(de.zaehler.mehr(de.einstellungen.personen)));
    // Einmal über der App, einmal oben im Modal selbst.
    await bis(() => expect(screen.getAllByText(de.speicherfehler.titel)).toHaveLength(2));
  });
});

describe('Verschieben ab Woche 3 (Gemini W5, S3-1)', () => {
  it('beginnt in der Woche des Eintrags', () => {
    expect(verschiebeStart(plusTage(HEUTE, 3), HEUTE)).toBe(HEUTE);
    expect(verschiebeStart(plusTage(HEUTE, 20), HEUTE)).toBe(plusTage(HEUTE, 14));
    expect(verschiebeStart(plusTage(HEUTE, 60), HEUTE)).toBe(plusTage(HEUTE, 49));
    expect(verschiebeStart(plusTage(HEUTE, -2), HEUTE)).toBe(plusTage(HEUTE, -2));
  });

  it('zeigt den eigenen Tag eines Eintrags in Woche 3 und verschiebt innerhalb dieser Woche', async () => {
    await speichere({ plan: [eintrag('p1', LACHS, 20)] });
    await renderRouter('./src/app', { initialUrl: '/woche' });
    await fireEvent.press(await screen.findByLabelText(de.woche.spaeter));
    await fireEvent.press(screen.getByLabelText(de.woche.spaeter));
    await fireEvent.press(await screen.findByText(LACHS_TITEL));

    const tag = (versatz: number) => `${wochentagKurz(plusTage(HEUTE, versatz))} ${kurzesDatum(plusTage(HEUTE, versatz))}`;
    expect(screen.getByRole('button', { name: tag(20) }).props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(screen.getByText(tag(19)));
    await bis(async () => expect((await gespeichert()).plan[0].datum).toBe(plusTage(HEUTE, 19)));
  });

  it('blättert zu früheren Tagen, aber nicht vor heute', async () => {
    await speichere({ plan: [eintrag('p1', LACHS, 20)] });
    await renderRouter('./src/app', { initialUrl: '/woche' });
    await fireEvent.press(await screen.findByLabelText(de.woche.spaeter));
    await fireEvent.press(screen.getByLabelText(de.woche.spaeter));
    await fireEvent.press(await screen.findByText(LACHS_TITEL));
    const frueher = screen.getByLabelText(de.woche.verschiebenFrueher);
    await fireEvent.press(frueher);
    expect(screen.getByText(`${wochentagKurz(plusTage(HEUTE, 7))} ${kurzesDatum(plusTage(HEUTE, 7))}`)).toBeTruthy();
    await fireEvent.press(frueher);
    expect(screen.getByText(`${wochentagKurz(HEUTE)} ${kurzesDatum(HEUTE)}`)).toBeTruthy();
    expect(screen.getByLabelText(de.woche.verschiebenFrueher).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('beginnt nach Schließen und erneutem Öffnen wieder in der Woche des Eintrags', async () => {
    await speichere({ plan: [eintrag('p1', LACHS, 20)] });
    await renderRouter('./src/app', { initialUrl: '/woche' });
    await fireEvent.press(await screen.findByLabelText(de.woche.spaeter));
    await fireEvent.press(screen.getByLabelText(de.woche.spaeter));
    await fireEvent.press(await screen.findByText(LACHS_TITEL));
    const eigenerTag = `${wochentagKurz(plusTage(HEUTE, 20))} ${kurzesDatum(plusTage(HEUTE, 20))}`;
    await fireEvent.press(screen.getByLabelText(de.woche.verschiebenFrueher));
    await fireEvent.press(screen.getByLabelText(de.woche.verschiebenFrueher));
    expect(screen.queryByText(eigenerTag)).toBeNull();

    await fireEvent.press(screen.getByText(de.allgemein.schliessen));
    await bis(() => expect(screen.queryByLabelText(de.woche.verschiebenFrueher)).toBeNull());
    await fireEvent.press(await screen.findByText(LACHS_TITEL));
    expect(screen.getByRole('button', { name: eigenerTag }).props.accessibilityState).toMatchObject({ selected: true });
  });

  it('zeigt beim Verschieben, an welchen Tagen dasselbe Rezept schon steht (W2 gilt nur für Vorschläge)', async () => {
    await speichere({ plan: [eintrag('p1', LACHS, 0), eintrag('p2', LACHS, 2)] });
    await renderRouter('./src/app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByText(LACHS_TITEL));
    const name = `${wochentagKurz(plusTage(HEUTE, 2))} ${kurzesDatum(plusTage(HEUTE, 2))}`;
    expect(screen.getByText(`${name} · ${de.woche.schonGeplant}`)).toBeTruthy();
    expect(screen.getByLabelText(de.woche.schonGeplantTag(name))).toBeTruthy();
    expect(screen.getByText(de.woche.schonGeplantHinweis)).toBeTruthy();
    // Verschieben auf diesen Tag bleibt erlaubt.
    await fireEvent.press(screen.getByText(`${name} · ${de.woche.schonGeplant}`));
    await bis(async () => expect((await gespeichert()).plan.map((e) => e.datum)).toEqual([plusTage(HEUTE, 2), plusTage(HEUTE, 2)]));
  });
});

describe('Vorschläge und Einstellungen nennen den echten Grund (W4, W5)', () => {
  it('nennt fehlende Rezepte zur Mahlzeit, wenn es für Snack keine gibt', async () => {
    await renderRouter('./src/app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByText(de.heute.planen));
    await fireEvent.press(screen.getByText(de.begriffe.mahlzeit.Snack));
    await fireEvent.press(screen.getByText(de.woche.vorschlag));
    expect(screen.getByText(de.woche.keinVorschlag.keineZurMahlzeit)).toBeTruthy();
    // Der Hinweis rät zur Notiz, und sie ist direkt erreichbar.
    await fireEvent.press(screen.getByText(de.woche.notiz));
    await fireEvent.changeText(screen.getByPlaceholderText(de.woche.notizPlatzhalter), 'Obst');
    await fireEvent.press(screen.getByText(de.woche.notizSpeichern));
    await bis(async () => expect((await gespeichert()).plan[0]).toMatchObject({ notiz: 'Obst', mahlzeit: 'Snack' }));
  });

  it('beschriftet ein ausgeschlossenes Rezept, das es nicht mehr gibt, statt seine Kennung zu zeigen', async () => {
    await speichere({ rezeptstatus: { 'rezept-aus-altem-paket': { magIchNicht: true } } });
    await renderRouter('./src/app', { initialUrl: '/einstellungen' });
    expect(await screen.findByText(de.einstellungen.rezeptNichtVerfuegbar)).toBeTruthy();
    expect(screen.queryByText('rezept-aus-altem-paket')).toBeNull();
    await fireEvent.press(screen.getByText(de.einstellungen.zuruecknehmen));
    await bis(async () => expect((await gespeichert()).rezeptstatus['rezept-aus-altem-paket']?.magIchNicht).toBeFalsy());
  });

  it('nennt ein gelöschtes Rezept im Plan „nicht mehr verfügbar“ wie die Spec', async () => {
    await speichere({ plan: [eintrag('p1', 'gibt-es-nicht')] });
    await renderRouter('./src/app', { initialUrl: '/' });
    expect(await screen.findByText('Rezept nicht mehr verfügbar')).toBeTruthy();
  });
});

describe('Rezeptliste und Rezeptseite', () => {
  it('kennzeichnet jedes Bild in der Liste als KI-Serviervorschlag (S2-5)', async () => {
    await renderRouter('./src/app', { initialUrl: '/rezepte' });
    await screen.findByPlaceholderText(de.rezepte.suche);
    const marken = screen.getAllByText(de.rezept.bildMarke);
    expect(marken.length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText(de.rezept.bildHinweis)).toHaveLength(marken.length);
    // Die Karte ist für VoiceOver ein Element, ihr Label muss den Hinweis selbst tragen.
    const karte = screen.getByRole('button', { name: new RegExp(`^${LACHS_TITEL},`) });
    expect(karte.props.accessibilityLabel).toContain(de.rezept.bildHinweis);
  });

  it('zeigt aus dem Plan die Portionen des Eintrags, den M5-Hinweis und unveränderte Zeiten bis in den Kochmodus', async () => {
    await speichere({ plan: [eintrag('p1', LACHS, 0, 4)] });
    await renderRouter('./src/app', { initialUrl: `/rezept/${LACHS}?plan=p1` });
    const hinweis = await screen.findByText(de.kochen.portionenHinweis(4));
    // Der Hinweis ist gedämpft gesetzt, nicht schwarz (Gemini H3).
    expect(StyleSheet.flatten(hinweis.props.style).color).toBe(Basis.textGedaempft);
    // Im Rezept stehen 4 Minuten für 2 Portionen. Bei 4 Portionen bleiben es 4 Minuten.
    expect(screen.getAllByText(de.rezept.timer(4)).length).toBeGreaterThan(0);

    await fireEvent.press(screen.getByText(de.kochen.start));
    expect(await screen.findByText(de.kochen.timerStart(formatiereRest(240)))).toBeTruthy();
  });
});

describe('Pflichthinweise (S8-3)', () => {
  it('kennzeichnet Nährwerte am Rezept als geschätzt', async () => {
    await renderRouter('./src/app', { initialUrl: `/rezept/${LACHS}` });
    expect(await screen.findByText(`${de.rezept.naehrwerte} (${de.rezept.geschaetzt})`)).toBeTruthy();
  });

  it('zeigt in den Einstellungen die Hinweise zu Allergenen und KI-Bildern', async () => {
    await renderRouter('./src/app', { initialUrl: '/einstellungen' });
    expect(await screen.findByText(de.einstellungen.allergene)).toBeTruthy();
    expect(screen.getByText(de.einstellungen.bilderHinweis)).toBeTruthy();
  });
});

