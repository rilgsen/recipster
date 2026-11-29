import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { de } from '@/i18n/de';
import { alsTag } from '@/lib/datum';
import { STARTZUSTAND } from '@/lib/zustand';

/**
 * Codex (29.11.2026): Mahlzeiten, Ernährungsformen und Bedienzeichen kamen nicht aus der Sprachdatei.
 * Der Test ersetzt die Anzeigenamen in de.ts durch erkennbar andere Texte. Jeder Bildschirm, der noch
 * den gespeicherten Wert selbst zeigt, fällt damit auf.
 */
jest.mock('@/i18n/de', () => {
  const echt = jest.requireActual('@/i18n/de').de;
  const markiere = (liste: Record<string, string>) =>
    Object.fromEntries(Object.keys(liste).map((wert) => [wert, `«${wert}»`]));
  return {
    de: {
      ...echt,
      begriffe: {
        mahlzeit: markiere(echt.begriffe.mahlzeit),
        ernaehrung: markiere(echt.begriffe.ernaehrung),
        schwerpunkt: markiere(echt.begriffe.schwerpunkt),
      },
      zeichen: { plus: '[plus]', minus: '[minus]', entfernen: '[weg]', haken: '[ok]', zurueck: '[zurück]', weiter: '[weiter]', trenner: '[·]' },
    },
  };
});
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

const LACHS = 'lachs-brokkoli-zitronenbutter';

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem(
    'recipster.zustand.v1',
    JSON.stringify({
      ...STARTZUSTAND,
      gesehen: { start: true },
      plan: [{ id: 'p1', datum: alsTag(new Date()), mahlzeit: 'Abendessen', rezeptId: LACHS, portionen: 2, gekocht: false }],
      einkaufHand: [{ id: 'h1', text: 'Spülmittel', abgehakt: false }],
    })
  );
});

it('zeigt Mahlzeiten, Ernährungsformen und Schwerpunkte in der Rezeptliste aus der Sprachdatei', async () => {
  await renderRouter('./src/app', { initialUrl: '/rezepte' });
  expect(await screen.findByText('«Frühstück»')).toBeTruthy();
  expect(screen.getByText('«vegan»')).toBeTruthy();
  expect(screen.getByText('«Keto»')).toBeTruthy();
  expect(screen.queryByText('Frühstück')).toBeNull();
  expect(screen.queryByText('vegan')).toBeNull();
});

it('zeigt die Mahlzeit in der Planzeile auf Heute und im Planblatt aus der Sprachdatei', async () => {
  await renderRouter('./src/app', { initialUrl: '/' });
  // Planzeile auf Heute: die Mahlzeit steht vorn in der Angabenzeile.
  expect(await screen.findByText(/^«Abendessen»\[·\]/)).toBeTruthy();
  await fireEvent.press(screen.getByText(de.heute.planen));
  expect(screen.getByText('«Snack»')).toBeTruthy();
});

it('zeigt Angaben und Ernährungsformen am Rezept aus der Sprachdatei', async () => {
  await renderRouter('./src/app', { initialUrl: `/rezept/${LACHS}` });
  expect(await screen.findByText(/«Abendessen»/)).toBeTruthy();
  expect(screen.getByText(/«Fisch»/)).toBeTruthy();
});

it('zeigt Ernährungsformen in den Einstellungen und das Plus im Zähler aus der Sprachdatei', async () => {
  await renderRouter('./src/app', { initialUrl: '/einstellungen' });
  expect(await screen.findByText('«pescetarisch»')).toBeTruthy();
  expect(screen.getAllByText('[plus]').length).toBeGreaterThan(0);
  expect(screen.queryByText('+')).toBeNull();
});

it('zeigt die Pfeile und das Plus der Woche aus der Sprachdatei', async () => {
  await renderRouter('./src/app', { initialUrl: '/woche' });
  expect(await screen.findByText('[zurück]')).toBeTruthy();
  expect(screen.getByText('[weiter]')).toBeTruthy();
  expect(screen.getAllByText(/\[plus\]/).length).toBeGreaterThan(0);
});

it('zeigt das Entfernen-Zeichen bei eigenen Einträgen im Einkauf aus der Sprachdatei', async () => {
  await renderRouter('./src/app', { initialUrl: '/einkauf' });
  expect(await screen.findByText('[weg]')).toBeTruthy();
  expect(screen.queryByText('✕')).toBeNull();
});
