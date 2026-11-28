import prompts from '../../data/bildprompts.json';
import { REZEPTBILDER } from '@/lib/rezeptbilder';
import { MITGELIEFERTE_REZEPTE } from '@/lib/rezepte';

describe('Rezeptbilder', () => {
  const motive = prompts.motive as Record<string, string>;

  it('hat für jedes mitgelieferte Rezept ein Motiv und kein Motiv ohne Rezept', () => {
    const ids = MITGELIEFERTE_REZEPTE.map((r) => r.id).sort();
    expect(Object.keys(motive).sort()).toEqual(ids);
  });

  it('gibt einen einheitlichen Stil ohne Text und ohne Menschen vor', () => {
    expect(prompts.stil).toMatch(/no text/);
    expect(prompts.stil).toMatch(/no people/);
    for (const motiv of Object.values(motive)) {
      expect(motiv.length).toBeGreaterThan(20);
    }
  });

  it('hat zu jedem mitgelieferten Rezept genau ein Bild und kein Bild ohne Rezept', () => {
    // Gleichheit, nicht nur Teilmenge: Fehlen Datei und Tabellenzeile zusammen, fällt es hier auf.
    expect(Object.keys(REZEPTBILDER).sort()).toEqual(MITGELIEFERTE_REZEPTE.map((r) => r.id).sort());
  });

  it('schließt bei den veganen Nudelgerichten Käse und bei der Shakshuka Brot im Motiv aus', () => {
    for (const rezept of MITGELIEFERTE_REZEPTE.filter((r) => r.ernaehrung.includes('vegan'))) {
      if (/pasta|noodle/.test(motive[rezept.id])) {
        expect(motive[rezept.id]).toMatch(/no cheese/);
      }
    }
    expect(motive['shakshuka-feta']).toMatch(/no bread/);
  });
});
