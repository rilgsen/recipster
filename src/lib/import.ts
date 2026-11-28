import { inBasiseinheit, type Rezepteinheit, type Zutat } from './katalog';
import { begrenzeRezeptportionen, MAX_REZEPTPORTIONEN } from './mengen';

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
  /** Die Seite hat mehr Zeilen oder längere Texte, als die App übernimmt. */
  gekuerzt?: boolean;
};

export type Importfehler = 'adresse' | 'netz' | 'seite' | 'zuGross' | 'keineDaten';

/** Prüft die ganze Adresse. Erlaubt sind nur http und https mit gültigem Rechnernamen und Port. */
export function pruefeAdresse(eingabe: string): string | null {
  const text = eingabe.trim();
  if (/\s/.test(text)) {
    return null;
  }
  const teile = /^https?:\/\/(?:[^\s/?#@]*@)?([^\s/?#:@]+)(?::(\d*))?(?:[/?#]|$)/i.exec(text);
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
 * verdeckt spätere brauchbare Rezeptdaten nicht.
 */
export function leseSeite(html: string): Rohrezept | null {
  for (const knoten of findeRezeptknoten(html)) {
    const rezept = leseRezept(knoten);
    if (rezept) {
      return rezept;
    }
  }
  return null;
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

const ZEICHEN: Record<string, string> = {
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
  '&lt;': '<',
  '&gt;': '>',
  '&auml;': 'ä',
  '&ouml;': 'ö',
  '&uuml;': 'ü',
  '&Auml;': 'Ä',
  '&Ouml;': 'Ö',
  '&Uuml;': 'Ü',
  '&szlig;': 'ß',
};

/** Entfernt Tags und Zeichenkürzel. Das Ergebnis wird nur als Text angezeigt, nie als HTML. */
export function reinerText(wert: unknown): string {
  if (typeof wert !== 'string') {
    return '';
  }
  return wert
    .replace(/<\/?(p|br|li|div|ul|ol|tr|td|h[1-6])\b[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&[a-zA-Z#0-9]+;/g, (kuerzel) => {
      if (kuerzel in ZEICHEN) {
        return ZEICHEN[kuerzel];
      }
      // Dezimal (&#252;) und hexadezimal (&#xFC;). Ungültige Zeichennummern werden zu einem Leerzeichen.
      const zahl = /^&#(\d+);$/.exec(kuerzel);
      const hex = /^&#x([0-9a-f]+);$/i.exec(kuerzel);
      const nummer = zahl ? Number(zahl[1]) : hex ? Number.parseInt(hex[1], 16) : Number.NaN;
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
  const alleZutaten = (Array.isArray(daten.recipeIngredient) ? daten.recipeIngredient : [])
    .map(reinerText)
    .filter(Boolean);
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
  const menge = Array.isArray(daten.recipeYield) ? daten.recipeYield[0] : daten.recipeYield;
  const { portionen, unsicher } = lesePortionen(typeof menge === 'number' ? String(menge) : reinerText(menge));
  const minuten =
    minutenAusDauer(daten.totalTime) || minutenAusDauer(daten.cookTime) + minutenAusDauer(daten.prepTime);
  return {
    titel,
    portionen,
    minuten: Math.min(minuten, 24 * 60),
    zutaten,
    schritte,
    ...(unsicher ? { portionenUnsicher: true } : {}),
    ...(gekuerzt ? { gekuerzt: true } : {}),
  };
}

const PORTIONSZAHL = String.raw`(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|bis)\s*(\d+(?:[.,]\d+)?))?`;

/**
 * Liest die Portionszahl aus der Angabe der Seite. Die Portionsbasis bleibt erhalten, sonst stimmen
 * die Mengen je Portion nicht mehr. Eindeutig ist nur eine ganze Zahl, die als Portionen, Personen
 * oder Stück bezeichnet ist oder allein steht. „1 Blech (12 Portionen)“ ergibt 12. Eine Spanne
 * („4–6 Portionen“), eine Kommazahl („2,5 Portionen“) oder eine unbenannte Zahl gilt als unsicher:
 * Die App schlägt die größere beziehungsweise aufgerundete Zahl vor und der Nutzer bestätigt sie.
 */
export function lesePortionen(angabe: string): { portionen: number; unsicher: boolean } {
  const portion = new RegExp(`${PORTIONSZAHL}\\s*(?:portion|person|serving)`, 'i').exec(angabe);
  const stueck = new RegExp(`${PORTIONSZAHL}\\s*(?:stück|stueck)`, 'i').exec(angabe);
  const allein = new RegExp(`^\\s*${PORTIONSZAHL}\\s*$`).exec(angabe);
  const fund = portion ?? stueck ?? allein ?? new RegExp(PORTIONSZAHL).exec(angabe);
  if (!fund) {
    return { portionen: 2, unsicher: true };
  }
  const spanne = fund[2] !== undefined;
  const wert = Number((fund[2] ?? fund[1]).replace(',', '.'));
  const ganz = Number.isInteger(wert);
  const genannt = Math.ceil(wert);
  // „1 Stück (2 Bleche)“: Neben der Stückzahl steht noch eine Zahl, die Angabe ist nicht eindeutig.
  const weitereZahl = !portion && /\d/.test(angabe.replace(fund[0], ''));
  const unsicher =
    genannt < 1 || genannt > MAX_REZEPTPORTIONEN || spanne || !ganz || weitereZahl || (!portion && !stueck && !allein);
  return { portionen: begrenzeRezeptportionen(genannt >= 1 ? genannt : 2), unsicher };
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

function leseZahl(text: string): { zahl: number; rest: string } | null {
  let rest = text.trim();
  // „1 1/2“, „1/2“, „1,5“, „1.5“, „1½“, „½“, „2-3“ (dann die größere Zahl).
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
    return { zahl: Number(dezimal[2].replace(',', '.')), rest: rest.slice(dezimal[0].length) };
  }
  const einfach = /^(\d+(?:[.,]\d+)?)\s*([½¼¾⅓⅔])?\s*/.exec(rest);
  if (einfach) {
    return {
      zahl: Number(einfach[1].replace(',', '.')) + (einfach[2] ? BRUECHE[einfach[2]] : 0),
      rest: rest.slice(einfach[0].length),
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
  const [erstes, ...weitere] = rest.split(/\s+/);
  const fund = EINHEITEN.find((e) => e.muster.test(erstes ?? ''));
  if (fund && weitere.length > 0) {
    return {
      text,
      menge: zahl.zahl * fund.faktor,
      einheit: fund.einheit,
      name: weitere.join(' '),
      ...(fund.gebinde ? { gebinde: fund.gebinde } : {}),
    };
  }
  return { text, menge: zahl.zahl, einheit: 'Stück', name: rest, einheitGeraten: true };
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
 */
export function ordneZu(name: string, katalog: readonly Zutat[]): Zutat | null {
  const gesucht = normalisiere(name);
  if (!gesucht) {
    return null;
  }
  const genau = katalog.filter((zutat) => katalognamen(zutat).includes(gesucht));
  return genau.length === 1 ? genau[0] : null;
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

function istGroessenangabe(text: string): boolean {
  return groessenIn(text).length > 0;
}

/**
 * Nennt die Zeile zu einem Stück oder Gebinde eine eigene Größe („1 Dose Kichererbsen, 100 g Füllmenge“),
 * muss sie zur Größe passen, die der Katalog für ein Stück führt. Sonst wäre „1 Dose“ eine andere Menge.
 * Kennt der Katalog keine Größe, lässt sich das nicht prüfen und es wird nichts übernommen.
 */
export function fuellmengePasst(zerlegt: ZerlegteZeile, zutat: Zutat): boolean {
  if (zerlegt.einheit !== 'Stück') {
    return true;
  }
  const genannt = groessenIn([...(zerlegt.klammern ?? []), zerlegt.nachKomma ?? ''].join(' '));
  if (genannt.length === 0) {
    return true;
  }
  const katalog = groessenIn(zutat.stueck_inhalt ?? '');
  const stueck = zutat.umrechnung['Stück'];
  if (katalog.length === 0 && zutat.basis_einheit !== 'Stück' && typeof stueck === 'number') {
    katalog.push({ menge: stueck, einheit: zutat.basis_einheit });
  }
  return genannt.every((g) =>
    katalog.some((k) => k.einheit === g.einheit && Math.abs(k.menge - g.menge) <= k.menge * 0.05)
  );
}

/** Wörter, die aus einer Zutat eine andere Ware machen. Stehen sie als Zusatz in der Zeile, wird nicht geraten. */
const WARENMERKMALE =
  /(?<![a-zäöüß])(vegan\w*|vegetarisch\w*|pflanzlich\w*|laktosefrei\w*|glutenfrei\w*|fettarm\w*|light|rot\w*|grün\w*|gelb\w*|weiß\w*|geräuchert\w*|getrocknet\w*|tk|tiefgekühlt\w*|dose|glas|ersatz)(?![a-zäöüß])/i;

/**
 * Zusätze der Zeile dürfen der Katalogzutat nicht widersprechen: Eine Angabe in Klammern muss
 * genau so im Namen der Zutat stehen („Erbsen (TK)“). „Feta (vegan)“, „Pesto (rot)“ oder eine Dose
 * mit eigener Füllmenge bleiben freier Text. Nach einem Komma sind Zubereitungshinweise wie
 * „gewürfelt“ erlaubt, Warenmerkmale wie „vegan“ nicht.
 */
function zusaetzePassen(zerlegt: ZerlegteZeile, zutat: Zutat): boolean {
  const imNamen = [...`${zutat.name} ${zutat.name_mehrzahl ?? ''}`.matchAll(/\(([^)]*)\)/g)].map((fund) =>
    fund[1].trim().toLowerCase()
  );
  // Größenangaben wie „(ca. 400 g)“ prüft fuellmengePasst gegen die Stückgröße des Katalogs.
  const sonstige = (zerlegt.klammern ?? []).filter((angabe) => !istGroessenangabe(angabe));
  if (sonstige.some((angabe) => !imNamen.includes(angabe.toLowerCase()))) {
    return false;
  }
  return !WARENMERKMALE.test(zerlegt.nachKomma ?? '') && fuellmengePasst(zerlegt, zutat);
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
  if (zerlegt.menge === undefined || !(zerlegt.menge > 0) || !zerlegt.einheit) {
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
  const zutat = ordneZu(zerlegt.name, katalog);
  const menge = zutat && zusaetzePassen(zerlegt, zutat) ? mengeFuerZuordnung(zerlegt, zutat) : null;
  if (!zutat || !menge) {
    return { art: 'frei', text: zerlegt.text };
  }
  return { art: 'katalog', text: zerlegt.text, zutat, menge: menge.menge, einheit: menge.einheit };
}

/**
 * Liest eine von Hand getippte Menge: „1,5“, „1/2“, „1 1/2“, „½“, „¼“, „¾“.
 * Liefert NaN, wenn der Text keine reine Zahl ist.
 */
export function leseMenge(text: string): number {
  const zahl = leseZahl(text);
  return zahl && zahl.rest.trim() === '' && !/[-–]|bis/.test(text) ? zahl.zahl : Number.NaN;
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
