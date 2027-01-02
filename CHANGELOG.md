# Änderungsprotokoll

Neueste Einträge oben. Jeder tägliche Verbesserungs-Durchlauf ergänzt hier einen Abschnitt.

## 2027-01-02 – Tippfehler bei Körpergewicht und Wasserziel werden abgefangen
- **Ernährungsrechner (A69):** Vertippte man sich beim Gewicht (z. B. „800“ statt „80“), übernahm die App den Wert ohne Rückfrage. Das Körpergewicht steckt aber nicht nur im Kalorienziel, sondern auch im Wasserziel, in der Wasser-Erinnerung und in jedem gespeicherten Satz einer Körpergewichtsübung (Klimmzüge, Dips: Körpergewicht + Zusatz) – ein Training mit Tippfehler hätte Verlauf und „kg bewegt“ dauerhaft verfälscht. Ein versehentlich geleertes Feld setzte das Gewicht außerdem still auf 75 kg. Jetzt werden nur plausible Werte übernommen (Gewicht 30–300 kg, Größe 100–250 cm, Alter 10–100), sonst erscheint im vorhandenen Meldungs-Stil z. B. „Gewicht „800“ sieht nach Tippfehler aus – bitte zwischen 30 und 300 kg eingeben. Es gilt weiter 80 kg.“ und das Feld zeigt wieder den alten Wert. Kommazahlen wie 82,5 gehen wie bisher
- **Eigenes Wasserziel:** „2500“ (in ml gedacht) wurde zu einem Ziel von 2.500 Litern – auch für die Wasser-Erinnerung. Jetzt gilt 0,5–10 l, sonst derselbe Hinweis; leer = automatisch wie bisher
- **Tests:** 11 neue Prüfungen, jetzt 324 insgesamt. Gegenprobe: Mit dem alten Stand schlagen 6 davon fehl
- Service-Worker-Cache auf gymlog-v65. Kein neues Datenformat, gespeicherte Werte bleiben unverändert, Edge Functions unverändert

## 2027-01-01 – Anmelden und Abmelden klappen auch bei schlechtem Empfang
- **Anmelden mit Zeitlimit (A67):** Anmelden, Registrieren, „Passwort vergessen“ und Passwort ändern laufen über die Supabase-Bibliothek, die selbst kein Zeitlimit hat. Hing die Verbindung (Funkloch), blieb der Knopf für immer gesperrt, bis man die App neu startete. Jetzt gibt die App nach 20 s auf, gibt den Knopf frei und zeigt „Keine Antwort vom Server (schwacher Empfang?) – bitte nochmal versuchen.“ (im vorhandenen Meldungs-Stil). Kommt die Antwort doch noch, wird man ganz normal angemeldet
- **Abmelden ohne Empfang (Fehler):** Beim Prüfen gefunden: Ohne Empfang löschte „Abmelden“ zwar die Daten auf dem Gerät, die Anmeldung selbst blieb aber bestehen (die Bibliothek entfernt sie erst nach einer Antwort des Servers) – man war danach mit leerer App weiter angemeldet, auch nach einem Neustart. Bei hängender Verbindung passierte gar nichts. Jetzt wird die Anmeldung zuerst auf dem Gerät gelöscht und dann dem Server gemeldet (Zeitlimit 20 s). Nebenwirkung: Abmelden betrifft nur noch dieses Gerät – andere Geräte (z. B. Laptop) bleiben angemeldet (vorher wurden alle mit abgemeldet). Die Warnung bei nicht synchronisierten Daten bleibt unverändert
- **Tests:** 5 neue Prüfungen mit der echten Supabase-Bibliothek und simuliertem Server (hängend, offline, normal), jetzt 313 insgesamt. Gegenprobe: Mit dem alten Stand schlagen sie fehl
- Service-Worker-Cache auf gymlog-v64. Kein neues Datenformat, Aussehen unverändert, Edge Functions unverändert

## 2026-12-31 – „Pause vorbei“-Mitteilung kommt auch nach einem Funkloch zuverlässig
- **Pausen-Mitteilung (A66):** Damit „Pause vorbei“ auch bei gesperrtem Handy kommt, meldet die App jede Pause an den Server. Dieser Abgleich hatte drei Lücken: (1) Startete man eine Pause ohne Empfang (Gym-Keller), wurde sie nie nachgemeldet – auch nicht, wenn wenige Sekunden später wieder Netz da war → keine Mitteilung. (2) Ein langsamer Eintrag konnte vom späteren „Pause beendet“ überholt werden; dann lag auf dem Server eine Pause, die es nicht mehr gab → Mitteilung „Pause vorbei“, obwohl man längst weitertrainierte. Ein Serverfehler beim Löschen wurde gar nicht bemerkt. (3) Ein hängender Aufruf hatte kein Zeitlimit. Jetzt laufen die Abgleiche nacheinander, geben nach 10 s auf, werden bei Fehlern nach 30 s wiederholt und beim Wiederverbinden bzw. Zurückkehren in die App nachgeholt. Eine Pause, die schon länger als 1 Minute vorbei ist, wird nicht mehr nachgemeldet (keine verspätete Mitteilung). Abmelden wartet auf einen laufenden Abgleich, damit der Server-Eintrag sicher gelöscht wird
- **Erinnerungen aktivieren/ausschalten:** Hängt dabei die Verbindung, bleibt der Knopf nicht mehr für immer gesperrt (Zeitlimit 20 s, verständliche Meldung „Keine Antwort vom Server (schwacher Empfang?) – bitte nochmal versuchen.“). Ausschalten klappt auch ohne Server-Antwort; die Edge Function räumt den verwaisten Eintrag beim nächsten Versand selbst auf (vorher geprüft: Antwort 404/410 → löschen)
- **Tests:** 7 neue Prüfungen, jetzt 308 insgesamt. Gegenprobe: Mit dem alten Stand schlagen 6 davon fehl
- Service-Worker-Cache auf gymlog-v63. Kein neues Datenformat, Aussehen unverändert, Edge Functions unverändert

## 2026-12-30 – Garmin-Synchronisierung bleibt bei einem Funkloch nicht mehr hängen
- **Hängende Garmin-Synchronisierung (A65):** Riss die Verbindung mitten im Abruf ab, ohne dass das Handy es merkte (typisch: schwaches Netz im Gym-Keller oder unterwegs), kam auf den Aufruf nie eine Antwort. Dann stand „Synchronisiere …“ bzw. „Lade Routen …“ für immer da, der Knopf blieb gesperrt, und auch das automatische Nachholen aus A64 konnte nicht starten – erst ein Neustart der App half. Jetzt gibt die App nach 90 s je Aufruf auf (die Edge Function lädt Routen in Portionen, ein normaler Aufruf ist deutlich schneller), gibt den Knopf frei und zeigt „Keine Antwort (schwacher Empfang?) – Synchronisierung wird automatisch nachgeholt, sobald wieder Empfang da ist.“. Beim Zurückkehren in die App bzw. Wiederverbinden wird nachgeholt. Vorher geprüft: Die Edge Function speichert jede Aktivität über ihre ID (upsert) – läuft der abgebrochene Aufruf auf dem Server doch noch zu Ende, entsteht nichts doppelt. Gleicher Text an derselben Stelle, sonst sieht alles aus wie bisher
- **Tests:** 5 neue Prüfungen, jetzt 301 insgesamt. Gegenprobe: Mit dem alten Stand bleibt der Test beim hängenden Aufruf stehen (genau der Fehler)
- Service-Worker-Cache auf gymlog-v62. Kein neues Datenformat, Edge Functions unverändert

## 2026-12-29 – Garmin-Synchronisierung wird nach einem Funkloch von selbst nachgeholt
- **Garmin-Sync ohne Empfang (A64):** Öffnete man die Laufen-Seite ohne Empfang (oder tippte auf „Mit Garmin synchronisieren“), stand „Offline – Synchronisierung später.“ da – ein „später“ gab es aber nicht: Die Meldung blieb stehen und neue Läufe kamen erst, wenn man selbst nochmal tippte oder die Seite nach 30 min neu öffnete. Brach die Verbindung zur Edge Function ab, stand sogar „Synchronisierung fehlgeschlagen: Failed to send a request …“. Jetzt merkt sich die App den Wunsch und holt die Synchronisierung automatisch nach, sobald wieder Empfang da ist oder man in die App zurückkehrt; der Hinweis lautet „Offline – Synchronisierung wird automatisch nachgeholt, sobald wieder Empfang da ist.“ und verschwindet danach. Echte Fehler (z. B. Garmin-Login abgelaufen) werden wie bisher angezeigt und nicht ständig wiederholt. Gleicher Text an derselben Stelle, sonst sieht alles aus wie bisher
- **Tests:** 7 neue Prüfungen, jetzt 296 insgesamt
- Service-Worker-Cache auf gymlog-v61. Kein neues Datenformat, Edge Functions unverändert

