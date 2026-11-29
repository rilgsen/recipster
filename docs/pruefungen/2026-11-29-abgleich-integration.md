# Dritte Prüfrunde: Abgleich aller Befunde gegen den Integrationsstand

Stand 29.11.2026. Gegenstand ist der Branch `claude/project-thread-rhjv0w`. Er führt die fünf Bereichs-Pull-Requests 15 bis 19 auf der Basis `s3-s7-codex-befunde-2` zusammen. Grundlage des Abgleichs:

- **Codex**: BMAD-Bericht zum Stand `e528851` (Teil A Spec, Teil B Code), Volltext aus dem Projektchat.
- **Gemini (Antigravity)**: Goldfish-Bericht zum selben Stand. Die Befundkennungen (B1 bis B4, W1 bis W6, H1 bis H3, de.ts-Tabelle) stammen aus der Zuordnung in `2026-11-29-zuordnung-und-bereich-5.md`, dort sind beide Berichte vollständig auf die Bereiche verteilt.

Status: **behoben** heißt, der Befund ist im zusammengeführten Stand so umgesetzt, wie der Prüfer vorschlug, und ein Test hält es fest. **Anders gelöst** heißt, das Problem ist weg, aber mit einer anderen Regel als vorgeschlagen; die Begründung steht in der Spec. **Teilweise** und **offen** sind ehrlich so gemeint.

Wie geprüft: Ich habe jeden Befund am zusammengeführten Code und an der Spec nachgelesen und die zugehörigen Tests gesucht. Für die Nahtstellen zwischen Bereichen gibt es neue Tests in `src/__tests__/zusammenspiel.test.tsx`, jeweils gegengeprüft: Mit zurückgedrehter Korrektur scheitern sie. Das ist eine Eigenprüfung plus technische Tests, kein Prüfer eines anderen Anbieters.

## 1 Beim Zusammenführen gefunden und behoben

| Fund | Behebung |
| --- | --- |
| Die Kochrunde (Bereich 3, nur für die Sitzung gedacht) wurde mitgespeichert. Weil Bereich 1 beim Laden jede Abweichung als Heilung wertet, hätte jeder Neustart nach einem Kochabschluss die Sicherung der Rohdaten überschrieben, auch eine echte aus einer früheren Heilung. | `zumSpeichern` lässt sie beim Speichern weg. Test „speichert die Kochrunde nicht …“. |
| `pruefeGrundform` (Bereich 1) kannte die neue Tabelle `einkaufHaken` (Bereich 2) nicht und die alten Tabellen nicht mehr. Ein alter Stand mit kaputtem Grundtyp wäre still verworfen statt gemeldet worden. | `einkaufHaken` in `GRUNDTYPEN`, alte Tabellen in `ALTE_GRUNDTYPEN`. Test mit drei Fällen. |
| Der Typ von `GRUNDTYPEN` verlangte `kochrunde`, nach dem Zusammenführen ein Typfehler. | `kochrunde` ist ausgenommen, weil sie beim Laden ohnehin verworfen wird. |
| Editor (Bereich 4) gab `formatiereZahl` keine Einheit mit (Regel aus Bereich 5): „2 ½“ statt „2,5“ im Mengenfeld bei Gramm. | Drei Aufrufe mit Einheit. Test am gerenderten Editor. |
| Bereich 2 prüfte Kalendertage mit eigener Funktion, Bereich 1 hatte dafür `istTag`. | Eine Funktion (`istTag`). |
| Bereiche 2 und 3 lösten die leere Fläche im Gekochtblatt doppelt, mit zwei Texten. | Ein Text (`de.gekocht.keineZutaten`), beide Tests nutzen ihn. |
| Chip „Häufig gekauft“ setzte „+“ im Bildschirm. | `de.zeichen.plus`. |
| Zwei Pipeline-Schritte für dieselbe Frist aus ADR 0003, ADR 0003 doppelt. | Ein Schritt, ADR 0003 zusammengefasst. |
| Freie Zeilen: Editor (Bereich 4) und Einkauf (Bereich 2) wirken erst zusammen. | Test über den ganzen Weg: Liste abhaken und abschließen, im Editor eine gleichlautende Zeile davor löschen, Liste prüfen, Text ändern, Stand zurückgesetzt. |
| Laden alter Stände über alle Bereiche (Haken Datenstand 2, freie Zeilen ohne Kennung, alte Timer). | Test: ein Ladevorgang wandelt alles um, ein zweites Laden ändert nichts. |

Testbestand: Basis 446 Tests, Bereiche 480, 489, 478, 486 und 498, Integrationsstand 669. Kein Test ist verloren. Fünf Testnamen der Basis fehlen, weil Bereich 2 und 3 sie bewusst ersetzt haben (Umbenennung mit erweiterter Prüfung, im Diff nachgesehen).

