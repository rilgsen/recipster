import { plusTage } from '@/lib/datum';
import {
  berechneEinkaufsliste,
  einkaufsstand,
  freieZeilenIds,
  haeufigGekauft,
  listenmenge,
  type Haken,
} from '@/lib/einkauf';
import { freieZeilenNachAenderung } from '@/lib/einkaufszustand';
import { alsKarte, MITGELIEFERTE_ZUTATEN, type Rezept } from '@/lib/rezepte';
import { ausGespeichertem, reduziere, STARTZUSTAND, type Planeintrag, type Zustand } from '@/lib/zustand';

/**
 * Regeltests zum Einkaufsmodell (Spec Abschnitt 2 und Regeln E1 bis E7, V1).
 * Die Fälle am gerenderten Bildschirm stehen in einkauf-modell.test.tsx.
 */
const katalog = alsKarte(MITGELIEFERTE_ZUTATEN);
const HEUTE = '2026-11-30';
const WOCHE = plusTage(HEUTE, 6);

function rezept(id: string, zutaten: Rezept['zutaten'], portionen = 1, frei?: string[], ids?: string[]): Rezept {
  return {
    id,
    titel: `Rezept ${id}`,
    schwerpunkt: [],
    ernaehrung: [],
    tags: [],
    mahlzeit: 'Abendessen',
    minuten: 10,
    portionen,
    zutaten,
    schritte: [{ text: 'Kochen.' }],
    ...(frei ? { freie_zutaten: frei } : {}),
    ...(ids ? { freie_ids: ids } : {}),
  } as Rezept;
}

function geplant(id: string, rezeptId: string, tage = 0, portionen = 1, teile: Partial<Planeintrag> = {}): Planeintrag {
  return { id, datum: plusTage(HEUTE, tage), mahlzeit: 'Abendessen', rezeptId, portionen, gekocht: false, ...teile };
}

function abschluss(z: Zustand, rezeptNach: ReadonlyMap<string, Rezept>, bis = WOCHE, kaufdatum = HEUTE) {
  return reduziere(z, { typ: 'einkaufAbschliessen', heute: HEUTE, bis, kaufdatum, rezeptNach, katalog });
}

