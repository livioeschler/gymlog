# Ideen & Vorschläge

Regeln für die täglichen Durchläufe:
- **A – ohne Design-Änderung:** darf direkt umgesetzt werden (Logik, Fehler, Tests, Code-Struktur,
  kleine Funktionen, die nur vorhandene Elemente/Stile nutzen und das Aussehen bestehender Bereiche nicht verändern).
- **B – Design:** alles, was Aussehen, Layout, Farben, Schriften, Anordnung verändert oder neue Bereiche/Karten/
  schwebende Elemente/Diagramme hinzufügt. Nur als Vorschlag beschreiben – umsetzen erst nach „Go“ von Livio.
  Freigegebene Vorschläge werden hier mit **FREIGEGEBEN** markiert.

## A – direkt umsetzbar
- [x] A1 (erledigt 2026-11-26) Steigerungs-Vorschlag beim Eintragen: Hat man letztes Mal in allen Sätzen das obere Ende des Wdh.-Bereichs geschafft, in der vorhandenen „Letztes Mal“-Zeile „→ heute X kg probieren“ ergänzen (+2,5 kg Grundübungen, +1 kg Isolation).
- [x] A2 (Grundstock erledigt 2026-11-29, `node tests/run.cjs`) Automatische Tests: alte Daten laden, Zusammenführen, Training speichern, Sync mit simuliertem Server, alle Seiten ohne JS-Fehler. ~~Backup Export/Import~~ (erledigt 2026-11-30). ~~Steigerungs-Vorschlag~~ (2026-12-01). ~~Graue Vorschlagswerte, Sätze pro Muskel~~ (2026-12-02). ~~Plan-Änderungen über die Oberfläche, Fortschritts-Diagramm-Werte, Speichern während Sync~~ (2026-12-03). Weitere Tests bei jeder neuen Funktion ergänzen.
- [x] A3 (erledigt 2026-11-29, ohne sichtbaren Hinweis) Update, das während des Trainings ankommt, wird nach dem Speichern eingespielt, sobald die App im Hintergrund ist. Ursprüngliche Idee: Update-Hinweis: Wenn der Service Worker eine neue Version findet, im vorhandenen Hinweis-Stil („msg“) „Neue Version – tippen zum Aktualisieren“ anzeigen.
- [x] A4 Robustheit: ~~Eingaben validieren (negative/absurde Werte)~~ (erledigt 2026-11-26), ~~Datum in der Zukunft~~ (erledigt 2026-11-27), ~~Fehler bei Sync sichtbar machen + automatisch erneut versuchen~~ (erledigt 2026-11-28).
- [x] A6 (erledigt 2026-11-27) Steigerungs-Vorschlag auch in der Übersicht unter „Als Nächstes“ in der vorhandenen „Zuletzt:“-Zeile anzeigen.
- [x] A8 (erledigt 2026-11-28) Pausen-Timer: Mitteilung aufs Handy, wenn die Pause vorbei ist und die App im Hintergrund/gesperrt ist (über die vorhandene Push-Berechtigung).
- [x] A7 (erledigt 2026-11-28) Eigene Übungen als Grundübung markieren (Schalter beim Anlegen im Plan): +2,5 kg Steigerung und lange Pause statt +1 kg / kurze Pause.
- [ ] A10 Bereits angelegte eigene Übungen nachträglich als Grund-/Körpergewichtsübung umstellen können (braucht eine Bearbeiten-Möglichkeit im Plan → vermutlich B, vorher klären).
- [x] A9 (erledigt 2026-11-29) Synchronisierung: Einstellungen/Plan einzeln zusammenführen statt „neuere Seite gewinnt alles“ (Wasser wird seit 2026-11-27 schon pro Tag zusammengeführt).
- [ ] A11 Backup einspielen „ersetzt“ die Daten, die Synchronisierung vereinigt danach aber wieder mit den Trainings auf dem Server (gelöschte bleiben so erhalten). Klären, ob „Ersetzen“ auch Server-Trainings verwerfen soll – mit Sicherheitskopie vorher.
- [x] A12 (erledigt 2026-11-30) Satz mit Wiederholungen, aber leerem Gewicht nicht still als 0 kg speichern, sondern mit Hinweis anhalten; kaputte/unvollständige Daten beim Laden reparieren; Backup-Datei genauer prüfen.
- [x] A13 (erledigt 2026-12-01) Steigerungs-Vorschlag: nur die schwersten N Sätze (N = geplante Sätze) betrachten, damit ein eingetragener Aufwärmsatz mit wenigen Wdh. den Vorschlag nicht verhindert.
- [x] A14 (erledigt 2026-12-02) Graue Vorschlagswerte im Training: Wurden letztes Mal mehr Sätze eingetragen als Satzzeilen da sind (z. B. Aufwärmsätze 40×10 · 60×5 · 4× 80×8), zeigen die Satzzeilen jetzt die schwersten Sätze in ihrer Reihenfolge (80, 80, 80, 80) statt der ersten. Ohne Zusatzsätze ändert sich nichts.
- [x] A15 (erledigt 2026-12-03, vorsichtige Regel) Wochen-Sätze pro Muskel: Sätze vor dem ersten schwersten Satz einer Übung, die höchstens 60 % davon wiegen, zählen nicht (Aufwärmsätze). Drop-/Back-off-Sätze, aufsteigende Arbeitssätze und Körpergewichtsübungen zählen weiter. Falls Livio Aufwärmsätze genauer markieren will → B12.
- [x] A16 (erledigt 2026-12-03) Synchronisierung: Änderung, die während des Hochladens gespeichert wird, bleibt als „offen“ markiert und wird sofort nachgeladen.
- [x] A18 (erledigt 2026-12-04) Unberührter, automatisch gewählter Trainings-Entwurf folgt dem nächsten Tag (z. B. nach Löschen eines Trainings oder Training von einem anderen Gerät).
- [x] A19 (erledigt 2026-12-04) Abmelden mit nicht synchronisierten Änderungen (offline/Fehler): erst warnen statt Gerätedaten still zu löschen.
- [x] A20 (geprüft 2026-12-05, kein Fehler) Das Datum eines Trainings wird beim ersten eingetragenen Wert festgelegt – ein vor Mitternacht begonnenes, danach gespeichertes Training behält den Vortag. „Training eingetragen?“ (21:00) prüft nur den heutigen Tag, gelöschte Trainings sind auf dem Server schon entfernt. Ursprünglich: Wasser-Erinnerung und Trainings-Erinnerung nutzen die Daten auf dem Server – nach A18/A19 prüfen, ob die Edge Function bei „Training nicht eingetragen“ auch Trainings mit Datum von gestern (nach Mitternacht gespeichert) richtig zählt. Nur prüfen, Änderungen an der Edge Function nur bei echtem Fehler.
- [x] A21 (erledigt 2026-12-05) Pausen-Timer: Korrigiert man die Wdh. eines früheren Satzes (oder denselben Satz während seiner Pause), startet die Pause nicht mehr neu. Wird ein Satz nachträglich als Aufwärmsatz (A) markiert, endet seine laufende Pause.
- [x] A22 (Verlauf erledigt 2026-12-06: „3 Sätze (+1 A) · X kg bewegt“, Volumen ohne Aufwärmsätze; Rückblick per Push offen) Verlauf („N Sätze · X kg bewegt“) und Wochenrückblick per Push zählen Aufwärmsätze (A) noch mit. Verlauf: z. B. „3 Sätze (+1 A)“ – nur Text in der vorhandenen Zeile. Rückblick bräuchte Edge-Function-Deploy → nur zusammen mit einem anderen Edge-Function-Fix.
- [x] A23 (erledigt 2026-12-06, auch in „Zuletzt:“ auf der Übersicht) „Letztes Mal“-Zeile: Wenn noch nicht alle Sätze das obere Ende des Wdh.-Bereichs erreicht haben, statt nichts „→ Ziel: 8 Wdh. in allen Sätzen“ anhängen (doppelte Progression; gleicher grauer Text wie der Steigerungs-Vorschlag).
- [x] A25 (erledigt 2026-12-07) Fehler: Nach „Training speichern“ zeigte die Training-Seite (ohne Neuladen der App) weiter den alten Tag mit den alten Werten, obwohl intern schon der nächste Entwurf aktiv war – neue Eingaben landeten bei anderen Übungen als angezeigt. Ursache: Fokus auf dem Speichern-Knopf verhinderte das Neuzeichnen. Jetzt wird das Formular nach dem Speichern und bei jedem Öffnen der Training-Seite neu gezeichnet.
- [x] A26 (erledigt 2026-12-08) Fehltipps im Training: „Neu aus Plan laden“ und ✕ an einer Übung mit eingetragenen Sätzen fragen erst nach (gleicher Hinweis wie beim Typwechsel); Typwechsel fragt auch bei nur geschriebener Notiz.
- [x] A28 (erledigt 2026-12-09) Fehler: Die Frage „Deine Eingaben gehen verloren – Trotzdem zu Pull wechseln“ blieb stehen, wenn man stattdessen weitertippte oder speicherte, und erschien dann beim neuen, leeren Training. Gilt jetzt wie die Rückfragen aus A26 nur für den direkt folgenden Tipp.
- [x] A29 (erledigt 2026-12-09) Verlauf: „Wirklich löschen?“ stand nach dem Antippen eines zweiten Trainings weiter beim ersten (dort löschte der nächste Tipp aber nicht) und blieb auch nach einem Seitenwechsel stehen. Jetzt fragt nur der zuletzt angetippte Knopf, beim Verlassen des Verlaufs wird zurückgesetzt.
- [x] A30 (erledigt 2026-12-10) Pausen-Timer nennt nach dem letzten Satz einer Übung die nächste Übung mit offenen Sätzen (statt stur die nächste im Plan, auch wenn schon erledigt).
- [x] A31 (erledigt 2026-12-10) Pausen-Timer: Löschen eines früheren Satzes („−“) während der Pause verschiebt die Satz-Zuordnung mit.
- [x] A32 (erledigt 2026-12-10) „Training speichern“ fragt einmal nach, wenn bei einem Satz ein Gewicht, aber keine Wdh. steht (fiel sonst still weg).
- [ ] A33 Idee: Stillstand erkennen – hat sich eine Übung über 3 Trainings weder im Gewicht noch in den Wdh. verbessert, in der vorhandenen „Letztes Mal“-Zeile statt des Ziels z. B. „→ seit 3 Trainings gleich – Schlaf/Essen prüfen oder Gewicht kurz −10 %“ anhängen (nur grauer Text). Vorher mit Livio klären, ob er so einen Hinweis will.
- [ ] A27 Einzelnen Satz mit „−“ löschen geht ohne Rückfrage (nur ein Satz, meist gewollt). Beobachten – falls es Livio passiert: rückgängig machen statt Rückfrage (→ B13).
- [ ] A24 Wochenrückblick per Push (Edge Function) ohne Aufwärmsätze zählen – erst beim nächsten nötigen Edge-Function-Deploy mitnehmen (Rest von A22).
- [x] A17 (erledigt 2026-12-11, ohne neues Wasser-Format) Wasser beim Zusammenführen: Bisher gewann der Tageswert der Seite, auf der *irgendetwas* zuletzt geändert wurde – ein Gerät mit veraltetem Wasserstand von heute (z. B. Laptop, auf dem nur der Plan geändert wurde) konnte die Einträge vom Handy überschreiben. Jetzt hat jeder Tag einen eigenen Zeitstempel (`wst`), die zuletzt geänderte Seite gewinnt pro Tag. Gleichzeitiges Eintragen auf zwei Geräten ohne Internet am selben Tag wird weiterhin nicht summiert (selten).
- [x] A34 (erledigt 2026-12-11) Pausen-Timer: Satz löschen während der Pause – „danach: Satz …“ wird neu berechnet (stand nach A31 eine Nummer zu hoch); wird genau der Satz der Pause gelöscht, startet der nächste eingetragene Satz eine neue Pause (vorher nicht).
- [x] A35 (erledigt 2026-12-12) Backup einspielen holt versehentlich gelöschte Trainings zurück: Trainings aus dem Backup, deren ID in der Lösch-Liste steht (auf dem Gerät oder erst beim nächsten Sync vom Server), bekommen eine neue ID, statt sofort wieder gelöscht zu werden. Offen bleibt A11 (Server-Trainings, die nicht im Backup sind, bleiben erhalten).
- [x] A36 (erledigt 2026-12-12) Plan umsortieren legte einen Entwurf ohne Sätze neu an – Notiz, gewähltes Datum und entfernte Übungen gingen verloren. Jetzt nur neue Reihenfolge.
- [x] A37 (erledigt 2026-12-13) App-Start bei schwachem Empfang: Nach höchstens 3,5 s startet die gespeicherte App, statt auf das Netz zu warten. Neuere Version wird im Hintergrund gespeichert.
- [x] A38 (erledigt 2026-12-13) Service Worker speichert keine Fehlerseiten (404/500) mehr als App. Neue Versionen werden frisch geholt (nicht aus dem Browser-Cache).
- [x] A39 (erledigt 2026-12-13) Synchronisierung bricht eine hängende Verbindung nach 30 s ab und versucht es erneut, statt bis zum Neustart blockiert zu sein.
- [x] A40 (erledigt 2026-12-14) Abmelden beendet den laufenden Pausen-Timer (auch den Server-Eintrag für die Push-Mitteilung) und löscht die gemerkte Übung im Fortschritts-Diagramm.
- [x] A41 (erledigt 2026-12-15) Ein einzelnes Training mit kaputten Feldern (fehlendes Datum, unbekannter Tag, Zahl-ID, `null`-Satz) legte die ganze App lahm. Wird jetzt beim Laden repariert, ohne Werte zu verlieren; Wasser-Werte als Text werden zur Zahl.
- [x] A42 (erledigt 2026-12-15) Plan sortieren: veraltete Reihenfolge (Plan während des Ziehens per Sync geändert) wird verworfen statt eine Übung zu verlieren.
- [x] A43 (erledigt 2026-12-16) Training nachtragen: „Letztes Mal“, graue Vorschlagswerte, Steigerung und die Rückfrage „Gewicht fehlt“ beziehen sich bei einem Datum vor heute nur auf Trainings vor diesem Datum. Wird beim Ändern des Datums sofort neu angezeigt.
- [ ] A44 Idee: Fortschritts-Diagramm und „Zuletzt“ im Plan sind unabhängig vom Entwurf-Datum (gewollt). Prüfen, ob die Push-Erinnerung „Training fällig“ ein nachgetragenes Training mit altem Datum richtig einordnet (Edge Function, nur beim nächsten nötigen Deploy).
- [x] A45 (erledigt 2026-12-17) Pausen-Leiste: Text („danach: …“) wird nach „+ Satz“, Übung entfernen/hinzufügen und Aufwärmsatz markieren neu berechnet (stand vorher veraltet, auch in der Push-Mitteilung).
- [x] A46 (erledigt 2026-12-17) Beschädigter Trainings-Entwurf im Handy-Speicher wird beim Start repariert statt die App lahmzulegen.
- [x] A47 (erledigt 2026-12-18) Tageswechsel bei offener App: Wasser, „Diese Woche“, Statistik-Woche und Datum eines leeren Entwurfs zeigten nach Mitternacht (App im Hintergrund geblieben) weiter den Vortag. Jetzt Neuzeichnen beim Zurückkehren bzw. jede Minute, nie mitten im Eintippen.
- [ ] A48 Frage an Livio: Steigerungs-Vorschlag bei Kurzhantel-Übungen (Schrägbank KH, Schulterdrücken KH, Seitheben, Hammercurls) rechnet +2,5 kg bzw. +1 kg – in vielen Gyms gibt es Kurzhanteln nur in 2-kg-Schritten (z. B. 24 → 26 kg), dann wäre „→ heute 26,5 kg“ nicht machbar. Welche Abstufung haben die Kurzhanteln in deinem Gym? Danach passend runden (Logik, kein Design).
- [x] A49 (erledigt 2026-12-19) Dieselbe Übung zweimal im Training (z. B. Seitheben am Ende nochmal als Finisher): Die Pause merkt sich jetzt auch, das wievielte Vorkommen gemeint ist. „danach: …“, Satz löschen/hinzufügen und Übung entfernen beziehen sich auf den richtigen Block.
- [x] A50 (erledigt 2026-12-20) Dieselbe Übung zweimal im Training (Finisher): „Letztes Mal“, graue Vorschlagswerte und Steigerung/Ziel je Block statt aus beiden Blöcken zusammen; zweiter Block mit Steigerung nur bei zweiter Plan-Zeile. Verlauf-Volumen robust bei fehlendem Gewicht.
- [x] A51 (erledigt 2026-12-21) Dieselbe Übung zweimal im Plan: ✕ beim Finisher im Training entfernte auch den ersten Block (bzw. schob ihn ausgefüllt ans Ende), ✕ beim ersten Block auch den Finisher. Jetzt wird je Vorkommen gemerkt.
- [x] A52 (erledigt 2026-12-22) Plan-Seite: Zeile einer doppelt vorhandenen Übung löschen oder verschieben rechnet im Training-Entwurf mit um, welcher Block per ✕ entfernt ist, welche eingetragenen Sätze zu welcher Zeile gehören und wohin die laufende Pause gehört.
- [x] A53 (erledigt 2026-12-22) Performance: Zahlen-/Datums-Formatierer einmal anlegen statt bei jedem Wert – Neuzeichnen mit 450 Trainings 300 → 40 ms, Anzeige zeichengenau gleich.
- [ ] A54 Idee: Kalender-Datei (.ics) bekommt bei jedem Herunterladen neue Termin-IDs – wer sie nach einer Plan-Änderung erneut importiert, hat die Termine doppelt. Feste IDs je Wochentag (z. B. `forge-MO@forge`) würden in Google Kalender die alten Termine ersetzen. Vorher klären, ob Livio die .ics überhaupt nutzt (Push-Erinnerungen sind Standard).
- [x] A55 (erledigt 2026-12-23) Entwurf von einem früheren Tag (Speichern vergessen, Tage später weiter eingetragen) wurde still unter dem alten Datum gespeichert. Jetzt einmalige Rückfrage beim Speichern, außer das Datum wurde bewusst gewählt.
- [x] A56 (erledigt 2026-12-23) Verlauf: doppelte Übung (Finisher) als eigene Zeile statt mit dem ersten Block vermischt.
- [x] A57 (erledigt 2026-12-24) Gewichte mit bis zu 2 Nachkommastellen anzeigen (Kabel-/Maschinenstapel 11,25 / 26,25 kg wurden als „11,3“/„26,3“ angezeigt, auch im grauen Vorschlagsfeld). Wasser- und Volumen-Anzeigen unverändert (→ B22).
- [x] A58 (erledigt 2026-12-25) Wasserziel sofort aktualisieren, wenn Körpergewicht (Ernährungsrechner) oder Trainingstage (Plan) geändert werden – vorher zeigten Wasser-Karte und Startseite bis zum nächsten Neustart/Sync das alte Ziel.
- [x] A59 (erledigt 2026-12-25) Absicherung Training: Beim Verlassen der Training-Seite ein dort noch aktives Eingabefeld abschließen, und ein Feld, das nicht mehr zum Entwurf passt, löst Neuzeichnen statt Absturz aus (z. B. Plan-Zeile entfernt, während das Feld den Fokus hatte – in Chrome nicht möglich, auf dem iPhone nicht sicher ausgeschlossen).
- [ ] A60 Idee: Wasser-Push (Edge Function) rechnet das Tagesziel selbst – prüfen, ob es dieselbe Formel (35 ml/kg, +0,5 l Trainingstag, gelerntes Ziel, eigenes Ziel) nutzt wie die App. Nur beim nächsten nötigen Edge-Function-Deploy.
- [x] A61 (erledigt 2026-12-26) Laufen: Pace auf ganze Sekunden runden (vorher z. B. „5:60 /km“ statt „6:00“, in Liste, Startseite und Ø-Pace), Ø-Pace (30 Tage) nur aus Läufen mit Distanz, „Letzter Lauf“ ohne Distanz zeigt die Dauer statt „0 km“.
- [x] A62 (erledigt 2026-12-27) Route eines Laufs: Ladefehler (offline, Funkloch, Server, >20 s) zeigt „Route konnte gerade nicht geladen werden … zu- und wieder aufklappen“ (gleicher grauer Text an derselben Stelle), erneutes Aufklappen lädt nach. „Keine Route vorhanden“ nur noch, wenn der Server wirklich keine Route liefert.
- [x] A63 (erledigt 2026-12-28) Laufen-Liste ohne Empfang: Netzfehler (offline, Funkloch, >20 s) zeigt keine „Laden fehlgeschlagen: Failed to fetch“-Meldung mehr, solange gespeicherte Läufe da sind; ohne gespeicherte Läufe ein verständlicher Hinweis. Beim Wiederverbinden bzw. Zurückkehren in die App wird still nachgeladen. Echte Serverfehler werden weiter angezeigt.
- [x] A64 (erledigt 2026-12-29) Garmin-Synchronisierung ohne Empfang (offline oder Edge Function nicht erreichbar) wird gemerkt und beim Wiederverbinden bzw. Zurückkehren in die App automatisch nachgeholt; Hinweis „… wird automatisch nachgeholt, sobald wieder Empfang da ist“ verschwindet danach. Echte Serverfehler (z. B. Garmin-Login) werden weiter angezeigt und nicht automatisch wiederholt.
- [x] A65 (erledigt 2026-12-30) Hängt ein Aufruf der Garmin-Synchronisierung (Funkloch mitten im Abruf, Antwort kommt nie), gibt die App nach 90 s je Aufruf auf, gibt den Knopf wieder frei und holt die Synchronisierung wie bei A64 automatisch nach („Keine Antwort (schwacher Empfang?) – … automatisch nachgeholt …“). Geprüft: Die Edge Function speichert per upsert über die Aktivitäts-ID, ein doppelter Aufruf legt nichts doppelt an.
- [x] A66 (erledigt 2026-12-31) Pausen-Eintrag für die Push-Mitteilung: nacheinander, Zeitlimit 10 s, Wiederholung nach Fehler, Nachholen beim Wiederverbinden, keine verspätete Meldung abgelaufener Pausen; Erinnerungen ein-/ausschalten mit Zeitlimit. Geprüft: Fortschritts-Diagramm nutzt keine Server-Aufrufe, alle anderen Supabase-Aufrufe haben jetzt ein Zeitlimit (Login/Registrieren laufen über die Supabase-Bibliothek).
- [ ] A67 Idee: Login/Registrieren/Passwort-Link (Supabase-Auth) haben kein eigenes Zeitlimit – bei Funkloch bleibt „Anmelden“ evtl. lange gesperrt. Prüfen, ob die Supabase-Bibliothek selbst abbricht; sonst gleiches Muster wie A65.
- [ ] A5 Code in mehrere Dateien aufteilen (ohne Build-Schritt, ES-Module), Verhalten unverändert.