### Unabhängige Prüfung des Integrationsstands

Ein frischer Prüfer ohne Vorwissen (Claude-Agent, kein anderer Anbieter, kein BMAD-Workflow) hat den gesamten Diff gegen `s3-s7-codex-befunde-2` gelesen, die Tests laufen lassen und eigene Wegwerf-Skripte geschrieben. Kein Blocker, ein wichtiger Befund, vier Hinweise. Alle sind behoben, jeweils mit Test, der ohne die Korrektur scheitert:

| Befund | Stufe | Behebung |
| --- | --- | --- |
| Ein eigenes Rezept mit „1/8 TL“ ließ sich im Editor nicht mehr speichern: Das Feld zeigte „0,125“, und das liest `leseMenge` nach I2 als möglichen Tausenderpunkt („Menge fehlt“). „1/3“ wurde zu einer 18-stelligen Zahl, länger als das Feld. | wichtig | `mengeFuersFeld` in `src/lib/import.ts`: Anzeige nach M1, sonst Bruch bis Sechzehntel, immer lesbar und höchstens 7 Zeichen. Test am Editor bis zum gespeicherten Rezept. |
| Laden war bei beschädigten eigenen Rezepten erst im zweiten Durchlauf fertig (Titel und Originalzeile erst getrimmt, dann gekürzt; Timer erst geprüft, dann gerundet). Der zweite Start hätte die Sicherung der Rohdaten überschrieben. | Hinweis | Erst kürzen, dann trimmen; erst runden, dann prüfen; unendliche Zahlen verworfen. Dazu ein Zufallstest mit 300 beschädigten Rezepten. |
| Testname in `kochmodus-timer.test.tsx` versprach einen anderen Ablauf als geprüft. | Hinweis | umbenannt |
| Heute zeigte „ohne Mitteilung“ nur bei abgelehnter, nicht bei nicht verfügbarer Erlaubnis, anders als der Kochmodus (K3, K5). | Hinweis | gleich behandelt, Test |
| Trennzeichen „ · “ stand in sechs Bildschirmen fest im Code (S1-2). | Hinweis | `de.zeichen.trenner` |

## 2 Codex, Teil A (Spec)

| Befund | Status | Wo |
| --- | --- | --- |
| Blocker: Grenze Ladefehler gegen Ersatz (§2, ADR 0002) | behoben | Spec §2 „Laden der Nutzerdaten“ mit Tabelle je Fall, ADR 0002 Nachtrag 29.11. |
| Blocker: Rechenbasis E2/E4, Hakenmodell mit Ende und ohne Menge | behoben | §2 Haken, E2, E4, E5; `einkaufsstand` |
| Blocker: freie Zeilen über Stelle und Text, Zustände | behoben | §2 Rezeptzutat und Planeintrag, E7; `freie_ids`, `freiAbgehakt`, `freiErledigt` |
| Wichtig: M3 mehrere Stückzeilen, Löffelreihenfolge | behoben | M1, M3, E2 (je Zeile runden, umrechnen, summieren) |
| Wichtig: W2 gegen W4, W3 Vorrat gegen unbekannte Zeit | behoben | W2 sperrt nur Vorschläge, W3 Vorrat zuerst |
| Wichtig: Kaufzähler nach Namen, Basiseinheit im Haken | behoben | Kaufzähler nach Kennung, Haken mit Einheit |
| Wichtig: Timer je Kochvorgang, Mitteilungs-ID optional | anders gelöst | Ein Kochvorgang je Rezept statt je Planeintrag (K2, Begründung dort), Mitteilungsstand offen/geplant/keine |
| Wichtig: I2/M2 Portionsbasis über 48 | anders gelöst | Über 48 schlägt der Import 48 vor und verlangt „Portionen stimmen“, rechnet aber nicht um (I2). Entscheidung für Rasmus, siehe Abschnitt 5. |
| Wichtig: M4 feste Mengen in übernommenen Schritten | behoben | M4 gilt für mitgelieferte Rezepte; Hinweis im Editor (Bereich 4) und neu im Kochmodus bei anderer Portionszahl (Integration) |
| Wichtig: I5 ohne Schritte gegen S5-1 | behoben | V2, S5-1, Kochmodus zeigt Zutaten und „Fertig gekocht“ |
| Hinweis: ADR 0001 SQLite, ADR 0002 Kaufzähler, ADR 0003 Frist | behoben | ADRs nachgezogen, Frist als Pipeline-Schritt ab 01.02.2027 |
| Zusatzumfang: sichtbare Tags, erledigter Eintrag beim ungeplanten Kochen, Filter in „Aus Rezepten wählen“ | anders gelöst | In die Spec aufgenommen statt zurückgebaut. Rasmus kann widersprechen. |

