import { berechneEinkaufsliste, haeufigGekauft, mitHaken as verbinde, nachAbteilung, type Posten } from '@/lib/einkauf';
import type { Zutat } from '@/lib/katalog';
import { alsKarte, MITGELIEFERTE_REZEPTE, MITGELIEFERTE_ZUTATEN, type Rezept } from '@/lib/rezepte';
import { aufgebrauchtVorschlag, baldAufbrauchen, istVorhanden, vorwarnTage } from '@/lib/vorrat';
import { plusTage } from '@/lib/datum';
import { reduziere, STARTZUSTAND, type Planeintrag, type Zustand } from '@/lib/zustand';

const katalog = alsKarte(MITGELIEFERTE_ZUTATEN);
const HEUTE = '2026-11-30';

function rezept(id: string, zutaten: Rezept['zutaten'], portionen = 2): Rezept {
  return {
    id,
    titel: `Rezept ${id}`,
    schwerpunkt: [],
    ernaehrung: [],
    tags: [],
    mahlzeit: 'Abendessen',
    minuten: 20,
    portionen,
    zutaten,
    schritte: [{ text: 'Kochen.' }],
  };
}

const a = rezept('a', [
  { zutat_id: 'butter', menge: 1, einheit: 'EL' },
  { zutat_id: 'lachsfilet', menge: 300, einheit: 'g' },
  { zutat_id: 'ei', menge: 3, einheit: 'Stück' },
  { zutat_id: 'salz', menge: 1, einheit: 'Prise' },
]);
const b = rezept('b', [
  { zutat_id: 'butter', menge: 30, einheit: 'g' },
  { zutat_id: 'ei', menge: 1, einheit: 'Stück' },
  { zutat_id: 'brokkoli', menge: 400, einheit: 'g' },
]);
const rezeptNach = alsKarte([a, b]);

function geplant(id: string, rezeptId: string, teile: Partial<Planeintrag> = {}): Planeintrag {
  return { id, datum: HEUTE, mahlzeit: 'Abendessen', rezeptId, portionen: 2, gekocht: false, ...teile };
}

function liste(plan: Planeintrag[], vorrat: Zustand['vorrat'] = {}, mitVorhandenen = false) {
  return berechneEinkaufsliste({
    plan,
    rezeptNach,
    katalog,
    vorrat,
    von: HEUTE,
    bis: '2026-12-06',
    mitVorhandenen,
  });
}

/** Verbindet jeden Posten mit seinem Haken. Haken als Zutat → Menge, alle bis zum Ende der Woche. */
function mitHaken(posten: readonly Posten[], haken: Record<string, number | null>) {
  return posten.map((p) =>
    verbinde(p, p.zutat.id in haken ? { menge: haken[p.zutat.id], bis: '2026-12-06' } : undefined, '2026-12-06')
  );
}

const menge = (posten: ReturnType<typeof liste>, id: string) => posten.find((p) => p.zutat.id === id)?.menge;

describe('Einkaufsliste berechnen (S4-1)', () => {
  it('zählt gleiche Zutaten in der Basiseinheit zusammen', () => {
    const posten = liste([geplant('1', 'a'), geplant('2', 'b')], { butter: { vorhanden: false } });
    expect(menge(posten, 'butter')).toBe(14 + 30);
    expect(menge(posten, 'ei')).toBe(4);
    expect(posten.find((p) => p.zutat.id === 'butter')?.rezepte).toEqual(['Rezept a', 'Rezept b']);
  });

  it('rechnet auf die Personenzahl des Planeintrags um und rundet Stück auf', () => {
    const posten = liste([geplant('1', 'a', { portionen: 3 })]);
    expect(menge(posten, 'lachsfilet')).toBe(450);
    expect(menge(posten, 'ei')).toBe(5);
  });

  it('sortiert nach Abteilung und dann nach Name', () => {
    const posten = liste([geplant('1', 'a'), geplant('2', 'b')]);
    expect(posten.map((p) => p.zutat.abteilung)).toEqual(['Gemüse', 'Kühlregal', 'Fisch']);
    expect(nachAbteilung(posten).map((g) => g.abteilung)).toEqual(['Gemüse', 'Kühlregal', 'Fisch']);
  });

  it('beachtet nur den Zeitraum und keine gekochten Gerichte oder Notizen', () => {
    const posten = liste([
      geplant('1', 'a', { datum: '2026-11-29' }),
      geplant('2', 'a', { datum: '2026-12-07' }),
      geplant('3', 'a', { gekocht: true }),
      { id: '4', datum: HEUTE, mahlzeit: 'Abendessen', notiz: 'Reste', portionen: 2, gekocht: false },
    ]);
    expect(posten).toEqual([]);
  });

  it('übersteht Planeinträge, deren Rezept es nicht mehr gibt (S8-2)', () => {
    expect(liste([geplant('1', 'gibt-es-nicht')])).toEqual([]);
  });
});

