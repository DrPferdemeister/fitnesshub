# FitnessHub 3.0 – GitHub Pages + Supabase

FitnessHub 2.0 mit unverändertem React-Dashboard, Dark Mode, persönlichen Aktivitäten und Trainingslog – jetzt ohne selbst betriebenen Node.js-Server. React 19, TypeScript, Vite, Tailwind CSS, Supabase Auth und PostgreSQL (Supabase-js). Express, Prisma und MySQL sind entfernt. GitHub Actions baut und veröffentlicht ausschließlich statische Dateien.

## Dieses Repository ist mit FitnessHub verbunden

- Supabase-Projekt: FitnessHub (Frankfurt), `https://hdfvlmpezskekxbzeble.supabase.co`.
- Veröffentlichung: `https://drpferdemeister.github.io/fitnesshub/`, sobald GitHub Pages aktiviert und das Deployment erfolgreich ist.
- Datenbankmigration wurde bereits in diesem Projekt ausgeführt. Bitte nicht erneut ausführen.
- Der Workflow verwendet die öffentliche Projekt-URL und den Publishable Key als Standardwerte. Repository-Variablen sind optional (für einen späteren Projektwechsel); geheime Schlüssel bleiben ausgeschlossen.
- In Supabase Authentication → URL Configuration die obige veröffentlichte URL als Site URL und erlaubte Redirect URL einrichten.

## 1. Was enthalten ist

- Monatskalender: ein Tag je Spalte, eine Aktivität je Zeile, Farben und einzelne Häkchen; Workout-Zeile wird aus dem Trainingslog berechnet.
- Eigene Aktivitäten: erstellen, bearbeiten, löschen, Farbe wählen, erledigte Tage an- und abwählen.
- Krafttraining (Sätze, Gewicht, Wiederholungen), Cardio, andere Trainings, Suche, Filter, Übungen und Trainingspläne.
- Statistiken, Trainingszeit, Streaks, Volumen, persönliche Bestwerte.
- Registrierung, optionale Bestätigung per E-Mail, Anmeldung und Abmeldung über Supabase Auth.
- Installierbare PWA auch unter dem Repository-Unterpfad von GitHub Pages. Keine Offline-Synchronisation: private Daten werden nicht im Service-Worker-Cache gespeichert.
- RLS/SQL-Datenbankmigration, automatisierte PostgreSQL-Sicherheitstests und GitHub-Actions-Workflow.

## 2. Supabase einrichten (einmalig)

1. Öffne https://supabase.com/dashboard und erstelle ein **neues, ausschließlich für FitnessHub bestimmtes Projekt**. Wähle eine für dich passende Region (für EU-Nutzer beispielsweise EU).
2. Im Projekt links **SQL Editor → New query** öffnen.
3. Datei `supabase/migrations/20261227000000_fitnesshub.sql` öffnen, **vollständigen Inhalt** einfügen und ausführen. Die Migration legt fünf Tabellen, RLS-Regeln, Einschränkungen und einen Trigger für Starterübungen an. Sie ist für ein neues Projekt konzipiert und muss nur einmal erfolgreich ausgeführt werden. Nicht erneut blind auf ein bereits bestehendes Schema loslassen.
4. Über **Connect / Project Settings → API Keys** die Projekt-URL und den **Publishable Key** kopieren. Der ältere `anon`-Key geht ebenfalls. Niemals den Secret Key, `service_role`-Key oder das Datenbankpasswort verwenden.

### Authentication einrichten

Im Dashboard unter **Authentication**:
- Email-Provider (E-Mail/Passwort) aktivieren.
- E-Mail-Bestätigung einschalten lassen. Passwort-Mindestlänge auf **12 Zeichen** einstellen (App erfordert mindestens zwölf Zeichen bei Registrierung).
- Unter **URL Configuration** die spätere GitHub-Pages-Adresse als **Site URL** setzen, zum Beispiel `https://DEINNAME.github.io/fitnesshub/`. Sie muss mit der tatsächlichen Repository-URL inklusive Unterpfad und abschließendem Slash übereinstimmen.
- Als zusätzliche **Redirect URLs** dieselbe Produktionsadresse sowie `http://localhost:5173/` für die lokale Entwicklung zulassen. Bei anderer Portnummer die tatsächliche URL eintragen.
- Bestätigungslink möglichst in demselben Browser öffnen, in dem das Konto erstellt wurde. Supabase nutzt PKCE; ein Link in einem anderen Browser kann keine bestehende PKCE-Verifikation übernehmen. Nach bestätigter Adresse ist die normale Passwort-Anmeldung möglich.

