import { render, screen } from '@testing-library/react-native';

import { Rezeptbild } from '@/components/rezeptbild';
import { berechneEinkaufsliste, nichtBerechenbar } from '@/lib/einkauf';
import type { Zutat } from '@/lib/katalog';
import { zutatName } from '@/lib/mengen';
import { alsKarte, MITGELIEFERTE_REZEPTE, MITGELIEFERTE_ZUTATEN, type Rezept } from '@/lib/rezepte';
import { ausGespeichertem, pruefeEigenesRezept, reduziere, STARTZUSTAND } from '@/lib/zustand';

jest.mock('@/hooks/use-farben', () => ({
  useFarben: () => ({ primaer: '#1F5C70', aufPrimaer: '#FFFFFF', akzent: '#D2691E', ton: '#D9E3E3', figur: 'kuerbis' }),
}));

const katalog = alsKarte(MITGELIEFERTE_ZUTATEN);
const HEUTE = '2026-11-28';

describe('Rezeptdaten (M4, Codex-Befund zu Gewürzen und Mengenwörtern)', () => {
  const GEWUERZE = ['muskat', 'zimt', 'kreuzkümmel', 'oregano', 'thymian', 'rosmarin', 'paprikapulver', 'chili', 'curry', 'kurkuma', 'ingwer', 'honig', 'senf', 'sojasauce', 'petersilie', 'basilikum', 'dill', 'schnittlauch'];

  it.each(MITGELIEFERTE_REZEPTE.map((r) => [r.id, r] as const))('%s nennt im Schritt kein Gewürz ohne Zutatenzeile', (_id, rezept) => {
    const text = rezept.schritte.map((s) => s.text).join(' ').toLowerCase();
    const namen = rezept.zutaten.map((zeile) => (katalog.get(zeile.zutat_id)?.name ?? '').toLowerCase()).join(' ');
    for (const gewuerz of GEWUERZE) {
      if (new RegExp(`(?<![a-zäöü])${gewuerz}`).test(text)) {
        expect(`${rezept.id}: ${namen}`).toContain(gewuerz);
      }
    }
  });

  it('nennt in keinem Schritt eine ausgeschriebene Anzahl einer Zutat', () => {
    // „die zweite Banane“ oder „zwei Eier“ stimmen bei anderer Portionszahl nicht mehr.
    const zahlwort = /(?<![a-zäöüß])(zwei|drei|vier|fünf|sechs|beide[nr]?|zweite[nr]?|dritte[nr]?)\s+([A-ZÄÖÜ][a-zäöüß]+)/g;
    const treffer: string[] = [];
    for (const rezept of MITGELIEFERTE_REZEPTE) {
      const worte = new Set(
        rezept.zutaten.flatMap((zeile) => {
          const zutat = katalog.get(zeile.zutat_id);
          return [zutat?.name, zutat?.name_mehrzahl].filter((n): n is string => Boolean(n)).flatMap((n) => n.split(/[\s()]+/));
        })
      );
      for (const schritt of rezept.schritte) {
        for (const fund of schritt.text.matchAll(zahlwort)) {
          if (worte.has(fund[2])) {
            treffer.push(`${rezept.id}: ${fund[0]}`);
          }
        }
      }
    }
    expect(treffer).toEqual([]);
  });

  it('kennt für Stück-Zutaten ohne Gebinde die Mehrzahl', () => {
    for (const id of ['apfel', 'avocado', 'limette', 'salatgurke', 'romanasalat-herz']) {
      const zutat = katalog.get(id)!;
      expect(zutatName(zutat, 2, 'Stück')).not.toBe(zutat.name);
    }
    expect(katalog.get('ingwer')?.stueck_name).toBe('Stück');
  });
});