**Grenzfälle zu den Regeln**

| Regel | Status | Kurz |
| --- | --- | --- |
| M1 g/ml als Bruch | behoben | immer dezimal, auch im Editor |
| M2 gekochter Planeintrag über Kochlink | behoben | zählt nicht als Planeintrag, neuer erledigter Eintrag |
| M3 Stückzutat zweimal | behoben | je Zeile, Spec begründet |
| M4 importierter Schritt mit fester Menge | behoben | Hinweis in Editor und Kochmodus, Text bleibt |
| M5 Hinweis hinter „Zutaten anzeigen“ | behoben | über dem ersten Schritt |
| W1 Ernährung aus altem Importentwurf | behoben | neuer Abruf setzt den ganzen Entwurf zurück |
| W2 Verschieben auf Tag mit demselben Rezept | behoben | erlaubt, „schon geplant“ markiert |
| W3 unbekannte Zeit mit mehr Vorrat | behoben | Vorrat geht vor |
| W4 falscher Grund im leeren Zustand | behoben | genau ein Grund, eigener Text |
| W5 technische Kennung in den Einstellungen | behoben | „Rezept nicht mehr verfügbar“ |
| E1 Mitternacht | behoben | `useHeute` springt um, Kaufdatum beim Tippen |
| E2 teils mit, teils ohne Menge | behoben | „+ nach Bedarf“ am Posten |
| E3 Teilhaken und „vorhanden“ | behoben | Haken wird entfernt |
| E4 Rohbedarf im selben Anzeigewert | behoben | Vergleich auf der angezeigten Menge |
| E5 unterschiedliche Hakenfristen | behoben | Lücken je Zutat |
| E6 Ei gegen Eier | behoben | Einzahl und Mehrzahl |
| E7 gleichlautende Zeile gelöscht | behoben | stabile Kennung, Test über Editor und Liste |
| V1 Vorratscheck mit kürzerer Frist | behoben | dieselbe Frist je Zutat |
| V2 Rezept ohne Schritte | behoben | direkter Abschluss |
| V3 Kaufdatum 2026-02-30 | behoben | `istTag` überall |
| K1 Wachhalten auf Fehleransicht | behoben | nur beim Kochen |
| K2 Sperre je Startgeneration | anders gelöst | Kochrunde im Reducer, keine Modulsperren mehr |
| K3 erneut erteilte Erlaubnis | behoben | eigener Hinweis „wieder an“, nächster Tipp startet |
| K4 Figurname für VoiceOver | behoben | „Tipp von Kürbis“ |
| I1 mehrere Rezeptknoten | behoben | Kennung oder Auswahl |
| I2 „4 Portionen oder 2 Portionen“ | behoben | unsicher, Bestätigung nötig |
| I3 Originaltext nach dem Lösen | behoben | `original` gespeichert |
| I4 keine verwendbare Endadresse | behoben | sechster Fall `herkunft` |
| I5 fehlende Katalogzutat im Editor | behoben | sichtbar, nichts geht verloren |

## 3 Codex, Teil B (Code)

| Befund | Status | Wo |
| --- | --- | --- |
| Blocker: Start überschreibt Daten (Array, Version) | behoben | `pruefeGrundform` vor dem Normalisieren, Ladefehler ohne Schreiben |
| Blocker: Ernährung aus altem Importentwurf | behoben | siehe W1 |
| Wichtig: Einkaufsabschluss doppelt und Frist | behoben | Abschluss aus dem gespeicherten Stand, doppelt bucht einmal |
| Wichtig: Rezeptbearbeitung und freie Haken | behoben | `freieZeilenNachAenderung`, Integrationstest |
| Wichtig: Timer und Mitteilung laufen auseinander | anders gelöst | Abgleich aus dem gespeicherten Zustand statt Sperren (`timerabgleich.tsx`) |
| Wichtig: Import verändert Ware und Menge, Bruch-Kürzel | behoben | Positivliste, vollständige Kürzel |
| Wichtig: verspätete Importantwort | behoben | Rückfrage statt Überschreiben |
| Wichtig: Speicherwarnung in Modals | behoben | jedes Blatt und jedes Stack-Modal (S8-4) |
| Hinweis: fehlende Regeltests M5, E2 g/ml, W2 +6/+7, W3 Titel, E6 mehr als acht | behoben | `bereich-5-regeln`, `einkauf-regeln` |
| Hinweis: Testnamen versprechen mehr (Löffel, „nicht sichtbar“, Timer) | behoben | erweitert oder umbenannt |
| Hinweis: Redirect bis zum gespeicherten Rezept | behoben | Bis dahin prüften die Tests nur das Abrufergebnis. Neu: Test am Editor bis zum gespeicherten Quellenlink (`zusammenspiel.test.tsx`). |
| Hinweis: Mahlzeiten, Ernährungsformen, + und ✕ außerhalb von de.ts | behoben | `de.begriffe`, `de.zeichen`, auch im Editor von Bereich 4 und im Einkaufs-Chip |
| Hinweis: `npm run check` bricht am ESLint-Cache ab | behoben | `scripts/check.mjs`, Lint ohne Cache, alle drei Schritte laufen immer. Unter Windows nicht nachgeprüft. |
| „Früher als behoben“, sechs Zeilen | behoben | Haken mit Ende, Frist je Zutat, stabile Zeilen, gemischte Klammern und Portionen, Erlaubnis-Hinweis, Texte |

