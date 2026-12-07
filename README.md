# MyPad

A calm, offline-first personal workspace for Android and the web. This repository contains the first working development increment of the supplied MyPad product specification.

## Run the client

Use **Node 24 LTS** (`.nvmrc`) and npm. The machine's Node 25 is outside Expo SDK 58's supported engine range.

```powershell
npm ci
npm run web
```

For Android, run `npm run android` with a configured Android SDK/emulator, or `npm start` and open the project with a compatible Expo Go/development client. Android runtime validation requires an emulator or physical device; web checks do not validate native SQLite behavior.

For the production web preview:

```powershell
npm run build:web
npm run preview -w @mypad/client
```

Open [MyPad preview](http://127.0.0.1:4173). The production export includes a versioned service worker that caches the application shell. Wait for its first installation before going offline. Offline cold launch requires HTTPS or localhost and supported browser storage/service workers. The development server does not install the offline shell. Host the export at the origin root; subpath hosting needs matching Expo and service worker scope configuration.

## Available in this increment

- Responsive desktop sidebar and mobile bottom navigation; light, dark, and system themes.
- Dashboard with live task counts, today's schedule, pinned/recent notes, and local financial summaries.
- Notes with local auto-save, categories, tags, pinning, favorites, archives, and search.
- Tasks with description, category, priority, due date, status, completion/reopening, and filtered lists.
- A monthly calendar and selected-day agenda showing existing tasks, separate events, and transactions.
- Income and expense records with categories, payment methods, edits, and confirmed deletion.
- Exact decimal money entry and calculations; separate INR/USD/EUR/JPY amounts without implicit exchange conversion.
- Optional budgets for custom date ranges, hidden by default; local category and income/expense charts.
- Global keyword search, name/currency/privacy/layout preferences, and clear local save/error states.
- IndexedDB on web and SQLite on Android. Each write includes version tracking and an outbox operation; deletes produce tombstones.
- Spring Boot security/database foundation, PostgreSQL Flyway migration, Docker Compose, and CI checks.

**AI tools:** open AI assistant in the desktop sidebar, or Workspace → Open AI assistant on a phone. Choose local Ollama or OpenAI through the separate Python AI service. Tools include document summaries and questions, receipt extraction, spending analysis and estimates, and recorded voice-to-draft creation. Every upload requires confirmation. Generated notes and transactions open as editable drafts and are never saved automatically. See [AI setup and supported models](services/ai/README.md).

**Still planned:** rich-text formatting and attachments; subtasks and recurrence; additional calendar/report views; reminders; document library/readers/highlights; account/JWT workflows; connected cloud synchronization; data export/import. The Java backend currently exposes health only and rejects other requests. The outbox is durable change tracking, not a working sync connection. See [architecture, sync protocol, and delivery milestones](docs/ARCHITECTURE.md).

## Checks

```powershell
npm run typecheck
npm test
npm run build:web
# Install a browser once, then run the production browser suite:
npx playwright install chromium
npm run test:e2e -w @mypad/client
mvn -B -f backend/pom.xml verify
```

On Windows, the browser suite can use an installed Edge: set `$env:PLAYWRIGHT_CHANNEL='msedge'` before running it. Browser tests cover persistence, task/calendar projection, note auto-save and search, exact finance, optional budget visibility, event validation, mobile layout, and offline cold launch. Unit tests cover storage failure recovery, concurrent writes, stale versions, tombstones, date validation, precision, and currency separation.

## Run the backend foundation

Use Java 17+ and Maven 3.9+. Copy `.env.example` to `.env` and replace the development password. Compose reads `.env`; Maven requires the same variables in its shell environment.

```powershell
docker compose up -d postgres
$env:DATABASE_PASSWORD='your-local-development-password'
mvn -f backend/pom.xml spring-boot:run
```

Health: [localhost:8080/actuator/health](http://localhost:8080/actuator/health). No server is required for ordinary offline client features. AI requests require the separate [Python service](services/ai/README.md); they do not use the Java health-only foundation.

## Data and release limits

Local data belongs to the current browser profile/app installation. Clearing application data or browser eviction can remove it; cloud backup and export/recovery are not connected yet. Do not use this development increment as the only copy of important financial or document information. MyPad does not yet encrypt local storage separately from the device/browser. The snapshot repository is intentionally a first-increment implementation; indexed per-entity stores and outbox compaction precede large datasets and documents. See the architecture document for migration, authentication, synchronization, and release gates.

Dependency audit: npm currently reports three moderate findings through Expo’s build fingerprint tooling and minimatch ([advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249)). Resolve and revalidate these before a production release. The suggested automatic fix downgrades Expo across SDK generations and has not been applied.

## Core document reader increment

Open **Documents** in the desktop sidebar, or **Workspace → Open document library** on mobile. Import PDF, DOCX, TXT, JPG or PNG (up to 10 MB). Read files locally, navigate PDF pages, search/select text, zoom/rotate, and resume reading after reopening. Rename, favorite, create folders, move, and recover trashed documents without rewriting original bytes. DOCX uses reflowed layout; images do not have OCR text selection. No upload or Python service is required for reading.

This implements audit/core-reader stages 1–2 of the Document Viewer Master Enhancement prompt. Highlights, bookmarks, document-specific personal notes, vocabulary, and contextual AI dictionary/translation inside the reader are still pending stages 3–9. Existing standalone AI tools remain unchanged until their viewer integration is implemented. See the [viewer audit and staged plan](docs/DOCUMENT_VIEWER_AUDIT.md). Android uses the bundled offline reader in a WebView; physical-device verification is still required.
