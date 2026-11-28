import { leseSeite, pruefeAdresse, type Importfehler, type Rohrezept } from './import';

const ZEIT_MS = 15_000;
/** Mehr liest die App von einer Seite nicht ein. Rezeptseiten sind deutlich kleiner. */
export const MAX_ZEICHEN = 3_000_000;

export type Importergebnis = { rezept: Rohrezept; link: string } | { fehler: Importfehler };

/**
 * Ruft genau die eine Seite ab, die der Nutzer angegeben hat, und liest ihre Rezeptdaten (I1, I4).
 * Es wird nichts gespeichert und nichts an einen eigenen Server geschickt.
 * Die Funktion wirft nie: Jeder Fehler wird zu einer Meldung für den Nutzer.
 */
export async function importiere(eingabe: string): Promise<Importergebnis> {
  const link = pruefeAdresse(eingabe);
  if (!link) {
    return { fehler: 'adresse' };
  }
  const abbruch = new AbortController();
  const uhr = setTimeout(() => abbruch.abort(), ZEIT_MS);
  let html: string;
  let quelle = link;
  try {
    const antwort = await fetch(link, { signal: abbruch.signal, headers: { Accept: 'text/html' } });
    if (!antwort.ok) {
      // Die Seite hat geantwortet, nur nicht mit dem Rezept (zum Beispiel 403 oder 404).
      return { fehler: 'seite' };
    }
    // Nennt die Seite ihre Größe, wird eine zu große Antwort gar nicht erst eingelesen.
    const groesse = Number(antwort.headers?.get?.('content-length') ?? 0);
    if (Number.isFinite(groesse) && groesse > MAX_ZEICHEN) {
      abbruch.abort();
      return { fehler: 'zuGross' };
    }
    const text = await leseBegrenzt(antwort, () => abbruch.abort());
    if (text === null) {
      return { fehler: 'zuGross' };
    }
    html = text;
    // Nach einer Weiterleitung ist die Quelle die Adresse, von der die Daten wirklich kamen (I4).
    quelle = (typeof antwort.url === 'string' && pruefeAdresse(antwort.url)) || link;
  } catch {
    return { fehler: 'netz' };
  } finally {
    clearTimeout(uhr);
  }
  try {
    const rezept = leseSeite(html);
    return rezept ? { rezept, link: quelle } : { fehler: 'keineDaten' };
  } catch {
    return { fehler: 'keineDaten' };
  }
}

/**
 * Liest den Text der Antwort und bricht ab, sobald die Grenze überschritten ist. Kann die Laufzeit
 * die Antwort stückweise liefern, wird nie mehr als die Grenze eingelesen. Wo das nicht geht
 * (React Native liefert den Text nur am Stück), greift die Prüfung nach dem Lesen.
 * Liefert null, wenn die Antwort zu groß ist.
 */
async function leseBegrenzt(antwort: Response, abbrechen: () => void): Promise<string | null> {
  const leser = antwort.body?.getReader?.();
  if (!leser || typeof TextDecoder === 'undefined') {
    const text = await antwort.text();
    return text.length > MAX_ZEICHEN ? null : text;
  }
  const entschluessler = new TextDecoder();
  let text = '';
  let bytes = 0;
  for (;;) {
    const { done, value } = await leser.read();
    if (done) {
      break;
    }
    bytes += value.byteLength;
    if (bytes > MAX_ZEICHEN) {
      abbrechen();
      return null;
    }
    text += entschluessler.decode(value, { stream: true });
  }
  return text + entschluessler.decode();
}