describe('Vorrat und Einkaufsliste (S4-3)', () => {
  it('lässt weg, was „immer im Haus“ ist, solange der Nutzer nichts anderes sagt', () => {
    const posten = liste([geplant('1', 'a')]);
    expect(posten.map((p) => p.zutat.id)).not.toContain('butter');
    expect(posten.map((p) => p.zutat.id)).not.toContain('salz');
    expect(liste([geplant('1', 'a')], { butter: { vorhanden: false } }).map((p) => p.zutat.id)).toContain('butter');
  });

  it('lässt im Vorrat markierte Zutaten weg', () => {
    const posten = liste([geplant('1', 'a')], { lachsfilet: { vorhanden: true } });
    expect(posten.map((p) => p.zutat.id)).toEqual(['ei']);
  });

  it('zeigt für den Vorratscheck auch Vorhandenes und führt eine reine Prise ohne Menge', () => {
    const posten = liste([geplant('1', 'a')], { lachsfilet: { vorhanden: true } }, true);
    expect(posten.map((p) => p.zutat.id)).toEqual(expect.arrayContaining(['lachsfilet', 'salz', 'butter']));
    expect(menge(posten, 'salz')).toBeNull();
  });

  it('kennt die meistgekauften Einträge und lässt aus, was schon auf der Liste steht', () => {
    const zaehler = {
      'text:milch': { name: 'Milch', zahl: 5 },
      'zutat:ei': { zahl: 9 },
      'text:brot': { name: 'Brot', zahl: 2 },
    };
    expect(haeufigGekauft(zaehler, katalog, ['milch'])).toEqual(['Eier', 'Brot']);
  });
});

