# Spec: Recipster, erste Version

Stand 28.11.2026, Fassung 3. Von Rasmus am 28.11.2026 zum Bau freigegeben („bau die volle Version“). Fassung 2 arbeitet die unabhängige Prüfung durch Gemini vom 28.11.2026 ein (`docs/pruefungen/2026-11-28-gemini-spec.md`). Fassung 3 arbeitet die zweite Prüfung durch Gemini und die Prüfung der Pull Requests 3 bis 13 durch Codex ein (`docs/pruefungen/2026-11-28-codex-gemini-pr3-13.md`).

Die erste Version liefert Rezepte, Wochenplan, Einkaufsliste, Vorrat und Kochmodus für das iPhone, ohne Konto und ohne Server. „Recipster“ ist ein Arbeitstitel (Rasmus, 28.11.2026). Der endgültige Name wird vor dem Store entschieden, gemerkte Kandidaten sind „Leckr“ und „Crispee“.

## 1 Ziel, Nichtziele, Abnahmeweg

**Ziel:** Eine Person plant in wenigen Minuten die Essen einer Woche, bekommt daraus eine Einkaufsliste ohne doppelte Einkäufe und wird beim Kochen Schritt für Schritt geführt. Die Rezepte bedienen vier Schwerpunkte: Fitness, Keto, Fisch und Familie.

**Nichtziele der ersten Version**

- Konto, Anmeldung, Synchronisierung, geteilter Haushalt
- Händler, mehrere Einkaufslisten, Preise, Budget
- Import aus Instagram, TikTok oder Foto
- Bewertungen für Gesundheit oder Nachhaltigkeit
- Allergenfilter und Filter für Unverträglichkeiten wie glutenfrei oder laktosefrei. Die App weist beim ersten Start und in den Einstellungen darauf hin, dass sie Allergene nicht prüft.
- Wechsel des App-Icons und Timer auf dem Sperrbildschirm (Live Activities). Beides braucht eigenen nativen Code und kommt frühestens mit dem ersten eigenen Build.
- Bezahlfunktionen in der ersten Testfassung. Die App soll kommerziell werden, deshalb wird der Aufbau so angelegt, dass sich einzelne Funktionen später hinter einen Kauf legen lassen.
- Zweite Sprache. Alle Texte liegen aber in einer Sprachdatei, nicht im Code.
- Android

**Abnahmeweg**

1. Jeder Bauschritt aus Abschnitt 4 ist eine Story mit den dort genannten Kriterien.
2. Die Rechenregeln aus Abschnitt 3 haben automatische Tests, die bei jedem Pull Request laufen.
3. Du nimmst jeden Bauschritt auf deinem iPhone ab, anfangs über Expo Go, später über TestFlight. Alles in dieser Spec läuft in Expo Go. TestFlight braucht das Apple-Entwicklerkonto (Abschnitt 5).
4. Vor jedem Merge prüft ein anderer Anbieter als der Autor den Code gegen die Kriterien aus Abschnitt 4, die Regeln aus Abschnitt 3 und ihre Randfälle. Ein offener Befund der Stufe Blocker verhindert den Merge.

## 2 Datenmodell

Es gibt zwei getrennte Datenbestände. Diese Trennung ist die Grundlage für Updates, eine spätere zweite Sprache und einen späteren Abgleich.

- **Mitgelieferte Daten** (Zutatenkatalog, Rezepte) sind Dateien in der App. Sie werden zur Laufzeit nie geändert. Ein App-Update ersetzt sie vollständig.
- **Nutzerdaten** (Plan, Vorrat, Haken, Einstellungen, eigene Rezepte) liegen als ein versioniertes Objekt auf dem Gerät. Sie verweisen auf mitgelieferte Daten nur über Kennungen.

| Tabelle | Wichtigste Felder | Bestand |
| --- | --- | --- |
| Zutat | Kennung, Name, Mehrzahl, Abteilung, Basiseinheit (g, ml oder Stück), Umrechnung je Einheit, Rundung bei Stück (ganz oder halb), Name eines Stücks (Zehe, Dose, Bund), Inhalt eines Stücks (zum Beispiel „400 g Füllmenge“), Haltbarkeit in Tagen, „immer im Haus“ | mitgeliefert |
| Rezept | Kennung, Titel, Schwerpunkte, Ernährungsformen, Tags, Mahlzeit, Minuten, Portionen, Nährwerte, Quelle (mitgeliefert, importiert oder selbst angelegt), Quellenlink | mitgeliefert und eigene |
| Rezeptzutat | Rezept, dann entweder Zutat, Menge, Einheit und ein optionaler Zusatz (zum Beispiel „rot“) oder eine freie Zeile als Text (nur bei eigenen Rezepten) | zum Rezept |
| Schritt | Rezept, Reihenfolge, Text, Timer in Sekunden, Tipp | zum Rezept |
| Planeintrag | Kennung, Datum, Mahlzeit (Frühstück, Mittagessen, Abendessen oder Snack), Rezept oder Notiztext, Portionen, gekocht ja oder nein, abgehakte freie Zeilen, eingekaufte freie Zeilen (je als Kennung der Zeile, siehe E7) | Nutzer |
| Haken | Zutat, abgehakte Menge nach der Rechenbasis aus E4 (oder „ohne Menge“), Basiseinheit beim Abhaken, letzter Tag des Zeitraums beim Abhaken | Nutzer |
| Eintrag von Hand | Kennung, Text, abgehakt | Nutzer |
| Kaufzähler | Katalogzutat: Kennung der Zutat und Anzahl. Eintrag von Hand oder freie Zeile: Text und Anzahl | Nutzer |
| Vorratseintrag | Zutat, vorhanden ja oder nein, gekauft am | Nutzer |
| Rezeptstatus | Rezept, „mag ich nicht“, zuletzt gekocht am | Nutzer |
| Laufender Timer | Kennung (zugleich Kennung seiner Mitteilung), Rezept, Schritt, Planeintrag (wenn aus dem Plan gekocht wird), Endzeit, Startdauer, Stand der Mitteilung (offen: Planung steht aus; geplant; keine). Ob er läuft oder abgelaufen ist, folgt aus der Endzeit und wird nicht gespeichert. | Nutzer |
| Einstellungen | Personenzahl, Ernährungsformen, Kochfigur, Farbwelt | Nutzer |
| Einmal-Hinweise | Startbildschirm gesehen, Hinweis zur Stummschaltung gesehen | Nutzer |

