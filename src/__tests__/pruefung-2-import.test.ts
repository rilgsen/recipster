import { importiere, MAX_ZEICHEN } from '@/lib/abruf';
import {
  erlaubteEinheiten,
  findeRezeptknoten,
  leseMenge,
  leseSeite,
  mengeFuerZuordnung,
  reinerText,
  schlageVor,
  sucheZutaten,
  zerlegeZutat,
} from '@/lib/import';
import { MAX_REZEPTPORTIONEN, mengeImRezept, portionsfaktor } from '@/lib/mengen';
import { alsKarte, MITGELIEFERTE_ZUTATEN } from '@/lib/rezepte';
import { ausGespeichertem, pruefeEigenesRezept, reduziere, STARTZUSTAND } from '@/lib/zustand';

const katalog = MITGELIEFERTE_ZUTATEN;
const karte = alsKarte(katalog);
const zutat = (id: string) => {
  const fund = karte.get(id);
  if (!fund) {
    throw new Error(`Zutat ${id} fehlt im Katalog`);
  }
  return fund;
};

const seite = (...bloecke: string[]) =>
  `<html><head>${bloecke.map((b) => `<script type="application/ld+json">${b}</script>`).join('')}</head></html>`;

const REZEPT = JSON.stringify({
  '@type': 'Recipe',
  name: 'Linsensuppe',
  recipeYield: '4',
  recipeIngredient: ['200 g Feta'],
  recipeInstructions: 'Kochen.',
});

describe('Import ordnet nur zu, was sicher passt (I2)', () => {
  it('macht aus Dosen, veganen Ersatzprodukten und Pflanzenmilch keine andere Zutat', () => {
    expect(schlageVor('2 Dosen Tomaten', katalog).art).toBe('frei');
    expect(schlageVor('200 g veganer Feta', katalog).art).toBe('frei');
    expect(schlageVor('250 ml Hafermilch', katalog).art).toBe('frei');
    expect(schlageVor('200 g Feta', katalog)).toMatchObject({ art: 'katalog', menge: 200, einheit: 'g' });
    expect(schlageVor('2 Zehen Knoblauch', katalog)).toMatchObject({ art: 'katalog', menge: 2, einheit: 'Stück' });
  });

  it('etikettiert beim Zuordnen von Hand keine fremde Einheit um', () => {
    // „1 cup Milch“: Die Zahl 1 darf nicht zu 1 ml werden.
    expect(mengeFuerZuordnung(zerlegeZutat('1 cup Milch'), zutat('milch'))).toBeNull();
    expect(mengeFuerZuordnung(zerlegeZutat('2 Dosen Tomaten'), zutat('tomate'))).toBeNull();
    expect(mengeFuerZuordnung(zerlegeZutat('250 ml Hafermilch'), zutat('milch'))).toEqual({ menge: 250, einheit: 'ml' });
    expect(mengeFuerZuordnung(zerlegeZutat('3 Eier'), zutat('ei'))).toEqual({ menge: 3, einheit: 'Stück' });
    expect(mengeFuerZuordnung(zerlegeZutat('2 EL Mehl'), zutat('mehl'))).toEqual({ menge: 2, einheit: 'EL' });
  });

  it('findet kurze Namen wie „Ei“ für die Auswahl von Hand', () => {
    expect(sucheZutaten('Ei', katalog)[0]?.id).toBe('ei');
    expect(sucheZutaten('2 Eier', katalog)[0]?.id).toBe('ei');
    expect(sucheZutaten('frischer Brokkoli', katalog).map((z) => z.id)).toContain('brokkoli');
    expect(sucheZutaten('x', katalog)).toEqual([]);
  });

  it('liest getippte Mengen mit Komma und Brüchen', () => {
    expect(leseMenge('200')).toBe(200);
    expect(leseMenge('1,5')).toBe(1.5);
    expect(leseMenge('1/2')).toBe(0.5);
    expect(leseMenge('¼')).toBe(0.25);
    expect(leseMenge('¾')).toBe(0.75);
    expect(leseMenge('1 ½')).toBe(1.5);
    expect(leseMenge('')).toBeNaN();
    expect(leseMenge('abc')).toBeNaN();
    expect(leseMenge('2 g')).toBeNaN();
  });
});