describe('Haken und Einträge von Hand (S4-2)', () => {
  it('behält Haken und eigene Einträge, wenn sich der Plan ändert', () => {
    let z = reduziere(STARTZUSTAND, { typ: 'planHinzu', eintrag: geplant('1', 'a') });
    z = reduziere(z, { typ: 'einkaufHaken', zutatId: 'ei', aktiv: true, menge: 3, einheit: 'Stück', bis: HEUTE });
    z = reduziere(z, { typ: 'einkaufHandHinzu', id: 'h1', text: 'Spülmittel' });
    z = reduziere(z, { typ: 'einkaufHandHaken', id: 'h1', aktiv: true });
    z = reduziere(z, { typ: 'planHinzu', eintrag: geplant('2', 'b') });
    z = reduziere(z, { typ: 'planEntfernen', id: '1' });
    expect(z.einkaufHaken).toEqual({ ei: { menge: 3, einheit: 'Stück', bis: HEUTE } });
    expect(z.einkaufHand).toEqual([{ id: 'h1', text: 'Spülmittel', abgehakt: true }]);
  });

  it('öffnet einen abgehakten Posten wieder mit der Differenz, wenn der Bedarf steigt (E4)', () => {
    const vorher = liste([geplant('1', 'a')]);
    const haken = { ei: menge(vorher, 'ei') as number, lachsfilet: 300 };
    expect(mitHaken(vorher, haken).find((p) => p.zutat.id === 'ei')).toMatchObject({ abgehakt: true, menge: 3 });

    const nachher = mitHaken(liste([geplant('1', 'a'), geplant('2', 'b')]), haken);
    expect(nachher.find((p) => p.zutat.id === 'ei')).toMatchObject({ abgehakt: false, menge: 1, schonAbgehakt: 3 });
    expect(nachher.find((p) => p.zutat.id === 'lachsfilet')).toMatchObject({ abgehakt: true, menge: 300 });
    expect(nachher.find((p) => p.zutat.id === 'brokkoli')).toMatchObject({ abgehakt: false, menge: 400 });
  });

  it('lässt den Haken stehen, wenn der Bedarf sinkt, und kennt Posten ohne Menge', () => {
    const posten = liste([geplant('1', 'a', { portionen: 1 })], { salz: { vorhanden: false } });
    const mit = mitHaken(posten, { lachsfilet: 300, salz: null });
    expect(mit.find((p) => p.zutat.id === 'lachsfilet')).toMatchObject({ abgehakt: true, menge: 150 });
    expect(mit.find((p) => p.zutat.id === 'salz')).toMatchObject({ abgehakt: true, menge: null });
  });

  it('zählt je Kochvorgang gerundete Mengen zusammen: dreimal ein Viertel Ei sind drei Eier (M3, E2)', () => {
    const viertel = rezept('v', [{ zutat_id: 'ei', menge: 1, einheit: 'Stück' }], 4);
    const zwiebeln = rezept('z', [{ zutat_id: 'zwiebel', menge: 1, einheit: 'Stück' }], 4);
    const posten = berechneEinkaufsliste({
      plan: ['1', '2', '3'].flatMap((n) => [
        geplant(`v${n}`, 'v', { portionen: 1 }),
        geplant(`z${n}`, 'z', { portionen: 1 }),
      ]),
      rezeptNach: alsKarte([viertel, zwiebeln]),
      katalog,
      vorrat: { zwiebel: { vorhanden: false } },
      von: HEUTE,
      bis: HEUTE,
    });
    expect(menge(posten, 'ei')).toBe(3);
    // Dreimal eine halbe Zwiebel sind anderthalb, gekauft werden zwei ganze.
    expect(menge(posten, 'zwiebel')).toBe(2);
  });

  it('nimmt keinen leeren und keinen doppelten offenen Eintrag an', () => {
    let z = reduziere(STARTZUSTAND, { typ: 'einkaufHandHinzu', id: 'h1', text: '  ' });
    z = reduziere(z, { typ: 'einkaufHandHinzu', id: 'h2', text: 'Milch' });
    z = reduziere(z, { typ: 'einkaufHandHinzu', id: 'h3', text: 'milch' });
    expect(z.einkaufHand.map((e) => e.id)).toEqual(['h2']);
  });

  it('bucht beim Abschließen Gekauftes in den Vorrat und zählt für „Häufig gekauft“', () => {
    let z = reduziere(STARTZUSTAND, { typ: 'planHinzu', eintrag: geplant('1', 'a') });
    z = reduziere(z, { typ: 'einkaufHaken', zutatId: 'ei', aktiv: true, menge: 3, einheit: 'Stück', bis: HEUTE });
    z = reduziere(z, { typ: 'einkaufHandHinzu', id: 'h1', text: 'Spülmittel' });
    z = reduziere(z, { typ: 'einkaufHandHinzu', id: 'h2', text: 'Brot' });
    z = reduziere(z, { typ: 'einkaufHandHaken', id: 'h1', aktiv: true });
    z = reduziere(z, { typ: 'einkaufAbschliessen', heute: HEUTE, bis: HEUTE, kaufdatum: HEUTE, rezeptNach, katalog });
    expect(z.vorrat.ei).toEqual({ vorhanden: true, gekauftAm: HEUTE });
    expect(z.einkaufHaken).toEqual({});
    expect(z.einkaufHand.map((e) => e.text)).toEqual(['Brot']);
    // Katalogzutaten zählen über ihre Kennung, ohne Katalogtext in den Nutzerdaten.
    expect(z.kaufzaehler).toEqual({ 'zutat:ei': { zahl: 1 }, 'text:spülmittel': { name: 'Spülmittel', zahl: 1 } });
  });
});

