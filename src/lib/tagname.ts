import { de } from '@/i18n/de';

import { tageZwischen, wochentag, type Tag } from './datum';

/** „Heute“, „Morgen“ oder der Wochentag. */
export function tagName(tag: Tag, heute: Tag): string {
  const abstand = tageZwischen(heute, tag);
  if (abstand === 0) {
    return de.datum.heute;
  }
  if (abstand === 1) {
    return de.datum.morgen;
  }
  return wochentag(tag);
}