**E-Mail-Versand:** Supabase' integrierter SMTP-Dienst ist für Tests vorgesehen und kann Bestätigungsmails nur an die E-Mail-Adressen von Teammitgliedern des Projekts senden; Rate-Limits gelten. Für dein privates Konto kannst du die Adresse deines Supabase-Teamkontos verwenden. Für andere Benutzer bzw. verlässlichen Echtbetrieb einen eigenen SMTP-Anbieter in Supabase konfigurieren. Ein eigenes Node-Backend brauchst du dafür nicht. Bestätigung nicht einfach abschalten, um den Versand zu umgehen.

**Private App:** Registriere dein Konto und bestätige es. Deaktiviere dann in Supabase Authentication die Anmeldung *neuer Benutzer* (Allow new users to sign up), nicht den Login bestehender Benutzer. Optional setze `VITE_ALLOW_REGISTRATION=false` in GitHub (nur UI-Hinweis, keine Zugriffskontrolle). Die eigentliche Sperre liegt in Supabase.

## 3. Lokal auf dem Mac testen

Node.js 22 oder 24 und npm installieren. ZIP entpacken, Projektordner im Terminal öffnen:

```bash
npm ci
cp .env.example .env.local
```

In `.env.local` die echten öffentlichen Projektwerte eintragen:

```dotenv
VITE_SUPABASE_URL=https://DEIN_PROJEKT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_DEIN_PUBLIC_KEY
VITE_ALLOW_REGISTRATION=true
```

Werte nicht mit einem geheimen Schlüssel verwechseln. Die Beispielwerte sind Platzhalter; mit ihnen kann man keine echte Verbindung herstellen.

```bash
npm run dev
```

Auf http://localhost:5173/ öffnen. Die URL ggf. in Supabase Redirect URLs aufnehmen. Jetzt registrieren, E-Mail bestätigen und anmelden. Neue Accounts erhalten fünf Starterübungen; eigene Aktivitäten anlegen und abhaken.

```bash
npm test
npm run build
npm run preview
```

Der Produktionsbuild liegt in `dist/`. `npm run preview` ist **nur zum lokalen Testen**, nicht als eigener Hosting-Server vorgesehen.

## 4. GitHub Pages veröffentlichen

### 4.1 Repository erstellen

In GitHub ein neues Repository z. B. `fitnesshub` anlegen. Mit GitHub Free muss es für Pages öffentlich sein. Das Repository enthält nur den Quellcode, keine persönlichen Aktivitätsdaten. Verwende ein leeres Repository ohne initiales README, falls du den folgenden Git-Befehl unverändert ausführst.

Im entpackten Projektordner (Pfad und GitHub-Namen anpassen):

```bash
git init
git add .
git commit -m "FitnessHub – Supabase migration"
git branch -M main
git remote add origin https://github.com/DEINNAME/fitnesshub.git
git push -u origin main
```

Wenn du ein bestehendes Git-Repo weiter nutzt, ersetze dessen Code bewusst durch diese neue Version und ziehe die Änderungen in deinem eigenen Entwicklungsworkflow nach. Kein `git push --force` nötig.

### 4.2 Konfiguration für den Build

Im GitHub-Repository **Settings → Secrets and variables → Actions → Variables → New repository variable**:

| Repository Variable | Wert |
|---|---|
| VITE_SUPABASE_URL | https://DEIN_PROJEKT.supabase.co |
| VITE_SUPABASE_PUBLISHABLE_KEY | sb_publishable_… (oder alter anon-Key) |
| VITE_ALLOW_REGISTRATION | true oder false |

Es sind **Variables**, nicht geheime Daten. Der Publishable Key landet absichtlich im Browser-Bundle. Gib dem Workflow niemals einen Service-Role-/Secret-Key, ein Datenbankpasswort oder einen persönlichen GitHub-/Supabase-Access-Token. Die Vite-Konfiguration verweigert nichtöffentliche Supabase-Schlüssel schon beim Build.

### 4.3 Pages aktivieren