## 2026-12-28 – Laufen-Seite ohne Empfang: keine Fehlermeldung mehr, Läufe kommen von selbst nach
- **Laufen-Liste (A63):** Startete man die App ohne Empfang (Gym-Keller, Flugmodus, Funkloch), stand auf der Laufen-Seite „Laden fehlgeschlagen: TypeError: Failed to fetch“ – obwohl die gespeicherten Läufe darunter ganz normal angezeigt wurden. Die Meldung blieb stehen, bis man von Hand synchronisierte, und neue Läufe kamen erst nach einem Neustart. Jetzt bleibt die Seite bei einem Verbindungsproblem still (die gespeicherte Liste reicht), und sobald wieder Empfang da ist oder man in die App zurückkehrt, werden die Läufe automatisch nachgeladen. Gibt es noch gar keine gespeicherten Läufe, steht ein verständlicher Hinweis da, der nach dem Nachladen von selbst verschwindet. Eine hängende Verbindung gilt nach 20 s als Fehler. Echte Serverfehler (z. B. fehlende Tabelle) werden wie bisher angezeigt. Gleicher grauer Text an derselben Stelle, sonst sieht alles aus wie bisher
- **Robustheit:** Laufen zwei Abrufe gleichzeitig (z. B. App-Start und Wiederverbinden), zählt nur das Ergebnis des neuesten – ein langsamer älterer kann die Liste nicht mehr mit älterem Stand überschreiben. Abmelden verwirft einen noch laufenden Abruf
- **Tests:** 8 neue Prüfungen, jetzt 289 insgesamt
- Service-Worker-Cache auf gymlog-v60. Kein neues Datenformat, Edge Function unverändert

## 2026-12-27 – Lauf-Route wird nach einem Funkloch nachgeladen
- **Route eines Laufs (A62):** Klappte man einen Lauf ohne Empfang auf (Gym-Keller, Flugmodus, schwaches Netz), stand dort „Keine Route vorhanden (z. B. Laufband)“ – obwohl die Route auf dem Server liegt. Erneutes Auf- und Zuklappen half nicht, erst ein Neuzeichnen der Laufen-Seite (z. B. Synchronisieren) oder ein Neustart. Jetzt steht bei einem Lade-Fehler „Route konnte gerade nicht geladen werden (kein Empfang?) – Lauf zu- und wieder aufklappen, um es erneut zu versuchen“, und genau das lädt die Route nach. Eine hängende Verbindung gilt nach 20 s als Fehler. Läufe, für die der Server wirklich keine Route hat (Laufband), zeigen den Hinweis wie bisher. Gleicher grauer Text an derselben Stelle, sonst sieht alles aus wie bisher
- **Tests:** 4 neue Prüfungen, jetzt 281 insgesamt. Gegenprobe: Mit dem alten Stand schlagen 3 davon fehl
- Service-Worker-Cache auf gymlog-v59. Kein neues Datenformat, Edge Function unverändert

## 2026-12-26 – Lauf-Pace stimmt auf die Sekunde
- **Pace-Anzeige (A61):** Die Pace wurde in Minuten und Sekunden getrennt gerundet. Lag ein Lauf z. B. bei 5:59,7 min/km, stand „5:60 /km“ da statt „6:00 /km“ – in der Lauf-Liste, auf der Startseite („Letzter Lauf“) und bei der Ø-Pace der letzten 30 Tage. Jetzt wird zuerst auf ganze Sekunden gerundet. Alle anderen Werte sehen genau aus wie bisher
- **Ø-Pace (30 Tage):** Ein Lauf ohne Distanz (z. B. Laufband ohne km-Angabe) zählte mit seiner Zeit, aber ohne Kilometer in die Durchschnitts-Pace – sie wirkte dadurch deutlich langsamer (Beispiel: 15 km in 80 min + 30 min Laufband → „7:20“ statt „5:20“). Jetzt zählen nur Läufe mit Distanz. Die km-Summen sind unverändert
- **Letzter Lauf ohne Distanz:** Die Startseite zeigte dann „0 km“ und „· –“. Jetzt steht – wie schon in der Lauf-Liste – die Dauer da
- **Tests:** 5 neue Prüfungen, jetzt 277 insgesamt. Gegenprobe: Mit dem alten Stand schlagen alle 5 fehl
- Service-Worker-Cache auf gymlog-v58. Kein neues Datenformat, Layout unverändert, Edge Function unverändert

## 2026-12-25 – Wasserziel stimmt sofort nach Gewichts- oder Trainingstag-Änderung
- **Wasserziel (A58):** Das Tagesziel hängt vom Körpergewicht (35 ml/kg) und davon ab, ob heute Trainingstag ist (+0,5 l). Änderte man das Gewicht im Ernährungsrechner, stand in der Wasser-Karte direkt daneben und auf der Startseite weiter das alte Ziel (z. B. 80 → 90 kg: weiter „2,8 l“ statt „3,3 l“), ebenso nach dem Ändern der Trainingstage auf der Plan-Seite – erst ein Neustart oder die nächste Synchronisierung brachte den richtigen Wert. Jetzt wird das Ziel sofort bzw. beim Öffnen von Start/Ernährung neu berechnet. Auch der Körpergewicht-Hinweis im Training zeigt das neue Gewicht
- **Absicherung Training (A59):** Verlässt man die Training-Seite, während ein Eingabefeld dort noch aktiv ist, wird es jetzt abgeschlossen. Sonst hätte die Training-Seite nach einer Plan-Änderung (z. B. Übung aus dem Plan entfernt) beim Zurückkommen alte Felder zeigen können, deren Eingaben bei der falschen Übung gelandet wären. In Chrome passiert das nie, auf dem iPhone ist es nicht sicher ausgeschlossen. Passt ein Feld trotzdem nicht mehr zum Entwurf, wird die Seite neu gezeichnet statt mit einem Fehler stehenzubleiben
- **Tests:** 8 neue Prüfungen, jetzt 272 insgesamt. Gegenprobe: Mit dem alten Stand schlagen 5 davon fehl. Zusätzlich ca. 3.600 zufällige Bedienschritte im Training (Werte, + Satz, −, A, ✕, Übung hinzufügen, Tag wechseln, Plan sortieren, Neuladen) – einziger Fund war der Fall aus A59 (nur künstlich auslösbar), sonst keine JS-Fehler
- Service-Worker-Cache auf gymlog-v57. Kein neues Datenformat, Aussehen unverändert, Edge Function unverändert

## 2026-12-24 – Gewichte wie 11,25 oder 26,25 kg werden exakt angezeigt
- **Genaue Gewichte (A57):** Alle Gewichte wurden auf eine Nachkommastelle gerundet angezeigt. Viele Kabelzüge und Maschinen haben Stapel in 2,25-kg- oder 1,25-kg-Schritten (z. B. 11,25 / 13,5 / 15,75 kg oder 25 kg + 1,25-kg-Zusatzgewicht). Ein Training mit 26,25 kg erschien dann bei „Letztes Mal“, im Verlauf und im Fortschritts-Diagramm als „26,3“, der Steigerungs-Vorschlag als „→ heute 27,3 kg“ – und vor allem stand im grauen Vorschlagsfeld „26,3“: Wer das abtippte, speicherte ein Gewicht, das es am Gerät gar nicht gibt. Dasselbe bei Unterstützung an der Dip-/Klimmzug-Maschine („KG−11,3“ statt „KG−11,25“). Jetzt werden Gewichte mit bis zu 2 Nachkommastellen gezeigt. Ganze und ,5-Werte (80, 82,5) sehen genau wie bisher aus; gespeichert war schon immer der exakte Wert – es ändert sich nur die Anzeige
- **Tests:** 7 neue Prüfungen, jetzt 264 insgesamt. Gegenprobe: Mit dem alten Stand schlagen 5 davon fehl
- Service-Worker-Cache auf gymlog-v56. Kein neues Datenformat, Layout unverändert (am Handy geprüft: auch „126,25“ passt ins Feld), Edge Function unverändert

