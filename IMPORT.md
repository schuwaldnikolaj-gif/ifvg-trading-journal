## Empfohlen für einen Windows-PC · Journal-Lokal.cmd

1. Im bisherigen Journal unter Einstellungen → Backup exportieren die JSON-Datei sichern. Backtesting Lab separat exportieren. Die alte App anschließend schließen, damit deren Cloud-Abgleich pausiert. Alte Dateien aufbewahren.
2. Aktuelles ZIP des Entwicklungszweigs vollständig in einen lokalen Ordner außerhalb von OneDrive entpacken. Das schon installierte JournalReader-Add-on kann bleiben. Keine SQL-Datei ausführen. Start.ps1 und sync.py bleiben geschlossen. Einen eventuell laufenden Cloud-Prozess mit Strg+C beenden.
3. Journal-Lokal.cmd im Hauptordner doppelklicken. Python 3 öffnet die App unter http://127.0.0.1:8765/ im Browser. Das schwarze Fenster offen lassen. Bei belegtem Port keine zweite Instanz starten. Nur die Seite mit Titel „IFVG · Lokal“ verwenden.
4. Im leeren lokalen Journal Einstellungen → Backup importieren auswählen. Der Import ersetzt den lokalen Stand. Konten, Summen, Screenshots und Trades nach Neuladen prüfen. Das Backtesting-Backup separat im Lab einlesen. Nur ein Browserprofil und ein Fenster verwenden.
5. Mit verbundenem NinjaTrader unter Trade-Historie → NinjaTrader → Status abrufen beide Konten prüfen. Erst nach Abgleich der verfügbaren Historie und Gebühren getrennte Zielkonten wählen und Auto-Import bestätigen. Auch ältere Abschlüsse werden verarbeitet. Bei abweichenden Teilausführungen oder unvollständiger Historie kann es zu Differenzen kommen. Bei Unsicherheit nur die CSV-Vorschau verwenden. Der lokale Import liest bei sichtbarer Seite alle 60 Sekunden die Ausführungen. Auto-Import stoppen pausiert die Übernahme.
6. Zum Beenden Journal-Tab schließen und Strg+C im schwarzen Fenster drücken. Zum nächsten Start Journal-Lokal.cmd verwenden. Keine Internetverbindung für das Journal erforderlich. Die Brokerverbindung benötigt weiterhin Internet.

Das Journal wird unter %LOCALAPPDATA%/IFVG als journal.json.gz gespeichert. previous.json.gz enthält den vorherigen Stand ab dem zweiten Speichervorgang. Größenlimit 128 MiB vor Kompression. Bei Speicherfehlern sofort Backup exportieren. Die Dateien sind komprimiert und nicht verschlüsselt. Der Server lauscht nur auf dem PC, ohne Benutzeranmeldung. Nur auf einem vertrauenswürdigen Einzelplatzrechner nutzen. Regelmäßig separate JSON-Backups außerhalb des PCs sichern. Das Backtesting Lab bleibt im Browser (IndexedDB). Das Löschen der Browserdaten entfernt das Lab und die Zielzuordnung.

Keine Übertragung zum Handy, Cloud-Anmeldung, Freigaben, externen KI-Dienste oder OCR-Modell-Downloads im lokalen Modus. Bestehende Cloud-Daten bleiben unverändert. Der nachfolgende Abschnitt zur Windows-Brücke mit Supabase ist ein separater optionaler Weg und für den lokalen Betrieb nicht erforderlich.

# Import und Abnahme

## CSV

Trade Performance → Trades mit Geldbeträgen exportieren (Komma, Tab oder Semikolon, UTF-8). Im Journal CSV öffnen und Quellkonten prüfen. Eindeutige Namensgleichheit wählt das Ziel vor. Pro Quelle lässt sich das ändern. Brutto nur aktivieren, wenn die Gebühren in Profit noch nicht abgezogen wurden. Vorschau mit der Brokerabrechnung abgleichen. Speichern nutzt den normalen Journal-Sync. Vor dem ersten echten Import Sicherung exportieren.

