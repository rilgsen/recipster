# Prüfungen von Codex und Gemini zu Pull Request 3 bis 13, Bewertung je Befund

Stand 28.11.2026. Art der Prüfungen: zwei unabhängige Prüfungen durch andere Anbieter, von Rasmus beauftragt.

- Codex hat die Pull Requests 3 bis 13 am Stand `4d6e377` geprüft, mit eigenen Gegenproben. Urteil: nicht mergen (2 Blocker, 13 wichtige Befunde, 7 Hinweise).
- Gemini (über Antigravity) hat Spec Fassung 2 und den Code auf `s11-codex-rest` rein lesend geprüft und alle 33 Bilder angesehen. Urteil: Spec baureif mit Auflagen, Umsetzung nicht mergen (7 Blocker).

Die Bewertung unten stammt von Claude und ist eine Eigenprüfung. Belegt ist sie durch technische Tests: 408 Unit- und Bildschirmtests, Lint und Typprüfung laufen lokal durch. Am iPhone ist nichts davon geprüft.

Kurzfassung: Die Tabellen fassen beide Berichte in 41 Zeilen zusammen, gleiche Befunde beider Prüfer stehen in einer Zeile. 32 sind übernommen, 5 abgewandelt übernommen, 4 sind nur zum Teil erledigt oder offen (zwei davon warten auf neue Bilder, einer auf den Gerätetest, einer auf neue Rezepte). Abgelehnt ist keiner. Alle Blocker beider Prüfungen sind behoben, bei den Bildern fehlt noch das Neuerzeugen durch Rasmus.

## Blocker

| Befund | Urteil | Was daraus wird |
| --- | --- | --- |
| Codex 1: Lesefehler beim Start überschreibt alle Daten | Übernommen | Das Laden unterscheidet „nichts gespeichert“ von „Lesen gescheitert“. Bei einem Fehler wird nichts gespeichert, die App zeigt „Noch einmal versuchen“ und „Leer beginnen“. Vier Tests mit dem echten Speicheranbieter. |
| Codex 2, Gemini: Teilkauf lässt den offenen Rest verschwinden, Abschluss löscht Haken außerhalb des Zeitraums | Übernommen | Der Abschluss geht von den gespeicherten Haken aus, nicht vom gewählten Zeitraum. Ein wieder offener Posten wird nicht gebucht, sein Haken bleibt. Fünf Tests von Haken bis Vorrat. Regeln E4 und E5 sind in der Spec ergänzt. |
| Gemini: „seit -2 Tagen über der Haltbarkeit“ im Vorrat | Übernommen | Ein gemeinsamer Text für Heute und Vorrat, Test für +2, +1, 0 und -1 Tage. |
| Gemini: Bilder widersprechen der Ernährungsform (Käse auf zwei veganen Nudelgerichten, Brot zur Keto-Shakshuka, ganze Linsen), falscher Keto-Tipp | Übernommen, Bilder offen | Die Motive schließen Käse, Brot und Beilagen jetzt ausdrücklich aus, ein Test prüft das. Der Keto-Satz im Tipp zum Ofen-Feta ist entfernt. Die Bilder selbst muss Rasmus neu erzeugen, siehe unten. |
| Gemini: Hinweis M5 fehlt am Rezept, Muskat fehlt bei den Fischstäbchen | Übernommen | Der Hinweis steht am Rezept, sobald die Portionszahl abweicht. Muskat ist Zutat (eine Prise). |
| Gemini: Chips „Mo“ und „He“ für Morgen und Heute | Übernommen | Die Chips zeigen das Wochentagskürzel, Test dazu. |
| Gemini: „Ei“ lässt sich im Editor nicht zuordnen | Abgewandelt | Die Suche nimmt Wörter ab zwei Buchstaben und stellt den genauen Treffer nach vorn, „Ei“ und „2 Eier“ finden das Ei. Ein eigenes Suchblatt über den ganzen Katalog habe ich nicht gebaut: Die Zeile selbst ist das Suchfeld. Nachteil: Wer eine Zutat unter einem anderen Namen sucht, muss den Text der Zeile ändern. |
| Gemini: Suche findet keine Mehrzahl und keine freien Zeilen, Ernährungsfilter folgt den Einstellungen nicht | Übernommen | Die Suche liest Mehrzahl und freie Zeilen. Die Rezeptliste übernimmt eine geänderte Ernährungsform aus den Einstellungen. |