## 2026-12-23 – Vergessenes Training landet nicht still unter einem alten Datum
- **Datum-Rückfrage beim Speichern (A55):** Hat man ein Training angefangen, aber nicht gespeichert (z. B. App zugemacht), blieb der Entwurf mit dem Datum dieses Tages stehen. Trug man Tage später das neue Training darin ein, wurde es still unter dem *alten* Datum gespeichert – falscher Tag im Verlauf, in „Diese Woche“, im Fortschritts-Diagramm und beim „Letzten Mal“. Jetzt fragt „Training speichern“ in diesem Fall einmal nach („Das Training hat das Datum Mo., 21. Dez. – nicht heute. Stimmt das?“) mit den bekannten Knöpfen „Trotzdem speichern“ / „Abbrechen“. Wer das Datum oben selbst gewählt hat (Training nachtragen), wird nicht gefragt. Kommt zusätzlich die Frage „Gewicht ohne Wdh.“, erscheinen beide in einer Meldung
- **Verlauf (A56):** Stand dieselbe Übung zweimal im Training (z. B. Seitheben als Finisher), zeigte der Verlauf beide Blöcke in einer Zeile vermischt („10×15 · 10×14 · 6×20“). Jetzt steht der Finisher als eigene Zeile an seiner Stelle – passend zu „Letztes Mal“ je Block (A50). Satzanzahl und kg bewegt unverändert
- **Tests:** 7 neue Prüfungen, jetzt 257 insgesamt. Gegenprobe: Mit dem alten Stand schlägt die Datum-Prüfung fehl
- Service-Worker-Cache auf gymlog-v55. Kein neues Datenformat, Aussehen unverändert (Rückfrage im vorhandenen Meldungs-Stil), Edge Function unverändert

## 2026-12-22 – App bleibt auch mit langer Trainings-Historie flott, Plan ändern bringt doppelte Übung nicht durcheinander
- **Schneller (Performance):** Jede Zahl („82,5“, „7.600 kg bewegt“) und jedes Datum („Mo., 21. Dez.“) wurde bisher mit einem jedes Mal neu angelegten Formatierer geschrieben. Mit wachsender Historie wurde das spürbar: Bei 450 Trainings (ca. 3 Jahre) dauerte das Neuzeichnen nach „Training speichern“, nach dem Synchronisieren oder beim Löschen im Verlauf ca. 300 ms am Laptop – am Handy ein Mehrfaches (kurzes Ruckeln/Hängen). Jetzt werden die Formatierer einmal angelegt: ca. 40 ms, Verlauf allein 265 → 24 ms, Statistik 35 → 8 ms. Die Anzeige ist zeichengenau gleich (per Test über viele Zahlen und 400 Tage geprüft)
- **Doppelte Übung im Plan (A52):** Steht dieselbe Übung zweimal im Plan (z. B. Seitheben als Finisher) und wurde im Training schon ein Block per ✕ weggenommen, konnte eine Änderung auf der Plan-Seite die Blöcke vertauschen: Löschte man dort die erste Seitheben-Zeile, tauchte der im Training entfernte Finisher wieder auf; schob man den Finisher nach oben, landeten schon eingetragene Sätze beim falschen Block. Jetzt rechnet die App beim Löschen/Verschieben einer Plan-Zeile mit um, welcher Block entfernt ist, welche Sätze zu welcher Zeile gehören und zu welchem Block eine laufende Pause gehört. Eingetragene Sätze einer gelöschten Plan-Zeile bleiben als Zusatz-Block erhalten. Übungen, die nur einmal im Plan stehen: alles wie bisher
- **Tests:** 13 neue Prüfungen, jetzt 250 insgesamt. Gegenprobe: Mit dem alten Stand schlagen 6 davon fehl
- Service-Worker-Cache auf gymlog-v54. Kein neues Datenformat, Aussehen unverändert, Edge Function unverändert

## 2026-12-21 – Finisher im Training entfernen nimmt nicht den ersten Block mit
- **Doppelte Übung im Plan (A51):** Steht dieselbe Übung zweimal im Plan (z. B. Seitheben am Anfang und am Ende nochmal als Finisher) und tippte man im Training beim Finisher auf ✕ (keine Kraft mehr, Gerät besetzt), merkte sich die App nur „Seitheben entfernt“. Beim nächsten Neuzeichnen verschwand dadurch auch der erste Seitheben-Block – war er schon ausgefüllt, rutschte er stattdessen ans Ende des Trainings. Umgekehrt nahm das Entfernen des ersten Blocks den Finisher mit. Jetzt merkt sich die App, welcher Block entfernt wurde (erstes Vorkommen wie bisher „seit“, weitere „seit|1“), und nur dieser verschwindet. Übungen, die nur einmal im Plan stehen, und angehängte Zusatzübungen: alles wie bisher
- **Tests:** 8 neue Prüfungen, jetzt 237 insgesamt. Gegenprobe: Mit dem alten Stand schlagen 4 davon fehl
- Service-Worker-Cache auf gymlog-v53. Kein neues Datenformat (nur der lokal gemerkte Trainings-Entwurf kann den Zusatz „|1“ enthalten), Aussehen unverändert, Edge Function unverändert

## 2026-12-20 – „Letztes Mal“ stimmt auch bei einer doppelten Übung (Finisher)
- **Eigene Vergleichswerte je Block (A50):** Steht dieselbe Übung zweimal im Training (z. B. Seitheben am Anfang mit 10 kg und am Ende nochmal als Finisher mit 6 kg), wurden beide Blöcke beim nächsten Mal zusammengeworfen: Beide zeigten „Letztes Mal: 10×15 · 10×15 · 6×20 · 6×18“, die grauen Vorschlagswerte im Finisher zeigten 10 kg statt 6 kg, und beim Finisher stand derselbe Steigerungs-Vorschlag wie beim ersten Block („→ heute 11 kg“). Jetzt hat jeder Block sein eigenes „letztes Mal“: Der erste Block zeigt nur seine Sätze, der Finisher nur die Finisher-Sätze vom letzten Mal (gab es noch nie einen Finisher: „Noch keine Werte“ statt der schweren Werte). Einen Steigerungs-Vorschlag bzw. ein Wdh.-Ziel bekommt der zweite Block nur, wenn die Übung im Plan auch zweimal steht (dann mit dem Wdh.-Bereich der zweiten Zeile) – auch in der Übersicht unter „Als Nächstes“. Trainings mit jeder Übung nur einmal: alles wie bisher
- **Verlauf (Absicherung):** Fehlte bei einem gespeicherten Satz das Gewicht (z. B. aus einer bearbeiteten Backup-Datei), zeigte der Verlauf für das ganze Training „0 kg bewegt“. Jetzt wird nur dieser Satz als 0 gezählt
- **Tests:** 9 neue Prüfungen, jetzt 229 insgesamt. Gegenprobe: Mit dem alten Stand schlagen 7 davon fehl
- Service-Worker-Cache auf gymlog-v52. Kein neues Datenformat, Aussehen unverändert, Edge Function unverändert

## 2026-12-19 – Pausen-Timer bei doppelter Übung (Finisher)
- **Dieselbe Übung zweimal (A49):** Hängt man eine Übung, die schon im Training steht, am Ende nochmal an (z. B. Seitheben als Finisher), merkte sich der Pausen-Timer nur den Namen der Übung. Er bezog sich dann auf den *ersten* Seitheben-Block: Nach Satz 1 des Finishers stand z. B. „danach: Bankdrücken“ statt „danach: Seitheben, Satz 2“, ein Satz beim ersten Block löschen/hinzufügen verschob die Pause des Finishers, und eine Korrektur am Finisher konnte die Pause neu starten. Jetzt merkt sich die Pause auch, das wievielte Vorkommen der Übung gemeint ist. Wird der Block der laufenden Pause entfernt, übernimmt kein anderer Block sie. Eine Pause, die beim Update gerade läuft, funktioniert weiter
- **Tests:** 10 neue Prüfungen, jetzt 220 insgesamt. Gegenprobe: Mit dem alten Stand schlagen 4 davon fehl
- Service-Worker-Cache auf gymlog-v51. Kein neues Datenformat (nur der lokal gespeicherte Pausen-Eintrag bekommt bei doppelten Übungen einen Zusatz), Aussehen unverändert, Edge Function unverändert

