# Import und Abnahme

## CSV

Trade Performance → Trades mit Geldbeträgen exportieren (Komma, Tab oder Semikolon, UTF-8). Im Journal CSV öffnen und Quellkonten prüfen. Eindeutige Namensgleichheit wählt das Ziel vor. Pro Quelle lässt sich das ändern. Brutto nur aktivieren, wenn die Gebühren in Profit noch nicht abgezogen wurden. Vorschau mit der Brokerabrechnung abgleichen. Speichern nutzt den normalen Journal-Sync. Vor dem ersten echten Import Sicherung exportieren.

Unterstützt werden abgeschlossene Long/Short-Zeilen mit Instrument, Qty, Entry/Exit Price und Entry/Exit Time, Profit sowie optional Account, Commission, MAE, MFE, ETD und Trade ID. Deutsche Aliase siehe ninjaMap. US M/D/YYYY, TT.MM.JJJJ, TTMMJJJJ oder ISO mit Uhrzeit. Buchung nach Exit in Exportzeit. Keine Währungsumrechnung. Nur gleichartige Währungen und Einheiten gemeinsam auswerten. Kein automatischer Abgleich von Orders, reinen Executions-CSV, Tick-/Prozentwerten. Gebühren umfassen Commission sowie vorhandene Clearing Fee, Exchange Fee, IP Fee und NFA Fee. Bei bereits bereinigtem Profit die Brutto-Option ausgeschaltet lassen.

Schlüssel je Zielkonto über Quellkonto und Trade ID, sonst Ausführungszeiten, Preise, Menge, Richtung und Markt. Laufende Trade-Nummern sind instabil. Identische Zeilen ohne ID fallen zusammen. Abweichende Zeitpräzision, Änderungen des Zielkontos, unterschiedliche Aggregation und manuell erfasste Trades können Doppelungen verursachen. Pro Konto vorzugsweise nur einen Importweg nutzen.

## Optionale Windows-Brücke (experimentell)

1. Zunächst Testprojekt und Simulation verwenden. bridge/inbox.sql einmal manuell im eigenen Supabase-Projekt prüfen und ausführen. Neue Tabelle mit RLS, nur Lesen und Einfügen eigener Zeilen. Zwei Testnutzer gegeneinander prüfen (fremde SELECT leer, INSERT mit fremder user_id abgelehnt). Kein Zugriff auf das Journal durch den Adaptercode. Der Nutzer-JWT hat jedoch die normalen Benutzerrechte. Schlüssel nur lokal im Prozess setzen, keine Service-Rolle.
2. IFVG_URL auf https://PROJEKTREF.supabase.co setzen (Ref in Kleinbuchstaben), IFVG_PUBLIC_KEY auf Publishable Key, IFVG_JWT auf kurzlebiges Supabase-Zugriffstoken des Journalbenutzers. Bei Ablauf neues Token setzen und Prozess neu starten. Keine automatische Anmeldung. Nicht auf gemeinsam genutzten PCs einsetzen. Supabase-Kontingent beobachten, keine kostenpflichtigen Dienste erforderlich.
3. NT8 optional. IFVG_ACCOUNTS als Windows-Benutzervariable mit beiden exakten Kontonamen durch Semikolon getrennt setzen. JournalReader.cs in Dokumente/NinjaTrader 8/bin/Custom/AddOns einfügen, im NinjaScript Editor kompilieren, NT neu starten, Konten verbinden und bei später Verbindung Add-on neu laden. Erfasst beim Start verfügbare und neue Executions mit Order und ID. Lokale Klartextdatei %LOCALAPPDATA%/IFVG/fills.csv schützen. Vorhandene offene Positionen ohne Einstiegshistorie verfälschen FIFO. Nur ab flachem Bestand mit vollständiger Historie starten. Gebühren und PointValue gegenprüfen. Korrekturen und Stornos werden nicht nachgetragen.
4. MT5 optional. Windows Python mit kostenlosem Paket MetaTrader5, angemeldetes Terminal und IFVG_MT5 im Format MT5:Server:Login. Ein aktives Konto pro Lauf, für weitere Konten Terminal und Variable wechseln. Historie in UTC, Zuordnung nach Position, Volumen in Lots. Teilabschlüsse anteilig, komplexe Umkehrungen, separate Gebührenbuchungen und nachträgliche Korrekturen manuell prüfen.
5. python bridge/sync.py starten. Alle 60 Sekunden werden geschlossene FIFO-Paare in den Eingang geschrieben. Kein Orderaufruf. Wiederholungen ignoriert der Primärschlüssel. Im CSV-Dialog Sync-Eingang laden, Netto belassen, Zielkonten prüfen und bestätigen. Die Anzeige ist auf die ersten 5000 sortierten Paare begrenzt. Keine automatische Löschung, kein unbeaufsichtigtes Einbuchen. Zur Deaktivierung Prozess stoppen und Add-on entfernen.
6. TradingView nur über dieselbe Brokerverbindung. Einen bereits abgeschlossenen Trade nach Konto, Zeit, Preis und Menge in NT Executions, lokaler Datei und Eingang vergleichen. Fehlt die Ausführung in NT, kann das Add-on sie nicht abrufen. FundedNext-Verfügbarkeit hängt von Anbieter und Verbindung ab.

## Bilder und Auswertung

Trade bearbeiten, Bild wählen oder auf das Dateifeld ziehen. Speichern erzeugt JPEG bis 2200 px, GIF nur Standbild. Lokale OCR lädt auf Klick Tesseract.js und englisches Modell über externe CDN-Ressourcen, benötigt Internet und Vertrauen in den Anbieter. Der Code übermittelt kein Bild an einen OCR-Dienst. Bestätigter Text kommt in die Notiz. Bild und Notiz werden beim Speichern wie bisher mit dem Journal synchronisiert. Preise werden nicht automatisch als Ausführung übernommen. Kriterien manuell markieren.

Live-Kennzahlen folgen dem Historienfilter. Backtesting bleibt in IndexedDB, MAE/MFE freiwillig in R, exakte Kombination je Strategie und markierten Kriterien. Kleine Gruppen vorsichtig interpretieren.

Tests mit node --test ninja.test.cjs und python -m unittest discover bridge. NT8-Kompilierung, reale Brokerdaten, RLS, OCR, volle PWA und Geräte-Sync vor produktivem Einsatz separat abnehmen.
