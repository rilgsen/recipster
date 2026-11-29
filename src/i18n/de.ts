/**
 * Alle sichtbaren Texte der App. Bildschirme enthalten keine festen Texte,
 * damit eine zweite Sprache später nur eine weitere Datei ist.
 */
export const de = {
  tabs: {
    heute: 'Heute',
    woche: 'Woche',
    rezepte: 'Rezepte',
    einkauf: 'Einkauf',
  },
  datum: {
    wochentage: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
    monate: ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'],
    heute: 'Heute',
    morgen: 'Morgen',
    zeitraum: (von: string, bis: string) => `${von} bis ${bis}`,
  },
  mengen: {
    nachGeschmack: 'nach Geschmack',
    prise: (zahl: string, eine: boolean) => (eine ? '1 Prise' : `${zahl} Prisen`),
    stueck: (zahl: string) => `${zahl} Stück`,
    stuecknamen: { Zehe: 'Zehen', Dose: 'Dosen', Bund: 'Bund' } as Record<string, string>,
  },
  zaehler: {
    wert: (beschriftung: string, wert: number) => `${beschriftung}: ${wert}`,
    weniger: (beschriftung: string) => `${beschriftung} verringern`,
    mehr: (beschriftung: string) => `${beschriftung} erhöhen`,
  },
  /** Zeichen, die als Bedienelement sichtbar sind. Ihr Name für VoiceOver steht jeweils daneben. */
  zeichen: {
    plus: '+',
    minus: '−',
    entfernen: '✕',
    haken: '✓',
    zurueck: '‹',
    weiter: '›',
    /** Trennt Angaben in einer Zeile, etwa „30 Min. · 4 Portionen“. */
    trenner: ' · ',
  },
  /** Anzeigenamen der festen Werte aus den Rezeptdaten. Gespeichert wird weiter der Wert links. */
  begriffe: {
    mahlzeit: {
      Frühstück: 'Frühstück',
      Mittagessen: 'Mittagessen',
      Abendessen: 'Abendessen',
      Snack: 'Snack',
    } as Record<string, string>,
    ernaehrung: {
      vegetarisch: 'vegetarisch',
      vegan: 'vegan',
      pescetarisch: 'pescetarisch',
    } as Record<string, string>,
    schwerpunkt: {
      Fitness: 'Fitness',
      Keto: 'Keto',
      Fisch: 'Fisch',
      Familie: 'Familie',
    } as Record<string, string>,
  },
  allgemein: {
    schliessen: 'Schließen',
    abbrechen: 'Abbrechen',
    speichern: 'Speichern',
    heute: 'Heute',
    morgen: 'Morgen',
  },
  ladefehler: {
    titel: 'Deine Daten konnten nicht geladen werden',
    /** Je Grund aus docs/spec.md §2 „Laden“ ein eigener Text. */
    text: {
      lesen:
        'Plan, Vorrat und eigene Rezepte sind noch gespeichert, ließen sich aber gerade nicht lesen. Es wurde nichts überschrieben.',
      format:
        'Die gespeicherten Daten haben eine Form, die diese App nicht kennt. Vielleicht sind sie beschädigt. Es wurde nichts überschrieben.',
      neuer:
        'Deine Daten stammen aus einer neueren Version der App. Aktualisiere die App, dann ist alles wieder da. Es wurde nichts überschrieben.',
    },
    neuLaden: 'Erneut laden',
    leerBeginnen: 'Leer beginnen',
    leerHinweis:
      '„Leer beginnen“ ersetzt die gespeicherten Daten. Die App legt vorher eine Kopie auf dem Gerät ab, kann sie in dieser Version aber nicht wieder einlesen.',
    sicherungFehlt:
      'Die alten Daten ließen sich nicht sichern. Wenn du trotzdem leer beginnst, sind sie endgültig weg.',
    leerOhneSicherung: 'Trotzdem leer beginnen',
  },
  speicherfehler: {
    titel: 'Nicht gespeichert',
    text: 'Deine letzten Änderungen sind noch nicht gesichert. Nach einem Neustart wären sie weg.',
    erneut: 'Erneut speichern',
  },
  menue: {
    oeffnen: 'Einstellungen öffnen',
  },
  heute: {
    titel: 'Was gibt es heute?',
    leer: 'Für heute ist noch nichts geplant.',
    planen: 'Heute planen',
    zurWoche: 'Zur Woche',
    tippTitel: 'Tipp vom Koch',
    tipp: 'Sobald dein Wochenplan steht, zeige ich dir hier, was heute auf den Tisch kommt.',
  },
  woche: {
    titel: 'Deine Woche',
    frueher: 'Frühere Woche',
    spaeter: 'Spätere Woche',
    nichts: 'Noch nichts geplant',
    hinzufuegen: 'Gericht hinzufügen',
    hinzufuegenFuer: (tag: string) => `Gericht für ${tag} hinzufügen`,
    blattTitel: (tag: string) => `${tag} planen`,
    mahlzeit: 'Mahlzeit',
    vorschlag: 'Vorschlag zeigen',
    ausRezepten: 'Aus Rezepten wählen',
    notiz: 'Notiz eintragen',
    notizPlatzhalter: 'Zum Beispiel Reste oder Restaurant',
    notizSpeichern: 'Notiz speichern',
    notizMarke: 'Notiz',
    vorschlagTitel: 'Vorschlag',
    vorschlagNr: (nr: number, von: number) => `Vorschlag ${nr} von ${von}`,
    auswaehlen: 'Auswählen',
    naechster: 'Nächster',
    vorheriger: 'Zurück',
    imVorrat: (zahl: { vorhanden: number; von: number }) =>
      zahl.von === 0 ? 'Zutaten nicht im Katalog' : `${zahl.vorhanden} von ${zahl.von} Zutaten im Haus`,
    gelockert:
      'Alle passenden Rezepte stehen in den 14 Tagen davor oder den 6 Tagen danach schon im Plan. Deshalb siehst du Wiederholungen.',
    /** Ein Text je Grund aus W4. Genannt wird der Filter, der als erster alles ausschließt. */
    keinVorschlag: {
      keineZurMahlzeit: 'Für diese Mahlzeit gibt es noch keine Rezepte. Trag eine Notiz ein oder leg ein eigenes Rezept an.',
      ernaehrung:
        'Zu deiner Ernährungsauswahl gibt es für diese Mahlzeit kein Rezept. Du kannst sie in den Einstellungen ändern.',
      magIchNicht:
        'Alle passenden Rezepte für diese Mahlzeit hast du mit „Mag ich nicht“ ausgeschlossen. In den Einstellungen kannst du das zurücknehmen.',
    },
    eintragTitel: 'Geplantes Gericht',
    oeffnen: 'Rezept ansehen',
    verschieben: 'Auf einen anderen Tag verschieben',
    verschiebenFrueher: 'Frühere Tage zeigen',
    verschiebenSpaeter: 'Spätere Tage zeigen',
    verschiebenZeitraum: (von: string, bis: string) => `${von} bis ${bis}`,
    /** Markiert einen Tag, an dem dasselbe Rezept schon im Plan steht (W2 gilt nur für Vorschläge). */
    schonGeplant: 'schon geplant',
    schonGeplantTag: (tag: string) => `${tag}, dieses Rezept steht hier schon im Plan`,
    schonGeplantHinweis: 'An Tagen mit „schon geplant“ steht dieses Rezept bereits im Plan. Verschieben geht trotzdem.',
    personen: 'Personen',
    entfernen: 'Aus dem Plan entfernen',
    gekocht: 'Gekocht',
    rezeptFehlt: 'Rezept nicht mehr verfügbar',
    wahlTitel: 'Rezept wählen',
    einplanen: 'In die Woche einplanen',
    einplanenTitel: 'Wann möchtest du das kochen?',
    eingeplant: (tag: string) => `Für ${tag} eingeplant`,
    portionen: (zahl: number) => (zahl === 1 ? '1 Person' : `${zahl} Personen`),
  },
  rezepte: {
    titel: 'Rezepte',
    suche: 'Rezept oder Zutat suchen',
    alle: 'Alle',
    zeit: (minuten: number) => `bis ${minuten} Min.`,
    anzahl: (zahl: number) => (zahl === 1 ? '1 Rezept' : `${zahl} Rezepte`),
    keineTreffer: 'Zu dieser Auswahl gibt es kein Rezept.',
    keineTrefferTipp: 'Nimm einen Filter heraus oder suche nach einer anderen Zutat.',
    zuruecksetzen: 'Filter zurücksetzen',
    abschnittMahlzeit: 'Mahlzeit',
    abschnittZeit: 'Kochzeit',
    abschnittErnaehrung: 'Ernährung',
    abschnittSchwerpunkt: 'Schwerpunkt',
  },
  rezept: {
    /** Leer, wenn ein eigenes Rezept keine Zeit nennt. */
    minuten: (minuten: number) => (minuten > 0 ? `${minuten} Min.` : ''),
    kcal: (kcal: number) => `ca. ${kcal} kcal`,
    kcalName: 'kcal',
    zutatFehlt: (kennung: string) => `Eine Zutat gibt es nicht mehr im Katalog (${kennung}).`,
    nichtUmrechenbar: (name: string) =>
      `${name}: Diese Einheit kann die App nicht mehr umrechnen. Die Zutat fehlt deshalb auf der Einkaufsliste.`,
    nichtGefunden: 'Dieses Rezept gibt es nicht mehr.',
    zutaten: 'Zutaten',
    zubereitung: 'Zubereitung',
    personen: 'Personen',
    naehrwerte: 'Nährwerte pro Portion',
    geschaetzt: 'geschätzt',
    eiweiss: 'Eiweiß',
    kohlenhydrate: 'Kohlenhydrate',
    fett: 'Fett',
    gramm: (wert: number) => `${wert} g`,
    magIchNicht: 'Mag ich nicht',
    magIchNichtAktiv: 'Du hast „Mag ich nicht“ gewählt. Das Rezept wird nicht mehr vorgeschlagen.',
    magIchNichtZurueck: 'Wieder vorschlagen',
    timer: (minuten: number) => `Timer ${minuten} Min.`,
    quelle: 'Quelle',
    bildHinweis: 'Serviervorschlag, mit KI erzeugt',
    /** Kurzes Zeichen auf kleinen Rezeptbildern in Listen (S2-5). VoiceOver liest bildHinweis. */
    bildMarke: 'KI-Bild',
  },
  einkauf: {
    titel: 'Einkaufsliste',
    zeitraum: (tage: number) => `Nächste ${tage} Tage`,
    leer: 'Deine Liste ist leer.',
    leerTipp: 'Plane Gerichte in der Woche, dann erscheinen die Zutaten hier von selbst.',
    allesDa: 'Für deinen Plan in diesem Zeitraum hast du alles im Haus.',
    lueckenTitel: 'Diese Zutaten kann die App nicht mehr berechnen. Bitte denk selbst daran.',
    luecke: (zutat: string, rezept: string) => `${zutat} für ${rezept}`,
    jeStueck: (inhalt: string) => `, je ${inhalt}`,
    vorratPruefen: 'Vorrat prüfen',
    vorratHinweis: 'Hake vor dem Einkauf ab, was du schon zu Hause hast.',
    abschliessen: 'Einkauf abschließen',
    abschliessenHinweis: (inVorrat: number, sonst: number) => {
      const vorrat =
        inVorrat === 0
          ? ''
          : inVorrat === 1
            ? '1 abgehakte Zutat wandert in den Vorrat.'
            : `${inVorrat} abgehakte Zutaten wandern in den Vorrat.`;
      const rest =
        sonst === 0
          ? ''
          : sonst === 1
            ? '1 weiterer abgehakter Eintrag verschwindet von der Liste.'
            : `${sonst} weitere abgehakte Einträge verschwinden von der Liste.`;
      return [vorrat, rest].filter(Boolean).join(' ');
    },
    abschliessenOffen: (zahl: number) =>
      zahl === 1
        ? '1 Zutat bleibt offen, weil noch ein Rest fehlt.'
        : `${zahl} Zutaten bleiben offen, weil noch ein Rest fehlt.`,
    abschliessenUnklar: (zahl: number) =>
      zahl === 1
        ? '1 abgehakte Zutat bleibt abgehakt, weil die App ihre Menge nicht berechnen kann.'
        : `${zahl} abgehakte Zutaten bleiben abgehakt, weil die App ihre Menge nicht berechnen kann.`,
    nichtAufListe: 'Abgehakt, aber nicht mehr auf der Liste',
    nichtAufListeHinweis: 'Antippen nimmt den Haken weg.',
    grundNichtGebraucht: 'Im Zeitraum nicht mehr gebraucht. Wandert beim Abschluss in den Vorrat.',
    grundUnklar: 'Menge lässt sich nicht berechnen. Bleibt abgehakt.',
    grundUnbekannt: 'Diese Zutat gibt es in der App nicht mehr. Bleibt abgehakt.',
    frueherAbgehakt: 'War schon abgehakt, die Menge passt aber nicht mehr zum Bedarf. Bitte neu abhaken.',
    hakenUnklar: 'Ein Teil der Menge lässt sich nicht berechnen. Bleibt beim Abschluss abgehakt.',
    mitBedarf: (menge: string) => `${menge} + nach Bedarf`,
    eigene: 'Eigene Einträge',
    eigenePlatzhalter: 'Ich brauche noch …',
    hinzufuegen: 'Hinzufügen',
    entfernen: (name: string) => `${name} entfernen`,
    haeufig: 'Häufig gekauft',
    fuer: (rezepte: string) => `für ${rezepte}`,
    nochDazu: (menge: string) => `kommt neu dazu, ${menge} sind schon abgehakt`,
    nachGeschmack: 'nach Bedarf',
  },
  vorrat: {
    titel: 'Vorrat',
    fuerPlan: 'Für deinen Plan gebraucht',
    fuerPlanLeer: 'In den nächsten Tagen ist nichts geplant.',
    imHaus: 'Außerdem im Haus',
    imHausLeer: 'Hier steht, was du gekauft oder als vorhanden markiert hast.',
    vorhanden: 'Habe ich',
    fehlt: 'Fehlt',
    hinweis: 'Der Vorrat kennt nur „vorhanden“ oder „nicht vorhanden“, keine Mengen.',
    bald: 'Bald aufbrauchen',
    /** Ein Text für jede Zahl an Resttagen: positiv, heute, überschritten. */
    rest: (resttage: number): string =>
      resttage > 1
        ? `noch ${resttage} Tage`
        : resttage === 1
          ? 'noch 1 Tag'
          : resttage === 0
            ? 'Haltbarkeit läuft heute ab'
            : resttage === -1
              ? 'seit 1 Tag über der Haltbarkeit'
              : `seit ${-resttage} Tagen über der Haltbarkeit`,
    baldHinweis: 'Richtwerte ab Kaufdatum. Bitte selbst prüfen, ob etwas noch gut ist.',
  },
  eigenes: {
    neu: 'Eigenes Rezept',
    titelNeu: 'Neues Rezept',
    titelAendern: 'Rezept ändern',
    link: 'Link zu einem Rezept',
    linkPlatzhalter: 'https://…',
    importieren: 'Rezept von der Seite holen',
    laedt: 'Die Seite wird gelesen …',
    importHinweis:
      'Das Rezept wird nur auf deinem iPhone in deinem Kochbuch gespeichert, zusammen mit dem Link zur Quelle. Fotos werden nicht übernommen.',
    fehler: {
      adresse:
        'Das ist keine gültige Adresse. Sie muss mit https:// oder http:// beginnen. Kopiere den Link am besten aus dem Browser.',
      netz: 'Die Seite ist nicht erreichbar. Prüfe deine Internetverbindung und versuch es noch einmal.',
      seite:
        'Die Seite gibt das Rezept nicht heraus. Vielleicht gibt es die Adresse nicht mehr, oder die Seite sperrt das Einlesen. Du kannst das Rezept unten von Hand eintragen.',
      zuGross: 'Diese Seite ist zu groß zum Einlesen. Du kannst das Rezept unten von Hand eintragen.',
      keineDaten:
        'Auf dieser Seite hat die App kein Rezept zum Einlesen gefunden. Du kannst es unten von Hand eintragen.',
      herkunft:
        'Die Seite hat nicht verraten, von welcher Adresse das Rezept am Ende kam. Ohne sichere Quelle übernimmt die App nichts. Öffne das Rezept im Browser und kopiere den Link aus der Adresszeile.',
    },
    mehrere: 'Auf dieser Seite stehen mehrere Rezepte. Welches möchtest du übernehmen?',
    importWartet:
      'Das Rezept von der Seite ist da. Du hast inzwischen etwas geändert. Soll das Rezept von der Seite deinen Entwurf ersetzen?',
    importErsetzen: 'Entwurf ersetzen',
    importBehalten: 'Meinen Entwurf behalten',
    gefunden: (zugeordnet: number, frei: number) =>
      `Gefunden. ${zugeordnet} ${zugeordnet === 1 ? 'Zutat ist' : 'Zutaten sind'} zugeordnet, ${frei} ${frei === 1 ? 'bleibt' : 'bleiben'} freier Text. Bitte prüfe alles, bevor du speicherst.`,
    name: 'Titel',
    mahlzeit: 'Mahlzeit',
    minuten: 'Minuten',
    portionen: 'Portionen',
    ernaehrung: 'Ernährungsform (deine eigene Angabe)',
    zutaten: 'Zutaten',
    zutatPlatzhalter: 'zum Beispiel 200 g Feta',
    zutatHinzu: 'Zutat hinzufügen',
    zuordnen: 'Aus dem Katalog:',
    freiHinweis: 'Freier Text: steht so auf der Einkaufsliste und wird nicht umgerechnet.',
    loesen: 'Als freien Text',
    menge: 'Menge',
    schritte: 'Schritte',
    schrittPlatzhalter: 'Was ist zu tun?',
    schrittHinzu: 'Schritt hinzufügen',
    entfernen: 'Entfernen',
    speichern: 'Speichern',
    titelFehlt: 'Es fehlt noch ein Titel.',
    inhaltFehlt: 'Es fehlt noch mindestens eine Zutat oder ein Schritt.',
    mengeFehlt:
      'Bei mindestens einer Zutat fehlt die Menge. Trag eine Zahl ein, zum Beispiel 200, 1,5 oder 1/2, oder wähle „nach Geschmack“.',
    portionenPruefen: 'Die Seite nennt keine eindeutige Portionszahl. Bitte prüfe sie.',
    portionenZuViele: (genannt: number, hoechstens: number) =>
      `Die Seite nennt ${genannt} Portionen. Ein Rezept kann höchstens ${hoechstens} haben. Die Mengen gelten aber für ${genannt} Portionen: Passe Mengen und Portionen an, bevor du speicherst.`,
    portionenStimmen: 'Portionen stimmen',
    portionenOffen: 'Bitte bestätige zuerst die Portionen, für die die Mengen gelten.',
    schrittMenge: 'Dieser Schritt nennt eine feste Menge. Sie wird bei anderer Portionszahl nicht umgerechnet.',
    schritteMitMenge: (anzahl: number) =>
      anzahl === 1
        ? 'Ein Schritt nennt eine feste Menge, die nicht umgerechnet wird.'
        : `${anzahl} Schritte nennen feste Mengen, die nicht umgerechnet werden.`,
    zutatFehlt: (text: string) =>
      `Diese Zutat gibt es im Katalog nicht mehr${text ? `: ${text}` : ''}. Sie bleibt gespeichert, wie sie ist. Du kannst sie als freien Text behalten, neu zuordnen oder entfernen.`,
    gekuerzt: 'Das Rezept ist sehr lang. Die App hat nicht alle Zeilen oder nicht den ganzen Text übernommen.',
    loeschen: 'Rezept löschen',
    loeschenFrage: 'Wirklich löschen? Das lässt sich nicht zurücknehmen.',
    loeschenJa: 'Ja, löschen',
    bearbeiten: 'Rezept ändern',
    quelleOeffnen: 'Quelle öffnen',
    eigenesZeichen: 'Eigenes Rezept',
    sonstiges: 'Sonstiges',
  },
  koch: {
    figuren: {
      kuerbis: 'Kürbis',
      pilz: 'Pilz',
      olive: 'Olive',
      pflaume: 'Pflaume',
      kartoffel: 'Kartoffel',
      avocado: 'Avocado',
    },
    welten: {
      'kuerbis-1': { name: 'Kürbis 1', farben: 'Petrolblau und Kürbisorange' },
      'kuerbis-2': { name: 'Kürbis 2', farben: 'Tannengrün und Kürbisorange' },
      'kuerbis-3': { name: 'Kürbis 3', farben: 'Kürbisorange und Petrolblau' },
      'pilz-1': { name: 'Pilz 1', farben: 'Tannengrün und Terrakotta' },
      'pilz-2': { name: 'Pilz 2', farben: 'Petrolblau und Orange' },
      'pilz-3': { name: 'Pilz 3', farben: 'Kakao und Petrolblau' },
      'olive-1': { name: 'Olive 1', farben: 'Olivgrün und Terrakotta' },
      'olive-2': { name: 'Olive 2', farben: 'Tomatenrot und Olivgrün' },
      'olive-3': { name: 'Olive 3', farben: 'Tannengrün und Koralle' },
      'pflaume-1': { name: 'Pflaume 1', farben: 'Pflaumenblau und Orange' },
      'pflaume-2': { name: 'Pflaume 2', farben: 'Pflaumenblau und Senfgelb' },
      'pflaume-3': { name: 'Pflaume 3', farben: 'Orange und Pflaumenblau' },
      'kartoffel-1': { name: 'Kartoffel 1', farben: 'Petrolblau und Ocker' },
      'kartoffel-2': { name: 'Kartoffel 2', farben: 'Tannengrün und Orange' },
      'kartoffel-3': { name: 'Kartoffel 3', farben: 'Tintenblau und Ocker' },
      'avocado-1': { name: 'Avocado 1', farben: 'Tannengrün und Orange' },
      'avocado-2': { name: 'Avocado 2', farben: 'Avocadogrün und Koralle' },
      'avocado-3': { name: 'Avocado 3', farben: 'Terrakotta und Avocadogrün' },
    },
    startTitel: 'Wer kocht mit dir?',
    startText: 'Such dir deinen Koch und seine Farben aus. Du kannst beides jederzeit in den Einstellungen ändern.',
    figur: 'Kochfigur',
    farben: 'Farben',
    los: 'Los geht’s',
    einstellung: 'Dein Koch',
    allergene:
      'Wichtig: Die App prüft keine Allergene und keine Unverträglichkeiten. Bitte lies die Zutaten jedes Rezepts selbst.',
  },
  kochen: {
    start: 'Jetzt kochen',
    schritt: (nummer: number, anzahl: number) => `Schritt ${nummer} von ${anzahl}`,
    zurueck: 'Zurück',
    weiter: 'Weiter',
    tipp: (figur: string) => `Tipp von ${figur}`,
    timerStart: (dauer: string) => `Timer starten (${dauer})`,
    timerStopp: 'Timer beenden',
    timerOhneMitteilung: 'Für diesen Timer kommt keine Mitteilung. Er meldet sich nur hier in der App.',
    timerLaeuft: (rest: string) => `Timer läuft: ${rest}`,
    timerFertig: 'Timer abgelaufen',
    timerSchritt: (nummer: number, rest: string) => `Schritt ${nummer}: ${rest}`,
    timerSchrittFertig: (nummer: number) => `Schritt ${nummer}: fertig`,
    laufend: 'Laufende Timer',
    mitteilungTitel: (rezept: string) => `Timer fertig: ${rezept}`,
    mitteilungText: (nummer: number) => `Schritt ${nummer} ist so weit.`,
    ohneMitteilung:
      'Mitteilungen sind aus. Der Timer läuft trotzdem weiter, meldet sich aber nur hier in der App. Einschalten kannst du sie in den iPhone-Einstellungen.',
    ohneMitteilungHier: 'In dieser Vorschau gibt es keine Mitteilungen. Der Timer meldet sich nur hier auf der Seite.',
    mitteilungWiederAn: 'Mitteilungen sind wieder an. Der nächste Timer meldet sich auch bei gesperrtem iPhone.',
    stummHinweis:
      'Bei Stummschaltung oder einem Fokus kann sich der Timer lautlos melden. Lass das iPhone beim Kochen am besten laut.',
    portionenHinweis: (personen: number) =>
      `Mengen für ${personen} ${personen === 1 ? 'Person' : 'Personen'}. Zeiten bleiben wie im Rezept.`,
    festeMenge: (basis: number) =>
      `Mengen in diesem Schritt gelten für ${basis} ${basis === 1 ? 'Portion' : 'Portionen'} wie im Original. Die Zutatenliste ist umgerechnet.`,
    zutaten: 'Zutaten anzeigen',
    zutatenAus: 'Zutaten ausblenden',
    ohneSchritte: 'Für dieses Rezept gibt es keine Schritte. Hier sind die Zutaten, und wenn das Essen fertig ist, tippe auf „Fertig gekocht“.',
    weiterkochen: 'Weiterkochen',
    laufendHeute: (anzahl: number) => `${anzahl} Timer`,
    naechsterIn: (rest: string) => `nächster in ${rest}`,
    abgelaufenHeute: 'abgelaufen, bitte nachsehen',
  },
  gekocht: {
    knopf: 'Fertig gekocht',
    titel: 'Was ist aufgebraucht?',
    hinweis: 'Aufgebrauchte Zutaten verschwinden aus dem Vorrat und kommen beim nächsten Mal wieder auf die Liste.',
    bestaetigen: 'Bestätigen',
    keineZutaten: 'Dieses Rezept hat keine Zutaten aus dem Katalog, die der Vorrat kennt. Es gibt nichts auszubuchen.',
  },
  einstellungen: {
    titel: 'Einstellungen',
    fertig: 'Fertig',
    allergene: 'Die App prüft keine Allergene.',
    haushalt: 'Haushalt',
    personen: 'Personen im Haushalt',
    personenHinweis:
      'Neue Rezepte und neue Planeinträge starten mit dieser Zahl. Was schon im Plan steht, behält seine Personenzahl.',
    ernaehrung: 'Ernährung',
    ernaehrungHinweis: 'Vorschläge, die Rezeptliste und „Aus Rezepten wählen“ zeigen nur Passendes.',
    magIchNicht: 'Mag ich nicht',
    magIchNichtLeer: 'Du hast noch kein Rezept ausgeschlossen.',
    rezeptNichtVerfuegbar: 'Rezept nicht mehr verfügbar',
    zuruecknehmen: 'Zurücknehmen',
    bilder: 'Rezeptbilder',
    bilderHinweis:
      'Die Bilder zu den mitgelieferten Rezepten sind Serviervorschläge und wurden mit KI erzeugt. Dein Gericht kann anders aussehen, und ein Bild kann Beilagen zeigen, die nicht im Rezept stehen.',
  },
} as const;