## 2026-12-18 – Neuer Tag wird angezeigt, auch wenn die App offen geblieben ist
- **Tageswechsel (A47):** Blieb die App über Nacht offen oder im Hintergrund (typisch: Handy am Abend gesperrt, am Morgen wieder entsperrt, ohne dass die App neu startet), zeigte sie weiter den Vortag: auf der Startseite z. B. „2,5 / 3 l“ Wasser von gestern statt 0, am Montag in „Diese Woche“ noch die Trainings der Vorwoche, und die Statistik zeigte die alte Woche. Erst ein Tipp auf „+ 250 ml“ oder ein Neustart brachte den richtigen Stand. Jetzt merkt die App den neuen Tag beim Zurückkehren (und jede Minute, falls sie über Mitternacht offen ist) und zeichnet alles neu. Ein noch leerer Trainings-Entwurf bekommt das heutige Datum. Wer gerade etwas eintippt, wird nicht unterbrochen: Ein angefangenes Training behält Werte und Datum, im Plan wird erst nach der Eingabe aktualisiert
- **Tests:** 7 neue Prüfungen (mit vorgestellter Uhr über Mitternacht und Wochenwechsel), jetzt 210 insgesamt. Gegenprobe: Mit dem alten Stand schlagen 3 davon fehl
- Service-Worker-Cache auf gymlog-v50. Kein neues Datenformat, Aussehen unverändert, Edge Function unverändert

## 2026-12-17 – Pausen-Leiste stimmt auch nach einem Zusatzsatz
- **Pausen-Leiste (A45):** Die Leiste nannte den nächsten Satz nur in dem Moment, in dem die Pause startete. Tippte man danach auf „+ Satz“ (z. B. noch ein Zusatzsatz Bankdrücken, weil es gut lief), stand weiter „danach: Schrägbankdrücken“ – auch in der Push-Mitteilung bei gesperrtem Handy. Dasselbe beim Entfernen der nächsten Übung (Gerät besetzt), beim Hinzufügen einer Übung oder beim Markieren eines Aufwärmsatzes. Jetzt wird der Text sofort neu berechnet, z. B. „danach: Bankdrücken, Satz 5“. Die Pause selbst läuft unverändert weiter
- **Trainings-Entwurf (A46):** Ein beschädigter, auf dem Handy gemerkter Trainings-Entwurf (z. B. nach einem Speicherfehler) konnte die ganze App beim Start lahmlegen. Er wird jetzt beim Laden repariert, eingetragene Werte bleiben erhalten; ist er unbrauchbar, startet ein neuer Entwurf. Kommt im Alltag praktisch nie vor – reine Absicherung
- **Tests:** 12 neue Prüfungen, jetzt 203 insgesamt. Gegenprobe: Mit dem alten Stand schlagen die Prüfungen zur Pausen-Leiste fehl
- Service-Worker-Cache auf gymlog-v49. Kein neues Datenformat, Aussehen unverändert, Edge Function unverändert

## 2026-12-16 – Training nachtragen vergleicht mit dem richtigen „letzten Mal“
- **Nachtragen (A43):** Wurde ein vergessenes Training nachgetragen (Datum oben auf einen früheren Tag gestellt), zeigten „Letztes Mal“, die grauen Vorschlagswerte und der Steigerungs-Vorschlag trotzdem das neueste Training – also eines, das *nach* dem nachgetragenen Tag lag. Beispiel: Montag vergessen, am Freitag nachgetragen → als Vergleich stand das Mittwochs-Training mit schwererem Gewicht da, und der Vorschlag „→ heute X kg“ passte nicht. Jetzt zählen bei einem Datum vor heute nur Trainings vor diesem Datum; beim Wechsel des Datums wird sofort neu angezeigt (am Handy direkt nach der Auswahl, mit Tastatur beim Verlassen des Felds, ohne dass ein angetipptes Feld oder ein Knopf verloren geht). Mit dem heutigen Datum ändert sich nichts. Auch die Rückfrage „Gewicht fehlt“ richtet sich nach demselben Vergleichstraining
- **Tests:** 9 neue Prüfungen, jetzt 191 insgesamt. Gegenprobe: Mit dem alten Stand schlagen 3 davon fehl
- Service-Worker-Cache auf gymlog-v48. Kein neues Datenformat, Aussehen unverändert, Edge Function unverändert

## 2026-12-15 – Ein beschädigtes Training legt die App nicht mehr lahm
- **Kaputte Trainingsdaten reparieren (A41):** Fehlte bei einem einzigen gespeicherten Training das Datum, stand ein unbekannter Tag (z. B. „Beine“ statt „legs“), war die ID eine Zahl oder stand ein leerer Eintrag (`null`) zwischen den Sätzen, startete die ganze App nicht mehr (leere Seiten, nichts eintragbar) – auf jedem Gerät, sobald die Synchronisierung diesen Stand geholt hat. Das passiert nie durch normale Bedienung, kann aber durch eine Änderung direkt in Supabase oder eine bearbeitete Backup-Datei entstehen. Jetzt repariert die App solche Trainings beim Laden, ohne Werte wegzuwerfen: fehlendes Datum = Tag, an dem das Training gespeichert wurde (steckt in der ID), Datum mit Uhrzeit wird auf den Tag gekürzt, unbekannter Tag wird aus den Übungen erkannt (alter Wert bleibt im Feld `t0`), Zahl-IDs werden Text, fehlende IDs bekommen eine feste ID aus dem Inhalt (auf allen Geräten gleich, also keine Doppelten), leere Satz-Einträge fallen weg. Wasser-Werte, die als Text gespeichert sind, werden zur Zahl (sonst hätte „+250 ml“ aus „1500“ „1500250“ gemacht)
- **Plan sortieren (A42):** Kam während des Ziehens einer Übung im Plan eine Änderung vom Server (anderes Gerät), konnte die alte Reihenfolge nicht mehr passen – eine Übung fiel aus dem Plan und die Plan-Seite blieb hängen. Jetzt wird eine veraltete Reihenfolge verworfen und der Plan neu angezeigt
- **Tests:** 12 neue Prüfungen, jetzt 182 insgesamt. Gegenprobe: Mit dem alten Stand schlagen sie fehl
- Service-Worker-Cache auf gymlog-v47. Kein neues Pflicht-Feld (`t0` nur bei reparierten Trainings), Edge Function unverändert

## 2026-12-14 – Abmelden beendet auch eine laufende Pause
- **Pause beim Abmelden (A40):** Lief beim Abmelden gerade ein Pausen-Timer, blieb er auf dem Gerät gespeichert und lief nach dem Abmelden (oder für die nächste Person am Gerät) weiter. Außerdem blieb der Pausen-Eintrag auf dem Server stehen, sodass später noch eine Mitteilung „Pause vorbei“ kommen konnte. Jetzt beendet „Abmelden“ die Pause, löscht den Server-Eintrag noch vor dem Abmelden und schließt die Mitteilung „Pause läuft“. Auch die im Fortschritts-Diagramm gemerkte Übung wird zurückgesetzt. Für Livio im Alltag ändert sich nichts – wichtig nur, wenn sich jemand auf einem geteilten Gerät abmeldet
- **Tests:** 5 neue Prüfungen, jetzt 170 insgesamt. Gegenprobe: Mit dem alten Stand schlagen 3 davon fehl
- Service-Worker-Cache auf gymlog-v46. Kein neues Datenformat, Edge Function unverändert

## 2026-12-13 – App startet auch bei schlechtem Empfang schnell, Synchronisierung bleibt nicht mehr hängen
- **App-Start bei schlechtem Empfang (A37):** Beim Öffnen fragte die App immer zuerst das Internet nach einer neuen Version und wartete darauf ohne Zeitlimit. Bei sehr schwachem Netz (Gym-Keller, Umkleide), das nicht ganz weg ist, blieb der Bildschirm so lange weiß, bis der Browser aufgab – oft 30 s oder mehr. Jetzt startet die gespeicherte App nach spätestens 3,5 s. Eine neuere Version, die später doch noch ankommt, wird im Hintergrund gespeichert und gilt beim nächsten Öffnen. Mit gutem Netz ändert sich nichts
- **Fehlerseite statt App (A38):** Lieferte GitHub Pages einmal eine Fehlerseite (z. B. 404/500 während einer Störung), speicherte der Service Worker diese als „die App“. Danach startete die App auch offline nur noch mit dieser Fehlerseite, bis das Netz wieder ging. Jetzt werden nur echte Seiten gespeichert, und bei einer Fehlerseite startet die gespeicherte App. Beim Einspielen einer neuen Version wird außerdem immer die frische Seite geholt, nicht eine bis zu 10 min alte Kopie aus dem Browser-Cache
- **Synchronisierung hängt nicht mehr (A39):** Riss die Verbindung mitten im Synchronisieren ab, ohne dass ein Fehler kam (typisch bei schwachem Empfang), wartete die App für immer. Bis zum Neustart lief dann keine Synchronisierung mehr, auch nicht nach „Training speichern“ oder „Jetzt synchronisieren“. Jetzt bricht sie nach 30 s ab, meldet „Keine Verbindung zum Server“ und versucht es automatisch erneut. Alle Daten bleiben wie bisher sicher auf dem Gerät, bis der Upload klappt
- **Tests:** 11 neue Prüfungen (Fehlerseite, langsames Netz, hängende Synchronisierung), jetzt 165 insgesamt. Gegenprobe: Mit dem alten Service Worker schlagen die neuen Prüfungen fehl
- Service-Worker-Cache auf gymlog-v45. Kein neues Datenformat, Edge Function unverändert

