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
| Planeintrag | Kennung, Datum, Mahlzeit (Frühstück, Mittagessen, Abendessen oder Snack), Rezept oder Notiztext, Portionen, gekocht ja oder nein, schon eingekaufte freie Zeilen (Stelle und Text) | Nutzer |
| Haken | Zutat, abgehakte Menge in der Basiseinheit | Nutzer |
| Eintrag von Hand | Kennung, Text, abgehakt | Nutzer |
| Kaufzähler | Name, Anzahl der Einkäufe | Nutzer |
| Vorratseintrag | Zutat, vorhanden ja oder nein, gekauft am | Nutzer |
| Rezeptstatus | Rezept, „mag ich nicht“, zuletzt gekocht am | Nutzer |
| Laufende Timer | Rezept, Schritt, Endzeit, Startdauer, Kennung der geplanten Mitteilung | Nutzer |
| Einstellungen | Personenzahl, Ernährungsformen, Kochwelt (eine Kochfigur mit einer ihrer drei Farbwelten, Anhang A) | Nutzer |
| Einmal-Hinweise | Startbildschirm gesehen, Hinweis zur Stummschaltung gesehen | Nutzer |

Die Einkaufsliste selbst wird nicht gespeichert. Sie wird bei jeder Anzeige aus Plan, Vorrat und Haken berechnet. Gespeichert werden nur Haken, Einträge von Hand und der Kaufzähler.

**Bewusste Vereinfachungen**

- Der Vorrat kennt nur „vorhanden“ oder „nicht vorhanden“, keine Mengen. Das vermeidet falsche Bestände. Der Nachteil: Die App weiß nicht, ob der Rest Reis für das nächste Gericht reicht, und eine als vorhanden geführte Zutat erscheint auch dann nicht auf der Liste, wenn ein später geplantes Gericht mehr davon braucht. Dafür gibt es vor dem Einkauf den Schritt „Vorrat prüfen“.
- Der Katalog wird vom Nutzer nicht erweitert. Was beim Import keiner Zutat zugeordnet wird, bleibt eine freie Zeile (Regeln I2 und I3). So entstehen im Katalog keine Dubletten und keine Zutaten ohne Einheit.
- Die Basiseinheit einer Zutat ist immer die Einheit, in der man sie einkauft: Zwiebeln und Eier in Stück, Mehl in Gramm, Öl in Milliliter.

**Vorbereitet für später, ohne es jetzt zu bauen**

- Updates: Mitgelieferte Rezepte und Zutaten behalten ihre Kennung über alle Versionen, Zutaten auch ihre Basiseinheit. Ein Test hält Kennung und Basiseinheit jeder Zutat fest, eine Änderung braucht einen Umwandlungsschritt. Weil die Daten Dateien sind und keine Zeilen in der Nutzerdatenbank, braucht ein Update sonst keinen Abgleich. Verweist ein Planeintrag auf ein Rezept, das es nicht mehr gibt, bleibt der Eintrag stehen und wird als „nicht mehr verfügbar“ gezeigt. Verweist ein Rezept auf eine Zutat, die es nicht mehr gibt oder die sich nicht mehr umrechnen lässt, steht das am Rezept, im Kochmodus und auf der Einkaufsliste. Die Liste bricht deshalb nie ab.
- Schemaänderungen: Die Nutzerdaten tragen eine Versionsnummer. Jede Änderung am Aufbau erhöht sie und bringt einen Umwandlungsschritt mit eigenem Test mit. Beim Laden bleibt alles Gültige erhalten, Ungültiges wird durch Startwerte ersetzt.
- Zweite Sprache: Texte der Oberfläche liegen in einer Sprachdatei. Mitgelieferte Daten bekommen je Sprache eine eigene Datei mit denselben Kennungen. Nutzerdaten enthalten keine Katalogtexte.
- Abgleich zwischen Geräten: Planeinträge, Einträge von Hand und eigene Rezepte haben zufällige, stabile Kennungen. Zeitstempel und Löschmarken kommen mit dem Schemaschritt, der den Abgleich einführt. Vorher gibt es keinen zweiten Bestand, mit dem etwas zusammenzuführen wäre.
- Kauf: Es gibt genau eine Stelle im Code, die entscheidet, ob eine Funktion benutzt werden darf (`src/lib/funktionen.ts`). In der ersten Version ist die Antwort immer ja, und die Bildschirme fragen dort noch nicht nach. Die Abfrage wird mit dem Preismodell eingebaut, nicht vorher.

## 3 Regeln

Jede Regel hat eine Kennung, auf die sich die Tests beziehen.

**Mengen und Portionen**

