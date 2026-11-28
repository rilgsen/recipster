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
const nurGesetzt = argumente.includes('--nur');
const nur = nurGesetzt ? argumente[argumente.indexOf('--nur') + 1] : undefined;

// Unvollständige oder unbekannte Argumente enden vor dem ersten Aufruf, der Geld kostet.
const bekannt = new Set(['--probe', '--nur']);
const unbekannt = argumente.filter((a, i) => !bekannt.has(a) && !(nurGesetzt && i === argumente.indexOf('--nur') + 1));
if (unbekannt.length > 0) {
  console.error(`Unbekanntes Argument: ${unbekannt.join(' ')}`);
  process.exit(1);
}
if (nurGesetzt && (!nur || nur.startsWith('--'))) {
  console.error('Nach --nur fehlt die Kennung des Rezepts, zum Beispiel: npm run bilder -- --nur shakshuka-feta');
  process.exit(1);
}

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

/** Status und Meldung aus dem Fehlerobjekt der API, auf eine Zeile gekürzt. Sonst nichts. */
function fehlertext(text) {
  try {
    const fehler = JSON.parse(text)?.error;
    const teile = [fehler?.status, fehler?.message].filter((teil) => typeof teil === 'string');
    return teile.length > 0 ? `, ${teile.join(': ').replace(/\s+/g, ' ').slice(0, 300)}` : '';
  } catch {
    return '';
  }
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
    // Nur Status und die Fehlerfelder der API ausgeben, nie die rohe Antwort.
    console.error(`Fehler bei ${id}: HTTP ${antwort.status}${fehlertext(text)}`);
    if (antwort.status === 402) {
      console.error('Das Projekt des Schlüssels hat kein Guthaben. Es wurde kein Bild erzeugt und nichts berechnet.');
    }
    fehler = true;
    break;
  }
  let daten;
  try {
    daten = JSON.parse(text);
  } catch {
    daten = undefined;
  }
  const bild = findeBild(daten);
  if (!bild) {
    console.error(`Kein Bild in der Antwort für ${id} (HTTP ${antwort.status}, ${text.length} Zeichen).`);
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