## B – braucht Go (Design)
- [x] B1 **FREIGEGEBEN** – erledigt 2026-11-27: Fortschritts-Diagramm pro Übung (geschätztes Max. / schwerster Satz über Zeit) auf der Statistik-Seite.
- [x] B2 **FREIGEGEBEN** – erledigt 2026-11-26: Pausen-Timer nach jedem Satz (schwebende Leiste mit Countdown, Vibration).
- [ ] B3 Persönliche Rekorde mit kleiner Meldung.
- [ ] B4 Körpergewicht-Tracker mit Wochenschnitt und Kalorien-Anpassung.
- [ ] B5 Eiweiß-Zähler mit Schnell-Buttons für die Mealprep-Gerichte.
- [ ] B7 Datum im Training sichtbarer: Steht ein anderes Datum als heute im Feld, darunter ein kleiner Hinweis „Nicht heute – richtig?“ mit Knopf „Heute“.
- [ ] B6 Steigerungs-Vorschlag hervorheben: „→ heute 82,5 kg“ als kleines farbiges Etikett (Akzentfarbe) statt grauer Text, und auf Tippen das Gewicht in alle Sätze übernehmen.

- [ ] B8 Sync-Warnung auf der Startseite: Wenn die Synchronisierung seit über 1 Stunde fehlschlägt, oben auf der Startseite ein kleiner Hinweis im vorhandenen „msg“-Stil „Nicht synchronisiert seit HH:MM – Daten sind auf dem Handy sicher“ mit Knopf „Erneut versuchen“ (aktuell steht der Fehler nur im Konto-Bereich und unten im Menü).

