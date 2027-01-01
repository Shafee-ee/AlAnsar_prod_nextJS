# Quran feature audit

**Audit date:** 2027-01-01  
**Scope:** Read-only review of the Quran application, local data, reading/audio state and feasibility of the proposed personal library and Ramadan journey.  
**Status:** Repository inspection only. No application code, production data, dependencies, schema or deployment configuration was changed. No tests, emulator or build were run for this audit.

## Executive summary

The Quran section already has a local Arabic Tanzil Uthmani dataset, client-side Surah/Juz browsing and search, dynamic reader pagination, one persisted current Ayah, authenticated Surah/Ayah bookmarks, one Mishary Alafasy recitation source, and locally persisted last-track listening position. It does not have full English or Kannada Ayah translations, standard Mushaf page/Hizb metadata, a distinct personal Quran library, read-completion tracking, playback history/statistics, or a Ramadan plan.

The bundled JSON is 1,613,697 bytes (about 1.54 MiB). It has 114 Surahs, 6,236 Ayahs and 30 Juz start boundaries. It does **not** identify a Mushaf edition or carry Mushaf page or Hizb boundaries. The reader’s displayed “Page x of y” is dynamically measured for the current viewport and font size; it is not an original Mushaf page number and must not be used as one.

## Repository evidence and status caveat

The Quran code is concentrated in:

- `public/quran/` and `scripts/buildQuranDataset.mjs` for source material and the generated index.
- `src/app/app/quran/page.jsx`, `src/app/app/features/quran/` and `src/app/app/features/quran/useQuranReader.js` for landing, list and reading UI.
- `src/lib/quranLocalStore.js`, `quranPagination.js`, `quranSearch.js`, `quranRecent.js`, `contentIdentifiers.js` and `audioPlaybackState.js` for data/state helpers.
- `src/app/app/features/audio/AudioPlayerContext.jsx` and `src/app/api/audio/` for audio.
- `src/app/api/bookmarks/route.js` and shared personal-page/account components for account-backed bookmarks.

The current `docs/HANDOVER.md` says the Quran was left unchanged by Islamic Library work. Older sections of `docs/REMAINING_WORK.md` still include an earlier assessment that no Quran module/data existed. That statement predates the Quran implementation described below and is superseded by later SC-002 Quran-reader/audio entries. Current code and checked-in data were treated as the source of truth for this audit.

## 1. Quran data and architecture

### Verified data and identifiers

- `public/quran/SOURCES.md` identifies the displayed Arabic text as unmodified **Tanzil Quran Text (Uthmani, Version 1.1)** under CC BY 3.0, with text and metadata hashes. It says displayed strings are copied from source lines without normalization or rewriting.
- `scripts/buildQuranDataset.mjs` reads the retained Tanzil text and metadata sources, preserves 6,236 text lines and emits the compact JSON index. It maps each Ayah to a Surah-local number and a 1-based global index.
- `public/quran/quran.json` contains Surah number, Arabic name, transliteration, English meaning, revelation classification, Ayah count, revelation order and **Ruku count**; each Ayah has its number, Arabic text and global index. The latter fields are not Ruku boundaries.
- Juz metadata is 30 `(surah, ayah)` start pairs. The source metadata files are retained under `public/quran/source/`.
- Stable content IDs are defined by `src/lib/contentIdentifiers.js`: `quran:SSS:AAA` for an Ayah and `quran-surah:SSS` for a Surah. `src/lib/quranSearch.js` uses the Ayah ID format.
- No page or Hizb/rubʿ fields appear in the generated dataset or its build mapping. No named Quran edition/pagination method is stored beyond the Tanzil Uthmani text edition. The number “604” is not a verified property of this dataset.

### Translation and offline availability

- No full English or Kannada Ayah translation dataset is bundled in `public/quran/`, and the generated Quran entries contain Arabic text only. English Surah meanings are metadata, not Ayah translations. `src/lib/quranEssentials.js` and `QuranEssentialsScreen.jsx` contain a curated subset of named content/labels; this is not a full translation corpus.
- The app stores a validated dataset snapshot in IndexedDB database `alansar-quran-reader` (`snapshots` and `state` stores) through `src/lib/quranLocalStore.js`.
- `useQuranReader.js` reads the local snapshot first, then fetches same-origin `/quran/quran.json` if no local copy exists or the browser is online. Once a snapshot has been saved, the Quran text can be read offline. A first visit without a saved snapshot cannot load the dataset offline. This audit did not verify service-worker shell caching or cold-start behavior in a physical Android WebView; repository notes also leave that certification outstanding.
- The JSON is a static public asset; Quran text/search do not require a runtime external Quran API or Firestore access. Online mounts fetch it with `cache: "no-store"`, including consumers such as the Home Quran shortcuts that call the same hook. This is a potential repeat download/parse cost; actual production request frequency was not measured.

