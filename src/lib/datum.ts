import { de } from '@/i18n/de';

/** Datumsangaben als Text JJJJ-MM-TT in Ortszeit. So bleibt ein Tag ein Tag, egal in welcher Zeitzone. */
export type Tag = string;

function zwei(zahl: number): string {
  return zahl < 10 ? `0${zahl}` : String(zahl);
}

export function alsTag(datum: Date): Tag {
  return `${datum.getFullYear()}-${zwei(datum.getMonth() + 1)}-${zwei(datum.getDate())}`;
}

/**
 * Prüft, ob ein Wert ein echter Kalendertag im Format JJJJ-MM-TT ist. „2026-02-30“ passt zum Format,
 * würde von `alsDatum` aber still in den März verschoben. Deshalb zählt nur, was unverändert zurückkommt.
 */
export function istTag(wert: unknown): wert is Tag {
  return typeof wert === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(wert) && alsTag(alsDatum(wert)) === wert;
}

export function alsDatum(tag: Tag): Date {
  const [jahr, monat, tagImMonat] = tag.split('-').map(Number);
  return new Date(jahr, monat - 1, tagImMonat, 12, 0, 0, 0);
}

export function plusTage(tag: Tag, tage: number): Tag {
  const datum = alsDatum(tag);
  datum.setDate(datum.getDate() + tage);
  return alsTag(datum);
}

/** Ganze Tage von a bis b. Positiv, wenn b später liegt. */
export function tageZwischen(a: Tag, b: Tag): number {
  return Math.round((alsDatum(b).getTime() - alsDatum(a).getTime()) / 86400000);
}

export function tageAb(start: Tag, anzahl: number): Tag[] {
  return Array.from({ length: anzahl }, (_, index) => plusTage(start, index));
}

export function wochentag(tag: Tag): string {
  return de.datum.wochentage[alsDatum(tag).getDay()];
}

/** Zwei Buchstaben des Wochentags, zum Beispiel „So“. Nie „Heute“ oder „Morgen“. */
export function wochentagKurz(tag: Tag): string {
  return wochentag(tag).slice(0, 2);
}

export function kurzesDatum(tag: Tag): string {
  const datum = alsDatum(tag);
  return `${datum.getDate()}. ${de.datum.monate[datum.getMonth()]}`;
}
