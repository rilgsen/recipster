import { importiere } from '@/lib/abruf';
import {
  festeMengeIn,
  lesePortionen,
  leseRezepte,
  mengeFuerZuordnung,
  pruefeAdresse,
  reinerText,
  schlageVor,
  waehleRezept,
  zerlegeZutat,
} from '@/lib/import';
import { alsKarte, MITGELIEFERTE_ZUTATEN } from '@/lib/rezepte';
import { pruefeEigenesRezept } from '@/lib/zustand';

/**
 * Dritte Prüfrunde (Codex BMAD und Gemini Goldfish zu e528851), Bereich Import und Editor.
 * Grundsatz I2: Automatisch zugeordnet wird nur, was vollständig erkannt ist. Alles andere bleibt frei.
 */
const katalog = MITGELIEFERTE_ZUTATEN;
const karte = alsKarte(katalog);
const zutat = (id: string) => {
  const fund = karte.get(id);
  if (!fund) {
    throw new Error(`Zutat ${id} fehlt`);
  }
  return fund;
};
const seite = (...knoten: object[]) =>
  knoten.map((k) => `<script type="application/ld+json">${JSON.stringify(k)}</script>`).join('');

describe('I2: nur vollständig erkannte Zeilen werden zugeordnet', () => {
  it('lässt Klammern mit Warenmerkmal frei, auch wenn sie eine Größe nennen', () => {
    for (const zeile of [
      '200 g Feta (vegan, 200 g)',
      '200 g Feta (laktosefrei, 200 g)',
      '200 g Feta (ca. 200 g, light)',
      '1 Dose Kichererbsen (400 g, ohne Salz)',
    ]) {
      expect(schlageVor(zeile, katalog).art).toBe('frei');
    }
  });

  it('lässt unbekannte Zusätze hinter dem Komma frei statt nur bekannte Warenmerkmale', () => {
    for (const zeile of [
      '200 g Feta, salzreduziert',
      '200 g Feta, oder Ziegenkäse',
      '1 TL Salz, jodiert',
      '200 g Feta, aus Schafmilch',
      '200 g Mehl, Type 1050',
    ]) {
      expect(schlageVor(zeile, katalog).art).toBe('frei');
    }
    // Erkannte Zubereitungshinweise bleiben erlaubt.
    expect(schlageVor('1 Zwiebel, fein gewürfelt', katalog)).toMatchObject({
      art: 'katalog',
      menge: 1,
    });
    expect(schlageVor('200 g Feta, zerbröselt', katalog)).toMatchObject({
      art: 'katalog',
      menge: 200,
    });
    expect(schlageVor('2 Zehen Knoblauch, gepresst', katalog)).toMatchObject({
      art: 'katalog',
      menge: 2,
    });
  });

  it('prüft eine genannte Größe auch bei Gramm und Löffeln gegen die Menge der Zeile', () => {
    expect(schlageVor('200 g Feta (150 g)', katalog).art).toBe('frei');
    expect(schlageVor('200 g Feta (ca. 200 g)', katalog)).toMatchObject({
      art: 'katalog',
      menge: 200,
    });
    // 1 EL Butter sind im Katalog 14 g.
    expect(schlageVor('1 EL Butter (14 g)', katalog)).toMatchObject({
      art: 'katalog',
      einheit: 'EL',
    });
    expect(schlageVor('1 EL Butter (30 g)', katalog).art).toBe('frei');
    // Eine Größe in anderer Basiseinheit passt nie.
    expect(schlageVor('200 g Feta (200 ml)', katalog).art).toBe('frei');
    // Zwei Dosen: Größe je Dose oder insgesamt.
    expect(schlageVor('2 Dosen Kichererbsen (je 400 g)', katalog)).toMatchObject({ art: 'katalog', menge: 2 });
    expect(schlageVor('2 Dosen Kichererbsen (800 g)', katalog)).toMatchObject({
      art: 'katalog',
      menge: 2,
    });
    expect(schlageVor('1 Dose Kichererbsen (ca. 400 g)', katalog)).toMatchObject({ art: 'katalog', menge: 1 });
  });

  it('rät bei einer Mengenspanne keine Zahl, auch nicht beim Zuordnen von Hand', () => {
    expect(schlageVor('2-3 Zwiebeln', katalog).art).toBe('frei');
    expect(schlageVor('2 bis 3 Zwiebeln', katalog).art).toBe('frei');
    expect(mengeFuerZuordnung(zerlegeZutat('2-3 Zwiebeln'), zutat('zwiebel'))).toBeNull();
  });

  it('dekodiert Bruch-Entities und verliert keine unbekannten Zeichenkürzel', () => {
    expect(reinerText('1&frac12; TL Salz')).toBe('1½ TL Salz');
    expect(reinerText('&frac14; TL Pfeffer')).toBe('¼ TL Pfeffer');
    expect(reinerText('&frac34; l Milch')).toBe('¾ l Milch');
    expect(reinerText('Cr&egrave;me fra&icirc;che')).toBe('Crème fraîche');
    expect(reinerText('2&ndash;3 Stück')).toBe('2–3 Stück');
    // Unbekanntes bleibt als Text stehen, statt still zu verschwinden.
    expect(reinerText('Salz &unbekannt; Pfeffer')).toBe('Salz &unbekannt; Pfeffer');
    expect(schlageVor(reinerText('1&frac12; TL Salz'), katalog)).toMatchObject({
      art: 'katalog',
      menge: 1.5,
      einheit: 'TL',
    });
  });
});