Die Einkaufsliste selbst wird nicht gespeichert. Sie wird bei jeder Anzeige aus Plan, Vorrat und Haken berechnet. Gespeichert werden nur Haken, Einträge von Hand, der Kaufzähler und am Planeintrag der Stand der freien Zeilen. Eine freie Zeile ist offen, abgehakt oder eingekauft, nie zwei davon zugleich. Der Kaufzähler speichert für Katalogzutaten nur die Kennung, den Namen liest die Anzeige aus dem Katalog. Text speichert er nur für Einträge, die der Nutzer selbst geschrieben hat.

**Bewusste Vereinfachungen**

- Der Vorrat kennt nur „vorhanden“ oder „nicht vorhanden“, keine Mengen. Das vermeidet falsche Bestände. Der Nachteil: Die App weiß nicht, ob der Rest Reis für das nächste Gericht reicht, und eine als vorhanden geführte Zutat erscheint auch dann nicht auf der Liste, wenn ein später geplantes Gericht mehr davon braucht. Dafür gibt es vor dem Einkauf den Schritt „Vorrat prüfen“.
- Der Katalog wird vom Nutzer nicht erweitert. Was beim Import keiner Zutat zugeordnet wird, bleibt eine freie Zeile (Regeln I2 und I3). So entstehen im Katalog keine Dubletten und keine Zutaten ohne Einheit.
- Die Basiseinheit einer Zutat ist immer die Einheit, in der man sie einkauft: Zwiebeln und Eier in Stück, Mehl in Gramm, Öl in Milliliter.

**Vorbereitet für später, ohne es jetzt zu bauen**

- Updates: Mitgelieferte Rezepte und Zutaten behalten ihre Kennung über alle Versionen, Zutaten auch ihre Basiseinheit. Ein Test hält Kennung und Basiseinheit jeder Zutat fest, eine Änderung braucht einen Umwandlungsschritt. Weil die Daten Dateien sind und keine Zeilen in der Nutzerdatenbank, braucht ein Update sonst keinen Abgleich. Verweist ein Planeintrag auf ein Rezept, das es nicht mehr gibt, bleibt der Eintrag stehen und wird als „nicht mehr verfügbar“ gezeigt. Verweist ein Rezept auf eine Zutat, die es nicht mehr gibt oder die sich nicht mehr umrechnen lässt, steht das am Rezept, im Kochmodus und auf der Einkaufsliste. Die Liste bricht deshalb nie ab.
- Schemaänderungen: Die Nutzerdaten tragen zwei Nummern. `version` ist das Grundformat und ändert sich nur, wenn eine ältere App die Daten gar nicht mehr verstehen kann. `datenstand` zählt die Umwandlungsschritte innerhalb dieses Formats. Jede Änderung am Aufbau erhöht `datenstand` und bringt einen Umwandlungsschritt mit eigenem Test mit. Wie geladen wird, regelt der folgende Abschnitt.

**Laden der Nutzerdaten**

Beim Start wird in zwei Stufen geladen. Die erste Stufe entscheidet, ob die Daten überhaupt verwendet werden dürfen. Die zweite heilt einzelne Einträge.

| Fall | Beispiel | Was passiert |
| --- | --- | --- |
| Nichts gespeichert | erster Start | Die App beginnt mit Startwerten und speichert sie. |
| Lesefehler | Der Speicher liefert den Text nicht. | Ladefehler, Grund „lesen“ |
| Unlesbarer Text | kein gültiges JSON | Ladefehler, Grund „format“ |
| Falsche Grundform | Die Wurzel ist kein Objekt (zum Beispiel eine Liste), `version` fehlt oder ist unbekannt, `datenstand` ist keine ganze Zahl ab 1, oder eine vorhandene Tabelle hat den falschen Grundtyp (zum Beispiel der Plan ist keine Liste). | Ladefehler, Grund „format“ |
| Neuere Daten | `version` oder `datenstand` ist höher, als die App kennt. | Ladefehler, Grund „neuer“. Der Text bittet, die App zu aktualisieren. |
| Kaputter Eintrag in gültiger Grundform | ein Planeintrag ohne Datum, ein Kaufdatum 2026-02-30, zwei Einträge mit derselben Kennung | Der Eintrag fällt weg, bei Kennungen bleibt der erste. Ein kaputtes Einzelfeld bekommt seinen Startwert (zum Beispiel ein ungültiges Kaufdatum: Der Vorrat bleibt, das Datum fällt weg). Eine fehlende Tabelle beginnt leer. |

Bei einem Ladefehler wird nichts geschrieben. Statt der App steht ein Bildschirm mit dem Grund, „Erneut laden“ und „Leer beginnen“. Während die App sichert, sind die Knöpfe gesperrt. Vor „Leer beginnen“ sichert die App die Rohdaten unter einem eigenen Schlüssel. Scheitert diese Sicherung, sagt der Bildschirm das, und erst ein zweiter Tipp auf „Trotzdem leer beginnen“ ersetzt die Daten. Hat die zweite Stufe etwas verworfen oder umgewandelt, sichert die App die Rohdaten unter einem zweiten Schlüssel, bevor sie den geheilten Stand speichert. Scheitert nur diese zweite Sicherung, lädt die App trotzdem: Verloren gehen dann allein Einträge, mit denen die App nicht arbeiten kann, und eine Sperre würde wegen einzelner kaputter Einträge die ganze App blockieren. Je Schlüssel gibt es nur die jüngste Sicherung, und die erste Version liest sie nicht wieder ein. Gültige Daten übersteht das Laden unverändert. Ein Kalendertag gilt nur, wenn es ihn gibt.
- Zweite Sprache: Texte der Oberfläche liegen in einer Sprachdatei. Mitgelieferte Daten bekommen je Sprache eine eigene Datei mit denselben Kennungen. Nutzerdaten enthalten keine Katalogtexte.
- Abgleich zwischen Geräten: Planeinträge, Einträge von Hand und eigene Rezepte haben zufällige, stabile Kennungen. Zeitstempel und Löschmarken kommen mit dem Schemaschritt, der den Abgleich einführt. Vorher gibt es keinen zweiten Bestand, mit dem etwas zusammenzuführen wäre.
- Kauf: Es gibt genau eine Stelle im Code, die entscheidet, ob eine Funktion benutzt werden darf (`src/lib/funktionen.ts`). In der ersten Version ist die Antwort immer ja, und die Bildschirme fragen dort noch nicht nach. Die Abfrage wird mit dem Preismodell eingebaut, nicht vorher.