## 2026-12-12 – Gelöschte Trainings per Backup zurückholen, Notiz bleibt beim Umsortieren
- **Backup einspielen (A35):** Wurde ein Training versehentlich im Verlauf gelöscht, ließ es sich bisher auch mit einem Backup nicht zurückholen: Nach dem Einspielen war es kurz da, die Synchronisierung löschte es aber sofort wieder, weil der Server sich die Löschung merkt. Jetzt bekommen solche Trainings beim Einspielen eine neue ID (z. B. `k1` → `k1r`) und bleiben erhalten – auch wenn die Löschung auf einem anderen Gerät passiert ist und dieses Gerät sie erst beim nächsten Synchronisieren erfährt. Die Meldung sagt „Backup eingespielt ✓ – 1 gelöschtes Training wiederhergestellt“. Danach lässt sich das Training ganz normal wieder löschen. Kein neues Datenformat, Edge Function unverändert
- **Plan umsortieren (A36):** Wurde im Plan die Reihenfolge der Übungen geändert, während auf der Training-Seite ein Entwurf ohne eingetragene Sätze lag, wurde der Entwurf komplett neu angelegt – eine schon geschriebene Notiz, ein bewusst gewähltes Datum (Training nachtragen) und entfernte Übungen gingen still verloren. Jetzt übernimmt der Entwurf nur die neue Reihenfolge, alles andere bleibt
- **Tests:** 10 neue Prüfungen, jetzt 154 insgesamt
- Service-Worker-Cache auf gymlog-v44

## 2026-12-11 – Wasser geht beim Synchronisieren nicht mehr verloren, Pausen-Leiste nach Satz löschen richtig
- **Wasser (A17):** Beim Zusammenführen zweier Geräte gewann bisher der Wasserstand der Seite, auf der zuletzt *irgendetwas* geändert wurde. Beispiel: Auf dem Handy 1,5 l eingetragen, danach auf dem Laptop (der noch 0,5 l von heute kannte) nur den Plan geändert → nach dem Synchronisieren stand wieder 0,5 l da, und die Wasser-Erinnerung meldete sich unnötig. Jetzt merkt sich die App pro Tag, wann das Wasser zuletzt geändert wurde, und dieser Wert gewinnt – auch Korrekturen nach unten (−250 ml). Neues optionales Feld `wst` (Tag → Zeitpunkt); das Wasser selbst bleibt im bisherigen Format, die Edge Function und alte Backups funktionieren unverändert
- **Pausen-Timer (A34):** Wurde während einer Pause ein früherer Satz derselben Übung gelöscht, stand in der Leiste weiter „danach: Satz 4“, obwohl jetzt Satz 3 dran war (Rest von A31). Jetzt wird der Text neu berechnet – auch wenn der letzte leere Satz gelöscht wird (dann steht die nächste Übung da). Löscht man genau den Satz, zu dem die Pause gehört (z. B. versehentlich eingetragen), läuft die Pause weiter, und der nächste eingetragene Satz startet wie gewohnt eine neue Pause (vorher startete er keine)
- **Tests:** 13 neue Prüfungen, jetzt 144 insgesamt
- Service-Worker-Cache auf gymlog-v43

## 2026-12-10 – Kein vergessener Satz mehr, Pausen-Timer nennt die richtige nächste Übung
- **Wdh. vergessen (A32):** Stand bei einem Satz schon das Gewicht, aber keine Wiederholungen (z. B. Gewicht vor dem Satz eingetippt, Wdh. danach vergessen), fiel dieser Satz beim Speichern still weg – und „Letztes Mal“ sowie der Steigerungs-Vorschlag stimmten beim nächsten Mal nicht. Jetzt fragt „Training speichern“ einmal nach: „Bei „Bankdrücken“ steht in Satz 3 ein Gewicht, aber keine Wdh. …“ mit „Trotzdem speichern / Abbrechen“ (gleicher Hinweis-Stil wie die anderen Rückfragen). Abbrechen lässt alles stehen, damit man die Wdh. nachtragen kann. Leere Aufwärmsätze (A) lösen keine Frage aus
- **Pausen-Timer (A30):** Nach dem letzten Satz einer Übung nannte die Pausen-Leiste stur die Übung, die im Plan darunter steht – auch wenn die schon erledigt war (z. B. weil ein Gerät besetzt war und die Reihenfolge getauscht wurde). Jetzt steht dort die nächste Übung, die noch offene Sätze hat; übersprungene Übungen weiter oben kommen danach dran. Ist alles erledigt: „letzter Satz geschafft“
- **Pausen-Timer (A31):** Wurde während einer Pause ein früherer Satz derselben Übung mit „−“ gelöscht, verlor der Timer die Zuordnung zu seinem Satz – eine Korrektur der Wdh. startete die Pause dann neu. Behoben
- **Tests:** 11 neue Prüfungen, jetzt 131 insgesamt
- Service-Worker-Cache auf gymlog-v42

## 2026-12-09 – Keine veralteten Rückfragen mehr
- **Typwechsel-Frage (A28):** Tippte man im Training mit eingetragenen Sätzen auf einen anderen Tag (z. B. Pull), erschien „Deine Eingaben gehen verloren – Trotzdem zu Pull wechseln“. Machte man stattdessen einfach weiter oder speicherte das Training, blieb diese Frage stehen – und stand danach sogar beim neuen, leeren Training. Jetzt gilt sie wie die anderen Rückfragen (A26) nur für den direkt folgenden Tipp; jeder andere Tipp oder ein Tipp auf den aktuellen Tag schließt sie, ohne etwas zu verändern
- **Verlauf (A29):** Hatte man bei einem Training „Löschen“ angetippt und danach bei einem anderen, stand beim ersten weiter „Wirklich löschen?“, obwohl der nächste Tipp dort nicht löschte. Jetzt fragt nur der zuletzt angetippte Knopf nach, und beim Verlassen des Verlaufs wird die Rückfrage zurückgesetzt – ein alter Tipp führt nie später zu einem Löschen mit nur einem Tipp
- **Tests:** 8 neue Prüfungen, jetzt 120 insgesamt
- Service-Worker-Cache auf gymlog-v41

## 2026-12-08 – Keine Eingaben mehr durch einen Fehltipp verlieren
- **Rückfrage vor dem Löschen (A26):** Im Training reichte ein einziger Tipp, um eingetragene Sätze still zu verwerfen: „Neu aus Plan laden“ löschte alle Eingaben des Trainings, das ✕ neben einer Übung ihre Sätze. Jetzt fragt die App vorher nach – im selben Hinweis-Stil wie beim Wechsel zwischen Push/Pull/Legs („… gehen verloren. Trotzdem entfernen / Abbrechen“). Ist noch nichts eingetragen, geht alles wie bisher ohne Rückfrage
- Auch eine geschriebene Notiz zählt jetzt als Eingabe: Der Wechsel zu einem anderen Tag fragt nach, statt die Notiz still zu löschen
- **Tests:** 9 neue Prüfungen, jetzt 112 insgesamt
- Service-Worker-Cache auf gymlog-v40

## 2026-12-07 – Training-Seite nach dem Speichern wieder richtig
- **Fehler behoben (A25):** Nach „Training speichern“ blieb die Training-Seite auf dem alten Stand stehen – öffnete man sie (ohne die App neu zu laden) wieder, stand dort z. B. noch der Push-Tag mit den gerade gespeicherten Gewichten, obwohl intern schon der Pull-Tag vorbereitet war. Tippte man dann Werte ein, landeten sie bei anderen Übungen als angezeigt (z. B. Bankdrücken-Feld → Klimmzüge). Ursache: Der Speichern-Knopf hatte noch den Fokus, und die App zeichnet das Formular absichtlich nicht neu, solange man darin tippt. Jetzt wird das Formular nach dem Speichern sofort neu gezeichnet und beim Öffnen der Training-Seite immer aus dem aktuellen Entwurf aufgebaut (nie mitten im Eintippen). Gespeicherte Trainings waren nicht betroffen
- **Tests:** 4 neue Prüfungen, jetzt 103 insgesamt
- Service-Worker-Cache auf gymlog-v39

