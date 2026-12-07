# Document viewer audit and staged implementation

## Existing state

The repository has no document library, reader, stored original files, bookmarks, or document annotation entities. The AI workspace has a temporary PDF/DOCX/TXT picker and an ephemeral FastAPI extraction endpoint. That endpoint is not a viewer. General notes are stored in the workspace snapshot and must not be reused for document annotations.

Existing reusable pieces are Expo/React Native/Web, document-picker, SQLite, IndexedDB, the shared UI, UUIDs, and the consent-gated OpenAI/Ollama gateway. No authenticated cloud sync exists. None will be implied by this enhancement.

## Sequence and acceptance gates

1. Audit: this report.
2. Core library/reader: immutable imported bytes; independent metadata/progress; PDF/DOCX/TXT/JPG/PNG adapters; navigation, zoom, rotation, text selection, cached search, reading-position restoration. Verify before annotation work.
3. Annotation foundation: separate bookmarks, highlights, notes; quote/context anchors plus checksum, page and offsets; unresolved/ambiguous anchors remain explicitly unresolved.
4. Personal notes: multiple independent notes per anchor, indicators, editing, source navigation and orphan recovery.
5. Language assistance: reuse existing provider/consent client inside the viewer for dictionary, explanation, vocabulary and grammar. Do not create another assistant module.
6. Native language: user-entered language preference, bilingual responses, follow-up context. Label model interpretation and uncertain dictionary/etymology claims.
7. Reading AI: page/selection/whole-document scopes with disclosed truncation, source verification and cancellation.
8. AI-to-document-notes: explicit edited saves to document-specific entities only, never general notes. Session conversation history remains ephemeral unless opted in.
9. Refinement: offline restart tests, all formats and native device tests, large/corrupt inputs, original-byte integrity, regression tests.

## Storage and API design

Keep imported bytes outside the existing workspace snapshot. Use a separate guest-local document database with independent original-file, metadata, progress and future annotation stores. Import bytes and metadata atomically. Stable document IDs survive renames and moves. Changes carry versions/timestamps. Trash initially retains originals; future annotation retention must not depend on file availability. Future cloud migration must partition by authenticated owner before any upload, extend the existing idempotent sync design, and transfer original bytes independently.

Future document notes contain their own ID, document ID/checksum, quote/prefix/suffix, page/location, optional range/geometry, title, user content, AI content/provenance, language, type, highlight association and timestamps. Highlights can be removed without deleting notes. No annotation writes modify original files.

## Rendering decision and limitations

The first reader uses bundled PDF.js, sanitized Mammoth DOCX conversion, browser text/image rendering, and a message bridge. Web hosts this in an isolated iframe; Android hosts the same offline runtime in React Native WebView. This keeps files on-device and avoids a new native PDF package requiring a custom Expo development build. It is a documented alternative to a dedicated native PDF view. All runtime code is bundled, with no CDN dependency.

PDF rendering is page-at-a-time; text extraction is cached. DOCX is a continuous reflowed document, not an exact Word pagination engine. Text and DOCX expose location/scroll progress rather than invented pages. Images have no text search/selection until OCR is explicitly added. Password-protected PDFs, malformed files and unsupported formats must show errors. External links/resources and active DOCX HTML are blocked. PDF source annotations are not edited; rendering every source annotation type is outside the first stage.

The initial limit is 10 MB per import; base64 adds storage overhead. Browser storage is subject to quotas/eviction and is not a backup. A dedicated file/Blob migration and recovery/export workflow precede large libraries. Android compilation is not a substitute for emulator/device testing; WebView selection, keyboard, copying and memory behavior require physical validation.

## Stage status

Stages 1–2 are the scope of the first verified viewer increment. Stages 3–9 remain pending and are not represented by placeholder controls or advertised as complete. Existing standalone AI document tools remain intact until their reading actions can be migrated into the verified viewer without regression.

References: [PDF.js](https://mozilla.github.io/pdf.js/), [Mammoth security](https://github.com/mwilliamson/mammoth.js#security), [Expo FileSystem](https://docs.expo.dev/versions/latest/sdk/filesystem/).