describe('Rechenbasis der Liste (E2, E4)', () => {
  it('summiert g und ml ungerundet und rundet erst die Summe: 2 × 62,5 g sind 125 g', () => {
    const mozzarella = rezept('m', [{ zutat_id: 'mozzarella', menge: 125, einheit: 'g' }], 2);
    const posten = berechneEinkaufsliste({
      plan: [geplant('1', 'm'), geplant('2', 'm', 1)],
      rezeptNach: alsKarte([mozzarella]),
      katalog,
      vorrat: {},
      von: HEUTE,
      bis: WOCHE,
    });
    expect(posten[0].menge).toBe(125);
  });

  it('rundet nach M1: ab 10 auf ganze Zahl, darunter auf eine Nachkommastelle, Stück immer auf', () => {
    expect(listenmenge(62.5, 'g')).toBe(63);
    expect(listenmenge(62.4, 'g')).toBe(62);
    expect(listenmenge(9.94, 'ml')).toBe(9.9);
    expect(listenmenge(0.04, 'g')).toBe(0.1);
    expect(listenmenge(2.5, 'Stück')).toBe(3);
    expect(listenmenge(3, 'Stück')).toBe(3);
    expect(listenmenge(0, 'g')).toBe(0);
  });

  it('merkt beim Abhaken die angezeigte Menge und öffnet einen Rest erst, wenn sie steigt', () => {
    const r = (menge: number) => rezept(`m${menge}`, [{ zutat_id: 'mozzarella', menge, einheit: 'g' }]);
    const rezeptNach = alsKarte([r(62.4), r(0.5), r(1)]);
    const stand = (plan: Planeintrag[], haken: Haken) =>
      einkaufsstand({ plan, rezeptNach, katalog, vorrat: {}, von: HEUTE, bis: WOCHE, haken }).posten[0];

    const vorher = stand([geplant('1', 'm62.4')], {});
    expect(vorher).toMatchObject({ menge: 62, bedarf: 62 });
    const haken = { mozzarella: { menge: vorher.bedarf, einheit: 'g' as const, bis: WOCHE } };
    // 62,9 g werden als 63 g angezeigt: 1 g mehr als abgehakt.
    expect(stand([geplant('1', 'm62.4'), geplant('2', 'm0.5')], haken)).toMatchObject({
      abgehakt: false,
      menge: 1,
      schonAbgehakt: 62,
      bedarf: 63,
    });
    // Sinkt der Bedarf, bleibt der Haken.
    expect(stand([geplant('2', 'm1')], haken)).toMatchObject({ abgehakt: true, menge: 1 });
  });

  it('vergleicht keine Mengen über eine geänderte Basiseinheit hinweg', () => {
    const r = rezept('e', [{ zutat_id: 'ei', menge: 2, einheit: 'Stück' }]);
    const posten = einkaufsstand({
      plan: [geplant('1', 'e')],
      rezeptNach: alsKarte([r]),
      katalog,
      vorrat: {},
      von: HEUTE,
      bis: WOCHE,
      // Abgehakt, als Eier noch in Gramm geführt wurden: 100 g sagen nichts über 2 Stück.
      haken: { ei: { menge: 100, einheit: 'g', bis: WOCHE } },
    }).posten;
    expect(posten[0]).toMatchObject({ abgehakt: false, menge: 2, frueherAbgehakt: true });
    expect(posten[0].schonAbgehakt).toBeUndefined();
  });

  it('zeigt einen ohne Menge gemerkten Haken an, wenn die Zutat jetzt mit Menge gebraucht wird', () => {
    const r = rezept('e', [{ zutat_id: 'ei', menge: 2, einheit: 'Stück' }]);
    const posten = einkaufsstand({
      plan: [geplant('1', 'e')],
      rezeptNach: alsKarte([r]),
      katalog,
      vorrat: {},
      von: HEUTE,
      bis: WOCHE,
      haken: { ei: { menge: null, bis: WOCHE } },
    }).posten;
    expect(posten[0]).toMatchObject({ abgehakt: false, menge: 2, frueherAbgehakt: true });
  });

  it('rundet einen Rest ab 10 g auf, damit Haken und Rest zusammen den Bedarf decken', () => {
    const r = rezept('m', [{ zutat_id: 'mozzarella', menge: 25, einheit: 'g' }]);
    const posten = einkaufsstand({
      plan: [geplant('1', 'm')],
      rezeptNach: alsKarte([r]),
      katalog,
      vorrat: {},
      von: HEUTE,
      bis: WOCHE,
      // 9,5 g waren abgehakt, gebraucht werden 25 g: Rest 15,5 g, angezeigt als 16 g.
      haken: { mozzarella: { menge: 9.5, einheit: 'g', bis: WOCHE } },
    }).posten;
    expect(posten[0]).toMatchObject({ abgehakt: false, menge: 16, schonAbgehakt: 9.5, bedarf: 25 });
  });

  it('zeigt am Summenposten, wenn ein Rezept die Zutat zusätzlich ohne Menge braucht', () => {
    const rezeptNach = alsKarte([
      rezept('s1', [{ zutat_id: 'salz', menge: 2, einheit: 'g' }]),
      rezept('s2', [{ zutat_id: 'salz', menge: 0, einheit: 'nach Geschmack' }]),
    ]);
    const anfrage = { rezeptNach, katalog, vorrat: { salz: { vorhanden: false } }, von: HEUTE, bis: WOCHE };
    expect(berechneEinkaufsliste({ ...anfrage, plan: [geplant('1', 's1'), geplant('2', 's2')] })[0]).toMatchObject({
      menge: 2,
      auchOhneMenge: true,
    });
    // Nur ohne Menge: kein zusätzlicher Hinweis, der Posten heißt ohnehin „nach Bedarf“.
    expect(berechneEinkaufsliste({ ...anfrage, plan: [geplant('2', 's2')] })[0]).toMatchObject({
      menge: null,
      auchOhneMenge: false,
    });
  });
});

