import { berechneListeMitHaken, freiePosten, planeAbschluss } from '@/lib/einkauf';
import { plusTage } from '@/lib/datum';
import { alsKarte, MITGELIEFERTE_ZUTATEN, type Rezept } from '@/lib/rezepte';
import { reduziere, STARTZUSTAND, type Planeintrag, type Zustand } from '@/lib/zustand';

/**
 * Durchgängiger Ablauf für die Regeln E4 und E5 (Blocker aus den Prüfungen von Codex und Gemini):
 * abhaken, Plan ändern, Zeitraum wechseln, abschließen. Gerechnet wird wie im Bildschirm.
 */
const katalog = alsKarte(MITGELIEFERTE_ZUTATEN);
const HEUTE = '2026-11-30';

function rezept(id: string, zutaten: Rezept['zutaten'], frei: string[] = []): Rezept {
  return {
    id,
    titel: `Rezept ${id}`,
    schwerpunkt: [],
    ernaehrung: [],
    tags: [],
    mahlzeit: 'Abendessen',
    minuten: 20,
    portionen: 2,
    zutaten,
    schritte: [{ text: 'Kochen.' }],
    ...(frei.length > 0 ? { freie_zutaten: frei } : {}),
  };
}

const eier = rezept('eier', [{ zutat_id: 'ei', menge: 3, einheit: 'Stück' }]);
const milch = rezept('milch', [{ zutat_id: 'milch', menge: 200, einheit: 'ml' }]);
const eigen = rezept('eigen-1', [], ['1 Becher Schmand', '1 Becher Schmand']);
const rezeptNach = alsKarte([eier, milch, eigen]);

function eintrag(id: string, rezeptId: string, tage = 0, portionen = 2): Planeintrag {
  return { id, datum: plusTage(HEUTE, tage), mahlzeit: 'Abendessen', rezeptId, portionen, gekocht: false };
}

function liste(z: Zustand, tage: number) {
  return berechneListeMitHaken(
    { plan: z.plan, rezeptNach, katalog, vorrat: z.vorrat, von: HEUTE, bis: plusTage(HEUTE, tage - 1) },
    z.einkaufAbgehakt,
    z.einkaufHakenBis
  );
}

/** Wie der Knopf „Einkauf abschließen“ im Bildschirm, im gewählten Zeitraum von 7 oder 14 Tagen. */
function schliesseAb(z: Zustand, tage = 7): Zustand {
  const abschluss = planeAbschluss({
    haken: z.einkaufAbgehakt,
    posten: liste(z, tage),
    plan: z.plan,
    rezeptNach,
    katalog,
  });
  return reduziere(z, { typ: 'einkaufAbschliessen', heute: HEUTE, ...abschluss });
}

function hake(z: Zustand, zutatId: string, tage = 7): Zustand {
  const posten = liste(z, tage).find((p) => p.zutat.id === zutatId);
  if (!posten) {
    throw new Error(`${zutatId} steht nicht auf der Liste`);
  }
  return reduziere(z, {
    typ: 'einkaufHaken',
    zutatId,
    aktiv: true,
    menge: posten.menge === null ? null : posten.menge + (posten.schonAbgehakt ?? 0),
    bis: plusTage(HEUTE, tage - 1),
  });
}

describe('Einkauf abschließen (E4, E5)', () => {
  it('lässt den offenen Rest stehen, wenn der Bedarf nach dem Abhaken gestiegen ist', () => {
    let z = reduziere(STARTZUSTAND, { typ: 'planHinzu', eintrag: eintrag('p1', 'eier') });
    z = hake(z, 'ei');
    // Drei Eier sind abgehakt, dann werden aus zwei Portionen drei: vier Eier.
    z = reduziere(z, { typ: 'planPortionen', id: 'p1', portionen: 3 });
    expect(liste(z, 7)[0]).toMatchObject({ menge: 2, abgehakt: false, schonAbgehakt: 3 });

    z = schliesseAb(z);
    // Eier gelten nicht als vorhanden, der Rest steht weiter auf der Liste.
    expect(z.vorrat.ei).toBeUndefined();
    expect(liste(z, 7)[0]).toMatchObject({ menge: 2, abgehakt: false, schonAbgehakt: 3 });

    // Erst wenn auch der Rest abgehakt ist, wandern die Eier in den Vorrat.
    z = hake(z, 'ei');
    z = schliesseAb(z);
    expect(z.vorrat.ei).toEqual({ vorhanden: true, gekauftAm: HEUTE });
    expect(z.einkaufAbgehakt).toEqual({});
    expect(liste(z, 7)).toEqual([]);
  });

  it('bucht einen abgehakten Posten auch dann, wenn er im gewählten Zeitraum nicht sichtbar ist', () => {
    let z = reduziere(STARTZUSTAND, { typ: 'planHinzu', eintrag: eintrag('p1', 'eier') });
    z = reduziere(z, { typ: 'planHinzu', eintrag: eintrag('p2', 'milch', 10) });
    // Milch wird in der Ansicht für 14 Tage abgehakt, abgeschlossen wird in der Ansicht für 7 Tage.
    z = hake(z, 'milch', 14);
    z = hake(z, 'ei', 7);
    // Die Milch wurde in der 14-Tage-Ansicht abgehakt. Sie steht deshalb auch in der 7-Tage-Ansicht, als abgehakt.
    expect(liste(z, 7).map((p) => `${p.zutat.id}:${p.abgehakt}`).sort()).toEqual(['ei:true', 'milch:true']);

    z = schliesseAb(z);
    expect(z.vorrat.milch).toEqual({ vorhanden: true, gekauftAm: HEUTE });
    expect(z.vorrat.ei).toEqual({ vorhanden: true, gekauftAm: HEUTE });
    expect(liste(z, 14)).toEqual([]);
  });

  it('bucht nichts, was nicht abgehakt war', () => {
    let z = reduziere(STARTZUSTAND, { typ: 'planHinzu', eintrag: eintrag('p1', 'eier') });
    z = reduziere(z, { typ: 'planHinzu', eintrag: eintrag('p2', 'milch') });
    z = hake(z, 'ei');
    z = schliesseAb(z);
    expect(z.vorrat.milch).toBeUndefined();
    expect(liste(z, 7).map((p) => p.zutat.id)).toEqual(['milch']);
  });

  it('behält einen Haken, dessen Zutat es im Katalog gerade nicht gibt, und bucht ihn nicht', () => {
    let z = reduziere(STARTZUSTAND, { typ: 'einkaufHaken', zutatId: 'gibt-es-nicht', aktiv: true, menge: 1 });
    z = schliesseAb(z);
    expect(z.vorrat).toEqual({});
    expect(z.einkaufAbgehakt).toEqual({ 'gibt-es-nicht': 1 });
  });

  it('hält zwei gleichlautende freie Zeilen getrennt', () => {
    let z = reduziere(STARTZUSTAND, { typ: 'planHinzu', eintrag: eintrag('p1', 'eigen-1') });
    const frei = () => freiePosten({ plan: z.plan, rezeptNach, von: HEUTE, bis: plusTage(HEUTE, 6) });
    expect(frei().map((f) => f.schluessel)).toEqual(['frei:p1:0:1 Becher Schmand', 'frei:p1:1:1 Becher Schmand']);

    z = reduziere(z, { typ: 'einkaufHaken', zutatId: frei()[0].schluessel, aktiv: true, menge: null });
    z = schliesseAb(z);
    expect(frei().map((f) => f.schluessel)).toEqual(['frei:p1:1:1 Becher Schmand']);
  });
});