## Wichtige Befunde

| Befund | Urteil | Was daraus wird |
| --- | --- | --- |
| Rezept aus dem Plan verliert Portionen und Planeintrag (beide) | Übernommen | Planeintrag und Portionen wandern vom Plan über die Rezeptseite bis zu „Fertig gekocht“. Der Zähler am Rezept ändert dann den Planeintrag. |
| Vorschläge zählen Vorrat anders als der Einkauf (beide) | Übernommen | W3 nutzt dieselbe Regel wie E3, jede Zutat zählt einmal. Die Zeile heißt „x von y Zutaten im Haus“. |
| Löffelmengen: Rezept und Einkauf rechnen verschieden, „0 TL“ (beide) | Übernommen | Löffel in Vierteln, nie null, und der Einkauf rechnet mit der gezeigten Menge. Rundungsregel steht in M1. |
| Doppelter Timerstart plant zwei Mitteilungen (Codex) | Übernommen | Der Start ist je Schritt gesperrt, bis die Mitteilung geplant ist. Test mit zwei gleichzeitigen Starts. |
| Timer gehen beim Abbruch von „Fertig gekocht“ verloren, Ausfall der Mitteilung unsichtbar (beide) | Übernommen | Timer enden erst mit der Bestätigung. Die Erlaubnis wird bei Rückkehr in die App und vor jedem Start neu gelesen. Ein Timer ohne Mitteilung sagt das. Der Stummhinweis gilt erst als gesehen, wenn er zu sehen war. |
| Rezeptänderung und laufende Timer (beide) | Abgewandelt | Stabile Schrittkennungen habe ich nicht eingeführt. Stattdessen merkt sich der Timer seine Startdauer, und beim Ändern oder Löschen eines eigenen Rezepts enden seine Timer samt Mitteilungen. Nachteil: Wer während des Kochens das Rezept ändert, muss den Timer neu starten. |
| Katalogupdate blendet Zutaten aus oder bricht die Liste ab (Codex) | Übernommen | Eine fehlende Zutat steht am Rezept, im Kochmodus und auf der Einkaufsliste. Eine nicht mehr umrechenbare Einheit bricht die Liste nicht mehr ab. Kennung und Basiseinheit sind über einen Snapshot-Test festgehalten. Test mit einem echten Wechsel zwischen zwei Katalogen samt Plan, Vorrat, Haken und eigenem Rezept. Haken tragen weiter keine Einheit, dafür ist die Basiseinheit festgeschrieben. |
| Import mit falscher oder ohne Quelle (beide) | Übernommen, Test nur teilweise | Die Quelle ist die Adresse, von der gelesen wurde, und wechselt nur mit einem neuen erfolgreichen Import. Einen Formulartest für beide Fälle gibt es nicht, geprüft ist der Abruf. |
| Import schlägt falsche Zutaten und Mengen vor (Codex) | Übernommen | Nur der ganze Name zählt, das Gebinde gehört zur Zutat, fremde Einheiten werden nicht umetikettiert, die Portionsbasis bleibt (bis 48). Tests für Dosentomaten, veganen Feta, Hafermilch, „1 cup“ und 16 Portionen. Nachteil: Es wird seltener automatisch zugeordnet, der Nutzer wählt öfter selbst. Gepflegte Synonyme gibt es im Katalog noch nicht. |
| Fehlerhafte Seiten blockieren den Import (Codex) | Übernommen, Größe abgewandelt | Das erste brauchbare Rezept zählt, Lesefehler werden zur Meldung, der Ladezustand wird immer zurückgesetzt. Sieben Tests mit nachgestellten Antworten. Die Größe wird über die Längenangabe der Seite vor dem Einlesen geprüft. Nennt die Seite keine Länge, wird weiter erst ganz gelesen und dann abgelehnt. |
| Gleichlautende freie Zeilen teilen einen Haken, „Häufig gekauft“ übersieht freie Zeilen (beide) | Übernommen | Der Schlüssel enthält die Stelle der Zeile. Freie Zeilen zählen bei E6 mit. |
| Muskat, „zweite Banane“, schwache Tests (beide) | Übernommen | Beides korrigiert. Neue Tests: 18 Gewürze je Rezept und ausgeschriebene Anzahlen vor Zutaten. Die Blumenkohlreis-Pfanne hat jetzt Salz. |
| Kalorien ohne „ca.“ in Liste und Vorschlägen (Gemini) | Übernommen | Überall „ca. … kcal“. Die Nachrechnung der Nährwerte bleibt Auflage vor dem Store, siehe unten. |
| Knopf „Zutaten auf die Einkaufsliste“ umgeht das Modell (Gemini) | Übernommen | Der Knopf ist entfernt. Der Weg auf die Liste ist der Wochenplan. |
| Irreführende Texte, Brüche im Editor, HTTP-Fehler als „offline“ (Gemini) | Übernommen | Alle fünf Texte stimmen jetzt. Mengen dürfen 1/2, ¼ oder 1,5 sein, die Tastatur lässt den Schrägstrich zu. Eine eigene Meldung für fehlende Mengen und für abweisende Seiten. |
| Gespeicherte Tabellen ungeprüft, Kaufschranke ungenutzt (Gemini) | Übernommen, Schranke abgewandelt | Vorrat, Rezeptstatus und Kaufzähler werden Eintrag für Eintrag geprüft. Die Kaufschranke baue ich nicht in die Bildschirme ein, solange es kein Preismodell gibt. Der Satz in der Spec sagt das jetzt so. |
| „Bald“-Einträge, doppelter Allergenhinweis, KI-Hinweis fehlt (Gemini) | Übernommen | Die vier Platzhalter sind weg, der Allergenhinweis steht einmal, an jedem Rezeptbild und in den Einstellungen steht „Serviervorschlag, mit KI erzeugt“. |
| Hex-Zeichenkürzel, JSON-LD mit Zeichensatz, „nach Geschmack“ für eigene Rezepte (Gemini) | Übernommen | Alle drei umgesetzt und getestet. |
| Weitere Bildabweichungen: Matjes ohne Apfel und Zwiebel, Extras bei vier Hähnchen- und Rindgerichten (Gemini) | Übernommen, Bilder offen | Motive angepasst. Neu erzeugen muss Rasmus. |
| Große Schrift ungeprüft, S0-2 nicht dokumentiert, Warnfarbe ohne Kontrasttest (beide) | Teilweise, Rest bei Rasmus | Warnfarbe ist im Test. S0-1 und S0-2 stehen in `docs/entscheidungen/0001-technische-grundlage.md`. Die Messungen am Gerät kann nur Rasmus machen. |

