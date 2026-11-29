import { de } from '@/i18n/de';

/**
 * Anzeigenamen fester Werte aus den Rezeptdaten. Gespeichert und verglichen wird immer der Wert
 * selbst, gezeigt wird der Text aus der Sprachdatei. Ein unbekannter Wert erscheint, wie er ist.
 */
export const mahlzeitName = (wert: string): string => de.begriffe.mahlzeit[wert] ?? wert;
export const ernaehrungName = (wert: string): string => de.begriffe.ernaehrung[wert] ?? wert;
export const schwerpunktName = (wert: string): string => de.begriffe.schwerpunkt[wert] ?? wert;
