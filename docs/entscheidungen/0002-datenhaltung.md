# 0002 Datenhaltung

Stand 28.11.2026. Von Claude festgelegt, von Rasmus nicht einzeln bestätigt.

## Festlegung

- Mitgelieferte Rezepte und der Zutatenkatalog liegen als JSON in `data/` und werden in die App gebündelt. Sie werden zur Laufzeit nie verändert.
- Alles, was der Nutzer erzeugt (Plan, Einkaufsliste, Vorrat, Rezeptstatus, Einstellungen, importierte Rezepte), ist ein einziges Zustandsobjekt mit Versionsnummer. Es wird als JSON über `@react-native-async-storage/async-storage` auf dem Gerät gespeichert.
- Alle Änderungen laufen über reine Funktionen in `src/lib/zustand.ts`. Sie sind ohne Gerät testbar.
- Die Einkaufsliste wird bei jeder Anzeige aus dem Plan berechnet. Gespeichert werden nur Haken (je Katalogzutat mit Menge, Basiseinheit und letztem Tag), am Planeintrag der Stand der freien Zeilen, Einträge von Hand und der Kaufzähler (Katalogzutaten nach Kennung, eigene Texte nach Text). So kann eine Planänderung sie nicht zerstören (S4-2). Aus diesen Daten leitet eine einzige Funktion (`einkaufsstand` in `src/lib/einkauf.ts`) ab, was die Liste zeigt und was der Abschluss bucht (Datenstand 3, 29.11.2026).
- Ein App-Update ersetzt nur die gebündelten Daten. Der Zustand verweist über Kennungen darauf und bleibt unberührt (S8-2). Verweist ein Planeintrag auf ein Rezept, das es nicht mehr gibt, bleibt er stehen und wird als „nicht mehr verfügbar“ gezeigt. Der Titel ist im Planeintrag nicht gespeichert.

## Warum nicht SQLite

Die Spec spricht von Tabellen. Für die erwartete Datenmenge (einige hundert Einträge) reicht ein Zustandsobjekt, es läuft in Expo Go und in der Web-Vorschau gleich und braucht keine Migrationen je Tabelle.

Hauptnachteil: Der Zustand wird immer ganz geladen und geschrieben. Ab einigen tausend eigenen Rezepten oder mit Synchronisierung zwischen Geräten wird ein Wechsel auf `expo-sqlite` nötig. Die Speicherung steckt deshalb hinter `src/store/speicher.ts`.

## Nachtrag nach der Prüfung durch Gemini (28.11.2026)

- Die Prüfung ging von einer gemeinsamen SQLite-Datenbank für mitgelieferte und eigene Daten aus und verlangte dafür einen Seed-Lauf bei jedem Update. Den braucht es hier nicht, weil mitgelieferte Daten Dateien sind und nie in den Nutzerdaten liegen.
- Jede Änderung am Aufbau des Zustands erhöht `version` und bringt einen Umwandlungsschritt in `ausGespeichertem` mit eigenem Test mit. Vor der ersten Veröffentlichung bleibt es bei Version 1, weil es noch keine gespeicherten Daten bei Nutzern gibt.
- Ein Haken auf der Einkaufsliste speichert die abgehakte Menge statt nur „ja“ (Regel E4).
- Zeitstempel und Löschmarken für einen späteren Abgleich zwischen Geräten werden nicht vorab eingebaut. Sie kommen mit dem Schemaschritt, der den Abgleich einführt.

## Nachtrag nach den Prüfungen durch Codex und Gemini (28.11.2026, Pull Requests 3 bis 13)

- Lesen: `ladeZustand` unterscheidet „noch nichts gespeichert“ von „Lesen gescheitert“. Bei einem Lesefehler oder kaputten Daten wird nichts gespeichert. Die App zeigt einen Bildschirm mit „Noch einmal versuchen“ und, als ausdrückliche Wahl des Nutzers, „Leer beginnen“.
- Katalog: Gespeicherte Haken, der Vorrat und eigene Rezepte hängen an Kennung und Basiseinheit einer Zutat. Beides bleibt stabil. Ein Snapshot-Test hält den Stand fest, wer ihn ändert, schreibt einen Umwandlungsschritt dazu. Passiert es trotzdem, bricht nichts ab: Die Einkaufsliste nennt die Zeilen, die sie nicht berechnen kann.
- Haken im alten Format (Wahrheitswert statt Menge, nur im Teststand vor Pull Request 6) fallen beim Laden weg. Das ist die einzige Ausnahme von „Umwandlungsschritt je Änderung“ und gilt, weil es vor der ersten Veröffentlichung keine Nutzerdaten gibt. Ein Test sichert dieses Verhalten. Ab der ersten Veröffentlichung verzweigt `ausGespeichertem` nach `version`.
- Tabellen im Zustand (Vorrat, Rezeptstatus, Kaufzähler) werden beim Laden Eintrag für Eintrag geprüft. Ein kaputter Eintrag fällt weg, der Rest bleibt.
- Freie Zeilen merken sich Stelle und Text (`freiErledigt`), damit zwei gleichlautende Zeilen getrennte Haken haben.