## Hinweise

| Befund | Urteil | Was daraus wird |
| --- | --- | --- |
| Texte außerhalb der Sprachdatei (beide) | Übernommen | Datum, Zähler, Mengen, „kcal“, Figur- und Farbnamen liegen in `src/i18n/de.ts`. |
| Branchnamen ohne Story-Kennung (Codex) | Übernommen ab jetzt | Dieser Branch trägt die Kennungen. Die alten Branches benenne ich nicht um, das würde die offenen Pull Requests schließen. |
| „Alles da“ trotz Plan außerhalb des Zeitraums (beide) | Übernommen | Der Leerzustand nutzt denselben gefilterten Plan wie die Liste. |
| Schema-Version schützt keine Migration (Codex) | Abgewandelt | Vor der ersten Veröffentlichung bleibt es bei Version 1. Die Ausnahme für alte Haken ist dokumentiert und getestet. Die Verzweigung nach Version kommt mit der ersten Änderung nach Veröffentlichung. |
| Navigationstest nutzt keine sichtbare Rücknavigation (Codex) | Übernommen | Der Test tippt auf „Fertig“. |
| Geheimnisprüfung ist kein Vollscan des Stapels (Codex) | Übernommen, ungeprüft | Der Workflow läuft zusätzlich von Hand und wöchentlich. Nach der Beschreibung der Gitleaks-Action prüft sie dann den ganzen Verlauf. Beobachten konnte ich das nicht, weil beide Auslöser erst auf `main` gelten. |
| Bildtest lässt fehlende Bilder durch (Codex) | Übernommen | Der Test verlangt Gleichheit von Rezepten und Bildern. Der Platzhalter hat eigene Tests. |
| Fehlerausgabe des Bildskripts zu breit, `--nur` ohne Kennung (Codex) | Übernommen | Ausgegeben werden nur Status, Rezeptkennung und die Fehlerfelder der API. Unvollständige Argumente enden vor dem ersten Aufruf. |
| Mehrzahlformen, Ingwer ohne Einheit, Doseninhalt (Gemini) | Übernommen | Fünf Mehrzahlformen ergänzt, Ingwer zählt in „Stück“, der Doseninhalt steht auf der Einkaufsliste. Die stückigen Tomaten bleiben in Gramm, weil die Rezepte Gramm nennen. |
| Kleiner Platzhalter leer, ungenutzte Datei (Gemini) | Übernommen | Eigene Rezepte zeigen die Kochfigur. `bereich.tsx` ist gelöscht. |
| „Häufig gekauft“ ohne Katalogbezug (Gemini) | In der Spec festgehalten | E6 sagt jetzt, dass ein Tipp immer einen Eintrag von Hand anlegt. |
| Datenmodell, Regeln und Kriterien der Spec (Gemini) | Übernommen | Fassung 3: fehlende Felder, E4 mit E5, W3 mit E3, Rundung, „nach Geschmack“, Pflichtfelder des Editors, fünf Fälle in I4, geschärfte Kriterien S2-2, S2-3, S2-5, S3-4, S4-2, S5-2, S7-2 und S8-2. Der Widerspruch in `0002-datenhaltung.md` ist behoben. |
| Snack ohne Rezepte, nur drei vegane Rezepte (Gemini) | Offen | Snack bleibt für Notizen und eigene Rezepte. Mitgelieferte Snack- und vegane Rezepte gehören ins nächste Rezeptpaket. |

