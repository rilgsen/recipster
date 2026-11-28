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

  it('kennt kein Bild zu einem Rezept, das es nicht gibt', () => {
    const ids = new Set(MITGELIEFERTE_REZEPTE.map((r) => r.id));
    for (const id of Object.keys(REZEPTBILDER)) {
      expect(ids.has(id)).toBe(true);
    }
  });
});