## 3 Regeln

Jede Regel hat eine Kennung, auf die sich die Tests beziehen.

**Mengen und Portionen**

- **M1** Jede Zutat hat eine Basiseinheit. Esslöffel, Teelöffel und Stück werden über den Katalog in die Basiseinheit umgerechnet, etwa ein Esslöffel Butter in Gramm. Anzeige: Löffel in Vierteln und nie weniger als ein Viertel, Gramm und Milliliter ab 10 ohne Nachkommastelle, darunter mit einer. Eine Menge über null wird nie als 0 gezeigt. Der Einkauf rechnet bei Löffeln mit genau der Menge, die das Rezept zeigt.
- **M2** Der Faktor ist Portionen geteilt durch die Portionen des Rezepts. Gekocht wird für 1 bis 12 Personen. Ein eigenes oder eingelesenes Rezept kann auf bis zu 48 Portionen ausgelegt sein, diese Basis bleibt erhalten. Die Personenzahl aus den Einstellungen ist nur die Vorbelegung beim Öffnen eines Rezepts und beim Anlegen eines Planeintrags. Für alles, was aus dem Plan entsteht (Einkaufsliste, Kochen aus dem Plan), gelten die Portionen des Planeintrags.
- **M3** Stück wird je Kochvorgang aufgerundet, und zwar auf den Schritt aus dem Katalog: ganze Stück bei Ei, Knoblauchzehe oder Fischfilet, halbe Stück bei Zwiebel, Gurke, Avocado oder Zitrone. Die kleinste Menge ist ein Schritt.
- **M4** „Prise“ wird nicht umgerechnet. Sie bleibt bei jeder Portionszahl gleich und hat auf der Einkaufsliste keine Menge. Salz und Pfeffer zum Abschmecken stehen als „nach Geschmack“ ohne Zahl in den Zutaten. Jedes Gewürz, das ein Schritt nennt, hat eine Zutatenzeile. Schritte nennen keine festen Mengen oder Stückzahlen, weil sie bei anderer Portionszahl falsch wären. „Nach Geschmack“ lässt sich auch in eigenen Rezepten wählen.
- **M5** Timer und Garzeiten ändern sich mit der Portionszahl nicht. Weicht die Portionszahl vom Rezept ab, steht das als Hinweis am Rezept und im Kochmodus über dem ersten Schritt.

**Vorschläge im Wochenplan**

Ein Vorschlag wird je Tag und Mahlzeit gezogen, es gibt keinen Knopf „ganze Woche füllen“.

1. **W1** Harte Filter: gewählte Ernährungsformen (alle müssen passen), passende Mahlzeit, nicht „mag ich nicht“.
2. **W2** Wiederholungssperre: kein Rezept, das zwischen 14 Tagen vor und 6 Tagen nach dem Zieltag geplant ist. Damit kommt in einer Woche nichts doppelt vor.
3. **W3** Reihenfolge: zuerst Rezepte mit mehr vorhandenen Zutaten, dann kürzere Kochzeit, dann Titel. „Vorhanden“ heißt dasselbe wie in E3, also auch „immer im Haus“. Jede Zutat zählt einmal, eine Zutat, die es im Katalog nicht mehr gibt, als nicht vorhanden. Freie Zeilen zählen nicht. Ein Rezept ohne Kochzeit gilt als unbekannt lang: Es steht hinter denen mit Kochzeit und erscheint nicht im Filter nach Kochzeit.
4. **W4** Gibt es keinen Treffer, wird die Wiederholungssperre aufgehoben. Gibt es dann immer noch keinen, steht ein Hinweis mit dem Grund da. Die App zeigt nie eine leere Fläche ohne Erklärung.
5. **W5** „Mag ich nicht“ lässt sich in den Einstellungen in einer Liste zurücknehmen.

**Einkaufsliste**

