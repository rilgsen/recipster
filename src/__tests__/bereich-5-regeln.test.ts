/**
 * Dritte Prüfrunde (Codex BMAD und Gemini Goldfish, 29.11.2026), Bereich 5:
 * Mengen (M1, M3, M5) und Vorschläge (W2 bis W4). Jeder Fall stammt aus einem der beiden Berichte
 * oder aus der eigenen Suche nach Fehlern derselben Art.
 */
import { Basis, Kochwelten, Schrift } from '@/constants/theme';
import { alsTag, plusTage } from '@/lib/datum';
import { ABTEILUNGEN, berechneEinkaufsliste } from '@/lib/einkauf';
import type { Zutat } from '@/lib/katalog';
import { formatiereMenge, formatiereZahl, mengeImRezept, portionsfaktor } from '@/lib/mengen';
import { alsKarte, MITGELIEFERTE_ZUTATEN, type Rezept } from '@/lib/rezepte';
import { vorschlaege, type Vorschlagsanfrage } from '@/lib/vorschlaege';
import type { Planeintrag } from '@/lib/zustand';

const katalog = alsKarte(MITGELIEFERTE_ZUTATEN);
const zutat = (id: string) => katalog.get(id) as Zutat;
const HEUTE = alsTag(new Date(2026, 10, 29));

function rezept(teil: Partial<Rezept> & { id: string }): Rezept {
  return {
    titel: teil.id,
    schwerpunkt: [],
    ernaehrung: [],
    tags: [],
    mahlzeit: 'Abendessen',
    minuten: 20,
    portionen: 2,
    zutaten: [],
    schritte: [],
    ...teil,
  };
}

const eintrag = (id: string, rezeptId: string, tage: number, portionen = 2): Planeintrag => ({
  id,
  datum: plusTage(HEUTE, tage),
  mahlzeit: 'Abendessen',
  rezeptId,
  portionen,
  gekocht: false,
});

describe('M1: Anzeige von Gramm und Milliliter', () => {
  it('zeigt g und ml unter 10 mit einer Nachkommastelle statt als Bruch', () => {
    expect(formatiereMenge(zutat('mozzarella'), 2.5, 'g')).toBe('2,5 g');
    expect(formatiereMenge(zutat('milch'), 7.5, 'ml')).toBe('7,5 ml');
    expect(formatiereMenge(zutat('mozzarella'), 0.75, 'g')).toBe('0,8 g');
    expect(formatiereMenge(zutat('mozzarella'), 0.25, 'g')).toBe('0,3 g');
  });

  it('rundet g und ml ab 10 auf ganze Zahlen und zeigt nie 0', () => {
    expect(formatiereMenge(zutat('mozzarella'), 62.5, 'g')).toBe('63 g');
    expect(formatiereMenge(zutat('mozzarella'), 9.96, 'g')).toBe('10 g');
    expect(formatiereMenge(zutat('mozzarella'), 0.01, 'g')).toBe('0,1 g');
  });

  it('zeigt Löffel und Stück weiter in Vierteln und Halben', () => {
    expect(formatiereMenge(zutat('olivenoel'), 1.5, 'EL')).toBe('1 ½ EL');
    expect(formatiereMenge(zutat('salz'), 0.25, 'TL')).toBe('¼ TL');
    expect(formatiereMenge(zutat('zwiebel'), 1.5, 'Stück')).toBe('1 ½');
  });

  it('schreibt Dezimalzahlen ohne Einheit mit Komma', () => {
    expect(formatiereZahl(2.5, 'g')).toBe('2,5');
    expect(formatiereZahl(2.5, 'ml')).toBe('2,5');
    expect(formatiereZahl(2.5, 'EL')).toBe('2 ½');
    expect(formatiereZahl(12)).toBe('12');
  });
});

describe('M1 und M3: Einkauf rechnet mit der Menge, die das Rezept je Zeile zeigt', () => {
  it('rundet Löffel je Zeile auf Viertel, rechnet dann um und zählt erst dann zusammen', () => {
    // 1 TL Salz für 3 Portionen, gekocht für 1: 0,33 TL zeigt das Rezept als ¼ TL.
    const r = rezept({
      id: 'loeffel',
      portionen: 3,
      zutaten: [
        { zutat_id: 'salz', menge: 1, einheit: 'TL' },
        { zutat_id: 'salz', menge: 1, einheit: 'TL' },
      ],
    });
    const faktor = portionsfaktor(1, 3);
    expect(mengeImRezept(zutat('salz'), r.zutaten[0], faktor)).toBe(0.25);
    const liste = berechneEinkaufsliste({
      plan: [eintrag('p1', 'loeffel', 0, 1)],
      rezeptNach: alsKarte([r]),
      katalog,
      vorrat: { salz: { vorhanden: false } },
      von: HEUTE,
      bis: plusTage(HEUTE, 6),
    });
    // Je Zeile ¼ TL zu 6 g = 1,5 g, zwei Zeilen = 3 g. Ungerundet wären es 2 × 2 g = 4 g.
    expect(liste.find((p) => p.zutat.id === 'salz')?.menge).toBeCloseTo(3);
  });

  it('rundet zwei Stückzeilen derselben Zutat je Zeile, so wie das Rezept sie zeigt', () => {
    // Ein Ei für den Teig, ein Ei zum Bestreichen. Halbiert zeigt das Rezept zweimal 1 Ei.
    const r = rezept({
      id: 'zwei-eier',
      zutaten: [
        { zutat_id: 'ei', menge: 1, einheit: 'Stück' },
        { zutat_id: 'ei', menge: 1, einheit: 'Stück', zusatz: 'zum Bestreichen' },
      ],
    });
    const liste = berechneEinkaufsliste({
      plan: [eintrag('p1', 'zwei-eier', 0, 1)],
      rezeptNach: alsKarte([r]),
      katalog,
      vorrat: {},
      von: HEUTE,
      bis: plusTage(HEUTE, 6),
    });
    expect(liste.find((p) => p.zutat.id === 'ei')?.menge).toBe(2);
  });
});

