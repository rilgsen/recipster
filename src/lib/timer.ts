/** Der Timer rechnet immer von der Endzeit zurück. So stimmt er auch nach Sperren oder App-Wechsel. */

export function endzeit(jetztMs: number, sekunden: number): number {
  return jetztMs + Math.max(0, Math.round(sekunden)) * 1000;
}

/** Restzeit in ganzen Sekunden, nie negativ. */
export function restSekunden(endeMs: number, jetztMs: number): number {
  return Math.max(0, Math.ceil((endeMs - jetztMs) / 1000));
}

export function istAbgelaufen(endeMs: number, jetztMs: number): boolean {
  return jetztMs >= endeMs;
}

/** Anzeige als 4:05 oder 1:02:03. */
export function formatiereRest(sekunden: number): string {
  const s = Math.max(0, Math.floor(sekunden));
  const stunden = Math.floor(s / 3600);
  const minuten = Math.floor((s % 3600) / 60);
  const rest = s % 60;
  const zwei = (zahl: number) => (zahl < 10 ? `0${zahl}` : String(zahl));
  return stunden > 0 ? `${stunden}:${zwei(minuten)}:${zwei(rest)}` : `${minuten}:${zwei(rest)}`;
}

/** Der Timer, der als nächster endet. */
export function naechsterTimer<T extends { endeMs: number }>(timer: readonly T[]): T | undefined {
  return [...timer].sort((a, b) => a.endeMs - b.endeMs)[0];
}

const laufend = new Set<string>();

/**
 * Führt eine Aufgabe je Schlüssel nur einmal gleichzeitig aus. Ein zweiter Aufruf, während der
 * erste noch läuft, tut nichts und liefert false. So plant ein doppelter Tipp auf „Timer starten“
 * keine zweite Mitteilung, die sich nicht mehr stornieren ließe.
 */
export async function einmalGleichzeitig(schluessel: string, aufgabe: () => Promise<void>): Promise<boolean> {
  if (laufend.has(schluessel)) {
    return false;
  }
  laufend.add(schluessel);
  try {
    await aufgabe();
    return true;
  } finally {
    laufend.delete(schluessel);
  }
}

const startmarken = new Map<string, number>();

/** Marke für die Starts eines Rezepts. Ändert sie sich, während ein Start noch läuft, ist er überholt. */
export function startmarke(rezeptId: string): number {
  return startmarken.get(rezeptId) ?? 0;
}

/** Macht alle noch laufenden Starts eines Rezepts ungültig: nach dem Kochen, Ändern oder Löschen. */
export function entwerteStarts(rezeptId: string): void {
  startmarken.set(rezeptId, startmarke(rezeptId) + 1);
}

/**
 * Gestartete Timer mit der Kennung ihrer Mitteilung, sofort beim Start eingetragen. Der gespeicherte
 * Zustand erfährt davon erst mit dem nächsten Zeichnen des Bildschirms. In dieser Lücke verhindert
 * die Liste hier einen zweiten Start desselben Schritts, und „Fertig gekocht“ findet die Mitteilung,
 * um sie zu stornieren.
 */
const gestartet = new Map<string, string | undefined>();

function timerSchluessel(rezeptId: string, schritt: number): string {
  return `${schritt}:${rezeptId}`;
}

export function merkeStart(rezeptId: string, schritt: number, mitteilungId: string | undefined): void {
  gestartet.set(timerSchluessel(rezeptId, schritt), mitteilungId);
}

export function istGestartet(rezeptId: string, schritt: number): boolean {
  return gestartet.has(timerSchluessel(rezeptId, schritt));
}

/** Trägt einen Timer aus und liefert die Kennung seiner Mitteilung, falls eine gemerkt war. */
export function vergissStart(rezeptId: string, schritt: number): string | undefined {
  const schluessel = timerSchluessel(rezeptId, schritt);
  const mitteilungId = gestartet.get(schluessel);
  gestartet.delete(schluessel);
  return mitteilungId;
}

/** Trägt alle Timer eines Rezepts aus und liefert die Kennungen ihrer Mitteilungen. */
export function vergissStartsVon(rezeptId: string): string[] {
  const kennungen: string[] = [];
  for (const [schluessel, mitteilungId] of gestartet) {
    if (schluessel.slice(schluessel.indexOf(':') + 1) === rezeptId) {
      gestartet.delete(schluessel);
      if (mitteilungId) {
        kennungen.push(mitteilungId);
      }
    }
  }
  return kennungen;
}

/** Nur für Tests: leert die Liste. */
export function leereStarts(): void {
  gestartet.clear();
}