1. **Settings → Pages → Build and deployment → Source: GitHub Actions** wählen.
2. Unter **Actions → Deploy FitnessHub → Run workflow** den Workflow für Branch `main` starten. Ein Push auf `main` löst danach automatisch Deployment aus.
3. Erfolgreicher Build führt Tests aus, baut React und PWA, lädt nur `dist/` hoch und veröffentlicht sie. Die URL findest du in Settings → Pages oder im Deploy-Job.
4. Stelle sicher, dass die URL in Supabase Auth als Site URL und Redirect URL korrekt eingetragen ist.

Die mitgelieferte Datei `.github/workflows/deploy.yml` ermittelt den Pages-Basispfad automatisch über die offizielle Configure-Pages-Action. Das funktioniert sowohl unter `/fitnesshub/` als auch bei einer User-Website oder Custom Domain unter `/`. Die App verwendet Hash-Routing; neu laden funktioniert deshalb ohne serverseitige SPA-Rewrite-Regeln. Manifest, Icons und Service Worker werden ebenfalls relativ zum Basispfad ausgeliefert.

**Deployment ist nicht schon durchgeführt.** Du führst diese Schritte in deinen eigenen GitHub-/Supabase-Konten aus. Kein eigener Hosting-Server, kein Hosting-Login und keine Server-Runtime werden benötigt.

## 5. iPhone als App

1. Die GitHub-Pages-URL in Safari öffnen.
2. Teilen → **Zum Home-Bildschirm**.
3. FitnessHub starten und mit deinem Supabase-Konto anmelden.
4. Daten werden über Supabase auf verschiedenen Geräten synchronisiert.

HTTPS ist für Service Worker und Auth wichtig (localhost gilt in Browsern als Entwicklungs-Ausnahme). Der Service Worker lädt nur die statische Oberfläche, Manifest, App-Icons und gebaute Assets vor. Auth- und Datenbankantworten werden nicht offline gespeichert; die Supabase-SDK verwaltet die lokale Sitzung im Browser. Bei fehlender Verbindung kannst du nicht zuverlässig speichern. Nach einem Deployment ggf. alle App-Tabs schließen und neu öffnen, um die neue Version zu aktivieren.

## 6. Datenmodell und Zugriffsschutz

| Tabelle | Zweck |
|---|---|
| fh_exercises | Benutzerbezogene Übungsbibliothek |
| fh_workouts | Trainingseinheiten, Sätze als JSONB |
| fh_plans | Trainingspläne und Satzvorgaben |
| fh_personal_activities | Namen und Farben persönlicher Aktivitäten |
| fh_checkins | Ein Häkchen je Aktivität und Datum |

Supabase Auth verwaltet Konten und Passwörter in `auth.users`. Es gibt keine eigene Passworttabelle. Die Benutzer-ID jeder privaten Zeile wird aus `auth.uid()` abgeleitet. Die RLS-Policies prüfen dieselbe ID pro Operation, einschließlich neuer Werte bei Updates. Unangemeldete Clients haben keine Tabellenrechte. Das kombinierte Fremdschlüsselpaar (Aktivitäts-ID und Benutzer-ID) schützt das Anlegen von Häkchen für fremde Aktivitäten, selbst wenn deren ID erraten wird. Ein eindeutiger Primärschlüssel verhindert doppelte Häkchen. Die Datenbank beschränkt Farben, Textlängen, Sätze, Gewicht, Wiederholungen, Dauer und Datumswerte.

Der öffentliche API-Key ist keine Autorisierungsentscheidung. Supabase prüft die Benutzer-JWTs und RLS bei jeder Anfrage; selbst direkte Data-API-Anfragen dürfen ausschließlich eigene Zeilen bearbeiten. Es gibt keine geheimen Browser-Schlüssel und keine Service-Role-Logik. Für den personalisierten Login speichert das SDK Session-Tokens browserlokal; bei gemeinsam genutzten Geräten abmelden. Wenn du später Skripte oder externe Abhängigkeiten hinzufügst, beachte XSS-Schutz; keine untrusted HTML-Ausgabe und keine unnötigen Drittanbieter-Skripte.

### Session-Sicherheit und automatische Abmeldung