## 4 Gemini (Goldfish)

| Befund | Status | Wo |
| --- | --- | --- |
| B1 paralleler Modalwechsel | behoben, am Gerät ungeprüft | `Blatt` meldet `onGeschlossen`, Folgeaktion erst danach |
| B2 Rundung E2/E4 | behoben | wie Codex E4 |
| B3 Hakenmodell, Kaufzähler | behoben | wie Codex Teil A |
| B3 Ladefehler gegen Feld-Ersatz | behoben | wie Codex Blocker |
| B4 Figuren, Farbwelten, Abteilungen, S1-2 | behoben | Anhang A und B, Test hält Spec und Code gleich |
| B4 I4-Meldungen, Import-Schwellen, Formularfelder | behoben | I1 bis I5 |
| B4 Rezept ohne Schritte | behoben | V2, S5-1 |
| W1 Klammer-Bypass | behoben | Positivliste |
| W2 unsichtbarer Haken | behoben | E3, E5 |
| W3 Editor bei fehlender Katalogzutat | behoben | I5 |
| W4 KI-Hinweis an Listenbildern | behoben | Zeichen „KI-Bild“, VoiceOver |
| W5 Verschieben ab Woche 3 | behoben | wochenweise blätterbar |
| W6 E1-Grenzen, Kaufdatum beim Ausbuchen | behoben | E1, V2 |
| W6 W2-Grenzen, W3-Maß, S8-1, Nährwerte und Pflichthinweise | behoben | W2, W3, S8-1, S8-3 |
| W6 V2-Abbruch und Timer, K3-Erlaubnisstand | behoben | K2, K3 |
| H1 g/ml als Bruch | behoben | M1 |
| H2 feste Breiten | teilweise | Mindestmaße statt fester Maße; Dynamic Type nur am Gerät prüfbar |
| H3 JSON-Array | behoben | Ladefehler |
| H3 „0 nach Geschmack“ | behoben | I3 |
| H3 leere Chipfläche im Gekochtblatt | behoben | erklärender Text |
| H3 „Häufig gekauft“ löscht Eingabe | behoben | Text bleibt |
| H3 Hinweisstil ohne Farbe | behoben | gedämpfte Farbe |
| H3 Rest anderer Timer, Hinweis nach Neustart | behoben | `anzeigeRest`, K5 „Laufende Timer“ auf Heute |
| de.ts: „nur solange die App offen ist“ | behoben | Texte korrigiert |
| de.ts: „letzte 14 Tage“ | behoben | 14 Tage davor, 6 danach |
| de.ts: „Deine Liste ist leer“, Rest-Text | behoben | |
| de.ts: „Es fehlt noch ein Titel …“ | behoben | eigene Meldungen für Titel, Inhalt, Menge |
| de.ts: „nicht mehr vorhanden“ | behoben | „nicht mehr verfügbar“ |

## 5 Offen oder von Rasmus zu entscheiden

Nicht geändert, weil es Produktentscheidungen sind:

1. Überschrift des Tipps nennt die Figur („Tipp von Kürbis“) statt „Tipp vom Koch“. Grund: VoiceOver sagt so, wer spricht.
2. Ein Timer, dessen Mitteilung nicht geplant werden konnte, bleibt dauerhaft „ohne Mitteilung“, auch wenn die Erlaubnis zurückkommt.
3. Alte Einkaufshaken laufen nie ab, ihr Ende wird nur verlängert.
4. Ab 48 Portionen rechnet der Import nicht automatisch um, die Mengen gelten für die Portionszahl der Seite.
5. Die iOS-Frage nach Mitteilungen erscheint schon beim Öffnen des Kochmodus, auch ohne Timer.
6. Speichern eines eigenen Rezepts beendet seinen Kochvorgang auch ohne inhaltliche Änderung (K2).

Nicht in diesem Stand prüfbar: iPhone-Verhalten nativer Modals, Dynamic Type, VoiceOver, Mitteilungen am Gerät, `npm run check` unter Windows.
