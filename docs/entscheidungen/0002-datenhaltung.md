# 0002 Datenhaltung

Stand 28.11.2026. Von Claude festgelegt, von Rasmus nicht einzeln bestätigt.

## Festlegung

- Mitgelieferte Rezepte und der Zutatenkatalog liegen als JSON in `data/` und werden in die App gebündelt. Sie werden zur Laufzeit nie verändert.
- Alles, was der Nutzer erzeugt (Plan, Haken und Einträge von Hand auf der Einkaufsliste, Kaufzähler, Vorrat, Rezeptstatus, laufende Timer, Einstellungen, Einmal-Hinweise, eigene Rezepte), ist ein einziges Zustandsobjekt mit Versionsnummer. Es wird als JSON über `@react-native-async-storage/async-storage` auf dem Gerät gespeichert.
- Alle Änderungen laufen über reine Funktionen in `src/lib/zustand.ts`. Sie sind ohne Gerät testbar.
- Die Einkaufsliste wird bei jeder Anzeige aus dem Plan berechnet. Gespeichert werden nur Haken (je Katalogzutat mit Menge, Basiseinheit und letztem Tag), am Planeintrag der Stand der freien Zeilen, Einträge von Hand und der Kaufzähler (Katalogzutaten nach Kennung, eigene Texte nach Text). So kann eine Planänderung sie nicht zerstören (S4-2). Aus diesen Daten leitet eine einzige Funktion (`einkaufsstand` in `src/lib/einkauf.ts`) ab, was die Liste zeigt und was der Abschluss bucht (Datenstand 3, 29.11.2026).
- Ein App-Update ersetzt nur die gebündelten Daten. Der Zustand verweist über Kennungen darauf und bleibt unberührt (S8-2). Verweist ein Planeintrag auf ein Rezept, das es nicht mehr gibt, bleibt er stehen und wird als „nicht mehr verfügbar“ gezeigt. Der Titel ist im Planeintrag nicht gespeichert.

## Warum nicht SQLite

Die Spec spricht von Tabellen. Für die erwartete Datenmenge (einige hundert Einträge) reicht ein Zustandsobjekt, es läuft in Expo Go und in der Web-Vorschau gleich und braucht keine Migrationen je Tabelle.

Hauptnachteil: Der Zustand wird immer ganz geladen und geschrieben. Ab einigen tausend eigenen Rezepten oder mit Synchronisierung zwischen Geräten wird ein Wechsel auf `expo-sqlite` nötig. Die Speicherung steckt deshalb hinter `src/store/speicher.ts`.

## Nachtrag nach der Prüfung durch Gemini (28.11.2026)

- Die Prüfung ging von einer gemeinsamen SQLite-Datenbank für mitgelieferte und eigene Daten aus und verlangte dafür einen Seed-Lauf bei jedem Update. Den braucht es hier nicht, weil mitgelieferte Daten Dateien sind und nie in den Nutzerdaten liegen.
- Jede Änderung am Aufbau des Zustands erhöht `datenstand` (nicht `version`, siehe Nachtrag vom 29.11.2026) und bringt einen Umwandlungsschritt in `ausGespeichertem` mit eigenem Test mit. Vor der ersten Veröffentlichung bleibt es bei Version 1, weil es noch keine gespeicherten Daten bei Nutzern gibt.
- Ein Haken auf der Einkaufsliste speichert die abgehakte Menge statt nur „ja“ (Regel E4).
- Zeitstempel und Löschmarken für einen späteren Abgleich zwischen Geräten werden nicht vorab eingebaut. Sie kommen mit dem Schemaschritt, der den Abgleich einführt.

## Nachtrag nach den Prüfungen durch Codex und Gemini (28.11.2026, Pull Requests 3 bis 13)

- Lesen: `ladeZustand` unterscheidet „noch nichts gespeichert“ von „Lesen gescheitert“. Bei einem Lesefehler oder kaputten Daten wird nichts gespeichert. Was „kaputte Daten“ heißt, grenzt der Nachtrag vom 29.11.2026 ab. Die App zeigt einen Bildschirm mit „Noch einmal versuchen“ und, als ausdrückliche Wahl des Nutzers, „Leer beginnen“.
- Katalog: Gespeicherte Haken, der Vorrat und eigene Rezepte hängen an Kennung und Basiseinheit einer Zutat. Beides bleibt stabil. Ein Snapshot-Test hält den Stand fest, wer ihn ändert, schreibt einen Umwandlungsschritt dazu. Passiert es trotzdem, bricht nichts ab: Die Einkaufsliste nennt die Zeilen, die sie nicht berechnen kann.
- Haken im alten Format (Wahrheitswert statt Menge, nur im Teststand vor Pull Request 6) fallen beim Laden weg. Das ist die einzige Ausnahme von „Umwandlungsschritt je Änderung“ und gilt, weil es vor der ersten Veröffentlichung keine Nutzerdaten gibt. Ein Test sichert dieses Verhalten. Ab der ersten Veröffentlichung verzweigt `ausGespeichertem` nach `version`.
- Tabellen im Zustand (Vorrat, Rezeptstatus, Kaufzähler) werden beim Laden Eintrag für Eintrag geprüft. Ein kaputter Eintrag fällt weg, der Rest bleibt. Das gilt nur, wenn die Grundform stimmt (Nachtrag vom 29.11.2026).
- Freie Zeilen merken sich Stelle und Text (`freiErledigt`), damit zwei gleichlautende Zeilen getrennte Haken haben.

