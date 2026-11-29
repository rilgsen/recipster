# Dritte Prüfrunde zu PR 14: Zuordnung aller Befunde und Bereich 5

Stand 29.11.2026. Grundlage sind zwei Berichte zum Stand `e528851` auf `s3-s7-codex-befunde-2`, die Rasmus am 29.11.2026 in den Projektchat gestellt hat:

- **Codex**: BMAD-Prüfung (bmad-review mit den Linsen adversarial und edge-case-hunter, danach bmad-code-review). Urteil: Spec Fassung 3 nicht baureif, Umsetzung nicht mergen.
- **Gemini (Antigravity)**: Goldfish-Prüfung mit zwei frischen EGM-Subagenten. Urteil: Spec baureif mit Auflagen, Umsetzung mergen mit Auflagen.

Die Befunde wurden auf fünf parallel arbeitende Bereiche verteilt. Jeder Bereich arbeitet auf einem eigenen Branch mit eigenem Pull Request gegen `s3-s7-codex-befunde-2`.

| Nr. | Bereich |
| --- | --- |
| 1 | Laden und Speichern |
| 2 | Einkauf und Vorrat |
| 3 | Kochmodus und Timer |
| 4 | Import und Rezept-Editor |
| 5 | Planung, Mengen, Vorschläge, Oberfläche und alles Übrige |

## 1 Doppelte Befunde

Diese Befunde nennen beide Berichte oder ein Bericht mehrfach. Sie werden je einmal bearbeitet.

| Zusammengeführt | Codex | Gemini | Bereich |
| --- | --- | --- | --- |
| g und ml unter 10 als Bruch statt Dezimalzahl | Grenzfall M1 | H1 | 5 |
| Gemeinsame Rechenbasis für Anzeige, Haken und Rest (E2 gegen E4) | Spec-Blocker 2, Grenzfall E4 | B2 | 2 |
| Haken-Datenmodell ohne Enddatum, mengenlose Haken, vorläufige Haken freier Zeilen | Spec-Blocker 2 und 3, „früher als behoben“ Zeile 1 | B3 (erster Teil) | 2 |
| Grenze zwischen Ladefehler und Feld-Ersatz (§2 Zeile 64, ADR 0002, S8-2) | Spec-Blocker 1 | B3 (letzter Teil) | 1 |
| Gespeichertes JSON-Array oder unbekannte Version überschreibt Daten | Code-Blocker 1 | H3 erster Punkt | 1 |
| Freie Zeilen hängen an Stelle und Text, Bearbeiten verschiebt Haken | Spec-Blocker 3, Code „Rezeptbearbeitung“, Grenzfall E7, „früher als behoben“ Zeile 3 | – | 2 |
| Kaufzähler über Namen statt Kennung, Katalogtexte in Nutzerdaten | Spec „Wichtig“ E5/E6, Grenzfall E6 | B3 (Kaufzähler) | 2 |
| Abschlussfrist für unberechenbaren Bedarf je Zutat | Code „Einkaufsabschluss“, Grenzfall E5, „früher als behoben“ Zeile 2 | – | 2 |
| Unsichtbarer Haken nach „Vorrat prüfen → Habe ich“ | Grenzfall E3 | W2 | 2 |
| Neuer Import übernimmt Ernährungsformen des alten Entwurfs | Code-Blocker 2, Grenzfall W1 | – | 4 |
| Klammer mit Größenangabe umgeht die Warenprüfung | Code „Import“, „früher als behoben“ Zeile 4 | W1 | 4 |
| Fehlende Katalogzutat im Editor, Eingabe geht verloren | Grenzfall I5 | W3 | 4 |
| Rezept ohne Schritte hat keinen Kochabschluss | Spec „Wichtig“ I5/S5-1, Grenzfall V2 | B4 (I5, 0 Schritte) | 3 |
| Mehrere Stückzeilen derselben Zutat, Reihenfolge bei Löffeln | Spec „Wichtig“ M3, Grenzfall M3 | – | 5 |
| Grund im leeren Vorschlag, Text zu den „letzten 14 Tagen“ | Grenzfall W4 | de.ts-Tabelle Zeile 82 | 5 |
| Sichtbare Texte außerhalb von de.ts | Hinweis AGENTS.md, „früher als behoben“ Zeile 6 | – | 5 |
| Erneut erteilte Erlaubnis überspringt den Hinweis | Grenzfall K3, „früher als behoben“ Zeile 5 | – | 3 |
| Feste Breiten bei großer Schrift | – | H2, S8-1 | 5 |

## 2 Zuordnung aller Befunde

### Codex, Teil A (Spec)