- **E1** Zeitraum: von heute an 7 oder 14 Tage, umschaltbar, Vorgabe 7. „7 Tage“ heißt heute und die sechs Tage danach, beide Enden eingeschlossen. Es zählen alle Planeinträge mit Rezept in diesem Zeitraum, die nicht als gekocht markiert sind. Notizen zählen nicht. „Heute“ wechselt um Mitternacht, auch wenn die App offen bleibt. Das Kaufdatum beim Abschluss ist der Tag, an dem getippt wird.
- **E2** Je Zutat werden die Mengen zusammengezählt, die die Rezepte anzeigen, also je Zeile nach M3, Löffel je Zeile auf Viertel gerundet und dann umgerechnet. Die Summe wird für die Liste gerundet, und diese gerundete Zahl ist die Rechenbasis für Anzeige, Haken und Rest (E4): Stück auf ganze Stück aufgerundet, weil man ganze Stück kauft, Gramm und Milliliter nach M1 (ab 10 auf ganze Zahl, darunter auf eine Nachkommastelle). Drei Gerichte mit je einem aufgerundeten Ei ergeben drei Eier, drei mit je einer halben Zwiebel ergeben zwei Zwiebeln. Gramm und Milliliter werden ungerundet zusammengezählt: Zwei Einträge mit je 62,5 g Mozzarella zeigen im Rezept je 63 g und auf der Liste 125 g. Braucht ein Rezept dieselbe Zutat mit Menge und ein anderes ohne Menge („nach Geschmack“, Prise), steht am Posten die Summe und „+ nach Bedarf“.
- **E3** Zutaten, die als vorhanden gelten, erscheinen nicht. Vorhanden ist, was der Nutzer so markiert hat. Ohne Angabe des Nutzers gilt „immer im Haus“ aus dem Katalog. Wer eine Zutat in „Vorrat prüfen“ als vorhanden markiert, sagt damit nichts über einen Kauf: Ein Haken an dieser Zutat, auch ein Teilhaken nach E4, wird dabei entfernt und später nicht als Kauf gebucht.
- **E4** Ein Haken merkt sich die Menge, die beim Abhaken auf der Liste stand, nach der Rechenbasis aus E2, dazu die Basiseinheit der Zutat und den letzten Tag des Zeitraums der Liste. Offen ist ein abgehakter Posten genau dann, wenn die angezeigte Menge größer ist als die gemerkte. Er zeigt dann nur die Differenz, mit dem Hinweis, wie viel schon abgehakt ist. Bleibt die angezeigte Menge gleich (62,5 g und später 62,9 g zeigen beide 63 g) oder sinkt der Bedarf, bleibt der Haken. Ein Haken ohne Menge passt nicht mehr, sobald eine Menge dazukommt. Ein Haken in einer anderen Basiseinheit als der heutigen ist nicht vergleichbar: Der Posten ist dann ganz offen. Wird ein offener Rest abgehakt, merkt sich der Haken den ganzen angezeigten Bedarf. Einträge von Hand bleiben bei jeder Neuberechnung unverändert. Der Haken hängt an der Zutat, nicht am gewählten Zeitraum. Für eine abgehakte Zutat zählt der Bedarf bis zum letzten Tag ihres Hakens, wenn der später liegt als der gewählte Zeitraum: Wer in der 14-Tage-Ansicht drei von vier Eiern abgehakt hat, sieht das vierte Ei auch in der 7-Tage-Ansicht als offen. Wird ein Haken in einer kürzeren Ansicht neu gesetzt, bleibt sein letzter Tag, wo er war.
- **E5** Jeder gespeicherte Haken ist auf der Liste zu sehen. Steht er an keinem Posten mehr, weil die Zutat im Zeitraum des Hakens nicht mehr gebraucht wird (etwa nach dem Entfernen eines Gerichts), weil ihr Bedarf nicht berechenbar ist oder weil es sie im Katalog nicht mehr gibt, steht er im Abschnitt „Abgehakt, aber nicht mehr auf der Liste“ mit dem Grund und lässt sich dort abwählen. „Einkauf abschließen“ bucht genau, was auf der Liste abgehakt zu sehen ist: Diese Zutaten werden als vorhanden in den Vorrat gebucht, ihr Kaufdatum wird der Tag des Tippens, der Kaufzähler steigt um eins je Eintrag, und die Haken und die abgehakten Einträge von Hand verschwinden. Nur hier wird das Kaufdatum durch den Einkauf gesetzt. Ausnahmen, deren Haken stehen bleiben und nicht gebucht werden: ein Posten, der auf der Liste offen ist (Teilkauf nach E4, oder ein Haken „nach Geschmack“, zu dem später eine Menge dazukam); eine Zutat, deren Bedarf sich im Zeitraum ihres Hakens nach einer Katalogänderung nicht ganz berechnen lässt; eine Zutat, die es im Katalog nicht mehr gibt. Die Liste nennt diese Gründe getrennt. Ob ein unberechenbarer Bedarf einen Haken aufhält, wird je Zutat bis zum Ende ihres eigenen Zeitraums geprüft (der spätere Tag aus gewähltem Zeitraum und Haken), nicht bis zum spätesten Haken aller Zutaten. Bedarf, der erst danach anfällt, hält den Abschluss nicht auf. Er steht danach nicht mehr auf der Liste, weil die Zutat als vorhanden gilt (siehe Vereinfachung zum Vorrat in Abschnitt 2). Was gebucht wird, bestimmt die App beim Tippen aus dem gespeicherten Stand, mit derselben Rechnung wie die Anzeige. Ein zweiter Abschluss direkt danach findet keine Haken mehr und bucht nichts. Abgehakte freie Zeilen (E7) und Einträge von Hand zählen mit ihrem Text für den Kaufzähler, Katalogzutaten mit ihrer Kennung. Abgehakte freie Zeilen gelten danach als eingekauft und erscheinen für diesen Planeintrag nicht mehr. Einträge von Hand wandern nie in den Vorrat.
- **E6** „Häufig gekauft“ zeigt höchstens 8 Einträge mit den meisten Einkäufen, ab dem ersten Einkauf, ohne das, was schon auf der Liste steht (berechnete Posten, abgehakte Posten ohne Bedarf, freie Zeilen und Einträge von Hand). Verglichen wird ohne Groß- und Kleinschreibung und bei Katalogzutaten in Einzahl und Mehrzahl: Steht „Ei“ auf der Liste, erscheint „Eier“ nicht. Ein Eintrag von Hand, der wie eine Katalogzutat heißt, wird mit ihr zusammengezählt und unter dem Katalognamen gezeigt, bei Stück-Zutaten in der Mehrzahl. Ein Tipp darauf legt immer einen Eintrag von Hand an, auch wenn der Name einer Katalogzutat entspricht. Er wandert deshalb nicht in den Vorrat. Ein Text, der gerade im Eingabefeld steht, bleibt dabei stehen.
- **E7** Freie Zeilen aus eigenen Rezepten (I3) erscheinen als Text unter „Sonstiges“. Sie werden nicht zusammengezählt und nicht mit dem Vorrat abgeglichen. Jede freie Zeile hat eine stabile Kennung, die der Editor beim Anlegen vergibt und über jede Bearbeitung behält. Ältere Rezepte ohne Kennung bekommen „Stelle:Text“. Abgehakt und eingekauft hängen am Planeintrag und an dieser Kennung, deshalb haben zwei gleichlautende Zeilen getrennte Haken, und eine Zeile behält ihren Stand, wenn eine andere Zeile gelöscht wird oder sie an eine andere Stelle rückt. Ändert sich der Text einer Zeile, ist es ein anderer Einkauf: Ihr Stand wird zurückgesetzt. Wird das Rezept gelöscht, verfallen die Haken seiner freien Zeilen, der Planeintrag bleibt als „nicht mehr verfügbar“ stehen. Wird ein Planeintrag entfernt, gehen seine freien Haken mit. Eine abgehakte freie Zeile steht auf der Liste, solange ihr Planeintrag nicht gekocht ist, auch außerhalb des gewählten Zeitraums.