describe('Einkauf abschließen (E5)', () => {
  const eier = rezept('eier', [{ zutat_id: 'ei', menge: 2, einheit: 'Stück' }]);
  const milch = rezept('milch', [{ zutat_id: 'milch', menge: 200, einheit: 'ml' }]);
  const rezeptNach = alsKarte([eier, milch]);

  it('bucht bei doppelt ausgelöstem Abschluss nur einmal', () => {
    let z = reduziere(STARTZUSTAND, { typ: 'planHinzu', eintrag: geplant('1', 'eier') });
    z = reduziere(z, { typ: 'einkaufHaken', zutatId: 'ei', aktiv: true, menge: 2, einheit: 'Stück', bis: WOCHE });
    z = reduziere(z, { typ: 'einkaufHandHinzu', id: 'h1', text: 'Brot' });
    z = reduziere(z, { typ: 'einkaufHandHaken', id: 'h1', aktiv: true });
    const einmal = abschluss(z, rezeptNach);
    const zweimal = abschluss(einmal, rezeptNach);
    expect(zweimal).toBe(einmal);
    expect(zweimal.kaufzaehler).toEqual({ 'zutat:ei': { zahl: 1 }, 'text:brot': { name: 'Brot', zahl: 1 } });
  });

  it('setzt das Kaufdatum auf den Tag des Tippens, nicht auf den Tag, an dem die Liste gezeichnet wurde (E1)', () => {
    let z = reduziere(STARTZUSTAND, { typ: 'planHinzu', eintrag: geplant('1', 'eier') });
    z = reduziere(z, { typ: 'einkaufHaken', zutatId: 'ei', aktiv: true, menge: 2, einheit: 'Stück', bis: WOCHE });
    z = abschluss(z, rezeptNach, WOCHE, plusTage(HEUTE, 1));
    expect(z.vorrat.ei).toEqual({ vorhanden: true, gekauftAm: plusTage(HEUTE, 1) });
  });

  it('prüft unklaren Bedarf je Zutat bis zum Ende ihres eigenen Hakens', () => {
    const unklar = rezept('eigen-u', [{ zutat_id: 'ei', menge: 1, einheit: 'EL' }]);
    const nach = alsKarte([eier, milch, unklar]);
    let z: Zustand = { ...STARTZUSTAND, eigeneRezepte: [unklar] };
    z = reduziere(z, { typ: 'planHinzu', eintrag: geplant('1', 'eier') });
    z = reduziere(z, { typ: 'planHinzu', eintrag: geplant('2', 'eigen-u', 10) });
    z = reduziere(z, { typ: 'planHinzu', eintrag: geplant('3', 'milch', 12) });
    z = reduziere(z, { typ: 'einkaufHaken', zutatId: 'ei', aktiv: true, menge: 2, einheit: 'Stück', bis: WOCHE });
    z = reduziere(z, { typ: 'einkaufHaken', zutatId: 'milch', aktiv: true, menge: 200, einheit: 'ml', bis: plusTage(HEUTE, 13) });
    const stand = einkaufsstand({ plan: z.plan, rezeptNach: nach, katalog, vorrat: {}, von: HEUTE, bis: WOCHE, haken: z.einkaufHaken });
    expect(stand.abschluss.gekauft.sort()).toEqual(['ei', 'milch']);
    // Mit einem Haken bis Tag 13 wäre der Eierbedarf an Tag 10 unklar und hielte den Haken.
    z = reduziere(z, { typ: 'einkaufHaken', zutatId: 'ei', aktiv: true, menge: 2, einheit: 'Stück', bis: plusTage(HEUTE, 13) });
    const spaeter = einkaufsstand({ plan: z.plan, rezeptNach: nach, katalog, vorrat: {}, von: HEUTE, bis: WOCHE, haken: z.einkaufHaken });
    expect(spaeter.abschluss.behalten).toEqual([{ zutatId: 'ei', grund: 'unklar' }]);
    expect(spaeter.luecken.map((l) => l.zutatId)).toEqual(['ei']);
  });

  it('kürzt das Ende eines Hakens nie, wenn er in einer kürzeren Ansicht neu gesetzt wird', () => {
    let z = reduziere(STARTZUSTAND, { typ: 'einkaufHaken', zutatId: 'ei', aktiv: true, menge: 2, bis: plusTage(HEUTE, 13) });
    z = reduziere(z, { typ: 'einkaufHaken', zutatId: 'ei', aktiv: true, menge: 3, bis: WOCHE });
    expect(z.einkaufHaken.ei).toEqual({ menge: 3, bis: plusTage(HEUTE, 13) });
  });

  it('nimmt einen Haken weg, sobald die Zutat im Vorrat als vorhanden markiert wird (E3)', () => {
    let z = reduziere(STARTZUSTAND, { typ: 'einkaufHaken', zutatId: 'ei', aktiv: true, menge: 1, bis: WOCHE });
    z = reduziere(z, { typ: 'vorratSetzen', zutatId: 'ei', vorhanden: false });
    expect(z.einkaufHaken).toHaveProperty('ei');
    z = reduziere(z, { typ: 'vorratSetzen', zutatId: 'ei', vorhanden: true });
    expect(z.einkaufHaken).toEqual({});
    expect(z.vorrat.ei).toEqual({ vorhanden: true });
  });
});