- **M1** Jede Zutat hat eine Basiseinheit. Esslöffel, Teelöffel und Stück werden über den Katalog in die Basiseinheit umgerechnet, etwa ein Esslöffel Butter in Gramm. Anzeige: Löffel in Vierteln und nie weniger als ein Viertel, Stück in Halben, beides als Bruch („1 ½ EL“). Gramm und Milliliter stehen immer als Dezimalzahl mit Komma, nie als Bruch: ab 10 ohne Nachkommastelle, darunter mit einer („2,5 g“, „0,3 ml“). Eine Menge über null wird nie als 0 gezeigt, die kleinste Anzeige ist bei Gramm und Milliliter 0,1, bei Löffeln ein Viertel und bei Stück ein Schritt (M3). Der Einkauf rechnet bei Löffeln mit genau der Menge, die das Rezept zeigt, und zwar in dieser Reihenfolge: jede Zeile auf Viertel runden, dann in die Basiseinheit umrechnen, dann zusammenzählen (E2). Direkt in Gramm oder Milliliter erfasste Zeilen werden nicht vorher gerundet.
- **M2** Der Faktor ist Portionen geteilt durch die Portionen des Rezepts. Gekocht wird für 1 bis 12 Personen. Ein eigenes oder eingelesenes Rezept kann auf bis zu 48 Portionen ausgelegt sein, diese Basis bleibt erhalten. Die Personenzahl aus den Einstellungen ist nur die Vorbelegung beim Öffnen eines Rezepts und beim Anlegen eines Planeintrags. Für alles, was aus dem Plan entsteht (Einkaufsliste, Kochen aus dem Plan), gelten die Portionen des Planeintrags.
- **M3** Stück wird je Zutatenzeile aufgerundet, so wie das Rezept die Zeile zeigt, und zwar auf den Schritt aus dem Katalog: ganze Stück bei Ei, Knoblauchzehe oder Fischfilet, halbe Stück bei Zwiebel, Gurke, Avocado oder Zitrone. Die kleinste Menge ist ein Schritt. Stehen zwei Zeilen derselben Zutat im Rezept (ein Ei für den Teig, eines zum Bestreichen), wird jede für sich gerundet: Halbiert zeigt das Rezept zweimal 1 Ei, und die Einkaufsliste zählt 2 Eier. Begründung: Gekocht wird nach den angezeigten Zeilen, und die Liste muss genau das abdecken.
- **M4** „Prise“ wird nicht umgerechnet. Sie bleibt bei jeder Portionszahl gleich und hat auf der Einkaufsliste keine Menge. Salz und Pfeffer zum Abschmecken stehen als „nach Geschmack“ ohne Zahl in den Zutaten. Jedes Gewürz, das ein Schritt nennt, hat eine Zutatenzeile. Schritte nennen keine festen Mengen oder Stückzahlen, weil sie bei anderer Portionszahl falsch wären. „Nach Geschmack“ lässt sich auch in eigenen Rezepten wählen.
- **M5** Timer und Garzeiten ändern sich mit der Portionszahl nicht. Weicht die Portionszahl vom Rezept ab, steht das als Hinweis am Rezept.

**Vorschläge im Wochenplan**

Ein Vorschlag wird je Tag und Mahlzeit gezogen, es gibt keinen Knopf „ganze Woche füllen“.

1. **W1** Harte Filter: gewählte Ernährungsformen (alle müssen passen), passende Mahlzeit, nicht „mag ich nicht“.
2. **W2** Wiederholungssperre: kein Rezept, das vom 14. Tag vor bis zum 6. Tag nach dem Zieltag im Plan steht, beide Grenzen eingeschlossen. Es zählen alle Planeinträge mit diesem Rezept, auch gekochte und solche zu einer anderen Mahlzeit desselben Tages. Damit schlägt die App in einer Woche nichts doppelt vor. Die Sperre gilt nur für Vorschläge: Wer ein Rezept von Hand wählt oder ein Gericht verschiebt, darf wiederholen. Beim Verschieben zeigt die App an jedem Tag, an dem dasselbe Rezept schon steht, „schon geplant“.
3. **W3** Reihenfolge: zuerst Rezepte mit mehr vorhandenen Zutaten (die absolute Zahl, nicht der Anteil), bei gleicher Zahl die kürzere Kochzeit, bei gleicher Zeit der Titel in deutscher Sortierung. „Vorhanden“ heißt dasselbe wie in E3, also auch „immer im Haus“. Jede Zutat zählt einmal, eine Zutat, die es im Katalog nicht mehr gibt, als nicht vorhanden. Freie Zeilen zählen nicht. Ein Rezept ohne Kochzeit gilt als unbekannt lang: Bei gleichem Vorrat steht es hinter allen mit Kochzeit. Mehr Vorrat geht vor, auch wenn die Kochzeit fehlt. Im Filter nach Kochzeit erscheint es nicht.
4. **W4** Gibt es keinen Treffer, wird die Wiederholungssperre aufgehoben, mit dem Hinweis, dass deshalb Wiederholungen kommen. Gibt es dann immer noch keinen, nennt der Hinweis den Filter, der als erster alles ausschließt, in dieser Reihenfolge: Es gibt zur Mahlzeit gar kein Rezept, die Ernährungsform schließt alle aus, oder „Mag ich nicht“ schließt alle übrigen aus. Jeder Fall hat einen eigenen Text, der sagt, was der Nutzer tun kann. Die App zeigt nie eine leere Fläche ohne Erklärung.
5. **W5** „Mag ich nicht“ lässt sich in den Einstellungen in einer Liste zurücknehmen. Gibt es ein ausgeschlossenes Rezept nach einem Update nicht mehr, steht es dort als „Rezept nicht mehr verfügbar“ und lässt sich ebenfalls zurücknehmen.