| Befund | Bereich |
| --- | --- |
| Blocker: Ladegrenze §2 gegen ADR 0002 | 1 |
| Blocker: Rechenbasis E2/E4, Hakenmodell | 2 |
| Blocker: Kennung und Zustände freier Zeilen | 2 |
| Wichtig: M3 mehrere Stückzeilen, Löffelreihenfolge in E2 | 5 (Regel M1/M3), E2-Wortlaut 2 |
| Wichtig: W2 gegen W4, W3 Vorrat gegen unbekannte Kochzeit | 5 |
| Wichtig: Kaufzähler über Namen, Basiseinheit im Haken | 2 |
| Wichtig: Timer je Kochvorgang, optionale Mitteilungs-ID | 3 |
| Wichtig: I2/M2 Portionsbasis, M4 Mengen in freien Schritten | 4 |
| Wichtig: I5 ohne Schritte gegen S5-1 | 3 |
| Hinweis: ADR 0001 SQLite, ADR 0002 Kaufzähler | 1 |
| Hinweis: ADR 0003 Ausnahmen ohne Termin und Zuständigkeit | 5 |
| Grenzfälle M1, M3, W2, W3, W4, W5 | 5 |
| Grenzfall M2 (gekochter Planeintrag über Kochlink erneut abgeschlossen) | 3 |
| Grenzfall M4 (Import-Schritt mit fester Menge) | 4 |
| Grenzfall M5 (Hinweis im Kochmodus hinter „Zutaten anzeigen“) | 3, Test vom Planeintrag über die Rezeptseite: 5 |
| Grenzfall W1 | 4 |
| Grenzfälle E1 bis E7, V1 | 2 |
| Grenzfall V2 (ohne Schritte) | 3 |
| Grenzfall V3 (Kaufdatum 2026-02-30) | 1 |
| Grenzfälle K1 bis K4 | 3 |
| Grenzfälle I1 bis I5 | 4 |
| Zusatzumfang: sichtbare Tags, erledigter Planeintrag bei ungeplantem Kochen, Filter in „Aus Rezepten wählen“ | 5 |

### Codex, Teil B (Code)

| Befund | Bereich |
| --- | --- |
| Blocker: Start überschreibt Daten (Array, Version) | 1 |
| Blocker: Ernährungsformen aus altem Importentwurf | 4 |
| Wichtig: Einkaufsabschluss doppelt, Frist | 2 |
| Wichtig: Rezeptbearbeitung und freie Haken | 2 |
| Wichtig: Timer und Mitteilung laufen auseinander | 3 |
| Wichtig: Import verändert Ware und Menge, Bruch-Entities | 4 |
| Wichtig: verspätete Importantwort | 4 |
| Wichtig: Speicherwarnung in Modals nicht erreichbar | 5 |
| Hinweis: fehlende Regeltests M5, W2, W3 | 5 |
| Hinweis: fehlende Regeltests E2 (g/ml), E6 (mehr als acht) | Tests in eigener Datei: 5, Code: 2 |
| Hinweis: Löffeltest prüft keinen Einkaufswert | 5 |
| Hinweis: Abschlusstest „nicht sichtbar“ | 2 |
| Hinweis: Timertest „merkt die Mitteilung beim Start“ | 3 |
| Hinweis: Redirect-Test bis zum gespeicherten Rezept | 4 |
| Hinweis: Mahlzeiten, Ernährungsformen, + und ✕ nicht aus de.ts | 5 |
| Hinweis: `npm run check` scheitert am ESLint-Cache | 5 |

### Gemini

| Befund | Bereich |
| --- | --- |
| B1 paralleler Modalwechsel | 5 |
| B2 Rundung E2/E4 | 2 |
| B3 Hakenmodell, Kaufzähler | 2 |
| B3 Ladefehler gegen Feld-Ersatz | 1 |
| B4 Figuren, Farbwelten, Abteilungsreihenfolge, S1-2 | 5 |
| B4 I4-Meldungen, Import-Schwellen, Formularfelder | 4 |
| B4 Rezept ohne Schritte | 3 |
| W1 Klammer-Bypass | 4 |
| W2 unsichtbarer Haken | 2 |
| W3 Editor bei fehlender Katalogzutat | 4 |
| W4 KI-Hinweis an den Listenkacheln | 5 |
| W5 Verschieben ab Woche 3 | 5 |
| W6 E1-Grenzen, Kaufdatum beim Ausbuchen | 2 |
| W6 W2-Grenzen, W3-Maß, S8-1-Kriterien, Abnahmekriterien für Nährwerte und Pflichthinweise | 5 |
| W6 V2-Abbruch und Timer, K3-Erlaubnisstand | 3 |
| H1 g/ml als Bruch | 5 |
| H2 feste Breiten | 5 |
| H3 JSON-Array | 1 |
| H3 „0 nach Geschmack“ im Editor | 4 |
| H3 leere Chipfläche im Gekochtblatt | 2 |
| H3 „Häufig gekauft“ löscht Eingabe | 2 |
| H3 fehlende Farbe im Hinweisstil der Rezeptseite | 5 |
| H3 Rest anderer Timer nicht begrenzt, kein Hinweis auf laufende Timer nach Neustart | 3 |
| de.ts: Timer „nur solange die App offen ist“ | 3 |
| de.ts: „letzte 14 Tage“ | 5 |
| de.ts: „Deine Liste ist leer“, „bleiben offen, weil ein Rest fehlt“ | 2 |
| de.ts: „Es fehlt noch ein Titel …“ | 4 |
| de.ts: „nicht mehr vorhanden“ statt „nicht mehr verfügbar“ | 5 |

## 3 Bereich 5: Bewertung je Befund

Wird mit dem Pull Request des Bereichs 5 ausgefüllt.