describe('Keine unsichtbaren Haken (Zusage des Modells)', () => {
  const rezepte = [
    rezept('eier', [{ zutat_id: 'ei', menge: 2, einheit: 'Stück' }]),
    rezept('milch', [{ zutat_id: 'milch', menge: 200, einheit: 'ml' }]),
    rezept('salz', [{ zutat_id: 'salz', menge: 0, einheit: 'nach Geschmack' }]),
    rezept('unklar', [{ zutat_id: 'ei', menge: 1, einheit: 'EL' }]),
    rezept('frei', [], 1, ['1 Becher Schmand', '1 Becher Schmand']),
  ];
  const rezeptNach = alsKarte(rezepte);
  const zutaten = ['ei', 'milch', 'salz', 'gibt-es-nicht'];

  /** Ein kleiner, reproduzierbarer Zufallsgenerator, damit ein Fehlschlag sich nachstellen lässt. */
  function zufall(startwert: number) {
    let x = startwert;
    return (n: number) => {
      x = (x * 1103515245 + 12345) % 2147483648;
      return x % n;
    };
  }

  it('zeigt jeden gespeicherten Haken und bucht nur, was abgehakt zu sehen ist', () => {
    for (let lauf = 1; lauf <= 300; lauf += 1) {
      const z = zufall(lauf);
      const plan: Planeintrag[] = Array.from({ length: z(5) }, (_, i) =>
        geplant(`p${i}`, rezepte[z(rezepte.length)].id, z(16) - 1, 1 + z(3), {
          gekocht: z(5) === 0,
          ...(z(2) ? { freiAbgehakt: ['0:1 Becher Schmand'] } : {}),
        })
      );
      const haken: Record<string, Haken[string]> = {};
      const einheiten = [undefined, 'Stück', 'g', 'ml'] as const;
      for (const id of zutaten) {
        if (z(2)) {
          const einheit = einheiten[z(einheiten.length)];
          haken[id] = {
            menge: z(3) === 0 ? null : 1 + z(300),
            ...(einheit ? { einheit } : {}),
            bis: plusTage(HEUTE, z(16)),
          };
        }
      }
      const vorrat: Zustand['vorrat'] = z(3) === 0 ? { ei: { vorhanden: true } } : {};
      const bis = plusTage(HEUTE, z(2) ? 6 : 13);
      const stand = einkaufsstand({ plan, rezeptNach, katalog, vorrat, von: HEUTE, bis, haken });

      const anPosten = new Set(stand.posten.filter((p) => p.zutat.id in haken).map((p) => p.zutat.id));
      const ohne = new Set(stand.ohnePosten.map((h) => h.zutatId));
      for (const id of Object.keys(haken)) {
        // Jeder Haken steht genau an einer Stelle.
        expect([id, anPosten.has(id) !== ohne.has(id)]).toEqual([id, true]);
      }
      const sichtbarAbgehakt = new Set([
        ...stand.posten.filter((p) => p.abgehakt).map((p) => p.zutat.id),
        ...stand.ohnePosten.map((h) => h.zutatId),
      ]);
      for (const id of stand.abschluss.gekauft) {
        expect(sichtbarAbgehakt.has(id)).toBe(true);
      }
      // Umgekehrt: Was abgehakt zu sehen ist, wird gebucht, außer ein unklarer Bedarf hält es zurück.
      const grundBehalten = new Map(stand.abschluss.behalten.map((b) => [b.zutatId, b.grund]));
      for (const p of stand.posten.filter((x) => x.abgehakt)) {
        expect([p.zutat.id, stand.abschluss.gekauft.includes(p.zutat.id) || grundBehalten.get(p.zutat.id) === 'unklar']).toEqual([
          p.zutat.id,
          true,
        ]);
      }
      for (const h of stand.ohnePosten) {
        expect([h.zutatId, stand.abschluss.gekauft.includes(h.zutatId)]).toEqual([h.zutatId, h.grund === 'nichtGebraucht']);
      }
      // Ein Posten mit Haken, der nicht abgehakt ist, sagt das: Rest oder „war schon abgehakt“.
      for (const p of stand.posten.filter((x) => x.zutat.id in haken && !x.abgehakt)) {
        expect([p.zutat.id, p.schonAbgehakt !== undefined || p.frueherAbgehakt === true]).toEqual([p.zutat.id, true]);
      }
      // Jeder Haken wird entweder gebucht oder bleibt mit Grund stehen.
      expect([...stand.abschluss.gekauft, ...stand.abschluss.behalten.map((b) => b.zutatId)].sort()).toEqual(
        Object.keys(haken).sort()
      );
      // Jede abgehakte freie Zeile eines offenen Planeintrags steht auf der Liste.
      for (const e of plan.filter((x) => !x.gekocht && x.rezeptId === 'frei' && x.freiAbgehakt)) {
        expect(stand.frei.some((f) => f.planId === e.id && f.abgehakt)).toBe(true);
      }
    }
  });
});