## Nachtrag nach den Prüfungen durch Codex und Gemini (29.11.2026, Pull Request 14)

Beide Prüfungen fanden dieselbe Lücke: Die Spec sagte „Ungültiges wird durch Startwerte ersetzt“, diese Entscheidung „bei kaputten Daten wird nichts gespeichert“, und die Grenze dazwischen fehlte. Im Code führte das zu einem Blocker: Ein gespeichertes JSON-Array oder ein Stand mit unbekannter Version wurde als leerer Zustand geladen und sofort zurückgeschrieben.

- Die Grenze steht jetzt in `docs/spec.md` §2 „Laden der Nutzerdaten“. Kurz: Was die Grundform verletzt (Wurzel kein Objekt, `version` fehlt oder ist unbekannt, `datenstand` ungültig oder neuer, vorhandene Tabelle vom falschen Grundtyp), führt zum Ladefehler und wird nicht angefasst. Nur in gültiger Grundform werden einzelne Einträge und Felder geheilt.
- Umsetzung: `pruefeGrundform` in `src/lib/zustand.ts` ist die erste Stufe und läuft in `ladeZustand` vor `ausGespeichertem`. Die Liste `GRUNDTYPEN` nennt je Tabelle „objekt“ oder „liste“. Wer eine Tabelle hinzufügt, trägt sie dort ein. `ausGespeichertem` bleibt bewusst nachsichtig, weil Tests es als reinen Normalisierer nutzen.
- Zwei Nummern: `version` ist das Grundformat und bleibt 1, solange eine ältere App die Daten noch lesen könnte. `datenstand` zählt die Umwandlungsschritte. Ist eine der beiden höher als bekannt, lädt die App nicht, weil sie unbekannte Felder beim nächsten Speichern abschneiden würde. Das ersetzt die Aussage im Nachtrag vom 28.11.2026, jede Änderung erhöhe `version`.
- Sicherung: Vor „Leer beginnen“ legt `src/store/speicher.ts` die Rohdaten unter `recipster.zustand.v1.sicherung-leer` ab, bevor ein geheilter Stand gespeichert wird, unter `recipster.zustand.v1.sicherung`. Getrennt, damit ein späteres Heilen nie die Kopie vor „Leer beginnen“ überschreibt. Je Schlüssel gibt es nur die jüngste Sicherung. Scheitert die Sicherung beim Heilen, wird trotzdem geladen (Begründung in Spec §2). Ob die App sie wieder einlesen kann, entscheidet sich mit dem ersten Konto- oder Exportthema; vorher ist sie eine Notreserve. Hauptnachteil: einmal zusätzlich so viel Speicher wie der Zustand selbst.
- Ob ein Stand geheilt wurde, erkennt `ladeZustand` am Vergleich der Rohdaten mit dem normalisierten Stand. Damit dieser Vergleich nicht bei jedem Start anschlägt, muss gültiges Gespeichertes das Laden unverändert überstehen. Ein Test hält das für einen benutzten Zustand fest. Dafür bleibt ein abgewähltes „Mag ich nicht“ als `false` stehen. Deshalb speichert `speichereZustand` über `zumSpeichern` ohne die Kochrunde (`kochrunde`, Regel K2), die nur für die laufende Sitzung gilt und beim Laden leer beginnt. Gespeichert hätte sie nach jedem Kochabschluss jeden Neustart wie eine Heilung aussehen lassen und die Sicherung überschrieben (gefunden beim Zusammenführen der fünf Bereiche, 29.11.2026). Tabellen älterer Datenstände (`einkaufAbgehakt`, `einkaufHakenBis`) prüft `pruefeGrundform` über `ALTE_GRUNDTYPEN` genauso.
- Kalendertage werden über `istTag` in `src/lib/datum.ts` geprüft. Ein Tag wie 2026-02-30 passte bisher zum Muster und wurde von der Datumsrechnung in den März verschoben.
- Doppelte Kennungen in Plan, Einträgen von Hand und eigenen Rezepten werden beim Laden auf den ersten Eintrag reduziert, damit eine Aktion nie zwei Einträge trifft.