- [ ] B9 Eigene Übung bearbeiten (statt A10): Im Plan neben jeder eigenen Übung ein kleiner ✎-Knopf; Tippen öffnet darunter eine Zeile wie beim Anlegen (Name, Hauptmuskel, Schalter „Grundübung“ und „Körpergewicht“) mit „Speichern“. Alte Trainings behalten ihre Werte.

- [ ] B10 Gewicht aus letztem Mal übernehmen: In jeder Übung neben „+ Satz“ ein kleiner Knopf „Wie letztes Mal“, der die grauen Vorschlagswerte (Gewicht) in alle leeren Gewichtsfelder schreibt – spart Tippen und verhindert vergessene Gewichte.

- [x] B11 **FREIGEGEBEN** – erledigt 2026-12-01: Name „Forge“, Logo Tyr-Rune ᛏ. Ursprünglicher Vorschlag: Neuer Name + neues Logo (Wunsch von Livio, 2026-12-01 – „nicht Gymlog“): In einer Zusammenfassung 4–6 Namensvorschläge (kurz, deutsch/englisch, passend zu Krafttraining + Laufen + Ernährung) und 2–3 Logo-Skizzen im Farbschema „Nebel“ zeigen. Erst nach Livios Wahl umsetzen: App-Name im Kopf/Menü, <title>, manifest (name/short_name), Icons (192/512/apple-touch), Mitteilungs-Titel, README. Hinweis an Livio: Icon/Name auf dem Home-Bildschirm aktualisiert sich evtl. erst nach Neu-Hinzufügen.