**Vorrat**

- **V1** Der Vorrat ist über „Vorrat prüfen“ auf der Seite Einkauf erreichbar. Er hat keinen eigenen Bereich in der Leiste. Er zeigt den Bedarf mit denselben Fristen je Zutat wie die Liste (E4): Was auf der Liste steht, steht auch hier.
- **V2** „Fertig gekocht“ gibt es an zwei Stellen: am Planeintrag (Seiten Heute und Woche) und am Ende des Kochmodus. Hat ein Rezept keine Schritte, zeigt der Kochmodus sofort die Zutaten und „Fertig gekocht“. Danach fragt die App, welche Zutaten aufgebraucht sind. Vorgewählt sind alle Zutaten des Rezepts ohne „immer im Haus“. Hat das Rezept keine Katalogzutaten, sagt die App, dass es nichts auszubuchen gibt. Eine ausgebuchte Zutat ist nicht mehr vorhanden und verliert ihr Kaufdatum. Ein schon gekochter Planeintrag wird nicht ein zweites Mal abgeschlossen: Wer ihn über einen Link erneut kocht, kocht mit seinen Portionen, und „Fertig gekocht“ legt einen neuen, erledigten Eintrag für heute an, wie beim Kochen ohne Plan.
- **V3** „Bald aufbrauchen“ erscheint auf der Seite Heute, wenn bis zum Ablauf (Kaufdatum plus Haltbarkeit) höchstens 2 Tage bleiben, bei Zutaten mit höchstens 3 Tagen Haltbarkeit höchstens 1 Tag. Ist der Ablauf überschritten, steht dort „seit n Tagen über der Haltbarkeit“. Ohne Kaufdatum oder bei unbegrenzter Haltbarkeit gibt es keinen Hinweis. Mitteilungen außerhalb der App gibt es dafür nicht.

**Kochmodus**

- **K1** Der Bildschirm bleibt an, solange der Kochmodus ein Rezept zeigt, auch eines ohne Schritte. Auf der Meldung, dass es ein Rezept nicht gibt, bleibt er nicht an.
- **K2** Ein Kochvorgang gehört zu einem Rezept, nicht zu einem Planeintrag: Je Rezept gibt es höchstens einen, auch wenn dasselbe Rezept zweimal im Plan steht. Grund: Beide hätten dieselben Schritte, also auch dieselben Timer. Ein Timer gehört zu Rezept und Schritt, höchstens einer je Schritt, auch bei doppeltem Tippen. Er speichert seine Endzeit, nicht die Restzeit, und zeigt nie mehr als seine Startdauer, auch wenn die Uhr des iPhones zurückgestellt wurde. Mehrere Timer dürfen gleichzeitig laufen. Laufende Timer sind in jedem Schritt sichtbar, auch die anderer Rezepte. Sie laufen weiter, bis „Fertig gekocht“ für das Rezept bestätigt ist, egal ob im Kochmodus, auf Heute oder in der Woche und egal aus welchem Planeintrag. Dann endet der Kochvorgang: Alle Timer des Rezepts enden samt Mitteilungen. Ebenso endet er, wenn ein eigenes Rezept geändert oder gelöscht wird. Ein Start, der vor dem Ende begann (etwa während iOS nach der Erlaubnis fragt), legt danach keinen Timer mehr an. Ein neuer Start nach dem Ende wird von einem alten, noch laufenden Start nicht aufgehalten. Ein Planeintrag aus einem Link zählt im Kochmodus nur, wenn er zu dem geöffneten Rezept gehört.
- **K3** Für jeden Timer wird eine lokale Mitteilung mit Ton zur Endzeit geplant. Sie kommt auch bei gesperrtem iPhone. Die Mitteilung trägt die Kennung ihres Timers. Was beim System ausstehen soll, entscheiden allein die gespeicherten Timer: Ein Abgleich nach dem Laden, nach jeder Änderung an den Timern und bei jeder Rückkehr in die App storniert jede ausstehende Mitteilung ohne laufenden Timer und plant für jeden Timer mit Stand „offen“ die Mitteilung. Eine Mitteilung mit Stand „geplant“, die nicht mehr beim System liegt, ist gekommen und wird nicht neu geplant, auch nicht nach einem Zurückstellen der Uhr. Scheitert die Planung, bekommt der Timer den Stand „keine“, und das steht an ihm. Auf eine Antwort des Systems wartet der Abgleich höchstens 10 Sekunden, damit eine hängende Antwort keinen späteren Abgleich aufhält. Speichern und Planen laufen unabhängig voneinander. Bricht die App dazwischen ab, gleicht der nächste Start ab: Eine Mitteilung ohne gespeicherten Timer wird storniert, ein gespeicherter offener Timer bekommt eine. Eine verwaiste Mitteilung kann also kommen, wenn die App bis zu ihrer Endzeit nicht mehr geöffnet wird; das ist der Timer, den der Nutzer selbst gestartet hat. Eine gescheiterte Stornierung wiederholt der nächste Abgleich. Die App plant Mitteilungen nur für Timer. Bei Stummschaltung oder einem Fokus kann die Mitteilung lautlos bleiben, das sagt die App einmalig vor dem ersten Timer. Lehnt jemand Mitteilungen ab, steht das vor dem Start jedes Timers da, und der Timer meldet sich nur in der App. Er läuft trotzdem weiter, auch bei geschlossener App. Die Erlaubnis wird bei jeder Rückkehr in die App und vor jedem Start neu gelesen. Scheitert das Lesen, gilt der gezeigte Stand weiter; ein Lesefehler ist keine Vorschau ohne Mitteilungen. Ein zweiter Tipp auf denselben Schritt, während der erste noch auf die Erlaubnis wartet, tut nichts. Weicht sie von dem Stand ab, den der Bildschirm gerade zeigt, zeigt die App erst den Hinweis zum neuen Stand und startet den Timer beim nächsten Tippen. Das gilt in beide Richtungen: Kommt die Erlaubnis zurück, steht dort „Mitteilungen sind wieder an“, dazu der Hinweis zu Stummschaltung und Fokus, falls er noch nicht gezeigt wurde. Gespeichert wird die Erlaubnis nicht, weil der Kochmodus sie liest, bevor sich ein Timer starten lässt. Fehlt die Erlaubnis bei laufenden Timern, verlieren sie ihre Mitteilung dauerhaft (Stand „keine“), auch wenn die Erlaubnis später zurückkommt. Hat ein laufender Timer keine Mitteilung oder fehlt die Erlaubnis inzwischen, steht das an jeder Stelle, die ihn zeigt. Vor der Erstauswahl fragt die App nicht nach Mitteilungen und gleicht nichts ab.
- **K4** Der Tipp kommt immer von der gewählten Kochfigur. Die Überschrift nennt sie mit Namen („Tipp von Kürbis“), damit auch VoiceOver sagt, wer spricht. Die Figur selbst ist Schmuck. Die Texte sind für alle Figuren gleich.
- **K5** Laufen Timer, steht auf der Seite Heute eine Karte „Laufende Timer“ mit je einer Zeile pro Rezept: Anzahl der Timer, Restzeit des nächsten oder „abgelaufen“, gegebenenfalls „keine Mitteilung“ (auch, wenn die Erlaubnis inzwischen fehlt), und „Weiterkochen“. Gibt es das Rezept nicht mehr, steht dort statt „Weiterkochen“ „Timer beenden“. Das führt in den Kochmodus, mit dem Planeintrag des Timers, solange er offen ist. So findet man laufende Timer auch nach einem Neustart der App.