Unterstützt werden abgeschlossene Long/Short-Zeilen mit Instrument, Qty, Entry/Exit Price und Entry/Exit Time, Profit sowie optional Account, Commission, MAE, MFE, ETD und Trade ID. Deutsche Aliase siehe ninjaMap. US M/D/YYYY, TT.MM.JJJJ, TTMMJJJJ oder ISO mit Uhrzeit. Buchung nach Exit in Exportzeit. Keine Währungsumrechnung. Nur gleichartige Währungen und Einheiten gemeinsam auswerten. Kein automatischer Abgleich von Orders, reinen Executions-CSV, Tick-/Prozentwerten. Gebühren umfassen Commission sowie vorhandene Clearing Fee, Exchange Fee, IP Fee und NFA Fee. Bei bereits bereinigtem Profit die Brutto-Option ausgeschaltet lassen.

Schlüssel je Zielkonto über Quellkonto und Trade ID, sonst Ausführungszeiten, Preise, Menge, Richtung und Markt. Laufende Trade-Nummern sind instabil. Identische Zeilen ohne ID fallen zusammen. Abweichende Zeitpräzision, Änderungen des Zielkontos, unterschiedliche Aggregation und manuell erfasste Trades können Doppelungen verursachen. Pro Konto vorzugsweise nur einen Importweg nutzen.

## Windows-Anleitung für NinjaTrader 8 und Tradovate (Testversion)

Der Entwurf ist nicht auf main. Für den Test die App aus demselben Branch nutzen. Keine Installation oder Migration erfolgt automatisch. Erst die Simulation und ein getrenntes Supabase-Testprojekt verwenden. Vor Änderungen Journal und Datenbank sichern.

### 1. Eingang einrichten

1. Auf GitHub den Branch feature/ninjatrader-import auswählen, über Code → Download ZIP laden und lokal entpacken. Den Ordner bridge öffnen.
2. Im SQL Editor des eigenen Testprojekts zuerst inbox.sql, dann status.sql jeweils einmal ausführen. Bei schon vorhandenem Eingang nur status.sql ausführen. Die Migration ergänzt Quittungen, Status und RLS. Das bestehende Journal wird dabei nicht geändert. Die Test-App muss mit diesem Projekt verbunden sein.
3. Mit zwei Testbenutzern prüfen, dass fremde Zeilen weder gelesen noch bestätigt werden können und Einfügen mit fremder user_id scheitert. Anonyme Zugriffe müssen fehlschlagen. Nicht mit dem SQL-Editor als Admin auf RLS schließen.
4. Projekt-URL und Publishable Key aus den Supabase-Projekteinstellungen bereithalten. Niemals einen Service- oder Secret-Key verwenden. Keine Zugangsdaten ins Repository schreiben. Free-Plan-Kontingente für Speicher, Requests und ausgehenden Traffic überwachen.

### 2. Add-on installieren

1. NinjaTrader schließen. JournalReader.cs nach Dokumente/NinjaTrader 8/bin/Custom/AddOns kopieren. Eine ältere gleichnamige Testversion vorher außerhalb von Custom sichern. Im NinjaScript Editor mit F5 kompilieren und NT neu starten. Bei Fehlern den Auto-Import ausgeschaltet lassen.
2. Beide Tradovate-Konten verbinden. Die Erkennung verwendet das im Beispiel sichtbare Präfix FNFT. Nur genau zwei verbundene passende Konten werden automatisch ausgewählt. Bei abweichenden Namen, für ein Simulationskonto oder zur expliziten Einschränkung unter Windows → Umgebungsvariablen für dieses Benutzerkonto die Variable IFVG_ACCOUNTS setzen. Wert z. B. Sim101 oder zwei exakte Namen durch Semikolon ohne Leerzeichen getrennt. Danach NinjaTrader und PowerShell neu starten.
3. Im Explorer %LOCALAPPDATA%/IFVG öffnen. connected.txt muss nach spätestens zwei Scanzyklen die gewünschten Namen enthalten. Erst dann die Brücke starten. Die lokale fills.csv enthält vertrauliche Ausführungen in Klartext. Ordner vor fremdem Zugriff schützen. Bei gemeinsam genutzten PCs oder wechselnden Journalbesitzern getrennte Windows-Profile verwenden.

### 3. Lokale Brücke starten

1. Python 3 installieren. NT8 benötigt nur die Standardbibliothek. In PowerShell im entpackten Ordner bridge mit .\Start.ps1 starten. Falls Skripte gesperrt sind, direkt in PowerShell ausführen:

       $env:IFVG_URL = Read-Host 'Projekt-URL ohne abschliessenden Schraegstrich'
       $env:IFVG_PUBLIC_KEY = Read-Host 'Publishable Key'
       py -3 sync.py

