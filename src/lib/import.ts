import { inBasiseinheit, type Rezepteinheit, type Zutat } from './katalog';
import { begrenzeRezeptportionen, formatiereZahl, MAX_REZEPTPORTIONEN } from './mengen';

/**
 * Link-Import (Spec Abschnitt 3, Regeln I1 bis I4). Alles hier ist reine Logik ohne Netz:
 * strukturierte Rezeptdaten aus einer Seite lesen, Zutatenzeilen zerlegen und dem Katalog zuordnen.
 */

export type Rohrezept = {
  titel: string;
  portionen: number;
  minuten: number;
  zutaten: string[];
  schritte: string[];
  /** Die Seite nennt keine eindeutige Portionszahl oder eine, die die App nicht abbilden kann. */
  portionenUnsicher?: boolean;
  /** Die Seite nennt eindeutig mehr Portionen, als ein Rezept haben kann (M2). Die Mengen gelten für diese Zahl. */
  portionenQuelle?: number;
  /** Die Seite hat mehr Zeilen oder längere Texte, als die App übernimmt. */
  gekuerzt?: boolean;
};

export type Importfehler = 'adresse' | 'netz' | 'seite' | 'zuGross' | 'keineDaten' | 'herkunft';

/**
 * Prüft die ganze Adresse. Erlaubt sind nur http und https mit gültigem Rechnernamen und Port.
 * Zugangsdaten in der Adresse („nutzer:kennwort@“) werden abgelehnt, sonst stünden sie im Quellenlink.
 */