**Eigene Rezepte und Link-Import**

- **I1** Import nur auf ausdrückliche Aktion, ein Link je Aktion, nur ins private Kochbuch auf dem Gerät, immer mit Quellenlink. Fremde Fotos werden nicht gespeichert. Es gibt keinen Server, der fremde Seiten abruft oder speichert.
- **I2** Die App liest die strukturierten Rezeptdaten der Seite (schema.org/Recipe). Jede Zutatenzeile wird in Menge, Einheit und Name zerlegt und mit Name und Mehrzahl des Katalogs verglichen. Vorgeschlagen wird nur, wenn der ganze Name genau eine Katalogzutat trifft und Gebinde und Einheit dazu passen. Es wird nicht geraten: „2 Dosen Tomaten“, „veganer Feta“ und „Hafermilch“ bleiben freie Zeilen, ebenso jede Zeile mit einer Angabe in Klammern, die nicht zum Katalognamen gehört („Feta (vegan)“, „Dose (100 g Füllmenge)“), oder mit einem Warenmerkmal hinter dem Komma. Zubereitungshinweise wie „gewürfelt“ stören nicht. Beim Zuordnen von Hand wird eine Menge nur übernommen, wenn ihre Einheit zur Zutat passt. Nennt die Zeile zu einem Stück oder Gebinde eine eigene Größe („1 Dose Kichererbsen, 100 g Füllmenge“), muss sie bis auf 5 Prozent zur Stückgröße des Katalogs passen. Sonst bleibt die Zeile frei, und auch beim Zuordnen von Hand wird keine Menge vorbelegt. Die Portionszahl der Seite bleibt die Basis des Rezepts. Eindeutig ist nur eine ganze Zahl. Bei „1 Blech“, einer Spanne („4–6 Portionen“, vorgeschlagen wird die größere Zahl) oder einer Kommazahl („2,5 Portionen“, aufgerundet) bittet die App, die Zahl zu prüfen. Der Hinweis bleibt stehen, bis ein neuer Abruf gelingt. Kürzt die App ein sehr langes Rezept, sagt sie das.
- **I3** Vor dem Speichern sieht der Nutzer jede Zeile mit dem Vorschlag und kann die Zutat aus dem Katalog wählen, Menge und Einheit ändern oder die Zeile als freien Text behalten. Freie Zeilen stehen im Rezept wie im Original, werden nicht umgerechnet und folgen E7.
- **I4** Findet die App keine strukturierten Rezeptdaten, ist die Adresse ungültig, das iPhone offline, die Seite zu groß oder gibt die Seite das Rezept nicht heraus (zum Beispiel Fehler 403 oder 404), erscheint eine Meldung, die den Grund nennt und sagt, was der Nutzer tun kann. Es wird nichts gespeichert. Als Quelle gilt die Adresse, von der die Daten wirklich gelesen wurden, nicht der Inhalt des Eingabefelds.
- **I5** Ein eigenes Rezept lässt sich auch ohne Link von Hand anlegen, mit demselben Formular wie in I3. Eigene Rezepte lassen sich ändern und löschen. Pflicht sind ein Titel und mindestens eine Zutat oder ein Schritt, dazu eine Menge an jeder zugeordneten Zutat außer bei „Prise“ und „nach Geschmack“. Mengen dürfen Brüche sein (1/2, ¼). Schwerpunkte, Tags, Nährwerte und Timer lassen sich in der ersten Version nicht eintragen. Ein gelöschtes Rezept bleibt im Plan als „nicht mehr verfügbar“ stehen.

**Einordnung der Rezepte**

- Schwerpunkt (Fitness, Keto, Fisch, Familie) ist die redaktionelle Sammlung. Er ist Filter in der Rezeptliste und keine Einstellung.
- Ernährungsform (vegetarisch, vegan, pescetarisch) ist die harte Grenze. Sie ist Einstellung, Filter in der Rezeptliste und Filter W1.
- Tags sind freie Stichworte. Sie werden nur von der Suche gelesen.

