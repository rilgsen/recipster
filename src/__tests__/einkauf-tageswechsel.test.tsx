import { act, renderHook } from '@testing-library/react-native';

import { useHeute } from '@/hooks/use-heute';

/**
 * Regel E1: Der Zeitraum beginnt heute. Bleibt die App über Mitternacht offen, muss „heute“
 * von selbst wechseln, sonst rechnen Liste und Kaufdatum mit dem Vortag (Codex E1).
 */
describe('Tageswechsel bei offener App (E1)', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('wechselt um Mitternacht auf den neuen Tag, ohne dass die App neu aktiviert wird', async () => {
    jest.useFakeTimers({ now: new Date(2026, 10, 29, 23, 59, 30) });
    const { result } = await renderHook(() => useHeute());
    expect(result.current).toBe('2026-11-29');
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(result.current).toBe('2026-11-30');
  });
});
