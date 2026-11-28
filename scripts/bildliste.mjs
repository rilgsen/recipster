// Schreibt src/lib/rezeptbilder.ts aus den Dateien in assets/images/rezepte.
// Metro braucht feste require-Zeilen, deshalb wird die Liste erzeugt und eingecheckt.
// Aufruf: npm run bildliste
import { readdirSync, writeFileSync } from 'node:fs';

const ordner = new URL('../assets/images/rezepte/', import.meta.url);
const dateien = readdirSync(ordner)
  .filter((name) => /\.(jpg|jpeg|png|webp)$/.test(name))
  .sort();

const zeilen = dateien.map((name) => {
  const id = name.replace(/\.[a-z]+$/, '');
  return `  '${id}': require('@/assets/images/rezepte/${name}'),`;
});

const inhalt = `// Erzeugt von scripts/bildliste.mjs. Nicht von Hand ändern.
export const REZEPTBILDER: Record<string, number> = {
${zeilen.join('\n')}${zeilen.length ? '\n' : ''}};
`;

writeFileSync(new URL('../src/lib/rezeptbilder.ts', import.meta.url), inhalt);
console.log(`${dateien.length} Rezeptbilder eingetragen.`);