2. Nur die geprüfte URL des eigenen Projekts verwenden. E-Mail und Passwort des Journal-Testbenutzers im lokalen Terminal eingeben. Keine Broker-Zugangsdaten. Die Supabase-Sitzung wird im Arbeitsspeicher erneuert. Sie besitzt die normalen Benutzerrechte. Bei widerrufener Sitzung neu starten. Optional gesetztes IFVG_JWT hat Vorrang und läuft ohne Erneuerung ab. Das Verfahren setzt E-Mail/Passwort-Login ohne zusätzlichen MFA-Schritt voraus.
3. Terminal geöffnet lassen. Die erste Zahl ist die Anzahl verbundener NT-Konten, die zweite die Anzahl an Supabase gesendeter Paare einschließlich möglicher Wiederholungen. Bei Fehlern nach 60 Sekunden erneuter Versuch. Zum Stoppen Strg+C. Das Add-on protokolliert weiter, bis es in NinjaTrader entfernt wird.

### 4. Prüfen und aktivieren

1. Im Journal anmelden. Trade-Historie → NinjaTrader → Status abrufen. Eine frische Meldung bestätigt nur den Kontakt der Brücke zu Supabase und die vom Add-on gemeldeten Konten. Nach 90 Sekunden ohne lokale Meldung gelten die Konten als getrennt, nach 150 Sekunden ohne Ping die Brücke als veraltet.
2. Vor der Aktivierung über CSV importieren → Sync-Eingang laden → Vorschau prüfen. Einen vorhandenen abgeschlossenen TradingView-Trade je Konto anhand von Instrument, Menge, Richtung, Preisen, Zeit und Gebühren gegen Tradovate, NT Executions und den Eingang prüfen. Dafür keine Order auslösen. Fehlt ein Trade bereits in NT, kann die Brücke ihn nicht nachladen. Es gibt keine direkte Tradovate-API.
3. Vorschau schließen. Für jedes Quellkonto ein separates Journal-Ziel wählen. Auf einem Gerät Auto-Import aktivieren und bestätigen. Das übernimmt auch ältere offene Eingänge. Alle 60 Sekunden verarbeitet die sichtbare App bis zu 100 Paare je Konto. Eine geschlossene PWA holt erst nach erneutem Öffnen nach. Die Zuordnung liegt pro Journalbenutzer im lokalen Browserspeicher. Auto-Import stoppen pausiert die Übernahme auf dem Gerät. Für einen vollständigen Stopp auch das Terminal beenden und das Add-on entfernen.
4. Nach erfolgreicher Journalsicherung quittiert die App die Eingänge. Der manuelle Dialog zeigt weiterhin bis zu 5000 archivierte Einträge. Keine automatische Löschung. Die letzte Übertragung ist der letzte erfolgreiche Brückenlauf, keine Garantie für Vollständigkeit des Journals.

### Grenzen und MT5

Alle 30 Sekunden scannt das Add-on die in NT vorhandenen Ausführungen mit Order und ID. Lokale Ausfälle können aus diesem Bestand nachgeholt werden. Keine garantierte Brokerhistorie. Nur mit vollständiger Historie ab flacher Position starten. FIFO paart je Konto und Instrument. PointValue und Commission aus NT prüfen, insbesondere die im CSV separat enthaltenen Börsengebühren. Keine automatische Schätzung fehlender Gebühren, MAE oder MFE. Korrekturen und Stornos werden nicht nachgetragen. Unterschiedliche Zeitzonen, Aggregation von Teilausführungen oder abweichende Preise können den CSV-Abgleich verhindern. Bei CSV ohne ID und Feed mit ID wird auf Sekunden abgeglichen. Identische Paare in derselben Sekunde sind dabei nicht sicher unterscheidbar.

MT5 bleibt optional über das kostenlose Paket MetaTrader5 und IFVG_MT5 im Format MT5:Server:Login verfügbar. Ein aktives Konto pro Lauf, Historie in UTC, Position und Lots beachten. MT5 manuell über den Sync-Eingang prüfen. Teilabschlüsse anteilig, komplexe Umkehrungen, separate Gebührenbuchungen und nachträgliche Korrekturen manuell prüfen.

## Bilder und Auswertung

