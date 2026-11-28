// Erzeugt die Rezeptbilder aus data/bildprompts.json über die Gemini API.
//
// Der Schlüssel steht nur in der Umgebungsvariablen GEMINI_API_KEY auf dem Rechner, auf dem
// das Skript läuft. Er wird nie ausgegeben, gespeichert oder eingecheckt.
//
//   npm run bilder -- --probe        ein einziges Bild, zum Ansehen von Stil und Kosten
//   npm run bilder                   alle fehlenden Bilder
//   npm run bilder -- --nur <id>     ein bestimmtes Rezept, überschreibt ein vorhandenes Bild
//
// Vorhandene Bilder werden übersprungen. Jedes Bild kostet Geld (kein kostenloses Kontingent).
// Anfrage nach https://ai.google.dev/gemini-api/docs/image-generation (Stand 28.11.2026).
import { Buffer } from 'node:buffer';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const ADRESSE = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const MODELL = process.env.BILD_MODELL ?? 'gemini-3.1-flash-image';
const ENDUNG = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

const schluessel = process.env.GEMINI_API_KEY;
if (!schluessel) {
  console.error('GEMINI_API_KEY ist nicht gesetzt. Siehe docs/entscheidungen/0004-rezeptbilder.md.');
  process.exit(1);
}

const wurzel = new URL('../', import.meta.url);
const ordner = new URL('assets/images/rezepte/', wurzel);
const prompts = JSON.parse(readFileSync(new URL('data/bildprompts.json', wurzel), 'utf8'));
const argumente = process.argv.slice(2);
const probe = argumente.includes('--probe');
const nur = argumente.includes('--nur') ? argumente[argumente.indexOf('--nur') + 1] : undefined;

if (nur && !prompts.motive[nur]) {
  console.error(`Kein Motiv für „${nur}“ in data/bildprompts.json.`);
  process.exit(1);
}

const vorhanden = new Set(readdirSync(ordner).map((name) => name.replace(/\.[a-z]+$/, '')));
let offen = Object.keys(prompts.motive).filter((id) => (nur ? id === nur : !vorhanden.has(id)));
if (probe) {
  offen = offen.slice(0, 1);
}

/** Sucht in der Antwort den ersten Bildblock mit Base64-Daten, egal wie tief er liegt. */
function findeBild(wert) {
  if (!wert || typeof wert !== 'object') {
    return undefined;
  }
  if (typeof wert.data === 'string' && wert.data.length > 1000 && (wert.type === 'image' || wert.mime_type)) {
    return wert;
  }
  for (const kind of Array.isArray(wert) ? wert : Object.values(wert)) {
    const treffer = findeBild(kind);
    if (treffer) {
      return treffer;
    }
  }
  return undefined;
}

console.log(`${offen.length} Bild(er) zu erzeugen, Modell ${MODELL}.`);
// Nach einem Netzaufruf nie process.exit rufen: Unter Windows bricht Node dann mit einer
// Assertion in libuv ab. Stattdessen den Rückgabewert setzen und normal auslaufen lassen.
let fehler = false;
for (const id of offen) {
  const antwort = await fetch(ADRESSE, {
    method: 'POST',
    headers: { 'x-goog-api-key': schluessel, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODELL,
      input: [{ type: 'text', text: `${prompts.stil} Dish: ${prompts.motive[id]}.` }],
      response_format: { type: 'image', mime_type: 'image/jpeg', aspect_ratio: '1:1', image_size: '1K' },
    }),
  });
  const text = await antwort.text();
  if (!antwort.ok) {
    console.error(`Fehler bei ${id}: HTTP ${antwort.status}\n${text.slice(0, 1500)}`);
    if (antwort.status === 402) {
      console.error('Das Projekt des Schlüssels hat kein Guthaben. Es wurde kein Bild erzeugt und nichts berechnet.');
    }
    fehler = true;
    break;
  }
  const bild = findeBild(JSON.parse(text));
  if (!bild) {
    console.error(`Kein Bild in der Antwort für ${id}:\n${text.slice(0, 1500)}`);
    fehler = true;
    break;
  }
  const datei = `${id}.${ENDUNG[bild.mime_type] ?? 'jpg'}`;
  writeFileSync(new URL(datei, ordner), Buffer.from(bild.data, 'base64'));
  console.log(`gespeichert: assets/images/rezepte/${datei}`);
}
if (fehler) {
  process.exitCode = 1;
} else if (offen.length > 0 && existsSync(ordner)) {
  console.log('Danach: npm run bildliste');
}