- Standard: **30 Minuten Inaktivität**, pro Gerät und Benutzer auf 15/30/60 Minuten oder Aus einstellbar. Die Einstellung findest du in der Seitenleiste über dem Profil.
- Maus-, Touch- und Tastaturinteraktionen setzen den Timer zurück. Der Zeitpunkt wird pro Supabase-Session lokal gespeichert und zwischen Tabs synchronisiert. Beim erneuten Öffnen wird eine bereits abgelaufene Sitzung sofort gesperrt.
- Beim Ablauf blendet FitnessHub private Inhalte aus und ruft Supabase `signOut({ scope: "local" })` auf. Bei einem Fehler bleiben Inhalte gesperrt; die Abmeldung kann erneut versucht werden. Andere Geräte bleiben angemeldet.
- Dies ist eine clientseitige Komfort-/Schutzmaßnahme, keine serverseitig erzwungene Session-Laufzeit. Ein entwendeter Access Token kann bis zu seiner JWT-Ablaufzeit gültig bleiben. Einstellungen und Zeitstempel im Browser können nicht als Autorisierung dienen; RLS bleibt maßgeblich.
- Der Produktionsbuild enthält eine Content Security Policy als HTML-Meta-Element. JavaScript darf nur vom eigenen Origin geladen werden; API-Verbindungen nur zum konfigurierten Supabase-Origin und zum eigenen Origin. Inline-Skripte, fremde Frames und Plugins sind verboten. Inline-Style-Attribute bleiben für dynamische Diagramme erlaubt. GitHub Pages erlaubt keine frei definierbaren HTTP-Header; `frame-ancestors` kann daher nicht über diese Meta-CSP erzwungen werden. Lokaler Vite-Devserver bleibt ohne CSP für HMR.
- Für das aktuelle private Projekt ist die E-Mail-Bestätigung auf Wunsch deaktiviert. Neue Konten können sich sofort anmelden; die E-Mail-Eigentümerschaft ist damit nicht überprüft. Für öffentliche Nutzung empfehlen wir Bestätigung mit SMTP. Die Datenbank-RLS wird dadurch nicht geändert.


## 7. Prüfstatus und Abnahme

```bash
npm test
```

Die sechs automatisierten Tests führen die Originalmigration in PGlite (echter PostgreSQL-WASM-Engine) aus. Supabase Auth-Rollen und `auth.uid()` werden lokal simuliert. Sie prüfen anonyme Zugriffe, beide Nutzer getrennt, Besitzerwechsel, direkte fremde Check-ins, doppelte Häkchen, Datenvalidierung und kaskadierende Löschung. Kein Live-Supabase-Schlüssel wird benötigt.

Optional: der Browser-Test prüft die React-App gegen simulierte Supabase-HTTP-Antworten. Mit Python und Playwright:

```bash
VITE_BASE_PATH=/fitnesshub/ VITE_SUPABASE_URL=https://demo.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_demo_placeholder npm run build
VITE_BASE_PATH=/fitnesshub/ npm run preview -- --host 127.0.0.1 --port 4173
```

In einem zweiten Terminal:

```bash
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/ui-smoke.py
```

Für ein vorhandenes Chromium kann `CHROMIUM_PATH` gesetzt werden. Der Test prüft E-Mail-Bestätigungsmeldung, Anmeldung, Aktivität anlegen, Check-in und Undo, Workout, Trainingsplan, Reload, mobile Ansicht und Logout.

**Vor einer produktiven Nutzung live abnehmen:** Nach Migration in deinem Projekt zwei Testkonten A/B verwenden (Custom SMTP oder autorisierte Teamadressen). Mit A einige Aktivitäten und Workouts erstellen. B darf diese nicht sehen oder ändern. Prüfe zusätzlich Login, E-Mail-Weiterleitung, Persistenz nach Reload und an einem zweiten Gerät, An-/Abhaken, PWA-Installation und GitHub-Actions-Deployment. Die Tests vor Lieferung ersetzen nicht diese Prüfung gegen den tatsächlich konfigurierten Supabase-Dienst.

## 8. Fehlerbehebung

- Site zeigt „Supabase verbinden“: GitHub-Variablen prüfen und neu deployen; lokal `.env.local` und Dev-Server neu starten.
- Auth-E-Mail fehlt: Auth-Mailrate, Teamadresse, SMTP-Konfiguration und Spam prüfen.
- Bestätigungslink landet falsch: vollständige Site- und Redirect-URL mit Basis-Unterpfad und Slash eintragen.
- Tabellenfehler: Migration genau einmal in dem Supabase-Projekt ausführen, dessen URL gesetzt ist.
- Fehler bei Deployment: Settings → Pages → Source GitHub Actions; Build-Logs prüfen. Der Standard-Branch ist `main`; bei anderem Branch Workflow anpassen.
- Leere Ansicht nach Login: Datenbank- und RLS-Konfiguration prüfen. Niemals RLS abschalten als Fehlerbehebung.
- Kosten: Für den persönlichen Gebrauch kann der Free-Tarif genügen. Supabase kann kostenlose Projekte bei geringer Aktivität pausieren; im Dashboard reaktivieren. Grenzen und SMTP-Anbieter können sich ändern.

