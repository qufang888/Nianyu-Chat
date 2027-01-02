// Guide content: de. Translated from guideContent.zh.ts (authoritative mirror: 使用说明.md).
//
// Structure mirrors guideContent.zh.ts exactly: 46 sections, stable ids,
// identical block-type sequences. Inline markup supports **bold** and `code`.
import type { GuideContent } from './guideTypes';

export const guideContent: GuideContent = {
  metaTitle: 'Nianyu-Benutzerhandbuch',
  searchPlaceholder: 'Handbuch durchsuchen…',
  closeLabel: 'Schließen',
  sections: [
    {
      id: 'guide-start',
      title: 'Schnellstart',
      kw: ['Start', 'starten', 'Installation', 'Startbildschirm', 'Einzelinstanz', 'erstes Mal', 'Erste Einrichtung', 'Einrichtung', 'Beginn', 'Schnellstart', 'erste Schritte', 'Nianyu'],
      body: [
        { type: 'p', text: 'Nianyu ist ein lokaler Chat-Client für KI-digitale Begleiter; sämtliche Daten bleiben auf Ihrem Rechner.' },
        {
          type: 'ul',
          items: [
            'Beim ersten Start wird eine Startanimation abgespielt (nur einmalig, danach nicht erneut); das Programm läuft standardmäßig als Einzelinstanz, ein erneuter Klick auf das Symbol fokussiert lediglich das bestehende Fenster.',
            'Bei der ersten Verwendung führt Sie ein Einrichtungsassistent durch die Grundkonfiguration: Sobald Sie mindestens ein Modell hinzugefügt haben, können Sie chatten.',
            'Wenn die Erste Einrichtung abgeschlossen ist und Sie **noch über keine Charakterkarte verfügen**, erscheint im Anschluss ein **überspringbares interaktives Tutorial** (siehe unten „Tutorial (überspringbar)“). Bestehende Nutzer mit bereits vorhandenen Karten sehen es nach einem Upgrade nicht.',
            'Auf der linken Seite des Hauptfensters befinden sich Navigation und Chat-Liste, auf der rechten Seite der Chat-Bereich.',
          ],
        },
      ],
    },
    {
      id: 'guide-tutorial',
      title: 'Tutorial (überspringbar)',
      kw: ['Tutorial', 'Einführung', 'Anleitung', 'Erste Schritte', 'überspringen', 'erneut ausführen', 'Hervorhebung', 'erste Charakterkarte', 'erster Chat', 'Scheinwerfermaske'],
      body: [
        { type: 'p', text: 'Nach Abschluss der Ersten Einrichtung zeigt Nianyu zusätzlich ein **interaktives Tutorial** an, wenn Sie **noch keine einzige Charakterkarte besitzen**. Eine Scheinwerfermaske hebt die Elemente der echten Oberfläche hervor und führt Sie durch die zwei wichtigsten Schritte.' },
        {
          type: 'ul',
          items: [
            '**Schritt 1 · Erste Charakterkarte anlegen**: Klicken Sie auf das hervorgehobene „+“, um eine Charakterkarte zu erstellen (füllen Sie die Persona selbst aus oder importieren Sie eine fertige PNG-Rollenkarte). Erst **nachdem die Karte tatsächlich angelegt wurde**, geht es weiter.',
            '**Schritt 2 · Ersten Chat starten**: Klicken Sie auf die Schaltfläche „Chat“ der Charakterkarte, um das Gespräch zu öffnen, und senden Sie Ihre erste Nachricht. Das Tutorial endet automatisch, **sobald die erste Nachricht tatsächlich gesendet wurde**.',
            '**Fortschritt richtet sich nach tatsächlicher Erledigung**: Ein Klick auf „Weiter“ genügt nicht; jeder Schritt wird erst nach Ausführung der entsprechenden Handlung freigegeben. Wechseln Sie zwischendurch zu einer anderen Seite, zieht sich die Maske automatisch zurück und wird bei Ihrer Rückkehr fortgesetzt. Unten können Sie mit „Zurück / Weiter“ jederzeit manuell blättern.',
            '**Jederzeit überspringbar**: Sowohl „Tutorial überspringen“ als auch „Tutorial schließen“ oben rechts vermerken das Tutorial als „gesehen“; für die restliche Sitzung erscheint es nicht erneut.',
            '**Schließt sich mit dem Einrichtungsassistenten aus**: Es erscheint nur, wenn „Erste Einrichtung abgeschlossen **und** der Einrichtungsassistent wird aktuell nicht angezeigt **und** es existiert noch keine Charakterkarte“ – alle drei Bedingungen gleichzeitig. So werden **bestehende Nutzer nach einem Upgrade nicht gestört** (sobald eine Karte vorhanden ist, wird es nicht ausgelöst).',
            '**Erneut ausführen**: Einstellungen → Bereich „Über“ → auf „Tutorial erneut ausführen“ klicken. Diese Schaltfläche setzt lediglich den „gesehen“-Marker zurück und **springt direkt zum Gespräch mit dem integrierten Tutor-Assistenten „Xiaonian“** (Kern des Tutorials ist die Interaktion mit Xiaonian; falls die Xiaonian-Karte nicht vorhanden ist, wird stillschweigend übersprungen). Besitzen Sie weiterhin keine Charakterkarte, erscheint das Tutorial beim nächsten Start erneut.',
          ],
        },
        { type: 'p', text: 'Unterschied zur Schaltfläche „Erste Einrichtung erneut ausführen“: Jene führt Sie den gesamten dreistufigen Assistenten für Modell / Charakter / Theme noch einmal durch, während diese nur die beiden leichtgewichtigen Tutorial-Schritte betrifft.' },
      ],
    },
    {
      id: 'guide-model',
      title: 'Modellverwaltung (Unterseite)',
      kw: ['Modell', 'API', 'Base URL', 'Schlüssel', 'Konfiguration', 'Modelle', 'Standardmodell', 'globale Parameter', 'Temperatur', 'Top-P', 'Top-K', 'Sonde', 'Erkennung', 'Fähigkeiten', 'Global folgen', 'Suche', 'Ratenlimit', 'QPS', 'Chat-Modell wechseln', 'Sehmodell'],
      body: [
        { type: 'p', text: '„Einstellungen → Modellverwaltung“ ist eine eigenständige Unterseite, auf der Sie sämtliche Modellkonfigurationen zentral verwalten:' },
        {
          type: 'ul',
          items: [
            'Modell hinzufügen/bearbeiten: Base URL, API-Schlüssel, Modellname, Kontextlänge, Gruppen-Tags, QPS-Ratenlimit usw. **Weder Modellname noch Base URL sind vorbelegt**; ein grauer Hinweis unter dem Eingabefeld erläutert das Format (z. B. Base URL bis zur Versionsnummer angeben, das Programm hängt den API-Pfad automatisch an; den Modellnamen können Sie manuell eingeben oder über „Modellliste aktualisieren“ auswählen).',
            'Anbieter: OpenAI / DeepSeek / Anthropic / **Anthropic-kompatibel** / **Gemini (native API)** / Lokale Modelle / OpenAI-kompatibel. Anthropic-kompatibel akzeptiert eine Drittanbieter-Gateway-Adresse (nutzt das /v1/messages-Protokoll); Gemini nutzt die native generateContent-API (Streaming ist nativ implementiert). Der frühere Anbieter „Benutzerdefiniert“ wurde entfernt; alte Konfigurationen werden automatisch auf „OpenAI-kompatibel“ migriert.',
            'Globale Modellparameter (Standardwerte): Streaming-Ausgabe, Temperatur (1,00), Top-P (0,95), Top-K (50). Im Modell-Editor lassen sie sich einzeln überschreiben; das Kontrollkästchen „Global folgen“ ist standardmäßig aktiviert und wird beim Anpassen eines Werts automatisch deaktiviert.',
            'Fähigkeitserkennung: Eine echte Sonde prüft die Unterstützung für Sehen / Werkzeuge / JSON / NSFW / Streaming sowie das Kontextfenster; die Ergebnisse werden als Abzeichen angezeigt. Der **Testumfang** (unter der Schaltfläche „Erkennung“) legt fest, welche Punkte tatsächlich geprüft werden, und ist unabhängig von den „Fähigkeits-Markierungen“ oben; während einer laufenden Erkennung ist der Umfang eingefroren.',
            'Das QPS-Ratenlimit gilt für „Fähigkeiten erkennen / Verbindung testen / Alle prüfen“: Es wird der aktuell in der Oberfläche eingetragene QPS-Wert angewandt, **auch ungespeicherte Entwürfe wirken sofort** (Wartezeiten über 1 Sekunde werden im Ergebnis vermerkt).',
            'Das Modell-Suchfeld unterstützt die unscharfe Suche nach **API-Konfigurationsname oder Modellname** (mehrere Begriffe, Groß-/Kleinschreibung ignoriert); ein Klick auf ein Ergebnis scrollt zur entsprechenden Modellkarte und lässt sie kurz aufleuchten.',
            '**Sehmodell**: Wählen Sie in der „Modellverwaltung“ aus den hinzugefügten Modellen eines aus (unscharfe Suche möglich, Liste scrollbar). Nach der Einstellung werden alle im Chat gesendeten Bilder von diesem Modell erkannt und beantwortet (der Aufruf unterliegt ebenfalls dem QPS-Ratenlimit, die Antwort durchläuft die normale Nachrichten-Pipeline); ist keines festgelegt, verarbeiten die jeweiligen Rollenmodelle Bilder nach ihrer eigenen Fähigkeit „Bildeingabe unterstützen“. Eine als Sehmodell festgelegte Karte trägt das Abzeichen „Sehen“.',
            '„↺ Auf globale Einstellungen zurücksetzen“ löscht die modellspezifischen Parameter mit einem Klick. Unterstützt werden sechs Anbieterarten: DeepSeek / OpenAI / Anthropic / Lokal / Benutzerdefiniert / OpenAI-kompatibel.',
          ],
        },
      ],
    },
    {
      id: 'guide-model-presets',
      title: 'Modellparameter-Presets (mit einem Klick anwenden)',
      kw: ['Preset', 'Parameter-Preset', 'Modell-Preset', 'mit einem Klick', 'Temperatur', 'Top-P', 'Top-K', 'temperature', 'Preset', 'Eintauchen', 'Sanft', 'Kreativ', 'Streng'],
      body: [
        { type: 'p', text: 'Im „**Bearbeiten**“-Dialog jedes Modells befindet sich oberhalb des aufklappbaren Bereichs „**▸ Erweiterte Einstellungen**“ eine Reihe von **Parameter-Presets**, mit denen Sie die drei Sampling-Parameter Temperatur / Top-P / Top-K mit einem Klick auf eine abgestimmte Kombination setzen:' },
        {
          type: 'ul',
          items: [
            '**Eintauchen**: Temperatur 0,90 / Top-P 0,95 / Top-K 50 (immersives Rollenspiel)',
            '**Sanft**: Temperatur 0,75 / Top-P 0,90 / Top-K 40 (sanfte Begleitgespräche)',
            '**Kreativ**: Temperatur 1,00 / Top-P 0,95 / Top-K 60 (freies Schöpfen, Ideen)',
            '**Streng**: Temperatur 0,50 / Top-P 0,85 / Top-K 30 (technische Fragen, sachliche Antworten)',
          ],
        },
        {
          type: 'ul',
          items: [
            '**Benutzerdefinierte Regel**: Ein Klick auf ein Preset wendet es sofort an (die drei Werte werden als modellspezifische Werte gespeichert und „Global folgen“ wird automatisch deaktiviert); ändern Sie anschließend **manuell** einen der Werte Temperatur / Top-P / Top-K (einschließlich der Schieberegler und „None“ in den erweiterten Einstellungen sowie „Auf globale Einstellungen zurücksetzen“ / „Zurücksetzen“), fällt der Preset-Status automatisch auf „**Benutzerdefiniert**“ zurück und zeigt eine Zusammenfassung der aktuellen Parameter an.',
            '**Zurückwechseln**: Im Status „Benutzerdefiniert“ bleiben die Preset-Schaltflächen anklickbar; wählen Sie jederzeit ein Preset, um mit einem Klick zurückzuwechseln.',
            '**Direkt über die Suche**: Geben Sie im Suchfeld der Einstellungen „Preset / Parameter-Presets“ ein, um zur Erläuterung des Preset-Einstiegs auf der Seite „Modellverwaltung“ zu springen.',
            'Presets wirken ausschließlich auf die drei Werte „Temperatur / Top-P / Top-K“ und beeinflussen Streaming, Häufigkeitsstrafe, Anwesenheitsstrafe sowie eigene Anfragen nicht.',
          ],
        },
      ],
    },
    {
      id: 'guide-error-diagnosis',
      title: 'Fehlerdiagnose und Fehlerbehebung',
      kw: ['Fehler', 'Fehlermeldung', 'Diagnose', 'Fehlerbehebung', '400', '401', '403', '429', '500', '503', 'Netzwerk', 'detail', 'Statuscode', 'error', 'diagnosis'],
      body: [
        { type: 'p', text: 'Bei einem Modellfehler erstellt Nianyu anhand des vom Anbieter zurückgegebenen **detail** und des HTTP-Statuscodes eine strukturierte Diagnose und beantwortet nach Möglichkeit vier Fragen: Was ist passiert, warum passiert es, was sollten Sie tun und wann kann es sich erholen.' },
        {
          type: 'ul',
          items: [
            '**detail hat Vorrang vor dem Statuscode**: Liefert ein 403-Fehler zugleich „unzureichendes Guthaben“, wird er als Kontingentproblem und nicht als Berechtigungsproblem eingestuft.',
            'Nach dem Aufklappen der Fehlerblase werden die Antworten auf die vier Fragen direkt angezeigt; unter „Einstellungen → Fehlerprotokoll“ können Sie zudem nach Diagnosetyp auswerten und die vollständige Anleitung einsehen.',
          ],
        },
        { type: 'diagnosis' },
      ],
    },
    {
      id: 'guide-roles',
      title: 'Charakterverwaltung',
      kw: ['Charakter', 'Person', 'digitaler Mensch', 'Avatar', 'Kontakte', 'Begleiter', 'Rolle'],
      body: [
        { type: 'p', text: 'Unter „Kontakte“ erstellen und verwalten Sie Ihre digitalen Begleiter.' },
        {
          type: 'ul',
          items: [
            'Jeder Charakter kann ein eigenes Modell, einen Avatar, eine Persona und eine eigene Sprechstimme binden.',
            'Starten Sie Einzelchats direkt über die Kontakte; Charaktere können auch Gruppenchats beitreten.',
          ],
        },
      ],
    },
    {
      id: 'guide-tutor',
      title: 'Xiaonian (integrierter Tutor-Assistent)',
      kw: ['Xiaonian', 'integriert', 'Tutor', 'Assistent', 'integrierte Charakterkarte', 'nicht löschbar', 'tutor'],
      body: [
        { type: 'p', text: 'Beim ersten Start werden drei **integrierte Charakterkarten** eingefügt; darunter ist „**Xiaonian**“ der integrierte **Tutor-Assistent**:' },
        {
          type: 'ul',
          items: [
            '**Sofort einsatzbereit**: Kein Kartenimport und keine Persona-Konfiguration nötig – klicken Sie in den Kontakten einfach auf „Chat“. Die integrierte Tutorial-Wissensbasis von Xiaonian wird bei Versionsupgrades automatisch aktualisiert (offizielle Texte werden überschrieben, Ihre Chat-Daten und der Laufzeitzustand bleiben erhalten).',
            '**Nicht löschbar**: Integrierte Charakterkarten sind geschützt; die Löschschaltfläche in den Kontakten ist für sie ausgegraut, und auch das Backend lehnt Löschanfragen ab. Reset-Vorgänge wie „Alle Daten löschen“ beleben versehentlich gelöschte integrierte Karten nicht wieder.',
            "**Einstellungen gesperrt, Weltbuch fest gebunden**: Die Charaktereinstellungen von Xiaonian können nicht bearbeitet werden (der Bearbeiten-Button ist deaktiviert, der Backend lehnt Speichern ab). Sie ist fest an das Weltbuch „Nianyu-Nutzungsanleitung\" gebunden — die Bindung kann nicht geändert werden und das integrierte Weltbuch kann weder bearbeitet noch gelöscht werden; es wird automatisch mit App-Updates aktualisiert.",
            '**Funktionsgrenzen (deaktivierte Funktionen)**: Im Xiaonian-Chat sind folgende Funktionen nicht verfügbar – proaktive Nachrichten, zufällige Ereignisse, Szenenbildgenerierung, Bindungs-/Beziehungsbewertung, Websuche, Bild-/Videogenerierung, Handlungslinie (Schalter / Knoten / Verzweigungen), Langzeitgedächtnis-Injektion und automatische Extraktion sowie KI-Gedächtniszusammenfassung; die zugehörigen Werkzeug-Einträge werden in der Chat-Oberfläche automatisch ausgeblendet und vom Backend zusätzlich abgefangen.',
            '**Erhaltene Funktionen**: **Normales Chatten** wie bei jedem Charakter, grundlegender Kontext (Weltbuch / Regeln), Schnell-Merken, Sprachausgabe (TTS), Stimmungssystem und manuelles Erstellen von Momenten funktionieren wie gewohnt.',
            'Die beiden weiteren integrierten Karten (männliche/weibliche Beispielcharaktere) verhalten sich wie normale Charaktere und sind ebenfalls nicht löschbar.',
          ],
        },
      ],
    },
    {
      id: 'guide-chat',
      title: 'Chatten und Gruppenchats',
      kw: ['Chat', 'Gruppenchat', 'Erwähnung', 'Sprecher', 'chat', 'group', 'Bilder', 'Websuche', 'Suche', 'Zitat', 'nach unten scrollen', 'Modellwechsel', 'Charaktermodell folgen', 'Chat-Modell', 'Rollback'],
      body: [
        { type: 'p', text: 'Ein Einzelchat ist ein Gespräch mit einem digitalen Begleiter; in Gruppenchats können mehrere Charaktere teilnehmen, wobei das Regiemodell, Reihum-Wechsel oder @-Erwähnungen den Sprecher bestimmen.' },
        {
          type: 'ul',
          items: [
            'Unterstützt das gemeinsame Senden mehrerer Bilder (Bildergalerie-Blase), Bild-zu-Bild- und Bild-zu-Video-Generierung sowie Websuche (Ergebnisblasen und [n]-Zitatnummern bleiben nach einem Neustart erhalten und sind anklickbar).',
            '**Bilder erscheinen in der Blase** (v3.0.1-beta.4): Auch wenn Sie **nur ein Bild ohne Text** senden, wird es normal angezeigt und die Blase bleibt nicht im Ladezustand „Antwort wird generiert…“ hängen.',
            '**Kann das Modell Bilder sehen?** (v3.0.1-beta.4): Bilder werden als multimodale `image_url` direkt an das Modell gesendet, das hierfür **Bildeingabe unterstützen** muss. Ist kein **Sehmodell** konfiguriert und unterstützt das aktuelle Modell keine Bildeingabe, weist Nianyu ausdrücklich darauf hin, dass „das aktuelle Modell keine Bilder sehen kann“, und lässt das Modell nach dem Bildinhalt fragen, **ohne zu raten oder zu erfinden**. Damit das Modell Bilder tatsächlich lesen kann, legen Sie unter „Modellverwaltung“ ein Sehmodell fest.',
            '**Bilder per Drag & Drop hinzufügen**: Ziehen Sie Bilddateien direkt aus dem Datei-Explorer in den Eingabebereich und lassen Sie sie los, um sie zur Warteschlange hinzuzufügen (entspricht der 📷-Schaltfläche; sowohl im Haupt- als auch im Mini-Fenster verfügbar). Nicht unterstützte Dateitypen werden gemeldet und ignoriert. Wird eine andere freie Stelle des Fensters verwendet, wird „Schnellimport“ ausgelöst.',
            '**Modell-Tag**: Rechts neben dem Charakternamen in der Titelleiste wird das aktuell wirksame Modell angezeigt; **ein Klick wechselt zwischen „API-Konfigurationsname / tatsächlichem Modellnamen“** (globale Einstellung). Nach einem Chat-Modellwechsel aktualisiert sich das Tag sofort. Modell-Tags über den Blasen wurden entfernt; Modellinformationen werden einheitlich in der Titelleiste angezeigt.',
            '**Chat-Modell wechseln (nur Einzelchats)**: Über das Menü „Weitere Aktionen“ lässt sich „Charaktermodell folgen (oder Standard)“ aktivieren – dann verwendet dieser Chat das im Charaktereditor gebundene Modell (sonst das Standardmodell) und es kann nicht geändert werden; nach dem Deaktivieren können Sie ein anderes Modell **ausschließlich für diesen Chat** wählen (andere Chats desselben Charakters bleiben unverändert). Die Auswahlliste ist scrollbar und unterstützt die unscharfe Suche nach API-Konfigurationsname / Modellname; ein Klick auf ein Suchergebnis springt dorthin und lässt es kurz aufleuchten.',
            'Bei langen Gesprächen erscheint automatisch die Schaltfläche „⬇ Nach unten scrollen“; Nachrichten können zurückgenommen / zurückgerollt / weitergeleitet und per Schnell-Merken gespeichert werden. **Während das Modell antwortet, können Sie frei nach oben scrollen, um den Verlauf anzusehen** – automatisch mitgescrollt wird nur, wenn die Ansicht bereits unten war; sobald Sie nach oben blättern, endet das Mitscrollen (durch Zurückscrollen ans Ende oder Klick auf „⬇ Nach unten scrollen“ wird es wiederhergestellt).',
            '**Rollback** löscht alle Nachrichten nach dieser Nachricht, **sämtliche Erinnerungen nach diesem Zeitpunkt** (manuelle/automatische, bearbeitete oder rein handgeschriebene) sowie **alle Momente-Beiträge dieses Charakters nach diesem Zeitpunkt** (unabhängig von „Gefällt mir“ oder Favoriten). „Bearbeiten & erneut senden“ folgt derselben Logik.',
            '**Mitbereinigung von Story-Knoten (Fix in v2.3.90)**: Rollback löscht weiterhin die Story-Knoten (**einschließlich des Knotens der zurückgerollten Nachricht selbst**); „Chat-Nachrichten löschen“ entfernt nun ebenfalls sämtliche Story-Knoten dieses Chats, ebenso das Löschen des gesamten Gesprächs – zuvor wurden nur Nachrichten gelöscht, sodass Knoten als „Waisen“ zurückblieben (markierte Nachricht existierte nicht mehr, in der Seitenleiste nicht öffnbar und per Rollback nie wieder entfernbar). **Bestehende Waisen-Knoten werden beim nächsten Start einmalig bereinigt** (die Anzahl wird in der Konsole ausgegeben; Knoten ohne verknüpfte Nachricht bleiben erhalten, idempotent ohne erneuten Schreibzugriff). Ebenfalls behoben: **„Knoten wiederherstellen“ wurde versehentlich gelöscht** – die Knoten-Zeitstempel bezeichnen jetzt den **Zeitpunkt der Markierung** statt der Nachrichtenzeit, sodass das spätere Markieren alter Nachrichten nicht mehr fälschlich durch die Zeitbereinigung entfernt wird; verknüpfte Knoten werden stets exakt über ihre Nachricht bereinigt.',
            'Dreistufiges Streaming-System: globaler Schalter in den Einstellungen, eigener Schalter im Modell-Editor und die Schaltfläche 🌊 im Chat, die den für dieses Gespräch wirksamen Wert anzeigt.',
            'Pseudo-Streaming (optional): Ist „Pseudo-Streaming“ in den Einstellungen aktiviert, wird der Antworttext nicht mehr in Echtzeit Zeichen für Zeichen angezeigt (der Denkprozess läuft weiterhin live), sondern erst nach vollständiger Generierung mit festem Abstand Zeichen für Zeichen eingeblendet; der Abstand ist zwischen 0,05 und 1 Sekunde pro Zeichen einstellbar, Standard 0,2 Sekunden. Diese Funktion betrifft ausschließlich die Darstellung im Frontend, ändert die tatsächliche Anfrage nicht und wirkt im Haupt- und Mini-Fenster gleichzeitig.',
          ],
        },
        { type: 'h', text: 'Kontextmenü-Aktionen für Nachrichtenblasen' },
        {
          type: 'ul',
          items: [
            '**Neues Gespräch ab hier**: Rechtsklick auf eine beliebige Nachrichtenblase → „Neues Gespräch ab hier“ erstellt ein neues Gespräch ab dieser Nachricht (das Original bleibt unverändert); standardmäßig werden die Erinnerungen bis einschließlich dieser Nachricht kopiert und Gedächtnisisolierung aktiviert. Nachrichten in Generierung können nicht als Abzweigungspunkt dienen.',
            '**Text zum Kopieren auswählen**: Rechtsklick auf die Blase → „Text zum Kopieren auswählen“ öffnet ein Textfeld; markieren Sie den gewünschten Abschnitt und klicken Sie auf „Auswahl kopieren“, oder kopieren Sie ohne Auswahl den gesamten Text.',
            '**Erneut senden / Wiederholen**: Bleibt nach dem Senden längere Zeit keine KI-Antwort aus oder unterbrechen Sie die KI (sie hat noch nicht fertig geschrieben), erscheint unter der Blase die Schaltfläche „Erneut senden / Wiederholen“; ein Klick sendet diese Nachricht erneut (Entprellung während der Generierung verhindert Fehlklicks).',
          ],
        },
      ],
    },
    {
      id: 'guide-worldbook',
      title: 'Weltbücher',
      kw: ['Weltbuch', 'worldbook', 'Einstellungen', 'Hintergrund', 'lorebook', 'Lore'],
      body: [
        { type: 'p', text: '„Bibliothek → Weltbücher“ verwaltet Ihre Weltanschauungs-Einstellungen, die per Stichwort oder dauerhaft in das Gespräch injiziert werden.' },
        {
          type: 'ul',
          items: [
            'Kann auf bestimmte Chats angewendet werden (Überschreibung pro Chat, Priorität: Chat > Charakter > globaler Standard).',
            'Unterstützt Drag & Drop-Sortierung (nur Anzeigereihenfolge) sowie den Import von SillyTavern-/NAI-Lorebooks.',
          ],
        },
      ],
    },
    {
      id: 'guide-quickimport',
      title: 'Schnellimport',
      kw: ['Drag & Drop', 'hineinziehen', 'Schnellimport', 'Importieren', 'Charakterkarte importieren', 'Plugin importieren', 'Regel importieren', 'Weltbuch importieren'],
      body: [
        { type: 'p', text: 'Ziehen Sie Dateien direkt aus dem Datei-Explorer auf einen freien Bereich des Programmfensters; beim Loslassen wird der Dateityp automatisch erkannt und importiert, ohne dass Sie sich durch Dateiauswahl-Dialoge navigieren müssen.' },
        {
          type: 'ul',
          items: [
            'Unterstützt: SillyTavern-PNG-Charakterkarten (das Bild wird automatisch als Avatar übernommen und eine Karte angelegt), Charakterkarten-JSON sowie Weltbücher / Regeln / Plugin-Listen (automatische Erkennung, kompatibel mit SillyTavern / NovelAI / OpenAI ai-plugin).',
            'Bereichsunterscheidung: Auf den **Chat-Eingabebereich** ziehen = Bild zur Warteschlange hinzufügen (löst keinen Import aus); auf eine **beliebige andere Stelle** des Fensters ziehen = Schnellimport. Pro Vorgang werden höchstens 20 Dateien verarbeitet, jede einzeln und unabhängig voneinander.',
            'Das Ergebnis wird als Hinweisblase angezeigt: Bei Erfolg werden Typ und Anzahl genannt; bei Fehlern wird für jede Datei einzeln der Grund aufgeführt (z. B. „Keine Charakterkarten-PNG“, „Nicht unterstützter Dateityp“, „Datei konnte nicht gelesen werden“).',
          ],
        },
      ],
    },
    {
      id: 'guide-memory',
      title: 'Gedächtnissystem',
      kw: ['Gedächtnis', 'Memory', 'Extraktion', 'Isolierung', 'Vergessen'],
      body: [
        { type: 'p', text: 'Die KI kann Langzeitgedächtnis automatisch aus Gesprächen extrahieren; Sie können Einträge auch manuell hinzufügen.' },
        {
          type: 'ul',
          items: [
            'Gedächtnisisolierung (standardmäßig aktiv): Das Gedächtnis desselben Charakters in verschiedenen Chats bleibt voneinander getrennt.',
            'Schnellsuche im Gedächtnis (v2.3.89): Über das Suchfeld oben im Panel lassen sich Einträge nach Inhalt / Chat / Quelle / Zeit durchsuchen, mit Sprung zum vorherigen / nächsten Treffer, hervorgehobener Position und direktem Öffnen zum Bearbeiten.',
            '**Suchhervorhebung „Was Sie sehen, ist was Sie suchen“ (v2.3.90)**: Der Suchbereich umfasste bereits Quelle / Chat-Name / Zeit; jetzt werden auch **Quellen-Abzeichen, Chat-Namen-Abzeichen und Datums-Chips** hervorgehoben (zuvor nur der Fließtext), optisch identisch zum Text – jedes durchsuchbare Feld zeigt sichtbar seinen Treffer.',
            'Die Auswahl bei einem zufälligen Ereignis wird zusammen mit dem Ereignis ins Gedächtnis geschrieben; das Zurücknehmen / Löschen verknüpfter Nachrichten bereinigt das Gedächtnis entsprechend.',
            'Gedächtniszuordnung: Jeder Eintrag gehört zu einer **Person** und trägt die Markierung „in welchem Chat entstanden“ – automatische Extraktion / manuelle Zusammenfassung / zufällige Ereignisse schreiben Einträge **für diesen Chat** (gemäß Gedächtnisisolierung); Schnell-Merken per Lang Druck auf eine Nachricht, Bildgedächtnis und manuell im Gedächtnis-Panel hinzugefügte Einträge sind **charakterweit geteilt** (lesbar in allen Chats dieses Charakters mit aktiviertem Langzeitgedächtnis).',
            '**Rollback bereinigt mit**: Beim Zurückrollen auf eine Nachricht werden sämtliche Gedächtniseinträge dieses Chats und Charakters nach diesem Zeitpunkt (manuelle/automatische, bearbeitete oder rein handgeschriebene) sowie die Momente-Beiträge (unabhängig von „Gefällt mir“ oder Favoriten) gelöscht; die Anzahl der gelöschten Einträge wird in der Meldung angezeigt.',
          ],
        },
      ],
    },
    {
      id: 'guide-asr',
      title: 'Spracheingabe (ASR)',
      kw: ['Sprache', 'Aufnahme', 'Erkennung', 'asr', 'Eingabe', 'wav'],
      body: [
        { type: 'p', text: 'Klicken Sie auf die Sprachschaltfläche im Eingabefeld, um die Aufnahme zu starten; beim Loslassen wird der Text erkannt. Standardmäßig wird die mit dem Installer gelieferte Offline-Erkennung verwendet (tinyasr · Chinesisch): kein API-Key, kein Netzwerk — Aufnahmen werden ausschließlich lokal erkannt und niemals hochgeladen.' },
        {
          type: 'ul',
          items: [
            '„Einstellungen → Modellverwaltung → Spracherkennungs-Engine“ wechselt jederzeit zwischen dem mitgelieferten Offline-Modell und einer benutzerdefinierten ASR-API; „Als aktiv verwenden“ auf einer API-Konfiguration wechselt automatisch. Bestehende ASR-API-Nutzer behalten nach dem Upgrade die API-Engine.',
            'Das mitgelieferte Modell gibt Vereinfachtes / Traditionelles Chinesisch aus („Sprache des mitgelieferten Modells“); die benutzerdefinierte API-Engine lädt standardmäßig wav (16 kHz, Mono) hoch — beste Kompatibilität.',
            'Das Modell wird beim Aufnahmebeginn vorgeladen; die Erkennung dauert nach dem Loslassen meist unter 1 Sekunde. Das Modell ist im Installer enthalten (Apache-2.0, Zuschreibung siehe README).',
          ],
        },
      ],
    },
    {
      id: 'guide-tts',
      title: 'Sprachausgabe (TTS)',
      kw: ['Sprache', 'Vorlesen', 'Sprachsynthese', 'tts', 'Stimme', 'Charakter', 'Pause', 'Fortsetzen', 'Wiederholen', 'globaler Schalter'],
      body: [
        { type: 'p', text: 'Nachdem Sie in den Sprach-Einstellungen eine dedizierte TTS-API eingetragen haben, können Sie Texte vorlesen lassen: Rechtsklick auf eine Textblase → „Nachricht vorlesen“, oder aktivieren Sie „Globales automatisches Vorlesen“, damit KI-Antworten automatisch abgespielt werden.' },
        {
          type: 'ul',
          items: [
            '**Globaler Schalter**: Mit 🔊/🔇 in der Chat-Titelleiste schalten Sie das globale TTS mit einem Klick ein oder aus (im Mini-Fenster im Schubladenmenü); nach dem Ausschalten erscheint keine Vorlese-Schaltfläche mehr an den Blasen und das automatische Vorlesen stoppt.',
            '**Wiedergabe / Pause / Fortsetzen**: Während der Wiedergabe wird die Schaltfläche zu ⏸ – ein Klick pausiert; ein weiterer Klick wechselt zu ▶ und setzt ab der Stoppposition fort (ohne neue Synthese). Daneben ⟳ wiederholt die Wiedergabe – die bereits synthetisierte Audiodatei wird wiederverwendet, nicht neu erzeugt.',
            '**Sprache neu erzeugen**: Erst Rechtsklick auf die Nachricht → „Sprache neu erzeugen“ ignoriert den Cache und synthesiert neu (normale Wiedergabe und Wiederholung nutzen stets den Cache und verbrauchen kein Kontingent).',
            'Automatische Protokollerkennung (anhand der Base URL): OpenAI-nativ / OpenAI-kompatible Gateways, MiniMax, Doubao Speech 1.0, Doubao Speech 2.0 und BytePlus, Google Gemini, ElevenLabs, Fish Audio, Azure Speech, AWS Polly, Tencent Cloud, Baidu, Alibaba Tongyi qwen-tts, Cartesia.',
            'Die Liste „Unterstützte TTS-Anbieter“ in den Einstellungen führt alle unterstützten Protokolle auf und gibt an, ob Sprechgeschwindigkeit / Tonhöhe nativ unterstützt werden, ob ein Stimmenlisten-Endpunkt existiert und ob zwischen Inlands- und Internationalseite unterschieden wird; künftig hinzukommende Anbieter werden automatisch ergänzt.',
            'Inlands- / Internationalseiten: MiniMax (api.minimaxi.* ↔ api.minimax.io), ByteDance Doubao und BytePlus, Azure (global ↔ China, 21Vianet), Tencent Cloud (Inland ↔ tts.intl), Alibaba Bailian (Inland ↔ Singapur ↔ USA) sowie AWS Polly (global ↔ China) sind jeweils adaptiert; anhand der Base-URL-Domain wird die passende Seite gewählt, für beide Seiten ist meist ein eigener API-Schlüssel nötig.',
            'Die Stimmenliste wird automatisch über die Hersteller-API abgerufen; Anbieter ohne Listen-Endpunkt werden manuell eingetragen – Nianyu enthält keine eingebauten Stimmen-/Modelllisten, bei leerer Angabe werden Sie ausdrücklich zum Nachtragen aufgefordert.',
            'Sprechgeschwindigkeit / Tonhöhe: Über die nativen Parameter des jeweiligen Protokolls übergeben (keine Frontend-Zeitdehnung, keine Veränderung der Stimme). Geschwindigkeit 0,5~2,0-fach, Tonhöhe -12~+12 (annähernd Halbtöne). Die Wirkung hängt von der nativen Protokollunterstützung ab – MiniMax, Doubao, Azure und Baidu unterstützen die Tonhöhe; OpenAI, Tencent Cloud, Alibaba, ElevenLabs, Fish Audio und Cartesia nur die Geschwindigkeit; Gemini und AWS Polly keines von beiden. Pro Charakter lassen sich Werte individuell überschreiben, leer fällt auf global zurück.',
            'Sprechgeschwindigkeit / Tonhöhe sind Teil des Vorlese-Cache-Schlüssels: Nach einer Änderung wird neu synthetisiert, sodass kein veralteter Cache versehentlich verwendet wird.',
            'Für ByteDance / AWS Polly / Tencent Cloud / Baidu muss im API-Schlüssel-Feld ein Doppel-Credential `ID:Secret` eingetragen werden (bei ByteDance etwa AppID:AccessToken).',
            'Der Vorlesebereich lässt sich auf Dialog / Erzählung / Gedanken der Figur einstellen („…“ kennzeichnet Gedanken), Standard ist nur Dialog; synthetisierte Audiodateien werden automatisch zwischengespeichert und wiederverwendet, wiederholtes Vorlesen verbraucht keine Tokens (in den Einstellungen abschaltbar).',
            '„Stimme pro Charakter konfigurieren“: Für jeden Charakter lassen sich Base URL / Schlüssel / Modell / Stimme / Geschwindigkeit / Tonhöhe einzeln festlegen; leere Felder fallen auf die globalen Werte zurück.',
          ],
        },
      ],
    },
    {
      id: 'guide-minichat',
      title: 'Schnell-Chat-Minifenster',
      kw: ['Minifenster', 'Mini', 'mini', 'Schnell', 'miniwindow', 'Schublade', 'Modellwechsel', 'Chat-Modell'],
      body: [
        { type: 'p', text: 'Das Minifenster ist ein eigenständiges kompaktes Chat-Fenster, das über die Taskleiste oder eine Tastenkombination gerufen wird; Schließen blendet es nur aus, beendet das Programm nicht.' },
        {
          type: 'ul',
          items: [
            'Funktionsumfang wie im Hauptfenster: mehrere Bilder, Sprache, TTS, Websuche, Streaming-Schalter usw.',
            'Minifenster und Hauptfenster nutzen dieselben Einstellungen und Daten, die in Echtzeit synchronisiert werden.',
            '**Modellwechsel**: Im „Schubladenmenü“ des Minifensters steht – wie im Hauptfenster (nur Einzelchats) – die Option „Charaktermodell folgen (oder Standard)“; nach dem Deaktivieren kann das Modell nur für diesen Chat gewechselt werden. Beide Fenster nutzen dieselbe Implementierung mit Echtzeit-Synchronisierung (ein Wechsel in einem Fenster aktualisiert das andere sofort).',
            '**Globaler TTS-Schalter**: Auch im Schubladenmenü finden Sie 🔈/🔇 zum ein-Klick-Umschalten der globalen Sprachausgabe, synchron zum Hauptfenster.',
          ],
        },
      ],
    },
    {
      id: 'guide-image',
      title: 'Bildgenerierung und Szenenbilder',
      kw: ['Bild generieren', 'Zeichnen', 'Grafik', 'image', 'Text-zu-Bild', 'Szenenbild', 'Statusmeldung', 'Bild wird generiert', 'Generierung fehlgeschlagen', 'Bild wurde generiert', 'Momente-Bild', 'Momente-Video', 'Generierung gestartet'],
      body: [
        { type: 'p', text: 'Tragen Sie unter „Bildgenerierung“ eine eigenständige Bild-API ein, um Text-zu-Bild direkt im Gespräch aufzurufen.' },
        {
          type: 'ul',
          items: [
            'Die Bildgenerierung ist vollständig von den Modellkonfigurationen entkoppelt und besitzt eine eigene Base URL / einen eigenen API-Schlüssel.',
            'Der Charakter-Avatar kann als Referenzbild dienen; asynchrone Szenen-Illustration wird unterstützt.',
          ],
        },
        { type: 'p', text: '**Statusmeldungen bei asynchroner Szenenbildgenerierung (drei Zustände, im Hauptfenster und im Minifenster wirksam)**:' },
        {
          type: 'ul',
          items: [
            '**Bild wird generiert**: Sehen Sie gerade diesen Chat, erscheint im Gespräch ein schlanker Statusbalken „Bild wird generiert…“ mit atmendem Lichtpunkt und vergangenen Sekunden; nach Abschluss oder Fehler verschwindet er automatisch. **Seit v2.3.88**: Befinden Sie sich gerade **nicht** in diesem Chat, wird zusätzlich eine Hinweiskarte „Generierung gestartet“ eingeblendet, damit Sie sofort erfahren, dass die Generierung begonnen hat (beim Ansehen des Chats erscheint nur der Statusbalken, keine zusätzliche Karte – nie zwei Hinweise gleichzeitig).',
            '**Bild wurde generiert**: Beim Ansehen des Chats erscheint eine leichte In-App-Meldung; ist die Software im Hintergrund (beide Fenster versteckt/minimiert) oder Sie sehen einen anderen Chat, erscheint oben rechts eine Hinweiskarte mit dem Label „Bild wurde generiert“.',
            '**Generierung fehlgeschlagen**: **Genau einmalige Benachrichtigung**, je nachdem, was Sie gerade tun – beim Ansehen des Chats eine rote In-App-Meldung mit Grundangabe; bei einem anderen Chat oder im Hintergrund eine Karte „Generierung fehlgeschlagen“. Außer im Taskleisten-„Stillen Modus“ gibt es kein völlig stummes Verhalten.',
            'Hinweise erscheinen nur, wenn **tatsächlich eine Generierung beginnt**: Wird kein Bild für nötig erachtet, greift die Mindestabstands-Drosselung, ist der Chat nicht aktiv, fehlt die Bild-API oder haben Sie die Rückfrage vor der Generierung abgelehnt, bleibt es still.',
            '**Beim Chat-Wechsel bleiben keine Rückstände**: Wechseln Sie während der Generierung in Chat A zu Chat B, zeigt B nicht „Bild wird generiert“ – der Statusbalken gehört ausschließlich zum tatsächlich generierenden Chat.',
            '**120-Sekunden-Timeout als Sicherheitsnetz**: Reagiert die Bild-API nicht, verschwindet der Statusbalken spätestens nach 120 Sekunden automatisch und bleibt nicht dauerhaft hängen.',
            '**60-Sekunden-Abkühlung nach Fehlern**: Nach einem Fehler wird im selben Chat 60 Sekunden lang kein neuer Versuch unternommen und keine Fehlermeldung wiederholt, um bei API-Störungen nicht fortlaufend zu belästigen und die Bild-API zu überlasten.',
            'Für dasselbe Ergebnis wird nur einmal benachrichtigt: In-Chat-Meldung und Hintergrund-Hinweiskarte werden nicht kombiniert (sowohl bei Erfolg als auch bei Fehler).',
            '**Erfolgs- und Fehlermeldungen haben dieselbe Stärke**: Alle drei Stufen (Start / Erfolg / Fehler) folgen denselben Regeln – sind alle Fenster versteckt, erscheint eine **Hinweiskarte**; ist ein Fenster sichtbar und Sie sehen genau diesen Chat, eine **In-Chat-Meldung** (bei Start der Statusbalken); ist ein Fenster sichtbar, Sie sehen aber einen **anderen** Chat, ebenfalls eine **Hinweiskarte**. Außer im Taskleisten-„Stillen Modus“ bleibt keine Stufe völlig stumm.',
          ],
        },
        { type: 'p', text: '**Statusmeldungen bei automatischem Bild-/Video-Schmuck für Momente (neu in v2.3.88)**:' },
        {
          type: 'ul',
          items: [
            'In früheren Versionen war das automatische Bild-/Video-Anhängen bei KI-generierten Momenten **völlig still** – während der Generierung gab es kein Feedback, bei Erfolg keine Meldung und Fehler wurden intern verschluckt; Sie sahen lediglich einen Momente-Beitrag ohne Anhang. Seit v2.3.88 gibt es für beides **Drei-Zustands-Meldungen** (wird generiert / generiert / fehlgeschlagen).',
            '**Jede Stufe meldet sich genau einmal**, nach denselben Regeln wie bei asynchronen Szenenbildern: Befinden Sie sich auf der **Momente-Seite**, erscheint eine leichte In-App-Meldung; auf einer anderen Seite oder im Hintergrund eine Hinweiskarte (mit Labels wie „Momente-Bild wird generiert / generiert / fehlgeschlagen“, ohne Überlagerung mit der In-App-Meldung).',
            '**Nur bei tatsächlichem Generierungsbeginn**: Benötigt der Beitrag kein Bild, haben Sie „Vor automatischer Generierung fragen“ abgelehnt, fehlt die API oder ist der betreffende Schalter aus, erscheint keinerlei Hinweis.',
            '**Fehler werden immer mitgeteilt**: Schlägt die Bilderzeugung fehl, fällt der Momente-Beitrag wie bisher auf reinen Text zurück (bestehendes Verhalten, Veröffentlichung wird nicht blockiert), zusätzlich erhalten Sie jedoch eine Meldung „Bildgenerierung fehlgeschlagen: Grund“. Für Video gilt dasselbe.',
            'Fehlergründe gibt es zwei Klassen: Wirft die API eine Ausnahme, wird deren Meldung angezeigt (bei großer Länge automatisch gekürzt); liefert die API regulär zurück, aber kein verwertbares Bild / Video, erscheint „Die API hat kein verwertbares Bild / Video zurückgegeben“.',
            'Der Stille Modus bleibt unverändert: Hintergrund-Hinweiskarten werden weiterhin nicht angezeigt; In-App-Meldungen auf der Momente-Seite sind Oberflächen-Feedback und bleiben unberührt.',
          ],
        },
      ],
    },
    {
      id: 'guide-video',
      title: 'Videogenerierung',
      kw: ['Video', 'Videogenerierung', 'video', 'Fortschritt', 'Blase'],
      body: [
        { type: 'p', text: 'Nach dem Aufruf der Videogenerierung erscheint unten rechts eine verschiebbare Fortschritts-Schwebblase.' },
        {
          type: 'ul',
          items: [
            'Das Backend erkennt automatisch „Aufgaben-Schnittstellen“ (Abfrage alle 3 Sekunden) und „Sofortantwort“-Schnittstellen; nach Abschluss zieht sich die Blase automatisch zusammen.',
            '(v3.0.27) Vor der Generierung lassen sich Name, Seitenverhältnis (Breite x Höhe, jeweils 64–4096, Standard 1280x720) und Dauer (5 / 10 / 15 Sekunden) festlegen. Der Name beeinflusst nur den lokalen Dateinamen, nicht den Titel der Chat-Nachricht.',
            '(v3.0.27) Ein Klick auf ✕ in der Fortschrittsblase lässt sie sofort verschwinden, ohne dass spätere Fortschrittsmeldungen sie zurückholen; auch nach dem Verschieben lässt sie sich schließen, und die Schwebefigur stoppt synchron. Das Schließen betrifft nur die Oberfläche: Das Video wird trotzdem gespeichert und in die Nachricht eingefügt.',
            'Video-Nachrichten werden in einem eingebetteten Player angezeigt und sind direkt abspielbar; hierfür muss unter „Videogenerierung“ eine eigene API konfiguriert sein.',
          ],
        },
      ],
    },
    {
      id: 'guide-moments',
      title: 'Momente',
      kw: ['Momente', 'Beitrag', 'Gefällt mir', 'Favorit', 'moments', 'Video'],
      body: [
        { type: 'p', text: 'Momente sind eine Social-Funktion: Digitale Begleiter können automatisch Beiträge (mit Bildern/Videos) veröffentlichen, mit denen Sie interagieren können.' },
        {
          type: 'ul',
          items: [
            'Unterstützt KI-gestützte Beitragserstellung, „Gefällt mir“, Favoriten und die Bewertung der Beziehung zum Charakter.',
            'Für jeden Charakter lässt sich ein tägliches Limit für automatische Beiträge festlegen.',
          ],
        },
      ],
    },
    {
      id: 'guide-random',
      title: 'Zufällige Ereignisse',
      kw: ['zufälliges Ereignis', 'Ereignis', 'Auswahl', 'Zuneigung', 'random', 'event'],
      body: [
        { type: 'p', text: 'Im Chat werden zufällig Ereignis-Dialoge ausgelöst, bei denen Sie den weiteren Verlauf wählen.' },
        {
          type: 'ul',
          items: [
            'Ihre Auswahl beeinflusst Zuneigung und Stimmung des Charakters; Stimmungswechsel werden sanft überblendet.',
            'Ihre Auswahl wird zusammen mit dem Ereignis ins Charaktergedächtnis geschrieben (nicht gewählte Optionen nicht), gemäß Gedächtnisisolierung.',
          ],
        },
      ],
    },
    {
      id: 'guide-observer',
      title: 'Beobachtermodus (Partie)',
      kw: ['Beobachter', 'Partie', 'öffentlicher Kanal', 'privat', 'observer'],
      body: [
        { type: 'p', text: 'In Gruppenchats lässt sich der Beobachtermodus aktivieren: zwei getrennte Informationsströme für den öffentlichen Kanal und das private Beobachter-Minifenster.' },
        {
          type: 'ul',
          items: [
            'Gedächtnis-Einfrieren, Schreiben ins öffentliche/private Gedächtnis und Stimmungsberechnung lassen sich einzeln konfigurieren.',
            'Die Statistikansicht zeigt den Stimmungsverlauf der Partie.',
          ],
        },
      ],
    },
    {
      id: 'guide-proactive',
      title: 'Proaktive Nachrichten (klassischer Zeitplan / NHPP-Intelligentplanung)',
      kw: ['proaktiv', 'Nachricht', 'Leerlauf', 'idle', 'nhpp', 'Bayes', 'Nicht stören', 'Rückkehr', 'Zeitplan', 'wartet auf Antwort', 'Abkühlung', 'Frequenzanpassung', 'adaptiv', 'ema', 'höhere Frequenz', 'geringere Frequenz', 'Intervall'],
      body: [
        { type: 'p', text: 'In den Einstellungen wählen Sie eines von zwei unabhängigen Verfahren: klassischen Zeitplan (bisheriger Mechanismus) oder NHPP-Intelligentplanung.' },
        {
          type: 'ul',
          items: [
            'Klassischer Zeitplan: festes/zufälliges Intervall, mit separatem Schalter und Abkühlung pro Chat.',
            'NHPP: Modellierung der Intensität nach Tageszeit + Lernen der idealen Frequenz aus Ihren Antworten (schnelle Antwort erhöht, längeres Ignorieren senkt) + Ermüdungsschutz + Nicht-stören-Zeiten + gezielte Rückkehr (erwähnen Sie „Besprechung / Essen“, wird später nachgefasst) + Tageslimit.',
            'NHPP-Daten werden in einer eigenen proactive-nhpp.json gespeichert und beeinflussen die Chat-Daten nicht.',
          ],
        },
        { type: 'p', text: '**Proaktive Lebensabläufe (v3.0.31, erweitert in v3.0.32)**: Neben proaktiven Nachrichten an Sie können Charaktere wie Menschen mit eigenem Lebensrhythmus handeln – bei deutlicher Szenenänderung von selbst ein Szenenbild beisteuern, je nach eigenem Zustand Momente veröffentlichen und zufällige kleine Ereignisse erleben. Für alle drei Verhaltensarten gibt es unter „Einstellungen → Proaktive Nachrichten“ einen eigenen Schalter und einen Regler für den „Aktivitätsgrad“ (höher = häufiger, aus = vollständig gestoppt).' },
        {
          type: 'ul',
          items: [
            '**Konfiguration pro Charakter (v3.0.32)**: Unter „Charakter bearbeiten → Aktive Verhalten (dieser Charakter)“ lassen sich für jeden Charakter Schalter, Aktivitätsgrad, Frequenz, Abkühlung in Minuten, Tageslimit und Modell der drei Verhalten einzeln festlegen; ohne Einstellung wird der globale Wert geerbt, „Vererbung wiederherstellen“ kehrt dorthin zurück. Änderungen wirken sofort ohne Neustart. Löschen / Kopieren / Import und Export von Charakteren berücksichtigen diese Einstellungen.',
            '**Eigenständige Modellroute (v3.0.32)**: Global lässt sich für jedes Verhalten ein Standardmodell festlegen (Systemstandard folgen / bestimmtes Modell); Charaktere können es überschreiben. Fällt ein angegebenes Modell aus, wird auf das Standardmodell zurückgefallen und der Grund protokolliert; sind alle nicht verfügbar, wird das Verhalten sicher übersprungen. Alle Aufrufe laufen weiterhin über die bestehende Anfrage-Warteschlange und Modellkonfiguration, ohne zusätzliche Parallelanfragen.',
            '**Kopplung an die Fähigkeits-Sonde (v3.0.32)**: Modellfähigkeiten unterscheiden „unterstützt / nicht unterstützt / unbekannt / derzeit nicht prüfbar“ und halten die Herkunft der Bewertung (Messung / Metadaten / Deklaration) sowie die Konfidenz fest; der Name dient nur als Hinweis, nicht als Nachweis. Kostenpflichtige oder intensive Fähigkeiten erfordern explizite Aktivierung, unbekannte Fähigkeiten werden nicht als unterstützt behandelt.',
          ],
        },
        {
          type: 'ul',
          items: [
            '**Szenenbildgenerierung**: Wird vorrangig durch Szenenwechsel ausgelöst (z. B. Schlafzimmer → Strand, Tag → Nacht, besondere Handlung), nicht jede Runde und nicht ohne Änderung; nach dem Ausschalten kehrt das Verhalten vollständig zum alten Mechanismus zurück.',
            '**Momente**: Auch wenn Sie vorübergehend keine Nachricht senden, kann der Charakter anhand seines Lebenszustands einen Alltagsbeitrag teilen; Ihre Privatgespräche werden nicht wiederholt und keine privaten Informationen von Ihnen veröffentlicht.',
            '**Zufällige Ereignisse**: Über eine unabhängige Chance ausgelöst, unter Berücksichtigung von Kontextplausibilität und Abkühlung/Deduplizierung; während Sie aktiv schreiben, wird das Ereignis verzögert, um Sie nicht zu unterbrechen. Die manuelle Verwendung von „Zufälliges Ereignis“ bleibt unverändert.',
            'Alle drei Verhalten teilen eine globale Koordination, sodass in kurzer Zeit keine Flut von Meldungen entsteht; Entscheidungsprotokolle lassen sich im Debug-Modus einsehen. Alles geschieht lokal, Inhalte werden nicht hochgeladen und es werden keine zusätzlichen Modell-APIs aufgerufen.',
          ],
        },
        { type: 'p', text: '**Erst auf Ihre Antwort warten, bevor die nächste Nachricht gesendet wird (v2.3.92, standardmäßig aktiv, für beide Verfahren)**: Wurde eine proaktive Nachricht gesendet und Sie antworten nicht, wird **die nächste proaktive Nachricht nicht gesendet**, bis Sie geantwortet haben.' },
        {
          type: 'ul',
          items: [
            '**Klassischer Zeitplan: echtes Einfrieren** – Während des Wartens wird die Zeitbasis **wirklich angehalten** (nicht bloß übersprungen, sodass sich Countdowns ansammeln); nach Ihrer Antwort wird **ab null neu gezählt**, ohne dass sofort eine Nachricht nachgeschickt wird.',
            '**NHPP: Kandidat bleibt an Ort und Stelle** – Während des Wartens wird nicht neu gesampelt und der Kandidatenzeitpunkt nicht verschoben; nach Ihrer Antwort wird ganz normal neu geplant.',
            '**Auch gezielte Rückkehr unterliegt dieser Sperre**: Andernfalls könnte die „Antwort abwarten“-Regel durch Rückkehrnachrichten umgangen werden. Der Wartezustand ist pro Chat getrennt.',
            '**Anzahl der auslösenden Nachrichten**: Im Zahlenfeld neben dem Schalter N eintragen = erst nach N gesendeten proaktiven Nachrichten wird gewartet; 9999 (Maximum) = Wartefunktion deaktiviert.',
            'Seit v2.3.92 wurde dieser Schalter aus dem klassischen Settings-Block **in den gemeinsamen Bereich neben dem Hauptschalter verschoben** – zuvor verschwand er beim Wechsel zu NHPP vollständig, jetzt ist er unter beiden Verfahren sichtbar und nutzbar. Aus = freie Auslösung nach Intervall / Zufallszeit.',
            '**Bekannte Einschränkung**: Nach einem Neustart der Anwendung kann die NHPP-Seite den Wartezustand aus vorhandenen Feedback-Einträgen wiederherstellen (mit vier Konsistenzprüfungen gegen dauerhaftes Hängen); bei ausschließlicher Nutzung des klassischen Zeitplans geht der Wartezustand beim Neustart jedoch verloren und **eine Nachricht kann nachgeschickt werden**.',
          ],
        },
        { type: 'p', text: '**Frequenzanpassung (v2.3.92, standardmäßig aktiv, nur bei NHPP wirksam)**: Einstellungen → Proaktive Nachrichten → „Frequenzanpassung“.' },
        {
          type: 'ul',
          items: [
            'Modelliert anhand **Ihrer Antwortintervalle** mit einem EMA (exponentieller gleitender Durchschnitt, Koeffizient 0,3): **Je schneller Sie antworten, desto eher wird die Frequenz erhöht; je langsamer oder nie Sie antworten, desto eher wird sie gesenkt**, begrenzt auf das **0,5~1,5-fache**.',
            'Das bisherige Bayes-Lernen nach „Antwort / Ignorieren / negativer Ton“ **bleibt unverändert**; diese Version ergänzt die bisher nur protokollierte, nicht berechnete Dimension „Antwortintervall“ sowie eine 30-Minuten-Blindzone (eine sofortige Antwort erhöht die Frequenz nicht augenblicklich).',
            'Aus = konstante Frequenz.',
          ],
        },
        { type: 'p', text: '**Ebenfalls behoben (v2.3.92)**: Schlug das Senden einer gezielten Rückkehr fehl, ging diese Nachricht bisher **dauerhaft verloren**; jetzt kehrt sie in den Kandidatenpool zurück und wird nach 15 Minuten erneut versucht.' },
      ],
    },
    {
      id: 'guide-mcp',
      title: 'MCP-Werkzeugerweiterung',
      kw: ['mcp', 'Werkzeug', 'Server', 'tool', 'Protokoll', 'Erweiterung'],
      body: [
        { type: 'p', text: 'Unter „Einstellungen → Modellverwaltung → MCP-Server“ lassen sich MCP-Server (Model Context Protocol) anbinden.' },
        {
          type: 'ul',
          items: [
            'Tragen Sie Name, Startbefehl und Argumente ein (z. B. npx -y @modelcontextprotocol/server-filesystem Pfad); Verbindungsstatus und Werkzeugliste werden live angezeigt.',
            'Werkzeuge werden nur in Modelle injiziert, bei denen die Fähigkeitsprüfung Werkzeugaufrufe bestätigt hat; bei Nicht-Streaming-Anfragen werden automatisch mehrere Runden ausgeführt.',
          ],
        },
      ],
    },
    {
      id: 'guide-skill',
      title: 'Skills (Fähigkeiten)',
      kw: ['Skill', 'Fähigkeit', 'Skill-Paket', 'skill.md', 'frontmatter', 'Injektion', 'Anleitung', 'Geltungsbereich', 'scope', 'global', 'Rollenbindung', 'Chat-Bindung', 'Skript', 'nicht ausgeführt', 'integriert', 'Standard-Skill', 'Goutoujunshi', 'goutoujunshi', 'Integriert-Abzeichen', 'integrierte Version wiederherstellen'],
      body: [
        { type: 'p', text: '**Einstellungen → Plugins → unten „Skills“** (oder in der Einstellungssuche nach „Skill“ suchen, um direkt dorthin zu springen). Ein Skill ist eine zusätzliche **Instruktionsanleitung** für die KI: Importieren Sie eine `.md`-Datei in der Form eines `SKILL.md`, wird sie als Abschnitt „Verfügbare Skills“ in den System-Prompt aufgenommen; die KI folgt ihrem Inhalt, wenn die Situation passt.' },
        { type: 'p', text: '**Standardmäßig integrierter Skill: Goutoujunshi (`goutoujunshi`, seit v2.3.93, kein manueller Import nötig).** Nianyu bringt diesen einen Standard-Skill bereits mit – **nach der Installation befindet er sich in der Skill-Liste**, ohne dass Sie etwas importieren müssen. Er trägt ein violettes „**Integriert**“-Abzeichen, und in der Quellspalte steht „**Mit Nianyu geliefert**“, sodass sofort erkennbar ist, dass er nicht selbst importiert wurde. Er ist **standardmäßig aktiviert** (`scope: global`, in jedem Gespräch wirksam), **jederzeit abschaltbar** (jeder Skill hat einen eigenen Ein-/Ausschalter; nach dem Ausschalten wird der Abschnitt nicht mehr injiziert, was Tokens spart) **und löschbar** – nach dem Löschen wird er beim Neustart **nicht eigenmächtig wieder installiert**; die Einstellungsseite listet „Von Ihnen gelöschte integrierte Skills“ auf, mit einem Klick lässt er sich wiederherstellen (Ihr vorheriger Ein-/Austatus bleibt erhalten). Inhalt: Beziehungsberatung und emotionale Unterstützung – Analyse und Formulierungshilfen bei Verliebtheit, Ambiguität, Annäherung, Chatverlauf-/Screenshot-Analyse, Verabredungen, Beziehungsdefinition, Auswahl zwischen mehreren Personen, Konflikten, Distanz, unausgeglichenem Engagement, Trennung, Versöhnung, Untreue sowie Ehe- und Familienfragen. Quelle: öffentliches Repository `shengjidaguai-china/goutoujunshi` (**MIT-Lizenz**).' },
        { type: 'p', text: '**Open-Source-Hinweis:** „Goutoujunshi“ stammt aus dem öffentlichen Repository `shengjidaguai-china/goutoujunshi`, ursprünglicher Autor / Rechteinhaber `powerycy`, veröffentlicht unter der **MIT License** (`Copyright (c) 2026 powerycy`). Nianyu verwendet **ausschließlich den Textinhalt der SKILL.md** für die Prompt-Injektion (ohne `scripts/`, ohne gebündelte `references/`), ggf. mit redaktionellen Anpassungen; Nianyu **erhebt keinen Anspruch auf die ursprüngliche Urheberschaft** dieses Inhalts. Gemäß MIT werden die Copyright- und Lizenzangaben mit der Software mitgeliefert (siehe Abschnitt „Open-Source-Hinweise und Urheberrechte“ im Handbuch).' },
        { type: 'p', text: '**Nur die Haupt-SKILL.md wurde importiert; zwei Punkte müssen klar gesagt werden:**' },
        {
          type: 'ul',
          items: [
            '`SKILL.md` im Stammverzeichnis → ✅ **importiert**, genau der oben beschriebene integrierte Skill (Textlänge 3600 Zeichen, ungekürzt).',
            'Verzeichnis `scripts/` (14 Skripte) → ❌ **nicht importiert und wird niemals ausgeführt**. Nianyu-Skills sind reine Prompt-Injektion und können weder Dateien lesen/schreiben noch Befehle ausführen (siehe Sicherheitsgrenze unten).',
            'Wissensverzeichnis `references/` → ❌ **nicht mitgepackt** (zu groß). Die Pfade `references/...` in der Tabelle „Bei Bedarf laden“ im Haupttext sind lediglich **Hinweistexte aus dem Original**, die Dateien existieren lokal nicht – der Skill funktioniert trotzdem normal, nur ohne diese zusätzlichen Wissenshefte.',
          ],
        },
        { type: 'p', text: '**Versions-Aktualisierungsstrategie für integrierte Skills (Ihre Änderungen gehen nicht verloren)**: Bringt ein Code-Upgrade einen neuen Text für einen integrierten Skill mit, wird danach unterschieden, **ob Sie ihn bearbeitet haben** – **Sie haben den Text nicht geändert** (nur Ein-/Austatus oder Filter) → **stille Aktualisierung** auf die neue Version, ohne Unterbrechung; **Sie haben den Text geändert** (oder die Quelle gewechselt) → **Ihre Version bleibt erhalten**, wird niemals überschrieben, und in der Liste erscheint der Hinweis „Für diesen integrierten Skill gibt es eine neue Version; Ihre bearbeitete Fassung wurde beibehalten“. Erst ein Klick auf „Integrierte Version wiederherstellen“ ersetzt sie (Ein-/Austatus bleibt erhalten).' },
        { type: 'p', text: '**⚠️ Sicherheitsgrenze: Skills sind reine Prompt-Injektion und führen keinerlei Skripte aus (auch integrierte Skills nicht).** Skills **können keine Dateien lesen oder schreiben, keine Befehle ausführen und nicht auf das Netzwerk zugreifen**. Deklariert ein Skill-Paket eines der 14 skriptbezogenen Felder wie `scripts` / `exec` / `command` / `run` / `hook` / `bin` (Groß-/Kleinschreibung ignoriert), wird es **in der Datenschicht blockiert**, die Oberfläche meldet „Skriptfelder ignoriert“, und **der Skriptinhalt gelangt weder in die Speicherung noch in den Prompt**. Auf Skill-Ebene gibt es **keinen** Schalter „Skriptausführung erlauben“ und wird auch keinen geben – für echte Ausführungsfähigkeiten nutzen Sie bitte die MCP-Werkzeugerweiterung.' },
        { type: 'p', text: '**Statusleiste im Chat entfernt (v3.0.40)**: Nianyu-Skills sind **reine Prompt-Injektion** (der Text geht in den System-Prompt), es gibt **kein Laufzeitereignis „Funktionsaufruf“**, und es werden keine Skripte ausgeführt. In v3.0.1 wurde unter KI-Blasen eine Skill-Injektions-Statusleiste angezeigt; seit v3.0.40 sind diese Leiste und die zugehörigen Texte vollständig entfernt, sodass derartige Hinweise im Chat nicht mehr auftauchen. Die Skill-Injektion selbst bleibt unberührt: Aktivierte und per Geltungsbereich passende Skills gelangen weiterhin in den System-Prompt und lassen sich in der Skill-Liste der Einstellungen einsehen und ein-/ausschalten.' },
        { type: 'p', text: '**Skill-Paketformat**: Eine `.md`-Datei oder ein Verzeichnis mit `SKILL.md` (**die Datei muss manuell ausgewählt werden**, eine automatische Suche findet nicht statt). Der Dateikopf ist ein YAML-Frontmatter (von `---` eingeschlossen), danach folgt der an die KI injizierte Instruktionstext:' },
        {
          type: 'ul',
          items: [
            '`name` (Pflicht), `description` (Pflicht, **einzige Grundlage für die KI, wann der Skill auszulösen ist** – beschreiben Sie klar, „in welcher Situation er geeignet ist“), `scope` (`global` / `role` / `chat`, Standard global), `roleId` (bei scope=role Pflicht), `chatKey` (bei scope=chat Pflicht, Format `Typ:ID`), `version` (optional).',
          ],
        },
        {
          type: 'ul',
          items: [
            '**Geltungsbereich und Konfliktrangfolge**: global gilt überall; role ist an einen Charakter gebunden; chat an ein bestimmtes Gespräch. Bei Konflikten gilt **chat > role > global**.',
            '**Injektionsposition (Charakterpersona schützen)**: Der Skill-Abschnitt wird **nach der Charakterfestlegung, vor den Gruppenchat-Regeln** eingefügt (sowohl in Einzel- als auch in Gruppenchats) – so kann der Skill-Text nicht als „spätere Anweisung“ die Charakterpersönlichkeit überschreiben; die Gruppenchat-Einschränkungen (nur in einer bestimmten Identität sprechen, nicht für andere antworten) bleiben die letzte Schutzinstanz. Ist die Skill-Liste leer, wird der Abschnitt gar nicht injiziert (spart Tokens).',
            '**Import und Verwaltung**: „Skill-Datei importieren“ öffnet den **System-Dateidialog** (beliebige Pfadangaben werden nicht akzeptiert); jeder Skill besitzt einen **Ein-/Ausschalter** zum vorübergehenden Stummschalten; **ein erneuter Import mit gleichem Namen und gleichem Geltungsbereich gilt als Überschreib-Upgrade** (Version kann aktualisiert werden). Einträge mit „Integriert“-Abzeichen sind mit der Installation vorhanden und lassen sich ebenso ein-/ausschalten, löschen und mit einem Klick wiederherstellen; haben Sie selbst einen Skill mit demselben Namen wie ein integrierter importiert, **weicht der integrierte Skill Ihrer Version** aus und wird nicht doppelt injiziert.',
            '**Validierung**: Fehlendes Frontmatter / fehlendes `name` / fehlendes `description` / ungültiger scope / fehlende `roleId` / fehlender `chatKey` / leerer Text / Datei über Größenlimit (>60000 Zeichen) werden abgelehnt und mit einer Fehlermeldung quittiert; Text über **20000 Zeichen wird gekürzt** und es wird darauf hingewiesen.',
            '**Speicherung**: Eine eigene `skills.json` (im userData-Verzeichnis des Hauptprozesses), **nicht in store.json**, damit Skill-Inhalte die Chat-Hauptdaten nicht verunreinigen; **das Löschen dieser Datei deinstalliert die Skill-Ebene vollständig**.',
            '**Derzeit nicht unterstützt**: Vorschau des Skill-Textes, automatisches Auffinden von SKILL.md in Verzeichnispaketen, Erkennung von Widersprüchen zwischen Skills, Backup-Überschreibung von skills.json, Ändern des scope nach dem Import (löschen und neu importieren) sowie die `references/`-Wissenshefte integrierter Skills (**bewusst nicht gebündelt**: zu groß, und Nianyu führt keine Skill-Skripte aus).',
          ],
        },
      ],
    },
    {
      id: 'guide-appearance',
      title: 'Themes und Aussehen',
      kw: ['Theme', 'Aussehen', 'Milchglas', 'abgerundete Ecken', 'Transparenz', 'Cursor', 'Schriftart', 'theme', 'Animation', 'Bewegung', 'erweiterte Animationssteuerung', 'drei Stufen', 'Alle an', 'Alle aus', 'Benutzerdefiniert', 'benutzerdefiniert', 'Gruppen', 'Einzelgruppen', 'Stufe', 'Tutorial-Hervorhebung', 'Schreibmaschine', 'Streaming', 'Preset', 'Farbton', 'Kontrast', 'Soundeffekte'],
      body: [
        { type: 'p', text: 'Mehrere Themes (inkl. Milchglas mit eigenem Hintergrund), globale Schriftart / Schriftgröße, Eckenradius und Blasen-Opazität sowie Eingabefeld-Farben.' },
        { type: 'p', text: '**Weichere Theme-Wechsel (v3.0.71)**: Eine vollständige paarweise Prüfung aller themeabhängigen Tokens hat die letzten beiden Tokens ohne Interpfad geschlossen — die Eckenradius-Tokens `--radius` / `--radius-sm` (Vibrant nutzt 18px/12px gegenüber 10px/6px in den anderen Themes; bisher sprangen alle Panel-Ecken beim Themewechsel schlagartig). Farben, Verlaufshintergründe, Weichzeichnung und Eckenradius laufen jetzt frameweise weich; schnelle Theme-Wechsel gehen nahtlos vom aktuellen Zwischenstand weiter, und bei ausgeschalteten Animationen konvergiert alles sofort.' },
        { type: 'p', text: '**Völlig flüssiges Fensterziehen (v3.0.71)**: Das Ziehen von Fenstern wird jetzt direkt vom Hauptprozess angetrieben — sobald Sie die Titelleiste greifen, fragt der Hauptprozess die echte Cursorposition alle 8ms ab und verschiebt das Fenster selbst (unter Wiederverwendung des bestehenden Frame-Sammel- und Drosselkanals), ohne mehr auf die frameweisen Mausereignisse des Renderers angewiesen zu sein: Das Fenster friert oder springt nicht mehr, egal wie beschäftigt die Oberfläche ist (KI-Antwort-Rendering, Animationen, Cursor-Effekte). Beim Loslassen / Fokusverlust / Abbruch des Zeigers stoppt das Ziehen; ein 300ms-Heartbeat-Schutz verhindert außer Kontrolle geratene Sitzungen. Der 1:1-Pfad des Renderers bleibt als Fallback erhalten; Haupt- und Miniaturfenster teilen sich dieselbe Korrektur, und während der Maximieren-Ziehen-Wiederherstellung wird nicht doppelt geschrieben.' },
        {
          type: 'ul',
          items: [
            'Dynamischer Cursor (neu gestaltet in v2.3.126): Wirkt in Hauptfenster, Minifenster und Schwebefigur gleichermaßen. Die Glyphe wird per DOM gerendert und **folgt dem Zeiger exakt** (die sichtbare Position ist die tatsächliche Klickposition, ohne Verzögerung); Nachlauf und **Partikel-Effekt beim Ziehen** lassen sich getrennt ein-/ausschalten; ein **eigenes Bild** (≤128 px transparentes PNG) kann den Standardcursor ersetzen; der **Klickpunkt (Hotspot)** wird proportional (0~1) gespeichert und lässt sich in der Vorschau durch Ziehen des roten Punkts live feinjustieren; verlässt die Maus das Programm, wird sofort der Systemcursor wiederhergestellt, beim Wiederbetreten der dynamische. Bewegt sich die Maus über die Schwebefigur, blendet das überlagerte Haupt-/Minifenster nur seine eigene Glyphe aus, während der **Systemcursor die Oberhand behält** – so gibt es nie „dynamischer Cursor der Schwebefigur + Systemcursor darunter“ gleichzeitig (Fix in v3.0.21).',
          ],
        },
        { type: 'p', text: '**Animationssteuerung (drei sich gegenseitig ausschließende Stufen: Alle an / Alle aus / Benutzerdefiniert, umgestaltet in v2.3.92)**: Die Bewegungsstufe unter „Einstellungen → Themes und Aussehen“. **Das alte „Kontrollkästchen-Hauptschalter + sich ausschließende Global-/Einzelsteuerung“ wurde vollständig entfernt**; jetzt gibt es eine Dreifach-Auswahl.' },
        {
          type: 'ul',
          items: [
            '**Alle an** (Standard): Sämtliche Oberflächenanimationen und Übergänge werden ohne Gruppenbeschränkung abgespielt.',
            '**Alle aus**: Alle Animationen sind deaktiviert, was auf schwächeren Rechnern für mehr Flüssigkeit sorgt.',
            '**Benutzerdefiniert**: Nur die unten angehakten Gruppen spielen Animationen; nicht angehakte Gruppen bleiben vollständig unbewegt.',
            '**Erweiterte Animationssteuerung wird nur in der Stufe „Benutzerdefiniert“ angezeigt** (15 Gruppen-Schalter, jeweils mit einem „Aktivieren“-Kästchen + eigener Geschwindigkeit); in „Alle an“ und „Alle aus“ werden keine Gruppen eingeblendet – die Kästchen hätten dort ohnehin keine Wirkung und würden nur irritieren.',
            'Jede Gruppe lässt sich allein ein-/ausschalten und neu abstimmen – etwa „Suchfeld ein-/ausfahren“ langsamer oder ausschalten, ohne andere Gruppen zu beeinträchtigen.',
            'Die drei Stufen sind **gegenseitig ausschließend**, immer ist genau eine aktiv; es gibt keine versteckte Aktion mehr, bei der ein einzelner Schalter den Modus mit umschaltet, auch keine ausgegrauten Teilschalter.',
          ],
        },
        { type: 'p', text: '**⚠️ Die Streaming-Schreibmaschinenanimation bleibt in jeder Stufe dauerhaft aktiv (nicht abschaltbar)**: Das Zeichen-für-Zeichen-Erscheinen der KI-Antworten bei Streaming / Pseudo-Streaming **ist bewusst keine Gruppe** und **wird in keiner der drei Stufen abgeschaltet** – sonst würde der Text blockweise aufblitzen und man könnte nicht erkennen, dass gerade geschrieben wird.' },
        { type: 'p', text: '**15 einzeln schaltbare Animationsgruppen (nur in der Stufe „Benutzerdefiniert“ sichtbar)**:' },
        {
          type: 'ul',
          items: [
            '① Ein-/Ausklappen von Panels (Handlungslinien-Seitenleiste, Nachrichten-Aktionsleiste, Nach unten scrollen) ② Kontextmenüs & Dropdowns (inkl. @-Erwähnungen, „Mehr“-Dropdown, Minifenster-Schublade und Masken-Ein-/Ausblenden, Chat-Modell-Auswahl)',
            '③ In-App-Meldungen & Update-Banner (inkl. Desktop-Benachrichtigungskarte und ihrer Schließen-Schaltfläche) ④ Elemente der Chatblase (drei KI-Symbole, Zitat-Ecke, Fehlerblase, Faltleiste, Denkprozess-Pfeil)',
            '⑤ Lade- & Pulsanzeigen (Tipp-Punkte, atmender Lichtpunkt bei Bildgenerierung, Aufnahme läuft, **Ereignis-Countdown in Normal- und Dringlichkeitszustand**) ⑥ Fortschrittsbalken ⑦ Anfrage-Warteschlange ⑧ Schwebefenster (**inkl. Zieh-Skalierung der Kugel und ringförmigem Fortschrittsübergang bei Videogenerierung**)',
            '⑨ Begrüßungstext auf dem Startbildschirm ⑩ Benutzerdefinierter Cursor (inkl. **Ausblenden bei Fokusverlust / Einblenden bei Fokus**) ⑪ Story-Knoten-Banner ⑫ Theme & allgemeine Interaktionen (inkl. **Schieberegler-Körper**, Tooltip, Hervorhebung beim Settings-Sprung, Drag & Drop und Schnellimport-Maske, **Zufallsereignis-Dialog und -Maske**) ⑬ Eigene Bildlaufleiste ⑭ **Suchfeld ein-/ausfahren** (das „neuere Suchen“-Kandidatenfeld der Einstellungen und die Nachrichten-Suche; Öffnen und Einziehen sind lineare Animationen) ⑮ **Tutorial-Hervorhebung** (neu in v2.3.92): Scheinwerfer-Hervorhebungsring und Tutorial-Karte. Der Hervorhebungsring ist eine **Endlosschleifen-Animation** und wird neuen Nutzern beim ersten Start sofort angezeigt, daher besonders auffällig und als eigene Gruppe separat abschaltbar.',
          ],
        },
        { type: 'p', text: '**Ergänzt in v2.3.92**: Zuvor waren 18 Animationen nicht in Gruppen erfasst (und nicht abschaltbar); diese Version ordnet sie vollständig zu und korrigiert die Selektor-Verwechslung der Story-Knoten-Banner-Gruppe (zuvor war der nicht animierte Elterncontainer registriert).' },
        { type: 'p', text: '**Automatische Zuordnung nach dem Upgrade (ohne manuelles Zutun)**: Alter „Einzelsteuerungsmodus“ → **Benutzerdefiniert**; alter Hauptschalter aus → **Alle aus**; alle übrigen → **Alle an**.' },
        {
          type: 'ul',
          items: [
            '**Geltungsbereich**: Hauptfenster, Schnell-Chat-Minifenster, Schwebefigur und Desktop-Benachrichtigungsfenster – **vier Fenster** mit identischen Regeln, jeweils unabhängig ausgewertet und ohne gegenseitige Beeinflussung.',
          ],
        },
        { type: 'h', text: 'Glasthema und Soundeffekte' },
        {
          type: 'ul',
          items: [
            '**Farbton-Presets für Glas**: Einstellungen → Themes und Aussehen → Glashintergrund (Milchglas / Glastraum) rechts neben „Farbton“ befindet sich eine „Zurücksetzen“-Schaltfläche für den weißen Werksstandard; darunter eine Reihe von Farbmustern (Wolkenweiß / Warmkoralle / Minzgrün / Lavendel / Pfirsichrosa / Himmelblau), die per Klick sofort den Farbton wechseln.',
            '**Automatische Textkontrast-Anpassung**: Wird im Glasthema der Hintergrund hell und der Text schwer lesbar, wird die Glasfarbe automatisch abgedunkelt und nötigenfalls der Text auf dunkel umgestellt; der Schalter steht unter „Einstellungen → Aussehen → Automatische Kontrastanpassung“ (standardmäßig aktiv) und neu berechnet wird bei Theme-/Hintergrundwechsel, Fenstergrößenänderung und Menüöffnung – auch bei deaktivierten Animationen.',
            '**Soundeffekt-Thema**: Oben im Soundeffekt-Bereich der Einstellungen lässt sich ein „Soundeffekt-Thema“ wählen (Klassisch-Standard plus fünf Sets: Aurora / Kristall / Holzklopf / Blase / Windglocke, jedes deckt alle 6 Hinweiston-Kategorien ab) sowie „Lingyin“ (vormals „Benutzerdefiniert (lokale Klänge)“, seit v3.0.34 Werksstandard und aktiviert; seit v3.0.35 decken 8 mitgelieferte Dateien alle 6 Kategorien ab und fallen nicht mehr auf Klassisch-Standard zurück), wobei bereits gespeicherte Einstellungen bestehender Nutzer nicht überschrieben werden. Ein Klick auf den Themennamen wechselt und spielt probeweise ab; pro Kategorie können weiterhin externe Dateien importiert werden (Rangfolge: Charakter-eigen > externe Datei > Themenpaket > Klassisch-Standard).',
          ],
        },
      ],
    },
    {
      id: 'guide-floatingball',
      title: 'Desktop-Schwebefigur',
      kw: ['Schwebefigur', 'Schwebesphäre', 'Kugel', 'floating', 'ungelesen', 'Ziehen'],
      body: [
        { type: 'p', text: 'Die Schwebefigur ist ein eigenständiges transparentes Always-on-Top-Fenster, damit Sie jederzeit zu Nianyu zurückkehren können.' },
        {
          type: 'ul',
          items: [
            'Linksklick: Hauptfenster aufrufen und ungelesene Zähler löschen; Rechtsklick: Beenden / Für diese Sitzung schließen / Immer-obenauf-Schalter.',
            'Beim Überfahren klappt ein Schnellchat-Panel auf (Immer-obenauf und Drag & Drop-Sortierung sind mit dem Hauptfenster synchronisiert).',
            '**Automatische Ausrichtung des Panels**: Befindet sich die Kugel links auf dem Bildschirm, öffnet sich das Panel nach rechts, bei einer Position rechts nach links (entsprechend vertikal); vor dem Aufklappen und während des Ziehens wird die Bildschirmgrenze geprüft, damit das Panel nie abgeschnitten wird; Ein- und Ausklappen erfolgen linear.',
            '**Beim Zuklappen schrumpft das Fenster**: Nach dem Zuklappen zieht sich das Fenster auf die Kugel zusammen; der frühere Panelbereich überlagert andere Fenster beim Skalieren nicht.',
            'Ungelesen-Abzeichen: ≤99 die Zahl, >99 „99+“; der dynamische Cursor entspricht dem im Minifenster / Hauptfenster.',
            '**Kontextmenü folgt dem Ziehen**: Wird das Rechtsklick-Menü der Kugel geöffnet und die Schwebefigur anschließend gezogen, wandert das Menü im selben Rhythmus mit (ohne Springen) und bleibt nach dem Loslassen an der neuen Position.',
            '**Kontextmenü verdeckt die Kugel nicht an Bildschirmrändern (Fix in v3.0.35)**: Bei der Platzierung werden sowohl das Kugel- als auch das Panel-Fenster umgangen; liegt die Kugel am Bildschirmrand, öffnet sich das Menü bevorzugt auf der Gegenseite; lässt sich keine konfliktfreie Position finden, wird die mit der geringsten Überlappung gewählt, stets innerhalb des sichtbaren Bereichs.',
          ],
        },
      ],
    },
    {
      id: 'guide-characters',
      title: 'Desktop-Charaktere (Desktoptier)',
      kw: ['Desktop-Charakter', 'Desktoptier', 'Charakterfenster', 'Standbild', 'live2d', 'vrm', 'glb', '3d', 'Charakterpaket', 'Charakter importieren', 'Klickdurchsicht sperren', 'Immer-obenauf-Charakter', 'Blase', 'autonomes Verhalten', 'Charakterbühne', 'cubism', 'pet', 'Gespräch binden', 'Interaktionssätze', 'Modellgenerierung', 'ungebunden', 'Schwebefigur', 'Z-Ebene'],
      body: [
        { type: 'p', text: '„Desktop-Charaktere“ setzen einen Charakter auf Ihren Desktop: transparent, immer oben, verschiebbar, mit Atmen / Blinzeln / Leerlaufbewegungen und kleinem Umherwandern. **Erst nach Bindung an ein Gespräch** erzeugt er mit dem KI-Modell passend zur Persona dieses Gesprächs allerlei lustige Sprechblasen-Sätze, die auch im gebundenen Gespräch sichtbar sind; ein Klick springt direkt in dieses Gespräch.' },
        {
          type: 'ul',
          items: [
            '**Standardmäßig auf dem Desktop (seit v3.0.1)**: Die Funktion ist **ab Werk aktiviert** und enthält einen eigens gezeichneten geometrischen Platzhalter-Charakter „Xiaonian“ (kein kommerzieller Charakter, keine Drittanbieter-Inhalte). Nach dem Start sehen Sie ihn auf dem Desktop und können ihn direkt ziehen, anklicken und per Rechtsklick bedienen. Hatten Sie zuvor noch nie einen Charakter hinzugefügt, wird beim Laden ebenfalls „Xiaonian“ ergänzt und das Charakterfenster aktiviert – **ohne jegliche manuelle Aktion**.',
            '**Ein-/Ausschalten (zwei Ebenen)**: Oben im Panel „🐾 Desktoptier-Charaktere“ ist „Auf dem Desktop anzeigen“ der **Hauptschalter** – ihn auszuschalten blendet das gesamte Charakterfenster aus (alle Charaktere gemeinsam); alternativ über Einstellungen → „Fenster & System“ → „Desktop-Charaktere“. Im Panel hat **jeder Charakter ein eigenes „Anzeigen“-Kästchen**, das nur bestimmt, ob dieser eine Charakter auf dem Desktop erscheint, unabhängig vom Hauptschalter. So lassen sich **mehrere Charaktere gleichzeitig auf dem Desktop anzeigen**: Hauptschalter an, und für die gewünschten Charaktere „Anzeigen“ anhaken. Nutzer, die selbst Charaktere hinzugefügt/gelöscht oder den Hauptschalter ausdrücklich ausgeschaltet haben, behalten ihre bestehenden Einstellungen.',
            '**Charakter hinzufügen**: „Platzhalter-Charakter hinzufügen“ erstellt eine eigens gestaltete geometrische Figur (Standardcharakter, kein kommerzieller Charakter); „Charakterpaket importieren / Ordner importieren“ importiert eigene Inhalte.',
            '**Unterstützte Formate**: Statische Standbilder (png / jpg / webp / gif), 3D-Modelle (`.vrm` / `.glb` / `.gltf`), Live2D (Cubism 4 `.model3.json` und Cubism 2 `.model.json`). Sie können zip-Charakterpakete, Modelldateien oder ganze Charakterordner auch **direkt ins Fenster ziehen**; die Einstiegsdatei wird automatisch erkannt und entpackt.',
            '**Natürliche VRM-Haltung / Blickverfolgung / Bewegungsamplitude (v3.0.8)**: Importierte VRM-Modelle werden beim Laden auf die tatsächlichen Armwinkel der Knochen geprüft und automatisch aus dem T-Pose in eine natürliche Stehhaltung mit etwa **15°** abgesenkten Armen gebracht (kompatibel mit A-Pose und VRM0), darüber liegen Atmen, Kopfschütteln, Armschwung und weitere Leerlaufbewegungen; Augen und Kopf folgen der Maus (Charakterfenster nutzt den globalen Cursor, die Charakterbühne die Maus im Hauptfenster). **Die Augenverfolgung ist eine eigenständige Funktion**: Selbst bei einer Bewegungsamplitude von **0 %** und ruhigem Körper folgt der Blick weiterhin. In jeder Charakterkarte gibt es einen **„Bewegungsamplitude“-Regler** (0~100 %, Schritt 5 %, Standard 100 %), der nur die Leerlaufbewegungen von 3D-Modellen beeinflusst, nicht Blinzeln / Lippenbewegung / Ausdrücke; unter „Einstellungen → Themes und Aussehen → Erweiterte Einstellungen → Animationsgruppen → Desktoptier-Feinabstimmung“ gibt es zusätzlich die beiden Unter-Schalter „Leerlaufbewegung“ und „Blickverfolgung der Maus“, die beide der Gruppe „Desktop-Charakter-Animationen“ und der dreistufigen Animationssteuerung unterliegen.',
            '**Live2D-Laufzeitbibliothek**: Cubism Core (`live2dcubismcore.min.js`) und die Cubism-2-Laufzeit (`live2d.min.js`) unterliegen dem Urheberrecht von Live2D Inc. und werden nicht mit Nianyu verteilt. Bitte beziehen Sie sie selbst offiziell und legen Sie sie im „Laufzeitbibliotheken-Verzeichnis“ ab (sowohl im Panel als auch in den Einstellungen gibt es eine Schaltfläche „Ordner öffnen“). Fehlen sie, erscheint unter den Füßen des Charakters der Hinweis „Cubism Core fehlt“, statt eines leeren Bildschirms.',
            '**Gebundenes Gespräch und Interaktionssätze (seit v3.0.1-beta.9)**: Wählen Sie in der Karte ein Gespräch aus, um es zu binden. **Ohne gebundenes Gespräch erzeugt das Desktoptier keinerlei Sätze**: Es erscheinen keine Blasen mit proaktiven / Leerlauf- / Klick- / Zieh-Texten, erhalten bleiben nur Ausdrücke, Bewegungen, Blinzeln und Umherwandern als „stumme“ Darstellung. **Nach der Bindung** greift das Desktoptier auf das KI-Modell zu und erzeugt **gemäß der Persona des Gesprächs** (Charakterkarte, Weltbuch, Gedächtnis und aktuelle Gesprächsstimmung) vielfältige kurze, lustige Sätze statt weniger fester Standardtexte; die Erzeugung nutzt die bestehende „Proaktive Nachrichten“-Kette mit Mindestabstand und Parallelitätsgrenze, sodass das Modell nicht zu häufig aufgerufen wird. **Alle diese Sätze sind im Gespräch sichtbar**: Der Originalsatz wird zugleich als Nachricht „Proaktive Äußerung des Charakters“ ins gebundene Gespräch geschrieben und ist im Nachrichtenverlauf von Haupt- und Minifenster im Wortlaut zu sehen (in der Desktoptier-Blase wird nur für die Anzeige gekürzt, nicht der Originaltext geändert). Ist kein Modell konfiguriert, schlägt der Aufruf fehl oder sind Sie offline, wird **stillschweigend abgestuft**: keine Blase, keine Fehlermeldung, und niemals werden feste Texte als Modellausgabe ausgegeben. Die Desktoptier-Sätze sind eine **eigenständige Funktion auf Grundlage der ausdrücklichen Autorisierung „Gebundenes Gespräch“** und **unabhängig vom Hauptschalter „Proaktive Nachrichten“ / dem Einzelchat-Schalter in den Einstellungen**: Selbst bei ausgeschalteten proaktiven Nachrichten erzeugt das Desktoptier bei gebundenem Gespräch weiterhin Sätze im gedrosselten Rhythmus; soll es völlig still sein, lösen Sie die Bindung oder schalten Sie „Autonomes Verhalten / Blasen“ aus. Klick und Ziehen sindhäufige unmittelbare Rückmeldungen, **lösen keine Modellanfrage aus**, sondern geben nur Ausdruck / Bewegung / Soundeffekt zurück. Nach der Bindung **springt ein Linksklick auf den Charakter** weiterhin zu jenem Gespräch; **ohne Bindung** gibt der Linksklick nur Feedback und springt nicht, das Rechtsklick-Menü bleibt wie gewohnt verfügbar.',
            '**Rechtsklick-Menü**: Klickdurchsicht sperren, Charakter immer oben, Gespräch binden / zum Gespräch zurückkehren, Charakterbühne öffnen, Charaktere verwalten, Charakter ausblenden. Alle Menüfarben nutzen Theme-Variablen und sind über 14 Themes und Milchglas hinweg gemäß WCAG AA auf Lesbarkeit geprüft. „Gespräch binden / zum Gespräch zurückkehren“, „Charakterbühne öffnen“ und „Charaktere verwalten“ wirken sofort: Die Charakterbühne öffnet **direkt die Stage-Vorschau genau dieses Charakters** (drehbar, skalierbar, vorlesbar), nicht bloß die Charakterliste.',
            '**Menü bleibt auch nach Schließen des Hauptfensters nutzbar (Fix in v3.0.2)**: Selbst wenn Sie das Nianyu-Hauptfenster geschlossen haben (in die Taskleiste minimiert oder Fenster geschlossen), rufen die Menüpunkte „Gespräch binden / zum Gespräch zurückkehren“, „Charakterbühne öffnen“ und „Charaktere verwalten“ **das Hauptfenster wieder auf** und springen an die passende Stelle – kein „Klick ohne Wirkung“ mehr. Zuvor wurden Navigationsbefehle nach der Zerstörung des Hauptfensters verworfen; jetzt wird es automatisch neu aufgebaut und der Befehl nachgereicht, und zwar **bereits beim ersten Klick** (ohne zweiten Versuch).',
            '**„Charaktere verwalten“ und „Charakterbühne öffnen“ klar getrennt (Fix in v3.0.2)**: „Charaktere verwalten“ führt zum **Desktoptier-Charakterpanel** (Charakterliste), „Charakterbühne öffnen“ erst zur Stage-Vorschau dieses Charakters. Zuvor schien bei geöffneter Stage-Vorschau ein Klick auf „Charaktere verwalten“ wirkungslos, weil die Stage nicht geschlossen wurde; jetzt wird sie korrekt geschlossen und zur Liste zurückgekehrt.',
            '**Rechtsklick-Menü mit Ein- und Ausblendanimation (neu in v3.0.2)**: Beide Richtungen sind **lineare** Animationen (Standard 0,20 s linear, seit v3.0.3 in der Feinabstimmung einstellbar); beim Schließen wird die Animation zu Ende gespielt, bevor das Menü verschwindet, statt jäh wegzuschnappen. Die Animation unterliegt der zentralen Steuerung „Themes und Aussehen → Animationen“ (bei ausgeschalteten Animationen öffnet und schließt sich das Menü sofort ohne Rückstände).',
            '**Pop-up-Animation der Desktoptier-Blase (angepasst in v3.0.2)**: Die Nachrichtenblase über dem Charakter erscheint mit einer **linearen** Animation (0,18 s linear), gesteuert über den Animationsschalter.',
            '**Neue Nachrichten im gebundenen Gespräch erscheinen live über dem Desktoptier (neu in v3.0.2)**: Nach der Bindung wird der Inhalt **jeder neuen Nachricht** in diesem Gespräch (egal ob KI-Antwort oder Ihre eigene Nachricht) **in Echtzeit in der Blase über dem Desktoptier** angezeigt (bei großer Länge gekürzt), ohne auf eine eigene Äußerung des Tiers zu warten. Dessen eigene proaktive Sätze werden weiterhin nach dem bisherigen Rhythmus separat eingeblendet, ohne Doppelungen. Systemhinweise, Fehlermeldungen und reine Bildnachrichten erzeugen keine Blase.',
            '**Ziehen bis an die Bildschirmränder (Fix in v3.0.1)**: Ziehen Sie den Charakter ganz nach oben oder an die linke/rechte Bildschirmkante, legt sich **die Figur selbst an den Rand** und wird nicht mehr von einer unsichtbaren „Luftwand“ in der Luft gehalten (zuvor war das gesamte transparente Fenster auf den Arbeitsbereich begrenzt, während die Figur unten in der Mitte saß, sodass die obere Bildschirmhälfte unerreichbar war und links Leerraum blieb). Jetzt wird die Grenze anhand der Figur selbst bestimmt, der transparente Bereich darf über den Bildschirm hinausragen und die Figur lässt sich über den gesamten Desktop platzieren. Beim Loslassen bleibt sie stehen, ohne dass die Figur weiter dem Cursor folgt (zusätzlich fängt ein Watchdog Extremfälle ab).',
            '**Charakter ausblenden (Rechtsklick-Menü)**: Entfernt **diesen einen Charakter** vom Desktop und entfernt automatisch sein „Anzeigen“-Kästchen im Panel (Häkchen und Desktop-Zustand bleiben in Echtzeit synchron). Der Charakter wird nicht gelöscht – haken Sie ihn im Panel erneut an, kehrt er sofort zurück. „Charakter ausblenden“ wirkt nur auf den aktuellen Charakter und **lässt den Hauptschalter „Auf dem Desktop anzeigen“ unberührt**, sodass andere angehakte Charaktere sichtbar bleiben; mehrere Charaktere gleichzeitig werden unterstützt.',
            '**Klickdurchsicht sperren**: Nach dem Sperren lässt der Charakter Mausklicks vollständig durch (verdeckt keine Fenster darunter) und lässt sich nur über das Panel oder das Rechtsklick-Menü wieder entsperren – ideal, um den Charakter dauerhaft in einer Bildschirmecke zu platzieren.',
            '**Immer-obenauf-Charakter (seit v3.0.1-beta.9)**: Ist das Desktoptier immer oben, liegt es stets **unter der Schwebefigur, aber über dem Minifenster / normalen Fenstern**. Unter macOS staffelt Electron die Ebenen als „Schwebefigur `screen-saver` > Desktoptier `pop-up-menu` > Minifenster `floating`“; **unter Windows nimmt Electron level nicht an der Z-Reihenfolge teil** (alle Always-on-Top-Fenster gehören zur selben topmost-Band, die Reihenfolge ergibt sich aus Erstellungsreihenfolge / Fokus), daher hebt Nianyu die drei Fenster der Schwebefigur zusätzlich per `moveTop()` explizit an die Spitze derselben Ebene und bekräftigt dies bei Erstellung / Ebenenschalter / Rückruf sowie als seltene Absicherung etwa jede Sekunde (auch für den dynamischen Fall „Klick auf das Desktoptier hebt den Fokus“), ohne Fokus zu stehlen oder das Ziehen der Kugel / den Einzelcursor zu beeinträchtigen. Zuvor lagen beide auf höchster Ebene und das Desktoptier konnte die Schwebefigur verdecken; jetzt bleibt die Reihenfolge auch bei Schalterwechsel, erneutem Aktivieren / Rückruf aus der Taskleiste und Neuaufbau der Schwebefigur korrekt. **Fix in v3.0.1**: Die Ebene wird unmittelbar beim Aufklappen / Wiederholen der Öffnungsanimation der Schwebefigur erneut bekräftigt, sodass das Panel während der gesamten Animation über dem Desktoptier bleibt und nicht „erst nach dem Aufklappen nach oben springt“. Nach dem Ausschalten von Immer-obenauf kehrt das Desktoptier in die normale Fensterebene zurück. **Diese Z-Reihenfolgen-Absicherung wurde nicht per GUI auf echter Hardware geprüft; bitte unter Windows verifizieren.**',
            '**Charakterbühne**: Über „Charakterbühne“ in der Karte öffnet sich eine Vorschau, die sich per Ziehen drehen und per Mausrad skalieren lässt; „Etwas sagen“ liest mit der aktuellen TTS-Konfiguration vor und steuert die Lippenbewegung (3D über den Ausdruck `aa`, Live2D über `ParamMouthOpenY`).',
            '**Regler für die Modellgröße auf der Bühne (neu in v3.0.2, Fix in v3.0.4)**: Die Charakterbühne bietet einen **„Modellgröße“-Regler** zur stufenlosen Anpassung per Maus (Bereich 0,6~5,0 – in v3.0.10 von 2,0 auf 500 % erweitert –, Schritt 0,05, seit v3.0.3 vollständig identisch zum Mausrad auf dem Desktop), mit aktueller Prozentanzeige rechts; er teilt sich Bereich und Schritt mit der Mausrad-Skalierung, beide Methoden sind jederzeit mischbar. **Fix in v3.0.4**: Zuvor verschwand das Bühnenfenster beim Ziehen dieses Reglers plötzlich (die Skalierungsübertragung löste eine Snapshot-Aktualisierung aus und lief versehentlich in den Schließzweig); jetzt lässt sich beliebig einstellen, ohne dass das Fenster schließt.',
            '**Skalieren mit dem Mausrad (neu in v3.0.1-beta.2, Fix in v3.0.2)**: Bewegen Sie den Mauszeiger über **den Charakter selbst** und scrollen Sie nach oben zum Vergrößern, nach unten zum Verkleinern (Bereich 0,6~5,0 – in v3.0.10 von 2,0 auf 500 % erweitert –, Schritt 0,05); die Größe wird gemerkt und bleibt nach einem Neustart erhalten. Voraussetzung ist das Überfahren **der Figur**, über der Blase oder einer freien Stelle wird nicht skaliert. **Fix in v3.0.2**: Zuvor wurde der Skalierungswert zwar gespeichert, **die Darstellung änderte sich aber optisch nicht** – die Variable lag auf einem inneren Container, während die eigentliche Transformierung im äußeren stattfand, der stets den Standardwert las. Jetzt sitzt die Variable auf der tatsächlich wirksamen Ebene, **das Mausrad-Skalieren ist nun sichtbar**.',
            '**Fenster passt sich der Figur an, Vergrößern springt nicht mehr (Architektur-Umbau in v3.0.12, Zittern endgültig behoben in v3.0.14)**: Die Figur wird **1:1 in ihrer tatsächlichen Größe gerendert**, **das Rechtsklick-Menü erscheint rechts vom Rechtsklick-Cursor und vertikal auf Cursorhöhe zentriert** (an Rändern automatisch gespiegelt, wandert nicht mit der Skalierung), und die Blase wandert mit der Charakterhöhe nach oben (überlappt nicht mehr mit der vergrößerten Figur). **Seit v3.0.14 erhält das Fenster bei der Erstellung einmalig die maximale Größe (ca. 1100×1332) und ändert Größe und Position danach nie wieder** – die Skalierung verändert nur die Rendergröße der Figur, der Fußpunkt ist durch `bottom:10px` nativ fixiert, sodass beim Scrollen **null Fenstersprünge, null Flackern, null Zucken** auftreten; das alte „Fenster pro Stufe ändern“ und die „zwei großen Sprünge am Anfang/Ende der Geste“ in v3.0.13 wurden vollständig entfernt. Die Position des Rechtsklick-Menüs wird im Moment des Rechtsklicks anhand des Cursors festgelegt, **bleibt rechts vom Cursor und spiegelt an Rändern automatisch**, ohne bei Skalierung umherzuwandern oder auf die andere Bildschirmseite zu fliegen. **Erst 180 ms nach Ende der Bewegung wird gespeichert.** Bestehende Positions- und Größeneinstellungen erfordern keine Migration.',
            {
              text: '**Einstellbare Häufigkeit des proaktiven Sprechens (neu in v3.0.3, erweitert in v3.0.5)**: In der Spalte „Proaktives Sprechen“ der Charakterkarte gibt es drei Eingabewege – **Schieberegler + Zahlenfeld + Zeiteinheit**, Sie können beliebig kombinieren.',
              sub: [
                '**Einheit**: Minuten / Stunden / Tage (keine Sekundenstufe). Minutenstufe 0~60 Sätze/Min., Stundenstufe 0~3600 Sätze/Std., Tagesstufe 0~86400 Sätze/Tag. **Seit v3.0.5 wird die Einheit pro Charakter gemerkt** – wählen Sie „Tag“, bleibt es nach dem Schließen und erneuten Öffnen des Panels oder einem Neustart bei „Tag“ und fällt nicht auf „Minuten“ zurück.',
                '**Zahlenfeld (neu in v3.0.5)**: Für exakte Werte direkt eintippen; Fokusverlust oder Enter wendet den Wert an. Ein leeres Feld **setzt die Häufigkeit nicht auf 0** (das würde proaktives Sprechen heimlich abschalten), sondern fällt auf den vorherigen Wert zurück; Werte außerhalb des Bereichs werden automatisch auf das Maximum der aktuellen Einheit begrenzt.',
                '**Zwei-Wege-Synchronisierung**: Ziehen am Regler aktualisiert das Zahlenfeld, Tippen einer Zahl bewegt den Regler; beim Einheitenwechsel wird der Wert automatisch umgerechnet (z. B. 2 Sätze/Min. = 120 Sätze/Std.).',
                '0 = überhaupt nicht proaktiv sprechen (es wird kein Timer erzeugt). Der Reglerwert **ist die tatsächliche Zielrate** und wird nicht durch ein festes Intervall heimlich gedrosselt. Über 20 Sätze/Min. wechselt die Anzeige in eine Warnfarbe und gibt einen Hinweis zu Modellkosten.',
                'Ergibt sich in einer Einheit weniger als 1 Satz (z. B. 1 Satz/Tag bei gewählter „Minuten“-Stufe), wird ausdrücklich „**Weniger als 1 Satz/Minute**“ angezeigt, statt der irreführenden Angabe „0 Sätze/Minute“.',
              ],
            },
            '**Rechtsklick-Menü sichtbar animiert und fein einstellbar (v3.0.3, Fix in v3.0.5 für wirkungslose Animation)**: Standarddauer von 0,14 s auf **0,20 s** erhöht, Amplitude vergrößert (`scale 0,96→1` + Verschiebung). **Fix in v3.0.5 (drittes Nutzerfeedback, renderingseitig bestätigt)**: Ursache war `prefers-reduced-motion`, wenn in den Systemeinstellungen „Visuelle Effekte → Animationseffekte“ ausgeschaltet war – v3.0.4 senkte die Dauer auf 0,01 ms, was visuell weiterhin keiner Animation entsprach. Menü und Blase wurden nun **vollständig aus dieser Media Query herausgenommen** (nur die Endlosschleifen-Animationen Atmen / Umherwandern bleiben abgeschaltet), sodass die lineare Ein- und Ausblendung auch bei aktiviertem „Bewegung reduzieren“ sichtbar ist; beim Klick auf einen Menüpunkt wird **zuerst die Ausblendanimation beendet und dann die Aktion ausgeführt**. Unter „Einstellungen → Themes und Aussehen → Erweiterte Einstellungen → Animationsgruppen → Desktoptier-Feinabstimmung“ lassen sich Menüdauer, Blasendauer, Grundverweildauer der Blase (Standard 3 s) / Zuwachs je 20 Zeichen (Standard 1 s) / Maximum (Standard 10 s) über insgesamt 5 Regler einstellen, nur in der Stufe „Benutzerdefiniert“ sichtbar; bei ausgeschalteter Gruppe „Desktop-Charakter-Animationen“ ist dieser Block ausgegraut und erklärt.',
            '**Blase mit Ausblendanimation, Dauer nach Zeichenzahl (v3.0.3, Animation in v3.0.5 bestätigt sichtbar)**: Die Desktoptier-Blase hat jetzt **Einblenden + Verweilen + Zusammenziehen** mit Animation (linear). Die Verweildauer richtet sich nach der Zeichenzahl des angezeigten Textes: bis 20 Zeichen 3 Sekunden, je weitere 20 Zeichen +1 Sekunde, höchstens 10 Sekunden (alle drei Werte einstellbar). Neue Nachrichten unterbrechen die alte Blase und starten die Animation neu; lange Texte werden nach Codepoints gekürzt, sodass Emojis nicht halbiert werden.',
            '**Zwei-Wege-Synchronisierung der Bühnen-Skalierung, kein Verpixern beim Vergrößern (v3.0.3; Neuschreibung als Einzelkanal in v3.0.12)**: Ziehen Sie auf der Charakterbühne den „Modellgröße“-Regler oder skalieren Sie mit dem Mausrad, ändert sich der Charakter auf dem Desktop **synchron** (seit v3.0.12 **einmalige Synchronisierung nach Loslassen / Bestätigung** – während des Ziehens folgt das Desktoptier nicht live, ein notwendiger Preis zur Beseitigung des Doppelkanal-Flackerns); umgekehrt aktualisiert Mausrad-Skalieren auf dem Desktop den Bühnen-Regler. Die Bühne verpixert beim Vergrößern nicht mehr – das Rendering wird auf die Endgröße neu abgetastet (3D / Live2D-Renderauflösung steigt mit der Skalierung) und nutzt dieselbe scharfe Pipeline wie das Desktoptier. Der Skalierungsbereich ist einheitlich **0,6~5,0** (in v3.0.10 von 2,0 auf 500 % erweitert). **Zusätzlich in v3.0.12 behoben**: Nach dem Vergrößern auf der Bühne waren oben/links abgeschnitten und nicht erreichbar – der Scroll-Container ist jetzt sicher zentriert, auch bei 5× lassen sich die Ränder erreichen, beim Ziehen flackert nichts. **Zusätzlich in v3.0.13 behoben**: Nach dem Vergrößern lassen sich beim Drehen auch Kopf und Füße vollständig anscrollen, das Modell zeichnet nicht über die Bühnengrenze hinaus.',
            '**Herkunft der Inhalte**: Bitte importieren Sie ausschließlich Modelle, für die Sie eine Lizenz oder kommerzielle Nutzungsrechte besitzen. Nianyu enthält keine Drittanbieter-Charaktere, -Texturen oder -Audiodateien; importierte Inhalte werden nur lokal gerendert und nicht hochgeladen.',
          ],
        },
      ],
    },
    {
      id: 'guide-sidebar',
      title: 'Einrücken der Chat-Seitenleiste',
      kw: ['Seitenleiste', 'eindrücken', 'einklappen', 'wiederherstellen', 'Vollbild-Chat'],
      body: [
        { type: 'p', text: 'Die Schaltfläche „«“ im Kopf der Chat-Liste klappt die Gesprächsliste ein, sodass der Chat-Bereich die ganze Seite einnimmt.' },
        {
          type: 'ul',
          items: [
            'Danach erscheint unten in der linken Navigations-Symbolspalte (unter dem Einstellungs-Symbol) die Schaltfläche „›“ zum Wiederherstellen.',
          ],
        },
      ],
    },
    {
      id: 'guide-launch',
      title: 'Automatischer Start beim Systemstart',
      kw: ['Systemstart', 'Autostart', 'starten', 'launch', 'boot'],
      body: [
        { type: 'p', text: 'Der Schalter „Beim Systemstart automatisch starten“ unter „Einstellungen → Allgemein“ (standardmäßig aktiviert).' },
        {
          type: 'ul',
          items: [
            'Startet Nianyu automatisch nach der Systemanmeldung; nach dem Ausschalten muss es manuell gestartet werden.',
          ],
        },
      ],
    },
    {
      id: 'guide-stats',
      title: 'Statistikansicht',
      kw: ['Statistik', 'token', 'Verbrauch', 'stats', 'Beziehungswert', 'Tortendiagramm', 'Lieblingscharakter', 'Zuneigung', 'Begleitung', 'Schätzung', 'fehlend', 'archiviert', 'Quelle', 'Beziehungsstufe', 'Gruppen-Tagebuch'],
      body: [
        { type: 'p', text: '„📊 Statistik“ links fasst den Token-Verbrauch und Charakter-Statistiken zusammen. Die vier Ansichten Global / Person / Modell / Pro Nachricht werden aus demselben Token-Buch abgeleitet und sind daher konsistent.' },
        {
          type: 'ul',
          items: [
            'Charakter-Bereich: Beziehungswert + Label der Beziehungskategorie. Der Beziehungswert (0~1000, je 100 Punkte eine Stufe) geht als „langfristige Beziehungsstufe“ in den Chat-Prompt ein und steht neben der aktuellen Zuneigung und Stimmung gleichberechtigt und unabhängig, ohne sich gegenseitig zu überschreiben; bei Beziehungswert 100 ist der Fortschrittsbalken des Popups voll und es steigt auf Lv.2.',
            '**Kontextbegrenzung für Gruppen-Tagebücher (v3.0.40)**: In Gruppenchats werden je nach sichtbarem Charakter höchstens 8 / 1600 Zeichen an Tagebucheinträgen und Zusammenfassungen injiziert, maximal 2 pro Eintrag, stabil nach Datum absteigend sortiert; Einzelchats bleiben von der bedarfsgesteuerten Abrufung unberührt.',
            'Rangliste der Chat-Modellaufrufe: Nach kumulierten Tokens pro Modell sortiert, **über alle Modelle und archivierten Verläufe hinweg** (die Zuordnung bleibt auch nach Deaktivieren oder Löschen eines Modells erhalten; interne Aufrufe zählen zur tatsächlichen Aufrufmenge).',
            '**Quellen-Aufschlüsselung (v3.0.38)**: Die Statistikseite zeigt Anteile in fünf Klassen – real (api) / Gateway-Gesamt (gateway_total) / geschätzt (estimated) / fehlend (missing) / historisch (legacy) – und führt zusätzlich zwei getrennte Töpfe „Nicht zugeordnet (interne Aufrufe, im kumulierten Gesamt-Token enthalten)“ und „Archiviert (nicht in der aktuellen Statistik berücksichtigt)“.',
            '**Quellenkennzeichnung pro Nachricht**: Hinter den Tokens jeder Nachricht steht die Quelle – real direkt, geschätzt `~N (geschätzt)`, fehlend `—`, historisch `(Historisch)`; identisch im Haupt- und Minifenster.',
            '**Löschregeln**: Beim Löschen eines Chats werden die Buchungen ins Archiv überführt, die Modellaufruf-Historie bleibt erhalten (inkl. archivierter), die kumulierten Gesamt-Tokens sowie die Personen-/Charakter-Statistiken verringern sich; Backup-Exporte enthalten die Token-Einträge, sodass sich die Statistik nach dem Import wiederherstellen lässt.',
          ],
        },
        { type: 'h', text: 'Token-Tortendiagramm und Ihr Lieblingscharakter' },
        {
          type: 'ul',
          items: [
            '**Token-Tortendiagramm**: Zeigt den Token-Anteil pro Charakter, Werte unter 10 % werden in „Sonstige“ zusammengefasst; ein Klick auf das Diagramm öffnet die vollständige Liste; die Farben folgen dem Theme. Beim Öffnen der Statistik wird es einmalig eingeblendet und nur bei tatsächlicher Token-Änderung (nach einem Chat) erneut abgespielt.',
            '**Ihr Lieblingscharakter**: Die Karte mit der größten visuellen Gewichtung ganz oben in der Statistik; zeigt Name, Avatar, Begleitungsdauer, Geschlecht, Tokens und persönliche Signatur. Ein Klick auf ✎ oben rechts öffnet die Bearbeitung für Beruf / Charakter / Hobbys / Nationalität / Ausbildung / Lieblingsgericht (je ≤60 Zeichen), Geschlecht (männlich / weiblich / keine Angabe) und Signatur (mehrzeilig ≤120 Zeichen); erst „Speichern“ übernimmt die Werte, ein Charakterwechsel leert die Felder. Ohne Einstellung erscheint ein großes Pluszeichen, über das sich direkt eine Person auswählen lässt. Die Auswahl zeigt fünf Personen pro Bildschirm, weitere lassen sich per Mausrad oder Ziehen des Scrollbalkens rechts erreichen.',
            '**Rangliste Zuneigung / Begleitungsdauer**: Bei gleicher Zuneigung hat längere Begleitung Vorrang, bei Gleichstand die alphabetische Reihenfolge; das Hauptfenster zeigt die ersten fünf, ein Klick öffnet die vollständige Liste.',
          ],
        },
      ],
    },
    {
      id: 'guide-search',
      title: 'Einstellungssuche und Navigation auf Unterseiten',
      kw: ['Suche', 'Finden', 'Einstellungen', 'search', 'Unterseite', 'Zurück'],
      body: [
        { type: 'p', text: 'Das Suchfeld oben in den Einstellungen deckt alle Einstellungspunkte ab (einschließlich der Einträge auf der Unterseite „Modellverwaltung“).' },
        {
          type: 'ul',
          items: [
            'Die Treffer werden nach Relevanz sortiert und hervorgehoben; Klick oder Enter wechselt automatisch zur passenden Unterseite und scrollt zur hervorgehobenen Position.',
            '**Letzte Suchen (Fix in v3.0.35)**: Bei Fokus und leerem Feld werden die letzten 5 Suchbegriffe angezeigt; ein Klick übernimmt den Begriff in das Suchfeld, das Kandidatenpanel bleibt stabil sichtbar und Enter springt dorthin, ohne „aufzuklappen und wieder einzuklappen“. Die eigentliche Ursache war, dass `mousedown` auf einem Verlaufseintrag an das gerade montierte Kandidatenpanel weitergeleitet wurde und dessen Outside-Click-Schließen auslöste; jetzt wird die Ereignisausbreitung gestoppt, die bestehende 150-ms-Abwehr mit abbrechbarem Fokusverlust bleibt erhalten.',
            'Die Zurück-Schaltfläche der Unterseiten Schriftart / Charakterkarten / Modellverwaltung steht fest rechts neben dem Seitennamen; ein erneuter Klick auf das „Einstellungen“-Symbol links kehrt direkt zur Einstellungs-Hauptseite zurück.',
          ],
        },
      ],
    },
    {
      id: 'guide-model-compat',
      title: 'Kompatibilität von Desktop-Charaktermodellen (VRM / GLB / Live2D)',
      kw: ['vrm', 'glb', 'gltf', 'Modell', '3d', 'live2d', 'cubism', 'Standbild', 'svg', 'Archiv', 'zip', 'chinesische Dateinamen', 'japanisch', 'unscharf', 'bewegt sich nicht', 'blinzeln', 'atmen'],
      body: [
        { type: 'p', text: 'Seit v3.0.6 wurde die Kompatibilität von Desktop-Charakteren mit gängigen Modellpaketen systematisch verbessert.' },
        {
          type: 'ul',
          items: [
            '**VRM-Modelle bewegen sich**: Importierte VRM-Charaktere zeigen auf dem Desktop **deutliches Atmen (Einatmen mit Brusthebung), Kopfbewegungen und Nicken, natürliches Armschwingen, leichte Gewichtsverlagerung sowie natürliches Blinzeln** (v3.0.7 verstärkt: in v3.0.6 war die Amplitude so gering, dass nur Blinzeln blieb) – ohne mitgelieferte Animation und nicht als festes Bild. Ausdrücke und Lippenbewegungen werden anhand der tatsächlich vom Modell unterstützten Ausdrucksnamen zugeordnet, einschließlich nicht standardisierter Bezeichnungen wie „Blink / Joy / Angry“ in älteren VRM0-Modellen.',
            '**Auf dem Desktop nicht mehr unscharf (v3.0.6; seit v3.0.12 1:1-Rendering)**: Ältere Versionen renderten mit ≥1,5×-Oversampling; seit v3.0.12 wird die Figur in einem 1:1-Layoutkasten gezeichnet und das Fenster physisch vergrößert, der Renderauflösungsfaktor bleibt konstant 1 (pr=dpr, also 1:1 zum Bildschirm), sodass bei keiner Skalierungsstufe der Framebuffer neu zugewiesen wird – scharf und ohne Flackern.',
            '**Formate und Kodierung**: VRM 0.x/1.0, GLB/GLTF, Live2D Cubism 4/2 sowie Standbilder in PNG/JPG/WebP/GIF/APNG/AVIF/SVG; chinesische (GBK) und japanische (Shift_JIS/CP932) Dateinamen in zip-Archiven werden korrekt erkannt, ohne dass Texturen verloren gehen. Auch das direkte Hineinziehen einer einzelnen `.model3.json`-, `.model.json`- oder Bilddatei wird korrekt importiert. GLB mit mehreren Animationen wählt automatisch die Leerlauf-/Schleifen-Sequenz; **seit v3.0.34 lässt sich `idleClip` optional angeben**, um die Leerlauf-Sequenz exakt zu bestimmen, wobei bei fehlendem Treffer der bisherige Fallback greift.',
            '**Fähigkeitskennzeichnung und Kompatibilitätserweiterung (v3.0.34 / v3.0.36)**: Das Charakterpanel kennzeichnet anhand der Einstiegs-Endung – GIF / APNG „Schleifenwiedergabe, keine Pause und keine Framesteuerung“, SVG „Skripte deaktiviert, meist statisch“. Seit v3.0.36 werden Bildfolgen, FBX / OBJ / DAE / USDZ, GLB-Multi-Animation-Zustandsmaschinen, aktive Live2D-Motions, VRM-eigene Clips sowie eine standardmäßig deaktivierte autorisierte Skript-Sandbox unterstützt (siehe Abschnitt 65).',
            '**Weiterhin nicht unterstützt**: FBX / OBJ / DAE / BLEND / USDZ (mit ausdrücklichem Hinweis, ohne Absturz oder leeren Bildschirm); Live2D erfordert selbst bereitgestelltes Cubism Core/runtime; Obergrenze 800 MB pro Paket, höchstens 8 Verzeichnisebenen werden durchsucht.',
          ],
        },
      ],
    },
    {
      id: 'guide-about',
      title: 'Über Nianyu (Slogan / Version / GitHub)',
      kw: ['Über', 'Nianyu', 'Version', 'Autor', 'Qianfang', 'github', 'Slogan', 'Alles lässt sich besprechen', 'Gefühle finden ihr Echo'],
      body: [
        { type: 'p', text: 'Zu erreichen über „Hilfe → Über Nianyu“ oder am unteren Ende der Einstellungsseite. Nach der Neugestaltung in v3.0.4 bleibt als Text nur **„Alles lässt sich besprechen; Gefühle finden ihr Echo“** – die alte längere Selbstvorstellung wurde entfernt; **v3.0.5** hat Rahmen und Hintergrundfarbe um den Slogan sowie den Schlusspunkt entfernt.' },
        {
          type: 'ul',
          items: [
            'Die Seite zeigt als Hauptmotiv das Marken-Logo + eine atmende Akzentlinie + die Slogan-Karte, darunter den Autor **Qianfang** und das aktuelle **Versionsabzeichen**.',
            'Eine **GitHub-Schaltfläche** öffnet direkt die Projektseite https://github.com/qufang888/Nianyu-Chat (bei fehlgeschlagenem externem Link stillschweigend abgestuft, ohne das Dialogfenster zu beeinträchtigen).',
            'Sämtliche Farben nutzen Theme-Variablen und bleiben in allen 14 Themes lesbar; die Animation der Akzentlinie wird vom Animationsschalter in den Einstellungen gesteuert und bei Systemeinstellung „Bewegung reduzieren“ automatisch auf statisch abgestuft.',
            '**Fix in v3.0.5**: Der „Über“-Dialog liegt als Vollbild-Maske über der Oberfläche; zuvor bewirkte ein Klick auf „Gespräch binden / Charakterbühne öffnen / Charaktere verwalten“ im Desktoptier-Rechtsklick-Menü „keine Reaktion“ (die Maske blockierte die Oberfläche); jetzt schließen diese drei Aktionen den „Über“-Dialog automatisch und springen ordnungsgemäß.',
          ],
        },
      ],
    },
    {
      id: 'guide-update',
      title: 'Software-Updates (automatische Prüfung / Installationspaket herunterladen)',
      kw: ['Update', 'Upgrade', 'Version', 'nach Updates suchen', 'automatisches Update', 'Update herunterladen', 'github', 'update', 'upgrade', 'version', 'release'],
      body: [
        { type: 'p', text: 'Nianyu prüft automatisch auf neue Versionen und kann Installationspakete direkt von GitHub herunterladen.' },
        {
          type: 'ul',
          items: [
            'Automatische Prüfung: etwa 8 Sekunden nach dem Start einmalig (in den Einstellungen abschaltbar), danach alle 6 Stunden; es wird nur die Versionsnummer auf GitHub gelesen, keine lokalen Daten hochgeladen.',
            'Hinweis: Bei einer neuen Version erscheint oben im Chat eine Informationsleiste (Versionsnummer + Herunterladen / Release-Seite öffnen / × diese Version ignorieren); × ignoriert nur diese Version, bei der nächsten wird erneut gewarnt. Seit v2.3.48 erscheint zusätzlich ein Update-Dialog im Hauptfenster (pro Version nur einmal; manuelle Prüfung öffnet ihn nicht), und die Hinweise lassen sich in den Einstellungen dauerhaft abschalten (sowohl Dialog als auch Leiste entfallen, manuelle Prüfung bleibt unberührt).',
            'Download: Das Installationspaket wird gestreamt in den Systemordner „Downloads“ geladen (zuerst eine temporäre `.part`-Datei, danach Umbenennung), mit Prozentanzeige und bereits empfangener Größe; mit „Nach Update automatisch herunterladen“ beginnt der Download automatisch.',
            'Installation: Nach Abschluss lässt sich „Ordner öffnen“ oder „Jetzt installieren und beenden“ wählen (ruft den System-Installer auf und beendet Nianyu automatisch, um Dateisperren zu vermeiden).',
            'Pfad in den Einstellungen: Einstellungen → Allgemein → „Software-Updates“; enthält die aktuelle Version, die Prüfschaltfläche, Download-/Installations-Einstiege sowie drei Schalter: „Beim Start automatisch nach Updates suchen“ (Standard an), „Nach Update automatisch herunterladen“ (Standard aus) und „Update-Hinweise deaktivieren“ (Standard aus).',
          ],
        },
      ],
    },
    {
      id: 'guide-backup',
      title: 'Datensicherung und Wiederherstellung',
      kw: ['Backup', 'Wiederherstellen', 'Daten', 'backup', 'Zurücksetzen', 'Pfad', 'Protokoll'],
      body: [
        { type: 'p', text: 'Nianyu-Daten werden lokal gespeichert und können manuell gesichert und wiederhergestellt werden.' },
        {
          type: 'ul',
          items: [
            '**Neues Backup-System in v3.0.67**: Oben in Einstellungen → Datensicherung & Wiederherstellung bietet „Format neuer Backups“ zwei Optionen — (1) **Portables Backup (Standard, empfohlen)**: mit dem eingebauten Schlüssel verschlüsselt (pro Archiv ein eigener Schlüssel aus zufälligem Salt); auf PC A erstellt, auf PC B kopiert und in das Nianyu-Fenster gezogen (oder im Einrichtungsassistenten / in den Einstellungen „Backup importieren“) – einmal bestätigen und fertig, **ohne Passphrase oder Schlüsseldatei**; (2) **Sicheres Backup (Passphrase)**: erzeugt eine einmalige 24-stellige Passphrase, die nur einmal angezeigt wird; die Wiederherstellung auf einem anderen PC verlangt sie. Beide sind vollständige AES-256-GCM-Chiffrate, die gewöhnliche Werkzeuge nicht öffnen können. Die Grenze des portablen Backups: Wer Nianyu installiert hat und die Datei besitzt, kann es wiederherstellen – für Schutz dagegen das sichere Backup wählen. Einstellungen und Einrichtungsassistent bieten „In portabel umwandeln“ und „In sicher umwandeln“ – altes Klartext-ZIP, sicheres v2 und portables v3 lassen sich **frei ineinander umwandeln** (neue Datei, Quelle bleibt unverändert; altes ZIP auch direkt wiederherstellbar; v2→v3 fragt die Quell-Passphrase ab, v3→v2 zeigt eine neue Passphrase).',
            'Unter „Sicherung“ in den Einstellungen lassen sich Backups erstellen / wiederherstellen oder Archive exportieren; ein benutzerdefiniertes Datenverzeichnis und ein Standard-Backup-Verzeichnis werden unterstützt.',
            'Seit v3.0.19 entstehen v2-portable Backups: Die Software erzeugt ein 24-stelliges Einmal-Passwort, das nach erfolgreichem Erstellen nur einmal in einem eigens gezeichneten Dialog angezeigt und kopiert werden kann; nach dem Schließen ist es nicht mehr abrufbar und kann bei Verlust nicht wiederhergestellt werden. Der aus dem Passwort abgeleitete Schlüssel kapselt nur den Hauptschlüssel; `nianyu-master.key` liegt niemals unverschlüsselt im Paket, für den Rechnerwechsel genügt das Passwort.',
            'v2-Backups sind ein vollständiger Zustand: das gesamte Datenverzeichnis (Charaktere, Gespräche & Chatverläufe, Nachrichtenbilder/-videos, Gedächtnis, Momente, Tagebuch & Eintragszusammenfassungen, Story-Knoten, alle Einstellungen und Modell-Schlüssel) + userData/skills.json und Skill-Verzeichnis + proactive-nhpp.json + custom-sounds/ + character-runtime/; im Container getrennt nach data/ und userdata/.',
            'Maschinenlokale Konfigurationen path-config.json, custom-data-path.txt, nianyu-master.key, tts-cache und .nyenc.tmp werden nicht mitgepackt und nicht überschrieben; nach einem Rechnerwechsel verwaltet die neue Maschine sie selbst.',
            'Wiederherstellung: Datei in der Einstellungsseite auswählen oder eine `.NY`-Datei direkt ins Hauptfenster / Begleiter-Minifenster ziehen (andere Dateitypen laufen weiterhin über den Schnellimport). v2 liest zunächst ohne Passwort die Version, bei zu neuer Version folgt eine eigens gezeichnete Bestätigung, dann wird mit dem Einmal-Passwort vollständig wiederhergestellt und neu gestartet; falsches Passwort oder manipuliertes Paket führt nur zu einer Fehlermeldung an Ort und Stelle, ohne Datenänderung und ohne Neustart.',
            'v1-.NY (v3.0.18 und älter) wird auf demselben Rechner mit dem lokalen Schlüssel nach dem alten Verfahren wiederhergestellt, geräteübergreifend ist weiterhin `nianyu-master.key` zu kopieren; alte Klartext-ZIPs lassen sich direkt wiederherstellen, das Konverter-Ergebnis bleibt v1 und benötigt für den Rechnerwechsel ebenfalls den Schlüssel. Nur v2 garantiert vollständige Übereinstimmung.',
            'Der Backup-Dateiname enthält die Softwareversion bei der Erstellung: NianyuBackup_v3.0.19_20261125_163045_123ab9c.ny; ältere Klartext-.zip lassen sich zudem über „Alte ZIP konvertieren“ in eine `_converted.ny` im selben Ordner umwandeln, das Original-ZIP bleibt unverändert.',
            'Beim Wiederherstellen eines Backups einer neueren Softwareversion erscheint zuerst der Hinweis „Möglicherweise inkompatibel“ mit dem Rat, zuerst die Software zu aktualisieren; erst nach Bestätigung wird fortgefahren (alte Backups ohne Versionsliste zeigen keinen Hinweis).',
            '„Einstellungen zurücksetzen“ löscht nur die Konfiguration; „Alle Daten löschen“ entfernt sämtliche lokalen Daten – bitte mit Vorsicht verwenden.',
            'Das Fehlerprotokoll lässt sich in den Einstellungen einsehen und exportieren; die Fehleranzeige bei Modellproblemen nennt je nach Sprache Ursache und Lösung.',
            '**Export einzelner Datenkategorien (neu in v3.0.1-beta.2)**: Charakterkarten / Weltbücher / Regeln / Gedächtnis / Chatverläufe lassen sich in ihren jeweiligen Ansichten einzeln als SillyTavern-kompatibles JSON exportieren – im Charakter-Editor, Weltbuch-Editor, Regel-Editor (einzeln) und auf der Bibliotheksseite „Regeln“ (alle), im Gedächtnis-Panel sowie im „⋯“-Menü des Chat-Fensters, um Daten zu Drittanbieter-Software mitzunehmen oder lokal zu archivieren.',
          ],
        },
      ],
    },
    {
      id: 'guide-stories',
      title: 'Story-Knoten-Seitenleiste (Position im ersten Frame / am Symbol verankert)',
      kw: ['Story-Knoten', 'Handlungslinie', 'Seitenleiste', 'Trennlinie', 'erster Frame', 'Springen', 'Aufklappen', 'Symbolanker', 'Positionsgedächtnis', 'stories', 'Ziehen', 'Animation'],
      body: [
        { type: 'p', text: 'Nach Aktivieren von „Handlungslinie“ unter „Weitere Aktionen“ im Chat erscheint links das Symbol „Story-Knoten“; per Rechtsklick auf eine Nachricht lässt sie sich „Als Story-Knoten markieren“, und Überfahren des Symbols klappt die Seitenleiste mit allen Knoten auf (ein Klick springt zur jeweiligen Nachricht).' },
        {
          type: 'ul',
          items: [
            '**Im ersten Frame unterhalb der Trennlinie (v3.0.1-beta.11)**: Bei Kaltstart, Programmstart, Chat-Wechsel und Öffnen des Minifensters liegt das Symbol **bereits im ersten Frame stets unterhalb der Trennlinie** (zwischen Chat-Leiste und dem oberen Bereich für proaktive Nachrichten / Beziehungswert sowie der TTS-Leiste); es erscheint weder mitten auf der Trennlinie noch springt es bei Mausbewegung oder Klick nach unten. Zuvor wurde die Seitenleiste abhängig von einem asynchronen Ergebnis gerendert und die Grenze im ersten Frame nicht geklemmt, sodass das Symbol zunächst auf der Trennlinie gezeichnet wurde und erst nach Interaktion an die richtige Stelle sprang.',
            '**Aufklappen ab dem Symbol (v3.0.1-beta.11)**: Das Panel im selben Stil wie die Anfrage-Warteschlange klappt **verankert am Story-Knoten-Symbol** mit leichter Skalierung + Einblendung auf (`transform-origin` am Symbol, `scale(0,92) → 1` + `opacity 0 → 1`), nicht mehr mit großer Verschiebung von hinten. Der Skalierungspunkt liegt auf der Symbolseite, beim Zuklappen zieht es sich dorthin zusammen und blendet aus, **ohne mitten am Symbol zu kleben**; die Scale-Amplitude ist gering, kein „erst klein, dann groß“.',
            '**Positionsgedächtnis**: Die durch Ziehen des Schalters nach oben/unten angepasste vertikale Position wird gespeichert (`storiesDockTop`) und beim Chat-Wechsel / Öffnen eines neuen Chats nicht zurückgesetzt; **die gemerkte Position wirkt bereits im ersten Frame** (Haupt- und Minifenster lesen konsistent aus den Einstellungen), die frühere asynchrone Nachbefüllung nach dem Rendern entfällt, sodass im Normalstart keine zweite Positionsänderung auftritt; nur im Extremfall, dass die Einstellungen später geladen werden als die Seitenleiste bereit ist, erfolgt vor dem Paint eine einmalige Korrektur zwischen zwei zulässigen Positionen (beide unterhalb der Trennlinie), die Endposition ist stets korrekt und kehrt nie auf die Trennlinie zurück; obere und untere Grenze werden dynamisch aus Oberflächen-Marken berechnet, oben unter der Unterkante der Zeile „Proaktive Nachrichten/Beziehungswert“, unten über der Oberkante der Symbolreihe oberhalb des Eingabefelds.',
            '**Hover-Absicht**: Wird das Panel nach dem Überfahren des Symbols nicht betreten, zieht es sich nach 1,5 Sekunden automatisch wieder ein; sobald die Maus das Panel erreicht, bleibt es offen und schließt beim Verlassen der Seitenleiste sofort; während des Ziehens und beim Umbenennen wird es niemals automatisch geschlossen.',
            '**Animationsschalter**: Ein- und Ausblendung unterliegen der dreistufigen Animationssteuerung „Themes und Aussehen → Animationen“ und gehören zur Gruppe „① Ein-/Ausklappen von Panels“ der erweiterten Animationssteuerung, separat schaltbar; der Faktor „Animationsgeschwindigkeit“ wirkt ebenfalls (Dauer mal Faktor). Hauptfenster und Schnell-Minifenster verhalten sich identisch.',
          ],
        },
      ],
    },
    {
      id: 'guide-queue',
      title: 'Anfrage-Warteschlange (QPS-Warteschlange sichtbar)',
      kw: ['Warteschlange', 'warten', 'qps', 'Ratenlimit', 'queue', 'am Rand', 'Reihenfolge ändern', 'Countdown'],
      body: [
        { type: 'p', text: 'Am rechten Rand des Hauptfensters befindet sich ein neues am Rand haftendes Warteschlangen-Symbol, das die QPS-Anfrage-Warteschlange jedes Modells live anzeigt (v2.3.46).' },
        {
          type: 'ul',
          items: [
            'Rand-Symbol: Haftet standardmäßig am rechten Rand des Hauptfensters und lässt sich **nur vertikal entlang des rechten Rands** verschieben (Position wird gemerkt); zeigt 🕒 und ein Abzeichen mit der Gesamtzahl der Wartenden, ohne Warteschlange halbtransparent.',
            'Ein Klick auf das Symbol öffnet das vollständige Warteschlangen-Panel (**lineare Animation**), ein erneuter Klick oder × schließt es; **verlässt die Maus das Panel 1,5 Sekunden, zieht es sich automatisch wieder ein** (Rückkehren bricht dies sofort ab), sowohl Auf- als auch Zuklappen sind animiert.',
            'Die Warteschlangen verschiedener Modelle werden **seitenweise getrennt** angezeigt, beeinflussen sich nicht und zählen getrennt.',
            'Manuelle Reihenfolge: **Einträge ziehen** oder ↑↓ ändert die Sendereihenfolge, der Hauptprozess lässt sie in der neuen Reihenfolge durch; läuft am Listenkopf ein Countdown, wird „Countdown läuft“ angezeigt und der Eintrag ist nicht verschiebbar.',
            'Minifenster und Schwebefigur bieten dieses Panel nicht, ihre Anfragen nehmen aber ebenfalls an der Warteschlange teil.',
          ],
        },
      ],
    },
    {
      id: 'guide-diary',
      title: 'Tagebuch (aktuelle Identität und KI-Sichtbarkeit)',
      kw: ['Tagebuch', 'aktuelle Identität', 'sichtbar', 'Kommentar', 'Zusammenfassung', 'Suche', 'Tag', 'Verlauf', 'diary', 'journal', 'privacy', 'search'],
      body: [
        {
          type: 'ul',
          items: [
            'Über 📔 Tagebuch in der Seitenleiste gelangen Sie zur Tagebuchseite. Oben wird „Aktuelle Identität (Identitätsname)“ angezeigt, standardmäßig der in „Einstellungen → Meine Personakarten“ verwendeten Identität folgend; über das danebenstehende Dropdown „Tagebuch-Identität“ können Sie auf dieser Seite vorübergehend zu einer beliebigen Selbstidentität wechseln (v3.0.23). Der Wechsel gilt nur für diese Tagebuch-Sitzung; nach Neustart oder Verlassen und Wiederkehren kehrt „Aktuelle Identität“ zurück, die Einstellungen bleiben unangetastet; beim Wechsel werden ungespeicherte Entwürfe geleert, damit keine Einträge in die falsche Identität geschrieben werden. Alte Tagebücher (einer schließlich gelöschten Identität) werden automatisch der aktuellen Identität zugeordnet, Text, KI-Kommentare und Zusammenfassungen bleiben erhalten.',
            'Ohne Selbstidentität erscheint der Hinweis „Bitte zuerst eine Identität erstellen, bevor Sie ein Tagebuch schreiben“; „Zu den Einstellungen“ springt zum Identitätsbereich und hebt ihn hervor. Der Hintergrund der Tagebuchseite nutzt eine deckende Theme-Farbe, bei Maximierung füllen Editor und Textfeld den Hauptbereich (v3.0.23); die Farben teilen sich die Einstellung „Eingabefeld-Aussehen“ mit dem Chat-Eingabefeld.',
            'Neue Tagebücher haben „KI-Kommentare erlauben“ standardmäßig aus und keine sichtbaren Charaktere: Der Text wird nur lokal gespeichert, nicht vernetzt, nicht in KI-Kontext, Zusammenfassungen oder Gedächtnis einbezogen – ein ganz normales Tagebuch.',
            '„KI-Kommentare erlauben“ und „Sichtbare Charaktere“ sind und-verknüpft: Ist der Hauptschalter aus, ist der Auswahlbereich vollständig ausgegraut und zeigt „🔒 Nur lokal · für KI unsichtbar“; Anhakungen wirken dann nicht.',
            'Nach Aktivierung des Hauptschalters können Sie pro Eintrag sichtbare KI-Charaktere anhaken (Alle auswählen / Leeren möglich). Bei Speichern mit nicht leerer Liste wird für jeden Charakter der Liste automatisch ein Kommentar erzeugt; alternativ lässt sich über „KI erneut kommentieren“ manuell neu generieren. Kommentare passen zur Persona, aktuellen Stimmung und Zuneigung des Charakters: Bei hoher Zuneigung und positiver Stimmung warm und einfühlsam; bei geringer Zuneigung oder negativer Stimmung kann der Kommentar ausbleiben oder spitz sein – beides ist zulässig.',
            '„KI fasst Tagebücher automatisch zusammen“ ist in den Einstellungen standardmäßig aus; auf der Tagebuchseite lässt sich manuell „Diesen Eintrag zusammenfassen“ anklicken. Zusammenfassungen werden getrennt vom Chat-Gedächtnis je Charakter gespeichert.',
            'In späteren Gesprächen werden nur bereits erzeugte und weiterhin sichtbare Kommentare / Zusammenfassungen injiziert; der Tagebuchtext gelangt niemals in den Prompt; Charaktere außerhalb der Liste antworten auf den Eintrag mit „Ich weiß es nicht“. Das Entfernen eines Charakters, das Ausschalten des Schalters oder eine Textänderung macht die jeweiligen Produkte sofort ungültig; erneutes Anhaken stellt sie nicht automatisch wieder her, sondern erfordert eine manuelle Neugenerierung. Bestehende Chat-Nachrichten werden nicht umgeschrieben, spätere Runden verweisen jedoch nicht mehr darauf.',
            '(v3.0.24) Die Liste sichtbarer Charaktere ist nun ein eigenständig scrollbarer Bereich mit 240 px Höhe, „Alle auswählen / Leeren“ bleibt oben fixiert, lange Namen werden beim Überfahren vollständig angezeigt; auch viele Charaktere sprengen den Tagebuch-Editor nicht.',
            '(v3.0.24) Die Kommentarzeit wird je Charakter unter „Einstellungen → Tagebuch & Privatsphäre → Kommentarzeit“ konfiguriert: im Normalmodus zufällig innerhalb eines Zeitfensters, einige Minuten nach dem Speichern oder täglich zur festen Uhrzeit; im NHPP-Modus wird eine eigene Tagebuch-Statusdatei verwendet, die proaktiven Chat-Nachrichten nicht beeinflusst. Nicht konfigurierte Charaktere kommentieren weiterhin sofort nach dem Speichern.',
            '(v3.0.24) Unter Kommentaren lässt sich direkt antworten und mehrfach hin und her schreiben: Die KI ergänzt nur eine Runde zu Ihrer neuen Antwort, ohne automatisch weitere zu senden; bei Generierungsfehler lässt sich über den Hinweis erneut versuchen. „KI erneut kommentieren“ fragt vorher zur Bestätigung und entfernt alte Kommentare samt gesamter Konversation.',
            '(v3.0.24) Im Stillen Modus werden Kommentare und Antworten weiterhin erzeugt und gespeichert, nur ohne Hinweis und ohne Ton; die „Nicht stören“-Zeit für proaktive Nachrichten betrifft ausschließlich den NHPP-Rhythmus und ist etwas anderes als der Stille Modus.',
            '(v3.0.25) Zusammenfassungen und Kommentare überschreiben sich nicht gegenseitig: Eine neue Zusammenfassung ersetzt nur die alte Zusammenfassung dieses Charakters, Kommentare und die gesamte Antwortkette bleiben unverändert; „Erneut kommentieren“ ersetzt ebenfalls nur die betreffende Kommentarkette und lässt die Zusammenfassung stehen.',
            '(v3.0.25) Nach dem Senden einer Antwort wird das Eingabefeld sofort geleert, ohne auf die KI-Antwort zu warten; bei Generierungsfehler wird der Originaltext zurück ins Feld gesetzt und ein erneuter Versuch vorgeschlagen. Das Bearbeitungspanel scrollt bei kleinen Fenstern intern, Speichern / Abbrechen bleibt stets erreichbar.',
            '(v3.0.25) Wird in einem normalen Chat ein Tagebuch erwähnt (Titel nennen oder „dieses / jenes Tagebuch“, „im Tagebuch…“), nutzt die KI vorrangig die Zusammenfassung dieses Eintrags, bei fehlender Zusammenfassung ergänzend Kommentare und Antworten; der Tagebuchtext gelangt nie ins Gespräch.',
            '(v3.0.26) Unter dunklen Themes erfüllen Suchleiste, Suchergebnisse, Trefferhervorhebung und aufleuchtende Blasen nun klare Lesbarkeitsstandards; das Aufleuchten erscheint gleichzeitig nur an einer Stelle, beim Springen zur Nachricht blinkt nur die Blase selbst, nicht die ganze Zeile.',
            '(v3.0.26) Nach einem Wechsel der Chat-Identität spricht der Charakter in neuen Antworten sofort mit der neuen Identität, historische Nachrichten bleiben unangetastet; der neue Effekt „Blase aufleuchten“ lässt sich in den erweiterten Einstellungen separat abschalten.',
            '(v3.0.26) Bei Erwähnung eines Tagebuchs im Chat (Titel, „dieses / gerade eben jenes Tagebuch“, „im Tagebuch steht…“) liest die KI bei Bedarf Zusammenfassung oder sichtbare Kommentare; ohne Erwähnung werden keinerlei Tagebuchinhalte geladen, sodass keine zusätzlichen Tokens entstehen.',
            '(v3.0.27) Zusammenfassungen enthalten nur die Kernpunkte des Tagebuchs, keine Charakterpersona oder Hinweise wie „zur leichteren Beantwortung“; Textfeld und „KI-Kommentare erlauben“ überlappen bei keinem Seitenverhältnis, der Abstand beträgt mindestens 8 px.',
            '(v3.0.27) Sowohl Einzel- als auch Gruppenchats unterstützen bedarfsgesteuerte Erinnerung: Bei ausdrücklicher Erwähnung eines Tagebuchs werden nur Zusammenfassungen für die aktuell sichtbaren Mitglieder injiziert; Änderungen an Titel / Datum / sichtbaren Charakteren machen sie nicht ungültig, erst eine Textänderung; über Identitäten hinweg bleibt unsichtbar.',
            '(v3.0.25) „KI fasst Tagebücher automatisch zusammen“ ist standardmäßig aktiviert: Beim Speichern wird sofort eine Zusammenfassung erzeugt, unveränderte Einträge werden nicht erneut zusammengefasst; in den Einstellungen abschaltbar. Das Abwählen eines Charakters wirkt nur auf künftige Antworten, bestehende Kommentare / Antworten / Zusammenfassungen werden im letzten Stand eingefroren und bleiben im Chat zitierbar.',
            '(v3.0.25) Neugenerieren von Kommentaren / Antworten ersetzt die alte Kette, statt eine neue hinzuzufügen. Unter jeder Tagebuchkarte werden Kommentarmodus, voraussichtlicher nächster Zeitpunkt und Live-Countdown jedes Charakters angezeigt; „Gesendet / wartet auf Antwort / NHPP-Dynamik“ haben jeweils klare Zustände.',
            '(v3.0.30) Die Tagebuch-Suche wurde umfassend aufgewertet: Die Suchleiste lässt sich auf „Alle / Nur Titel / Nur Text / Nur Tags“ umschalten; das Panel „Erweiterte Suche“ ist standardmäßig eingeklappt und bietet nach dem Aufklappen Mehrwort-AND/OR, Ausschlussbegriffe, Zeitraum und Schnellzeiten, Tag-Filter und Sortierung. Die Eingabe wird um 280 ms entprellt, Bedingungen werden als Chips dargestellt und einzeln oder alle gemeinsam gelöscht. Die Suchleiste unterstützt außerdem Worttrennung durch Leerzeichen, exakte Phrasen in doppelten Anführungszeichen und `-Ausschlusswörter`; ohne Syntaxkenntnis lassen sich dieselben Funktionen über die Bedienelemente nutzen.',
            '(v3.0.30) Ergebnisse werden als Karten mit Datum, Titel, Trefferpositions-Abzeichen, Relevanz, hervorgehobenem Trefferausschnitt und Kontext dargestellt; Texttreffer werden aus der Umgebung der Fundstelle statt vom Anfang genommen, ein Klick öffnet die Bearbeitung und versucht, die Trefferstelle anzuspringen, bei Rückkehr zur Liste bleiben Suchbedingungen und Scrollposition erhalten. 20 Einträge pro Seite, weitere lassen sich nachladen.',
            '(v3.0.30) Der Editor bietet nun Tag-Eingabe: Enter oder Komma fügt hinzu, höchstens 10 Tags mit je 24 Zeichen, ältere Tagebücher ohne Tags bleiben unberührt. Der Suchverlauf wird nur lokal mit den letzten 20 Suchbegriffen gespeichert (einzeln löschbar / leerbar), ohne Texte oder Ergebnisse und ohne Upload. Tastenkürzel: Ctrl/Cmd+Shift+F fokussiert die Suchleiste, Ctrl/Cmd+Shift+X leert alle Bedingungen, Escape schließt zuerst den Verlauf und dann das erweiterte Panel.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3029',
      title: 'Korrekturen und Erscheinungsbild in v3.0.29',
      kw: ['Verbindungsprüfung', 'Sonde', 'Fähigkeitserkennung', 'falscher Erfolg', 'Fehlermeldung', 'Hilfe', 'Symbolleiste', 'Hover', 'Schalter', 'Benachrichtigungskarte', 'Schatten', 'Theme', 'v3.0.29', 'probe', 'tooltip', 'notify'],
      body: [
        {
          type: 'ul',
          items: [
            '**Verbindungsprüfung und Fähigkeits-Sonde melden keinen falschen Erfolg mehr**: Die Verbindungsprüfung untersucht zuerst die strukturierten Fehler des Anbieters (401 / 403 / 429 / 5xx / Netzwerkausnahme) und zeigt bei Misserfolg Fehlercode, Statuscode und Details; leere Antworten oder Platzhalter wie „Entschuldigung / Fehler“ gelten nicht mehr als Erfolg. Die Fähigkeits-Sonde markiert bei 2xx-Antwort mit leerem Body „nicht bestimmt“ und bei einem `error`-Feld im Antwortkörper „nicht unterstützt“, sodass unbrauchbare Funktionen nicht als verfügbar erscheinen.',
            '**Hilfehinweis bei unbekannten Fehlern**: Unter „Sonstige Fehler“ und den Fallback-Empfehlungen der Fehlerdiagnose wird eine Zeile ergänzt: Fehlerdetails kopieren und einen KI-Assistenten (z. B. ChatGPT, DeepSeek) nach einer Lösung fragen (auch in der englischen Oberfläche vorhanden).',
            '**Schalterzustand beim Überfahren in der Symbolleiste sichtbar**: Die Schaltflächen „Szenenbild“ und „Websuche“ im Haupt- und Minifenster zeigen beim Hover „Szenenbild: an/aus“ bzw. „Websuche: an/aus“; während einer Suche oder bei Suchfehler hat der Status Vorrang.',
            '**Benachrichtigungskarten ohne Schatten, für alle Themes angepasst**: Die Hintergrund-Hinweiskarten verzichten auf alle Außen- und Innen-Highlight-Schatten und nutzen stattdessen Rahmen und gestaffelte Hintergrundfarben; jedes Theme besitzt eine eigene Palette (inkl. Aura-Verlauf), und der Kontrast von Text und Hintergrund erfüllt durchgehend WCAG AA ≥4,5:1.',
          ],
        },
      ],
    },
    {
      id: 'guide-encryption',
      title: 'Lokale Verschlüsselung und Sicherheitsgrenzen von Backups',
      kw: ['Verschlüsselung', 'Backup', 'Schlüssel', 'Sicherheit', 'encrypt', 'backup', 'key'],
      body: [
        {
          type: 'ul',
          items: [
            'Lokale strukturierte Textdaten (store.json, settings.json, diary.json, errors.json, matches/*.json, skills.json, proactive-nhpp.json) und binäre Medien (Chat-Bilder, Charakter-/Selbstidentitäts-Avatare, Momente-Bilder, generierte Bilder/Videos, Charakter-Inhalte) werden einheitlich transparent mit AES-256-GCM verschlüsselt; der Schlüssel wird lokal erzeugt und in userData/nianyu-master.key gespeichert. Mit Editor oder Bildbetrachter lassen sich diese Dateien nicht als Klartext oder anzeigbares Bild öffnen.',
            'Beim ersten Start nach dem Upgrade auf 3.0.18 werden bestehende Klartextdaten atomar verschlüsselt gespeichert; bei Misserfolg bleibt der Originaltext erhalten und der Start wird nicht blockiert; wiederholte Starts verschlüsseln nicht erneut.',
            'Backups sind ein eigenes binäres Nianyu-Containerformat (Magiezahl NYENC001 + IV + AuthTag + Chiffretext), überall mit der Endung .ny (in der Oberfläche .NY), das erste Byte ist N statt PK, sodass normale Entpackprogramme es nicht öffnen; Ein-Klick-Backup / -Wiederherstellung in der Software und die direkte Wiederherstellung alter Klartext-ZIPs funktionieren wie gewohnt, die Versionsvorschau liest beide Formate.',
            'Einstellungen → Sicherung & Wiederherstellung bietet einen „Konverter für alte Backups“: Alte Klartext-.zip auswählen erzeugt `_converted.ny` im selben Ordner, das Original-ZIP bleibt unverändert; die konvertierte .ny lässt sich direkt wiederherstellen und in der Version ansehen.',
            'Sicherheitsgrenze: Lokale Daten und Backups nutzen transparente AES-256-GCM-Verschlüsselung mit lokal erzeugtem Schlüssel im Benutzerdatenverzeichnis, ohne Zutun des Nutzers. Die Verschlüsselung schützt vor direktem Klartextlesen, nicht vor einem Angreifer mit Zugriff auf den gesamten Rechner. Seit v3.0.19 kapseln v2-Backups den Hauptschlüssel mit einem Einmal-Passwort, sodass die geräteübergreifende Wiederherstellung nur das Passwort benötigt; v1 und Konverter-Ergebnisse erfordern für den Rechnerwechsel zusätzlich userData/nianyu-master.key; bitte bewahren Sie Passwort / Schlüssel und Backups selbst sicher auf.',
            'Ausdrückliche unverschlüsselte Ausnahmen (jeweils jederzeit neu erzeugbar oder ohne private Daten): dataDir/tts-cache/*.mp3|*.wav (abgeleiteter TTS-Audiocache), userData/custom-sounds/* (eigene Hinweistöne), userData/character-runtime/* (Live2D/VRM-Laufzeitskripte); path-config.json / custom-data-path.txt enthalten nur Pfadkonfigurationen. Alle übrigen lokalen Daten sind verschlüsselt.',
          ],
        },
      ],
    },
    {
      id: 'guide-feature-v3030',
      title: 'Skill-Ressourcen, Plugin-Werkzeuge und Chat-Zeiten',
      kw: ['Fähigkeit', 'Ressource', 'Plugin', 'Werkzeug', 'Zeit', 'Goutoujunshi', 'Wissensbasis', 'Workflow', 'skill', 'plugin', 'tool', 'chat time', 'goutou'],
      body: [
        { type: 'p', text: 'Skills bleiben reine Prompt-Injektion und führen keine Skripte aus; importierte reine Textressourcen werden passend zum aktuellen Gespräch in kleinem Umfang mit injiziert, und Ladefehler sind sichtbar. Aufrufzustände unterteilen sich in Erkennung, Auswahl, Ausführung/Injektion, Ergebnis und Fehler.' },
        {
          type: 'ul',
          items: [
            'Modelle mit Werkzeugaufruf-Unterstützung können gleichzeitig MCP-Werkzeuge und kontrollierte HTTP-Werkzeuge aktivierter Plugins nutzen; Plugin-Werkzeuge müssen eine URL-Whitelist treffen und Parameterprüfung bestehen, der Plugin-JS-Einstieg wird niemals ausgeführt.',
            'Unter „Einstellungen → Chat-Zeitanzeige“ lässt sich ein Gruppierungsschwellenwert von 1, 5, 10, 30 oder 60 Minuten wählen: Die Zeit wird nur angezeigt, wenn der Abstand zur vorherigen Nachricht den Schwellenwert erreicht, unabhängig vom Absender. Die Zeit bleibt direkt unter dem Avatar im 24-Stunden-Format; bei Tagwechsel erscheint eine Datums-Trennlinie. Änderungen wirken sofort auf historische Nachrichten.',
            'Unter „Einstellungen → Plugins“ bietet das vollständige Goutoujunshi-Plugin eine eigene Wissensbasis (Import von txt / md / json, Segmentierung, Tags, bedarfsgesteuerte Suche, Quellenverfolgung, Geltungsbereichs-Isolierung), vier echte Werkzeuge, mehrstufige Workflows, Modellauswahl und Ausführungsprotokolle. Der ursprüngliche integrierte Skill bleibt erhalten; Profilschreibzugriffe erfordern ausdrückliche Zustimmung, in Krisensituationen wird prioritär an sichere Hilfestellen verwiesen.',
            'Wissensbasis und Profile werden in separaten verschlüsselten Dateien goutou-knowledge.json und goutou-profiles.json gespeichert; Index lässt sich in den Einstellungen jederzeit importieren, löschen oder neu aufbauen.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3031',
      title: 'v3.0.31 Updater, Themes, Schriftarten, Backup und Fensterziehen',
      kw: ['Updater', 'Prüfsumme', 'sha256', 'Theme', 'Nebelviolett-Galaxie', 'Schriftart', 'Import', 'Backup', 'Konvertierung', 'zip', 'Ziehen', 'Maximieren', 'Suchverlauf', 'Einstellungen', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            'Updater behebt Fehlalarme beim Abruf von `.sha256`: Unterscheidung zwischen Verbindungs-Timeout, Leerlauf beim Lesen, HTTP-Status, fehlender Prüfdatei und Hash-Abweichung; nur bei behebbaren Netzwerkfehlern wird mit begrenztem Backoff erneut versucht. Bei fehlender oder nicht passender Prüfsumme wird nie installiert; die SHA-256-Prüfung wurde nie abgeschaltet.',
            'Theme-Wechsel erfolgt nun als 0,3-sekündiger einlagiger synchroner Übergang, weiterhin von der dreistufigen Animationssteuerung abhängig; das Standardtheme bei Erstinitialisierung ist „Nebelviolett-Galaxie“, bestehende Theme-Einstellungen werden nicht überschrieben.',
            'Unter „Einstellungen → Schriftart“ lässt sich die Schrift wechseln; nach dem Import von TTF / OTF / WOFF / WOFF2 / TTC erscheint der Hinweis „Schrift erfolgreich hinzugefügt; bitte die Schrifteinstellung in den Einstellungen aktualisieren, um die Änderung abzuschließen.“ Der Import allein ändert die aktuelle Schrift nicht – sie muss anschließend in den Einstellungen manuell ausgewählt werden; maximal 20 MB pro Schrift, höchstens 30 Schriften.',
            'Die Einstellungssuche merkt sich die letzten 5, maximal 20 Suchbegriffe; standardmäßig werden 5 Kandidaten angezeigt, bei mehr lässt sich über „Alle Kandidaten anzeigen (noch N)“ die vollständige Liste öffnen, deren Bereich höchstens 70vh hoch ist.',
            'Sicherung & Wiederherstellung: Neue `.ny`-Backups lassen sich direkt importieren; alte ZIPs sind kompatibel (echtes Parsen, Konvertierung und Wiederherstellung) oder können zuerst über „In neues Backup konvertieren“ in eine eigenständige neue Datei mit Einmal-Passwort umgewandelt werden. Das Original-ZIP bleibt unverändert; der Bericht listet ausdrücklich Daten auf, die im alten Format nie enthalten waren und nicht migriert werden konnten (Skills, proaktive Nachrichten-Zeitpläne, eigene Hinweistöne, Charakter-Laufzeitbibliotheken, maschinenlokale Pfadkonfiguration) – kein Parsing-Verlust. Das Passwort wird nur einmal angezeigt, bitte sicher aufbewahren.',
            'Wird ein maximiertes Fenster an der Titelleiste gezogen, stellt es sich automatisch auf ein normales Fenster zurück und folgt der Bewegung nahtlos; ein 3-px-Schwellenwert verhindert Konflikte mit Einfach-/Doppelklick, und 300 ms nach dem Wiederherstellen wird Doppelklick unterdrückt. Normales Ziehen, Fensterschaltflächen und Doppelklick-Maximieren/-Wiederherstellen bleiben unverändert; bei mehreren Bildschirmen und unterschiedlichen DPI wird auf den Monitor-Arbeitsbereich geklemmt, ohne manuell mit Skalierungsfaktoren zu multiplizieren.',
            'Signatur dieser Version: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3032',
      title: 'v3.0.32 Einzelcursor und Korrektur des Theme-Textverlaufs',
      kw: ['dynamischer Cursor', 'Doppelcursor', 'Schwebefigur', 'Systemcursor', 'Einzelcursor', 'Theme-Text', 'Verlauf', '0,3s', 'Erste Einrichtung', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            'Behoben: Bei aktiviertem dynamischem Cursor erschienen beim Bewegen zwei Cursor – in der Einblendphase wird die Unterdrückung des Systemcursors nicht mehr versehentlich aufgehoben, sodass nach dem Eintritt des Zeigers in das Fenster stabil ein einzelner Cursor bleibt; nach dem Anhalten gibt es keinen „zuerst zwei, dann eins“-Sprung mehr.',
            'Behoben: Auf der Schwebefigur flackerte der Systemcursor, während der dynamische Cursor dauerhaft sichtbar blieb – der Wiederherstellungszweig der Fenster-Ebenenzuordnung baut nun Gating und Systemcursor-Unterdrückung neu auf, sodass beim Überfahren und Verlassen stets nur ein Cursor auf dem gesamten Rechner existiert.',
            'Für Theme-Wechsel oder den Schalter für den dynamischen Cursor ist keine zusätzliche Aktion nötig; das Desktoptier muss nicht mehr zur „Cursor-Rücksetzung“ gezogen werden. Die Cursorposition folgt strikt den Ereigniskoordinaten, ohne lerp-/Eilverfolgung.',
            'Der Text beim Theme-Wechsel auf der Seite „Erste Einrichtung“ und in den Einstellungen vollzieht nun im selben Rhythmus wie die Theme-Karten einen 0,3-sekündigen einlagigen Verlauf, ohne Vereinfachung der Animation; weiterhin von der dreistufigen Animationssteuerung abhängig, bei ausgeschalteten Animationen folgt der Text sofort.',
            'Signatur dieser Version: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3033',
      title: 'v3.0.33 Theme-Text, Nach unten scrollen, Erste Einrichtung und Glastraum-Korrekturen',
      kw: ['Theme-Text', 'Verlauf', 'Nach unten scrollen', 'Erste Einrichtung', 'Modell', 'Glastraum', 'Transparenz', 'Kontrast', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            'Sämtliche Theme-Texte werden nun einheitlich über den Wurzelknoten in 0,3 Sekunden überblendet: Einstellungen, Einrichtungsassistent, Hauptfenster, Dialoge, Minifenster und Schwebefigur wechseln Text und Steuerelemente im selben Rhythmus, ohne „zeitversetztes“ oder jähes Umschalten; die Animation wird nicht vereinfacht und unterliegt weiterhin der dreistufigen Animationssteuerung.',
            'Die Schaltfläche „Nach unten scrollen“ wird beim Klick während der Einblend-Unschärfe sofort ausgeblendet, sodass kein halbtransparenter Nachbild-Rest am oberen Rand des Eingabefelds hängen bleibt; bei vollständiger Anzeige wirkt sie nicht mehr unscharf.',
            'Seite „Erste Einrichtung“: Ist bereits eine nutzbare Modellkonfiguration vorhanden, lässt sie sich direkt schließen; fehlt ein nutzbares Modell, erscheint weiterhin ein Hinweis und es wird zum Modellschritt zurückgekehrt. Esc verhält sich wie die Schließen-Schaltfläche, ein Klick auf die Maske schließt weiterhin nicht versehentlich.',
            'Das Theme „Glastraum“ nutzt nun eine deckende dunkle Trägerfläche, sodass Text in Chat-Liste, Einstellungen, Minifenster, Dialogen und Schwebefigur-Panel lesbar ist; neben dem Themennamen steht der Hinweis „(Fehler offen, wird behoben)“.',
            'Signatur dieser Version: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3034',
      title: 'v3.0.34 Standard-Hinweiston, Suchkorrektur, Theme-Anpassung und Desktoptier-Kompatibilität',
      kw: ['Lingyin', 'Hinweiston', 'Standardtheme', 'Beta', 'dynamischer Cursor', 'Letzte Suchen', 'Kandidaten schrumpfen', 'Rechtsklick-Menü', 'Milchglas', 'WCAG', 'Fehlerton', 'GIF', 'APNG', 'SVG', 'idleClip', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            '**Standard-Hinweiston „Lingyin“**: Das mitgelieferte lokale Soundeffekt-Thema wurde in „Lingyin“ umbenannt, als Werksstandard gesetzt und standardmäßig aktiviert; bereits gespeicherte Einstellungen bestehender Nutzer bleiben unberührt. „Lingyin“ deckt die drei Kategorien Fehler / Klick / Nachrichtenhinweis ab; Dialogton / Minifenster-Dialogton / Senden-Ton bleiben beim Klassisch-Standard.',
            '**Kennzeichnung „(Beta)“ beim dynamischen Cursor**: Der Einstellungspunkt „Dynamischer Canvas-Cursor“ erhält in allen zehn Sprachen einheitlich den Suffix „ (Beta)“, der nicht übersetzt wird; die Funktion selbst bleibt unverändert.',
            '**Korrektur der Einstellungssuche**: Nach einem Klick auf „Letzte Suchen“ bleibt das Kandidatenpanel stabil sichtbar und „springt nicht mehr auf und zurück“ – die 150-ms-Verzögerung nach Fokusverlust lässt sich jetzt durch erneuten Fokus und durch Klicks auf Verlaufseinträge abbrechen.',
            '**Theme-Anpassung des Desktoptiers**: Unter allen 14 Themes folgen Rechtsklick-Menü, Blasen und Name den Theme-Farben; im Milchglaszustand wird eine 92 %-Mischung mit der Theme-Panelfarbe für ausreichende Deckkraft verwendet, der Textkontrast erreicht WCAG AA und die Aura-Akzentkette bleibt erhalten.',
            '**Fehlerton ergänzt**: Die Fehleranzeige bei Modellproblemen spielt nun ebenfalls den Fehlerton, im Einklang mit globalem Fehlerdialog und Fehlergrenze; Bestätigungsdialoge spielen keinen Dialogton mehr (in v3.0.40 entfernt).',
            '**Erweiterte Desktoptier-Kompatibilität**: GIF / APNG werden als „Schleifenwiedergabe, keine Pause / Framesteuerung“ gekennzeichnet, SVG als „Skripte deaktiviert, meist statisch“; für GLB lässt sich mit dem optionalen `idleClip` die Leerlauf-Animation exakt bestimmen. Seit v3.0.36 kommen Bildfolgen, FBX / OBJ / DAE / USDZ, Multi-Animation-Zustandsmaschinen mit Überblendung, aktive Live2D-Motions, VRM-eigene Clips sowie eine standardmäßig deaktivierte, pro Charakter bestätigte Drittanbieter-Skript-Sandbox hinzu; `.blend` und Ähnliches bleibt nicht unterstützt und wird ausdrücklich gemeldet.',
            '**Zieh-Infrastruktur in dieser Runde unverändert**: Die drei Ziehsysteme, die gemeinsame Basisfunktion, Fensterebenen und Cursor-Arbitrierung bleiben wie sie sind.',
            'Signatur dieser Version: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3035',
      title: 'v3.0.35 Such- und Schwebefigur-Menükorrekturen, Doppelcursor-Härtung und Lingyin-Ergänzung',
      kw: ['Letzte Suchen', 'Enter', 'Kandidaten schrumpfen', 'Schwebefigur', 'Rechtsklick-Menü', 'am Rand', 'Doppelcursor', 'altes Backup', 'Lingyin', 'Hinweiston', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            '**Stabile „Letzte Suchen“**: Nach einem Klick auf einen Verlaufsbegriff zieht sich das Kandidatenpanel nicht mehr jäh zusammen, und Enter springt zur Auswahl; Ursache war, dass `mousedown` auf einem Verlaufseintrag an das gerade montierte Kandidatenpanel weitergeleitet wurde und dessen Outside-Click-Schließen auslöste.',
            '**Rechtsklick-Menü der Schwebefigur verdeckt die Kugel nicht**: Das Menü weicht zugleich dem Kugel- und dem Panel-Fenster aus, öffnet an Randpositionen bevorzugt auf der Gegenseite und wählt bei vollständiger Überlappung aller Kandidaten die Position mit der geringsten Überschneidung.',
            '**Möglicher Doppelcursor nach dem Import alter Backups**: Die Render-Gating-Initialisierung wurde gehärtet, indem die im eigenen Fenster zeichenbare Glyphe in die Bedingung für die Systemcursor-Unterdrückung aufgenommen wurde; die gemeinsame Einzelcursor-Arbitrierung blieb unverändert. Dies muss noch per GUI auf echter Hardware verifiziert werden.',
            '**Lingyin deckt nun alle Sounds ab**: Ergänzt wurden drei eigene Nutzerdateien für Nachricht senden / Dialoghinweis / Minifenster-Aufklappen, womit alle 6 Kategorien (8 mp3) abgedeckt sind.',
            'Signatur dieser Version: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3036',
      title: 'v3.0.36 Ziehverhalten, Schwebefigur-Doppelcursor und erweiterte Desktoptier-Kompatibilität',
      kw: ['Ziehverzögerung', 'Feder', 'kritische Dämpfung', 'Schwebefigur', 'Doppelcursor', 'Gefahrenfarbe', 'Kontrast', 'Desktoptier', 'Bildfolge', 'Sprite', 'FBX', 'OBJ', 'DAE', 'USDZ', 'GLB', 'Zustandsmaschine', 'Überblendung', 'Live2D', 'motion', 'VRM', 'clip', 'Skript-Sandbox', 'pet.js', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            '**Doppelcursor beim Überfahren der Schwebefigur behoben**: Nur auf der Kugel Fensterseite werden GATE-Aufhebung und interaktiver Zustand paarweise ausgeführt; Hauptfenster / Minifenster / Desktoptier und die gemeinsame Cursor-Arbitrierung bleiben unverändert.',
            '**Ziehverhalten und Risiken**: Die Feder des Desktoptiers wurde auf kritische Dämpfung umgestellt (K=1800 / C=80); in der Titelleiste gibt es einen Fallback für verlorenes `mouseup`; das Rand-Einrasten des Minifensters wurde in den Zieh-Schreibvorgang integriert.',
            '**Gefahrenfarbe AA**: Eine reine Textfarbe `--color-danger-ink` wurde ergänzt, sodass Warntexte in allen 14 Themes ≥4,5:1 erreichen.',
            '**Erweiterte Desktoptier-Kompatibilität**: Bildfolgen / Sprites; FBX / OBJ / DAE / USDZ; GLB-Multi-Animation-Zustandsmaschine + Überblendung; aktive Live2D-Motions; VRM-eigene Clips; `pet.js` wird standardmäßig nicht ausgeführt, sondern erst nach ausdrücklicher Bestätigung pro Charakter in einer isolierten Sandbox, wobei eine Whitelist Nachrichten für Ausdrücke / Blasen freigibt und externe Verbindungen sowie Zugriff auf die Software-API untersagt sind.',
            'Signatur dieser Version: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3037',
      title: 'v3.0.37 Abschlusskorrektur am Validierungs-Gate',
      kw: ['Validierungs-Gate', 'Schwebefigur', 'Doppelcursor', 'falsches Rot', 'sauberer Arbeitsbereich', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            '**Korrektur am Validierungs-Gate**: Das Prüfskript für den Doppelcursor der Schwebefigur kontrolliert nun das Vorhandensein der Korrektur sowie die Konsistenz außerhalb des Kugel-Fensterbereichs, sodass ein sauberer Arbeitsbereich nach dem Release nicht mehr fälschlich rot meldet; Produktcode blieb unverändert.',
            'Signatur dieser Version: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3070',
      title: 'v3.0.70 Stabileres Ziehen, Schließ-Animationen für Overlays und automatischer Wiederholungsversuch bei Netzstörungen',
      kw: ['ziehen', 'Teleport', 'Ruckeln', 'Zeigererfassung', 'Nachrichten suchen', 'Zufallsereignis', 'Tutorial', 'Schnellimport', 'Schließ-Animation', 'Netzwerk', 'Wiederholungsversuch', 'ECONNRESET'],
      body: [
        {
          type: 'ul',
          items: [
            '**Stabileres Ziehen (kein Teleportieren mehr bei schnellem Ziehen)**: Das Ziehen der Titelleiste von Haupt-/Mini-Fenster verwendet nun eine systemweite Zeigererfassung. Beim schnellen Ziehen reißt der Ereignisstrom nicht mehr ab, wenn der Cursor kurz das Fenster verlässt – das Fenster folgt durchgehend, ohne einzufrieren oder zu springen. Ziehgefühl (1:1-Verfolgung, keine Zusatzlatenz) sowie Doppelklick-Maximieren/Wiederherstellen bleiben unverändert.',
            '**Schließ-Animationen für Overlays ergänzt (Nachrichtensuche, Zufallsereignis usw.)**: Das Panel „Nachrichten suchen" im Hauptfenster, der Zufallsereignis-Dialog, das Tutorial, das Schnellimport-Overlay für hineingezogene Dateien und der Ablage-Hinweis für Sicherung/Wiederherstellung spielen beim Schließen nun eine lineare Schließ-Animation von ca. 160 ms ab, bevor sie verschwinden – symmetrisch zum Einblenden. Alle unterliegen der 3-stufigen Animationssteuerung und dem Geschwindigkeitsfaktor.',
            '**Automatischer Wiederholungsversuch bei Netzstörungen**: Schlägt eine Modellanfrage vor Erhalt der Antwort wegen eines vorübergehenden Netzfehlers fehl (z. B. ECONNRESET, unterbrochene Verbindung), wird sie automatisch bis zu 2-mal wiederholt (im Abstand von ca. 0,6 s / 1,2 s). Zufallsereignisse und proaktive Nachrichten scheitern nicht mehr an einer einzelnen Störung; nach Erhalt einer Antwort wird nie erneut gesendet, und Benutzerabbruch/Zeitüberschreitung lösen keinen Wiederholungsversuch aus.',
          ],
        },
      ],
    },
  ],
};