## 2026-12-06 – Wdh.-Ziel bis zur nächsten Steigerung, Verlauf ohne Aufwärmsätze
- **Wdh.-Ziel (A23, doppelte Progression):** Bisher stand in der „Letztes Mal“-Zeile nur dann etwas, wenn eine Steigerung fällig war („→ heute 82,5 kg probieren“). Jetzt steht sonst „→ Ziel: 8 Wdh. in allen Sätzen“ – also genau, was heute geschafft werden muss, damit beim nächsten Mal mehr Gewicht kommt. Gleicher grauer Text, auch unter „Zuletzt:“ auf der Übersicht. Nur bei reinen Wdh.-Angaben im Plan (z. B. „6–8“ oder „15“), nicht bei Angaben wie „30 s“
- **Verlauf (A22):** „N Sätze · X kg bewegt“ zählt markierte Aufwärmsätze (A) nicht mehr mit; sie stehen dahinter in Klammern, z. B. „3 Sätze (+1 A) · 1.920 kg bewegt“. „1 Satz“ statt „1 Sätze“. Gespeicherte Trainings bleiben unverändert. Der Wochenrückblick per Push zählt sie weiterhin mit (bräuchte ein Einspielen in Supabase → A24, später)
- **Tests:** 8 neue Prüfungen, jetzt 99 insgesamt
- Service-Worker-Cache auf gymlog-v38

## 2026-12-05 – Pausen-Timer startet bei Korrekturen nicht mehr neu
- **Pausen-Timer (A21):** Bisher startete jede Änderung der Wdh. eines Satzes die volle Pause neu – auch wenn man nur einen Tippfehler in einem früheren Satz korrigierte (z. B. Satz 1 von 8 auf 9 ändern, während man schon nach Satz 3 pausiert). Dann stimmte weder die Restzeit noch „danach: Satz …“. Jetzt startet die Pause nur, wenn der Satz der neueste eingetragene Satz der Übung ist, und eine Korrektur desselben Satzes während seiner Pause lässt den Timer weiterlaufen
- Wird ein Satz **nachträglich** als Aufwärmsatz (A) markiert, nachdem seine Pause schon lief, endet diese Pause (auch die Push-Mitteilung am Pausen-Ende wird abgesagt) – wie bei B12 vorgesehen
- **Geprüft (A20):** Die Erinnerung „Training eingetragen?“ zählt Trainings richtig, auch wenn nach Mitternacht gespeichert wird – das Datum wird beim ersten eingetragenen Wert festgelegt. Keine Änderung an der Edge Function nötig
- **Tests:** 6 neue Prüfungen, jetzt 91 insgesamt
- Service-Worker-Cache auf gymlog-v37

## 2026-12-04 – Aufwärmsätze markieren (B12, freigegeben)
- **Neuer Schalter „A“** links neben jeder Satznummer im Training. Tippen markiert den Satz als Aufwärmsatz: Schalter dunkel, Satzzeile grau. Nochmal tippen hebt die Markierung auf. „+ Satz“ übernimmt kein Gewicht aus einem Aufwärmsatz
- Markierte Aufwärmsätze werden mit dem Training gespeichert (neues optionales Feld `wu` pro Satz; ältere Daten und Backups funktionieren unverändert) und zählen **nicht** für „Letztes Mal“, den Steigerungs-Vorschlag, die Sätze pro Muskelgruppe und das Fortschritts-Diagramm. Danach startet **kein** Pausen-Timer
- Graue Vorschlagswerte: Eine als Aufwärmsatz markierte Zeile zeigt die Werte vom letzten Aufwärmsatz (z. B. 40 × 10), die übrigen Zeilen die Arbeitssätze
- Im Verlauf stehen Aufwärmsätze mit „A“ davor (z. B. „A 40×10 · 80×8 · 80×8“)
- Sätze pro Muskel: Hat eine Übung in einem Training markierte Sätze, gilt nur die Markierung. Sonst greift wie bisher die automatische 60-%-Regel (A15)
- Hinweis: Der wöchentliche Rückblick per Push (Edge Function) zählt Aufwärmsätze weiterhin mit. Das ist nur ein Detail und bleibt bewusst so, damit nichts in Supabase eingespielt werden muss
- **Tests:** 10 neue Prüfungen, jetzt 85 insgesamt
- Service-Worker-Cache auf gymlog-v36

## 2026-12-04 – Training zeigt immer den richtigen Tag, kein Datenverlust beim Abmelden
- **Richtiger Trainingstag (A18):** Die Training-Seite legte den Entwurf (Push/Pull/Legs) direkt nach dem letzten Speichern fest und änderte ihn danach nie mehr. Wurde ein Training im Verlauf gelöscht oder auf einem anderen Gerät eingetragen, stand im Training weiterhin der alte Tag – anders als „Als Nächstes“ in der Statistik. Jetzt folgt ein noch leerer, automatisch gewählter Entwurf immer dem nächsten Tag. Bewusst gewählter Tag (Knopf Push/Pull/Legs) oder schon angefangener Entwurf (Werte, Notiz, Übungen entfernt/hinzugefügt, Sätze geändert) bleibt unangetastet. Ein vor dem Update angelegter Entwurf bleibt wie er ist; ab dem nächsten gespeicherten Training greift die neue Logik
- **Abmelden (A19):** Abmelden löscht die Daten auf dem Gerät. War das Handy offline oder schlug die Synchronisierung fehl, wurden noch nicht hochgeladene Trainings dabei still gelöscht. Jetzt wartet die App auf eine laufende Synchronisierung, versucht es noch einmal und warnt sonst im Konto-Bereich („Nicht alles ist synchronisiert … Backup herunterladen“); erst ein zweiter Tipp auf „Trotzdem abmelden“ löscht. Klappt die Synchronisierung später, verschwindet die Warnung von selbst
- **Tests (A2):** 8 neue Prüfungen (Entwurf folgt dem nächsten Tag nach Löschen/Sync, bewusst gewählter und angefangener Entwurf bleibt, Abmelden offline/online), jetzt 75 insgesamt
- Service-Worker-Cache auf gymlog-v35

## 2026-12-03 – Aufwärmsätze zählen nicht als Wochen-Sätze, sicherere Synchronisierung, mehr Tests
- **Sätze pro Muskelgruppe (A15):** Eingetragene Aufwärmsätze zählten bisher als volle Sätze und ließen die Balken in der Statistik besser aussehen, als das Training war. Jetzt zählt ein Satz nicht, wenn er *vor* dem ersten schwersten Satz der Übung kommt und höchstens 60 % davon wiegt (z. B. 40 kg vor 3× 80 kg). Bewusst vorsichtig: Aufwärmsätze nahe am Arbeitsgewicht (z. B. 60 kg vor 80 kg), aufsteigende Arbeitssätze, leichtere Sätze *nach* dem schwersten (Drop-/Back-off-Sätze) und Körpergewichtsübungen zählen weiter. Gespeicherte Trainings bleiben unverändert – nur die Zählung ändert sich
- **Synchronisierung:** Wurde genau in dem Moment gespeichert, in dem die App gerade hochlud (z. B. Training gespeichert direkt nach dem Öffnen), galt danach alles als „synchronisiert“, obwohl die letzte Änderung noch nicht auf dem Server war. Sie wäre erst beim nächsten Öffnen hochgeladen worden. Jetzt bleibt die Änderung als offen markiert und wird sofort in einem zweiten Durchgang hochgeladen
- **Tests (A2):** 19 neue Prüfungen – Aufwärmsätze in der Statistik, Plan über die Oberfläche ändern (Sätze/Wdh., Übung hinzufügen/entfernen, Reihenfolge, eigene Grundübung), Werte des Fortschritts-Diagramms, Speichern während des Hochladens. Jetzt 67 insgesamt
- Service-Worker-Cache auf gymlog-v34