## Was offen bleibt

Bei Rasmus:

- Acht Bilder neu erzeugen, je Bild `npm run bilder -- --nur <Kennung>`, danach `npm run bildliste`: `nudeln-tomatensosse-verstecktes-gemuese`, `linsen-bolognese-vollkornnudeln`, `shakshuka-feta`, `matjes-pellkartoffeln-quark` (diese vier sind nötig), dazu `caprese-haehnchen`, `haehnchen-reis-brokkoli-meal-prep`, `haehnchenschenkel-ofengemuese` und `rinderstreifen-paprika-reis`. Kosten laut Preisliste vom 28.11.2026 rund 0,07 US-Dollar je Bild.
- Gerätetest am aktuellen Stand: zwei Timer gleichzeitig, Sperrbildschirm mit Zeit bis zur Mitteilung, Neustart, abgelehnte Mitteilungen, größte normale Schriftstufe auf Rezeptseite und Kochmodus.
- Merge-Freigabe. Diese Änderungen selbst hat noch kein anderer Anbieter gesehen.

Vor dem Store, nicht vor dem Merge:

- Nährwerte aus einer Nährwerttabelle nachrechnen und die Einordnung „Keto“ daraus ableiten. Gemini schätzt die Zucchini-Lasagne auf 20 bis 24 g Kohlenhydrate je Portion statt 13 g. Nachgerechnet habe ich das nicht.
- Rechtliche Prüfung von Link-Import und KI-Bildern, Seiten für Datenschutz und Hilfe.
- Feinheiten, die Gemini als unklar nennt und die ich nicht entschieden habe: Verschieben über mehr als 14 Tage, Referenzgerät für S8-1, die feste Abdunklung hinter den Blättern.