**Von Hand planen und Verschieben**

- „Aus Rezepten wählen“ zeigt alle Rezepte, die zu den gewählten Ernährungsformen passen und nicht „mag ich nicht“ sind. Die Ernährungsform ist die harte Grenze der App, und ein ausgeschlossenes Rezept lässt sich weiter über seine Rezeptseite einplanen. Die Mahlzeit filtert hier nicht, sie wird nur für den neuen Eintrag übernommen.
- Ein Gericht lässt sich auf jeden Tag von heute bis acht Wochen nach dieser Woche verschieben, so weit wie die Seite Woche reicht. Ein Eintrag in der Vergangenheit lässt sich auch auf seine eigenen früheren Tage legen. Die Auswahl zeigt 14 Tage. Bei einem künftigen Eintrag beginnt sie mit dem Siebentageblock ab heute, in dem er steht (heute, heute + 7, heute + 14 und so weiter, höchstens heute + 49), bei einem vergangenen Eintrag an seinem eigenen Tag. Sie lässt sich wochenweise blättern und beginnt nach dem Schließen wieder beim Eintrag. Tage, an denen dasselbe Rezept schon steht, sind markiert, bleiben aber wählbar, weil W2 nur Vorschläge sperrt.
- „Einplanen“ auf der Rezeptseite bietet die nächsten 14 Tage. Ein späterer Tag wird danach über „Verschieben“ gewählt.
- Wer ein Rezept ohne Planeintrag fertig kocht (über die Rezeptseite), bekommt einen erledigten Planeintrag für heute. So zählt es für die Wiederholungssperre W2 und steht als gekocht im Plan.
- Eine Folgeaktion aus einem Blatt (Rezept öffnen, Kochen, „Fertig gekocht“, „Aus Rezepten wählen“) öffnet den nächsten Bildschirm erst, wenn das Blatt ganz geschlossen ist. iOS zeigt kein zweites Modal, solange das erste noch hinausfährt.

**Einkaufsliste**