export function pruefeAdresse(eingabe: string): string | null {
  const text = eingabe.trim();
  if (/\s/.test(text)) {
    return null;
  }
  const teile = /^https?:\/\/([^\s/?#:@]+)(?::(\d*))?(?:[/?#]|$)/i.exec(text);
  if (!teile) {
    return null;
  }
  const rechner = teile[1];
  if (!/^[a-z0-9äöüß-]+(\.[a-z0-9äöüß-]+)+$/i.test(rechner) || rechner.split('.').some((teil) => teil === '')) {
    return null;
  }
  if (teile[2] !== undefined && (teile[2] === '' || Number(teile[2]) < 1 || Number(teile[2]) > 65535)) {
    return null;
  }
  return text;
}

/** Alle Knoten vom Typ schema.org/Recipe aus den JSON-LD-Blöcken einer Seite, in der Reihenfolge der Seite. */
export function findeRezeptknoten(html: string): Record<string, unknown>[] {
  // Auch type="application/ld+json; charset=utf-8" und Schreibweisen ohne Anführungszeichen.
  const muster = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi;
  const knoten: Record<string, unknown>[] = [];
  let treffer: RegExpExecArray | null;
  while ((treffer = muster.exec(html)) !== null) {
    let daten: unknown;
    try {
      daten = JSON.parse(treffer[1].trim());
    } catch {
      continue;
    }
    sammleRezepte(daten, 0, knoten);
  }
  return knoten;
}

/** Der erste Rezeptknoten der Seite, ob brauchbar oder nicht. */
export function findeRezeptdaten(html: string): Record<string, unknown> | null {
  return findeRezeptknoten(html)[0] ?? null;
}

/**
 * Liest das erste brauchbare Rezept einer Seite. Ein unvollständiger erster Knoten
 * verdeckt spätere brauchbare Rezeptdaten nicht. Der Import selbst nimmt `waehleRezept`.
 */
export function leseSeite(html: string): Rohrezept | null {
  return leseRezepte(html)[0] ?? null;
}

/** So viele verschiedene Rezepte bietet die App zur Auswahl an. */
export const MAX_AUSWAHL = 10;

type Fund = { rezept: Rohrezept; kennungen: string[] };

function funde(html: string): Fund[] {
  const liste: Fund[] = [];
  for (const knoten of findeRezeptknoten(html)) {
    const rezept = leseRezept(knoten);
    if (!rezept) {
      continue;
    }
    // Manche Seiten betten dasselbe Rezept zweimal ein. Gleicher Inhalt zählt als ein Rezept.
    const inhalt = JSON.stringify([rezept.titel, rezept.zutaten, rezept.schritte, rezept.portionen]);
    const kennungen = [knoten['@id'], knoten.url].filter((k): k is string => typeof k === 'string');
    const doppelt = liste.find(
      (f) => JSON.stringify([f.rezept.titel, f.rezept.zutaten, f.rezept.schritte, f.rezept.portionen]) === inhalt
    );
    if (doppelt) {
      doppelt.kennungen.push(...kennungen);
      continue;
    }
    liste.push({ rezept, kennungen });
  }
  return liste;
}

/** Alle verschiedenen brauchbaren Rezepte einer Seite, in der Reihenfolge der Seite. */
export function leseRezepte(html: string): Rohrezept[] {
  return funde(html).map((f) => f.rezept);
}

function ohneSchraegstrich(adresse: string): string {
  return adresse
    .trim()
    .replace(/\/+(?=#|$)/, '')
    .toLowerCase();
}

/**
 * Welches Rezept der Seite gemeint ist (I1). Gibt es genau eines, ist es das. Gibt es mehrere, zählt
 * nur ein Rezept, dessen Kennung (@id oder url) genau auf den Link zeigt. Sonst wählt der Nutzer.
 */
export function waehleRezept(html: string, link: string): { rezept: Rohrezept } | { auswahl: Rohrezept[] } | null {
  const alle = funde(html);
  if (alle.length === 0) {
    return null;
  }
  if (alle.length === 1) {
    return { rezept: alle[0].rezept };
  }
  const ziel = ohneSchraegstrich(link);
  const anker = ziel.includes('#') ? ziel.slice(ziel.indexOf('#')) : '';
  const zeigtAuf = (kennung: string) =>
    ohneSchraegstrich(kennung) === ziel || (anker !== '' && kennung.trim().toLowerCase() === anker);
  const passend = alle.filter((f) => f.kennungen.some(zeigtAuf));
  if (passend.length === 1) {
    return { rezept: passend[0].rezept };
  }
  return { auswahl: alle.slice(0, MAX_AUSWAHL).map((f) => f.rezept) };
}

/** So viele Rezeptknoten einer Seite sieht sich die App höchstens an. */
const MAX_KNOTEN = 500;

function istRezepttyp(typ: unknown): boolean {
  return typeof typ === 'string' && /^(?:https?:\/\/schema\.org\/)?Recipe$/i.test(typ.trim());
}

function sammleRezepte(knoten: unknown, tiefe: number, liste: Record<string, unknown>[]): void {
  if (!knoten || typeof knoten !== 'object' || tiefe > 6 || liste.length >= MAX_KNOTEN) {
    return;
  }
  if (Array.isArray(knoten)) {
    for (const teil of knoten) {
      sammleRezepte(teil, tiefe + 1, liste);
    }
    return;
  }
  const objekt = knoten as Record<string, unknown>;
  const typ = objekt['@type'];
  const typen = Array.isArray(typ) ? typ : [typ];
  if (typen.some(istRezepttyp)) {
    liste.push(objekt);
    return;
  }
  sammleRezepte(objekt['@graph'], tiefe + 1, liste);
}

/**
 * Benannte Zeichenkürzel, die auf Rezeptseiten vorkommen: alle aus Latin-1 (zum Beispiel &eacute;),
 * Brüche (&frac12;) und die üblichen Satzzeichen. Ein unbekanntes Kürzel bleibt als Text stehen,
 * damit nichts still verloren geht.
 */
const LATIN1 =
  'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'.split(
    ' '
  );
const ZEICHEN: Record<string, string> = {
  ...Object.fromEntries(LATIN1.map((name, index) => [`&${name};`, String.fromCharCode(160 + index)])),
  '&nbsp;': ' ',
  '&shy;': '',
  '&amp;': '&',
  '&quot;': '"',
  '&apos;': "'",
  '&lt;': '<',
  '&gt;': '>',
  '&frac13;': '⅓',
  '&frac23;': '⅔',
  '&frac18;': '⅛',
  '&frac38;': '⅜',
  '&frac58;': '⅝',
  '&frac78;': '⅞',
  '&ndash;': '–',
  '&mdash;': '—',
  '&hellip;': '…',
  '&lsquo;': '‘',
  '&rsquo;': '’',
  '&sbquo;': '‚',
  '&ldquo;': '“',
  '&rdquo;': '”',
  '&bdquo;': '„',
  '&bull;': '•',
  '&euro;': '€',
  '&trade;': '™',
  '&OElig;': 'Œ',
  '&oelig;': 'œ',
  '&thinsp;': ' ',
  '&ensp;': ' ',
  '&emsp;': ' ',
};

/**
 * Entfernt Tags, bis keine mehr übrig sind, auch verschachtelte wie „<scr<b>ipt>“. Entfernt werden nur
 * echte Tags („<b>“, „</p>“, „<!-- -->“). „< 80 °C“ ist Text und bleibt stehen.
 */
function ohneTags(text: string): string {
  let vorher: string;
  let jetzt = text;
  do {
    vorher = jetzt;
    jetzt = jetzt.replace(/<\/?(p|br|li|div|ul|ol|tr|td|h[1-6])\b[^>]*>/gi, ' ').replace(/<[a-zA-Z!/][^>]*>/g, '');
  } while (jetzt !== vorher);
  return jetzt;
}

/** Entfernt Tags und Zeichenkürzel. Das Ergebnis wird nur als Text angezeigt, nie als HTML. */
export function reinerText(wert: unknown): string {
  if (typeof wert !== 'string') {
    return '';
  }
  return ohneTags(wert)
    .replace(/&[a-zA-Z#0-9]+;/g, (kuerzel) => {
      if (kuerzel in ZEICHEN) {
        return ZEICHEN[kuerzel];
      }
      // Dezimal (&#252;) und hexadezimal (&#xFC;). Ungültige Zeichennummern werden zu einem Leerzeichen.
      const zahl = /^&#(\d+);$/.exec(kuerzel);
      const hex = /^&#x([0-9a-f]+);$/i.exec(kuerzel);
      if (!zahl && !hex) {
        return kuerzel;
      }
      const nummer = zahl ? Number(zahl[1]) : Number.parseInt((hex as RegExpExecArray)[1], 16);
      const gueltig =
        Number.isInteger(nummer) && nummer >= 32 && nummer <= 0x10ffff && !(nummer >= 0xd800 && nummer <= 0xdfff);
      return gueltig ? String.fromCodePoint(nummer) : ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/** Liest Minuten aus einer Dauer wie PT1H20M. */
export function minutenAusDauer(wert: unknown): number {
  if (typeof wert !== 'string') {
    return 0;
  }
  const treffer = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i.exec(wert.trim());
  if (!treffer) {
    return 0;
  }
  return Number(treffer[1] ?? 0) * 1440 + Number(treffer[2] ?? 0) * 60 + Number(treffer[3] ?? 0);
}

function schritteAus(wert: unknown, tiefe = 0): string[] {
  if (tiefe > 4 || !wert) {
    return [];
  }
  if (typeof wert === 'string') {
    // Ein einzelner Text wird an Zeilenumbrüchen und Absätzen geteilt.
    return wert
      .split(/\n+|<\/p>|<br\s*\/?>|<\/li>/i)
      .map(reinerText)
      .filter(Boolean);
  }
  if (Array.isArray(wert)) {
    return wert.flatMap((teil) => schritteAus(teil, tiefe + 1));
  }
  if (typeof wert === 'object') {
    const objekt = wert as Record<string, unknown>;
    if (objekt.itemListElement) {
      return schritteAus(objekt.itemListElement, tiefe + 1);
    }
    const text = reinerText(objekt.text ?? objekt.name);
    return text ? [text] : [];
  }
  return [];
}

const MAX_ZEILEN = 60;
const MAX_TEXT = 600;
const MAX_ZUTAT = 160;
const MAX_TITEL = 120;

/** Macht aus schema.org/Recipe die Felder, die das Formular braucht. */
export function leseRezept(daten: Record<string, unknown>): Rohrezept | null {
  const ganzerTitel = reinerText(daten.name);
  const titel = ganzerTitel.slice(0, MAX_TITEL);
  // Meist eine Liste. Manche Seiten liefern einen einzigen Text mit einer Zutat je Zeile.
  const zutatenRoh = Array.isArray(daten.recipeIngredient)
    ? daten.recipeIngredient
    : typeof daten.recipeIngredient === 'string'
      ? daten.recipeIngredient.split(/\n+|<br\s*\/?>/i)
      : [];
  const alleZutaten = zutatenRoh.map(reinerText).filter(Boolean);
  const alleSchritte = schritteAus(daten.recipeInstructions);
  const zutaten = alleZutaten.slice(0, MAX_ZEILEN).map((zeile) => zeile.slice(0, MAX_ZUTAT));
  const schritte = alleSchritte.slice(0, MAX_ZEILEN).map((text) => text.slice(0, MAX_TEXT));
  const gekuerzt =
    ganzerTitel.length > MAX_TITEL ||
    alleZutaten.length > MAX_ZEILEN ||
    alleSchritte.length > MAX_ZEILEN ||
    alleZutaten.some((zeile) => zeile.length > MAX_ZUTAT) ||
    alleSchritte.some((text) => text.length > MAX_TEXT);
  if (!titel || (zutaten.length === 0 && schritte.length === 0)) {
    return null;
  }
  const { portionen, unsicher, genannt } = lesePortionenAus(daten.recipeYield);
  const minuten =
    minutenAusDauer(daten.totalTime) || minutenAusDauer(daten.cookTime) + minutenAusDauer(daten.prepTime);
  return {
    titel,
    portionen,
    minuten: Math.min(minuten, 24 * 60),
    zutaten,
    schritte,
    ...(unsicher ? { portionenUnsicher: true } : {}),
    ...(genannt !== undefined && genannt > MAX_REZEPTPORTIONEN ? { portionenQuelle: genannt } : {}),
    ...(gekuerzt ? { gekuerzt: true } : {}),
  };
}

const PORTIONSZAHL = String.raw`(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|bis)\s*(\d+(?:[.,]\d+)?))?`;
const PORTIONSWORT = String.raw`\s*(?:portionen|portion|personen|person|servings|serving)(?![a-zäöüß])`;
const STUECKWORT = String.raw`\s*(?:stücke|stücken|stück|stueck)(?![a-zäöüß])`;
/** Zahlen, die neben einer Portionsangabe etwas anderes zählen: Gewicht, Volumen, Form oder Stückzahl. */
const ANDERE_MENGE =
  /\d+(?:[.,]\d+)?\s*(?:g|kg|ml|l|cm|gramm|liter|blech|bleche|form|springform|auflaufform|kuchen|torte|laib|stück|stücke|stueck)(?![a-zäöüß])/gi;

type Portionsangabe = { portionen: number; unsicher: boolean; genannt?: number };

/**
 * Liest die Portionszahl aus der Angabe der Seite (I2). Die Portionsbasis bleibt erhalten, sonst stimmen
 * die Mengen je Portion nicht mehr. Eindeutig ist nur eine ganze Zahl, die als Portionen, Personen
 * oder Stück bezeichnet ist oder allein steht, und nur, wenn die Angabe keine zweite, andere
 * Portionszahl nennt. „1 Blech (12 Portionen)“ ergibt 12, „4 Portionen oder 2 Portionen“ ist unsicher.
 * Eine Spanne („4–6 Portionen“), eine Kommazahl („2,5 Portionen“), eine unbenannte Zahl oder eine
 * Zahl außerhalb von 1 bis 48 (M2) gilt als unsicher: Die App schlägt eine Zahl vor und der Nutzer
 * bestätigt sie, bevor er speichern kann. `genannt` ist die eindeutig genannte Zahl, auch über 48.
 */
export function lesePortionen(angabe: string): { portionen: number; unsicher: boolean } {
  const { portionen, unsicher } = portionsangabe(angabe);
  return { portionen, unsicher };
}

function portionsangabe(angabe: string): Portionsangabe {
  const alle = (wort: string) => [...angabe.matchAll(new RegExp(`${PORTIONSZAHL}${wort}`, 'gi'))];
  const portionen = alle(PORTIONSWORT);
  const stuecke = alle(STUECKWORT);
  const allein = new RegExp(`^\\s*${PORTIONSZAHL}\\s*$`).exec(angabe);
  const gruppe = portionen.length > 0 ? portionen : stuecke.length > 0 ? stuecke : allein ? [allein] : [];
  const fund = gruppe[0] ?? new RegExp(PORTIONSZAHL).exec(angabe);
  if (!fund) {
    return { portionen: 2, unsicher: true };
  }
  const spanne = fund[2] !== undefined;
  const wert = Number((fund[2] ?? fund[1]).replace(',', '.'));
  const ganz = Number.isInteger(wert);
  const zahl = Math.ceil(wert);
  // Mehrere Angaben derselben Art mit verschiedenen Zahlen: nicht eindeutig.
  const verschieden = new Set(gruppe.map((f) => `${f[1]}|${f[2] ?? ''}`)).size > 1;
  // Neben ausdrücklichen Portionen darf eine weitere Zahl nur erkennbar etwas anderes zählen („1 Blech“,
  // „à 300 g“, „12 Stück“). Ohne Portionswort ist jede weitere Zahl zu viel. „Für 2 Personen
  // (4 kleine Portionen)“ und „1 Stück (2 Bleche)“ sind deshalb nicht eindeutig.
  const ohneGruppe = gruppe.reduce((text, f) => text.replace(f[0], ' '), angabe);
  const weitereZahl = /\d/.test(portionen.length > 0 ? ohneGruppe.replace(ANDERE_MENGE, ' ') : ohneGruppe);
  const unsicher =
    zahl < 1 || zahl > MAX_REZEPTPORTIONEN || spanne || !ganz || verschieden || weitereZahl || gruppe.length === 0;
  const eindeutig = !spanne && ganz && !verschieden && !weitereZahl && gruppe.length > 0 && zahl >= 1;
  return {
    portionen: begrenzeRezeptportionen(zahl >= 1 ? zahl : 2),
    unsicher,
    ...(eindeutig ? { genannt: zahl } : {}),
  };
}

/**
 * recipeYield kann eine Zahl, ein Text oder eine Liste sein. Jeder Eintrag einer Liste zählt: Nennen
 * die Einträge verschiedene Zahlen, ist die Angabe unsicher, und vorgeschlagen wird die größte.
 */
function lesePortionenAus(wert: unknown): Portionsangabe {
  const liste = (Array.isArray(wert) ? wert : [wert])
    .map((teil) => (typeof teil === 'number' ? String(teil) : reinerText(teil)))
    .filter(Boolean);
  if (liste.length === 0) {
    return { portionen: 2, unsicher: true };
  }
  const angaben = liste.map(portionsangabe);
  const zahlen = new Set(angaben.map((a) => a.genannt ?? a.portionen));
  if (angaben.length === 1 || (zahlen.size === 1 && angaben.some((a) => !a.unsicher))) {
    return angaben.find((a) => !a.unsicher) ?? angaben[0];
  }
  const groesste = angaben.reduce((a, b) => (b.portionen > a.portionen ? b : a));
  return { portionen: groesste.portionen, unsicher: true };
}

export type ZerlegteZeile = {
  /** Die Zeile, wie sie auf der Seite stand. */
  text: string;
  menge?: number;
  einheit?: Rezepteinheit;
  name: string;
  /** Gebinde aus der Zeile, klein geschrieben: zehe, dose oder bund. Es gehört zur Zutat, nicht zur Menge. */
  gebinde?: string;
  /** Die Zeile nennt keine Einheit. „Stück“ ist dann nur eine Annahme. */
  einheitGeraten?: boolean;
  /** Angaben in Klammern, zum Beispiel „vegan“ oder „100 g Füllmenge“. */
  klammern?: string[];
  /** Text nach dem ersten Komma, zum Beispiel „gewürfelt“. */
  nachKomma?: string;
  /**
   * Die Menge ist nicht eindeutig: eine Spanne („2–3 Zwiebeln“, dann steht hier die größere Zahl)
   * oder eine Zahl wie „1.000“, die Tausender oder Dezimalpunkt sein kann.
   */
  mengeUnsicher?: boolean;
};

const BRUECHE: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

const EINHEITEN: { muster: RegExp; einheit: Rezepteinheit; faktor: number; gebinde?: string }[] = [
  { muster: /^(kg|kilo|kilogramm)\.?$/i, einheit: 'g', faktor: 1000 },
  { muster: /^(g|gr|gramm)\.?$/i, einheit: 'g', faktor: 1 },
  { muster: /^(l|liter)\.?$/i, einheit: 'ml', faktor: 1000 },
  { muster: /^(ml|milliliter)\.?$/i, einheit: 'ml', faktor: 1 },
  { muster: /^(el|essl\.?|esslöffel)\.?$/i, einheit: 'EL', faktor: 1 },
  { muster: /^(tl|teel\.?|teelöffel)\.?$/i, einheit: 'TL', faktor: 1 },
  { muster: /^(prise|prisen|pr)\.?$/i, einheit: 'Prise', faktor: 1 },
  { muster: /^(stück|stücke|stk|st)\.?$/i, einheit: 'Stück', faktor: 1 },
  { muster: /^(zehe|zehen)$/i, einheit: 'Stück', faktor: 1, gebinde: 'zehe' },
  { muster: /^(dose|dosen)$/i, einheit: 'Stück', faktor: 1, gebinde: 'dose' },
  { muster: /^(bund|bunde)$/i, einheit: 'Stück', faktor: 1, gebinde: 'bund' },
];

function leseZahl(text: string): { zahl: number; rest: string; unsicher?: boolean } | null {
  let rest = text.trim();
  // „1 1/2“, „1/2“, „1,5“, „1.5“, „1½“, „½“, „2-3“ (dann die größere Zahl, als Spanne markiert).
  const gemischt = /^(\d+)\s+(\d+)\s*\/\s*(\d+)\s*/.exec(rest);
  if (gemischt && Number(gemischt[3]) > 0) {
    return {
      zahl: Number(gemischt[1]) + Number(gemischt[2]) / Number(gemischt[3]),
      rest: rest.slice(gemischt[0].length),
    };
  }
  const bruch = /^(\d+)\s*\/\s*(\d+)\s*/.exec(rest);
  if (bruch && Number(bruch[2]) > 0) {
    return { zahl: Number(bruch[1]) / Number(bruch[2]), rest: rest.slice(bruch[0].length) };
  }
  const dezimal = /^(\d+(?:[.,]\d+)?)\s*(?:-|–|bis)\s*(\d+(?:[.,]\d+)?)\s*/.exec(rest);
  if (dezimal) {
    return {
      zahl: Number(dezimal[2].replace(',', '.')),
      rest: rest.slice(dezimal[0].length),
      unsicher: true,
    };
  }
  const einfach = /^(\d+(?:[.,]\d+)?)\s*([½¼¾⅓⅔])?\s*/.exec(rest);
  if (einfach) {
    return {
      zahl: Number(einfach[1].replace(',', '.')) + (einfach[2] ? BRUECHE[einfach[2]] : 0),
      rest: rest.slice(einfach[0].length),
      // „1.000 g“ ist auf deutschen Seiten 1000 g, auf englischen 1 g, „1,000 g“ umgekehrt. Das wird nicht geraten.
      ...(/^\d{1,3}[.,]\d{3}$/.test(einfach[1]) ? { unsicher: true } : {}),
    };
  }
  const zeichen = /^([½¼¾⅓⅔])\s*/.exec(rest);
  if (zeichen) {
    rest = rest.slice(zeichen[0].length);
    return { zahl: BRUECHE[zeichen[1]], rest };
  }
  return null;
}

/** Zerlegt „1 große Dose stückige Tomaten (ca. 400 g), abgetropft“ in Menge, Einheit und Name (I2). */
export function zerlegeZutat(zeile: string): ZerlegteZeile {
  const zerlegt = zerlegeKern(zeile);
  const klammern = [...zeile.matchAll(/\(([^)]*)\)/g)].map((fund) => fund[1].trim()).filter(Boolean);
  const nachKomma = zeile
    .replace(/\([^)]*\)/g, ' ')
    .split(/,(?!\d)/)
    .slice(1)
    .join(',')
    .trim();
  return {
    ...zerlegt,
    ...(klammern.length > 0 ? { klammern } : {}),
    ...(nachKomma ? { nachKomma } : {}),
  };
}

function zerlegeKern(zeile: string): ZerlegteZeile {
  const text = zeile.trim();
  // Klammern und alles nach dem ersten Komma sind Zusätze, nicht der Name.
  const kern = text.replace(/\([^)]*\)/g, ' ').split(/,(?!\d)/)[0].replace(/\s+/g, ' ').trim();
  const zahl = leseZahl(kern);
  if (!zahl) {
    const prise = /^(?:eine\s+)?prise\s+(.+)$/i.exec(kern);
    return prise ? { text, menge: 1, einheit: 'Prise', name: prise[1] } : { text, name: kern };
  }
  // „400g“ ohne Leerzeichen trennen.
  const rest = zahl.rest.trim();
  const spanne = zahl.unsicher ? { mengeUnsicher: true } : {};
  const [erstes, ...weitere] = rest.split(/\s+/);
  const fund = EINHEITEN.find((e) => e.muster.test(erstes ?? ''));
  if (fund && weitere.length > 0) {
    return {
      text,
      menge: zahl.zahl * fund.faktor,
      einheit: fund.einheit,
      name: weitere.join(' '),
      ...(fund.gebinde ? { gebinde: fund.gebinde } : {}),
      ...spanne,
    };
  }
  return {
    text,
    menge: zahl.zahl,
    einheit: 'Stück',
    name: rest,
    einheitGeraten: true,
    ...spanne,
  };
}

function normalisiere(text: string): string {
  return text
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Ordnet einen Namen dem Katalog zu (I2). Es zählt nur der ganze Name in Einzahl oder Mehrzahl
 * und nur, wenn genau eine Katalogzutat so heißt. „Veganer Feta“ ist kein Feta und „Hafermilch“
 * keine Milch: Solche Zeilen bleiben freier Text, den der Nutzer selbst zuordnen kann.
 * Führt der Katalog einen Zusatz in Klammern („Erbsen (TK)“, „Thymian (getrocknet)“), ist das eine
 * bestimmte Ware. Sie passt nur, wenn die Zeile jeden dieser Zusätze nennt, in Klammern oder als
 * Gebinde („1 Dose stückige Tomaten“). „200 g Erbsen“ bleibt also frei.
 */
export function ordneZu(name: string, katalog: readonly Zutat[], zusaetze: readonly string[] = []): Zutat | null {
  const gesucht = normalisiere(name);
  if (!gesucht) {
    return null;
  }
  const genannt = zusaetze.map(normalisiere);
  const genau = katalog.filter(
    (zutat) =>
      katalognamen(zutat).includes(gesucht) && klammerzusaetze(zutat).every((zusatz) => genannt.includes(zusatz))
  );
  return genau.length === 1 ? genau[0] : null;
}

/** Die Zusätze in den Klammern des Katalognamens, normalisiert und an Kommas geteilt. */
function klammerzusaetze(zutat: Zutat): string[] {
  return [...`${zutat.name} ${zutat.name_mehrzahl ?? ''}`.matchAll(/\(([^)]*)\)/g)]
    .flatMap((fund) => fund[1].split(','))
    .map(normalisiere)
    .filter(Boolean);
}

function katalognamen(zutat: Zutat): string[] {
  return [zutat.name, zutat.name_mehrzahl].filter((n): n is string => Boolean(n)).map(normalisiere);
}

/** Ein Gebinde aus der Zeile passt nur zu einer Zutat, die der Katalog im selben Gebinde führt. */
function gebindePasst(zerlegt: ZerlegteZeile, zutat: Zutat): boolean {
  return !zerlegt.gebinde || normalisiere(zutat.stueck_name ?? '') === zerlegt.gebinde;
}

const GROESSE = /(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)(?![a-zäöüß])/gi;

function groessenIn(text: string): { menge: number; einheit: 'g' | 'ml' }[] {
  return [...text.matchAll(GROESSE)].map((fund) => {
    const zahl = Number(fund[1].replace(',', '.'));
    const einheit = fund[2].toLowerCase();
    return einheit === 'kg' || einheit === 'g'
      ? { menge: einheit === 'kg' ? zahl * 1000 : zahl, einheit: 'g' as const }
      : { menge: einheit === 'l' ? zahl * 1000 : zahl, einheit: 'ml' as const };
  });
}

/** Wörter, die neben einer Größe stehen dürfen, ohne etwas über die Ware zu sagen. */
const FUELLWOERTER = new Set([
  'ca',
  'circa',
  'zirka',
  'etwa',
  'je',
  'jeweils',
  'à',
  'a',
  'insgesamt',
  'füllmenge',
  'abtropfgewicht',
  'nettogewicht',
  'inhalt',
]);

/**
 * Zubereitungshinweise, die die Ware nicht ändern. Nur diese Wörter dürfen hinter dem Komma oder
 * in Klammern stehen, damit eine Zeile automatisch zugeordnet wird. Alles andere, auch ein hier
 * unbekanntes Warenmerkmal wie „salzreduziert“, lässt die Zeile frei (I2: Es wird nicht geraten).
 * Bewusst fehlen Wörter, die aus der Zutat eine andere Ware machen: gekocht, gemahlen, geröstet,
 * gehobelt, getrocknet, frisch, TK.
 */
const ZUBEREITUNG = new Set([
  'abgespült',
  'abgetropft',
  'abgezupft',
  'aufgetaut',
  'dick',
  'dünn',
  'entkernt',
  'fein',
  'feingehackt',
  'gehackt',
  'gepresst',
  'geputzt',
  'gerieben',
  'geraspelt',
  'geschält',
  'geschmolzen',
  'geschnitten',
  'gewaschen',
  'gewürfelt',
  'geviertelt',
  'gezupft',
  'grob',
  'halbiert',
  'in',
  'kalt',
  'klein',
  'kleingeschnitten',
  'längs',
  'mundgerecht',
  'quer',
  'ringe',
  'ringen',
  'scheiben',
  'scheibchen',
  'spalten',
  'streifen',
  'stücke',
  'stücken',
  'und',
  'verquirlt',
  'weich',
  'würfel',
  'würfeln',
  'zerbröselt',
  'zerdrückt',
  'zerkleinert',
  'zerlassen',
  'zimmerwarm',
]);

function woerter(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[\s.;:/]+/)
    .map((wort) => wort.trim())
    .filter(Boolean);
}

function istReineGroesse(text: string): boolean {
  if (groessenIn(text).length === 0) {
    return false;
  }
  return woerter(text.replace(GROESSE, ' ')).every((wort) => FUELLWOERTER.has(wort));
}

function istZubereitung(text: string): boolean {
  const liste = woerter(text);
  return liste.length > 0 && liste.every((wort) => ZUBEREITUNG.has(wort));
}

/** Klammerinhalte und Text hinter dem ersten Komma, an Kommas in einzelne Angaben geteilt. */
function zusaetze(zerlegt: ZerlegteZeile): { text: string; inKlammern: boolean }[] {
  const teile = (text: string, inKlammern: boolean) =>
    text
      .split(/,(?!\d)/)
      .map((teil) => teil.trim())
      .filter(Boolean)
      .map((teil) => ({ text: teil, inKlammern }));
  return [...(zerlegt.klammern ?? []).flatMap((k) => teile(k, true)), ...teile(zerlegt.nachKomma ?? '', false)];
}

/** Alle Größen, die die Zeile in reinen Größenangaben nennt („(ca. 400 g)“, „, 100 g Füllmenge“). */
function genannteGroessen(zerlegt: ZerlegteZeile): { menge: number; einheit: 'g' | 'ml' }[] {
  return zusaetze(zerlegt)
    .filter((z) => istReineGroesse(z.text))
    .flatMap((z) => groessenIn(z.text));
}

const nahe = (wert: number, soll: number) => soll > 0 && Math.abs(wert - soll) <= soll * 0.05;

/**
 * Jede Größe, die die Zeile nennt, muss bis auf 5 Prozent zur Menge der Zeile passen: zur ganzen
 * Menge in der Basiseinheit („200 g Feta (ca. 200 g)“, „1 EL Butter (14 g)“) oder bei Stück und
 * Gebinden zur Stückgröße des Katalogs, je Stück oder insgesamt („2 Dosen Kichererbsen (je 400 g)“).
 * Kennt der Katalog keine passende Größe, lässt sich das nicht prüfen, und es wird nichts übernommen.
 */
export function fuellmengePasst(zerlegt: ZerlegteZeile, zutat: Zutat): boolean {
  const genannt = genannteGroessen(zerlegt);
  if (genannt.length === 0) {
    return true;
  }
  if (zerlegt.menge === undefined || !zerlegt.einheit) {
    return false;
  }
  let gesamt: { menge: number; einheit: string } | null = null;
  try {
    gesamt = inBasiseinheit(zutat, zerlegt.menge, zerlegt.einheit);
  } catch {
    gesamt = null;
  }
  const stueck: { menge: number; einheit: string }[] = [];
  if (zerlegt.einheit === 'Stück') {
    stueck.push(...groessenIn(zutat.stueck_inhalt ?? ''));
    const umrechnung = zutat.umrechnung['Stück'];
    if (stueck.length === 0 && zutat.basis_einheit !== 'Stück' && typeof umrechnung === 'number') {
      stueck.push({ menge: umrechnung, einheit: zutat.basis_einheit });
    }
  }
  const menge = zerlegt.menge;
  return genannt.every(
    (g) =>
      (gesamt !== null && gesamt.einheit === g.einheit && nahe(g.menge, gesamt.menge)) ||
      stueck.some((k) => k.einheit === g.einheit && (nahe(g.menge, k.menge) || nahe(g.menge, k.menge * menge)))
  );
}

/**
 * Zusätze der Zeile müssen vollständig erkannt sein, damit die Zeile automatisch zugeordnet wird:
 * eine Angabe in Klammern, die genau so im Katalognamen steht („Erbsen (TK)“), eine reine Größe,
 * die zur Menge passt, oder ein Zubereitungshinweis wie „fein gewürfelt“. Alles andere, etwa
 * „Feta (vegan, 200 g)“ oder „Feta, salzreduziert“, bleibt freier Text.
 */
function zusaetzePassen(zerlegt: ZerlegteZeile, zutat: Zutat): boolean {
  const imNamen = klammerzusaetze(zutat);
  const erkannt = zusaetze(zerlegt).every(
    (z) => (z.inKlammern && imNamen.includes(normalisiere(z.text))) || istReineGroesse(z.text) || istZubereitung(z.text)
  );
  return erkannt && fuellmengePasst(zerlegt, zutat);
}

/**
 * Menge und Einheit, die beim Zuordnen von Hand übernommen werden dürfen. Passt die Einheit der
 * Zeile nicht zur Zutat (zum Beispiel „1 cup“ zu einer Zutat in ml), wird nichts übernommen.
 * Der Nutzer trägt die Menge dann selbst ein, statt dass die Zahl ein neues Etikett bekommt.
 */
export function mengeFuerZuordnung(
  zerlegt: ZerlegteZeile,
  zutat: Zutat
): { menge: number; einheit: Rezepteinheit } | null {
  // Eine Spanne oder „1.000“ nennt keine eindeutige Menge. Der Nutzer trägt sie selbst ein.
  if (zerlegt.menge === undefined || !(zerlegt.menge > 0) || !zerlegt.einheit || zerlegt.mengeUnsicher) {
    return null;
  }
  if (!erlaubteEinheiten(zutat).includes(zerlegt.einheit) || !gebindePasst(zerlegt, zutat)) {
    return null;
  }
  // Eine Füllmenge, die der Katalogdose widerspricht, belegt keine Menge vor.
  if (!fuellmengePasst(zerlegt, zutat)) {
    return null;
  }
  // Ohne genannte Einheit gilt „Stück“ nur, wenn hinter der Zahl wirklich nur die Zutat steht.
  if (zerlegt.einheitGeraten && !katalognamen(zutat).includes(normalisiere(zerlegt.name))) {
    return null;
  }
  try {
    inBasiseinheit(zutat, zerlegt.menge, zerlegt.einheit);
  } catch {
    return null;
  }
  return { menge: zerlegt.menge, einheit: zerlegt.einheit };
}

/** Einheiten, die für eine Zutat gewählt werden können. */
export function erlaubteEinheiten(zutat: Zutat): Rezepteinheit[] {
  const liste: Rezepteinheit[] = [zutat.basis_einheit];
  for (const einheit of ['Stück', 'EL', 'TL'] as const) {
    if (einheit !== zutat.basis_einheit && typeof zutat.umrechnung[einheit] === 'number') {
      liste.push(einheit);
    }
  }
  liste.push('Prise', 'nach Geschmack');
  return liste;
}

export type Vorschlag =
  | { art: 'katalog'; text: string; zutat: Zutat; menge: number; einheit: Rezepteinheit }
  | { art: 'frei'; text: string };

/**
 * Vorschlag für eine Zeile: eine Katalogzutat nur, wenn Name, Gebinde, Menge und Einheit zusammenpassen.
 * Alles andere bleibt eine freie Zeile, die der Nutzer selbst zuordnen kann (I3).
 */
export function schlageVor(zeile: string, katalog: readonly Zutat[]): Vorschlag {
  const zerlegt = zerlegeZutat(zeile);
  const klammern = zusaetze(zerlegt)
    .filter((z) => z.inKlammern)
    .map((z) => z.text);
  const zutat = ordneZu(zerlegt.name, katalog, [...klammern, ...(zerlegt.gebinde ? [zerlegt.gebinde] : [])]);
  const menge = zutat && zusaetzePassen(zerlegt, zutat) ? mengeFuerZuordnung(zerlegt, zutat) : null;
  if (!zutat || !menge) {
    return { art: 'frei', text: zerlegt.text };
  }
  return { art: 'katalog', text: zerlegt.text, zutat, menge: menge.menge, einheit: menge.einheit };
}

/**
 * Liest eine von Hand getippte Menge: „1,5“, „1/2“, „1 1/2“, „½“, „¼“, „¾“.
 * Liefert NaN, wenn der Text keine reine, eindeutige Zahl ist („1.000“ kann 1 oder 1000 heißen).
 */
export function leseMenge(text: string): number {
  const zahl = leseZahl(text);
  return zahl && !zahl.unsicher && zahl.rest.trim() === '' && !/[-–]|bis/.test(text) ? zahl.zahl : Number.NaN;
}

/**
 * Text für ein Mengenfeld im Editor. Er muss sich mit `leseMenge` wieder genau so lesen lassen, sonst
 * meldet ein unverändertes Rezept beim Speichern „Menge fehlt“. Vorrang hat die Anzeige nach M1
 * („2,5“, „1 ½“). „0,125“ ginge nicht, weil drei Stellen nach dem Komma ein Tausenderpunkt sein können (I2):
 * Dann folgt ein Bruch bis Sechzehntel („1/8“, „1 1/3“), zuletzt die Zahl auf zwei Stellen gerundet.
 * Der Text passt immer in das Mengenfeld (`MAX_MENGENTEXT` Zeichen).
 */
export const MAX_MENGENTEXT = 7;

export function mengeFuersFeld(menge: number, einheit?: Rezepteinheit): string {
  // Der Text muss außerdem ins Mengenfeld passen, sonst schneidet das Feld ihn ab.
  const gleich = (text: string) => text.length <= MAX_MENGENTEXT && Math.abs(leseMenge(text) - menge) < 1e-9;
  const anzeige = formatiereZahl(menge, einheit);
  if (gleich(anzeige)) {
    return anzeige;
  }
  const ganz = Math.floor(menge);
  const rest = menge - ganz;
  for (let nenner = 2; nenner <= 16; nenner += 1) {
    const zaehler = Math.round(rest * nenner);
    if (zaehler > 0 && zaehler < nenner && Math.abs(rest * nenner - zaehler) < 1e-6) {
      const bruch = `${ganz > 0 ? `${ganz} ` : ''}${zaehler}/${nenner}`;
      if (gleich(bruch)) {
        return bruch;
      }
    }
  }
  return formatiereZahl(Math.round(menge * 100) / 100, einheit);
}

/**
 * Katalogzutaten, die zu einer Eingabe passen, für die Auswahl von Hand. Es zählen Wörter ab
 * zwei Buchstaben, damit auch „Ei“ gefunden wird. Die besten Treffer stehen vorn: erst der
 * ganze Name, dann ein Wortanfang, dann ein Vorkommen mitten im Wort (nur ab vier Buchstaben).
 */
export function sucheZutaten(eingabe: string, katalog: readonly Zutat[], anzahl = 6): Zutat[] {
  const zerlegt = zerlegeZutat(eingabe);
  const ganz = normalisiere(zerlegt.name);
  const worte = ganz.split(' ').filter((wort) => wort.length >= 2 && !/^\d+$/.test(wort));
  if (worte.length === 0) {
    return [];
  }
  const bewertet: { zutat: Zutat; rang: number }[] = [];
  for (const zutat of katalog) {
    const namen = katalognamen(zutat);
    const teile = namen.flatMap((n) => n.split(' '));
    let rang = 0;
    if (namen.includes(ganz) || worte.some((wort) => namen.includes(wort))) {
      rang = 4;
    } else if (worte.some((wort) => teile.includes(wort))) {
      rang = 3;
    } else if (worte.some((wort) => teile.some((teil) => teil.startsWith(wort)))) {
      rang = 2;
    } else if (
      worte.some(
        (wort) => wort.length >= 4 && teile.some((teil) => teil.includes(wort) || (teil.length >= 4 && wort.includes(teil)))
      )
    ) {
      rang = 1;
    }
    if (rang > 0) {
      bewertet.push({ zutat, rang });
    }
  }
  return bewertet
    .sort((a, b) => b.rang - a.rang || a.zutat.name.length - b.zutat.name.length)
    .slice(0, anzahl)
    .map((eintrag) => eintrag.zutat);
}

/** Mengenwörter, hinter denen in einem Schritt eine feste Menge steht (M4). Zeiten und Grade fehlen bewusst. */
const SCHRITTEINHEITEN =
  'g|gr|gramm|kg|kilo|ml|l|liter|el|tl|esslöffel|teelöffel|prise|prisen|stück|stk|dose|dosen|zehe|zehen|bund|becher|packung|packungen|päckchen|tasse|tassen|cup|cups|scheibe|scheiben|handvoll|msp|messerspitze|glas|gläser';
const SCHRITTZAHL = String.raw`(?:\d+(?:[.,]\d+)?\s*[½¼¾⅓⅔]?|[½¼¾⅓⅔])`;

/**
 * Nennt der Schritt eine feste Menge, etwa „2 TL Salz“ oder „3 Eier“ (M4)? Solche Mengen rechnet die
 * App bei anderer Portionszahl nicht um. Im Editor steht deshalb ein Hinweis am Schritt.
 */
export function festeMengeIn(text: string, katalog: readonly Zutat[]): boolean {
  const einheit = new RegExp(`(?<![\\wäöüß])${SCHRITTZAHL}\\s*(?:${SCHRITTEINHEITEN})(?![a-zäöüß])`, 'i');
  if (einheit.test(text)) {
    return true;
  }
  const zahlUndWort = new RegExp(`(?<![\\wäöüß])${SCHRITTZAHL}\\s+([a-zäöüß-]+)`, 'gi');
  const namen = new Set(katalog.flatMap(katalognamen));
  return [...text.matchAll(zahlUndWort)].some((fund) => namen.has(normalisiere(fund[1])));
}