## 2. Reading experience

### Current landing and navigation

`src/app/app/quran/page.jsx` is the Quran route. It has Surah, Juz and Saved sections, a Continue reading card when a persisted Ayah is available, Surah rows with recitation controls, and Juz rows that open at their recorded start Ayah. Search is client-side through `searchQuran` and supports Surah names/aliases, English meanings, Arabic names/text, numeric Surah and `Surah Ayah` input. The UI caps results at 30.

The reader opens inline in the same route. It can also open from `/app/quran?surah=N&ayah=M`; the initial request is resolved against the persisted Ayah by `resolveQuranSelectedIndex`. The route does not update its query as the reader moves. Tapping an Ayah or moving to a different dynamically measured page updates the selected Ayah and persisted `entryId`.

`QuranSurahReader.jsx` computes page ranges from the available viewport height, rendered font and text width with `paginateAyahRanges`. It renders Arabic with RTL direction and Arabic language metadata, local font styling, Ayah markers and Surah-opening/Bismillah handling. A page that cannot fit an Ayah remains vertically scrollable. The displayed page count and Ayah range therefore vary with screen dimensions and font choice; these are reader-layout pages only.

### Position, return and settings

- `useQuranReader.js` persists one `entryId` in IndexedDB state. This resumes one current Ayah, not a per-Surah history or completion record.
- The position changes on direct entry, explicit Ayah selection and reader page navigation. Scrolling through text does not mark an Ayah as reached or update progress.
- Returning to the list is an in-route `readerOpen` state change. There is no explicit saved list `scrollTop`, search query, selected tab or list restoration record. The code does not render a last-opened highlight in the Surah list.
- `QuranSurahReader.jsx` stores font size (18–42, default 28) and white/sepia/dark background in the same IndexedDB reader state. Line height is a fixed 1.9. These preferences are shared across Surahs.
- The visible reading pane is internally scrollable. No explicit scroll-position persistence or reset is present when a newly measured page replaces its contents. This is a potential reader UX defect to verify in a browser; it is not evidence of a confirmed user-facing failure.
- Search text and selected tab are React state. `section=saved` can initialize the Saved tab, but the app does not persist the other list state.

### Bookmarks

`BookmarkButton`, `QuranSavedSections.jsx` and `/api/bookmarks` support saving whole Surahs and individual Ayahs. The reader’s bookmark control targets the currently selected Ayah; Surah bookmark controls are available in the audio/expanded player flow. IDs are stable as described above. Saved pages are account-gated and use authenticated Firestore-backed bookmark documents under `users/{uid}/bookmarks`; list reads use the existing personal pagination helper. These bookmarks are not an offline-only local feature.

## 3. Audio experience

- A global `AudioProvider` and `AudioPlayerHost` are mounted by `AppLanguageContent.jsx`, so the player can remain mounted while navigating between app routes.
- The shared HTML audio element handles recitation and radio. The recitation queue is all 114 Surahs, with previous/next, repeat, seek, pause/resume, stop/close, mini/expanded player and queue UI. `preload` is `metadata`.
- The only reciter in the catalog is Mishary Alafasy, `mishary-alafasy/r1`. `/api/audio/recitation` reads MP3Quran API v4 metadata and validates HTTPS stream hosts under `mp3quran.net`; the returned audio URL is then assigned directly to the HTML audio element. Radio metadata uses MP3Quran radio ID 79, with a radio stream URL provided by that service.
- Recitation metadata is revalidated/cached for 86,400 seconds and radio metadata for 300 seconds. The MP3 stream itself is not proxied through Vercel by the reader and is streamed from the provider/CDN. There is no app-managed audio download/cache; the browser’s media buffering is outside app persistence.
- `audioPlaybackState.js` and `AudioPlayerContext.jsx` persist one last listening track, URL, metadata, duration and playback position in localStorage. Position is restored paused after metadata loads. No multi-track playback history, per-Surah listening time, play count or completion statistics are stored.
- `quranRecent.js` stores up to 12 unique Surah numbers in localStorage and the app records them on opening a Surah/Ayah and starting recitation. This merges reading and listening recency and does not preserve event type or timestamps.
- `navigator.mediaSession` metadata and action handlers are implemented. This supports browser/host integration, but background/lock-screen playback is platform-dependent; repository notes call for physical Android verification. No native foreground audio service is visible in the inspected implementation.

Personal most-played Surahs cannot be derived accurately from the current recent list and one last-track position. It would require a new on-device play-event/count model (with clear treatment of starts, short plays, repeats and radio) or backend data if cross-device statistics are required.

## 4. Personal Quran library feasibility