- **E1** Zeitraum: von heute an 7 oder 14 Tage, umschaltbar, Vorgabe 7. Es zählen alle Planeinträge mit Rezept in diesem Zeitraum, die nicht als gekocht markiert sind. Notizen zählen nicht.
- **E2** Je Zutat werden die Mengen zusammengezählt, die die Rezepte anzeigen, also nach M3. Stück wird in der Summe auf ganze Stück aufgerundet, weil man ganze Stück kauft. Drei Gerichte mit je einem aufgerundeten Ei ergeben drei Eier, drei mit je einer halben Zwiebel ergeben zwei Zwiebeln. Gramm und Milliliter werden ungerundet zusammengezählt und erst in der Summe für die Anzeige gerundet: Zwei Einträge mit je 62,5 g Mozzarella zeigen im Rezept je 63 g und auf der Liste 125 g.
- **E3** Zutaten, die als vorhanden gelten, erscheinen nicht. Vorhanden ist, was der Nutzer so markiert hat. Ohne Angabe des Nutzers gilt „immer im Haus“ aus dem Katalog.
- **E4** Ein Haken merkt sich die Menge, die beim Abhaken auf der Liste stand. Steigt der Bedarf danach durch eine Planänderung, ist die Zutat wieder offen und zeigt nur die Differenz, mit dem Hinweis, wie viel schon abgehakt ist. Sinkt der Bedarf, bleibt der Haken. Einträge von Hand bleiben bei jeder Neuberechnung unverändert. Der Haken hängt an der Zutat, nicht am gewählten Zeitraum. Er merkt sich, bis zu welchem Tag die Liste beim Abhaken reichte. Für eine abgehakte Zutat zählt der Bedarf bis zu diesem Tag, auch wenn danach ein kürzerer Zeitraum gewählt ist: Wer in der 14-Tage-Ansicht drei von vier Eiern abgehakt hat, sieht das vierte Ei auch in der 7-Tage-Ansicht als offen.
- **E5** „Einkauf abschließen“ bucht alle abgehakten Zutaten als vorhanden in den Vorrat, setzt ihr Kaufdatum auf heute, erhöht den Kaufzähler um eins je Eintrag und entfernt die Haken und die abgehakten Einträge von Hand. Nur hier wird das Kaufdatum durch den Einkauf gesetzt. Es zählen alle gespeicherten Haken, auch die außerhalb des gerade gewählten Zeitraums. Ein Posten, der auf der angezeigten Liste offen ist, wird nicht gebucht: Sein Haken bleibt, bis er abgehakt ist. Das gilt für einen Teilkauf nach E4 genauso wie für einen Haken „nach Geschmack“, zu dem später eine Menge dazukam. Ein Wechsel des Zeitraums kann deshalb keinen offenen Rest verstecken, weil der Rest nach E4 auf der Liste bleibt. Ein Haken an einer Zutat, deren Bedarf sich nach einer Katalogänderung nicht berechnen lässt oder die es im Katalog nicht mehr gibt, bleibt ebenfalls stehen und wird nicht gebucht. Bedarf, der erst nach dem gewählten Zeitraum und nach dem Zeitraum des Hakens anfällt, hält den Abschluss nicht auf. Er steht danach nicht mehr auf der Liste, weil die Zutat als vorhanden gilt (siehe Vereinfachung zum Vorrat in Abschnitt 2). Abgehakte freie Zeilen zählen wie Einträge von Hand für den Kaufzähler. Abgehakte freie Zeilen (E7) gelten danach als eingekauft und erscheinen für diesen Planeintrag nicht mehr. Einträge von Hand wandern nie in den Vorrat.
- **E6** „Häufig gekauft“ zeigt höchstens 8 Einträge mit den meisten Einkäufen, ab dem ersten Einkauf, ohne das, was schon auf der Liste steht (berechnete Posten, freie Zeilen und Einträge von Hand). Ein Tipp darauf legt immer einen Eintrag von Hand an, auch wenn der Name einer Katalogzutat entspricht. Er wandert deshalb nicht in den Vorrat.
- **E7** Freie Zeilen aus eigenen Rezepten (I3) erscheinen als Text unter „Sonstiges“. Sie werden nicht zusammengezählt und nicht mit dem Vorrat abgeglichen. Zwei gleichlautende Zeilen eines Rezepts haben getrennte Haken.

**Vorrat**

- **V1** Der Vorrat ist über „Vorrat prüfen“ auf der Seite Einkauf erreichbar. Er hat keinen eigenen Bereich in der Leiste.
- **V2** „Fertig gekocht“ gibt es an zwei Stellen: am Planeintrag (Seiten Heute und Woche) und am Ende des Kochmodus. Danach fragt die App, welche Zutaten aufgebraucht sind. Vorgewählt sind alle Zutaten des Rezepts ohne „immer im Haus“.
- **V3** „Bald aufbrauchen“ erscheint auf der Seite Heute, wenn bis zum Ablauf (Kaufdatum plus Haltbarkeit) höchstens 2 Tage bleiben, bei Zutaten mit höchstens 3 Tagen Haltbarkeit höchstens 1 Tag. Ist der Ablauf überschritten, steht dort „seit n Tagen über der Haltbarkeit“. Ohne Kaufdatum oder bei unbegrenzter Haltbarkeit gibt es keinen Hinweis. Mitteilungen außerhalb der App gibt es dafür nicht.

**Kochmodus**

- **K1** Der Bildschirm bleibt an, solange der Kochmodus offen ist.
- **K2** Ein Timer speichert seine Endzeit, nicht die Restzeit. Mehrere Timer dürfen gleichzeitig laufen, höchstens einer je Schritt, auch bei doppeltem Tippen. Laufende Timer sind in jedem Schritt sichtbar. Sie laufen weiter, bis „Fertig gekocht“ bestätigt ist, egal ob im Kochmodus, auf Heute oder in der Woche. Dann enden die Timer des Rezepts samt Mitteilungen, ebenso wenn ein eigenes Rezept geändert oder gelöscht wird. Das gilt auch für einen Timer, dessen Mitteilung in diesem Moment noch geplant wird oder gerade erst geplant wurde: Die Kennung der Mitteilung wird beim Start sofort gemerkt, nicht erst mit dem nächsten Zeichnen des Bildschirms. Ein Planeintrag aus einem Link zählt im Kochmodus nur, wenn er zu dem geöffneten Rezept gehört. Die Übersicht zeigt auch Timer anderer Rezepte.
- **K3** Für jeden Timer wird eine lokale Mitteilung mit Ton zur Endzeit geplant. Sie kommt auch bei gesperrtem iPhone. Bei Stummschaltung oder einem Fokus kann sie lautlos bleiben, das sagt die App einmalig vor dem ersten Timer. Lehnt jemand Mitteilungen ab, steht das vor dem Start jedes Timers da, und der Timer läuft nur in der App. Die Erlaubnis wird bei jeder Rückkehr in die App und vor jedem Start neu gelesen. Fällt dabei auf, dass sie sich geändert hat, zeigt die App erst den Hinweis zum neuen Stand und startet den Timer beim nächsten Tippen. Das gilt in beide Richtungen, also auch für den Hinweis zu Stummschaltung und Fokus nach neu erteilter Erlaubnis. Hat ein laufender Timer keine Mitteilung oder fehlt die Erlaubnis inzwischen, steht das an jeder Stelle, die ihn zeigt. Vor der Erstauswahl fragt die App nicht nach Mitteilungen.
- **K4** Der Tipp kommt immer von der gewählten Kochfigur. Die Texte sind für alle Figuren gleich.