## 4 Bauschritte und Abnahmekriterien

Jede Zeile ist ein Kriterium mit eigener Kennung für den zugehörigen Test. Die Schritte bauen aufeinander auf. Nach Schritt 5 ist die App im Alltag benutzbar.

| Kennung | Bauschritt | Kriterium |
| --- | --- | --- |
| S0-1 | 0 Probe | Ein leeres Projekt läuft über Expo Go auf deinem iPhone. |
| S0-2 | 0 Probe | Eine geplante lokale Mitteilung kommt in Expo Go auf deinem iPhone bei gesperrtem Bildschirm an. Das Ergebnis steht in `docs/entscheidungen/`. |
| S1-1 | 1 Grundgerüst | Vier Bereiche Heute, Woche, Rezepte, Einkauf sind über die Leiste erreichbar, das Menü oben rechts öffnet die Einstellungen. |
| S1-2 | 1 Grundgerüst | Farben und Schriften stimmen mit den Werten in `src/constants/theme.ts` überein, die aus den Tafeln App-Heute bis App-Kochmodus der Designfläche stammen. Der sichtbare App-Name steht nur in `app.json`. Ein Test prüft, dass Name und Schriftzug daraus abgeleitet werden. |
| S1-3 | 1 Grundgerüst | Bei jedem Pull Request laufen Build, Lint, Typprüfung, Tests, `npm audit` (schlägt ab Stufe high fehl), Gitleaks (schlägt bei jedem Fund fehl) und CodeQL. Die Typprüfung erzeugt vorher die Routentypen, damit ein falsches Navigationsziel scheitert. |
| S2-1 | 2 Rezepte | Alle mitgelieferten Rezepte erscheinen in der Liste und lassen sich öffnen. |
| S2-2 | 2 Rezepte | Filter: Schwerpunkt (einer), Ernährungsform (mehrere, alle müssen passen, vorbelegt aus den Einstellungen und bei deren Änderung nachgeführt), Mahlzeit (eine), Kochzeit (bis 20, bis 30 oder bis 45 Minuten), Suche in Titel, Zutaten (Einzahl und Mehrzahl), freien Zeilen und Tags. Verschiedene Filter gelten zusammen. Ohne Treffer steht ein Hinweis mit einem Knopf zum Zurücksetzen da. |
| S2-3 | 2 Rezepte | Bei geänderter Portionszahl stimmen alle Mengen nach M1 bis M4: Eier bleiben ganze Stück, eine Zwiebel wird höchstens halbiert, Löffel stehen in Vierteln und nie als 0. Weicht die Portionszahl vom Rezept ab, steht der Hinweis aus M5 am Rezept. |
| S2-4 | 2 Rezepte | „Mag ich nicht“ entfernt das Rezept aus Vorschlägen und lässt sich in den Einstellungen zurücknehmen. |
| S2-5 | 2 Rezepte | Jedes mitgelieferte Rezept zeigt in der Liste und auf der Rezeptseite ein Bild. Fehlt das Bild, steht ein Platzhalter in der gewählten Farbwelt. Die Bilder liegen in der App und brauchen kein Netz. Eigene und importierte Rezepte haben kein Bild und zeigen den Platzhalter. Kein Bild zeigt etwas, das der Ernährungsform des Rezepts widerspricht (zum Beispiel Käse bei vegan). An jedem Bild steht „Serviervorschlag, mit KI erzeugt“. |
| S3-1 | 3 Wochenplan | Ein Tag kann mehrere Gerichte haben. Ein Gericht lässt sich auf einen anderen Tag verschieben. |
| S3-2 | 3 Wochenplan | Vorschläge folgen W1 bis W4. |
| S3-3 | 3 Wochenplan | Statt eines Rezepts lässt sich eine Notiz eintragen. |
| S3-4 | 3 Wochenplan | Die Portionen eines Planeintrags lassen sich abweichend von den Einstellungen ändern. Die Einkaufsliste rechnet mit den Portionen des Eintrags (M2). Wer das Rezept aus dem Plan öffnet, sieht und kocht es mit diesen Portionen, und „Fertig gekocht“ gilt für diesen Planeintrag. |
| S4-1 | 4 Einkauf | Die Liste folgt E1 bis E3 und ist nach Abteilung sortiert. |
| S4-2 | 4 Einkauf | Haken und eigene Einträge folgen E4: Nach einer Planerhöhung ist nur die Differenz offen und bleibt es auch nach „Einkauf abschließen“. |
| S4-3 | 4 Einkauf | „Einkauf abschließen“ folgt E5, „Häufig gekauft“ folgt E6. |
| S4-4 | 4 Einkauf | „Fertig gekocht“ am Planeintrag und „Bald aufbrauchen“ folgen V2 und V3. |
| S5-1 | 5 Kochmodus | Schritte lassen sich vor und zurück blättern, der Bildschirm bleibt an. Am Ende steht „Fertig gekocht“ nach V2. |
| S5-2 | 5 Kochmodus | Ein Timer meldet sich bei gesperrtem iPhone zur Endzeit. Richtwert sind höchstens 5 Sekunden danach, gemessen von Hand am Gerät ohne Stromsparmodus. iOS garantiert den Zeitpunkt nicht. Nach Schließen und Öffnen der App stimmt die Restzeit auf 1 Sekunde, das prüft ein Test über die gespeicherte Endzeit. |
| S5-3 | 5 Kochmodus | Zwei Timer aus verschiedenen Schritten laufen gleichzeitig und melden sich einzeln (K2). Die Hinweise aus K3 erscheinen. Nach einem Neustart zeigt Heute die laufenden Timer (K5), und keine Mitteilung bleibt ohne Timer übrig (K3). |
| S6-1 | 6 Koch-Auswahl | Beim ersten Start lässt sich eine von sechs Figuren mit Farbwelt wählen. Ohne Auswahl gilt der Kürbis. Der Hinweis zu Allergenen steht auf diesem Bildschirm. |
| S6-2 | 6 Koch-Auswahl | Die Auswahl ändert Farben, Logo-Figur und Tippgeber sofort und bleibt nach Neustart erhalten. |
| S7-1 | 7 Eigene Rezepte | Ein Link auf eine Seite mit strukturierten Rezeptdaten führt zum Prüfbildschirm nach I2 und I3. Nach dem Speichern steht das Rezept mit Quellenlink im Kochbuch. |
| S7-2 | 7 Eigene Rezepte | Für jeden der fünf Fälle aus I4 erscheint die festgelegte Meldung, und nichts wird gespeichert. Tests stellen die Antworten der Seite nach. |
| S7-3 | 7 Eigene Rezepte | Ein Rezept lässt sich von Hand anlegen, ändern und löschen (I5). |
| S7-4 | 7 Eigene Rezepte | Zugeordnete Zutaten eines eigenen Rezepts erscheinen summiert auf der Einkaufsliste, freie Zeilen nach E7. |
| S8-1 | Übergreifend | Bis zur größten normalen Schriftstufe von iOS (ohne die Bedienungshilfen-Stufen) ist kein Text abgeschnitten oder überlagert. Text hat einen Kontrast von mindestens 4,5 zu 1, große Überschriften mindestens 3 zu 1. Die Farbwerte prüft ein Test. |
| S8-2 | Übergreifend | Ein Test lädt gespeicherte Nutzerdaten mit einem anderen Rezeptbestand und mit einem geänderten Zutatenkatalog: Plan, Vorrat, Haken und eigene Rezepte sind unverändert, die Einkaufsliste rechnet weiter. Ein Ladefehler nach §2 „Laden der Nutzerdaten“ überschreibt nichts: Die App nennt den Grund und fragt, statt mit leeren Daten weiterzumachen. Tests decken jede Zeile der Tabelle dort ab. Scheitert das Speichern, steht das sichtbar über der App, mit einem Knopf für einen neuen Versuch. Kein Bildschirm erscheint, bevor die Daten geladen sind, und die Erstauswahl gilt für jeden Einstieg. |