describe('I2 und M2: Portionsangaben der Seite', () => {
  it('meldet mehrere verschiedene Portionszahlen als unsicher', () => {
    expect(lesePortionen('4 Portionen oder 2 Portionen').unsicher).toBe(true);
    expect(lesePortionen('für 4 Personen (2 Portionen)').unsicher).toBe(true);
    expect(lesePortionen('12 Stück oder 24 Stück').unsicher).toBe(true);
    // Eine Portionszahl neben einer anderen Größe bleibt eindeutig.
    expect(lesePortionen('1 Blech (12 Portionen)')).toEqual({
      portionen: 12,
      unsicher: false,
    });
    expect(lesePortionen('4 Portionen (4 Personen)')).toEqual({
      portionen: 4,
      unsicher: false,
    });
  });

  it('wertet alle Einträge einer Liste in recipeYield aus', () => {
    const basis = {
      '@type': 'Recipe',
      name: 'Suppe',
      recipeIngredient: ['1 Ei'],
    };
    expect(leseRezepte(seite({ ...basis, recipeYield: ['4', '4 Portionen'] }))[0].portionenUnsicher).toBeUndefined();
    expect(leseRezepte(seite({ ...basis, recipeYield: ['4', '6 Portionen'] }))[0]).toMatchObject({
      portionen: 6,
      portionenUnsicher: true,
    });
  });

  it('nennt eine Portionszahl über 48 und rechnet nicht still mit einer anderen', () => {
    const rezept = leseRezepte(
      seite({
        '@type': 'Recipe',
        name: 'Fest',
        recipeYield: '60 Portionen',
        recipeIngredient: ['1 Ei'],
      })
    )[0];
    expect(rezept).toMatchObject({
      portionen: 48,
      portionenUnsicher: true,
      portionenQuelle: 60,
    });
  });
});

describe('I1: mehrere Rezepte auf einer Seite', () => {
  const a = {
    '@type': 'Recipe',
    '@id': 'https://b.de/menue#vorspeise',
    name: 'Suppe',
    recipeIngredient: ['1 Ei'],
  };
  const b = {
    '@type': 'Recipe',
    '@id': 'https://b.de/menue#hauptgang',
    name: 'Braten',
    recipeIngredient: ['2 Eier'],
  };

  it('lässt wählen, statt das erste Rezept zu nehmen', () => {
    const wahl = waehleRezept(seite(a, b), 'https://b.de/menue');
    expect(wahl).toMatchObject({
      auswahl: [{ titel: 'Suppe' }, { titel: 'Braten' }],
    });
  });

  it('nimmt das Rezept, auf das der Link zeigt', () => {
    expect(waehleRezept(seite(a, b), 'https://b.de/menue#hauptgang')).toMatchObject({ rezept: { titel: 'Braten' } });
  });

  it('zählt doppelt eingebettete gleiche Rezepte als eines', () => {
    expect(waehleRezept(seite(a, { ...a, '@id': undefined }), 'https://b.de/menue')).toMatchObject({
      rezept: { titel: 'Suppe' },
    });
  });

  it('meldet die Auswahl auch beim Abruf', async () => {
    const echt = globalThis.fetch;
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      url: 'https://b.de/menue',
      headers: { get: () => null },
      text: async () => seite(a, b),
    })) as unknown as typeof fetch;
    await expect(importiere('https://b.de/menue')).resolves.toMatchObject({
      auswahl: [{ titel: 'Suppe' }, { titel: 'Braten' }],
      link: 'https://b.de/menue',
    });
    globalThis.fetch = echt;
  });
});