/**
 * Diese Tests prüfen die Regel im Reducer mit Kennungen, wie sie der Editor aus dem Bereich Import und
 * Editor (Pull Request 16) speichert. Auf diesem Branch allein kommen die Kennungen beim Speichern noch
 * nicht durch; E7 wirkt in der App erst, wenn beide Pull Requests zusammengeführt sind.
 */
describe('Freie Zeilen behalten ihren Stand über Bearbeitungen (E7, Regel mit gespeicherten Kennungen)', () => {
  const alt = rezept('eigen-a', [], 1, ['1 Becher Schmand', '1 Becher Schmand', 'Käse'], ['a', 'b', 'c']);
  const plan = [geplant('p1', 'eigen-a', 0, 1, { freiErledigt: ['a'], freiAbgehakt: ['c'] })];

  it('lässt die zweite von zwei gleichen Zeilen offen, wenn die eingekaufte erste gelöscht wird', () => {
    const neu = rezept('eigen-a', [], 1, ['1 Becher Schmand', 'Käse'], ['b', 'c']);
    expect(freieZeilenNachAenderung(plan, 'eigen-a', alt, neu)[0]).toMatchObject({ freiAbgehakt: ['c'] });
    expect(freieZeilenNachAenderung(plan, 'eigen-a', alt, neu)[0].freiErledigt).toBeUndefined();
  });

  it('behält den Stand einer Zeile, die nur an eine andere Stelle rückt', () => {
    const neu = rezept('eigen-a', [], 1, ['Käse', '1 Becher Schmand', '1 Becher Schmand'], ['c', 'a', 'b']);
    expect(freieZeilenNachAenderung(plan, 'eigen-a', alt, neu)[0]).toMatchObject({ freiErledigt: ['a'], freiAbgehakt: ['c'] });
  });

  it('setzt den Stand zurück, wenn sich der Text einer Zeile ändert', () => {
    const neu = rezept('eigen-a', [], 1, ['2 Becher Schmand', '1 Becher Schmand', 'Käse'], ['a', 'b', 'c']);
    expect(freieZeilenNachAenderung(plan, 'eigen-a', alt, neu)[0].freiErledigt).toBeUndefined();
  });

  it('entfernt beim Löschen des Rezepts die freien Haken, der Planeintrag bleibt', () => {
    let z: Zustand = { ...STARTZUSTAND, eigeneRezepte: [{ ...alt, id: 'eigen-a' }], plan };
    z = reduziere(z, { typ: 'eigenesRezeptLoeschen', id: 'eigen-a' });
    expect(z.plan).toHaveLength(1);
    expect(z.plan[0].freiAbgehakt).toBeUndefined();
    expect(z.plan[0].freiErledigt).toBeUndefined();
  });

  it('nimmt beim Entfernen eines Planeintrags dessen freie Haken mit, ein anderer Eintrag desselben Rezepts bleibt offen', () => {
    let z: Zustand = { ...STARTZUSTAND, eigeneRezepte: [alt], plan: [...plan, geplant('p2', 'eigen-a', 1)] };
    z = reduziere(z, { typ: 'planEntfernen', id: 'p1' });
    const stand = einkaufsstand({
      plan: z.plan,
      rezeptNach: alsKarte([alt]),
      katalog,
      vorrat: {},
      von: HEUTE,
      bis: WOCHE,
      haken: {},
    });
    expect(stand.frei.map((f) => [f.planId, f.abgehakt])).toEqual([
      ['p2', false],
      ['p2', false],
      ['p2', false],
    ]);
    expect(stand.abschliessbar).toBe(false);
  });

  it('vergibt ohne gespeicherte Kennungen „Stelle:Text“, das Format älterer Stände', () => {
    expect(freieZeilenIds({ freie_zutaten: ['Käse', 'Käse'] })).toEqual(['0:Käse', '1:Käse']);
    expect(freieZeilenIds({ freie_zutaten: ['a', '0:a'], freie_ids: ['x'] })).toEqual(['0:a', '1:0:a']);
  });
});

