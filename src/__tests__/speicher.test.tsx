import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { de } from '@/i18n/de';
import { STARTZUSTAND, type Zustand } from '@/lib/zustand';
import { useStore, ZustandsAnbieter } from '@/store/store';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

const SCHLUESSEL = 'recipster.zustand.v1';
const GESPEICHERT: Zustand = {
  ...STARTZUSTAND,
  plan: [{ id: 'p1', datum: '2026-12-01', mahlzeit: 'Abendessen', rezeptId: 'shakshuka-feta', portionen: 4, gekocht: false }],
  vorrat: { ei: { vorhanden: true, gekauftAm: '2026-11-28' } },
};

function Probe() {
  const { zustand, geladen } = useStore();
  return <Text>{geladen ? `plan:${zustand.plan.length}` : 'lädt'}</Text>;
}

/** Codex-Blocker: Ein Lesefehler darf die gespeicherten Daten nie durch den leeren Startzustand ersetzen. */
describe('Laden und Speichern des Zustands', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    (AsyncStorage.setItem as jest.Mock).mockClear();
  });

  it('beginnt leer und speichert, wenn noch nichts gespeichert ist', async () => {
    await render(
      <ZustandsAnbieter>
        <Probe />
      </ZustandsAnbieter>
    );
    await screen.findByText('plan:0');
    await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalled());
  });

  it('lädt gespeicherte Daten', async () => {
    await AsyncStorage.setItem(SCHLUESSEL, JSON.stringify(GESPEICHERT));
    await render(
      <ZustandsAnbieter>
        <Probe />
      </ZustandsAnbieter>
    );
    await screen.findByText('plan:1');
  });

  it('überschreibt bei einem Lesefehler nichts und lädt auf Wunsch erneut', async () => {
    await AsyncStorage.setItem(SCHLUESSEL, JSON.stringify(GESPEICHERT));
    (AsyncStorage.setItem as jest.Mock).mockClear();
    (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(() => Promise.reject(new Error('Speicher nicht bereit')));

    await render(
      <ZustandsAnbieter>
        <Probe />
      </ZustandsAnbieter>
    );
    await screen.findByText(de.ladefehler.titel);
    expect(screen.queryByText(/plan:/)).toBeNull();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText(de.ladefehler.neuLaden));
    await screen.findByText('plan:1');
    expect(JSON.parse((await AsyncStorage.getItem(SCHLUESSEL)) as string).plan).toHaveLength(1);
  });

  it('überschreibt unlesbare Daten erst, wenn der Nutzer „Leer beginnen“ wählt', async () => {
    await AsyncStorage.setItem(SCHLUESSEL, '{kaputt');
    (AsyncStorage.setItem as jest.Mock).mockClear();
    await render(
      <ZustandsAnbieter>
        <Probe />
      </ZustandsAnbieter>
    );
    await screen.findByText(de.ladefehler.titel);
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(SCHLUESSEL)).toBe('{kaputt');

    await fireEvent.press(screen.getByText(de.ladefehler.leerBeginnen));
    await screen.findByText('plan:0');
    await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalled());
  });
});