- [x] B12 **FREIGEGEBEN** – erledigt 2026-12-04: Aufwärmsatz markieren: In jeder Satzzeile im Training ein kleiner Umschalter „A“ (Aufwärmen) links neben der Satznummer; markierte Sätze werden grau dargestellt, zählen nicht in Statistik, Steigerungs-Vorschlag und Fortschritt, und der Pausen-Timer startet danach nicht. Genauer als die automatische 60-%-Regel.

- [ ] B13 „Rückgängig“ im Training: Nach dem Entfernen einer Übung oder eines Satzes erscheint unten für einige Sekunden ein kleiner Hinweis „Übung entfernt · Rückgängig“ (im Stil der Pausen-Leiste), statt vorher zu fragen – schneller im Gym, trotzdem kein Datenverlust.

- [ ] B14 Notiz pro Übung (z. B. Sitzhöhe, Griffbreite, Kabelhöhe): Unter der „Letztes Mal“-Zeile jeder Übung eine kleine graue Zeile „📝 Sitz 4, Lehne 2“, die man antippt, um sie zu ändern. Bleibt pro Übung gespeichert (nicht pro Training) und erscheint bei jedem Training wieder – spart Herumprobieren an Maschinen.

- [ ] B15 Reihenfolge im Training ändern (Gerät besetzt): In der Kopfzeile jeder Übung im Training zwei kleine Pfeile ↑ ↓ neben dem ✕, die die Übung für dieses Training nach oben/unten schieben (der Plan bleibt unverändert). Der Pausen-Timer nennt danach automatisch die neue Reihenfolge.