Trade bearbeiten, Bild wählen oder auf das Dateifeld ziehen. Speichern erzeugt JPEG bis 2200 px, GIF nur Standbild. Lokale OCR lädt auf Klick Tesseract.js und englisches Modell über externe CDN-Ressourcen, benötigt Internet und Vertrauen in den Anbieter. Der Code übermittelt kein Bild an einen OCR-Dienst. Bestätigter Text kommt in die Notiz. Bild und Notiz werden beim Speichern wie bisher mit dem Journal synchronisiert. Preise werden nicht automatisch als Ausführung übernommen. Kriterien manuell markieren.

Live-Kennzahlen folgen dem Historienfilter. Backtesting bleibt in IndexedDB, MAE/MFE freiwillig in R, exakte Kombination je Strategie und markierten Kriterien. Kleine Gruppen vorsichtig interpretieren.

Tests mit node --test ninja.test.cjs bridge/feed.test.cjs und python -m unittest discover bridge. NT8-Kompilierung, reale Brokerdaten, RLS, OCR, volle PWA und Geräte-Sync vor produktivem Einsatz separat abnehmen.

## Lokaler Screenshot-Eingang

Journal-Lokal.cmd starten und Screenshot-Ordner.cmd doppelklicken. Den geöffneten Ordner als Ziel für gespeicherte TradingView- oder NinjaTrader-Bilder verwenden. Alternativ per Windows + Umschalt + S einen Ausschnitt aufnehmen und über das Snipping Tool dorthin speichern. Nur den gewünschten Chart aufnehmen. Automatische Aufnahmen erfordern die unten beschriebene Fensterfreigabe.

Unter Trade-Historie → Screenshot-Eingang zeigt die sichtbare App alle zehn Sekunden neue PNG-, JPEG- und WebP-Dateien bis 12 MB aus %LOCALAPPDATA%\IFVG\Screenshots an. Die lokale Dateiänderungszeit wird mit Entry und Exit einschließlich zehn Minuten Toleranz verglichen. NinjaTrader und Windows sollten dieselbe Zeitzone verwenden. Kopieren oder Bearbeiten kann den Zeitpunkt ändern. Bei mehreren Treffern Konto und Trade selbst wählen. Bei keinem Treffer ist die manuelle Wahl möglich. Vor dem Bestätigen Vorschau und Konto prüfen.

Pro Trade ist ein Bild vorgesehen. Bestehende Bilder bleiben erhalten. Nach Bestätigung speichert die App eine komprimierte Kopie im Journal. Originaldateien bleiben im Ordner. Nach Kontrolle und Backup können sie außerhalb der App archiviert werden. Umbenannte oder geänderte Dateien können erneut erscheinen. Die Zuordnung nutzt keine OCR und leitet keine Handelsdaten aus dem Bild ab.

## Windows-Desktop

Voraussetzung ist die bereits eingerichtete App unter %LOCALAPPDATA%\\LiveUpClub mit Journal-Lokal.cmd. Desktop-einrichten.cmd und desktop_setup.py zusammen entpacken. Nach dem Schließen des bisherigen lokalen Fensters und Servers Desktop-einrichten.cmd doppelklicken. Kein Administratorzugriff erforderlich. Der Installer kopiert den Starter in den App-Ordner, sichert passende Verknüpfungen im Unterordner Verknuepfungen und erstellt ein separates Desktop-Symbol „Live Up Club - IFVG Journal (Lokal)“. Er übernimmt ein vorhandenes ICO oder verwendet das App-Symbol, sofern verfügbar.

Beim Öffnen startet der lokale Server minimiert. Ein vorhandener Journal-Server wird wiederverwendet. Edge öffnet ein App-Fenster, alternativ Chrome oder der Standardbrowser. Das Schließen des Fensters beendet den Server nicht. Zum Beenden im minimierten Terminal Strg+C drücken. Die Auto-Import-Zuordnung und das Backtesting Lab hängen vom Browserprofil ab. Bei einem Profilwechsel das bisherige Profil prüfen. Keine Neuinstallation von NinjaTrader oder erneuter Journalimport nötig.

## Backtesting Lab · Replay-Update

