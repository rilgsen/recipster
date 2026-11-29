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

Jeder Befund wurde vor dem Fix mit einem Test nachgestellt, der ohne den Fix scheitert. Bei den Bildschirmtests ist das geprüft, indem jeder Fix einzeln zurückgedreht und der Test erneut ausgeführt wurde. Tests: `src/__tests__/bereich-5-regeln.test.ts`, `bereich-5-bildschirme.test.tsx`, `bereich-5-texte.test.tsx`.

| Befund | Bewertung | Umsetzung |
| --- | --- | --- |
| M1: g und ml unter 10 als Bruch (Codex, Gemini H1) | Berechtigt | `formatiereZahl` zeigt g und ml immer dezimal. Spec M1 sagt es ausdrücklich, auch die kleinste Anzeige 0,1. |
| M1/M3: Reihenfolge bei Löffeln, mehrere Stückzeilen derselben Zutat (Codex) | Spec unklar, Code war schon so | Festgelegt: je Zeile runden, wie das Rezept sie zeigt, dann umrechnen, dann summieren. Begründung in M3. Mit Bereich 2 abgestimmt, einkauf.ts bleibt unverändert. |
| Löffeltest prüft keinen Einkaufswert (Codex) | Berechtigt | Neuer Test rechnet bis zur Einkaufsliste: zwei Zeilen ¼ TL Salz ergeben 3 g, nicht 4 g. |
| M5 ohne Test (Codex) | Berechtigt | Test vom Planeintrag (4 Portionen) über die Rezeptseite in den Kochmodus: Hinweis sichtbar, Timer bleibt 4:00. Die Sichtbarkeit des Hinweises im Kochmodus selbst gehört Bereich 3. |
| W2 gegen W4, Grenzen +6/+7 (Codex, Gemini W6) | Spec unklar | W2 gilt nur für Vorschläge, beide Grenzen eingeschlossen, auch gekochte Einträge und andere Mahlzeiten. Tests für −15, −14, 0, +6, +7. |
| W2: Verschieben auf einen Tag mit demselben Rezept (Codex) | Berechtigt | Erlaubt, aber der Tag zeigt „schon geplant“, mit eigenem Text für VoiceOver und Hinweis. |
| W3: Vorrat gegen unbekannte Kochzeit, Titelentscheid, Maß (Codex, Gemini W6) | Spec unklar, Code war schon so | Vorrat zuerst (absolute Zahl), unbekannte Zeit nur bei gleichem Vorrat hinten, dann Titel. Tests für alle drei. |
| W4: falscher Grund im leeren Zustand, „letzte 14 Tage“ (Codex, Gemini) | Berechtigt | `vorschlaege` gibt den ausschlaggebenden Grund zurück (keine Rezepte zur Mahlzeit, Ernährung, „Mag ich nicht“), je ein Text. Der Text zur gelockerten Sperre nennt jetzt 14 Tage davor und 6 danach. Eigene Suche: Der Hinweis riet zur Notiz, die war aber vom leeren Vorschlag aus nicht erreichbar. Jetzt gibt es dort den Knopf. |
| W5: technische Kennung in den Einstellungen (Codex) | Berechtigt | „Rezept nicht mehr verfügbar“, Zurücknehmen geht weiter. |
| „nicht mehr vorhanden“ statt „nicht mehr verfügbar“ (Gemini) | Berechtigt | Text an die Spec angeglichen. |
| Paralleler Modalwechsel (Gemini B1) | Berechtigt als Risiko | `Blatt` meldet über `onGeschlossen`, wenn es ganz zu ist (iOS `onDismiss`, sonst sofort, auf iOS spätestens nach 700 ms). Eintragsblatt (Rezept, Kochen, Fertig gekocht), Planblatt (Aus Rezepten wählen) und Gekochtblatt (Kochmodus verlassen) öffnen erst dann weiter. Verspätete Meldungen eines früheren Schließens zählen nicht. Am echten iPhone nicht geprüft. |
| Speicherwarnung in Modals nicht erreichbar (Codex) | Berechtigt | Warnung samt Knopf steht in jedem Blatt und über `screenLayout` in jedem Stack-Modal. Neues Kriterium S8-4. |
| Verschieben ab Woche 3 (Gemini W5) | Berechtigt | Auswahl beginnt in der Woche des Eintrags und lässt sich wochenweise blättern, von heute (oder dem eigenen früheren Tag) bis zum letzten Tag der Seite Woche. |
| KI-Hinweis an den Listenkacheln (Gemini W4) | Berechtigt | Zeichen „KI-Bild“ auf jedem Listenbild, VoiceOver liest den vollen Hinweis. S2-5 entsprechend genauer. Platzhalter tragen kein Zeichen. |
| Feste Breiten bei großer Schrift (Gemini H2) | Teilweise | Mindestmaße statt fester Maße bei Mengenspalte, Schrittnummern (Rezeptseite und Editor), Zählerknöpfen, Hakenkasten. Die Speicherwarnung bricht bei großer Schrift um. `minWidth: 96` in der Kochauswahl ist schon ein Mindestmaß und bleibt. Dynamic Type lässt sich in Tests nicht nachstellen, das prüft Rasmus am Gerät. |
| Sichtbare Texte außerhalb von de.ts (Codex) | Berechtigt | Mahlzeiten, Ernährungsformen und Schwerpunkte über `de.begriffe`, Zeichen (+, −, ✕, ✓, ‹, ›) über `de.zeichen`. Eigene Suche fand zusätzlich die Pfeile und das Plus der Woche und das Häkchen. Ein Test ersetzt die Texte in de.ts und prüft fünf Bildschirme. Pfeil-Knöpfe haben jetzt einen Namen für VoiceOver statt nur eines Hinweises. |
| Hinweisstil der Rezeptseite ohne Farbe (Gemini H3) | Berechtigt | Gedämpfte Farbe und Zeilenhöhe, Test prüft die Farbe. |
| Zusatzumfang: sichtbare Tags, erledigter Planeintrag bei ungeplantem Kochen, Filter in „Aus Rezepten wählen“ (Codex) | In die Spec aufgenommen | Alle drei sind gewollt und begründet (Abschnitt 3, „Von Hand planen und Verschieben“ und „Einordnung“). Zurückbauen wäre ein Rückschritt. Rasmus kann widersprechen. |
| Figuren, Farbwelten, S1-2 zirkulär, Abteilungsreihenfolge (Gemini B4) | Berechtigt | Anhang A (18 Kochwelten mit Farbwerten, Grundfarben, Schriften) und Anhang B (Abteilungen). Ein Test hält Spec und Code gleich. |
| S8-1-Kriterien, fehlende Abnahmekriterien Nährwerte und Pflichthinweise (Gemini W6) | Berechtigt | S8-1 nennt xxxLarge, Mindestmaße und die WCAG-Grenze für große Schrift. Neues Kriterium S8-3 mit Test. |
| ADR 0003 ohne Termin und Zuständigkeit (Codex) | Berechtigt | Termin, Zuständigkeit und ein Pipeline-Schritt, der ab 01.02.2027 schon bei „moderate“ scheitert. |
| `npm run check` bricht am ESLint-Cache ab (Codex) | Berechtigt | `npm run lint` schreibt keinen Cache mehr (`expo lint --no-cache`). |
| E2- und E6-Tests (Codex) | Abgegeben | An Bereich 2, weil dort Listenrundung und Kaufzähler umgebaut werden. |