## 9. Alte Daten

Dies ist eine eigenständige neue Version für ein frisches Supabase-Projekt, basierend auf FitnessHub 2.0. Der frühere MySQL-Quellcode wurde nicht in diese ZIP übernommen. Falls Version 2 bereits betrieben wurde, ist ein separater Datenimport (Benutzer-ID-Mapping von alten IDs zu neuen Supabase-UUIDs, Datenexport und kontrollierter Import) notwendig. Passwörter/alte Sessions werden nicht übernommen. Die alte Datenbank nicht löschen, bevor ein solcher Import verifiziert ist.

## Quellen und relevante Dokumentation (geprüft am 27.12.2026)

- https://vite.dev/guide/static-deploy
- https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/database/secure-data
- https://supabase.com/docs/guides/auth/redirect-urls
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/reference/javascript/auth-signup


Der optionale PWA-Test `python3 tests/pwa-smoke.py` (gleicher Preview-Server) prüft den Service-Worker-Scope unter `/fitnesshub/`, isolierten statischen Cache und Offline-Laden der öffentlichen App-Oberfläche. Ein zusätzlicher Build-Test bestätigt außerdem, dass ein ungeeigneter Secret-Key beim Build abgewiesen wird. Der tatsächliche Supabase-Dienst und GitHub Actions sind noch nicht live ausgeführt worden.

**Hinweis zu GitHub Pages:** Projekte unter derselben `github.io`-Origin teilen browserlokalen Speicher. Halte andere Websites unter derselben Origin vertrauenswürdig; für strikte Origin-Isolation nutze eine eigene Domain oder Subdomain.

## Community und geteilte Profile

Die zusätzliche Migration `20261228104739_fitnesshub_community_profiles.sql` legt `fh_profiles` an. Beim ersten Community-Aufruf entsteht ein privates Profil. Nutzer können Anzeigename und Sichtbarkeit ändern; nur bewusst öffentlich geschaltete Profile werden anderen angemeldeten FitnessHub-Nutzern angezeigt. Private Profile sind nicht auffindbar.

Die RPC `fh_profile_snapshot` prüft die Berechtigung bei jeder Abfrage und gibt nur Aktivitätsnamen, Farben, Check-in-Tage, Trainingstypen, Trainingsdauer und zusammengefasste Statistiken zurück. E-Mail-Adressen, persönliche Trainingsnotizen, Titel, Sätze und Trainingspläne werden nicht geteilt. Die bestehenden fünf privaten Fitness-Tabellen behalten ihre eigenen RLS-Regeln. Beim Privatstellen werden neue Abrufe sofort verweigert; bereits gelesene Inhalte können naturgemäß nicht aus fremden Browsern zurückgerufen werden.

Der Vergleich verwendet denselben Zeitraum (7, 30 oder 90 Tage): aktive Tage (mindestens ein Check-in oder Workout), Check-ins, Einheiten und Minuten. Der eigene Vergleich ist auch mit privatem Profil möglich. Die Community ist nur für eingeloggte Nutzer sichtbar, nicht öffentlich im Web indexierbar.

## Administration
Migration `20261228113211_fitnesshub_admin.sql` creates a protected admin role, global settings, registration guard and audit log. Initial admin assignment is a privileged database operation: insert the intended existing auth user UUID in `fitnesshub_private.admins`. Never grant admin based on editable user metadata or automatically to the first signup. After login the Administration menu appears only for authorized accounts. The public default visibility is a recommendation shown when a new user opens their profile, not automatic publication. Existing visibility choices remain intact. Disable registrations to block new auth.users rows (including dashboard-created users); existing login remains enabled. Auth events are available only insofar as Supabase retains them; infrastructure logs are not included. App audit records include role changes, settings and visibility changes. No credentials, tokens or passwords are included. Use strong unique administrator passwords; email confirmation is disabled in this project's current configuration.
