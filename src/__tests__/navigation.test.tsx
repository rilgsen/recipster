import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import AsyncStorage from '@react-native-async-storage/async-storage';

import { de } from '@/i18n/de';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: () => [true, null] }));
jest.mock('@/lib/mitteilungen', () => ({
  richteMitteilungenEin: jest.fn(),
  holeErlaubnis: jest.fn(async () => 'nichtVerfuegbar'),
  leseErlaubnis: jest.fn(async () => 'nichtVerfuegbar'),
  planeMitteilung: jest.fn(async () => false),
  storniereMitteilung: jest.fn(async () => true),
  ausstehendeMitteilungen: jest.fn(async () => []),
}));

/** Rendert die echten Bildschirme aus src/app (S1-1, S1-2, Codex-Befund 3). */
async function starteApp() {
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  // Erster Start: Koch-Auswahl bestätigen.
  await fireEvent.press(await screen.findByText(de.koch.los));
  await waitFor(() => expect(app.getPathname()).toBe('/'));
  return app;
}

describe('Navigation', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('zeigt beim ersten Start die Koch-Auswahl und danach „Heute“', async () => {
    const app = await renderRouter('./src/app', { initialUrl: '/' });
    await waitFor(() => expect(app.getPathname()).toBe('/start'));
    await fireEvent.press(await screen.findByText(de.koch.los));
    await waitFor(() => expect(app.getPathname()).toBe('/'));
  });

  it('erreicht alle vier Bereiche über die Leiste unten', async () => {
    const app = await starteApp();
    const ziele: [string, string][] = [
      [de.tabs.woche, '/woche'],
      [de.tabs.rezepte, '/rezepte'],
      [de.tabs.einkauf, '/einkauf'],
      [de.tabs.heute, '/'],
    ];
    for (const [titel, pfad] of ziele) {
      await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${titel}(,|$)`) }));
      await waitFor(() => expect(app.getPathname()).toBe(pfad));
    }
  });

  it('öffnet über das Menü die Einstellungen und kommt zurück', async () => {
    const app = await starteApp();
    await fireEvent.press(screen.getByLabelText(de.menue.oeffnen));
    await waitFor(() => expect(app.getPathname()).toBe('/einstellungen'));
    // Zurück über den sichtbaren Knopf „Fertig“, nicht über die Navigation im Code.
    await fireEvent.press(screen.getByText(de.einstellungen.fertig));
    await waitFor(() => expect(app.getPathname()).toBe('/'));
  });
});