describe('Portionsbasis eingelesener Rezepte', () => {
  it('behält 16 Portionen, damit die Menge je Portion stimmt', () => {
    const rezept = leseSeite(
      seite(JSON.stringify({ '@type': 'Recipe', name: 'Blechkuchen', recipeYield: '16 Stücke', recipeIngredient: ['1200 g Mehl'] }))
    );
    expect(rezept?.portionen).toBe(16);
    expect(rezept?.portionenUnsicher).toBeUndefined();
    const eigen = pruefeEigenesRezept({
      id: 'eigen-kuchen',
      titel: 'Blechkuchen',
      portionen: 16,
      zutaten: [{ zutat_id: 'mehl', menge: 1200, einheit: 'g' }],
      schritte: [],
    });
    expect(eigen?.portionen).toBe(16);
    // 4 von 16 Portionen sind 300 g, nicht 400 g.
    expect(mengeImRezept(zutat('mehl'), eigen!.zutaten[0], portionsfaktor(4, eigen!.portionen))).toBe(300);
  });

  it('meldet eine fehlende oder zu große Portionszahl als unsicher', () => {
    const ohne = leseSeite(seite(JSON.stringify({ '@type': 'Recipe', name: 'Suppe', recipeIngredient: ['1 Ei'] })));
    expect(ohne).toMatchObject({ portionen: 2, portionenUnsicher: true });
    const viele = leseSeite(
      seite(JSON.stringify({ '@type': 'Recipe', name: 'Kekse', recipeYield: '120 Stück', recipeIngredient: ['1 Ei'] }))
    );
    expect(viele).toMatchObject({ portionen: MAX_REZEPTPORTIONEN, portionenUnsicher: true });
  });
});

describe('Seiten lesen (I1)', () => {
  it('nimmt das erste brauchbare Rezept, auch hinter einem unvollständigen', () => {
    const html = seite(JSON.stringify({ '@type': 'Recipe', name: '' }), '{kaputt', REZEPT);
    expect(findeRezeptknoten(html)).toHaveLength(2);
    expect(leseSeite(html)?.titel).toBe('Linsensuppe');
  });

  it('erkennt JSON-LD mit Zeichensatz und den Typ als Adresse', () => {
    const html = `<script type="application/ld+json; charset=utf-8">${JSON.stringify({
      '@type': 'https://schema.org/Recipe',
      name: 'Suppe',
      recipeIngredient: ['1 Ei'],
    })}</script>`;
    expect(leseSeite(html)?.titel).toBe('Suppe');
  });

  it('liest hexadezimale Zeichenkürzel und übersteht ungültige', () => {
    expect(reinerText('Gem&#xFC;se &#xe4; &#252;')).toBe('Gemüse ä ü');
    expect(reinerText('a&#x110000;b&#99999999;c&#xD800;d')).toBe('a b c d');
  });
});

describe('Abruf mit nachgestellten Antworten (I4)', () => {
  const echt = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = echt;
    jest.useRealTimers();
  });
  const antwort = (text: string, teile: { ok?: boolean; laenge?: string } = {}) =>
    ({
      ok: teile.ok ?? true,
      // Ohne Weiterleitung kommt die Antwort von der abgerufenen Adresse (I4, dritte Prüfrunde).
      redirected: false,
      headers: { get: (name: string) => (name.toLowerCase() === 'content-length' ? (teile.laenge ?? null) : null) },
      text: async () => text,
    }) as unknown as Response;

  it('liest ein Rezept und liefert die Adresse zurück', async () => {
    globalThis.fetch = jest.fn(async () => antwort(seite(REZEPT)));
    await expect(importiere(' https://beispiel.de/suppe ')).resolves.toMatchObject({
      link: 'https://beispiel.de/suppe',
      rezept: { titel: 'Linsensuppe' },
    });
  });

  it('ruft bei ungültiger Adresse nichts ab', async () => {
    const abruf = jest.fn();
    globalThis.fetch = abruf;
    await expect(importiere('ftp://beispiel.de')).resolves.toEqual({ fehler: 'adresse' });
    await expect(importiere('kein link')).resolves.toEqual({ fehler: 'adresse' });
    expect(abruf).not.toHaveBeenCalled();
  });

  it('unterscheidet eine abweisende Seite von fehlendem Netz', async () => {
    globalThis.fetch = jest.fn(async () => antwort('', { ok: false }));
    await expect(importiere('https://beispiel.de/weg')).resolves.toEqual({ fehler: 'seite' });
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    await expect(importiere('https://beispiel.de/suppe')).resolves.toEqual({ fehler: 'netz' });
  });

  it('bricht nach der Wartezeit ab', async () => {
    jest.useFakeTimers();
    globalThis.fetch = jest.fn(
      (_adresse: unknown, optionen?: RequestInit) =>
        new Promise<Response>((_ja, nein) => {
          optionen?.signal?.addEventListener('abort', () => nein(new Error('abgebrochen')));
        })
    ) as unknown as typeof fetch;
    const lauf = importiere('https://beispiel.de/langsam');
    jest.advanceTimersByTime(15_000);
    await expect(lauf).resolves.toEqual({ fehler: 'netz' });
  });

  it('liest zu große Seiten nicht ein', async () => {
    const text = jest.fn(async () => '');
    globalThis.fetch = jest.fn(async () => ({ ...antwort('', { laenge: String(MAX_ZEICHEN + 1) }), text }) as unknown as Response);
    await expect(importiere('https://beispiel.de/riesig')).resolves.toEqual({ fehler: 'zuGross' });
    expect(text).not.toHaveBeenCalled();
    globalThis.fetch = jest.fn(async () => antwort('x'.repeat(MAX_ZEICHEN + 1)));
    await expect(importiere('https://beispiel.de/riesig')).resolves.toEqual({ fehler: 'zuGross' });
  });

  it('meldet Seiten ohne oder mit kaputten Rezeptdaten verständlich', async () => {
    globalThis.fetch = jest.fn(async () => antwort('<html><script type="application/ld+json">{kaputt</script></html>'));
    await expect(importiere('https://beispiel.de/kaputt')).resolves.toEqual({ fehler: 'keineDaten' });
  });
});

