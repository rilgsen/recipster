import { endzeit, formatiereRest, istAbgelaufen, naechsterTimer, restSekunden } from '@/lib/timer';
import { ausGespeichertem, reduziere, STARTZUSTAND } from '@/lib/zustand';

describe('Kochtimer (S5-2)', () => {
  const start = 1_800_000_000_000;

  it('speichert die Endzeit und rechnet die Restzeit daraus', () => {
    const ende = endzeit(start, 1200);
    expect(ende).toBe(start + 1_200_000);
    expect(restSekunden(ende, start)).toBe(1200);
    expect(restSekunden(ende, start + 500)).toBe(1200);
    expect(restSekunden(ende, start + 1000)).toBe(1199);
  });

  it('stimmt auch, wenn die App lange im Hintergrund war', () => {
    const ende = endzeit(start, 600);
    expect(restSekunden(ende, start + 590_000)).toBe(10);
    expect(restSekunden(ende, start + 3_600_000)).toBe(0);
    expect(istAbgelaufen(ende, start + 600_000)).toBe(true);
    expect(istAbgelaufen(ende, start + 599_999)).toBe(false);
  });

  it('zeigt Minuten und Stunden lesbar an', () => {
    expect(formatiereRest(245)).toBe('4:05');
    expect(formatiereRest(0)).toBe('0:00');
    expect(formatiereRest(3723)).toBe('1:02:03');
  });

  it('übersteht Speichern und Laden', () => {
    const timer = { id: 'k1', rezeptId: 'a', schritt: 2, endeMs: endzeit(start, 60), dauer: 60, mitteilung: 'geplant' as const };
    const z = reduziere(STARTZUSTAND, { typ: 'timerStart', runde: 0, timer });
    const geladen = ausGespeichertem(JSON.parse(JSON.stringify(z)));
    expect(geladen.timer).toEqual([timer]);
    expect(reduziere(geladen, { typ: 'timerStopp', id: 'k1' }).timer).toEqual([]);
    expect(ausGespeichertem({ timer: [{ rezeptId: 'a' }] }).timer).toEqual([]);
    expect(ausGespeichertem({ timer: { rezeptId: 'a', schritt: 1, endeMs: 5 } }).timer).toEqual([]);
  });

  it('lässt mehrere Timer gleichzeitig laufen, höchstens einen je Schritt (K2, S5-3)', () => {
    const t = (id: string, rezeptId: string, schritt: number, endeMs: number) => ({
      id,
      rezeptId,
      schritt,
      endeMs,
      mitteilung: 'keine' as const,
    });
    let z = reduziere(STARTZUSTAND, { typ: 'timerStart', runde: 0, timer: t('1', 'a', 2, 100) });
    z = reduziere(z, { typ: 'timerStart', runde: 0, timer: t('2', 'a', 3, 200) });
    z = reduziere(z, { typ: 'timerStart', runde: 0, timer: t('3', 'b', 2, 300) });
    expect(z.timer).toHaveLength(3);
    // Ein zweiter Start desselben Schritts ändert nichts, auch nicht die Endzeit.
    z = reduziere(z, { typ: 'timerStart', runde: 0, timer: t('4', 'a', 2, 999) });
    expect(z.timer).toHaveLength(3);
    expect(z.timer.find((x) => x.rezeptId === 'a' && x.schritt === 2)?.endeMs).toBe(100);
    z = reduziere(z, { typ: 'timerStopp', id: '2' });
    expect(z.timer.map((x) => `${x.rezeptId}${x.schritt}`).sort()).toEqual(['a2', 'b2']);
    expect(naechsterTimer(z.timer)?.rezeptId).toBe('a');
  });

  it('merkt sich, dass der Hinweis zur Stummschaltung gezeigt wurde (K3)', () => {
    const z = reduziere(STARTZUSTAND, { typ: 'stummHinweisGesehen' });
    expect(ausGespeichertem(JSON.parse(JSON.stringify(z))).gesehen).toEqual({ stummHinweis: true });
    expect(ausGespeichertem({}).gesehen).toEqual({});
  });
});