describe('I4: Herkunft und Adresse', () => {
  const echt = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = echt;
  });
  const antwort = (extra: object) =>
    jest.fn(async () => ({
      ok: true,
      headers: { get: () => null },
      text: async () => seite({ '@type': 'Recipe', name: 'Suppe', recipeIngredient: ['1 Ei'] }),
      ...extra,
    })) as unknown as typeof fetch;

  it('importiert nicht, wenn die Antwort keine verwendbare Endadresse nennt', async () => {
    globalThis.fetch = antwort({});
    await expect(importiere('https://beispiel.de/start')).resolves.toEqual({
      fehler: 'herkunft',
    });
    globalThis.fetch = antwort({ url: 'ftp://anders.de/x' });
    await expect(importiere('https://beispiel.de/start')).resolves.toEqual({
      fehler: 'herkunft',
    });
  });

  it('nimmt die Eingabe als Quelle, wenn die Antwort ausdrücklich nicht weitergeleitet wurde', async () => {
    globalThis.fetch = antwort({ redirected: false });
    await expect(importiere('https://beispiel.de/start')).resolves.toMatchObject({ link: 'https://beispiel.de/start' });
  });

  it('nimmt keine Adressen mit Zugangsdaten an', () => {
    expect(pruefeAdresse('https://nutzer:geheim@beispiel.de/rezept')).toBeNull();
    expect(pruefeAdresse('https://nutzer@beispiel.de/rezept')).toBeNull();
  });
});

describe('M4: feste Mengen in Schritten erkennen', () => {
  it('findet Mengen mit Einheit oder Zutat und lässt Zeiten und Temperaturen stehen', () => {
    for (const text of [
      '2 TL Salz zugeben.',
      '200 g Mehl unterrühren.',
      '½ Dose Tomaten dazu',
      '3 Eier verquirlen',
      '1,5 l Wasser aufkochen',
    ]) {
      expect(festeMengeIn(text, katalog)).toBe(true);
    }
    for (const text of [
      '10 Minuten köcheln lassen.',
      'Bei 200 °C backen.',
      'In 2 cm große Würfel schneiden.',
      'Salz zugeben.',
    ]) {
      expect(festeMengeIn(text, katalog)).toBe(false);
    }
  });
});

describe('Datenmodell eigener Rezepte: Originalzeile und Zeilen-IDs', () => {
  const basis = {
    id: 'eigen-x',
    titel: 'Test',
    schritte: [{ text: 'Kochen.' }],
  };

  it('behält die Originalzeile einer zugeordneten Zutat', () => {
    const rezept = pruefeEigenesRezept({
      ...basis,
      zutaten: [
        {
          zutat_id: 'feta',
          menge: 200,
          einheit: 'g',
          original: '200 g Feta, gewürfelt',
        },
      ],
    });
    expect(rezept?.zutaten[0]).toEqual({
      zutat_id: 'feta',
      menge: 200,
      einheit: 'g',
      original: '200 g Feta, gewürfelt',
    });
  });

  it('hält die IDs freier Zeilen an ihren Texten fest und ergänzt fehlende deterministisch', () => {
    const rezept = pruefeEigenesRezept({
      ...basis,
      freie_zutaten: ['Salz', '  ', 'Salz', 'Kresse'],
      freie_ids: ['a', 'b', 'c'],
    });
    expect(rezept?.freie_zutaten).toEqual(['Salz', 'Salz', 'Kresse']);
    expect(rezept?.freie_ids).toEqual(['a', 'c', '2:Kresse']);
    const alt = pruefeEigenesRezept({
      ...basis,
      freie_zutaten: ['Salz', 'Salz'],
    });
    expect(alt?.freie_ids).toEqual(['0:Salz', '1:Salz']);
    // Doppelte IDs werden eindeutig gemacht.
    const doppelt = pruefeEigenesRezept({
      ...basis,
      freie_zutaten: ['A', 'B'],
      freie_ids: ['x', 'x'],
    });
    expect(doppelt?.freie_ids).toEqual(['x', 'x#2']);
  });
});