**Eigene Rezepte und Link-Import**

- **I1** Import nur auf ausdrückliche Aktion, ein Link je Aktion, nur ins private Kochbuch auf dem Gerät, immer mit Quellenlink. Fremde Fotos werden nicht gespeichert. Es gibt keinen Server, der fremde Seiten abruft oder speichert.
- **I2** Die App liest die strukturierten Rezeptdaten der Seite (schema.org/Recipe). Jede Zutatenzeile wird in Menge, Einheit und Name zerlegt und mit Name und Mehrzahl des Katalogs verglichen. Vorgeschlagen wird nur, wenn der ganze Name genau eine Katalogzutat trifft und Gebinde und Einheit dazu passen. Es wird nicht geraten: „2 Dosen Tomaten“, „veganer Feta“ und „Hafermilch“ bleiben freie Zeilen, ebenso jede Zeile mit einer Angabe in Klammern, die nicht zum Katalognamen gehört („Feta (vegan)“, „Dose (100 g Füllmenge)“), oder mit einem Warenmerkmal hinter dem Komma. Zubereitungshinweise wie „gewürfelt“ stören nicht. Beim Zuordnen von Hand wird eine Menge nur übernommen, wenn ihre Einheit zur Zutat passt. Nennt die Zeile zu einem Stück oder Gebinde eine eigene Größe („1 Dose Kichererbsen, 100 g Füllmenge“), muss sie bis auf 5 Prozent zur Stückgröße des Katalogs passen. Sonst bleibt die Zeile frei, und auch beim Zuordnen von Hand wird keine Menge vorbelegt. Die Portionszahl der Seite bleibt die Basis des Rezepts. Eindeutig ist nur eine ganze Zahl. Bei „1 Blech“, einer Spanne („4–6 Portionen“, vorgeschlagen wird die größere Zahl) oder einer Kommazahl („2,5 Portionen“, aufgerundet) bittet die App, die Zahl zu prüfen. Der Hinweis bleibt stehen, bis ein neuer Abruf gelingt. Kürzt die App ein sehr langes Rezept, sagt sie das.
- **I3** Vor dem Speichern sieht der Nutzer jede Zeile mit dem Vorschlag und kann die Zutat aus dem Katalog wählen, Menge und Einheit ändern oder die Zeile als freien Text behalten. Freie Zeilen stehen im Rezept wie im Original, werden nicht umgerechnet und folgen E7.
- **I4** Findet die App keine strukturierten Rezeptdaten, ist die Adresse ungültig, das iPhone offline, die Seite zu groß oder gibt die Seite das Rezept nicht heraus (zum Beispiel Fehler 403 oder 404), erscheint eine Meldung, die den Grund nennt und sagt, was der Nutzer tun kann. Es wird nichts gespeichert. Als Quelle gilt die Adresse, von der die Daten wirklich gelesen wurden, nicht der Inhalt des Eingabefelds.
- **I5** Ein eigenes Rezept lässt sich auch ohne Link von Hand anlegen, mit demselben Formular wie in I3. Eigene Rezepte lassen sich ändern und löschen. Pflicht sind ein Titel und mindestens eine Zutat oder ein Schritt, dazu eine Menge an jeder zugeordneten Zutat außer bei „Prise“ und „nach Geschmack“. Mengen dürfen Brüche sein (1/2, ¼). Schwerpunkte, Tags, Nährwerte und Timer lassen sich in der ersten Version nicht eintragen. Ein gelöschtes Rezept bleibt im Plan als „nicht mehr verfügbar“ stehen.

**Einordnung der Rezepte**