describe('Häufig gekauft (E6)', () => {
  it('zeigt höchstens acht Einträge, die meistgekauften zuerst', () => {
    const zaehler = Object.fromEntries(
      Array.from({ length: 10 }, (_, i) => [`text:ding ${i}`, { name: `Ding ${i}`, zahl: i + 1 }])
    );
    expect(haeufigGekauft(zaehler, katalog, [])).toEqual(
      ['Ding 9', 'Ding 8', 'Ding 7', 'Ding 6', 'Ding 5', 'Ding 4', 'Ding 3', 'Ding 2']
    );
  });

  it('zählt Katalogkäufe und gleichnamige Einträge von Hand zusammen und erkennt Einzahl und Mehrzahl', () => {
    const zaehler = { 'zutat:ei': { zahl: 2 }, 'text:eier': { name: 'Eier', zahl: 2 }, 'text:brot': { name: 'Brot', zahl: 3 } };
    expect(haeufigGekauft(zaehler, katalog, [])).toEqual(['Eier', 'Brot']);
    expect(haeufigGekauft(zaehler, katalog, ['Ei'])).toEqual(['Brot']);
    expect(haeufigGekauft(zaehler, katalog, ['eier'])).toEqual(['Brot']);
  });

  it('übergeht Katalogkäufe einer Zutat, die es nicht mehr gibt', () => {
    expect(haeufigGekauft({ 'zutat:gibt-es-nicht': { zahl: 5 } }, katalog, [])).toEqual([]);
  });
});