describe('Weitere Fälle derselben Art (eigene Suche)', () => {
  it('liest „1.000 g“ nicht als 1 g', () => {
    expect(schlageVor('1.000 g Mehl', katalog).art).toBe('frei');
    expect(mengeFuerZuordnung(zerlegeZutat('1.000 g Mehl'), zutat('mehl'))).toBeNull();
    expect(schlageVor('1.5 kg Mehl', katalog)).toMatchObject({ art: 'katalog', menge: 1500 });
  });

  it('meldet eine zweite, unbenannte Portionszahl neben Personen', () => {
    expect(lesePortionen('Für 2 Personen (4 kleine Portionen)').unsicher).toBe(true);
    expect(lesePortionen('Für 2 Personen (4 kleine)').unsicher).toBe(true);
    expect(lesePortionen('6 Portionen bzw. 12 Stück')).toEqual({ portionen: 6, unsicher: false });
    expect(lesePortionen('4 Personen à 300 g')).toEqual({ portionen: 4, unsicher: false });
  });
});

describe('Befunde des unabhängigen Prüfers (Goldfish) zu diesem Stand', () => {
  it('ordnet eine Zeile ohne Zusatz keiner Katalogware mit Klammerzusatz zu', () => {
    for (const zeile of [
      '200 g Erbsen',
      '2 TL Thymian',
      '500 g Speisequark',
      '200 g Mandeln',
      '100 g Parmesan',
      '200 g Garnelen',
      '200 g Haferflocken',
      '1 EL Pesto',
    ]) {
      expect(schlageVor(zeile, katalog).art).toBe('frei');
    }
    // Nennt die Zeile den Zusatz, passt sie.
    expect(schlageVor('200 g Erbsen (TK)', katalog)).toMatchObject({ art: 'katalog', zutat: { id: 'erbsen-tk' } });
    expect(schlageVor('2 TL Thymian (getrocknet)', katalog)).toMatchObject({ art: 'katalog' });
    expect(schlageVor('500 g Kartoffeln (mehlig)', katalog)).toMatchObject({ zutat: { id: 'kartoffeln-mehlig' } });
  });

  it('liest auch „1,000 g“ nicht als Menge', () => {
    expect(schlageVor('1,000 g Mehl', katalog).art).toBe('frei');
    expect(schlageVor('1,5 kg Mehl', katalog)).toMatchObject({ art: 'katalog', menge: 1500 });
  });

  it('behält Text mit spitzen Klammern, der kein Tag ist', () => {
    expect(reinerText('Bei < 80 °C und > 60 °C garen')).toBe('Bei < 80 °C und > 60 °C garen');
    expect(reinerText('<b>Fett</b> und <!-- weg -->gut')).toBe('Fett und gut');
  });

  it('hält ein Wort wie „Portionsgläser“ nicht für Portionen', () => {
    expect(lesePortionen('2 Portionsgläser').unsicher).toBe(true);
    expect(lesePortionen('2 Portionen')).toEqual({ portionen: 2, unsicher: false });
  });
});

describe('Tags aus Rezeptdaten (CodeQL-Befund an diesem Pull Request)', () => {
  it('entfernt auch verschachtelte Tags vollständig', () => {
    expect(reinerText('<scr<b>ipt>alert(1)</script>')).not.toMatch(/<script/i);
    expect(reinerText('a<<b>b>c')).toBe('ac');
    expect(reinerText('Ofen auf < 80 °C')).toBe('Ofen auf < 80 °C');
  });
});
