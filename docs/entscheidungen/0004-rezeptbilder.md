# 0004 Rezeptbilder

Stand 28.11.2026. Status: umgesetzt, Bilder erzeugt.

## Entscheidung

- Die Bilder der mitgelieferten Rezepte werden einmal mit einem Bildgenerator erzeugt und als Dateien mit der App ausgeliefert: `assets/images/rezepte/<rezept-id>.jpg`, quadratisch, 1024 Pixel Kantenlänge. Die App erzeugt zur Laufzeit keine Bilder und ruft dafür keinen Dienst auf. Das passt zur ersten Version ohne Konto und ohne Server.
- Der Prompt je Rezept steht in `data/bildprompts.json`: ein gemeinsamer Stil und ein Motiv je Rezept. Das Motiv zeigt nur, was im Rezept vorkommt.
- `npm run bildliste` schreibt `src/lib/rezeptbilder.ts` aus dem Ordner. Die Pipeline prüft, dass die Liste zum Ordner passt.
- Fehlt ein Bild, zeigt `Rezeptbild` einen Platzhalter in der gewählten Farbwelt.
- Eigene und importierte Rezepte bekommen kein Bild. Fotos fremder Seiten werden nicht übernommen (AGENTS.md).

## Erzeugen

`scripts/bilder-erzeugen.mjs` ruft die Gemini API auf (`npm run bilder`, zuerst `npm run bilder -- --probe`). Das Skript ist nach der Dokumentation geschrieben und noch nie mit einem echten Schlüssel gelaufen. Preise laut Preisseite von Google am 28.11.2026: `gemini-3.1-flash-image` 0,067 US-Dollar je Bild in 1024 Pixel, ein kostenloses Kontingent für Bilder gibt es in der API nicht. 33 Bilder kosten damit rund 2,20 US-Dollar. Alle erzeugten Bilder tragen laut Google ein unsichtbares SynthID-Wasserzeichen.

## Offen

- Bestätigung des Bildgenerators durch Rasmus (Vorschlag: Gemini API, weil er Google AI Ultra hat). Ob sein Abo die API-Kosten deckt, sagt die Hilfeseite von Google nicht. Der API-Schlüssel kommt nie ins Repository, in den Chat oder in ein Protokoll. Das Skript zum Erzeugen liest ihn aus einer Umgebungsvariablen auf dem Rechner, auf dem es läuft.
- Nutzungsrechte an den erzeugten Bildern für eine verkaufte App sind vor dem Store gegen die Bedingungen des gewählten Anbieters zu prüfen.
- Ob die Bilder in der App als erzeugte Serviervorschläge gekennzeichnet werden.
- Größe der App: 33 Bilder sollten zusammen unter 10 MB bleiben, sonst kleiner rechnen.

## Nachtrag 28.11.2026: Probelauf

Rasmus hat den Probelauf mit einem Schlüssel aus AI Studio gestartet. Die API antwortete mit HTTP 402 „prepayment credits are depleted“: Das Projekt braucht vorausbezahltes Guthaben, das Testguthaben von Google Cloud griff so nicht. Es wurde kein Bild erzeugt. Rasmus gibt dafür kein Geld aus und erzeugt die Bilder von Hand über sein Abo. Das Skript bleibt für spätere Rezeptpakete und beendet sich nach einem Fehler jetzt ohne Absturz unter Windows. Mit einem Schlüssel, der Guthaben hat, ist es weiter ungeprüft.

## Nachtrag 28.11.2026: Bilder erzeugt

Rasmus hat 5 Euro Guthaben in AI Studio aufgeladen und alle 33 Bilder mit `npm run bilder` unter Windows erzeugt (Modell `gemini-3.1-flash-image`). Das Skript ist damit mit einem echten Schlüssel gelaufen. Die Bilder waren je knapp 1 MB groß und sind auf JPEG-Qualität 76 neu gespeichert, zusammen 6,1 MB. Die Originale stehen im Commit `addc143`.

Eigenprüfung durch Claude, jedes Bild angesehen: Alle 33 zeigen das Gericht des Rezepts, kein Bild enthält Text oder Menschen. Abweichungen sind Garnituren, die nicht im Rezept stehen: Dill auf dem Lachs, Basilikum und geriebener Käse bei beiden Nudelgerichten, Brot neben der Shakshuka, Koriander und Chili im Garnelen-Curry, Petersilie an mehreren Stellen. Die Linsen-Bolognese zeigt Spaghetti. Ob das so bleibt, entscheidet Rasmus.

## Nachtrag 28.11.2026: Bedingungen von Google

Gelesen wurden die Bedingungen der Gemini API (https://ai.google.dev/gemini-api/terms), das Ergebnis steht in `docs/spec.md` Abschnitt 5. Das ist keine Rechtsberatung. Offen vor dem Store sind der KI-Hinweis in der App und die Prüfung durch einen Anwalt.