describe('M5: Zeiten bleiben bei jeder Portionszahl', () => {
  it('ändert keine Timerdauer, wenn die Mengen umgerechnet werden', () => {
    // Die Umrechnung fasst nur Zutaten an. Timer stehen am Schritt und haben keinen Faktor.
    const r = rezept({
      id: 'timer',
      zutaten: [{ zutat_id: 'mozzarella', menge: 125, einheit: 'g' }],
      schritte: [{ text: 'Backen.', timer_sekunden: 600 }],
    });
    const vorher = JSON.stringify(r.schritte);
    mengeImRezept(zutat('mozzarella'), r.zutaten[0], portionsfaktor(8, r.portionen));
    expect(JSON.stringify(r.schritte)).toBe(vorher);
  });
});

function anfrage(teil: Partial<Vorschlagsanfrage>): Vorschlagsanfrage {
  return {
    rezepte: [],
    datum: HEUTE,
    mahlzeit: 'Abendessen',
    ernaehrung: [],
    rezeptstatus: {},
    plan: [],
    vorrat: {},
    katalog,
    ...teil,
  };
}

describe('W2: Grenzen der Wiederholungssperre', () => {
  const a = rezept({ id: 'a', titel: 'A' });
  const b = rezept({ id: 'b', titel: 'B' });
  const vorschlagMitPlanAn = (tage: number) =>
    vorschlaege(anfrage({ rezepte: [a, b], plan: [eintrag('p', 'a', tage)] })).rezepte.map((r) => r.id);

  it.each([
    [-15, ['a', 'b']],
    [-14, ['b']],
    [0, ['b']],
    [6, ['b']],
    [7, ['a', 'b']],
  ])('ein Planeintrag %i Tage vom Zieltag entfernt ergibt %j', (tage, erwartet) => {
    expect(vorschlagMitPlanAn(tage)).toEqual(erwartet);
  });

  it('sperrt auch ein gekochtes Gericht und ein Gericht zu einer anderen Mahlzeit desselben Tages', () => {
    const plan: Planeintrag[] = [
      { ...eintrag('p1', 'a', -3), gekocht: true },
      { ...eintrag('p2', 'b', 0), mahlzeit: 'Mittagessen' },
    ];
    const ergebnis = vorschlaege(anfrage({ rezepte: [a, b, rezept({ id: 'c' })], plan }));
    expect(ergebnis.rezepte.map((r) => r.id)).toEqual(['c']);
  });
});

describe('W3: Reihenfolge', () => {
  const vorrat = { ei: { vorhanden: true }, mozzarella: { vorhanden: true } };

  it('stellt mehr vorhandene Zutaten vor eine bekannte Kochzeit, auch wenn die Zeit fehlt', () => {
    const vielVorratOhneZeit = rezept({
      id: 'viel',
      minuten: 0,
      zutaten: [
        { zutat_id: 'ei', menge: 1, einheit: 'Stück' },
        { zutat_id: 'mozzarella', menge: 100, einheit: 'g' },
      ],
    });
    const wenigVorratSchnell = rezept({
      id: 'wenig',
      minuten: 10,
      zutaten: [{ zutat_id: 'ei', menge: 1, einheit: 'Stück' }],
    });
    const ergebnis = vorschlaege(anfrage({ rezepte: [wenigVorratSchnell, vielVorratOhneZeit], vorrat }));
    expect(ergebnis.rezepte.map((r) => r.id)).toEqual(['viel', 'wenig']);
  });

  it('stellt bei gleichem Vorrat die unbekannte Kochzeit hinter jede bekannte', () => {
    const ohneZeit = rezept({ id: 'ohne', titel: 'A ohne Zeit', minuten: 0 });
    const lang = rezept({ id: 'lang', titel: 'Z lang', minuten: 120 });
    expect(vorschlaege(anfrage({ rezepte: [ohneZeit, lang] })).rezepte.map((r) => r.id)).toEqual(['lang', 'ohne']);
  });

  it('entscheidet bei gleichem Vorrat und gleicher Zeit nach dem Titel', () => {
    const rezepte = [
      rezept({ id: 'z', titel: 'Zucchini' }),
      rezept({ id: 'a', titel: 'Äpfel' }),
      rezept({ id: 'b', titel: 'Bohnen' }),
    ];
    expect(vorschlaege(anfrage({ rezepte })).rezepte.map((r) => r.titel)).toEqual(['Äpfel', 'Bohnen', 'Zucchini']);
  });

  it('zählt die absolute Zahl vorhandener Zutaten, nicht den Anteil', () => {
    // 2 von 4 vorhanden steht vor 1 von 1 vorhanden.
    const zwei = rezept({
      id: 'zwei',
      titel: 'B',
      zutaten: ['ei', 'mozzarella', 'lachsfilet', 'brokkoli'].map((id) => ({ zutat_id: id, menge: 1, einheit: 'Stück' as const })),
    });
    const eins = rezept({ id: 'eins', titel: 'A', zutaten: [{ zutat_id: 'ei', menge: 1, einheit: 'Stück' }] });
    expect(vorschlaege(anfrage({ rezepte: [eins, zwei], vorrat })).rezepte.map((r) => r.id)).toEqual(['zwei', 'eins']);
  });
});