## 2026-12-02 – Graue Vorschlagswerte zeigen die Arbeitssätze
- **Vorschlagswerte im Training (A14):** Die grauen Werte in den Satzzeilen (Gewicht/Wdh. vom letzten Mal) nahmen bisher einfach die ersten Sätze. Wer z. B. beim Bankdrücken 40×10 · 60×5 · 4× 80×8 eingetragen hatte, sah 40, 60, 80, 80 – also Aufwärmgewichte als Vorlage. Jetzt zeigen die Satzzeilen die schwersten Sätze vom letzten Mal (so viele, wie Satzzeilen da sind) in ihrer ursprünglichen Reihenfolge: 80, 80, 80, 80. Ohne Aufwärm- oder Zusatzsätze bleibt alles wie bisher; die „Letztes Mal“-Zeile zeigt weiterhin alle Sätze. Gilt auch für Klimmzüge/Dips mit Zusatzgewicht
- **Tests (A2):** 7 neue Prüfungen (Vorschlagswerte, Sätze pro Muskel in der Statistik), jetzt 48 insgesamt
- Service-Worker-Cache auf gymlog-v33

## 2026-12-01 – Neuer Name „Forge“ und Logo mit Tyr-Rune (B11, freigegeben)
- App heißt jetzt **Forge**: Kopfzeile, Menü, Fenstertitel, Name beim Installieren (manifest), Test-Mitteilung, Backup-Dateiname (`forge-backup-DATUM.json`)
- Neues App-Icon: Tyr-Rune ᛏ in Schiefergrau auf hellem Nebel-Grund (icon-192/512, apple-touch-icon); bleibt im sicheren Bereich für runde/abgerundete Icons auf Android
- Bewusst **nicht** umbenannt, damit nichts verloren geht: Gerätespeicher (`gymlog-state` usw.), Supabase-Tabelle `gymlog_state`, Repository/Adresse, Cache-Name. Alte Backup-Dateien lassen sich weiterhin einspielen
- Edge Function `water-reminder`: Mitteilungs-Titel „Forge“ statt „Gymlog“ – wird erst nach erneutem Deploy wirksam (optional)
- Service-Worker-Cache auf gymlog-v32

## 2026-12-01 – Steigerungs-Vorschlag trotz Aufwärmsätzen
- **Steigerungs-Vorschlag (A13):** Bisher mussten *alle* eingetragenen Sätze das obere Ende des Wdh.-Bereichs erreichen. Wer z. B. beim Bankdrücken einen Aufwärmsatz mit 60 kg × 5 mit eingetragen hatte, bekam nie „→ heute 82,5 kg probieren“, obwohl alle Arbeitssätze geschafft waren. Jetzt zählen nur die schwersten Sätze – so viele, wie im Plan stehen (z. B. 4). Leichtere Aufwärm- oder Zusatzsätze werden ignoriert. Vorsichtig bleibt es bei gleich schweren Sätzen: Ist einer davon unter dem Ziel, gibt es keinen Vorschlag. Gilt im Training („Letztes Mal“) und auf der Übersicht („Zuletzt:“), auch für Klimmzüge/Dips mit Zusatzgewicht
- **Tests (A2):** 8 neue Prüfungen für den Steigerungs-Vorschlag (Aufwärmsätze, Zusatzsätze, verfehlter Satz, zu wenige Sätze, Isolation +1 kg, Körpergewicht), jetzt 41 insgesamt
- Service-Worker-Cache auf gymlog-v31

## 2026-11-30 – Schutz vor „0 kg“-Sätzen, robustere Daten, mehr Tests
- **Gewicht vergessen:** Das graue Feld im Training zeigt nur das Gewicht vom letzten Mal – wer dort nichts eintippt und nur die Wiederholungen einträgt, speicherte bisher still 0 kg. Das verfälschte Steigerungs-Vorschlag, „Letztes Mal“, Fortschritts-Diagramm und Statistik. Jetzt hält „Training speichern“ an und sagt, bei welcher Übung in welchem Satz das Gewicht fehlt (0 = ohne Gewicht bleibt möglich). Ausnahmen: Körpergewichtsübungen (leer = kein Zusatzgewicht) und eigene Übungen, die bisher immer mit 0 kg eingetragen wurden
- **Robustheit:** Fehlen im gespeicherten Datenobjekt Teile (z. B. ein Plan-Tag) oder sind Einträge kaputt, ergänzt die App Standardwerte statt beim Start abzustürzen – vorhandene Trainings bleiben erhalten
- **Backup einspielen** prüft die Datei genauer (jedes Training braucht ID, Datum, Typ und Sätze) und lehnt fremde/kaputte Dateien ab, bevor sie etwas ersetzen
- **Tests (A2):** jetzt 33 Prüfungen, neu: Backup herunterladen/einspielen, ungültige Backup-Datei, kaputte Daten, fehlendes Gewicht
- Service-Worker-Cache auf gymlog-v30

## 2026-11-29 – Sicherere Synchronisierung von Plan und Einstellungen, Updates nach dem Training, automatische Tests
- **Synchronisierung (A9):** Plan und Einstellungen werden jetzt einzeln zusammengeführt. Bisher gewann beim Zusammenführen die insgesamt neuere Seite alles – wer z. B. am Laptop den Plan änderte und danach am Handy (offline) ein Training eintrug, verlor die Plan-Änderung. Jetzt merkt sich die App, wann Plan bzw. Einstellungen zuletzt wirklich geändert wurden (neues Feld `st` im Datenobjekt), und übernimmt jeweils den neuesten Stand. Ältere Daten ohne dieses Feld verhalten sich wie bisher
- **Updates (A3, ohne neuen Hinweis):** Kommt eine neue App-Version, während ein Training eingetragen wird, wartete das Update bisher bis zum nächsten Öffnen. Jetzt wird es eingespielt, sobald das Training gespeichert (oder verworfen) ist und die App in den Hintergrund geht – nie mitten im Eintragen
- **Automatische Tests (A2):** `node tests/run.cjs` startet die App in headless Chromium (ohne Login) und prüft: alte Daten laden, Zusammenführen, Training eintragen/speichern, Synchronisierung mit simuliertem Server, alle Seiten ohne JS-Fehler (24 Prüfungen)
- Service-Worker-Cache auf gymlog-v29

## 2026-11-28 – Grundübungen bei eigenen Übungen, Sync-Fehler sichtbar
- Neue eigene Übung im Plan kann als „Grundübung (schwer, mehrgelenkig)“ markiert werden: Steigerungs-Vorschlag +2,5 kg statt +1 kg und Pausen-Timer mit der langen Pause (A7). Bestehende eigene Übungen bleiben unverändert (Isolation)
- Schlägt die Synchronisierung fehl, steht im Konto-Bereich „Synchronisierung fehlgeschlagen“ mit Uhrzeit und Grund (z. B. keine Verbindung, Anmeldung abgelaufen); die App versucht es automatisch erneut (15 s, 30 s, 1 min … höchstens alle 5 min) statt erst beim nächsten Öffnen (A4)
- Service-Worker-Cache auf gymlog-v28

## 2026-11-28 – Pausen-Timer auch bei gesperrtem Handy
- Beim Verlassen der App während einer Pause erscheint eine Mitteilung „Pause läuft – bis HH:MM:SS“ auf dem Sperrbildschirm
- Pausen-Ende wird an Supabase gemeldet (Tabelle `rest_timers`); die Edge Function `water-reminder?rest=1` schickt eine Push-Mitteilung mit Ton genau zum Ende (pg_cron alle 10 s, ruft die Funktion nur auf, wenn ein Timer gleich endet)
- Setup: supabase/setup-rest-timer.sql + Funktion neu deployen

## 2026-11-28 – App startet auf der Startseite
- Ältere Installationen hatten noch die Statistik als Start-Adresse gespeichert; beim Öffnen wird jetzt immer die Startseite gezeigt

## 2026-11-27 – Fortschritts-Diagramm pro Übung (B1, freigegeben)
- Neue Karte „Fortschritt pro Übung“ auf der Statistik-Seite unter den Muskelgruppen
- Übung wählen (sortiert nach zuletzt trainiert; startet mit der Übung des nächsten Trainingstags), Anzeige „Geschätztes Max.“ (1-Wdh.-Maximum nach Epley aus Gewicht × Wdh.) oder „Schwerster Satz“, Zeitraum 3 Monate / 6 Monate / Alles
- Kennzahlen: aktuell, Bestwert, Veränderung seit Beginn bzw. im Zeitraum, Anzahl Trainings
- Linien-Diagramm mit einer Linie; Tippen/Darüberfahren zeigt Datum und alle Sätze des Trainings; „Als Tabelle“ zum Aufklappen
- Körpergewichtsübungen inkl. Körpergewicht; Auswahl wird pro Gerät gemerkt
- Service-Worker-Cache auf gymlog-v25