## 5 Annahmen und offene Punkte

**Annahmen, die gelten, bis du widersprichst**

- Nur Deutsch. Die App wird kommerziell angeboten (Rasmus, 27.11.2026), das Preismodell ist noch offen.
- Vorrat ohne Mengen.
- Die vier Schwerpunkte bleiben, auch wenn das mehr Rezepte verlangt.
- „glutenfrei“ und „laktosefrei“ sind keine Filter mehr und stehen auch nicht mehr an den Rezepten. Das wäre eine Zusage, die die App ohne geprüfte Allergendaten nicht halten kann. Codex hat ein so gekennzeichnetes Rezept mit gewöhnlicher Sojasauce gefunden.
- Eigene Rezepte von Hand (I5, S7-3) gehören zur ersten Version, weil der Prüfbildschirm des Imports dasselbe Formular ist.
- Kein Icon-Wechsel und kein Timer auf dem Sperrbildschirm in der ersten Version.

**Vor TestFlight nötig**

- Apple-Entwicklerkonto (99 US-Dollar im Jahr). Für die Abnahme über Expo Go braucht es das Konto nicht. Die Anmeldung kann einige Tage dauern.

**Offen vor dem Store, nicht vor dem Bau**

- Name: „Recipster“ ist Arbeitstitel. Kandidaten „Leckr“ und „Crispee“ haben die Schnellprüfung bestanden (keine identische Marke, keine gleichnamige App, .app frei). Das ist keine Rechtsberatung, vor dem Store sollte eine Markenrecherche bestätigen.
- Nährwerte: Bis zur Nachrechnung tragen sie den Zusatz „geschätzt“. Vor dem Store werden sie aus Werten je 100 g am Zutatenkatalog berechnet (Quelle Bundeslebensmittelschlüssel oder USDA), und die Einordnung „Keto“ folgt aus den berechneten Kohlenhydraten. Dazu kommt der Hinweis, dass die App keine medizinische Ernährungsberatung ist.
- Rechtliche Prüfung des Link-Imports, vor allem der Übernahme fremder Zubereitungstexte in ein bezahltes Produkt.
- Schrift des Schriftzugs. Gebaut ist Fredoka, das Konzept lässt die Wahl offen.
- Rechte an den erzeugten Figuren: Nutzungsbedingungen des Bildgenerators prüfen, die Hauptfigur als Marke anmelden.
- Snack: Die Mahlzeit gibt es für Planeinträge, Notizen und eigene Rezepte. Mitgelieferte Snack-Rezepte fehlen noch und kommen mit einem Rezeptpaket. Auch vegane Rezepte gibt es erst drei.
- Seiten für Datenschutz und Hilfe. Platzhalter ohne Funktion stehen nicht mehr in den Einstellungen.
- Rezeptbilder: Sie sind mit der Gemini API erzeugt (bezahlte Variante). Laut den Bedingungen der Gemini API, gelesen am 28.11.2026, beansprucht Google kein Eigentum an erzeugten Inhalten, kann Ähnliches aber auch für andere erzeugen, und stellt für erzeugte Inhalte nicht frei. Zum Vertrieb im App Store sagt die Seite nichts. Der Hinweis „Serviervorschlag, mit KI erzeugt“ steht seit Fassung 3 an jedem Rezeptbild und in den Einstellungen. Vor dem Store: ein kurzer Blick eines Anwalts, auch auf die Kennzeichnungspflichten für KI-Bilder.
- Datenschutzerklärung, Anbieterangaben.
- Rezeptbestand: mindestens 20 Rezepte je Mahlzeit für jede Ernährungsform und für Keto, damit die Wiederholungssperre W2 im Alltag nicht ständig aufgehoben wird. Heute sind es weniger, die Regel W4 fängt das ab.

**Prüfstand dieser Spec:** Fassung 1 wurde am 28.11.2026 von Gemini unabhängig geprüft (Urteil: nicht baureif, 5 Blocker). Fassung 2 wurde am selben Tag von Gemini erneut geprüft (Urteil: baureif mit Auflagen). Fassung 3 arbeitet diese Auflagen ein und ist bisher nur eigengeprüft.