describe('Katalogwechsel (S8-2, Codex-Befund zum Katalogupdate)', () => {
  const eigen = pruefeEigenesRezept({
    id: 'eigen-salat',
    titel: 'Mein Salat',
    portionen: 2,
    zutaten: [
      { zutat_id: 'feta', menge: 200, einheit: 'g' },
      { zutat_id: 'milch', menge: 2, einheit: 'EL' },
      { zutat_id: 'salatgurke', menge: 1, einheit: 'Stück' },
    ],
    schritte: [{ text: 'Mischen.' }],
  }) as Rezept;

  // Stand vor dem Update: Plan, Vorrat, Haken und eigenes Rezept mit dem alten Katalog.
  let zustand = reduziere(STARTZUSTAND, { typ: 'eigenesRezeptSpeichern', rezept: eigen });
  zustand = reduziere(zustand, {
    typ: 'planHinzu',
    eintrag: { id: 'p1', datum: HEUTE, mahlzeit: 'Abendessen', rezeptId: eigen.id, portionen: 2, gekocht: false },
  });
  zustand = reduziere(zustand, { typ: 'einkaufHaken', zutatId: 'feta', aktiv: true, menge: 200, einheit: 'g', bis: HEUTE });
  zustand = reduziere(zustand, { typ: 'vorratSetzen', zutatId: 'salatgurke', vorhanden: true, heute: HEUTE });
  const gespeichert = JSON.parse(JSON.stringify(zustand));

  // Neuer Katalog: Feta entfällt, Milch wird in Stück geführt und verliert die Löffel-Umrechnung.
  const neu: Zutat[] = MITGELIEFERTE_ZUTATEN.filter((z) => z.id !== 'feta').map((z) =>
    z.id === 'milch' ? { ...z, basis_einheit: 'Stück', umrechnung: {} } : z
  );
  const neuerKatalog = alsKarte(neu);

  it('behält alle Nutzerdaten, auch die zu Zutaten, die es nicht mehr gibt', () => {
    const geladen = ausGespeichertem(gespeichert);
    expect(geladen.eigeneRezepte[0].zutaten.map((z) => z.zutat_id)).toEqual(['feta', 'milch', 'salatgurke']);
    expect(geladen.einkaufHaken).toEqual({ feta: { menge: 200, einheit: 'g', bis: HEUTE } });
    expect(geladen.vorrat.salatgurke?.vorhanden).toBe(true);
    expect(geladen.plan).toHaveLength(1);
  });

  it('rechnet die Einkaufsliste weiter und nennt, was sich nicht mehr berechnen lässt', () => {
    const geladen = ausGespeichertem(gespeichert);
    const anfrage = {
      plan: geladen.plan,
      rezeptNach: new Map([[eigen.id, geladen.eigeneRezepte[0]]]),
      katalog: neuerKatalog,
      vorrat: {},
      von: HEUTE,
      bis: HEUTE,
    };
    let posten: ReturnType<typeof berechneEinkaufsliste> = [];
    expect(() => {
      posten = berechneEinkaufsliste(anfrage);
    }).not.toThrow();
    expect(posten.map((p) => p.zutat.id)).toEqual(['salatgurke']);
    expect(nichtBerechenbar(anfrage).map((l) => l.kennung).sort()).toEqual(['Milch', 'feta']);
    // Mit dem alten Katalog gibt es keine Lücke.
    expect(nichtBerechenbar({ ...anfrage, katalog })).toEqual([]);
  });
});

describe('Gespeicherte Tabellen werden Eintrag für Eintrag geprüft (S8-2)', () => {
  it('wirft kaputte Einträge weg und behält die guten', () => {
    const geladen = ausGespeichertem({
      vorrat: { ei: { vorhanden: true, gekauftAm: 'gestern' }, milch: 'ja', feta: { vorhanden: true, gekauftAm: HEUTE } },
      rezeptstatus: { a: { magIchNicht: true, zuletztGekocht: 12 }, b: null, c: { zuletztGekocht: HEUTE } },
      kaufzaehler: { milch: { name: 'Milch', zahl: 3 }, kaputt: { zahl: 2 }, auch: { name: 'X', zahl: 'viel' } },
    });
    expect(geladen.vorrat).toEqual({ ei: { vorhanden: true }, feta: { vorhanden: true, gekauftAm: HEUTE } });
    expect(geladen.rezeptstatus).toEqual({ a: { magIchNicht: true }, c: { zuletztGekocht: HEUTE } });
    // Alte Zähler (nach Namen) werden Texteinträge (Datenstand 3).
    expect(geladen.kaufzaehler).toEqual({ 'text:milch': { name: 'Milch', zahl: 3 } });
    expect(ausGespeichertem({ vorrat: [1, 2], kaufzaehler: [] })).toMatchObject({ vorrat: {}, kaufzaehler: {} });
  });
});

describe('Katalog bleibt für gespeicherte Daten stabil (docs/entscheidungen/0002-datenhaltung.md)', () => {
  it('ändert Kennung und Basiseinheit einer Zutat nur bewusst', () => {
    // Gespeicherte Haken, Vorrat und eigene Rezepte hängen an Kennung und Basiseinheit.
    // Wer hier etwas ändert, braucht eine Migration und aktualisiert dann diesen Stand.
    expect(Object.fromEntries(MITGELIEFERTE_ZUTATEN.map((z) => [z.id, z.basis_einheit]))).toMatchSnapshot();
  });

  it('lädt den Teststand vor Fassung 2 der Haken, ohne abzubrechen', () => {
    // Früher waren Haken Wahrheitswerte. Sie fallen weg, alles andere bleibt (Ausnahme vor der ersten Veröffentlichung).
    const geladen = ausGespeichertem({
      version: 1,
      einkaufAbgehakt: { feta: true, milch: 200 },
      plan: [{ id: 'p', datum: HEUTE, mahlzeit: 'Abendessen', notiz: 'Reste', portionen: 2, gekocht: false }],
    });
    expect(geladen.einkaufHaken).toEqual({ milch: { menge: 200, bis: expect.any(String) } });
    expect(geladen.plan).toHaveLength(1);
  });
});

describe('Platzhalter für Rezepte ohne Bild (S2-5)', () => {
  const ohneBild = { ...MITGELIEFERTE_REZEPTE[0], id: 'eigen-ohne-bild' };

  it('zeigt in der Liste den Schwerpunkt', async () => {
    await render(<Rezeptbild rezept={{ ...ohneBild, schwerpunkt: ['Keto'] }} art="klein" />);
    expect(screen.getByText('Keto', { includeHiddenElements: true })).toBeTruthy();
  });

  it('bleibt bei einem eigenen Rezept ohne Schwerpunkt nicht leer', async () => {
    await render(<Rezeptbild rezept={{ ...ohneBild, schwerpunkt: [] }} art="klein" />);
    expect(screen.toJSON()).toMatchObject({ children: expect.anything() });
    expect(JSON.stringify(screen.toJSON())).not.toContain('"children":null');
  });
});
