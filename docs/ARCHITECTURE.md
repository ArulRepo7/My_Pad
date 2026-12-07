# MyPad architecture and delivery plan

## Product contract

MyPad is an offline-first personal workspace for Android and web. The supplied master specification is the product backlog; this repository implements it incrementally. This development increment is not a production release. Cloud accounts, notification delivery, and a persistent document library remain planned. Optional AI processing is implemented in a separately configured local Python gateway.

## Boundaries

`apps/client` is a shared Expo / React Native / TypeScript application. React Navigation adapts to a desktop sidebar or mobile bottom navigation. Zustand publishes committed local state. React Hook Form and Zod validate editors. TanStack Query is installed at the application boundary for future remote queries; it does not replace local storage or perform speculative cloud writes.

`src/domain` owns business models, calendar dates, and exact money calculations. `src/storage` owns durable transactions and versions. Platform resolution selects IndexedDB for web and expo-sqlite for Android. `src/store.ts` publishes state only after the local transaction commits. UI components share tokens for theme, typography, spacing, fields, dialogs, and controls.

`backend` is one Spring Boot modular monolith. Module boundaries will be `identity`, `notes`, `tasks`, `calendar`, `reminders`, `finance`, `documents`, `sync`, and `shared`. The first migration provisions account ownership, versioned records, idempotency receipts, and an ordered change feed. It is a protocol foundation, not a complete finance schema. Dedicated relational domain tables, constraints, JPA entities, API validation, and authorization tests precede domain API exposure. The default security configuration denies requests other than health checks.

No Python service is required for ordinary app operations. `services/ai` is the optional FastAPI gateway for OpenAI and local Ollama. It handles ephemeral document extraction, receipt vision, exact financial metrics plus model explanations, and OpenAI/local Whisper transcription. The browser never stores a provider key, and every content-bearing request requires confirmation. Only reviewed results explicitly saved in the existing editor enter local storage. Persistent file/blob stores and S3 document storage remain separate future work.

## Decisions

1. **Local-first commit.** Record, version, tombstone, and immutable outbox operation are stored in the same local commit. The UI must not show a successful save before storage acknowledges it. Storage failure leaves the editor open. Local-only operation does not require an account, server, or Python.
2. **Snapshot repository for the first increment.** A single versioned snapshot makes records plus outbox commits atomic while the data model stabilizes. This is bounded by browser/device storage and is not the final design for large libraries. Before document import or large datasets, migrate to indexed entity tables/object stores and an outbox table in a versioned migration; retain the snapshot as a recoverable backup until verification succeeds. Never store file bytes in this snapshot.
3. **Exact finance.** The client stores positive minor-unit integers as decimal strings and calculates using BigInt. INR/USD/EUR use 2 decimal places; JPY uses 0. User input with excess precision is rejected, never rounded silently. Cloud Java calculations use BigDecimal and explicit currency precision. Currency totals are isolated; there is no implicit conversion. Opening balance, income, expenses, and limits remain separate concepts. This increment has no opening-balance feature.
4. **Budget visibility.** Budgeting starts disabled. Budget summary widgets require both enabled budgeting and at least one configured budget. Finance has an empty configuration state only when the user explicitly enables budgeting. Turning it off preserves saved budgets but hides their widgets. Transactions and analytics remain available independently.
5. **Calendar projection.** Calendar cells and agenda query existing task and transaction records. Events are separate records. Calendar selection never duplicates tasks. Task dates are local calendar dates. Event times currently use the device's local zone; named-zone scheduling and DST ambiguity handling are deferred and must precede cross-device calendar synchronization.
6. **No synthetic personal data.** A new install has clear empty states. Dashboard counts and financial charts derive from saved local records.

## Synchronization design (planned, not connected)

The client currently records durable operations but neither transmits nor acknowledges them. The local-only workspace has no implicit cloud owner. Uploading it requires an explicit account connection and a user choice to merge/import. Never attach local data to whichever account happens to log in.

Future protocol:

