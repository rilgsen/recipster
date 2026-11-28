import { de } from '@/i18n/de';

import {
  inBasiseinheit,
  ohneMenge,
  type Rezepteinheit,
  type Rezeptzutat,
  type Stueckrundung,
  type Zutat,
} from './katalog';

/** Kleinste Löffelmenge, die ein Rezept anzeigt und mit der der Einkauf rechnet. */
export const LOEFFEL_SCHRITT = 0.25;

export const MIN_PERSONEN = 1;
export const MAX_PERSONEN = 12;

/** Obergrenze für die Portionen, auf die ein eigenes oder eingelesenes Rezept ausgelegt sein kann. */
export const MAX_REZEPTPORTIONEN = 48;

/** Die Portionsbasis eines Rezepts. Sie darf größer sein als die Personenzahl beim Kochen. */
export function begrenzeRezeptportionen(portionen: number): number {
  if (!Number.isFinite(portionen)) {
    return 2;
  }
  return Math.min(MAX_REZEPTPORTIONEN, Math.max(1, Math.round(portionen)));
}

export function begrenzePersonen(personen: number): number {
  if (!Number.isFinite(personen)) {
    return MIN_PERSONEN;
  }
  return Math.min(MAX_PERSONEN, Math.max(MIN_PERSONEN, Math.round(personen)));
}

/** Faktor ist Personenzahl geteilt durch die Portionen des Rezepts (Spec Abschnitt 3). */
export function portionsfaktor(personen: number, rezeptPortionen: number): number {
  const basis = rezeptPortionen > 0 ? rezeptPortionen : 1;
  return begrenzePersonen(personen) / basis;
}

/**
 * Rechnet eine Zutatenzeile auf den Faktor um (Spec Abschnitt 3, Regel M3).
 * Stück wird je Kochvorgang aufgerundet: auf ganze Stück (Ei) oder auf halbe (Zwiebel),
 * je nach Angabe im Katalog. Eine Prise bleibt, wie sie ist.
 */
export function skaliereMenge(
  menge: number,
  einheit: Rezepteinheit,
  faktor: number,
  rundung: Stueckrundung = 'ganz'
): number {
  if (ohneMenge(einheit)) {
    return menge;
  }
  const wert = menge * faktor;
  if (einheit === 'Stück') {
    const schritt = rundung === 'halb' ? 0.5 : 1;
    // Kleiner Abzug gegen Rundungsfehler wie 3.0000000000000004.
    return Math.max(schritt, Math.ceil(wert / schritt - 1e-9) * schritt);
  }
  if (einheit === 'EL' || einheit === 'TL') {
    // Löffel in Vierteln, nie null. Mit genau dieser Menge rechnet auch der Einkauf (Regel M1).
    return Math.max(LOEFFEL_SCHRITT, Math.round(wert / LOEFFEL_SCHRITT) * LOEFFEL_SCHRITT);
  }
  return wert;
}

/** Die Menge einer Rezeptzeile für den Faktor, mit der Rundung der Zutat. */
export function mengeImRezept(zutat: Zutat, zeile: Rezeptzutat, faktor: number): number {
  return skaliereMenge(zeile.menge, zeile.einheit, faktor, zutat.rundung);
}

/**
 * Rundet für die Anzeige (Regel M1): Stück auf halbe, Löffel auf Viertel,
 * g und ml ohne Nachkommastellen ab 10, sonst eine. Eine Menge über null wird nie als 0 gezeigt.
 */
export function rundeFuerAnzeige(menge: number, einheit: Rezepteinheit): number {
  if (menge <= 0) {
    return 0;
  }
  if (einheit === 'Stück') {
    return Math.ceil(menge * 2 - 1e-9) / 2;
  }
  if ((einheit === 'g' || einheit === 'ml') && menge >= 10) {
    return Math.round(menge);
  }
  if (einheit === 'EL' || einheit === 'TL') {
    return Math.max(LOEFFEL_SCHRITT, Math.round(menge / LOEFFEL_SCHRITT) * LOEFFEL_SCHRITT);
  }
  return Math.max(0.1, Math.round(menge * 10) / 10);
}

const BRUECHE: readonly [number, string][] = [
  [0.25, '¼'],
  [0.5, '½'],
  [0.75, '¾'],
];

export function formatiereZahl(zahl: number): string {
  if (Number.isInteger(zahl)) {
    return String(zahl);
  }
  const bruch = BRUECHE.find(([wert]) => Math.abs((zahl % 1) - wert) < 1e-9);
  if (bruch) {
    return zahl < 1 ? bruch[1] : `${Math.floor(zahl)} ${bruch[1]}`;
  }
  return String(zahl).replace('.', ',');
}

/** Text wie „2 Zehen“, „300 g“ oder „1 Prise“. */
export function formatiereMenge(zutat: Zutat, menge: number, einheit: Rezepteinheit): string {
  const wert = rundeFuerAnzeige(menge, einheit);
  const zahl = formatiereZahl(wert);
  if (einheit === 'Stück') {
    if (zutat.basis_einheit === 'Stück' && zutat.stueck_name) {
      return `${zahl} ${mehrzahlStueckname(zutat.stueck_name, wert)}`;
    }
    return zutat.basis_einheit === 'Stück' ? zahl : de.mengen.stueck(zahl);
  }
  if (einheit === 'nach Geschmack') {
    return de.mengen.nachGeschmack;
  }
  if (einheit === 'Prise') {
    return de.mengen.prise(zahl, wert === 1);
  }
  return `${zahl} ${einheit}`;
}

function mehrzahlStueckname(name: string, anzahl: number): string {
  if (anzahl <= 1) {
    return name;
  }
  return de.mengen.stuecknamen[name] ?? name;
}

export function zutatName(zutat: Zutat, menge: number, einheit: Rezepteinheit): string {
  const viele = einheit === 'Stück' && zutat.basis_einheit === 'Stück' && !zutat.stueck_name && menge > 1;
  return viele && zutat.name_mehrzahl ? zutat.name_mehrzahl : zutat.name;
}

/**
 * Menge in der Basiseinheit nach Umrechnung auf die Personenzahl, null bei einer Prise.
 * Gerechnet wird mit der Menge, die das Rezept anzeigt, also nach der Stück-Rundung.
 */
/** Ob sich die Zeile in die Basiseinheit der Zutat umrechnen lässt. Nach einer Katalogänderung kann das fehlen. */
export function istUmrechenbar(zutat: Zutat, zeile: Rezeptzutat): boolean {
  try {
    inBasiseinheit(zutat, zeile.menge, zeile.einheit);
    return true;
  } catch {
    return false;
  }
}

export function basismengeFuer(zutat: Zutat, zeile: Rezeptzutat, faktor: number) {
  return inBasiseinheit(zutat, mengeImRezept(zutat, zeile, faktor), zeile.einheit);
}