describe('Nach dem Kochen und Haltbarkeit (S4-4)', () => {
  const lachs = katalog.get('lachsfilet') as Zutat;

  it('wählt frische Zutaten vor, nicht die mit „immer im Haus“', () => {
    const vorschlag = aufgebrauchtVorschlag(a, katalog);
    expect(vorschlag.filter((v) => v.vorgewaehlt).map((v) => v.zutat.id)).toEqual(['lachsfilet', 'ei']);
    expect(vorschlag.map((v) => v.zutat.id)).toEqual(['butter', 'lachsfilet', 'ei', 'salz']);
  });

  it('bucht bestätigte Zutaten aus und merkt sich das Kochdatum', () => {
    let z = reduziere(STARTZUSTAND, { typ: 'planHinzu', eintrag: geplant('1', 'a') });
    z = reduziere(z, { typ: 'vorratSetzen', zutatId: 'lachsfilet', vorhanden: true, heute: HEUTE });
    z = reduziere(z, { typ: 'gekocht', planId: '1', heute: HEUTE, aufgebraucht: ['lachsfilet'] });
    expect(z.plan[0].gekocht).toBe(true);
    expect(z.vorrat.lachsfilet).toEqual({ vorhanden: false });
    expect(z.rezeptstatus.a.zuletztGekocht).toBe(HEUTE);
    expect(istVorhanden(lachs, z.vorrat)).toBe(false);
  });

  it('warnt zwei Tage vorher und trennt „bald“ von „abgelaufen“ (V3)', () => {
    const ei = katalog.get('ei') as Zutat;
    const tage = ei.haltbarkeit_tage as number;
    expect(tage).toBeGreaterThan(3);
    const vorrat = { ei: { vorhanden: true, gekauftAm: HEUTE } };
    const am = (abstand: number) => baldAufbrauchen(vorrat, katalog, plusTage(HEUTE, abstand));
    expect(am(tage - 3)).toEqual([]);
    expect(am(tage - 2)).toMatchObject([{ resttage: 2, status: 'bald' }]);
    expect(am(tage)).toMatchObject([{ resttage: 0, status: 'bald' }]);
    expect(am(tage + 1)).toMatchObject([{ resttage: -1, status: 'abgelaufen' }]);
    expect(vorwarnTage(3)).toBe(1);
    expect(vorwarnTage(4)).toBe(2);
  });

  it('meldet bei kurzer Haltbarkeit ab dem Tag vor Ablauf', () => {
    const tage = lachs.haltbarkeit_tage as number;
    const vorrat = { lachsfilet: { vorhanden: true, gekauftAm: '2026-11-20' } };
    const frueh = baldAufbrauchen(vorrat, katalog, '2026-11-20');
    expect(frueh.length).toBe(tage <= 1 ? 1 : 0);
    const spaet = baldAufbrauchen(vorrat, katalog, '2026-11-28');
    expect(spaet.map((e) => e.zutat.id)).toEqual(['lachsfilet']);
    expect(spaet[0].resttage).toBe(tage - 8);
  });

  it('meldet nichts ohne Kaufdatum, bei unbegrenzter Haltbarkeit oder wenn aufgebraucht', () => {
    expect(
      baldAufbrauchen(
        {
          lachsfilet: { vorhanden: true },
          salz: { vorhanden: true, gekauftAm: '2020-01-01' },
          ei: { vorhanden: false, gekauftAm: '2020-01-01' },
        },
        katalog,
        HEUTE
      )
    ).toEqual([]);
  });

  it('rechnet mit allen mitgelieferten Rezepten, ohne zu scheitern', () => {
    const plan = MITGELIEFERTE_REZEPTE.map((r, i) => geplant(String(i), r.id, { portionen: 3 }));
    const posten = berechneEinkaufsliste({
      plan,
      rezeptNach: alsKarte(MITGELIEFERTE_REZEPTE),
      katalog,
      vorrat: {},
      von: HEUTE,
      bis: HEUTE,
    });
    expect(posten.length).toBeGreaterThan(40);
    expect(posten.every((p) => p.menge === null || p.menge > 0)).toBe(true);
  });
});
