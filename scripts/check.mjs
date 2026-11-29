// Qualitätstor für den eigenen Rechner: Lint, Typprüfung und Tests, immer alle drei.
// Aufruf: npm run check
//
// Warum ein eigenes Skript statt `npm run lint && npm run typecheck && npm test`:
// - Die &&-Kette brach nach dem ersten Fehler ab. Scheiterte Lint, liefen Typprüfung und Tests gar nicht,
//   und der Bericht hatte für diesen Stand kein Ergebnis (Prüfung durch Codex, 29.11.2026).
// - Die Werkzeuge werden direkt mit Node gestartet, ohne Shell. So läuft es unter Windows in PowerShell
//   genauso wie unter macOS, Linux und in der Pipeline.
// - Lint schreibt keinen Cache mehr (siehe `lint` in package.json). Der Abbruch mit EPERM unter
//   .expo/cache/eslint kann damit nicht mehr auftreten.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const wurzel = fileURLToPath(new URL('..', import.meta.url));
const umgebung = { ...process.env, EXPO_NO_TELEMETRY: '1' };

function bin(pfad) {
  return fileURLToPath(new URL(`../node_modules/${pfad}`, import.meta.url));
}

/** Startet ein Werkzeug mit Node und liefert true bei Erfolg. */
function lauf(werkzeug, argumente) {
  const ergebnis = spawnSync(process.execPath, [bin(werkzeug), ...argumente], {
    cwd: wurzel,
    env: umgebung,
    stdio: 'inherit',
  });
  if (ergebnis.error) {
    console.error(ergebnis.error.message);
  }
  return ergebnis.status === 0;
}

function typpruefung() {
  // Erzeugt die Routentypen von Expo Router, damit ein falsches Navigationsziel auffällt.
  if (!lauf('expo/bin/cli', ['customize', 'tsconfig.json'])) {
    const vorhanden = existsSync(`${wurzel}.expo/types/router.d.ts`) && existsSync(`${wurzel}expo-env.d.ts`);
    if (!vorhanden) {
      console.error('Die Routentypen ließen sich nicht erzeugen und liegen noch nicht vor.');
      return false;
    }
    // Zum Beispiel in einer Prüfumgebung ohne Schreibrecht im Projektordner.
    console.warn('Warnung: Routentypen nicht neu erzeugt, die vorhandenen werden verwendet.');
  }
  return lauf('typescript/bin/tsc', ['--noEmit']);
}

const schritte = [
  ['Lint', () => lauf('eslint/bin/eslint.js', ['.'])],
  ['Typprüfung', typpruefung],
  ['Unit-Tests', () => lauf('jest/bin/jest.js', process.argv.includes('--ci') ? ['--ci'] : [])],
];

const ergebnisse = [];
for (const [name, schritt] of schritte) {
  console.log(`\n== ${name} ==`);
  ergebnisse.push([name, schritt()]);
}

console.log('\n== Ergebnis ==');
for (const [name, ok] of ergebnisse) {
  console.log(`${ok ? 'grün ' : 'ROT  '} ${name}`);
}
process.exit(ergebnisse.every(([, ok]) => ok) ? 0 : 1);