- [ ] B16 Notiz vom letzten Mal im Training: Unter den Knöpfen Push/Pull/Legs eine graue Zeile im Stil der „Letztes Mal“-Zeile, z. B. „Notiz vom letzten Push-Tag (Mo, 7. Dez.): Schulter zwickt beim Schrägbank“ – nur wenn beim letzten Training dieses Typs eine Notiz geschrieben wurde. Damit gehen Hinweise an sich selbst (Schmerzen, Technik, Geräte) nicht unter.

- [ ] B17 Offline-Hinweis beim Start: Wurde die App wegen schwachem Empfang aus dem Speicher gestartet (A37), unten in der vorhandenen Statuszeile kurz „Offline-Version gestartet – Daten werden später synchronisiert“ anzeigen. Ändert nur einen Text an bestehender Stelle, aber neue sichtbare Meldung → braucht Go.

- [ ] B18 Zusatzsatz direkt aus der Pausen-Leiste: In der schwebenden Pausen-Leiste neben −15/+15 ein kleiner Knopf „+ Satz“, der bei der gerade trainierten Übung einen weiteren Satz (mit dem Gewicht des letzten Satzes) anhängt – praktisch, wenn es gut läuft und man noch einen Satz machen will, ohne zur Übung zu scrollen.

- [ ] B19 Übersprungene Übungen wiederholen: Wurde im Training eine Plan-Übung per ✕ entfernt (Gerät besetzt), unten bei „Übung hinzufügen“ eine kleine graue Zeile „Entfernt: Kabel-Fliegende · zurückholen“ – ein Tipp holt sie an ihren Platz im Plan zurück, statt sie am Ende neu anzuhängen.