1. Journal-Backup und Backtesting-JSON separat exportieren. Das alte lokale Serverfenster über Strg+C beenden und alle lokalen Journalfenster schließen. Die komplette neue ZIP-Datei entpacken und Desktop-einrichten.cmd aus dem neuen Ordner starten. Der Installer verwendet für die neue Version Journal-Replay-v1, wenn die bisherige Installation keine Replay-Dateien hat. Das Desktop-Symbol öffnet weiterhin dieselbe lokale Adresse. Dasselbe Browserprofil verwenden. Falls beim Start noch das alte Lab erscheint, bisherigen Server beenden und das neue Symbol erneut öffnen.
2. Unter Backtesting → Erfassen Screenshot per Strg+V einfügen, ablegen oder über IFVG-Ordner auswählen. Bis zu acht Bilder je Replay. Automatische Aufnahmen erfordern die unten beschriebene Fensterfreigabe. Dateien im gemeinsamen Ordner bleiben auch im Live-Screenshot-Eingang sichtbar. Es erfolgt keine Zuordnung zu Live-Trades.
3. Das lokale Journal komprimiert und verarbeitet die Bilder am PC. In Windows nutzt es PowerShell und die installierten Windows-OCR-Sprachen. Unter Linux dient Tesseract als lokaler Ersatz. Es wird kein Bild an einen externen Dienst gesendet. Bei fehlender OCR bleibt der Import nutzbar. Erkannten Text prüfen oder ergänzen. Kurzformen von Futures, vollständige ISO- und deutsche Datumsangaben und beschriftete Preise werden als Vorschläge angeboten. Bei unklaren Formaten, mehreren Werten, kleinen Beschriftungen und unbeschrifteten Linien können Angaben fehlen oder falsch sein. Die Dateizeit ist kein Replay-Datum.
4. Über Leere Felder übernehmen oder die einzelnen Vorschläge bestätigen. Merkmale separat prüfen. Eine Beschriftung allein belegt kein Signal. Eine Vorlage setzt nur den Strategienamen. Der zuletzt gespeicherte Strategiename wird vorgeschlagen. Rohtext wird nicht als Notiz gespeichert. Ein Screenshot allein reicht für Als Entwurf sichern.
5. Unter Historie → Bearbeiten bei Bedarf Prognose, Preise und Ergebnis öffnen. Für die Auswertung Datum, Markt und Strategie ergänzen. Simulierter Trade benötigt Netto-R nach Kosten. Kein Entry ausdrücklich wählen, wenn das Setup ohne Ausführung blieb. Entwürfe zählen nicht für die Statistik. Der lokale Coach ist regelbasiert und berechnet geplantes CRV und Vergleichswerte aus bestätigten Simulationen. Keine KI-Prognose und keine automatische Erkennung von Gewinnern, Verlierern oder unbezeichneten Kursverläufen.
6. Das Lab bleibt in der vorhandenen IndexedDB des Browserprofils. Regelmäßig separat exportieren. Duplikate beim wiederholten Einlesen derselben Backtesting-Sicherung vermeiden.

## MetaTrader 5 und Screenshots im lokalen Journal

Diese Version umfasst Replay und die optionale Windows-Verbindung zu MT5. Keine Supabase-Einrichtung. Die separate Cloud-Anleitung weiter oben gilt hier nicht. Bei einer älteren Installation zuerst beide Backups exportieren, die App schließen und den bisherigen lokalen Server per Strg+C beenden. Im neuen, vollständig entpackten GitHub-Ordner Desktop-einrichten.cmd ausführen. Die Programmdateien landen bei einem Upgrade unter LiveUpClub/Journal-Replay-MT5. Der Speicherort des Journals bleibt gleich.

### Nur Screenshots

Windows + Umschalt + S, Chart markieren und im sichtbaren Journal Strg + V drücken. Dafür ist keine MT5-Anbindung notwendig.

- Backtesting → Erfassen erzeugt einen Replay-Entwurf. Bestätigte Vorschläge können gespeichert werden. MT5-Datumsangaben JJJJ.MM.TT und gängige Forex-, Gold- und Indexsymbole werden berücksichtigt. Brokersuffixe prüfen. Keine Ausführung wird aus dem Bild abgeleitet.
- Trades öffnet den Screenshot-Eingang. Ein eingefügtes Bild ist erst nach der Zuordnung dauerhaft gespeichert. Die Uhrzeit des Einfügens dient als Hinweis. Bei einem älteren Bild den Trade selbst auswählen. Bestehende Bilder werden hier nicht ersetzt.
- Trade erfassen legt ein Bild im Formular ab. Optional den Markt oder geprüften Text aus der lokalen OCR übernehmen. Bei automatischem Import denselben Trade nicht zusätzlich manuell anlegen.

### Optionaler automatischer Import