## 2026-11-27 – Fix: Trainingsdatum, Steigerung in der Übersicht, sicherere Synchronisierung
- **Fehler behoben:** Ein neues Training bekam das Datum des *vorherigen* Trainings, wenn man das Datumsfeld nicht anfasste (der Entwurf wurde direkt nach dem Speichern angelegt und behielt dieses Datum). Folgen waren falsche Wochenstatistik, falsche „Letztes Mal“-Daten und eine fälschliche Erinnerung „Training nicht eingetragen“. Jetzt gilt automatisch das heutige Datum, solange noch nichts eingetragen und das Datum nicht bewusst geändert wurde – auch wenn die App über Nacht offen war
- Training mit Datum in der Zukunft wird nicht gespeichert, sondern mit Hinweis angehalten (A4)
- Pausen-Timer wird beim Speichern des Trainings beendet (zeigte sonst noch eine Übung des gespeicherten Trainings an)
- Übersicht „Als Nächstes“: Steigerungs-Vorschlag auch in der „Zuletzt:“-Zeile, z. B. „→ heute 82,5 kg probieren“ (A6)
- Synchronisierung: Wasser-Einträge von zwei Geräten werden zusammengeführt statt dass die ältere Seite ganz verworfen wird
- Abmelden entfernt auch die zwischengespeicherten Garmin-Aktivitäten vom Gerät
- Service-Worker-Cache auf gymlog-v24

## 2026-11-27 – Startseite, Menü und Laufen (Garmin)
- Neue Startseite: nächster Gym-Tag, Wochenstand (inkl. gelaufene km), Wasser mit Schnell-Buttons, letzter Lauf
- Navigation über ☰-Menü oben links (Start, Training, Statistik, Laufen, Verlauf, Plan & Erinnerung, Ernährung); untere Leiste entfernt
- Neue Seite „Laufen“: Aktivitäten aus Garmin (Personal API) mit km/Woche, km/Monat, Ø Pace, Liste mit Dauer/Pace/Puls/Höhenmetern, Route auf Karte (OpenStreetMap, offline als Linie)
- Neue Edge Function `garmin-sync` + Tabelle `garmin_activities` (supabase/setup-garmin.sql)

## 2026-11-26 – Whey in den Overnight Oats
- Overnight Oats mit 15 g Whey pro Glas (+50 ml Milch): ≈ 620 kcal, 56 g Eiweiß; Beispieltag und Einkaufsliste angepasst

## 2026-11-26 – Pausen-Timer (B2, freigegeben)
- Sobald die Wiederholungen eines Satzes eingetragen sind, startet unten eine schwebende Leiste mit Countdown (über der Navigation am Handy)
- Standard: 2:30 Min. bei Grundübungen, 1:30 Min. bei Isolation – einstellbar unten im Training („Pause … (Sek.)“, 0 = aus), wird synchronisiert
- Zeigt, was danach kommt (z. B. „Bankdrücken, Satz 2“), Fortschrittsbalken, −15/+15 Sek., ✕ zum Schließen
- Am Ende: Vibration (Android) und kurzer Ton, Leiste färbt sich „Pause vorbei – nächster Satz!“ und verschwindet nach einer Minute
- Läuft über die Endzeit weiter, auch nach Neuladen oder wenn die App kurz im Hintergrund war
- Service-Worker-Cache auf gymlog-v20

## 2026-11-26 – Steigerungs-Vorschlag beim Eintragen
- Wer letztes Mal in allen geplanten Sätzen das obere Ende des Wdh.-Bereichs geschafft hat, sieht in der „Letztes Mal“-Zeile „→ heute X kg probieren“ (+2,5 kg bei Grundübungen, +1 kg bei Isolationsübungen; bei Körpergewichtsübungen als Zusatzgewicht, z. B. „KG+12,5“)
- Schutz vor Tippfehlern: Training mit über 200 Wdh., über 1000 kg oder negativem Gewicht (außer Körpergewichtsübungen) wird nicht gespeichert, sondern mit Hinweis zur Prüfung angehalten
- Service-Worker-Cache auf gymlog-v19

## 2026-11-26 – Latissimus als eigene Muskelgruppe
- Neue Muskelgruppe „Latissimus“, „Rücken“ heißt jetzt „Oberer Rücken“
- Latzug, Klimmzüge, Kabelrudern eng: Latissimus voll, oberer Rücken halb; Langhantelrudern: oberer Rücken voll, Latissimus halb
- Neue Übung „Pullover (Kabel / Kurzhantel)“: Latissimus voll, Brust halb

## 2026-11-26 – Plan-Änderungen sofort im Training
- Der Trainings-Entwurf gleicht sich bei jeder Plan-Änderung (und beim Öffnen) mit dem Plan ab: neue Übungen erscheinen, entfernte verschwinden, Reihenfolge und Satzanzahl folgen dem Plan
- Bereits eingetragene Werte, im Training hinzugefügte Übungen und dort entfernte Übungen bleiben erhalten

## 2026-11-26 – Klimmzüge mit Körpergewicht
- „Latzug / Klimmzüge“ aufgeteilt in Latzug und Klimmzüge; im Plan wurde Latzug/Klimmzüge durch Klimmzüge ersetzt
- Körpergewichtsübungen (Klimmzüge, Dips, Beinheben hängend): Feld „+kg“ nur für Zusatzgewicht, Körpergewicht aus den Ernährungs-Einstellungen wird automatisch gerechnet; Anzeige z. B. „KG+10×5“
- Eigene Übungen können als Körpergewichtsübung markiert werden

## 2026-11-26 – Navigation ruhiger
- Navigation am Handy nur noch mit Icons (Beschriftung für Screenreader erhalten)
- Jede Seite ist mindestens bildschirmhoch; beim Wechsel wird zuerst nach oben gescrollt, damit die Leiste nicht springt

## 2026-11-26 – Updates kommen sofort an
- Service Worker umgeht beim Laden der Seite den Browser-Cache, sucht beim Öffnen nach neuen Versionen und lädt die App automatisch neu (außer während ein Training eingetragen wird)

## 2026-11-26 – Navigation unten mit Icons
- Auf dem Handy sitzt die Navigation fest am unteren Rand (Icons + kurze Beschriftung), verschwindet beim Tippen in Eingabefelder
- Am PC bleibt sie oben, jetzt mit Icons
- Plan: Übungsname steht immer über Sätzen/Wdh. (auch am PC lesbar)

## 2026-11-26 – Lernendes Wasserziel
- Wasserziel passt sich langsam an die letzten 14 Tage an (gleitender Durchschnitt, 25 % pro Tag), nie unter den Grundwert, max. 5 l
- Schalter „Ziel lernt mit“ im Wasserbereich (Standard: an); eigenes Ziel ersetzt weiterhin alles
- Edge Function rechnet dasselbe Ziel (neu deployen nötig)

## 2026-11-25 – Farbschema „Nebel“
- Ruhigere Farben: helles Grau statt Rot im Kopfbereich, Schiefergrau als Akzent, gedämpftes Blaugrau für die Statistik
- Dunkelmodus, Login-Bildschirm, App-Icon und Statusleiste angepasst

## 2026-11-25 – Handy-Ansicht repariert
- Mealprep-Liste und „Zuletzt“-Zeilen liefen über den Bildschirmrand (Text wurde nicht umgebrochen)
- Plan: auf schmalen Bildschirmen steht der Übungsname jetzt über Sätzen/Wdh. statt sich mit den Feldern zu überlappen
- Seite kann nicht mehr seitlich über den Bildschirm hinausragen

## 2026-11-25 – Whey in der Ernährung
- Beispieltag: Snack ist jetzt ein Whey-Shake mit Milch & Banane (≈ 360 kcal, 33 g Eiweiß)
- Neues Rezept „Whey-Shake“, Protein-Pancakes mit 30 g Whey, Protein-Bällchen mit Whey
- Einkaufsliste und Mealprep-Plan angepasst (Whey ca. 250 g/Woche, mehr Milch, weniger Quark)

## 2026-11-25 – Aufbau
- PWA mit Trainingslog, Wochenstatistik pro Muskelgruppe, Push/Pull/Legs-Plan, Ernährung, Mealprep
- Login & Synchronisierung über Supabase (`gymlog_state`), offline-fähig
- Wasser-Tracker, Push-Erinnerungen (Edge Function `water-reminder`, minütlich per pg_cron)
- Mehrere Erinnerungsarten + eigene Erinnerungen, neue Übungen direkt im Plan, Drag & Drop
- Muskelgruppen Adduktoren/Abduktoren, Bulgarian Split Squat
- Fix: Ernährungsrechner speicherte Eingaben nicht