**Nicht in diesem Bereich geprüft:** das Verhalten nativer iOS-Modals, Dynamic Type und VoiceOver am Gerät. Die Kopfzeile der Spec („Fassung 3“) bleibt unverändert, damit die fünf Pull Requests nicht an derselben Zeile kollidieren. Sie wird beim Zusammenführen auf Fassung 4 gesetzt.

## 4 Unabhängige Durchsicht des Diffs

Ein frischer Prüfer (eigener Claude-Agent ohne Vorwissen, also nicht ein anderer Anbieter) hat den Diff dieses Bereichs kritisch gelesen. Eingearbeitet, jeweils mit einem Test, der ohne den Fix scheitert:

| Fund des Prüfers | Umsetzung |
| --- | --- |
| Die Verschiebe-Auswahl behielt nach Schließen und erneutem Öffnen die geblätterte Woche | Jedes Schließen des Eintragsblatts setzt sie zurück. |
| Öffnet ein Blatt neu, bevor iOS das alte Schließen meldet, lief beim nächsten Schließen die alte Folgeaktion (Rezept öffnen, „Aus Rezepten wählen“) | Eintragsblatt und Planblatt vergessen die alte Absicht beim Öffnen. |
| Die Rezeptkarte ist für VoiceOver ein Element, der KI-Hinweis des Bildes darin wurde nicht vorgelesen | Das Label der Karte enthält den Hinweis. Der Test prüft das Label der Karte. |
| Spec: Startpunkt beim Verschieben vergangener Einträge, kleinste Anzeige nur bei g und ml, Audit-Stufe ab 01.02.2027 in S1-3, Reihenfolge S8-2 bis S8-4, „Einplanen“ auf der Rezeptseite bietet 14 Tage | In der Spec ergänzt. Verweise im Code von S8-2 auf S8-4 korrigiert. |
| ADR 0003: Datum steht an zwei Stellen | Die ADR sagt, dass beide zusammen geändert werden. |
| Testnamen versprachen mehr, als sie prüften | Umbenannt, die Planzeile wird ausdrücklich geprüft. |

Nicht übernommen, mit Grund:

- „0 Min.“ bei fehlender Zeit: `de.rezept.minuten(0)` liefert einen leeren Text, die Listen filtern ihn heraus.
- Einheiten g, ml, EL und TL stehen weiter wie in den Daten. Es sind deutsche Abkürzungen, eine Übersetzung kommt erst mit einer zweiten Sprache. Trennzeichen wie „ · “ gelten ebenso nicht als Text.
- Die 700 ms Reserve für das iOS-Schließen und die festen Farben des KI-Zeichens (weiß auf halbdurchsichtigem Schwarz, damit es auf jedem Bild lesbar ist) sind bewusst so.

Funde in fremden Dateien gingen an die zuständigen Bereiche: an Bereich 4 die Einheit bei `formatiereZahl` und feste Maße im Editor, an Bereich 2 das Plus bei „Häufig gekauft“ und das feste Maß des Entfernen-Knopfs im Einkauf.
