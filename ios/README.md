# FitnessHub iOS – Phase 1 & 2

Native SwiftUI-App für iPhone (iOS 17+), im bestehenden FitnessHub-Repository.
Web-App, GitHub Pages und Supabase-Datenbankschema bleiben unverändert.

## Start auf dem Mac

1. Installiere eine aktuelle Xcode-Version mit iOS-Simulator (empfohlen Xcode 26 oder neuer).
2. Klone das bestehende Repository oder aktualisiere deinen lokalen Checkout:

   ```bash
   git clone https://github.com/DrPferdemeister/fitnesshub.git
   cd fitnesshub
   open ios/FitnessHub.xcodeproj
   ```

3. Xcode lädt über Swift Package Manager **Supabase Swift 2.56.0**.
4. Wähle das Scheme **FitnessHub** und einen iPhone-Simulator aus. Drücke Run (⌘R).
5. Melde dich mit deinem bereits vorhandenen FitnessHub-Konto an.

Für das eigene iPhone: Wähle das reale Gerät und in Xcode unter
**Signing & Capabilities** dein Apple Team / Personal Team. Ändere die Bundle ID,
falls sie nicht verfügbar ist. Aktivierung des Entwicklermodus auf dem Gerät
kann erforderlich sein. Es wird keine Signatur oder kostenpflichtige Mitgliedschaft
automatisch angelegt.

## Phase 1: Grundgerüst

- SwiftUI, Dark Mode, iPhone-Tab-Navigation und App-Icon.
- Echtes E-Mail/Passwort-Login mit dem bestehenden Supabase-Projekt.
- Wiederherstellung und Aktualisierung der Sitzung über das Supabase-SDK;
  dessen iOS-Standardablage ist Keychain. Keine eigenen Passwortspeicher.
- Lokale Abmeldung nach 30 Minuten Inaktivität; die Web-Sitzung bleibt bestehen.
  Wie im Web ersetzt die lokale Inaktivitätsprüfung keine serverseitige Token-Laufzeit.
- Privater Inhalt wird beim Verlassen der aktiven App und bei gesperrter Sitzung verdeckt.
- Registrierung über die bestehende Web-App; keine neue Auth-Konfiguration.
- Globale App-Mitteilung aus dem bestehenden Admin-Bereich.

## Phase 2: Aktivitäten

- Monatskalender: eine Spalte pro Tag, eine Zeile je Aktivität, eine Workout-Zeile.
- Farbige Check-in-Blöcke mit Häkchen und VoiceOver-Beschriftung.
- Tagesdetails, Monatsnavigation, Anzahl erledigter Aktivitäten und aktiver Tage.
- Eigene Aktivitäten erstellen/bearbeiten/löschen (Löschbestätigung), Farben frei wählen.
- Check-in setzen und rückgängig machen, inklusive vergangener Tage.
- Aktualisierung beim Öffnen, bei Rückkehr in die App und über Pull-to-refresh.
  Änderungen anderer Geräte werden beim erneuten Abruf übernommen, nicht automatisch
  in Echtzeit. Zum Speichern ist Internet erforderlich.
- Workout-Einträge aus dem Web erscheinen lesend im Kalender. Training erfassen,
  Übungen, Pläne, detaillierte Statistiken, Community und Administration bleiben
  vorerst im Web-Frontend.

## Sicherheit und Daten

Es wird dieselbe Supabase-URL und derselbe öffentliche Publishable Key verwendet
wie im Web-Deployment. Der Schlüssel ist öffentlich, niemals ein Secret Key.
Supabase Auth stellt Benutzer-JWTs aus, bestehende RLS-Regeln erzwingen
Benutzerisolierung. Alle privaten Abfragen sind zusätzlich nach Benutzer-ID
gefiltert; Schreiboperationen enthalten nur die nötigen Felder.

| Tabelle | Verwendung |
|---|---|
| fh_personal_activities | Lesen, Erstellen, Bearbeiten, Löschen |
| fh_checkins | Lesen, idempotentes Erstellen, Löschen; niemals UPDATE |
| fh_workouts | Lesen von ID, Datum und Minuten für Kalender |
| fh_app_settings | Lesen der globalen App-Mitteilung |

Keine neue Migration ausführen. Kein Service-Role-Key. Keine privaten Daten im
permanenten Offline-Cache. Die Web-App und iOS-App verwenden getrennte Sitzungen.

## Tests

```bash
swift test --package-path ios
xcodebuild -project ios/FitnessHub.xcodeproj -scheme FitnessHub \
  -configuration Debug -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath ios/DerivedData CODE_SIGNING_ALLOWED=NO build
```

Die separate Swift-Package-Test-Suite prüft Kalendergrenzen, Zeitzone, Schaltjahr,
Eingabevalidierung, Check-in-Deduplizierung und Kennzahlen. GitHub Actions
führt Unit-Tests und einen unsignierten Simulator-Build auf macOS aus.
Die CI verwendet keine echten Benutzerkonten.

### Manuelle Abnahme (mit eigenen Testkonten)

- [ ] Bestehendes Web-Konto auf dem iPhone anmelden.
- [ ] Aktivität in iOS anlegen, auf Web neu laden und Eintrag sehen.
- [ ] In Web abhaken, in iOS aktualisieren und Häkchen sehen.
- [ ] Häkchen in iOS zurücknehmen, in Web nach Aktualisierung prüfen.
- [ ] Farbe/Name ändern und beide Frontends vergleichen.
- [ ] Testaktivität löschen und Kaskade der Check-ins prüfen.
- [ ] Mit einem zweiten normalen Konto überprüfen, dass fremde Daten nicht sichtbar sind.
- [ ] Neustart, Netzwerkfehler und Abmeldung prüfen (anderes Gerät bleibt angemeldet).
- [ ] iPhone-Simulator und physisches Gerät mit VoiceOver und dynamischer Schrift prüfen.

## Ausblick

Workouts und Trainingspläne erfassen, Statistiken, Community/Privatsphäre,
Face ID, Widgets, HealthKit und Offline-Synchronisation sind nächste Phasen.
App-Store-Veröffentlichung und TestFlight sind separat; hierfür sind weitere
Datenschutz-, App-Store- und Signierungsprüfungen notwendig.

Offizielle Referenzen:
- https://supabase.com/docs/guides/getting-started/quickstarts/ios-swiftui
- https://github.com/supabase/supabase-swift/releases/tag/v2.56.0
- https://developer.apple.com/help/account/basics/about-your-developer-account/