- Partition local databases, caches, outboxes, attachments, query caches, and cursors by immutable account ID. Guest data stays in its own partition. On sign-out, stop workers, abort requests, clear in-memory state, close the partition, and open guest storage. Do not show the prior account's cached data while loading.
- Push an operation UUID, record UUID, entity kind, expected server version, and payload. Server identity comes exclusively from verified authentication, never a client-supplied owner ID. Use an account-scoped idempotency receipt persisted in the same database transaction as the record change and feed entry. A replay returns the original result without applying again.
- Maintain a distinct server base version and local revision before connecting the current outbox. Local revisions are not equivalent to server versions. Process a record's queued operations in order, rebasing successors only after a confirmed acknowledgment. Remove exactly the acknowledged operation IDs; concurrent edits remain queued.
- A base-version mismatch returns a conflict with both versions. Preserve the local payload and remote payload. Financial conflicts always require an explicit choice or a correcting transaction; never use silent last-write-wins. Notes may offer a merge preview. Deletion versus edit also requires conflict handling.
- Pull through an account-scoped monotonically ordered cursor, not device timestamps. Apply a pulled page and its cursor in one local transaction. Never overwrite a locally dirty record. Include tombstones until all supported device cursors have advanced or a documented retention/rebootstrap policy applies.
- Retry transient failures with capped exponential backoff and jitter; pause permanent validation/authentication failures. Retain payloads until acknowledged. Use foreground reconnect/manual sync triggers and supported platform background mechanisms without promising guaranteed background delivery.
- Upload original file bytes independently with checksum verification and resumable object keys. Metadata and annotation records can sync independently; mark an attachment available only after object verification. Recover metadata-only and object-only failures without duplicating bytes or records.
- Use HTTPS, short-lived access tokens, rotating revocable refresh sessions, secure platform token storage, password hashing, reset-token expiry, session inventory, rate limits, and server-side authorization on every read/write/search. Authentication, cross-account isolation, idempotency, conflict, and tombstone integration tests are release gates.

## Documents and recurrence designs

Future highlight anchors combine document checksum/version, page number, exact quote with prefix and suffix context, normalized text range, and normalized geometry where available. Re-anchor with quote/context first and verify range/geometry. If ambiguous, preserve the note and show an unresolved anchor rather than pointing to unrelated text. General document notes have no selection anchor. Original files remain immutable; original comments and MyPad annotations use separate stores.

Recurring tasks require a series definition plus occurrence identity `(seriesId, scheduledLocalDateTime, timeZone)`, a unique constraint, and per-occurrence completion and exceptions. Generate a bounded horizon idempotently. Editing or completing an occurrence cannot modify future completions. Define month-end, leap-year, DST, selected-weekday, and recurrence-end policies before implementation.

Reminders require a durable schedule keyed by occurrence and schedule version. Reconcile native notification IDs after task/event changes, cancel obsolete schedules, and handle permission denial and quiet hours. Browser reminders cannot promise delivery when the browser is closed. Keep foreground fallback and explain platform limitations in the eventual UI.

## Delivery milestones

| Increment | Scope                                                                                                                                                                 | State                                       |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| 1         | Shared responsive app; local notes, tasks, events, finance, optional budgets; local analytics; search; themes; durable change tracking; backend/security foundation   | Implemented; see README for verified checks |
| 2         | Rich-text editor, attachments, subtasks, recurring occurrences, task history, full calendar views, reliable platform reminders                                        | Planned                                     |
| 3         | Document import, local file/blob repositories, PDF/TXT/image readers, DOCX capability handling, folders, bookmarks, quote/context highlights, personal document notes | Planned                                     |
| 4         | Registration/login/reset/deletion, secure JWT sessions, authorized domain APIs, PostgreSQL domain tables, OpenAPI, account partitions and conflict-aware sync         | Planned                                     |
| 5         | Dashboard widget controls, richer finance periods and reports, CSV/PDF export, data import/backup, accessibility audit, Android release and security/load testing     | Planned                                     |
| 6         | Explicit-consent AI document tools, receipt OCR with user verification, financial insights/estimates, voice drafts via OpenAI and local models                       | Implemented at user request; provider configuration and real-device validation required |

## Release gates and known limits

The app is local-only. Browser storage can be evicted and is not a backup. Snapshot size/outbox growth needs migration and compaction before large datasets. Account isolation is a design requirement, not a tested implemented feature, because accounts are not available. Device storage is not separately encrypted by MyPad. Production requires an export/recovery workflow, security review, real-device Android testing, accessibility checks, schema upgrade tests, browser quota tests, and two-device sync fault testing. Do not deploy the initial backend as a finished API.

Official references: [Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/), [Expo SDK](https://expo.dev/sdk), [Spring Boot](https://docs.spring.io/spring-boot/system-requirements.html).
