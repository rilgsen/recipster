import { de } from '@/i18n/de';
import { plusTage, wochentagKurz } from '@/lib/datum';
import { berechneEinkaufsliste } from '@/lib/einkauf';
import { filtereRezepte } from '@/lib/filter';
import { inBasiseinheit, type Zutat } from '@/lib/katalog';
import { formatiereMenge, mengeImRezept, portionsfaktor } from '@/lib/mengen';
import { alsKarte, MITGELIEFERTE_REZEPTE, MITGELIEFERTE_ZUTATEN, type Rezept } from '@/lib/rezepte';

/** Befunde aus den Prüfungen von Codex und Gemini vom 28.11.2026 (Pull Requests 3 bis 13). */
const katalog = alsKarte(MITGELIEFERTE_ZUTATEN);
const rezeptNach = alsKarte(MITGELIEFERTE_REZEPTE);
const HEUTE = '2026-11-28';

describe('Rezept und Einkauf rechnen mit derselben Löffelmenge (M1, E2)', () => {
  it('zeigt für eine Portion Zucchini-Nudeln ¼ TL Chili und kauft genau dafür ein', () => {
    const rezept = rezeptNach.get('zucchini-nudeln-garnelen') as Rezept;
    const zeile = rezept.zutaten.find((z) => z.zutat_id === 'chiliflocken')!;
    const chili = katalog.get('chiliflocken') as Zutat;
    const faktor = portionsfaktor(1, rezept.portionen);
    const menge = mengeImRezept(chili, zeile, faktor);
    expect(formatiereMenge(chili, menge, zeile.einheit)).toBe('¼ TL');

    const liste = berechneEinkaufsliste({
      plan: [{ id: 'p', datum: HEUTE, mahlzeit: 'Abendessen', rezeptId: rezept.id, portionen: 1, gekocht: false }],
      rezeptNach,
      katalog,
      vorrat: {},
      von: HEUTE,
      bis: HEUTE,
      mitVorhandenen: true,
    });
    const posten = liste.find((p) => p.zutat.id === 'chiliflocken')!;
    expect(posten.menge).toBeCloseTo(inBasiseinheit(chili, 0.25, 'TL')!.menge, 9);
  });

  it('rechnet für jede Löffelzeile jedes Rezepts bei 1 bis 12 Personen mit der angezeigten Menge und zeigt nie 0', () => {
    for (const rezept of MITGELIEFERTE_REZEPTE) {
      for (const zeile of rezept.zutaten) {
        if (zeile.einheit !== 'EL' && zeile.einheit !== 'TL') {
          continue;
        }
        const zutat = katalog.get(zeile.zutat_id) as Zutat;
        for (let personen = 1; personen <= 12; personen += 1) {
          const menge = mengeImRezept(zutat, zeile, portionsfaktor(personen, rezept.portionen));
          expect(menge * 4).toBeCloseTo(Math.round(menge * 4), 9);
          expect(menge).toBeGreaterThanOrEqual(0.25);
          expect(formatiereMenge(zutat, menge, zeile.einheit)).not.toMatch(/^0 /);
        }
      }
    }
  });
});

describe('Haltbarkeitstext (V3)', () => {
  it('nennt +2, +1, 0 und −1 Tage richtig', () => {
    expect(de.vorrat.rest(2)).toBe('noch 2 Tage');
    expect(de.vorrat.rest(1)).toBe('noch 1 Tag');
    expect(de.vorrat.rest(0)).toBe('Haltbarkeit läuft heute ab');
    expect(de.vorrat.rest(-1)).toBe('seit 1 Tag über der Haltbarkeit');
    expect(de.vorrat.rest(-3)).toBe('seit 3 Tagen über der Haltbarkeit');
    for (let tage = -5; tage <= 5; tage += 1) {
      expect(de.vorrat.rest(tage)).not.toMatch(/-/);
    }
  });
});

describe('Wochentag im Kürzel (S3-1)', () => {
  it('zeigt für morgen den Wochentag, nicht „Mo“ für „Morgen“', () => {
    // Der 28.11.2026 ist ein Samstag.
    expect(wochentagKurz(HEUTE)).toBe('Sa');
    expect(wochentagKurz(plusTage(HEUTE, 1))).toBe('So');
    expect(wochentagKurz(plusTage(HEUTE, 2))).toBe('Mo');
  });
});

describe('Suche (S2-2)', () => {
  const titel = (text: string) => filtereRezepte(MITGELIEFERTE_REZEPTE, { suchtext: text }, katalog).map((r) => r.id);

  it('findet Zutaten auch in der Mehrzahl', () => {
    expect(titel('Eier')).toEqual(titel('Ei').filter((id) => titel('Eier').includes(id)));
    expect(titel('Eier')).toContain('omelett-spinat-feta');
    expect(titel('Zwiebeln').length).toBeGreaterThan(0);
    expect(titel('Karotten').length).toBeGreaterThan(0);
  });

  it('findet freie Zeilen eigener Rezepte', () => {
    const eigen: Rezept = {
      id: 'eigen-1',
      titel: 'Omas Auflauf',
      schwerpunkt: [],
      ernaehrung: [],
      tags: [],
      mahlzeit: 'Abendessen',
      minuten: 30,
      portionen: 2,
      zutaten: [],
      schritte: [],
      freie_zutaten: ['1 Becher Schmand'],
    };
    expect(filtereRezepte([eigen], { suchtext: 'schmand' }, katalog)).toEqual([eigen]);
  });
});