describe('Umwandlung von Datenstand 2 auf 3', () => {
  it('übernimmt Haken samt Ende, legt freie Haken an den Planeintrag und behält alte Zähler', () => {
    const geladen = ausGespeichertem(
      {
        datenstand: 2,
        eigeneRezepte: [{ id: 'eigen-a', titel: 'A', zutaten: [], freie_zutaten: ['Käse'], schritte: [] }],
        plan: [geplant('p1', 'eigen-a')],
        einkaufAbgehakt: { ei: 3, salz: null, 'frei:p1:0:Käse': null, 'frei:weg:0:X': null, kaputt: 'viel' },
        einkaufHakenBis: { ei: '2026-12-13', salz: '2026-02-30' },
        kaufzaehler: { eier: { name: 'Eier', zahl: 4 } },
      },
      HEUTE
    );
    expect(geladen.datenstand).toBe(3);
    expect(geladen.einkaufHaken).toEqual({ ei: { menge: 3, bis: '2026-12-13' }, salz: { menge: null, bis: HEUTE } });
    expect(geladen.plan[0].freiAbgehakt).toEqual(['0:Käse']);
    expect(geladen.kaufzaehler).toEqual({ 'text:eier': { name: 'Eier', zahl: 4 } });
    // Einmal umgewandelt, bleibt der Stand beim nächsten Laden gleich.
    expect(ausGespeichertem(JSON.parse(JSON.stringify(geladen)), HEUTE)).toEqual(geladen);
  });

  it('trennt beim Laden abgehakte und eingekaufte freie Zeilen, eingekauft gewinnt', () => {
    const geladen = ausGespeichertem(
      {
        datenstand: 3,
        eigeneRezepte: [{ id: 'eigen-a', titel: 'A', zutaten: [], freie_zutaten: ['Käse', 'Brot'], schritte: [] }],
        plan: [geplant('p1', 'eigen-a', 0, 1, { freiAbgehakt: ['0:Käse', '1:Brot'], freiErledigt: ['0:Käse'] })],
      },
      HEUTE
    );
    expect(geladen.plan[0]).toMatchObject({ freiAbgehakt: ['1:Brot'], freiErledigt: ['0:Käse'] });
  });

  it('prüft Haken im neuen Format einzeln', () => {
    const geladen = ausGespeichertem(
      {
        datenstand: 3,
        einkaufHaken: {
          ei: { menge: 2, einheit: 'Stück', bis: WOCHE },
          milch: { menge: -1, bis: WOCHE },
          feta: { menge: 1, bis: '2026-02-30' },
          brot: 'ja',
          feta2: { menge: 0, einheit: 'g', bis: WOCHE },
          salz: { menge: null, einheit: 'kg', bis: WOCHE },
        },
        kaufzaehler: { 'zutat:ei': { zahl: 2, name: 'Ei' }, 'text:brot': { name: 'Brot', zahl: 1 }, 'zutat:': { zahl: 1 }, alt: { name: 'X', zahl: 1 } },
      },
      HEUTE
    );
    expect(geladen.einkaufHaken).toEqual({ ei: { menge: 2, einheit: 'Stück', bis: WOCHE }, salz: { menge: null, bis: WOCHE } });
    expect(geladen.kaufzaehler).toEqual({ 'zutat:ei': { zahl: 2 }, 'text:brot': { name: 'Brot', zahl: 1 } });
  });
});

describe('Vorratscheck (V1)', () => {
  it('rechnet mit derselben Frist je Zutat wie die Liste', () => {
    const r = rezept('e', [{ zutat_id: 'ei', menge: 2, einheit: 'Stück' }]);
    const stand = einkaufsstand({
      plan: [geplant('1', 'e', 10)],
      rezeptNach: alsKarte([r]),
      katalog,
      vorrat: { ei: { vorhanden: true } },
      von: HEUTE,
      bis: WOCHE,
      haken: { ei: { menge: 1, bis: plusTage(HEUTE, 13) } },
      mitVorhandenen: true,
    });
    expect(stand.posten.map((p) => p.zutat.id)).toEqual(['ei']);
  });
});