1. Windows 64 Bit, Python 3 mit passendem MetaTrader5-Paket und ein auf dem PC installiertes MT5-Terminal sind erforderlich. MT5-einrichten.cmd im entpackten Ordner einmal starten. Es lädt MetaTrader5 und seine Abhängigkeiten über pip als Binärpakete nach %LOCALAPPDATA%/IFVG-MT5/packages. Keine globale Installation. Falls pip keine kompatible Version findet, bleiben die Bildfunktionen nutzbar.
2. Im Terminal das richtige Konto anmelden. Bei mehreren Installationen Server und Login besonders prüfen. Die Python-Schnittstelle kann das Standardterminal starten. Zugangsdaten ausschließlich in MT5 eingeben. Das Journal nutzt nur Konto- und Historienabfragen. Der Schutz gegen externen Python-Handel kann eingeschaltet bleiben.
3. Im lokalen Journal unter Konten ein eigenes Zielkonto anlegen, sofern es noch fehlt. Unter Trades → MetaTrader 5 · IQ Capital → MT5 prüfen Server, Kontonummer und Währung abgleichen. Nur USD wird in das derzeitige Dollar-Journal übernommen. Bei anderen Währungen bleibt der Trade-Import gesperrt. Kein Währungswechsel und keine Umrechnung.
4. Ein eigenes Ziel wählen, optional das erste Exit-Datum eingrenzen und die letzten zehn Vorschauzeilen sowie den Nettobetrag gegen die MT5-Historie prüfen. Die Bestätigung gilt für alle Abschlüsse ab dem gewählten Datum. Bei bereits manuell erfassten Trades Überschneidungen vermeiden.
5. Die sichtbare App prüft alle 60 Sekunden das freigegebene Konto anhand von Server und Login. Bei Kontoabweichung pausiert MT5. Ein erneuter Klick auf MT5 prüfen öffnet wieder die Vorschau. MT5-Import stoppen entfernt die Zuordnung auf diesem Gerät. NinjaTrader bleibt unabhängig.

Das Journal verarbeitet verfügbare Ausführungen in PC-Zeit, nach Position und FIFO. Ergebnis je Exit inklusive Swap abzüglich der gemeldeten Provision und Fee. Mehrere Einstiege werden anteilig zugeordnet. Offene Positionen werden nicht als abgeschlossene Trades gebucht. Fehlende Einstiege und Umkehrpositionen werden übersprungen. Separat verbuchte Kosten, nachträgliche Korrekturen und Serverzeitabweichungen gegen den Kontoauszug prüfen. Die Schnittstelle gilt für MT5, nicht MT4. Der Test mit dem echten Brokerterminal steht aus.

## Chartbilder bei Ausführungen und lokales Bildmodell

**Aktualisieren.** Journal- und Backtesting-Backups getrennt exportieren. Alle lokalen Journalfenster schließen und den bisherigen Server mit Strg+C beenden. Das neue ZIP ganz entpacken und Desktop-einrichten.cmd starten. Diese Version erkennt die neuen Dateien und verwendet bei einer älteren Installation den Unterordner Journal-Chart-v1. Der lokale Datenspeicher und die Adresse bleiben gleich. Das installierte NinjaTrader-Add-on kann bleiben. MT5-einrichten.cmd ist nur nötig, wenn die lokale MT5-Verbindung noch fehlt.

### Freigabe für eine Sitzung

