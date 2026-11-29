import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { alsTag, type Tag } from '@/lib/datum';

/** Millisekunden bis zur nächsten lokalen Mitternacht, mit einer Sekunde Sicherheit. */
function bisMitternacht(jetzt: Date): number {
  const morgen = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate() + 1, 0, 0, 1, 0);
  return Math.max(1000, morgen.getTime() - jetzt.getTime());
}

/**
 * Der heutige Tag (Regel E1). Wechselt um Mitternacht, auch wenn die App offen bleibt, und wird neu
 * bestimmt, wenn die App wieder in den Vordergrund kommt.
 */
export function useHeute(): Tag {
  const [heute, setHeute] = useState(() => alsTag(new Date()));
  useEffect(() => {
    const abo = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        setHeute(alsTag(new Date()));
      }
    });
    return () => abo.remove();
  }, []);
  useEffect(() => {
    let zeitgeber: ReturnType<typeof setTimeout>;
    const plane = () => {
      zeitgeber = setTimeout(() => {
        setHeute(alsTag(new Date()));
        plane();
      }, bisMitternacht(new Date()));
    };
    plane();
    return () => clearTimeout(zeitgeber);
  }, []);
  return heute;
}