| Proposed item | Existing foundation | Feasibility / gap |
| --- | --- | --- |
| Favourite Surahs | Stable Surah bookmark ID and account-backed Saved section | Already supported as bookmarks for authenticated users. Offline favorite state and signed-out favorites are not present. |
| Bookmarked Ayahs | Stable Ayah ID and account-backed Saved section | Already supported; data is Firestore-backed and auth-gated. |
| Recently read Surahs | `quranRecent.js` updated on open | Reading is mixed with listening, no timestamps, and only the latest 12 unique Surahs are retained. Split read/listen histories if the library needs clear semantics. |
| Recently played Surahs | Same merged recent helper updated on recitation start | Cannot be distinguished from recently opened items. A separate local key/model is sufficient for a device-only list. |
| Personally most-played Surahs | None | Add on-device counters/events; no historical counts can be reconstructed. Cross-device totals require backend sync and approval. |
| Independent reading/listening progress | Reading `entryId` in IndexedDB; last audio position in localStorage | The two foundations are already separate. Reading is one current Ayah, listening is one current track; neither is a richer per-Surah progress ledger. |
| Restore list position, search and selected tab | Only current Ayah is persisted; `section=saved` is a route query option | Can be stored locally in the existing Quran IndexedDB state object or encoded in route state. Avoid treating search/list state as reading completion. |

Device-only recents, play counts, UI state and a reading-plan ledger can operate without Firebase. Existing saved bookmarks already incur authenticated API/Firestore activity. Any cross-device progress, plan or statistics synchronization would need a data model, privacy/product decision and additional Firestore reads/writes; no schema changes are recommended without approval.

## 5. Ramadan Quran journey feasibility

### Foundations and achievable local design

All 30 Juz have verified start pairs. These can be mapped to stable global Ayah indexes using the existing ordered Surah/Ayah data. A plan can assign Juz ranges without depending on the reader’s responsive page layout:

- 10-day plan: 3 Juz per day.
- 15-day plan: 2 Juz per day.
- 30-day plan: 1 Juz per day.

Those are straightforward defaults, not current features. Daily targets, per-prayer optional subdivisions, completed section IDs, the selected plan and an unfinished session can fit in on-device IndexedDB state without a backend or new service. A session can resume from a stable Ayah/Juz anchor. Explicit progress data should distinguish assigned, started/current, reached (if observed) and user-marked complete.

The current reader only knows the selected Ayah after an Ayah tap or page navigation. Opening a section is not evidence that it was read. Reaching an Ayah through scroll is not currently measured. Audio playback is listening and must never count as reading completion. Accurate completion should therefore be an explicit user action such as “Mark this section complete”; that remains a self-report, not proof of reading. If scroll-based “reached” progress is desired, it should be a separate signal and not completion.

### Decisions and limits

- Ramadan can be 29 or 30 days, while the proposed 30-day plan has 30 daily units. The product must choose whether a 30-day plan in a 29-day month compresses one day (e.g. two units on one day), extends beyond Ramadan, or offers a different schedule. This cannot be inferred from current data.
- Plan start date, Hijri calendar source, local timezone behavior and handling of calendar disagreements require client/Ustaad approval. No calendar/Islamic date service was found in the Quran architecture inspected.
- Five-prayer optional targets can divide a day’s assigned Ayahs/Juz across five named slots, but no Quran-after-prayer target model currently exists. Whether slots are labels or time-based reminders needs approval.
- Falling-behind adjustment can recalculate remaining uncompleted Ayah/Juz ranges across remaining plan days while keeping completed ranges fixed. The user should see and accept changed targets; the application must not silently change the plan.
- Existing notification infrastructure includes app notification/reminder code outside Quran, including local notification coordination. Quran reminders could reuse that infrastructure with opt-in permission and a small recurring schedule. The current Quran has no reading-plan reminder flow; notification delivery, platform limits and Ramadan date scheduling must be verified before implementation.

## 6. Cost and architecture assessment

| Cost area | Current state / likely impact |
| --- | --- |
| Vercel compute | Static Quran JSON and local search/reader pagination need no per-Ayah server compute. Audio metadata routes call MP3Quran and use revalidation (daily for recitation, five minutes for radio); this creates cached route work, but audio bytes are served from the external stream URL, not relayed by these routes. A device-only library or plan adds no Vercel compute. |
| Firestore | Quran text and reader position are not stored in Firestore. Signed-in Surah/Ayah bookmarks use the existing user bookmark collection/API. Device-only plans, recents and play counters have no Firestore cost. Cross-device sync would add reads/writes and needs approval. |
| Audio bandwidth | The app streams from MP3Quran/CDN. Bandwidth is primarily on the provider/CDN path. The repository gives no current provider tariff, contract or measured usage, so monetary cost/limits cannot be established here. Do not assume the provider is free. |
| External API | MP3Quran v4 is used for recitation/radio metadata. Revalidation reduces metadata fetch frequency. Provider availability, API terms and rate/cost limits are not documented in the repo and need external confirmation before material scale changes. |
| Device storage | The JSON is about 1.54 MiB before browser storage overhead; an IndexedDB copy is already used. Small local state for history, play counts and a plan should be negligible. Audio is not persistently cached; offline audio downloads would require separate storage, licensing/provider review and potentially substantial space. |