- Schwerpunkt (Fitness, Keto, Fisch, Familie) ist die redaktionelle Sammlung. Er ist Filter in der Rezeptliste und keine Einstellung.
- Ernährungsform (vegetarisch, vegan, pescetarisch) ist die harte Grenze. Sie ist Einstellung, Filter in der Rezeptliste und Filter W1.
- Tags sind freie Stichworte. Sie stehen am Rezept zur Information und werden von der Suche gelesen. Sie filtern nicht und sind keine Einstellung.
- Mahlzeit, Schwerpunkt und Ernährungsform werden mit ihrem festen Wert gespeichert. Angezeigt wird der Text aus der Sprachdatei.

## 4 Bauschritte und Abnahmekriterien

Jede Zeile ist ein Kriterium mit eigener Kennung für den zugehörigen Test. Die Schritte bauen aufeinander auf. Nach Schritt 5 ist die App im Alltag benutzbar.

| Kennung | Bauschritt | Kriterium |
| --- | --- | --- |
| S0-1 | 0 Probe | Ein leeres Projekt läuft über Expo Go auf deinem iPhone. |
| S0-2 | 0 Probe | Eine geplante lokale Mitteilung kommt in Expo Go auf deinem iPhone bei gesperrtem Bildschirm an. Das Ergebnis steht in `docs/entscheidungen/`. |
| S1-1 | 1 Grundgerüst | Vier Bereiche Heute, Woche, Rezepte, Einkauf sind über die Leiste erreichbar, das Menü oben rechts öffnet die Einstellungen. |
| S1-2 | 1 Grundgerüst | Farben und Schriften folgen Anhang A. Ein Test prüft, dass `src/constants/theme.ts` dieselben Werte enthält. Der sichtbare App-Name steht nur in `app.json`. Ein Test prüft, dass Name und Schriftzug daraus abgeleitet werden. Alle sichtbaren Texte und Bedienzeichen kommen aus `src/i18n/de.ts`. |
| S1-3 | 1 Grundgerüst | Bei jedem Pull Request laufen Build, Lint, Typprüfung, Tests, `npm audit` (schlägt ab Stufe high fehl, ab dem 01.02.2027 ab Stufe moderate, siehe Entscheidung 0003), Gitleaks (schlägt bei jedem Fund fehl) und CodeQL. Die Typprüfung erzeugt vorher die Routentypen, damit ein falsches Navigationsziel scheitert. |
| S2-1 | 2 Rezepte | Alle mitgelieferten Rezepte erscheinen in der Liste und lassen sich öffnen. |
| S2-2 | 2 Rezepte | Filter: Schwerpunkt (einer), Ernährungsform (mehrere, alle müssen passen, vorbelegt aus den Einstellungen und bei deren Änderung nachgeführt), Mahlzeit (eine), Kochzeit (bis 20, bis 30 oder bis 45 Minuten), Suche in Titel, Zutaten (Einzahl und Mehrzahl), freien Zeilen und Tags. Verschiedene Filter gelten zusammen. Ohne Treffer steht ein Hinweis mit einem Knopf zum Zurücksetzen da. |
| S2-3 | 2 Rezepte | Bei geänderter Portionszahl stimmen alle Mengen nach M1 bis M4: Eier bleiben ganze Stück, eine Zwiebel wird höchstens halbiert, Löffel stehen in Vierteln und nie als 0. Weicht die Portionszahl vom Rezept ab, steht der Hinweis aus M5 am Rezept. |
| S2-4 | 2 Rezepte | „Mag ich nicht“ entfernt das Rezept aus Vorschlägen und lässt sich in den Einstellungen zurücknehmen. |
| S2-5 | 2 Rezepte | Jedes mitgelieferte Rezept zeigt in der Liste und auf der Rezeptseite ein Bild. Fehlt das Bild, steht ein Platzhalter in der gewählten Farbwelt. Die Bilder liegen in der App und brauchen kein Netz. Eigene und importierte Rezepte haben kein Bild und zeigen den Platzhalter. Kein Bild zeigt etwas, das der Ernährungsform des Rezepts widerspricht (zum Beispiel Käse bei vegan). Jedes Bild ist gekennzeichnet: auf der Rezeptseite mit „Serviervorschlag, mit KI erzeugt“ unter dem Bild, in Listen mit dem Zeichen „KI-Bild“ auf dem Bild, das VoiceOver als „Serviervorschlag, mit KI erzeugt“ vorliest. Ein Platzhalter trägt kein Zeichen. |
| S3-1 | 3 Wochenplan | Ein Tag kann mehrere Gerichte haben. Ein Gericht lässt sich auf jeden anderen Tag im Bereich der Seite Woche verschieben, auch aus Woche 3 und später, und die Auswahl zeigt den eigenen Tag des Eintrags. |
| S3-2 | 3 Wochenplan | Vorschläge folgen W1 bis W4. Tests prüfen die Grenzen −15, −14, 0, +6 und +7 Tage, den Vorrang des Vorrats vor der Kochzeit, den Titelentscheid und jeden Grund aus W4. |
| S3-3 | 3 Wochenplan | Statt eines Rezepts lässt sich eine Notiz eintragen. |
| S3-4 | 3 Wochenplan | Die Portionen eines Planeintrags lassen sich abweichend von den Einstellungen ändern. Die Einkaufsliste rechnet mit den Portionen des Eintrags (M2). Wer das Rezept aus dem Plan öffnet, sieht und kocht es mit diesen Portionen, und „Fertig gekocht“ gilt für diesen Planeintrag. |
| S4-1 | 4 Einkauf | Die Liste folgt E1 bis E3 und ist nach Abteilung sortiert. |
| S4-2 | 4 Einkauf | Haken und eigene Einträge folgen E4: Nach einer Planerhöhung ist nur die Differenz offen und bleibt es auch nach „Einkauf abschließen“. |
| S4-3 | 4 Einkauf | „Einkauf abschließen“ folgt E5, „Häufig gekauft“ folgt E6. |
| S4-4 | 4 Einkauf | „Fertig gekocht“ am Planeintrag und „Bald aufbrauchen“ folgen V2 und V3. |
| S5-1 | 5 Kochmodus | Schritte lassen sich vor und zurück blättern, der Bildschirm bleibt an. Am Ende steht „Fertig gekocht“ nach V2. |
| S5-2 | 5 Kochmodus | Ein Timer meldet sich bei gesperrtem iPhone zur Endzeit. Richtwert sind höchstens 5 Sekunden danach, gemessen von Hand am Gerät ohne Stromsparmodus. iOS garantiert den Zeitpunkt nicht. Nach Schließen und Öffnen der App stimmt die Restzeit auf 1 Sekunde, das prüft ein Test über die gespeicherte Endzeit. |
| S5-3 | 5 Kochmodus | Zwei Timer aus verschiedenen Schritten laufen gleichzeitig und melden sich einzeln (K2). Die Hinweise aus K3 erscheinen. |
| S6-1 | 6 Koch-Auswahl | Beim ersten Start lässt sich eine von sechs Figuren mit Farbwelt wählen. Ohne Auswahl gilt der Kürbis. Der Hinweis zu Allergenen steht auf diesem Bildschirm. |
| S6-2 | 6 Koch-Auswahl | Die Auswahl ändert Farben, Logo-Figur und Tippgeber sofort und bleibt nach Neustart erhalten. |
| S7-1 | 7 Eigene Rezepte | Ein Link auf eine Seite mit strukturierten Rezeptdaten führt zum Prüfbildschirm nach I2 und I3. Nach dem Speichern steht das Rezept mit Quellenlink im Kochbuch. |
| S7-2 | 7 Eigene Rezepte | Für jeden der fünf Fälle aus I4 erscheint die festgelegte Meldung, und nichts wird gespeichert. Tests stellen die Antworten der Seite nach. |
| S7-3 | 7 Eigene Rezepte | Ein Rezept lässt sich von Hand anlegen, ändern und löschen (I5). |
| S7-4 | 7 Eigene Rezepte | Zugeordnete Zutaten eines eigenen Rezepts erscheinen summiert auf der Einkaufsliste, freie Zeilen nach E7. |
| S8-1 | Übergreifend | Bis zur größten normalen Schriftstufe von iOS (Einstellung „Größerer Text“ ohne die Bedienungshilfen-Stufen, also xxxLarge) ist kein Text abgeschnitten oder überlagert. Flächen mit Text haben Mindestmaße, keine festen Breiten und Höhen. Text hat einen Kontrast von mindestens 4,5 zu 1. Große Überschriften (ab 24 Punkt, oder ab 18,7 Punkt fett, wie in WCAG 2.2) brauchen mindestens 3 zu 1. Die Farbwerte prüft ein Test. Die Schriftstufe prüft Rasmus am iPhone, weil sich Dynamic Type in Tests nicht nachstellen lässt. |
| S8-2 | Übergreifend | Ein Test lädt gespeicherte Nutzerdaten mit einem anderen Rezeptbestand und mit einem geänderten Zutatenkatalog: Plan, Vorrat, Haken und eigene Rezepte sind unverändert, die Einkaufsliste rechnet weiter. Ein Lesefehler beim Start überschreibt nichts: Die App fragt, statt mit leeren Daten weiterzumachen. Scheitert das Speichern, steht das sichtbar über der App, mit einem Knopf für einen neuen Versuch. Kein Bildschirm erscheint, bevor die Daten geladen sind, und die Erstauswahl gilt für jeden Einstieg. |
| S8-3 | Übergreifend | Nährwerte stehen am Rezept mit dem Zusatz „geschätzt“. Die Einstellungen zeigen den Hinweis zu Allergenen und zu den KI-Bildern. Ein Test prüft beides am Bildschirm. |
| S8-4 | Übergreifend | Die Warnung „Nicht gespeichert“ aus S8-2 samt Knopf für einen neuen Versuch steht auch in jedem geöffneten Modal (Einstellungen, Editor, Vorrat, Auswahl) und in jedem Blatt, weil diese die Warnung über der App verdecken. |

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

