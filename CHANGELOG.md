# Änderungen

Neue Versionen spielen Sie mit `npm run update` ein (vorher eine Sicherung exportieren). Danach die App einmal sperren und entsperren.

## Unveröffentlicht

**Neu**
- **Teilaufgaben**: Bei Nachweisen mit Punkten lassen sich Aufgaben mit eigener Höchstpunktzahl anlegen (z. B. A1 6 P, A2 10 P). Die Punkte werden je Aufgabe eingetragen, Summe und Note berechnet die App, sobald alle Aufgaben eingetragen sind. Eingabe wahlweise zeilenweise (Arbeit für Arbeit) oder spaltenweise (Aufgabe für Aufgabe durch den Stapel); „Rest = 0“ füllt nicht bearbeitete Aufgaben.
- **Aufgabenanalyse**: Lösungsquote je Aufgabe, schwach gelöste Aufgaben (unter 50 %) hervorgehoben, auf Wunsch nach Notengruppen aufgeschlüsselt.
- **Abweichende Arbeit** (z. B. Nachschrift): je Schüler „nur Σ“ für Gesamtpunkte ohne Teilaufgaben; zählt nicht in die Aufgabenanalyse. Bereits erfasste Gesamtpunkte bleiben so erhalten, wenn ein Nachweis nachträglich Teilaufgaben bekommt.
- **Hinweise bei falscher Eingabe**: Lehnt eine Zelle eine Eingabe ab (Note, Punkte, Teilaufgabe, Sport-Teilnote oder Messwert), erscheint unter dem Schüler eine kurze Zeile mit Grund und Beispiel, z. B. „„4,3“ geht nicht – nur ganze oder halbe Punkte, also 4 oder 4,5.“ oder „A1: höchstens 6 Punkte – „7“ ist zu viel.“ Die Zeile verschwindet nach einigen Sekunden oder mit der nächsten gültigen Eingabe.
- **Sitzplan** je Unterricht (Knopf „Sitzplan“ im Notenbuch): Vorlagen für Reihen, U-Form und Gruppentische, Tische frei setzen, Namen per Ziehen oder Antippen platzieren (auf belegtem Platz wird getauscht), zufällig verteilen, aus einem anderen Unterricht der Klasse übernehmen, drucken. Ansicht wahlweise vom Pult oder aus Sicht der Klasse.
- **Schnelleingabe im Sitzplan**: Platz antippen und Beobachtung (Sterne), Note oder Notiz eintragen. „Wer ist dran?“ lost bevorzugt unter denen, die in diesem Halbjahr am längsten keine Beobachtung oder Einzelnote hatten. „Markierungen“ (standardmäßig aus) zeigt, wer seit über drei Wochen nicht dran war.
- **Öffentlicher Modus**: Sitzpläne der Klasse lassen sich nur mit Namen projizieren.

**Behoben**
- **Startseite**: In schmalen Fenstern (z. B. MacBook Air) ragten die Widgets der rechten Spalte über den Fensterrand hinaus, und die Überschrift war links abgeschnitten. Beide Spalten passen sich jetzt der Fensterbreite an; im Zeugnis-Widget werden die Ringe kleiner und die Zähler rutschen bei Bedarf unter den Kursnamen. Bei großer Schrift wird der Knopf „Einblenden“ in verdeckten Widgets nicht mehr abgeschnitten.
- **Nach einem Update** blieb die App beim ersten Neuladen leer, weil noch die alte Seite aus dem Zwischenspeicher kam. Die Seite wird jetzt zuerst vom Server geladen.
- **Ohne laufenden Server** startet die App wieder aus dem Zwischenspeicher; vorher fehlten dabei Skripte und Gestaltung.
- **Schuljahr**: Unstimmige Termine werden jetzt angezeigt: Notenschluss nach der Ausgabe, Ferien mit vertauschtem Beginn und Ende oder außerhalb des Schuljahres, unvollständige oder verdrehte Abschlussprüfung.
- **Punkte in der Notentabelle** nehmen nur noch ganze und halbe Punkte an (wie bei den Teilaufgaben); Eingaben wie „4,3“ oder „1e1“ werden abgelehnt.
- **Höchstpunktzahl** ohne Teilaufgaben muss größer als 0 sein und in halben Punkten liegen.
- **Gewicht**: Negative oder leere Gewichte fallen auf den Standard der Art zurück, auch in den Einstellungen. Wochenstunden (1–10) und geplante Schulaufgaben (0–6) werden beim Speichern auf den erlaubten Bereich begrenzt.

## 2.1.0 – 2026-11-27

**Neu**
- **Einrichtungsassistent** beim ersten Start: Fächer, Schuljahr mit Ferien und Zeugnisterminen, Klassen und Schülerlisten, Unterricht, Sicherung. Jederzeit erneut über Einstellungen › Unterricht › Einrichtungsassistent.
- **Sport**: Fächer „Sport (Jungen)“ / „Sport (Mädchen)“ mit eigenen Leistungsnachweisarten, Messwerten (mehrere Versuche), ISB-Orientierungstabellen 2023, Leistungsfortschritt, Status „befreit“; keine Schulaufgaben, kein Vorrückungsfach.
- **Startseite**: Zeugnis-Widget zeigt fehlende Noten; Widgets lassen sich einklappen.
- **Autostart unter macOS**: `npm run autostart:install` startet den Server bei jeder Anmeldung.
- **Aktualisieren** mit `npm run update`; die Versionsnummer steht unten in den Einstellungen.
- **Handbuch für Referendarinnen und Referendare** (`docs/Anleitung-Referendare.pdf`).

**Hinweis zu den Daten**
- Bestehende Datenstände werden beim Entsperren automatisch ergänzt (z. B. Sport-Arten). Vorher eine Sicherung exportieren.

## 2.0.0 – 2026-11-15

- Neufassung als installierbare Web-App für Chrome: verschlüsselt (AES-256-GCM), ohne Netzwerkverbindungen, Notenlogik nach RSO (Fassung ab 01.08.2026).