No exact production usage, external provider pricing or storage quota was available from repository evidence. These cost statements are architectural estimates, not billing measurements.

## 7. Gaps, defects and regression risks

### Verified missing functionality

- Full English/Kannada Ayah translation data and translation-selection UI.
- Mushaf page map, Hizb/rubʿ boundaries, edition/page attribution and canonical Mushaf pagination.
- Persistent list search/tab/scroll/expanded state and last-opened Surah highlight.
- Per-Surah read history, explicit reading completion or Ramadan plan.
- Separate read versus played recents, multi-item listening history and per-Surah play counts.
- Managed audio caching/downloads and an offline recitation catalog.
- Quran-specific reminder/plan UI.

### Potential risks to validate during a future implementation

- Reader page ranges change with viewport and font size. Persisting a dynamic page number would be unstable; use Surah/Ayah/Juz identifiers.
- Only a selected Ayah is persisted. Do not reinterpret it as “reached” or “read complete.”
- A single localStorage recent list currently mixes opening and playback, so simply surfacing it under “recently read” or “recently played” would mislabel data.
- The single-state IndexedDB write uses a merged object from the hook’s React state. New features should avoid stale concurrent updates overwriting one another; consider a functional serialized update helper before adding several independent state writers.
- `useQuranReader` fetches the full JSON with `no-store` on each online hook mount. Adding more hook consumers could increase transfer and parsing work; a shared in-memory provider or deliberate cache policy should be considered without compromising data refresh requirements.
- Physical-device offline cold start and background audio behavior are not certified by this source inspection.

No regression was experimentally reproduced in this audit. Potential issues above are code-derived risks, not claims of confirmed failures.

## 8. Recommended stages and dependencies

1. **Approve source and reading semantics.** Ustaad/client confirms the Quran edition/source, any translation sources, whether a future canonical Mushaf page edition is required, and the difference between selected, reached and explicitly completed reading.
2. **Reading continuity and device library.** Persist list tab/search/scroll, separate read and listening recents, add last-opened highlighting, and keep reading/listening progress independent. Reuse the Quran IndexedDB state and stable IDs. Decide whether bookmarks remain account-only or need a local signed-out mode.
3. **Audio history/personalization.** If wanted, define play-count semantics and store per-Surah events locally; expose playback history and most-played. Decide whether data is device-only or synced before considering Firestore changes. Verify Media Session behavior on target Android devices.
4. **Ramadan journey model and UI.** Agree on plan day allocation, 29-day behavior, Hijri/date source, five-prayer subdivision, completion semantics, catch-up recalculation and reminder behavior. Implement locally first, with stable Juz/Ayah ranges and explicit completion.
5. **Optional sync/reminders.** Reuse existing authenticated bookmark and notification infrastructure only if product approval requires account sync/reminders. Obtain approval for any Firebase schema, access-pattern, notification or migration work before implementation.
6. **Canonical Mushaf pagination/translations (only if approved).** Acquire and validate properly attributed page/Hizb mappings and translation editions; do not derive page numbers from the current responsive pagination or invent missing metadata.

## 9. Decisions requiring client or Ustaad approval

- Which English and Kannada Ayah translations, editions and attribution should be used, if full translations are desired?
- Is responsive reader pagination acceptable, or is a named Mushaf edition/page map required? If required, which edition and page convention?
- What qualifies as completion: explicit mark only, or a separate reached marker plus explicit completion?
- For 30-day plans in 29-day Ramadan, compress, extend, or change the plan option? Which Hijri calendar/start-date source governs?
- Should the five daily prayer targets be simple labels, user-entered targets, or time-linked reminders? What should catch-up adjustment do?
- Should personal library, listening history and reading plans stay on one device, or sync across authenticated devices? This decision controls privacy, Firestore design and costs.
- Which notification preferences and Android background-audio behaviors are required, and on which supported platforms should they be verified?

## Verification performed

This report is based on inspection of repository guidance, handover/backlog records, Quran source/build files, route/components, state helpers, bookmark/audio API routes and existing Quran tests. The existing test files were inspected as evidence of test coverage, but no tests or production build were run because the requested task is a read-only audit. No external provider pricing or live API behavior was verified.