- [ ] B20 Verlauf kürzer: Nur die letzten 20 Trainings anzeigen, darunter ein Knopf „Ältere anzeigen (N)“ im vorhandenen Knopf-Stil. Macht die Verlauf-Seite nach Monaten übersichtlicher und am Handy schneller (die Seite wird nach jedem Speichern neu gezeichnet).

- [ ] B21 Datum-Rückfrage mit Ein-Tipp-Lösung (ergänzt A55): In der Meldung „Das Training hat das Datum … – nicht heute“ zusätzlich ein Knopf „Mit heute speichern“, der das Datum auf heute setzt und direkt speichert – statt erst oben das Datumsfeld zu ändern.

- [ ] B22 Wasser genauer anzeigen: Ein Glas (250 ml) erscheint heute als „0,3 l“, 2,75 l als „2,8 l“, und „noch 0,3 l“ statt „noch 0,25 l“. Vorschlag: Liter mit 2 Nachkommastellen („0,25 / 3,25 l“) oder kleine Mengen in ml („noch 250 ml“). Die große Zahl oben wird dadurch etwas breiter – deshalb Design.

- [ ] B23 Körpergewicht direkt im Training ändern: Im vorhandenen grauen Hinweis bei Körpergewichtsübungen („Körpergewicht (80 kg) wird automatisch gerechnet“) die Zahl antippbar machen – ein kleines Eingabefeld erscheint an der Stelle, Änderung gilt sofort (auch für Wasserziel und Ernährung). Spart den Umweg über die Ernährungs-Seite, wenn man sich morgens gewogen hat.