1. Im Journal unter Trades die gewünschte Verbindung und das Zielkonto prüfen. Den Chart in einem eigenen sichtbaren Fenster ohne private Informationen oder andere Tabs öffnen. Journal und Chart nebeneinander oder auf zwei Bildschirmen sichtbar lassen. Uhrzeit und Zeitzone des PCs und von NinjaTrader prüfen. Vollständige Ausführungen ab flacher Position sind für die NT-Erkennung wichtig.
2. Unter Trades → Automatische Chartbilder die Plattform wählen, Chartfenster freigeben und im Browserdialog **Fenster** wählen. Nur ein einzelnes Fenster ist zulässig. Keine Audioaufnahme. Auf „Freigabe aktiv“ warten. Die Auswahl gilt für sämtliche zum Auto-Import angemeldeten Konten der gewählten Plattform. Pro Sitzung ist ein Fenster für eine Plattform aktiv. Bei anderen Instrumenten zuerst stoppen und das passende Fenster erneut wählen.
3. Der Browser liefert während der Freigabe laufend Fensterbilder. Das Journal schreibt nur JPEG-Einzelbilder bei neuen Ereignissen in %LOCALAPPDATA%/IFVG/Screenshots. Die Aufnahmen enthalten alles, was im gewählten Fenster sichtbar ist. Die Ereignisprüfung läuft ungefähr alle zwei Sekunden. NT8 löst bei Positionsöffnung, vollständiger Schließung und Richtungswechsel aus, MT5 pro gemeldeter Ein- und Ausführung einschließlich Teilabschlüssen. Bei Umkehr kann dasselbe Bild zweimal anfallen. Keine rückwirkenden Bilder aus der Historie. Ausführungen älter als zwölf Sekunden werden nicht aufgenommen. Bei Verzögerungen, Zeitversatz, minimierten Fenstern und gedrosselten Hintergrund-Tabs können Aufnahmen fehlen, leer oder verspätet sein. Die Erfassung ist kein tickgenaues Replay.
4. Nach dem normalen Trade-Import unter Screenshot-Eingang Konto, Symbol und Zeitpunkt prüfen. Bei eindeutigem Treffer schlägt das Journal den Trade anhand der Ausführungs-ID vor. Bei mehreren Treffern selbst wählen. Bis zu zwei Bilder pro Live-Trade bestätigen. Die Originalbilder bleiben im Ordner, auch nach Entfernung aus dem Journal. Stoppen über den roten Knopf oder die Browserfreigabe. Bei geschlossenem Journal und nach Neuladen ist eine erneute Freigabe nötig. Für einen Test keine Echtgeldorder auslösen.

### Lokale KI (optional)

1. Ollama für Windows von https://ollama.com/download/windows installieren und starten. Chart-KI-einrichten.cmd aus dem ZIP ausführen und den mehrgigabytegroßen Download von gemma3:4b bestätigen. Alternativ ollama pull gemma3:4b im Terminal. Lizenzbedingungen des Modells beachten. Modell und Arbeitsspeicher sind zusätzlich erforderlich. Bei knappen Ressourcen kann die Analyse langsam sein oder scheitern.
2. Unter Backtesting → Erfassen oder beim Bearbeiten eines gespeicherten Charts die Analyse am Bild starten. Für das erste neue Bild ist ein automatischer Start per Checkbox möglich. Im Live-Journal steht die Analyse beim Einfügen im Formular und unter Trades → Details zur Verfügung.
3. Der lokale Server sendet das ausgewählte komprimierte Bild nur an http://127.0.0.1:11434/api/chat mit festem lokalem Modell. Kein externer Fallback, keine bezahlte API. Nur mit eigener lokaler Ollama-Installation betreiben. Der Vorschlag umfasst sichtbare Merkmale, Struktur, mögliche Formationen, Konfluenz, Unsicherheit und eine Replayfrage. Das Modell kann auch überzeugend klingende Fehler machen. Labels, Zeitrahmen, Reihenfolge und Signale am Original prüfen. Der korrigierte Text wird nur auf Klick übernommen, im Formular danach speichern. Keine automatische Änderung von Konten, Ergebnissen oder Statistikmerkmalen.

### MT5-Zeitkorrektur ab Journal-Chart-v2

Nach dem Update alter MT5-Konfigurationen ist die automatische Übernahme bis zur erneuten Vorschau und Bestätigung pausiert. In Trades → MetaTrader 5 zuerst mit 0 Minuten prüfen. Den letzten Exit mit der tatsächlichen Windows-Ortszeit bei Ausführung vergleichen. Erscheint er beispielsweise um 23:11 statt 21:11, 120 Minuten eintragen und erneut prüfen. Bei einer Stunde zu früh −60 verwenden. Maßgeblich ist die Vorschau, da schon eine Umrechnung in PC-Zeit erfolgt. Zielkonto, Startdatum und neue Zeilen vor Bestätigung prüfen. Die Historienabfrage reicht vorsorglich 15 Stunden voraus. Automatische Übernahme pausiert bei mehr als einer Minute zukünftiger Exit-Zeit.

Die Korrektur gilt fest für alle neu importierten Zeilen dieser Konfiguration. Bei Zeitumstellung neu prüfen und ggf. historische Zeiträume getrennt behandeln. Bestehende Einträge werden nicht umdatiert. Nach Änderungen Chartfreigabe neu starten. Keine rückwirkenden Chartbilder. Vor Installation laufenden lokalen Server beenden.