## Anhang A: Kochwelten, Grundfarben und Schriften

Quelle sind die Tafeln „Sys-Uebersicht“ und App-Heute bis App-Kochmodus der Designfläche. Drei Werte sind für den Kontrast abgedunkelt (siehe `src/constants/theme.ts`). Rasmus hat am 27.11.2026 entschieden: sechs Kochfiguren mit je drei Farbwelten, wählbar beim ersten Start und in den Einstellungen, Vorgabe ist `kuerbis-1`. Eine Kochwelt ist immer eine Figur mit einer ihrer drei Farbwelten. Figur und Farben werden nicht getrennt gewählt. Die Figuren in der Reihenfolge der Auswahl: Kürbis, Pilz, Olive, Pflaume, Kartoffel, Avocado.

| Kochwelt | Farben | Knopf (primär) | Text auf Knopf | Schriftzug und Akzent | Heller Ton |
| --- | --- | --- | --- | --- | --- |
| kuerbis-1 | Petrolblau und Kürbisorange | #1F5C70 | #FFFFFF | #D2691E | #D9E3E3 |
| kuerbis-2 | Tannengrün und Kürbisorange | #3C5743 | #FFFFFF | #D2691E | #DFE0D8 |
| kuerbis-3 | Kürbisorange und Petrolblau | #A7521A | #FFFFFF | #1F5C70 | #F3E9DF |
| pilz-1 | Tannengrün und Terrakotta | #3C5743 | #FFFFFF | #B8552F | #DFE0D8 |
| pilz-2 | Petrolblau und Orange | #1F5C70 | #FFFFFF | #C9743A | #DBE0DE |
| pilz-3 | Kakao und Petrolblau | #6F4A36 | #FFFFFF | #2A6B80 | #E7DED6 |
| olive-1 | Olivgrün und Terrakotta | #4E6B35 | #FFFFFF | #B8552F | #E2E3D6 |
| olive-2 | Tomatenrot und Olivgrün | #A8432F | #FFFFFF | #4E6B35 | #EFDDD5 |
| olive-3 | Tannengrün und Koralle | #3C5743 | #FFFFFF | #D4674C | #DFE0D8 |
| pflaume-1 | Pflaumenblau und Orange | #3E447F | #FFFFFF | #C9743A | #E0DDE0 |
| pflaume-2 | Pflaumenblau und Senfgelb | #3E447F | #FFFFFF | #B4861E | #E0DDE0 |
| pflaume-3 | Orange und Pflaumenblau | #A7521A | #FFFFFF | #3E447F | #F3E9DF |
| kartoffel-1 | Petrolblau und Ocker | #1F5C70 | #FFFFFF | #B07F2A | #DBE0DE |
| kartoffel-2 | Tannengrün und Orange | #3C5743 | #FFFFFF | #C9743A | #DFE0D8 |
| kartoffel-3 | Tintenblau und Ocker | #2B4A78 | #FFFFFF | #B07F2A | #DDDEDF |
| avocado-1 | Tannengrün und Orange | #3C5743 | #FFFFFF | #C9743A | #DFE0D8 |
| avocado-2 | Avocadogrün und Koralle | #4A7038 | #FFFFFF | #D4674C | #ECEBE1 |
| avocado-3 | Terrakotta und Avocadogrün | #AB4F2C | #FFFFFF | #4A7038 | #F4E9E0 |

Grundfarben für alle Welten: Hintergrund #FAF6F0, Fläche #FFFFFF, Text #2B1D14, gedämpfter Text #6B5A4E, Linie #E7DFD3, Warnung #C0271D.

Schriften: Überschriften Fraunces SemiBold, Text DM Sans (Regular, Medium, Bold), Schriftzug Fredoka Medium.

## Anhang B: Abteilungen der Einkaufsliste

Die Liste ist in dieser Reihenfolge nach Abteilung sortiert, innerhalb der Abteilung nach Name: Gemüse, Obst, Brot, Kühlregal, Fleisch, Fisch, Tiefkühl, Konserven, Vorrat. Eine Abteilung, die hier nicht steht, kommt ans Ende. Freie Zeilen stehen unter „Sonstiges“ nach allen Abteilungen (E7).