describe('W4: Der Hinweis nennt den Grund, der wirklich ausschlaggebend war', () => {
  const vegan = rezept({ id: 'vegan', ernaehrung: ['vegan', 'vegetarisch'] });
  const fleisch = rezept({ id: 'fleisch' });

  it('nennt „Mag ich nicht“, wenn nur das alle Rezepte ausschließt', () => {
    const ergebnis = vorschlaege(
      anfrage({ rezepte: [vegan, fleisch], rezeptstatus: { vegan: { magIchNicht: true }, fleisch: { magIchNicht: true } } })
    );
    expect(ergebnis).toMatchObject({ rezepte: [], grund: 'magIchNicht' });
  });

  it('nennt die Ernährungsform, wenn sie alle Rezepte ausschließt', () => {
    const ergebnis = vorschlaege(anfrage({ rezepte: [fleisch], ernaehrung: ['vegan'] }));
    expect(ergebnis.grund).toBe('ernaehrung');
  });

  it('nennt fehlende Rezepte zur Mahlzeit, wenn es für sie gar keine gibt', () => {
    const ergebnis = vorschlaege(anfrage({ rezepte: [vegan, fleisch], mahlzeit: 'Snack' }));
    expect(ergebnis.grund).toBe('keineZurMahlzeit');
  });

  it('nennt „Mag ich nicht“, wenn die Ernährungsform noch Rezepte übrig lässt und diese ausgeschlossen sind', () => {
    const ergebnis = vorschlaege(
      anfrage({ rezepte: [vegan, fleisch], ernaehrung: ['vegan'], rezeptstatus: { vegan: { magIchNicht: true } } })
    );
    expect(ergebnis.grund).toBe('magIchNicht');
  });

  it('lockert nur die Sperre und nennt dann keinen Grund', () => {
    const ergebnis = vorschlaege(anfrage({ rezepte: [fleisch], plan: [eintrag('p', 'fleisch', 1)] }));
    expect(ergebnis.gelockert).toBe(true);
    expect(ergebnis.grund).toBeUndefined();
    expect(ergebnis.rezepte).toHaveLength(1);
  });
});

describe('Anhang A und B der Spec stimmen mit dem Code überein (S1-2, S4-1)', () => {
  // Jest läuft im Projektordner. Node-Typen sind im Projekt nicht eingebunden, deshalb so geladen.
  const fs = jest.requireActual<{ readFileSync: (pfad: string, kodierung: 'utf8') => string }>('fs');
  const spec = fs.readFileSync('docs/spec.md', 'utf8');

  it('führt jede Kochwelt mit denselben Farbwerten wie theme.ts', () => {
    const zeilen = spec.split('\n')
      .filter((zeile: string) => /^\| [a-z]+-\d \|/.test(zeile));
    const ausSpec = Object.fromEntries(
      zeilen.map((zeile) => {
        const [id, , primaer, aufPrimaer, akzent, ton] = zeile.split('|').slice(1, 7).map((teil) => teil.trim());
        return [id, { primaer, aufPrimaer, akzent, ton }];
      })
    );
    const ausCode = Object.fromEntries(
      Object.values(Kochwelten).map((w) => [w.id, { primaer: w.primaer, aufPrimaer: w.aufPrimaer, akzent: w.akzent, ton: w.ton }])
    );
    expect(ausSpec).toEqual(ausCode);
    expect(Object.keys(ausSpec)).toHaveLength(18);
  });

  it('nennt dieselben Grundfarben und Schriften', () => {
    for (const farbe of Object.values(Basis)) {
      expect(spec).toContain(farbe);
    }
    expect(Schrift.titel).toMatch(/^Fraunces/);
    expect(Schrift.text).toMatch(/^DMSans/);
    expect(Schrift.logo).toMatch(/^Fredoka/);
  });

  it('nennt die Abteilungen in derselben Reihenfolge wie die Einkaufsliste', () => {
    expect(spec).toContain(`nach Abteilung sortiert, innerhalb der Abteilung nach Name: ${ABTEILUNGEN.join(', ')}.`);
  });
});