- [ ] B24 Hinweis, wenn die Pausen-Mitteilung nicht ankommen kann: Konnte die laufende Pause (z. B. ohne Empfang) nicht an den Server gemeldet werden, in der schwebenden Pausen-Leiste ein kleines graues 🔕 neben der Zeit – dann weiß man, dass man bei gesperrtem Handy nicht erinnert wird (verschwindet, sobald nachgemeldet).

## Später – niedrige Priorität (Prio 5, NICHT selbst umsetzen)
Diese Punkte erst angehen, wenn alle A-Punkte erledigt und alle B-Vorschläge umgesetzt oder von Livio abgelehnt sind.
Dann NICHT umsetzen, sondern Livio in der Zusammenfassung einmal fragen, ob er sie jetzt möchte (Wunsch vom 2026-11-27).
- [ ] P5-1 Kalorien-Tracker: Mahlzeiten/Kalorien über den Tag eintragen (passend zum Tagesziel aus dem Ernährungsrechner, Schnell-Einträge für die Mealprep-Gerichte).
  Push-Erinnerung um 09:00, 12:00, 15:00 und 18:00 Uhr: „Hast du schon alle Kalorien eingetragen?“ (über die vorhandene Edge Function, als neue Erinnerungsart unter Plan & Erinnerung ein-/ausschaltbar).
  Hinweis: überschneidet sich mit B5 (Eiweiß-Zähler) – gemeinsam planen.