describe('Eigene Rezepte: nach Geschmack (M4)', () => {
  it('erlaubt „nach Geschmack“ ohne Menge', () => {
    expect(erlaubteEinheiten(zutat('feta'))).toContain('nach Geschmack');
    const rezept = pruefeEigenesRezept({
      id: 'eigen-1',
      titel: 'Salat',
      zutaten: [
        { zutat_id: 'salz', menge: 5, einheit: 'nach Geschmack' },
        { zutat_id: 'feta', menge: 0, einheit: 'g' },
      ],
      schritte: [],
    });
    expect(rezept?.zutaten).toEqual([{ zutat_id: 'salz', menge: 0, einheit: 'nach Geschmack' }]);
  });
});

describe('Timer: Doppelstart und Rezeptänderung (S5-2)', () => {
  const timer = (id: string, rezeptId: string, schritt: number, endeMs: number, dauer: number) => ({
    id,
    rezeptId,
    schritt,
    endeMs,
    dauer,
    mitteilung: 'offen' as const,
  });

  it('führt einen zweiten Start desselben Schritts nicht aus, solange der erste läuft', () => {
    // Zwei Tipps kurz nacheinander kommen beide im Zustand an. Nur der erste legt einen Timer an.
    let z = reduziere(STARTZUSTAND, { typ: 'timerStart', runde: 0, timer: timer('eins', 'r', 0, 5000, 60) });
    z = reduziere(z, { typ: 'timerStart', runde: 0, timer: timer('zwei', 'r', 0, 6000, 60) });
    expect(z.timer.map((t) => t.id)).toEqual(['eins']);
    // Ein anderer Schritt ist nicht gesperrt.
    z = reduziere(z, { typ: 'timerStart', runde: 0, timer: timer('drei', 'r', 1, 6000, 60) });
    expect(z.timer.map((t) => t.id)).toEqual(['eins', 'drei']);
    // Nach dem Beenden ist der Schritt wieder frei.
    z = reduziere(z, { typ: 'timerStopp', id: 'eins' });
    z = reduziere(z, { typ: 'timerStart', runde: 0, timer: timer('vier', 'r', 0, 7000, 60) });
    expect(z.timer.map((t) => t.id).sort()).toEqual(['drei', 'vier']);
  });

  const eigen = { id: 'eigen-a', titel: 'Suppe', zutaten: [], schritte: [{ text: 'Kochen', timer_sekunden: 600 }] };
  const mitTimer = () => {
    let z = reduziere(STARTZUSTAND, { typ: 'eigenesRezeptSpeichern', rezept: pruefeEigenesRezept(eigen)! });
    // Das Speichern des Rezepts hat einen Kochvorgang beendet. Ein neuer Start trägt die neue Runde.
    z = reduziere(z, { typ: 'timerStart', runde: z.kochrunde['eigen-a'], timer: timer('t1', 'eigen-a', 0, 5000, 600) });
    return reduziere(z, { typ: 'timerStart', runde: 0, timer: timer('t2', 'anderes', 1, 9000, 60) });
  };

  it('merkt sich die Startdauer über Speichern und Laden', () => {
    const geladen = ausGespeichertem(JSON.parse(JSON.stringify(mitTimer())));
    expect(geladen.timer[0]).toMatchObject({ rezeptId: 'eigen-a', dauer: 600 });
  });

  it('entfernt die Timer eines Rezepts, wenn es geändert oder gelöscht wird', () => {
    const geaendert = reduziere(mitTimer(), {
      typ: 'eigenesRezeptSpeichern',
      rezept: pruefeEigenesRezept({ ...eigen, schritte: [{ text: 'Kochen', timer_sekunden: 120 }] })!,
    });
    expect(geaendert.timer.map((t) => t.rezeptId)).toEqual(['anderes']);
    const geloescht = reduziere(mitTimer(), { typ: 'eigenesRezeptLoeschen', id: 'eigen-a' });
    expect(geloescht.timer.map((t) => t.rezeptId)).toEqual(['anderes']);
  });
});
