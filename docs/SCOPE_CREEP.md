## Devotional administration permission and editor correction — 28 December 2026

The approved administration work updates desktop and mobile devotional management. Admin and Superadmin can permanently delete eligible never-published drafts and archived entries; Ustaad cannot. Published content can be removed from the active library through existing targeted unpublication/archive flows, preserving release history and recovery. Editor actions now distinguish saving a draft/revision from publishing the selected entry, surface server validation and stale-revision errors, and keep existing entries open if category initialization fails. No content, permissions outside this scope, public reader behavior, or Firebase Storage rules were changed. Focused checks and production build passed before the authorized commit/push; no production devotional records were used for verification.

# Al Ansar Weekly — Additional Scope Requirements

## Public devotional heading audit and compact rows — 25 December 2026

The client requested investigation of possible English/Kannada heading reversals before data correction. A read-only audit covered all 366 stored devotional records (361 published, 2 unpublished and 3 archived). Stored entry, approved revision and active release fields agreed for the one suspicious row. The public snapshot API returned all 361 active release items with zero heading-field mismatches. The frontend selects `headingEn` in English and `headingKn` in Kannada without transposition. The client approved correcting Dua entry `dv_142df333-4527-4c63-be66-5ba8759f7297` to `headingEn: "Qathmul Qur'an Dua"` and `headingKn: "ಖತ್'ಮುಲ್ ಖುರ್'ಆನ್ ದುಆ"`. This was saved through `updateDevotionalEntry()` as revision `rev_6d9f0119-249c-47c0-af26-ad1e27550302`, validated, audited and published through `publishDevotionalEntryChange()`. Active release 9 `release_8dd15246-423e-4e62-a683-4db675e3b430` includes the corrected pair. Arabic, structured content, category, topic, ordering, reference and all unrelated entries were verified unchanged.

Public collection entry rows now show only the localized heading and local bookmark control. The `Saved` chip follows `All` in each category topic row; `All`, `Saved` and topic chips share selected-state colors with accessible contrast in both themes. Search, local published snapshots/offline behavior and the shared reader are retained. This update does not change back-button consistency.

## Approved public Devotionals upgrade — Stages 1–3 — 25 December 2026

The client approved a staged upgrade to public devotional browsing and reading. Stage 1 is the only implementation authorized in this step. Do not add onboarding, tutorials or instructional popups. Keep the public published snapshot as the content source, preserve entry IDs/content, do not change publication logic or the devotional admin interface, and do not expose controls for later stages before they are implemented.

### Stage 1 — Reading foundations (implemented locally)

- Keep all eleven collections browsable inline and show compact rows with only the selected-language heading and bookmark control.
- Provide one-tap local bookmarks and an accessible Saved section spanning all categories. Persist stable devotional content IDs in the existing IndexedDB state store and support offline use.
- Preserve collection, topic, search and scroll state when returning from the shared reader.
- Use the shared reader for Arabic-first display, local bookmark, share, copy, adjustable Arabic font size, focus mode and adjustable auto-scroll. Preserve structured chapters, verse/couplet rows, chorus markers and repetition counts. Previous/next follows the active topic.
- Support English/Kannada and light/dark themes, with Android top/bottom safe areas and readable contrast.

### Stage 2 — Recitation support (implemented locally)

- Add a compact reader counter for a devotional. **Implemented locally:** sticky reader bar with unlimited count, one-step undo, reset, independent optional personal target and haptic preference. Settings and target configuration open in a compact bottom sheet. Count and target are stored per stable devotional ID in the existing offline IndexedDB reader state. Dated local count buckets support daily routine progress.
- Add user-managed personal recitation targets with persistent progress and clear completion/reset behavior. Targets are explicitly labeled personal and are never inferred from religious practice.
- Reminder scheduling moved to Stage 3. No reminder controls were part of the original Stage 2 counter implementation.

### Stage 3 — Devotional reminders and My Routine (implemented locally; final manual acceptance pending)

- Add one-time, daily and weekly reminders in the shared reader. Clock-time recurring reminders use the existing Capacitor Local Notifications plugin's native repeat schedules. One-time and prayer-relative reminders use stable one-shot IDs, a seven-day rolling prayer timing horizon and reconciliation on app launch/resume, visibility, connectivity and six-hour active intervals. Prayer-relative scheduling uses the app's current location, calculation method and offsets. Notification taps open the related devotional reader.
- Persist reminder definitions locally, support edit/enable/disable/delete, request notification permission, replace stale schedules, and reconcile against OS pending notifications without duplicate IDs. Clock schedules are recalculated in the device's current timezone; prayer schedules use the selected prayer location timezone.
- Add My Routine to the public library. It lists reminders, optional daily targets and today's count from Stage 2 `dailyCounts`, keyed by local date. Historical date buckets remain in IndexedDB; a new local date displays a fresh tally without deleting history.
- Keep reminders and routine preferences local/offline with no login. Do not modify publication data, admin functionality, notification backend APIs or prayer preferences.
- Final manual phone acceptance of Stages 1–3 remains pending. No deployment or APK rebuild occurred.

Subsequent stages require their own implementation and acceptance. This staging does not authorize backend/publication/admin changes or APK rebuilds.

## Notification preference compact controls — 24 December 2026

Approved UI refinements are implemented locally: the prayer sound picker is a grouped single-line list with aligned preview/tick slots; Silent has no preview action. Prayer modes use five rows and four icon columns with a shared translated legend and accessible button names. Existing sound/mode handlers, permissions and scheduling are preserved. The general preferences list uses theme variables, and the bottom navigation background fills the viewport through the safe area. Broader dark-mode inconsistencies remain low-priority; this change is limited to the notification settings surface. Temporary privacy-safe push registration diagnostics are preserved and remain marked for removal after the issue is resolved. Existing tests passed 4/4; `npm run build` passed with 148 generated pages; `git diff --check` passed. Physical Android acceptance remains pending.

## Temporary privacy-safe push registration diagnostics — 24 December 2026

Approved for investigation of production `POST /api/notifications/devices` HTTP 400 responses. The API/device update code now emits structured warnings with fixed rejection reasons and safe validation metadata only. It never logs FCM tokens, installation secrets, hashes, authorization headers or personal information. It preserves validation, authorization, transaction semantics and response bodies. Existing notification/account tests passed (3/3) and `git diff --check` passed. This is diagnostic-only instrumentation and must be removed after the issue is resolved. No deployment, production mutation, emulator or APK rebuild was performed.

## Notification preferences physical-test corrections — 24 December 2026

Approved corrections UI-05–UI-08 are implemented locally. The page hierarchy now starts with Back to Profile and places its heading, description, Namaz accordion and existing preferences under the standard app surface. The main panel uses a 24px radius. Failed device-push registration is no longer presented as confirmed enabled. UI-06 was a longstanding source typo (`push.enable` used as a React child instead of `t.enable`); repository history shows no prior correction to regress. Its button now has translated text and an icon. The bottom bar is centered at its capped width with side safe-area padding; notification preferences activates Profile.

The push request path is Capacitor token registration → `POST /api/notifications/devices` → server feature-flag check (`NATIVE_PUSH_REGISTRATION_ENABLED === "true"`) → input/installation validation → existing authorization and Firestore transaction. The physical report alone cannot distinguish a disabled production flag from another backend 503 because the route intentionally returns a generic unavailable response. Production flag, Firebase Admin configuration and deployment logs remain an external diagnostic dependency. No push or production write was attempted. Four existing focused suites passed; `npm run build` passed with 148 generated pages and `git diff --check` passed. Physical Android acceptance is pending.

## Physical Android acceptance refinements — 24 December 2026

The user requested additional fit and loading corrections for the approved homepage containers and rejected the nearby-mosque modal on Qibla. These approved refinements are implemented locally: Latest Articles has a taller cropped image and a two-line title; DigiPaper has taller proportion-preserving covers and a single-line type label; both containers remain equal in height. Qibla nearby results appear inline beneath the compass and existing controls with natural page scrolling. Existing navigation, locale/theme behavior, carousel behavior, provider and directions flows are retained.

The image issue was traced to homepage opt-in to the existing Next image optimizer plus a load treatment that kept covers transparent until `onLoad`. This can leave images blank in a WebView if the optimizer response does not complete. The affected homepage sections now use the existing direct browser image branch, with its standard browser loading/cache behavior. This does not introduce a new image system. Manual Android acceptance remains pending. See `HANDOVER.md` and `REMAINING_WORK.md` for affected paths and verification results.

## Approved Android launcher and homepage container refinements — 24 December 2026

The user approved launcher assets generated from `public/al-ansar-logo.png`, preserving the pen mark and blue branding, with density-specific legacy, adaptive and round resources and sufficient mask-safe padding. The existing header logo must remain unchanged. The homepage should use the shared 24px radius, 10px padding and specified shadows for Hadith, Latest Articles, DigiPaper and suitable major containers; nested covers use approximately 14px rounding and their own soft shadow. Preserve approved distinctive cards, homepage structure, carousel interaction, publication-type rotation and all locale/theme behavior.

DigiPaper retains its position beside Latest Articles, displays up to two covers side by side from a single publication type, preserves the type label and links each cover to its own publication. Do not display per-issue title/number. Latest Articles and DigiPaper outer heights match. Four focused existing test files and the production build (148 pages) passed, as did `git diff --check`. Manual launcher/homepage acceptance remains pending; no APK rebuild or deployment was performed.

## CF-001 Azaan notification audio implementation — 24 December 2026

The user supplied a 32.235-second recording and authorized local integration. The full audio was pitch-preservingly time-compressed to 29.022 seconds with FFmpeg (no abrupt truncation); a 28.978-second mono PCM CAF is also prepared for possible future iOS use. The sound selector and preview, Android native raw notification sound and fresh immutable channel are implemented. Existing prayer preferences, stable reminder IDs and timing behavior are preserved. Four focused prayer test files, the production build (148 pages) and `git diff --check` passed.

Redistribution permission remains pending confirmation before any public release containing this audio. Physical Android sound/preview acceptance and all iOS integration/acceptance remain pending. This implementation supersedes the 23 December “keep Azaan hidden” status for this supplied recording; the historical rejection of the noisy Lebanese recording remains in force and no audio from that recording is used.

## Purpose

This document records additional requirements agreed upon during the development of the Al Ansar Weekly mobile application.

## Consolidated physical Android feedback and corrections — 23 December 2026

The user accepted Tasbih including Set Pace and the Gentle/Traditional Chime audio on Android. Notification settings layout requires refinement; the revised layout from FIX-05 is still pending physical acceptance. The following corrections are approved and implemented locally, without removing any historical scope requirement:

- **FIX-01:** restore a separate rejected-question section/count on website and mobile. Exclude rejected questions from active moderation, display rejection details, preserve records/history/authorization, and distinguish rejected answers awaiting revision. This later instruction supersedes the previously recorded CF-010 cleanup request to remove the Rejected section; both records remain for audit history.
- **FIX-02:** resolve obsolete staff review notices associated with rejected questions, including persisted inbox notices; keep unread counts accurate and prevent stale moderation navigation. Preserve owner closure notices and history, including for accounts that are both moderators and owners.
- **FIX-03:** change Keli Nodi CTA to “Ask our scholars” and localized Kannada/accessibility copy, preserving the approved card and CF-003 workflow.
- **FIX-04:** tapping a date in Gregorian or Hijri mode opens the existing reminder sheet with the chosen date. Keep the existing manual form and shared reminder logic.
- **FIX-05:** consolidate Namaz notification preferences into a collapsed-by-default section with shared sound selection and five expandable prayer rows showing current mode. Preserve Off, Selected sound, System sound, Silent and accepted chime previews.
- **FIX-06:** hide the unavailable Azaan choice and remove the rejected Lebanese recording link/development copy. Retain the approved requirement for a clean, licensed recording strictly under 30 seconds as an external dependency; no new audio sourcing is authorized.

Implementation and verification status are recorded in `REMAINING_WORK.md` and `HANDOVER.md`. Automated local checks and a production build pass; physical acceptance for these corrections remains pending. All unrelated pending scope and acceptance states remain in force.

## SC-005 Qibla mosque refinement and acceptance update — 24 December 2026

The approved Qibla entry is an outlined **Find nearest mosques** button that opens an in-place bottom sheet. The sheet displays at most the three closest results in distance order, with name, approximate distance and directions; its prominent “View all nearby mosques” action opens the existing `/app/mosques` route. Reuse current permission, provider, API quota/rate protection, loading/error and Google Maps fallback behavior. Reuse results across SPA navigation only in short-lived memory; do not add persistent Google Places content caching. Preserve the compass and homepage Quick Access design.

Manual Android feedback on 24 December: production location lookup and results are verified; directions remain unconfirmed. Tasbih automatic pace is accepted. The CF-005 reminder interface is accepted, while actual scheduled notification delivery is not verified. Rejected-question count and separate click-to-view access are accepted, conditional on rejected questions staying out of the active moderation queue. This latest decision supersedes the historical request to remove the tile; retain both records.

Implementation and verification evidence, current Google Cloud configuration caveats, full backlog categorization, iOS work and priority are recorded in the 24 December `REMAINING_WORK.md` and `HANDOVER.md` sections. No other backlog item is authorized by this refinement.

## Formal scope revision — Client meeting, 22 December 2026

This dated revision records CF-001–CF-008 from the client meeting. The original scope sections and acceptance criteria below are retained as historical requirements. This revision changes current priority/status only where stated; implementation details labelled proposed remain subject to client approval. The consolidated acceptance matrix, dependencies and sequencing are in `REMAINING_WORK.md`.

### CF-001 — Prayer notification audio

**Confirmed, revised 23 December 2026:** users may select an approximately 29-second Azaan notification sound (strictly under 30 seconds for iOS) or short chimes. “30-second Azaan” describes audio duration, not a notification 30 minutes before Namaz. Add preview, four choices (Azaan, Gentle Chime, Traditional Chime, Silent), locally bundled compatible media, sound changes applied to future prayer notifications, and preserve existing per-prayer/timing behavior. Do not truncate the Azaan mid-phrase. Existing preference migration must not enable Azaan. Android notification channels are immutable, so changed sound uses versioned channels while scheduled records retain stable IDs. iOS custom files must be bundled and under 30 seconds; no iOS project is to be created in this task.

**Implementation status and asset decision — 23 December 2026:** original local Gentle and Traditional chimes, sound selector/previews, preference migration and Android channel scheduling are implemented and tested. The user rejected the proposed Lebanese protest recording due to potential background noise. It is not approved, bundled or available for preview. Keep Azaan disabled until a clean recording strictly under 30 seconds with documented redistribution permission is approved; do not spend more time sourcing audio now. Prayer native scheduling is Android-only in the existing repository; iOS bundle files and request mapping are prepared but not device-verified. Manual Android/iOS acceptance remains pending.

**Notification reliability audit — 23 December 2026:** local prayer scheduling has a seven-day horizon, source-level Android boot restore support and inexact fallback when exact-alarm access is unavailable; physical delivery acceptance is outstanding. The coordinator cancels current app-owned schedules before fresh timing is ready and ignores timing errors, so a missing-cache fetch failure can remove valid reminders without a visible error. Replacement also has a cancel-before-create/schedule failure window with no rollback. Overdue one-shot alarms are restored by the current Capacitor plugin at roughly 15 seconds after boot, potentially clustering missed reminders. Horizon replenishment requires an active app/resume/reconnect; no iOS project exists. The 7-day product decision, physical Android lifecycle tests, iOS native provision and isolated-staging FCM prerequisites remain open. Full audit findings and evidence are in `docs/REMAINING_WORK.md` and `docs/HANDOVER.md`; no source or production changes were made during the audit.

**Prayer reliability fix status — 23 December 2026:** the timing-before-replacement and safe schedule-replacement defects are fixed locally. The coordinator resolves/validates the complete seven-date timing set with the existing cache fallback before scheduling, preserves matching reminders on timing failure, shows localized status, and removes obsolete prayer-only schedules after explicit setting changes. It retains the six-hour, resume and online refresh triggers, coalesces concurrent refreshes and persists the last successful timing configuration locally so a changed configuration can invalidate legacy schedules across restarts. Replacements diff stable IDs, prepare required channels, schedule changes before pruning stale prayer-only requests and attempt rollback after partial failure. Capacitor scheduling is not atomic; rollback can fail and the UI exposes that uncertainty. Mocked regressions passed (17 prayer cases across four focused files), as did the production build (148 pages) and diff check. Android physical acceptance, native partial-failure/reboot/Doze/permission tests and iOS native support remain outstanding. No emulator, APK rebuild, deployment, FCM or production infrastructure change occurred. Full affected files and verification details are in `docs/REMAINING_WORK.md` and `docs/HANDOVER.md`.

### CF-002 — Tasbih pace calibration

**Confirmed:** preserve the current simple Tasbih design and add Set Pace. After three taps, one per completed recitation, average the two elapsed intervals. Count calibration taps as recitations. Require explicit Start for automatic increments; provide Pause/Resume, remaining-time display, cancel and recalibration. Persist calibrated pace locally per saved counter. Pause on backgrounding or leaving the screen and require explicit resume; protect against duplicate timers and unintended increments from Undo, Reset, counter switching or target completion. No microphone, authentication or network is required. This implementation is recorded in `REMAINING_WORK.md`; phone acceptance remains pending.

### CF-003 — Search-first question submission

**Confirmed:** make the submission entry point more apparent; require every question to be searched against the existing Q&A archive first; show close matches and existing answers; permit submission only after the user indicates the answers are insufficient. Audit and reuse the existing semantic search-first architecture, signed receipts, quotas and authorization. Existing signed-in policy proposal/behavior is not changed by this feedback; resolve any conflict through the existing client confirmation record.

### CF-004 — Sehri cutoff

**Confirmed:** calculate a recommended Sehri cutoff as Fajr minus 20 minutes, using existing Mangalore regional data and AlAdhan timing sources for the selected date and location. **Approval required:** client approval of wording that clearly distinguishes the recommended precautionary cutoff from the actual Fajr deadline. Reuse current location and prayer timing infrastructure.

### CF-005 — Calendar personal and fasting reminders

**Confirmed scope revision — 23 December 2026:** the existing Islamic calendar supports general-purpose personal reminders and a convenient fasting reminder option. This replaces any earlier general-reminders-only description. Users can select dates in Gregorian or Hijri mode, see the selected Hijri/Gregorian dates and saved reminders, and add, edit or delete multiple reminders on a date. Reminder dates show a subtle marker. Personal reminders have a free-text required title, required notification time and optional notes; no predefined categories or content restrictions apply. Fasting reminders snapshot the selected date and prayer-timing location and use the existing effective prayer timing resolver plus CF-004 cutoff (effective Fajr minus 20 minutes). Options are previous evening at 8:00 PM, 30 minutes before cutoff, or both; previous evening is the default. If prayer timings cannot be resolved, disclose that and still allow an evening reminder. Preserve the approved calendar design, navigation, city selection, Hijri resolution and existing prayer reminders.

Schedule one-time local notifications with stable IDs separate from prayer notifications. Editing replaces associated schedules; deletion cancels all associated notifications. Never schedule elapsed times or claim success after permission/scheduling failure. Store reminders and explicit date/timezone/location snapshots locally and offline; changing calendar mode or city does not reschedule saved reminders. Support English/Kannada, Light/Dark/System, Android and future iOS APIs. Do not add recurrence, categories/tags/priorities, tracking/gamification, cloud sync, a separate planner or fasting calendar, backend APIs or a separate prayer calculation system. Implementation and verification status are recorded in `REMAINING_WORK.md` and `HANDOVER.md`; physical phone acceptance remains pending.

**Scheduling reliability update — 23 December 2026:** saved reminders now retain schedule status and verified notification IDs. Retry is available directly from an affected reminder. Saved future reminders reconcile on app resume/visibility and after notification permission is granted. Both-option retries only schedule missing stable IDs; expired times are excluded. Editing removes obsolete associated notifications, and failed deletion keeps the saved reminder so the user can try deletion again. Cleanup is limited to calendar-owned notification IDs, preserving prayer notifications. Focused mocked reliability tests and the production build passed. Physical Android notification lifecycle and future iOS acceptance remain pending; see `REMAINING_WORK.md` and `HANDOVER.md` for affected files, detailed verification and limitations.

### CF-006 — Scope reduction

**Confirmed:** streaks and XP are unwanted and are removed from the active implementation roadmap. Preserve their historical requirements and evidence; mark them inactive by this dated client revision, not deleted. Daily Routine, general habit tracking and Salah tracking remain pending explicit client confirmation. This does not cancel unrelated requirements or dependencies.

### CF-007 — iPhone compatibility

**Confirmed:** all supported functionality must be compatible with iOS. Audit Capacitor dependencies and identify native iOS requirements; record platform-specific limitations and physical-device acceptance requirements. Android verification alone is not iOS evidence. No iOS project is currently recorded in the handover, so compatibility status remains unverified.

### CF-008 — Design acceptance

**Confirmed:** client likes the current application design. Preserve accepted designs. Further visual changes require necessity or a client request recorded in scope; this does not reopen accepted design work.

## Additional agreed scope — Client requirements CF-009–CF-011, 22 December 2026

These are newly agreed requirements, not completed work. Preserve earlier scope and verification records. Inspect existing architecture before implementation and handle one authorized task at a time.

### CF-009 — Notification indicators

**Confirmed:** remove redundant chevrons from notification rows. Show a blue dot for unread notifications and a muted grey dot for read notifications. Preserve existing row background distinctions, click behavior and notification logic. This requirement is recorded only; implementation has not started.

### CF-010 — Question moderation recovery

**Confirmed:** moderators must be able to reverse approval for an approved but unassigned question, including existing questions in that state. Provide “Return to review” and “Reject question” actions; require confirmation before rejection. Persist valid status transitions and record each transition in workflow history. Before implementation, inspect current permissions, backend transition rules and notification side effects. This requirement is recorded only; implementation has not started.

### CF-011 — Quran reader redesign

**Confirmed:** replace single-verse pages with a continuous paginated reading experience. Keep complete short Surahs on one page where they fit. Paginate longer Surahs according to available reading space and selected font size. Preserve Arabic text accuracy, right-to-left layout, audio, bookmarks, themes and reading position. **Design approval is required before implementation.** This requirement is recorded only; design and implementation have not started.

### CF-010 acceptance and CF-011 design approval — 23 December 2026

The user manually accepted CF-010 after confirming that question rejection works as intended and the moderation interface looks correct. For CF-011, the user approved the traditional continuous RTL reading direction, Amiri Quran with its bundled license and native Arabic-number Ayah markers where supported, an approximately 28px default, viewport/font-size-based pagination, and preservation of existing Quran data and reading features. Implementation is authorized locally; deployment and APK rebuild are not authorized.

### Additional client confirmations and CF-010 refinement — 23 December 2026

- **Keli Nodi homepage redesign (approved; implementation not started):** include a prominent **“Ask our Ustaads”** call to action and a compact Question of the Day. This is a later, separately sequenced redesign.
- **Nearest mosque discovery (confirmed; provider decision later superseded):** make discovery accessible through both the Qibla screen and homepage Quick Access. The later 23 Dec provider revision below approves Google Places API (New) and records implementation and remaining conditions.
- **CF-010 rejected-question cleanup (authorized and implemented locally):** remove the Rejected tab/filter and its associated count, exclude rejected questions from active moderation lists, and immediately remove a question from the displayed list after successful rejection. Preserve rejected Firestore records, workflow history, existing rejection notifications and the question owner’s Closed status. Do not add a rejected-question archive. Preserve authorization and moderation behavior. Verification and affected files are recorded in `REMAINING_WORK.md` and `HANDOVER.md`.

### Physical Android feedback and sequential corrections — 23 December 2026

The user manually accepted Tasbih including Set Pace and accepted Gentle Chime and Traditional Chime audio. Prayer notification settings layout refinement remains required. This later feedback supersedes prior pending acceptance only for these items; preserve every other pending acceptance.

The user then authorized FIX-01 through FIX-06 sequentially. FIX-01 revises the earlier CF-010 rejected cleanup instruction: restore a separate Rejected question section/count in website and mobile, exclude rejected questions from active lists/counts, display recorded rejection reasons, distinguish rejected questions from rejected answers awaiting revision, preserve history/authorization/records and do not delete. FIX-02 addresses obsolete staff review notifications. FIX-03 changes Keli Nodi copy to “Ask our scholars” and corresponding Kannada/accessibility text. FIX-04 opens the existing calendar reminder form with a tapped date preselected while retaining the manual form. FIX-05 consolidates notification preferences under a collapsed Namaz section with expandable prayer rows and shared sound controls. FIX-06 hides unavailable Azaan UI and removes recording/development prompts while preserving the approved clean under-30-second recording dependency. Implementation, verification and outstanding acceptance are tracked sequentially in `REMAINING_WORK.md` and `HANDOVER.md`; no historical requirement is deleted.
- **CF-011 manual acceptance:** the user confirmed on 23 December 2026 that the deployed continuous Quran reading experience looks good on Android. Android manual acceptance is complete; iOS verification remains pending.

### SC-005 Find Nearest Mosque provider and UI scope revision — 23 December 2026

**Confirmed at this dated revision:** add a Find Nearest Mosque action to the existing Qibla screen and a Nearby Mosques shortcut to homepage Quick Access; both open the same screen. Use one-shot foreground location with permission, show a responsive bilingual list sorted by approximate straight-line distance, show only available names/address data, provide refresh and external map directions, and display provider attribution. Support loading, empty, permission/location and network failures. Avoid repeated requests and do not request background location. The later provider revision below specifies Google Maps attribution and controls.

This dated instruction supersedes the Google Maps preference and embedded-map requirements in historical SC-005 sections 13.2–13.6. No embedded map, paid API, mosque reviews/ratings, congregation times, registration or user-submitted listings are included. OSM's global database is appropriate in principle, with candidates tagged as `amenity=place_of_worship` plus `religion=muslim` and/or `building=mosque`; completeness and available addresses depend on local mapping. The Overpass public service's own [Commons guidance](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html) describes shared quotas/load shedding and identifies reliance by a general-audience app as a problematic backend pattern. A free third-party endpoint reviewed here has no established SLA. Provider status: **blocked pending a self-hosted Overpass endpoint or a provider with dependable production availability terms**. Do not wire public best-effort Overpass or introduce a paid service as a substitute. No mosque code has been implemented; manual acceptance remains pending and acceptance of previously implemented features remains deferred until remaining features are complete.

### SC-005 provider decision and implementation scope — 23 December 2026 (supersedes the OSM blocker above)

**Provider approved by the user:** Google Places API (New) Nearby Search Pro, subject to India pricing eligibility and billing configuration. The prior OSM assessment remains as historical evidence but is no longer a blocker or implementation instruction.

- Use `POST https://places.googleapis.com/v1/places:searchNearby`, `includedTypes:["mosque"]`, `rankPreference:"DISTANCE"`, a bounded circular search and `maxResultCount:20`. The sole field mask is `places.id,places.displayName,places.formattedAddress,places.location`, which Google currently lists under Nearby Search Pro. Do not request fields from Enterprise or Enterprise + Atmosphere tiers, including ratings, reviews, photos, opening hours, phone, website or summaries. No paid Routes or Directions API.
- Put the key only in server environment variable `GOOGLE_PLACES_API_KEY`. A server route validates parameters, makes no automatic retries, reserves a Firestore-transaction quota slot first, fails closed if quota storage is unavailable, and conservatively retains quota for provider errors/timeouts. The monthly application-wide hard ceiling is 30,000 calls and uses the `America/Los_Angeles` calendar month to match Google’s first-of-month midnight-Pacific reset. Atomic accounting spans Vercel instances through shared Firestore. A hashed per-client interval limits repeated requests. Client refresh is explicit, disabled while busy and locally throttled; no background searches.
- Google Maps directions use the standard cross-platform Maps URL with destination name/place ID. The screen shows literal, legible “Google Maps” attribution near its results. Place names, addresses and coordinates are not persisted; results exist only in transient screen state, consistent with Places content storage limits. Place IDs alone are exempt from storage restrictions but are also not persisted.
- Google’s current India table lists 35,000 free Nearby Search Pro billable events per month for eligible India billing accounts, then $9.60/1,000 through 5 million and $2.40/1,000 thereafter; global Pro cap is 5,000. India eligibility requires an India billing-account country and large majority of usage in India. Google aggregates the free SKU allowance across projects on the billing account, so this app’s 30,000 cap does not guarantee zero cost if the allowance is ineligible or shared usage consumes it. Verify the linked account’s usage and pricing before enabling production calls. Official references: [India pricing](https://developers.google.com/maps/billing-and-pricing/pricing-india), [India eligibility](https://developers.google.com/maps/billing-and-pricing/india), [Nearby Search field tiers](https://developers.google.com/maps/documentation/places/web-service/nearby-search), [monthly reset](https://developers.google.com/maps/billing-and-pricing/pay-as-you-go), [Places data rules](https://developers.google.com/maps/documentation/places/web-service/policies), [Maps URLs](https://developers.google.com/maps/documentation/urls/get-started), and [API key security](https://developers.google.com/maps/api-security-best-practices).
- Google Cloud Console owner steps: select the project and verify billing country/shared usage; enable **Places API (New)** under **APIs & Services → Library**; create an API key under **APIs & Services → Credentials**; restrict API access to **Places API (New)**; restrict source IPs only after stable Vercel egress is confirmed (dynamic egress may make IP restriction impractical; never use an HTTP referrer restriction for this server key); put the key in server-only Vercel variable `GOOGLE_PLACES_API_KEY` with no `NEXT_PUBLIC_` prefix; set a conservative Nearby Search daily quota (e.g. 967/day if the console offers it); add monthly budget alerts at 50/90/100 percent, understanding alerts are not spend caps. Do not create credentials, enable billing, or deploy without separately authorized operations.
- The `/app/mosques` route is shared by Qibla and Quick Access. It requests a one-shot foreground physical location, independent of the selected prayer/calendar city, and provides list, straight-line distance, refresh, empty/location/provider/quota states and Google Maps fallback. Support English/Kannada and Light/Dark/System. No embedded map, reviews, ratings, opening/congregation times, registration, user submissions, background permission or separate dashboard.
- Implementation is local; provider credentials/billing and physical-device manual acceptance remain pending. Preserve pending manual acceptance for all prior features. See the implementation, verification, affected-files and remaining-issues record in `docs/REMAINING_WORK.md` and `docs/HANDOVER.md`.

---

Only explicitly approved requirements shall be added to this document. It serves as the source of truth for additional development scope.

### Development rules

- Discuss and finalize requirements before implementation.
- Reuse existing architecture, APIs, components and database structures wherever possible.
- Do not introduce unrelated features, redesigns or refactoring.
- Do not modify existing approved functionality unless required by an agreed scope addition.
- Do not change the existing semantic Q&A search engine.
- Website feature parity and nonessential post-launch improvements shall be tracked separately in `POST_APP.md`.
- Implementation progress, testing results and technical blockers shall continue to be recorded in `docs/REMAINING_WORK.md`.
- Any ambiguity affecting functionality must be clarified before implementation.

---

## SC-001 — Interactive Location-Specific Hijri Calendar

**Status:** LOCKED — Approved for implementation

**Date agreed:** 10 December 2026

**Platform:** Mobile application (Android and iOS)

**Estimated effort:** 2–3 working days, subject to technical assessment.

### 1. Objective

Extend the existing homepage Hijri date display into a dedicated, interactive, location-specific calendar.

Users should be able to view the complete Islamic month, understand its relationship with the Gregorian calendar, browse previous and upcoming months, and receive updated calendar dates based on moon-sighting confirmations.

### 2. Existing functionality

The application currently includes:

- Location-specific Hijri dates displayed on the homepage.
- Moon-sighting authority configuration.
- Mapping of cities to moon-sighting authorities.
- Authorized moon-sighting confirmation through staff dashboards.
- Confirmed and estimated Hijri dates.
- Automatic Hijri date calculation based on existing month-start records.
- Estimated calendar dates for locations without a configured moon-sighting authority.

The new calendar must extend this existing functionality rather than replace it.

### 3. Navigation and location behaviour

Each city entry within the homepage Hijri calendar section must be clickable.

Clicking a city must open a dedicated calendar page for that specific city.

Examples:

- Clicking Mangaluru opens the Mangaluru calendar.
- Clicking Bengaluru opens the Bengaluru calendar.
- Clicking Delhi opens the Delhi calendar.
- Clicking Dubai opens the Dubai calendar.

The selected city must be passed to the calendar page and retained while browsing different months.

Opening another city's calendar must not change the user's saved location preference.

The calendar must open as a separate application page, not as a popup, modal or expanded homepage card.

A back navigation action must return the user to the previous screen.

### 4. Calendar page requirements

The calendar page must display:

- Selected city name.
- Current Hijri date for the selected city.
- Corresponding Gregorian date.
- Calendar confirmation or estimation status.
- Current month and year.
- Seven-column calendar grid with weekday labels.
- Gregorian and Hijri dates together.
- Previous month navigation.
- Next month navigation.
- Today button.
- Gregorian/Hijri calendar view toggle.

### 5. Gregorian calendar mode

In Gregorian mode:

- The primary calendar grid represents a Gregorian month.
- Gregorian dates are displayed prominently.
- Corresponding Hijri dates are displayed within each date cell.
- The current Islamic month's date range must be visually highlighted.
- Today's date must have a distinct visual treatment.
- The highlighted Islamic month must continue across Gregorian month boundaries.

For example, if Rajab begins on 10 December and continues into January, its corresponding dates must be highlighted in both December and January.

The highlight must be calculated dynamically rather than hardcoded.

### 6. Hijri calendar mode

In Hijri mode:

- The primary calendar grid represents an Islamic month.
- Hijri dates are displayed prominently.
- Corresponding Gregorian dates are displayed within each date cell.
- The complete Islamic month is visible without requiring navigation between Gregorian months.
- The month must contain either 29 or 30 days, depending on confirmed or estimated calendar information.
- Today's date must be visually distinguishable.
- The user can navigate to previous and upcoming Islamic months.

Both calendar modes must use the same underlying calendar data.

### 7. Month navigation

Users must be able to:

- Navigate to previous months.
- Navigate to upcoming months.
- Return to the current month using the Today button.
- Switch between Gregorian and Hijri calendar modes.

Changing the calendar month must not change the selected city.

Historical dates must use reliable stored records where available.

Future dates must be clearly identified as estimated when their month beginnings have not been confirmed.

### 8. Moon-sighting integration

The interactive calendar must reuse the existing moon-sighting authority system.

When an authorized administrator confirms a moon sighting:

- The confirmed beginning of the next Islamic month must be reflected in the calendar.
- The preceding Islamic month's length must be updated accordingly.
- Corresponding Gregorian and Hijri date mappings must be recalculated.
- Future estimated dates must be adjusted accordingly.
- All cities mapped to the affected moon-sighting authority must reflect the updated calendar.
- Cities belonging to unrelated authorities must remain unaffected.
- The homepage Hijri date and dedicated calendar page must remain consistent.

No manual editing of individual calendar dates should be required.

The system must not assume every Islamic month contains 30 days.

### 9. Example: Rajab 1448

The following example illustrates the expected calendar behaviour using the existing Mangaluru moon-sighting confirmation.

Confirmed beginning of Rajab:

- 1 Rajab 1448 — 10 December 2026
- 29 Rajab 1448 — 7 January 2027
- Possible 30 Rajab 1448 — 8 January 2027

#### Scenario A — Moon sighted on 29 Rajab

- Rajab contains 29 days.
- 8 January becomes 1 Sha'ban.
- The Rajab highlight ends on 7 January.
- Subsequent estimated dates are recalculated.

#### Scenario B — Moon not sighted on 29 Rajab

- Rajab contains 30 days.
- 8 January remains 30 Rajab.
- 9 January becomes 1 Sha'ban.
- The Rajab highlight ends on 8 January.
- Subsequent estimated dates are recalculated.

These dates are illustrative of the current calendar records and must not be hardcoded into the application.

### 10. Confirmed and estimated dates

The application must clearly distinguish between:

- Islamic months whose beginning has been confirmed by the applicable moon-sighting authority.
- Provisional dates within the current Islamic month.
- Estimated future Islamic months.
- Historical dates supported by reliable records.

A confirmed month beginning does not mean that the month's final length has already been confirmed.

Locations without a configured moon-sighting authority must continue using the existing estimated calendar mechanism.

Estimated dates must never be presented as official moon-sighting confirmations.

### 11. Language and interface

The calendar must support both English and Kannada.

It must follow the existing mobile application design system, including:

- Typography.
- Colours.
- Spacing.
- Navigation.
- Loading states.
- Error handling.
- Mobile responsiveness.

The calendar must remain usable on narrow mobile screens without horizontal overflow.

### 12. Administration

No new calendar administration module is required.

The existing moon-sighting management system remains the source of truth for confirmed Islamic month beginnings.

Existing authorization, authority mappings, audit history and confirmation workflows must be preserved.

### 13. Implementation boundaries

Included:

- Clickable homepage Hijri city entries.
- Dedicated location-specific calendar page.
- Gregorian and Hijri calendar modes.
- Current Islamic month highlighting.
- Current date highlighting.
- Previous and next month navigation.
- Today button.
- Confirmed and estimated date indicators.
- Automatic moon-sighting integration.
- English and Kannada support.

Excluded:

- Separate calendar administration system.
- Manual editing of individual calendar dates.
- Personal calendar events.
- Date-specific Duas and Istighfar.
- New Islamic occasion content management.
- Additional notification features.
- Unrelated homepage redesign.
- Website calendar implementation.
- Changes to the semantic Q&A search engine.

Excluded features may be considered separately but must not be implemented as part of SC-001.

### 14. Related decisions pending separately

The following requirements are not finalized under SC-001:

- Hijri date transition at Maghrib instead of midnight.
- Late-night moon-sighting confirmation deadline.
- Correction of previously confirmed month beginnings.
- Islamic occasion indicators and associated devotional content.

The calendar must remain compatible with the eventual approved Hijri date-transition policy.

These decisions must not be silently introduced or resolved during SC-001 implementation.

### 15. Acceptance criteria

- [ ] Every homepage Hijri city entry opens its corresponding calendar page.
- [ ] Mangaluru, Delhi and other cities retain their own calendar context.
- [ ] Opening a calendar does not change the user's saved location.
- [ ] Gregorian and Hijri dates are displayed together.
- [ ] Gregorian/Hijri view toggle works correctly.
- [ ] The current Islamic month is highlighted across Gregorian month boundaries.
- [ ] Today's date is visually distinguishable.
- [ ] Previous and next month navigation works in both calendar modes.
- [ ] Today button returns to the current month.
- [ ] Confirmed and estimated dates are clearly distinguishable.
- [ ] A 29-day Islamic month is handled correctly.
- [ ] A 30-day Islamic month is handled correctly.
- [ ] Moon-sighting confirmation updates the affected calendar automatically.
- [ ] Cities sharing an authority receive consistent updates.
- [ ] Unrelated authorities remain unaffected.
- [ ] Homepage and dedicated calendar dates remain consistent.
- [ ] Locations without configured authorities display estimated dates.
- [ ] English and Kannada interfaces work correctly.
- [ ] Loading and error states work correctly.
- [ ] Mobile layout has no horizontal overflow.
- [ ] Back navigation works correctly.
- [ ] Existing moon-sighting administration remains functional.
- [ ] Existing application functionality passes regression testing.

### 16. Implementation status

Not started.

Implementation may begin only after the additional scope discussion has been completed and development has been explicitly authorized.

---

## Scope register

| ID | Requirement | Approval status | Implementation status |
|---|---|---|---|
| SC-001 | Interactive Location-Specific Hijri Calendar | Locked | Not started |

## SC-002 — Quran, Devotional Library and Content Engagement

**Status:** LOCKED — Approved for implementation

**Date agreed:** 11 December 2026

**Platform:** Mobile application (Android and iOS), with supporting website administration functionality.

**Estimated effort:** 12–20 working days, subject to technical assessment, content availability and audio provider selection.

### 1. Objective

Expand Al Ansar Weekly into a comprehensive Islamic knowledge and devotional application by introducing:

- A complete Quran reading module.
- A manually curated devotional content library.
- A shared Arabic reading experience.
- Local-first content retrieval for fast and offline reading.
- Quran Radio and Quran audio functionality.
- Personal bookmarks and reading progress.
- Likes and comments for existing editorial content.

The implementation must retain Al Ansar Weekly's established identity as a religious knowledge platform and publication.

Reference applications may be used to understand functionality and user expectations, but their visual designs must not be directly copied.

---

### 2. Core architectural principles

The following principles apply throughout SC-002:

- Reading content must be available locally wherever possible.
- Opening an already downloaded Quran chapter or devotional entry must not require a server request.
- Content retrieval must not depend on likes, comments, authentication or other network-dependent functionality.
- Existing Firebase infrastructure must be reused.
- Existing bookmark functionality must be extended rather than duplicated unnecessarily.
- Shared components must be used wherever Quran and devotional reading requirements overlap.
- Religious content must come from verified sources or authorized Al Ansar content managers.
- Religious text must not be generated, rewritten or automatically corrected using AI.
- Existing Q&A search functionality must remain unchanged.
- Website public-facing feature parity is outside this scope and shall be reviewed in `POST_APP.md`.

---

### 3. Islamic content library

#### 3.1 Content categories

The application shall provide access to the following twelve content categories:

| No. | Category | Content type |
|---|---|---|
| 1 | Quran | Dedicated Quran module |
| 2 | Adkar | Curated devotional texts |
| 3 | Dua | Curated devotional texts |
| 4 | Swalath | Curated devotional texts |
| 5 | Aurad | Curated devotional texts |
| 6 | Prayer | Curated devotional texts |
| 7 | Moulid | Curated devotional texts |
| 8 | Qasida / Baith | Curated devotional texts |
| 9 | Rathib / Mala | Curated devotional texts |
| 10 | Jalsa | Curated devotional texts |
| 11 | Hajj / Umrah | Curated devotional texts |
| 12 | Ramadan | Curated devotional texts |

Quran shall have its own dedicated content structure and reading functionality.

The remaining eleven categories shall use a common devotional content system.

Separate database structures, APIs and reader implementations must not be created for each devotional category.

The category names and Kannada equivalents must be confirmed with the content managers before publication.

#### 3.2 Initial content volume

Approximately 331 devotional entries are expected to be prepared manually by two dedicated Al Ansar content managers.

Known examples include:

- Jalsa: approximately 70 entries.
- Ramadan: approximately 33 entries.

These numbers are planning references only.

Category counts must be calculated from the actual published content and must not be hardcoded.

The system must support future additions, corrections and removals without requiring application updates.

---

### 4. Application navigation and presentation

#### 4.1 Homepage access

The existing application homepage shall provide a clear entry point into the Islamic content library.

Users must be able to access Quran and all eleven devotional categories.

The exact homepage placement and visual presentation shall be finalized before UI implementation.

The existing homepage must not undergo an unrelated redesign.

#### 4.2 Library landing page

The library landing page shall provide:

- Access to Quran.
- Access to all eleven devotional categories.
- Search functionality.
- Access to saved devotional content.
- Clear category names and published entry counts.
- English and Kannada interface support.

The layout must follow Al Ansar's existing blue, white and gold design identity.

The interface should resemble a curated religious library rather than a generic social media feed.

#### 4.3 Devotional category page

Selecting a devotional category must open its dedicated collection page.

For example:

- Selecting Jalsa opens the Jalsa collection.
- Selecting Ramadan opens the Ramadan collection.
- Selecting Moulid opens the Moulid collection.

Each collection page must provide:

- Category name.
- Published entry count.
- Search within the category.
- Ordered list or table of contents.
- Access to individual devotional entries.
- An indication of saved entries where applicable.
- An option to begin reading the collection sequentially.

Entries must follow the display order defined by content managers.

The complete text of every entry must not be rendered simultaneously on the category page.

#### 4.4 Individual devotional reader

Selecting an entry opens a dedicated reading page.

The reader must display:

- Localized English or Kannada heading.
- Complete devotional text.
- Category information.
- Save or unsave action.
- Arabic font-size controls.
- Reading background and text-colour preferences.
- Previous and next entry navigation.

Users must be able to move between entries without returning to the category page each time.

The reader must prioritize readability and minimize unnecessary visual distractions.

Likes and comments must not be displayed for devotional entries.

---

### 5. Devotional content structure

Each devotional entry must contain the following core fields:

| Field | Required | Purpose |
|---|---|---|
| Permanent content ID | Yes | Stable internal identifier |
| English heading | Yes | Heading displayed in English mode |
| Kannada heading | Yes | Heading displayed in Kannada mode |
| Dua / devotional text | Yes | Complete original devotional content |
| Category | Yes | One of the eleven devotional categories |
| Display order | Yes | Reading sequence within the category |
| Source reference | Optional | Original religious or publication reference |
| Publication status | Yes | Draft or published |
| Created timestamp | System-managed | Creation history |
| Updated timestamp | System-managed | Modification history |

The permanent content ID must not change when an entry is edited, renamed, reordered or moved to another category.

Existing bookmarks must remain associated with the correct entry after modifications.

#### 5.1 Language behaviour

When the application language is English:

- Display the English heading.
- Display the original devotional text.

When the application language is Kannada:

- Display the Kannada heading.
- Display the same original devotional text.

The devotional text must not be automatically translated when the application language changes.

Separate English and Kannada translations of devotional meanings are not required under the current specification.

If translated meanings are requested later, they must be explicitly approved as an additional requirement.

#### 5.2 Text preservation

The system must preserve:

- Arabic characters.
- Diacritics.
- Right-to-left text direction.
- Paragraph breaks.
- Line breaks.
- Original punctuation.
- Long devotional passages.
- Repeated phrases where intentionally provided.

The system must not silently normalize, remove or modify religious text.

Content managers remain responsible for religious accuracy.

---

### 6. Devotional content administration

#### 6.1 Administration location

A new devotional content management section shall be added to the existing website administration dashboard.

This is a supporting administration requirement for the mobile application.

A separate public-facing devotional library on the website is not included in SC-002.

The existing authorized administrators and content managers shall manage the devotional collection.

Existing authentication and authorization infrastructure must be reused.

#### 6.2 Individual content management

Authorized content managers must be able to:

- Create an individual devotional entry.
- Select its category.
- Enter English and Kannada headings.
- Enter the complete devotional text.
- Set its display order.
- Add an optional source reference.
- Save as draft.
- Preview content.
- Edit existing content.
- Publish content.
- Unpublish content.
- Move content between categories.
- Remove content when necessary.

The administration interface must support searching and filtering by category, heading and publication status.

Published corrections must become available to application users through the content synchronization mechanism.

#### 6.3 Excel bulk import

An Excel-based bulk import system shall be provided to simplify preparation and uploading of the initial 331 devotional entries.

The content managers must be able to download a standardized `.xlsx` template.

The template shall contain the following columns:

| Column | Required |
|---|---|
| Category | Yes |
| Heading English | Yes |
| Heading Kannada | Yes |
| Dua Arabic | Yes |
| Display Order | Yes |
| Source Reference | No |

Each row represents one devotional entry.

The Category column should provide a dropdown containing the eleven approved devotional categories.

The two content managers must be able to prepare and upload separate Excel files.

The importer must not require all 331 entries to be uploaded simultaneously.

#### 6.4 Import workflow

The bulk import process must follow this sequence:

1. Download the Excel template.
2. Content manager prepares the devotional entries.
3. Upload the completed Excel file.
4. Validate the uploaded data.
5. Display an import preview.
6. Identify invalid rows and potential duplicates.
7. Allow the administrator to correct or exclude problematic entries.
8. Confirm the import.
9. Store successfully imported entries as drafts.
10. Review, edit and publish through the administration dashboard.

The importer must not publish religious content automatically.

#### 6.5 Import validation

Validation must include:

- Supported Excel file format.
- Required column names.
- Missing English headings.
- Missing Kannada headings.
- Missing devotional text.
- Invalid categories.
- Invalid display order values.
- Potential duplicate entries.
- Preservation of Arabic characters and formatting.
- File and content size limits.

Import errors must identify the affected rows and explain the problem.

Repeated imports must not silently create duplicate entries.

Existing entries must not be overwritten without explicit administrator confirmation.

Long devotional passages exceeding Excel's cell limitations must remain manageable through the individual content editor.

#### 6.6 Content ownership

All devotional content shall be managed by Al Ansar Weekly.

The devotional library must not depend on third-party religious content APIs.

The application must display the content supplied and approved by the authorized content managers.

---

### 7. Local-first devotional content architecture

#### 7.1 Source of truth

Firebase Firestore shall remain the authoritative source of editable devotional content.

The application shall maintain a persistent local copy of the published devotional library.

Firestore shall be used for:

- Content administration.
- Publication status.
- Category information.
- Display ordering.
- Content version information.
- Distribution of published updates.

Local application storage shall be used for:

- Category browsing.
- Entry lists.
- Heading search.
- Reading devotional text.
- Sequential navigation.
- Offline access.

#### 7.2 Initial content availability

The application should include an initial published devotional content snapshot where practical.

If the initial collection is unavailable at application build time, the application shall download it during the first successful synchronization.

After the initial library becomes available locally, users must not need to download individual devotional entries when opening them.

#### 7.3 Content versioning

The published devotional library must have a version or equivalent revision identifier.

Publishing, correcting, unpublishing or removing content must trigger an appropriate library version update.

The application must be able to determine whether its local library is current without retrieving every devotional document individually.

#### 7.4 Background synchronization

The application shall:

1. Load the existing local library immediately.
2. Check for a newer published library version in the background.
3. Retrieve updated content when required.
4. Validate the downloaded content.
5. Replace or update the local library only after successful validation.
6. Continue using the last valid local library if synchronization fails.

Content synchronization must not block access to existing local content.

The application must not perform a Firestore request every time a user opens a category or devotional entry.

#### 7.5 Offline behaviour

After the initial content snapshot is available, users must be able to perform the following without an internet connection:

- Browse devotional categories.
- View category contents.
- Search devotional headings.
- Open and read devotional entries.
- Switch heading language.
- Navigate between entries.
- Adjust reading preferences.

Internet access is required to retrieve newly published content and synchronize account-related information.

#### 7.6 Synchronization reliability

The application must handle:

- Interrupted downloads.
- Invalid content responses.
- Temporary network failures.
- Outdated local content.
- Application restarts during synchronization.
- Content corrections.
- Unpublished or removed entries.

A failed update must not erase a previously valid local library.

Once an update succeeds, unpublished or removed entries must no longer appear as available content.

The exact local storage technology shall be selected after reviewing the existing Capacitor architecture.

IndexedDB or an appropriate native persistent storage mechanism may be evaluated.

No additional storage dependency shall be introduced without technical justification.

---

### 8. Quran module

#### 8.1 Objective

Provide a complete Quran reading and listening experience within the Al Ansar Weekly application.

The Quran module must remain independent of the editable devotional content library.

#### 8.2 Quran content source

The Quran must use a verified and appropriately licensed dataset.

The selected dataset must contain:

- Complete Arabic Quran text.
- All 114 Surahs.
- All 30 Juz.
- Correct Ayah numbering.
- Surah names.
- Surah ordering.
- Juz boundaries.
- Stable Surah and Ayah identifiers.

The content source, licensing terms and required attribution must be documented before implementation.

The Quran text must not be manually recreated by the content managers or generated using AI.

The Quran text must not be editable through the devotional content administration interface.

#### 8.3 Local Quran storage

The complete verified Quran text shall be stored locally.

Reading Quran must not require a server request or an internet connection.

The preferred approach is to distribute the verified Quran dataset with the application.

If the existing hosted application architecture requires a different distribution mechanism, the implementation must still provide persistent local availability after installation or initial setup.

The Quran dataset must not be repeatedly downloaded during normal application usage.

Dataset updates shall occur only when required for verified corrections, source changes or technical maintenance.

#### 8.4 Quran landing page

The Quran landing page shall provide:

- Last recited position.
- Quran Radio.
- Commonly recited Surahs.
- Surah navigation.
- Juz navigation.
- Quran bookmarks.
- Quran audio access.
- Search functionality.

The visual design shall follow Al Ansar's existing application identity.

The reference application's layout must not be directly copied.

#### 8.5 Surah navigation

Users must be able to:

- Browse all 114 Surahs.
- View Surah names and numbers.
- Search for a Surah by name or number.
- Open a Surah directly.
- Read its complete Arabic text.
- Navigate to the previous or next Surah.

Surah navigation and search must operate using local data.

#### 8.6 Juz navigation

Users must be able to:

- Browse all 30 Juz.
- Open a selected Juz.
- Begin reading at the correct Surah and Ayah.
- Continue reading through the corresponding Quran text.

Juz boundaries must be obtained from the verified Quran dataset.

#### 8.7 Commonly recited Surahs

The Quran landing page shall provide quick access to commonly recited Surahs.

Examples include:

- Yaseen.
- Al-Waqi'ah.
- Al-Mulk.
- Ar-Rahman.

The final quick-access selection and ordering must be confirmed before implementation.

This functionality must not require a separate content management system.

#### 8.8 Last recited position

The application must automatically remember the user's last Quran reading position.

The saved position should identify:

- Surah.
- Ayah or equivalent reliable reading location.
- Last reading timestamp.

When the user returns to the Quran module, the last recited section must provide direct access to the previous reading position.

The user must not need to manually bookmark an Ayah to retain their last reading position.

Reading progress must persist locally across application restarts.

Last recited position and manually saved bookmarks must remain separate functionalities.

#### 8.9 Recitation tracking

A basic weekly recitation tracker may be included to indicate reading activity.

The exact rules for recording a reading day, displaying weekly consistency and maintaining streaks must be agreed before implementation.

Advanced analytics, reading targets, competitive rankings and gamification are not included.

#### 8.10 Quran translations

The initial Quran module shall prioritize verified Arabic Quran text.

English and Kannada Quran translations are not automatically included in the locked scope.

Translation sources, licensing and religious approval must be established separately before introducing translated Quran meanings.

English and Kannada application navigation and labels remain required.

---

### 9. Quran Radio

#### 9.1 Objective

Provide continuous Quran recitation streaming within the application.

The Quran landing page shall include a clearly accessible Quran Radio player.

#### 9.2 Basic functionality

The radio player must provide:

- Play.
- Pause or stop.
- Playback status.
- Loading or buffering indication.
- Network error handling.
- Retry functionality.

Quran Radio requires an active internet connection.

Radio playback must not interfere with offline Quran reading.

#### 9.3 Provider selection

The Quran Radio provider has not yet been selected.

Provider selection shall be completed when implementation reaches the Quran Radio workstream.

The selected provider must be evaluated for:

- Stream reliability.
- Appropriate usage permissions.
- HTTPS support.
- Compatibility with Android and iOS.
- Audio quality.
- Availability.
- Attribution requirements.
- Background playback compatibility.

The application must not extract or reuse a competitor application's private streaming endpoint.

#### 9.4 Background playback

Radio playback should support continued listening while navigating within the application.

Playback while the application is backgrounded or the device is locked is the intended experience, subject to native implementation assessment.

Platform-specific requirements must be verified before declaring background playback complete.

---

### 10. Quran audio recitation

Quran audio and Quran Radio are separate functionalities.

Quran Radio provides continuous streaming.

Quran audio provides on-demand playback of selected Quran recitations.

The Quran audio module shall support:

- Selecting available Quran recitations.
- Playing selected Surah audio.
- Pause and resume.
- Playback progress.
- Appropriate loading and error states.

The audio provider and available reciters must be selected during implementation.

Audio licensing and usage permissions must be verified.

Quran text availability must remain independent of audio availability.

The following are not included unless separately approved:

- Downloadable offline audio libraries.
- Word-by-word synchronized audio.
- Advanced memorization tools.
- Repetition scheduling.
- Audio recording.
- Recitation pronunciation assessment.

---

### 11. Shared Arabic reading experience

#### 11.1 Objective

Provide a consistent and accessible reading experience across Quran and all devotional categories.

Shared reading controls should be reused where appropriate.

The Quran and devotional library may use different Arabic fonts when required for correct rendering.

#### 11.2 Typography

The reader must support:

- Correct Arabic character shaping.
- Right-to-left text direction.
- Complete diacritic rendering.
- Comfortable line spacing.
- Natural text wrapping.
- Long passages.
- Responsive mobile layouts.
- English and Kannada headings where applicable.

A suitable verified Quran-compatible font must be evaluated for Quran text.

A suitable Arabic reading font, such as Noto Naskh Arabic, may be evaluated for devotional content.

Final font selection must be based on actual device rendering and religious text accuracy.

#### 11.3 Font-size controls

Users must be able to increase and decrease Arabic text size.

The controls must be accessible directly from the reading interface.

Font-size adjustments must:

- Apply immediately.
- Not require an internet connection.
- Preserve Arabic character shaping.
- Preserve diacritics.
- Avoid clipping or horizontal overflow.
- Remain effective across long passages.

A reasonable default size and supported adjustment range shall be established through physical device testing.

#### 11.4 Reading backgrounds

The reader shall support selectable reading backgrounds.

Proposed presets:

- White.
- Warm paper or sepia.
- Dark reading mode.

The final colour values must follow accessibility and contrast requirements.

#### 11.5 Text colour preferences

Users shall have a limited selection of readable Arabic text colours.

The available colours must maintain sufficient contrast against the selected background.

Unrestricted custom colour combinations are not required.

#### 11.6 Preference persistence

Reading preferences must be stored locally and retained across application restarts.

Users must not need to adjust their font size or reading colours every time they open another entry.

Changing reading preferences must not require authentication.

#### 11.7 Reader boundaries

The reading interface must prioritize religious content.

Likes, comments, public reaction counts and social engagement elements must not appear within Quran or devotional reading screens.

---

### 12. Bookmarks and saved content

#### 12.1 Engagement permissions

The following content engagement matrix is locked:

| Content type | Like | Comment | Save / Bookmark |
|---|---|---|---|
| Q&A | Yes | Yes | Yes |
| Articles | Yes | Yes | Yes |
| DigiPaper | Yes | Yes | Yes |
| Devotional entries | No | No | Yes |
| Quran | No | No | Yes |

No likes or comments shall be implemented for Quran or devotional content.

#### 12.2 Devotional bookmarks

Users must be able to:

- Save an individual devotional entry.
- Identify whether an entry is saved.
- Remove a saved entry.
- Access saved devotional entries through the application's saved content functionality.
- Open a saved entry directly.

Bookmarks must use permanent content identifiers.

Editing or reordering a devotional entry must not invalidate its bookmarks.

#### 12.3 Quran bookmarks

Users must be able to:

- Bookmark individual Ayahs.
- Maintain multiple bookmarks.
- View saved Quran bookmarks.
- Remove bookmarks.
- Open a bookmark directly at the corresponding Quran location.

Quran bookmarks must use stable Surah and Ayah identifiers.

Quran bookmarks must remain independent of the automatically stored last recited position.

#### 12.4 Account synchronization

Existing authenticated bookmark functionality should be extended to support the new content types where appropriate.

Registered users should retain their saved content across authenticated devices.

Guest bookmarking and subsequent migration of guest bookmarks into an authenticated account remain implementation decisions requiring confirmation.

The existing bookmark behaviour for Q&A, Articles and DigiPaper must not regress.

---

### 13. Likes for editorial content

#### 13.1 Supported content

Likes shall be implemented for:

- Published Q&A entries.
- Published articles.
- Published DigiPaper issues.

Likes shall not be implemented for:

- Quran.
- Devotional entries.
- Draft or unpublished content.
- Private question submissions.
- Administrative workflow records.

#### 13.2 Like behaviour

Users must be able to:

- View the like count.
- Like supported content.
- Unlike previously liked content.
- Identify their current like status.

Authentication is required to like or unlike content.

Each authenticated user may have only one active like per content item.

Repeated requests must not create duplicate likes or incorrect counters.

Like counts must remain consistent when users like or unlike content.

#### 13.3 Performance

Like information must load independently of the main content.

Failure to retrieve like information must not prevent the user from reading Q&A, articles or DigiPaper.

The implementation must avoid downloading all user-like records merely to calculate a count.

---

### 14. Comments for editorial content

#### 14.1 Supported content

Comments shall be implemented for:

- Published Q&A entries.
- Published articles.
- Published DigiPaper issues.

Comments must not be enabled for Quran or devotional entries.

#### 14.2 Basic commenting functionality

Users must be able to:

- View existing comments.
- View comment counts.
- Sign in to post a comment.
- Submit a plain-text comment.
- Delete their own comments.

Each comment shall be associated with:

- Permanent content identifier.
- Content type.
- Author account identifier.
- Author display name.
- Comment text.
- Creation timestamp.
- Moderation or visibility status where required.

Private account information, including email addresses and phone numbers, must not be exposed through public comment responses.

#### 14.3 Comment presentation

Comments must appear separately from the main content.

Comment retrieval must not block content loading.

Comments must be paginated.

The initial implementation shall use a simple, consistent chronological ordering.

The exact default ordering and comment length limit must be finalized before implementation.

#### 14.4 Basic moderation

The initial moderation system shall remain deliberately simple.

Authorized administrators must be able to remove inappropriate comments.

Users must be able to remove their own comments.

Comments do not require administrator approval before appearing under the initial proposed moderation model.

Basic safeguards must include:

- Authentication.
- Comment length validation.
- Rate limiting.
- Prevention of duplicate submissions caused by retries.
- Safe plain-text rendering.
- Authorization checks.
- Protection against unauthorized comment deletion.

Any store-mandated user-generated content safeguards must be identified before release, including reporting, blocking and moderation requirements.

A complex moderation approval workflow is not included.

#### 14.5 Excluded social functionality

The following are not included:

- Nested comment threads.
- Replies to comments.
- Comment reactions.
- User mentions.
- User following.
- Public social profiles.
- Private messaging.
- Social activity feeds.
- Leaderboards.
- Advanced automated moderation.
- Comment attachment uploads.

These must not be introduced during implementation without separate approval.

---

### 15. Shared Firebase engagement architecture

Likes and comments must use a reusable architecture across supported editorial content types.

Separate implementations for Q&A, Articles and DigiPaper should be avoided.

The system must:

- Reuse existing Firebase Authentication.
- Use stable content identifiers.
- Validate supported content types.
- Verify that target content is publicly available.
- Prevent unauthorized writes.
- Maintain accurate engagement counts.
- Support pagination.
- Handle concurrent requests safely.
- Prevent duplicate likes.
- Prevent duplicate comment creation during retries.
- Enforce comment ownership and administrator permissions.
- Avoid exposing private account information.

Existing bookmark infrastructure shall be extended where practical.

Exact Firestore collection names, document structures, indexes and security rules shall be finalized after reviewing the current repository.

No additional database service is required unless a genuine technical limitation is established.

---

### 16. Performance requirements

Performance is a core requirement of SC-002.

#### 16.1 Quran and devotional content

- Quran text must be retrieved locally.
- Previously synchronized devotional content must be retrieved locally.
- Category navigation must not require repeated server requests.
- Opening individual entries must not require repeated server requests.
- Heading search must operate locally.
- Previous and next entry navigation must operate locally.
- Reading preferences must apply immediately.
- Background synchronization must not block reading.
- Authentication must not be required merely to read public religious content.
- Already available local content must remain accessible during temporary network failures.

#### 16.2 Editorial engagement

- Likes and comments must load independently of main content.
- Comments must be retrieved using pagination.
- Engagement failures must not block existing content.
- Engagement counts must not require unnecessary collection-wide reads.
- Existing Q&A, Articles and DigiPaper performance must not regress.

#### 16.3 Offline limitations

The following require network access:

- Quran Radio.
- Streaming Quran audio.
- Retrieval of newly published devotional content.
- Live editorial engagement information.
- Posting comments.
- Liking or unliking editorial content.
- Cross-device account synchronization.

Offline availability of the hosted application shell, local fonts and supporting assets must be addressed sufficiently to make offline reading genuinely functional.

Caching the text alone is not sufficient if the application cannot open its reading screens without an internet connection.

---

### 17. Security and content integrity

The implementation must preserve existing security standards.

Requirements include:

- Only authorized administrators can manage devotional content.
- Draft devotional entries must not appear in public content snapshots.
- Quran text must come from a verified dataset.
- Published religious content must not be modified by unauthorized users.
- Local content synchronization must validate incoming data.
- Failed synchronization must preserve the last valid local copy.
- Engagement writes must require appropriate authentication.
- Users must not be able to manipulate engagement counts directly.
- Users must not be able to delete other users' comments without administrator authorization.
- Account deletion must account for newly introduced user-owned engagement records and bookmarks.
- Required privacy policy and application store disclosures must be updated before release.

Existing security rules, authentication workflows and account deletion safeguards must not be weakened.

---

### 18. Implementation boundaries

#### Included

- Complete Quran reading module.
- All 114 Surahs and 30 Juz.
- Verified locally available Quran text.
- Quran search and navigation.
- Last recited position.
- Quran bookmarks.
- Commonly recited Surah shortcuts.
- Quran Radio.
- On-demand Quran audio.
- Eleven devotional categories.
- Approximately 331 initial manually prepared devotional entries.
- Devotional Excel template and bulk import.
- Individual devotional content management.
- Draft and publication workflow.
- Local-first devotional content retrieval.
- Background content synchronization.
- Shared Arabic reading controls.
- Adjustable Arabic font size.
- Reading backgrounds and text-colour preferences.
- Persistent reading preferences.
- Devotional bookmarks.
- Likes and comments for Q&A, Articles and DigiPaper.
- Basic comment moderation.
- English and Kannada application interfaces.

#### Excluded

- Likes and comments for Quran and devotional entries.
- Public-facing website feature parity.
- Changes to the existing semantic Q&A search engine.
- Local caching of the Q&A archive.
- External devotional content APIs.
- AI-generated religious content.
- Quran editing through the administration dashboard.
- Unapproved Quran or devotional translations.
- Advanced social networking.
- Khatm campaigns.
- Hikma Hub.
- Advanced recitation analytics.
- Advanced memorization tools.
- Unrelated application redesign.

Excluded requirements shall not be implemented as part of SC-002.

---

### 19. Decisions to finalize during implementation planning

The overall SC-002 scope is locked.

The following details remain open and must be resolved before their corresponding implementation workstreams:

1. Verified Quran dataset and licensing.
2. Quran-compatible Arabic font.
3. Quran Radio provider.
4. Quran audio provider and available reciters.
5. Native background audio implementation.
6. Exact homepage library placement.
7. Final library and reader visual design.
8. Default Arabic font size and adjustment range.
9. Final reading colour presets.
10. Guest bookmark behaviour.
11. Weekly recitation tracker inclusion and behaviour.
12. Default comment ordering and maximum comment length.
13. Required application store moderation safeguards.
14. Exact local storage and offline application-shell architecture.
15. Content manager approval of category names and Kannada labels.

These are implementation details or explicitly unresolved product decisions.

They must not be used as justification for adding unrelated functionality.

---

### 20. Acceptance criteria

#### Devotional library

- [ ] All eleven devotional categories are accessible.
- [ ] Category counts reflect actual published content.
- [ ] Category pages display entries in administrator-defined order.
- [ ] English and Kannada headings switch correctly.
- [ ] Original devotional text remains unchanged during language switching.
- [ ] Individual entries open correctly.
- [ ] Previous and next entry navigation works.
- [ ] Local heading search works.
- [ ] Saved devotional entries can be reopened.
- [ ] No likes or comments appear on devotional entries.

#### Administration and import

- [ ] Excel template is downloadable.
- [ ] Template includes all required content fields.
- [ ] Category dropdown contains approved categories.
- [ ] Multiple Excel files can be imported independently.
- [ ] Invalid rows are identified.
- [ ] Potential duplicates are identified.
- [ ] Import preview works before confirmation.
- [ ] Imported entries are initially stored as drafts.
- [ ] Administrators can create individual entries.
- [ ] Administrators can edit existing entries.
- [ ] Administrators can reorder entries.
- [ ] Administrators can publish and unpublish entries.
- [ ] Arabic text and formatting are preserved.
- [ ] Content corrections do not invalidate existing bookmarks.

#### Local content and synchronization

- [ ] Published devotional content is persistently stored locally.
- [ ] Existing local content opens without a server request.
- [ ] Category browsing works offline.
- [ ] Devotional reading works offline.
- [ ] Local search works offline.
- [ ] Background version checks do not block reading.
- [ ] Published corrections synchronize successfully.
- [ ] Newly published entries become available.
- [ ] Removed or unpublished entries disappear after successful synchronization.
- [ ] Interrupted synchronization preserves the last valid library.
- [ ] Local content remains available after application restart.

#### Quran

- [ ] Verified Quran source and licensing are documented.
- [ ] All 114 Surahs are available.
- [ ] All 30 Juz are available.
- [ ] Surah and Ayah numbering is correct.
- [ ] Quran text is available locally.
- [ ] Quran reading works offline.
- [ ] Surah search works locally.
- [ ] Juz navigation opens the correct reading location.
- [ ] Commonly recited Surah shortcuts work.
- [ ] Last recited position persists across application restarts.
- [ ] Quran bookmarks open the correct Ayahs.
- [ ] Multiple Quran bookmarks are supported.
- [ ] Quran bookmarks remain independent of last recited position.
- [ ] No likes or comments appear on Quran content.

#### Quran Radio and audio

- [ ] Approved radio provider is documented.
- [ ] Radio playback works.
- [ ] Radio play and stop controls work.
- [ ] Buffering and network errors are handled.
- [ ] Approved Quran audio provider is documented.
- [ ] Selected Surah audio plays correctly.
- [ ] Audio controls work correctly.
- [ ] Approved background playback behaviour works on physical devices.
- [ ] Audio failures do not affect Quran reading.

#### Reading experience

- [ ] Arabic text renders correctly.
- [ ] Diacritics are preserved.
- [ ] Font-size controls work.
- [ ] Reading background controls work.
- [ ] Text-colour controls work.
- [ ] Reading preferences persist locally.
- [ ] Long devotional passages render correctly.
- [ ] No horizontal overflow occurs on supported mobile screens.
- [ ] Reading controls work without internet access.
- [ ] Quran and devotional readers remain free from social engagement distractions.

#### Likes and comments

- [ ] Q&A supports likes and comments.
- [ ] Articles support likes and comments.
- [ ] DigiPaper supports likes and comments.
- [ ] Existing save functionality remains operational.
- [ ] Guests can view permitted engagement information.
- [ ] Authentication is required to like or comment.
- [ ] Duplicate likes are prevented.
- [ ] Unlike functionality works.
- [ ] Like counts remain consistent.
- [ ] Comments are paginated.
- [ ] Users can delete their own comments.
- [ ] Administrators can remove inappropriate comments.
- [ ] Unauthorized comment deletion is prevented.
- [ ] Private user information is not exposed.
- [ ] Basic spam protection works.
- [ ] Required store moderation safeguards are satisfied.
- [ ] Engagement failures do not block content reading.

#### Regression and platform verification

- [ ] Existing Q&A semantic search behaviour remains unchanged.
- [ ] Existing Articles functionality remains operational.
- [ ] Existing DigiPaper functionality remains operational.
- [ ] Existing authentication functionality remains operational.
- [ ] Existing bookmarks remain operational.
- [ ] Existing administrative workflows remain operational.
- [ ] Existing account deletion safeguards remain operational.
- [ ] Existing Hijri calendar functionality remains operational.
- [ ] Android physical device testing is completed.
- [ ] iOS physical device testing is completed.
- [ ] Relevant security and regression tests pass.

---

### 21. Implementation sequencing

Recommended implementation order:

1. Finalize content template and approved category definitions.
2. Provide the Excel template to content managers.
3. Implement devotional content administration and import.
4. Implement local devotional content storage and synchronization.
5. Implement devotional library navigation.
6. Implement the shared Arabic reader.
7. Integrate the verified local Quran dataset.
8. Implement Quran navigation, bookmarks and last recited position.
9. Implement Quran Radio and on-demand audio.
10. Implement shared editorial likes and comments.
11. Extend saved content functionality.
12. Complete security, offline, performance and regression testing.

Content preparation should proceed in parallel with development.

The content managers should not need to wait for the entire application implementation before preparing their Excel files.

### 22. Implementation status

Not started.

Implementation may begin only after the additional scope discussion has been completed and development has been explicitly authorized.

All implementation progress, technical decisions, test results and blockers must be recorded in `docs/REMAINING_WORK.md`.

---

### SC-002.15 — Devotional scope revision: editorial publication, topics and source content

**Status:** Client-approved scope revision recorded 24 December 2026. Historical SC-002 requirements above remain preserved; this revision supersedes only conflicting devotional administration and content-entry details.

#### SC-002.15.1 — Simplified website publication workflow

- Individual entry creation is the primary administration workflow. The primary creation actions are **Save draft** and **Publish**, with the intended sequence Add entry → Enter content → Review preview → Publish.
- Separate manual approval and library-release activation are removed from the normal editorial workflow. One Publish action must orchestrate the existing authorization, revision validation, approval, release generation and activation operations.
- Excel bulk upload remains available as a secondary website feature. Its processing logic is outside the current implementation task.
- Preserve versioned backend records, release history, recovery/rollback and offline library synchronization. Draft saves must not publish.
- Existing published entries expose **Save changes**, **Unpublish** and **Archive**; drafts expose **Save draft**, **Publish** and **Archive**; archived entries retain an appropriate recovery action.
- Publication must be idempotent under repeated clicks, safe under concurrent edits, tied to the exact saved revision and report success only after release activation. Partial failures must retain saved content, preserve the previous active release and expose a retry path. Unrelated drafts and pending changes must not enter the release.
- The editor retains existing fields and reader-facing preview. Suggest the next available display order in the selected category while allowing a manual override.
- The dashboard makes **Add entry** primary and keeps bulk upload available but collapsed by default. Normal editorial views hide technical revision identifiers. Advanced release history, recovery and technical publication controls remain available in an advanced section. User-facing states are Draft, Published and Archived, with clear pending/failed indicators where applicable.

#### SC-002.15.2 — Topics

Preserve the existing eleven devotional categories: Adkar, Dua, Swalath, Aurad, Prayer, Moulid, Qasida / Baith, Rathib / Mala, Jalsa, Hajj / Umrah and Ramadan. Add topics within categories. Dua examples are Travelling, Eating, Toilet and Sleeping; Adkar examples are Morning Adkar, Evening Adkar and Adkar after Salah. Each category page displays horizontally scrollable topic chips with **All** selected by default. Topic labels support English and Kannada; devotional Arabic content remains Arabic. Imports preserve the source dataset's topic groupings.

#### SC-002.15.3 — External devotional sources

- Research reliable devotional datasets, including Hisnul Muslim, for reduced manual entry. The intended audience follows the Shafi'i school.
- Verify source reliability, licensing and redistribution rights before importing or redistributing content.
- Preserve source Arabic text, references and topic grouping; prepare English and Kannada headings; import entries as editable drafts for scholarly review.
- Store imported entries independently in Firebase. Do not add a runtime dependency on an external devotional API.
- External updates must not overwrite editorial corrections or restore deliberately deleted entries.
- Identify inadequately covered categories and obtain scholar-approved sources for them.

#### SC-002.15.4 — Devotional editorial management on both platforms

Authorized admins and Ustaads receive devotional management capabilities on both website and mobile app, using the same backend, authorization rules and publication mechanisms. They can create, edit, publish and unpublish individual Duas; review/edit imported entries; delete and restore entries; create, rename, reorder and delete topics; move entries across categories/topics; reorder entries; and bulk-remove unwanted entries. Deleting a topic that contains entries requires explicit confirmation. Deletion is recoverable and editorial history is retained. On mobile, **Manage Devotionals** is under Profile and visible only to authorized users. Excel upload remains website-only. This scope is specifically devotional management and does not require the full website administration panel on mobile.

#### SC-002.15.5 — Separate administration issue and pending details

- **SC-002.15-I1:** Editorial comment moderation currently appears inside devotional administration and shows an Internal server error in production. Investigate the production failure and relocate moderation to an appropriate administration section as a separate issue. This task does not investigate or fix it.
- **SC-002.15-P1:** Further client upload requirements are pending clarification. Record details when communicated; do not infer or implement them before then.

#### SC-002.15.6 — Open Azkar dataset, bilingual topics and shared editorial access

**Client direction:** Use `ModatherAli/open-azkar` as the initial candidate; preserve its source groupings, Arabic, identifiers, references and repetition counts. Reuse the Gemini translation pipeline to generate English/Kannada topic headings and entry titles and persist them with editable Firebase records. Keep imports as drafts, preserve editorial corrections and deleted-record tombstones across re-import, and do not create a runtime dependency on the upstream API.

**Local implementation status (24 December 2026):** A pinned local source bundle and read-only dry-run report cover 392 records from adhkar, Quranic dua, Sunnah dua and ruqyah. All 133 adhkar source groups remain represented. Source classifications and missing references are flagged for scholar review. The 82 Names of Allah are excluded pending a scholar-approved classification. An authenticated, repeat-safe batched import endpoint saves bilingual headings, source metadata and Arabic-preserving drafts; it was not run against Firebase during implementation. Website topic management and bilingual reader chips are implemented, with authorized Ustaads/admins entering the same devotional editor from Profile on mobile. External import remains admin-only.

**Licensing evidence:** The upstream checked-in LICENSE declares CC0 1.0. GitHub's repository metadata is unclassified (`other` / `NOASSERTION`), so individual source/reference attribution and redistribution review remains required. See `docs/reports/open-azkar-dry-run.md` for file counts, gaps and pinned source links.

**Review limitation:** Translations are generated by Gemini and remain editable, but translation correctness and Shafi'i suitability require scholar review before publication. Topic label changes use a separate topic-only targeted release over the active snapshot. They do not require republishing associated entries and do not include unrelated drafts.

#### SC-002.15.7 — Structured Moulid editor and reader

**Status:** Implemented locally 24 December 2026.

- Extend the existing devotional record/revision/release shape with optional ordered Moulid blocks: full-width prose paragraphs, paired Baith verse rows and highlighted chorus rows. A verse row contains both RTL columns and a chorus marker; a Moulid may contain multiple verse sections and choruses.
- Detect Word/HTML table cells, tabs, paragraph breaks and clearly separated pairs when pasting. Keep the original devotional wording; do not use AI to rewrite or normalize devotional text.
- Provide an editable live preview. Editors can mark/unmark choruses, correct verse-column separation, and convert blocks between prose and verse layouts. Support structured editing from website and mobile using current permissions and editor/publication APIs.
- Render Baith as two RTL columns and chorus rows with a red background, following the supplied book reference. Preserve reader font-size controls, mobile responsiveness, light/dark themes and offline snapshot behavior.
- Existing plain-text devotional entries continue to render and remain editable. Validation, revision history, immutable targeted publication snapshots and offline schema checks preserve optional structured content.

#### SC-002.15.8 — PDF import into the existing devotional editor

**Status:** Implemented locally 28 December 2026. The browser-side extraction direction below supersedes the original Gemini OCR suggestion; no paid OCR provider or server OCR endpoint is used.

- Add **Import PDF** beside manual entry on the existing website upload interface. The editor chooses category/topic and supplies a PDF.
- Extract embedded page text with the existing PDF.js infrastructure. Render pages with PDF.js and run Arabic OCR with Tesseract.js in the desktop browser for scanned pages. Mixed PDFs are processed page-by-page. The PDF and page images remain in the browser; Tesseract.js/WASM and Arabic trained data load from their public CDNs when OCR is needed. No paid OCR API, Gemini call or server OCR request is used.
- Process pages incrementally with progress, cancellation, individual page retry, editable RTL review and uncertainty flags. Preserve extracted page order and Arabic/Arabi-Malayalam characters. The editor supplies English and Kannada headings, category and topic using the existing fields; the importer does not translate, rewrite or invent any devotional text. For structured devotional categories, transfer text into the existing prose/paired-verse/chorus editor for correction.
- Keep the original PDF at a private Firebase Storage path, readable by active devotional editors and not included in public release data. Provide authenticated **View protected original PDF** on the saved entry. Use the existing draft transaction and require the current manual publication flow; import never auto-publishes.
- The implementation is desktop-only. Mobile editorial access and the public reader remain unchanged.
- Once saved, imported entries use existing website/mobile editorial permissions, revisions, publication and offline library behavior.
- 28 December follow-up: preserve the single-entry workflow and add a desktop multiple-entry mode. Admins drag-select individual Arabic regions from each page, OCR each selected crop, and can select several passages on a page. Each reviewed draft has its own English/Kannada heading, category and topic; a common category/topic can be applied to all. Warn about likely library duplicates, save each as an independent unpublished draft, and report per-entry failures. Retries use stable content IDs. Upload the original once to a protected shared source path and associate source PDF/page metadata with each draft; removing an individual draft must leave the shared source intact. The local Storage rule change remains undeployed. The supplied three-page scan received actual Tesseract.js OCR validation on five temporary regions; low confidence keeps human review required. No test content was saved or published.
- 28 December Gemini follow-up: selected Arabic image crops are sent to Gemini through authenticated admin routes for literal transcription; a separate bounded request suggests English/Kannada headings and existing category/topic choices. Multi-entry drafts remain editable, require explicit review, save independently and retain shared private source metadata. Preserve human verification and do not publish automatically. Verify all five supplied passages and their headings against the source PDF, exercise selection/edit/retry/review, check authorization/rate limits/source privacy, and smoke-test DigiPaper PDF rendering before handoff. The previously used source PDF is currently unavailable in the workspace, so five-passage verification is pending its attachment/path. The old Tesseract diagnostic data file is unused and removed.
- 28 December browser-only save decision: remove original-PDF Storage uploads from single and multiple import saves. Keep the selected PDF in browser memory for PDF.js processing, and save reviewed content through the existing authenticated draft API. New source metadata retains stable IDs, filename and page/page-list without a Storage path; old path-bearing source metadata and its authorized viewer remain compatible. PDF-specific Storage rules no longer grant creates, updates or deletes; retain only reads for older stored originals. Preserve all unrelated Storage rule blocks. No production rules or data are changed.

#### Current implementation boundary and release-architecture blocker

The current task is limited to the simplified website upload/publication workflow. Topics, source dataset research/import, mobile editorial access, moderation relocation/investigation and pending upload requirements are not part of it.

The current release architecture cannot safely meet per-entry Publish as specified without an architectural change: `captureReleaseSource()` in `src/lib/devotionalPublication.js` selects every Firestore entry with `status === published`, and lifecycle approval changes an entry to that status before the whole-library release is generated. Thus an entry-level Publish that calls the current release generator would include every other approved-but-not-yet-released revision, contrary to the requirement not to publish unrelated pending changes. No publication architecture or UI changes were made pending a proposed resolution.

**Architecture approved by the client on 24 December 2026 and implemented in Stage 15.1:** retain full immutable release snapshots. A protected, idempotent entry-level orchestration builds from the active release items (or an empty baseline) and applies only the requested entry's exact validated revision, or removes only that entry for unpublish/archive. Activation rechecks the baseline release pointer, the lifecycle state and target revision; a stale concurrent change fails safely with a retryable conflict. Failed attempts retain editorial content and the old active pointer. Existing release history, rollback/recovery and local synchronization continue to use the same immutable full-release format. Focused regression cases were added; emulator-backed cases remain gated because no emulator was started.

---

## SC-003 — Islamic Daily Utilities, Daily Routine, Streaks and XP

**Status:** LOCKED — Functional scope agreed

**Implementation status:** Not started

**Platform:** Android and iOS

### 1. Objective

Introduce practical daily Islamic utilities that encourage consistent engagement with the Al Ansar Weekly application.

The utilities must be lightweight, responsive, private and predominantly offline.

Existing application functionality must be reused wherever possible. Separate backend infrastructure must not be introduced for functionality that can operate locally.

---

### 2. Utility navigation

The application shall provide access to the following utilities:

| Utility | Implementation |
|---|---|
| Daily Routine | Combined Habits and Salah Tracker |
| Tasbih | New digital counter |
| Qibla | Existing Qibla compass |
| Hijri | Interactive calendar defined in SC-001 |
| Masa'il | Existing Q&A and question submission functionality |

Habits and Salah Tracker shall be combined into a single module rather than developed as independent systems.

Qibla, Hijri and Masa'il must reuse their respective existing modules.

The final homepage placement, icons and visual presentation shall be agreed before UI implementation.

---

### 3. Digital Tasbih

#### 3.1 Core functionality

Provide a digital Tasbih counter that allows users to manually count devotional recitations.

The counter must provide:

- Large, clearly visible count.
- Large tapping area positioned towards the bottom of the screen for comfortable thumb access.
- Immediate increment on each tap.
- Reverse counting.
- Reset with confirmation.
- Preset targets of 33, 99 and 100.
- Custom counting targets.
- Unrestricted counting without a target.
- Visual target progress.
- Target completion indication.

The counter must never decrement below zero.

Reaching a target must not automatically reset the counter.

#### 3.2 Haptic and audio feedback

Each registered tap shall provide very light haptic feedback by default.

Requirements:

- Haptic feedback enabled by default.
- Optional soft tapping sound.
- Sound disabled by default.
- Independent controls for sound and vibration.
- Distinct haptic feedback when a target is reached.
- Feedback must not delay or interrupt counting.
- Rapid consecutive taps must register correctly.

The existing Capacitor Haptics dependency should be reused.

Feedback intensity must be verified on physical devices.

Audio assets must be stored locally.

#### 3.3 Saved counters

Users must be able to:

- Create multiple named counters.
- Set individual counting targets.
- Resume previously saved counters.
- Rename counters.
- Reset individual counters.
- Delete counters.

Current counts and preferences must persist automatically.

Closing the application, navigating away or restarting the device must not unnecessarily reset a saved counter.

#### 3.4 Technical requirements

- Entirely local operation.
- No authentication requirement.
- No Firebase requests.
- No server-side processing.
- Complete offline functionality.
- English and Kannada interface support.

#### 3.5 Exclusions

- Automatic counting.
- Cloud synchronization.
- Public counter statistics.
- Competitive counting.
- External audio dependencies.

#### 3.6 Visual design

The final Tasbih visual design remains pending.

The interface should follow Al Ansar's established design identity while providing a distinctive and comfortable counting experience.

The reference application's design must not be directly copied.

---

### 4. Daily Routine — Combined Habits and Salah Tracker

#### 4.1 Objective

Provide a unified personal routine management system combining:

- Five obligatory daily prayers.
- Additional prayers.
- Personal recurring habits.
- One-time tasks.
- Reminders.
- Historical completion records.
- Personal statistics.
- Streak tracking.

The underlying scheduling, storage and historical record infrastructure should be shared.

Obligatory Salah must remain visually and statistically separate from optional habits.

#### 4.2 Main navigation

The Daily Routine module shall provide three primary views:

1. Today.
2. Calendar.
3. Statistics.

The Today view shall contain:

- Daily Salah progress.
- Personal habit progress.
- Five obligatory prayers.
- Additional prayers.
- Personal habits and scheduled tasks.
- Controls for creating and managing habits.

The Calendar view shall provide access to historical records.

The Statistics view shall display personal completion patterns and progress.

---

### 5. Obligatory Salah tracking

#### 5.1 Default prayers

The following five prayers must be available automatically:

- Fajr.
- Dhuhr.
- Asr.
- Maghrib.
- Isha.

Users must not be required to create these prayers manually.

The five obligatory prayer definitions must not be removable through personal habit management.

#### 5.2 Prayer timing integration

The Salah Tracker must reuse the existing Al Ansar Namaz timing system.

It must respect:

- Selected location.
- Applicable prayer calculation method.
- Existing manual prayer timetables.
- Applicable regional prayer timing sources.
- Relevant prayer calculation preferences.

No independent prayer timing API or duplicate timing calculation system shall be introduced.

Each prayer becomes available for recording when its applicable starting time is reached.

Historical records must remain intact when the user changes location.

#### 5.3 Recording prayer completion

Selecting an available prayer shall open a small completion popup containing two primary options:

- On time.
- Qaza.

Selecting either option records the corresponding completion status.

The system must distinguish between the following states:

| State | Meaning |
|---|---|
| Upcoming | Prayer time has not started |
| Available | Prayer time has started and completion is not recorded |
| On time | User confirms completion within the prescribed prayer time |
| Qaza | User confirms completion after the prescribed prayer time |
| Not recorded | No completion information has been provided |
| Exempt | Prayer was not obligatory for the user during the applicable period |

Upcoming and available are time-dependent presentation states.

On time, Qaza and exempt are recorded states.

An unrecorded prayer must not automatically be classified as missed.

Recording a prayer after its prescribed time does not necessarily mean it was performed late. The user determines whether the prayer was performed on time or as Qaza.

#### 5.4 Historical corrections

Users must be able to:

- View previously recorded prayers.
- Record completion for previous dates.
- Correct an On time record to Qaza.
- Correct a Qaza record to On time.
- Clear an incorrect completion record.
- Record Qaza against the original applicable prayer date.

Corrections must update the corresponding statistics.

The same prayer occurrence must not be counted twice.

#### 5.5 Prayer exemptions

The tracker should accommodate circumstances in which particular prayers are not obligatory for the user.

Exempt prayers must not negatively affect completion percentages or applicable streak calculations.

Exemption information must remain private and local.

The exact exemption interface and applicable religious rules must be confirmed before implementation.

---

### 6. Additional prayers

Users shall be able to add additional prayers to their personal routine.

Examples include:

- Tahajjud.
- Duha.
- Witr.
- Other user-defined prayers.

Additional prayers must support:

- Custom names.
- Recurring schedules.
- Optional reminders.
- Manual completion.
- Editing and removal.
- Historical completion records.

Additional prayers must not be included in the five obligatory prayer completion totals.

The application must not automatically assign religious classifications or prescribed timings to custom prayers without an approved source.

---

### 7. Personal habits and tasks

#### 7.1 Habit creation

Users must be able to create personal habits through a simple form or bottom sheet.

The creation form shall contain:

| Field | Requirement |
|---|---|
| Title | Required |
| Description | Optional |
| Habit type | Recurring or one-time |
| Frequency | Required for recurring habits |
| Scheduled date | Required for one-time tasks |
| Reminder | Optional |
| Reminder time | Required when reminder is enabled |
| Linked content | Optional |

#### 7.2 Supported schedules

Recurring habits shall support:

- Daily.
- Selected weekdays.
- Monthly.

One-time tasks shall support a specific scheduled date.

Recurring habits must generate the correct scheduled occurrences without requiring users to recreate them.

Monthly schedules involving dates unavailable in shorter months must have a consistent, documented handling rule.

#### 7.3 Habit management

Users must be able to:

- Create habits.
- Edit habits.
- Delete habits.
- Mark scheduled occurrences as completed.
- Mark completed occurrences as incomplete.
- View previous completion records.
- Manage reminders.
- Change linked content.

Editing a habit's future schedule must not silently rewrite its historical completion records.

#### 7.4 Completion behaviour

Habit completion shall initially remain manual.

Opening a linked Quran Surah, devotional entry or article must not automatically mark a habit as completed.

The user explicitly confirms completion.

Automatic completion based on linked activities is excluded from the initial implementation unless separately approved.

---

### 8. Linked content

#### 8.1 Objective

Allow users to associate personal habits with relevant content already available within Al Ansar Weekly.

Supported linked content shall include:

- Quran Surahs.
- Individual devotional entries.
- Devotional collections.
- Tasbih counters.
- Published Al Ansar articles.

Examples:

| Habit | Linked content |
|---|---|
| Recite Yaseen every Friday | Quran — Surah Yaseen |
| Morning Adkar | Adkar collection |
| Recite Istighfar 100 times | Tasbih counter with target 100 |
| Recite Al-Mulk before sleeping | Quran — Surah Al-Mulk |
| Read a religious article | Published Al Ansar article |

#### 8.2 Navigation

Selecting linked content must open the corresponding application module directly.

Users must be able to return to their Daily Routine without losing their existing progress.

Linked content must use stable identifiers wherever applicable.

#### 8.3 Unavailable content

If linked content has been removed, unpublished or is temporarily unavailable:

- The habit must remain accessible.
- Existing completion history must remain intact.
- The user must be informed that the linked content is unavailable.
- The user must be able to replace or remove the link.

#### 8.4 Exclusions

- Arbitrary file uploads.
- External document management.
- Automatic religious content generation.
- Separate content libraries for habits.

---

### 9. Local reminders

#### 9.1 Habit reminders

Users must be able to enable optional reminders for individual habits.

Reminders shall be scheduled locally on the device.

The reminder system must respect the habit's applicable schedule.

Editing or deleting a habit must update or cancel its associated reminders.

#### 9.2 Salah reminders

Users should be able to enable reminders associated with obligatory prayers.

The reminders must reuse the existing prayer timing system.

The exact reminder options and religiously appropriate prayer-end calculations must be confirmed before implementation.

Prayer-end times must not automatically be assumed to equal the next prayer's starting time.

#### 9.3 Native notification implementation

Evaluate Capacitor Local Notifications for device-scheduled reminders.

Requirements:

- No Firebase Cloud Messaging dependency for routine reminders.
- No server-side reminder scheduler.
- Appropriate notification permission handling.
- Correct cancellation and rescheduling.
- Handling of timezone and location changes.
- Handling of updated prayer timetables.
- Prevention of duplicate reminders.
- Appropriate behaviour when a scheduled activity has already been completed.

Android and iOS scheduling restrictions must be evaluated.

Exact delivery timing cannot be guaranteed when operating-system restrictions prevent it.

---

### 10. Calendar and completion history

The Daily Routine module shall provide a monthly calendar for reviewing historical activity.

Users must be able to:

- Navigate between months.
- Select an individual date.
- View Salah records for that date.
- View additional prayer records.
- View scheduled personal habits.
- View habit completion records.
- Correct historical records where applicable.

The calendar should provide compact visual indicators of daily completion.

Salah and personal habit progress must remain distinguishable.

The calendar shall reuse shared date and calendar components where appropriate.

It must not create a separate moon-sighting or Hijri date calculation system.

---

### 11. Personal statistics

#### 11.1 Salah statistics

The system shall calculate:

- Total prayers recorded as On time.
- Total prayers recorded as Qaza.
- Total unrecorded applicable prayers.
- Exempt prayers.
- On-time completion percentage.
- Overall recorded completion percentage.
- Individual breakdown for each of the five obligatory prayers.

Statistics shall support:

- Daily.
- Monthly.
- All-time.

Users should be able to identify patterns in their recorded prayer activity.

For example, a user may consistently record Maghrib on time while recording Fajr as Qaza more frequently.

#### 11.2 Statistical accuracy

The system must:

- Exclude future prayer occurrences from elapsed-period statistics.
- Exclude exempt prayers from applicable prayer totals.
- Distinguish unrecorded prayers from confirmed Qaza.
- Avoid duplicate completion records.
- Recalculate statistics after historical corrections.
- Preserve historical records after location changes.

Statistics must represent recorded activity rather than make assumptions about whether a user performed an unrecorded prayer.

#### 11.3 Personal habit statistics

Personal habit statistics shall include:

- Scheduled occurrences.
- Completed occurrences.
- Uncompleted occurrences.
- Completion percentage.
- Daily and monthly completion history.
- Individual habit completion patterns.

Additional prayers and personal habits must not inflate obligatory Salah completion statistics.

#### 11.4 Privacy

All personal routine and prayer statistics must remain private.

No public prayer records, competitive rankings or comparative religious performance statistics shall be implemented.

---

### 12. Streak system

#### 12.1 Objective

Introduce a personal streak system that encourages consistent application engagement and routine completion.

The current streak shall be accessible from the homepage.

#### 12.2 Requirements

The system must support:

- Current streak.
- Consecutive qualifying activity days.
- Persistent local streak history.
- Correct handling of missed days.
- Prevention of multiple streak increments on the same day.
- Correct handling of application restarts.
- Consistent date and timezone handling.

A streak must not increase merely because the user repeatedly opens the application.

#### 12.3 Qualification rules

The exact activities required to qualify for a streak day must be agreed before implementation.

Potential qualifying activities include:

- Completing scheduled personal habits.
- Completing a Tasbih target.
- Recording a Quran reading session.
- Completing an applicable daily routine.

These are proposed qualification criteria, not finalized rules.

The streak system must not penalize users for religiously exempt periods.

---

### 13. XP system

#### 13.1 Objective

Introduce cumulative experience points to encourage continued use of application features and completion of personal activities.

XP shall represent application engagement, not spiritual merit or religious reward.

#### 13.2 Potential XP activities

| Activity | Illustrative XP |
|---|---:|
| Complete a personal habit | 5 |
| Complete a Tasbih target | 5 |
| Record a Quran reading session | 10 |
| Complete all scheduled daily habits | 20 |

The values above are examples only.

The final activities, qualification criteria and XP values must be approved before implementation.

Obligatory Salah completion should remain independently tracked rather than assigned a numerical spiritual value.

#### 13.3 XP integrity

The XP system must prevent accidental duplicate rewards.

Requirements:

- Unique reward identification for qualifying activities.
- No duplicate rewards from repeated requests or taps.
- No duplicate rewards from application restarts.
- No repeated rewards from toggling a completed habit.
- Defined handling of corrected or deleted completion records.
- Defined handling of repeated Tasbih targets.
- Persistent local XP totals.

XP must not depend on repeated page visits or arbitrary screen interactions.

#### 13.4 Exclusions

- Public leaderboards.
- Competitive religious rankings.
- Redeemable points.
- Monetary rewards.
- Paid XP.
- Social comparison.
- Complex achievement systems.

---

### 14. Homepage streak and XP indicators

The application homepage shall display:

- Current streak count.
- Current cumulative XP.

The indicators should be positioned compactly towards the upper-left area of the homepage header.

The existing application branding, language controls and notification access must remain functional.

Selecting the indicators should provide access to the relevant personal progress or statistics screen.

The exact visual treatment shall be finalized during UI design.

The homepage must retrieve these values locally without requiring a server request.

---

### 15. Local storage architecture

#### 15.1 Locally stored information

The following information shall be stored persistently on the device:

- Tasbih counters.
- Counter targets.
- Counter preferences.
- Personal habit definitions.
- Habit schedules.
- Habit completion records.
- Salah completion records.
- Prayer exemptions.
- Additional prayer definitions.
- Reminder preferences.
- Linked content references.
- Streak history.
- XP reward records.
- XP totals.

Statistics should be calculated from the underlying records rather than maintained as unrelated, independently editable totals.

#### 15.2 Shared infrastructure

Habits, Salah tracking, reminders, streaks and XP should reuse appropriate shared infrastructure.

The exact local storage technology must be selected after reviewing the existing Capacitor architecture and SC-002 offline content requirements.

Avoid introducing separate storage technologies for each utility.

#### 15.3 Authentication and Firebase

The utilities must not require authentication for normal usage.

Personal routine records must not be uploaded to Firebase.

No additional Firestore collections, server APIs or cloud processing are required for storing personal routine activity.

Existing network-dependent content and prayer timing services may still require connectivity.

#### 15.4 Data persistence limitations

Local records must persist across normal application restarts and updates.

Users must be informed that uninstalling the application or clearing its data may permanently remove locally stored records.

Cross-device synchronization, cloud backup and data restoration are not included in the initial scope.

The implementation must define how local records behave when multiple authenticated accounts use the same device, without exposing one person's private routine history to another.

---

### 16. Offline and performance requirements

- Tasbih counting must work offline.
- Habit creation and completion must work offline.
- Salah records must be accessible offline.
- Historical records must be accessible offline.
- Statistics must be calculated locally.
- Streak and XP indicators must load locally.
- Local reminders must not require an active server connection.
- Navigation must not introduce unnecessary loading delays.
- Local writes must not block immediate interface updates.
- Linked Quran and devotional content must reuse SC-002 local content.
- Previously available prayer timings should be reused where applicable.

Unavailable prayer timings must not be fabricated.

The hosted application shell must support genuine offline access to these utilities, consistent with SC-002.

---

### 17. Language support

All utility interface labels, controls, validation messages and relevant notifications must support the existing English and Kannada languages.

User-created habit titles, descriptions and counter names must remain in the language entered by the user.

User-created text must not be automatically translated.

Additional application languages shall be addressed separately under SC-004.

---

### 18. Existing module reuse

#### Qibla

Reuse the existing Qibla compass.

Do not create another compass implementation, location service or sensor integration.

#### Hijri

Reuse the location-specific interactive Hijri calendar defined in SC-001.

Do not introduce another calendar authority or moon-sighting system.

#### Masa'il

Reuse existing Al Ansar Q&A functionality, including:

- Question archive.
- Semantic search.
- Question submission.
- Published answers.
- Existing administrative workflows.

Do not introduce a separate Masa'il database or search engine.

The existing client-approved Q&A search behaviour must remain unchanged.

---

### 19. Implementation boundaries

#### Included

- Digital Tasbih.
- Multiple locally saved counters.
- Haptic and optional audio feedback.
- Combined Habits and Salah Tracker.
- Five obligatory daily prayers.
- On-time and Qaza recording.
- Historical prayer corrections.
- Additional prayers.
- Recurring habits.
- One-time tasks.
- Linked religious content.
- Local reminders.
- Monthly calendar history.
- Personal statistics.
- Streak tracking.
- XP tracking.
- Homepage streak and XP indicators.
- Persistent local storage.
- Offline operation.
- Existing module reuse.

#### Excluded

- Automatic Tasbih counting.
- Cloud synchronization of routine records.
- Public prayer statistics.
- Public leaderboards.
- Competitive religious rankings.
- Arbitrary file uploads.
- Advanced analytics.
- Monetary rewards.
- Separate prayer timing infrastructure.
- Duplicate Qibla functionality.
- Duplicate Hijri functionality.
- Duplicate Q&A functionality.
- Unrelated homepage redesign.
- Public-facing website feature parity.

Website feature parity shall be reviewed separately through `POST_APP.md`.

---

### 20. Decisions to finalize before corresponding implementation

The overall functional scope is locked.

The following details require confirmation or technical assessment:

1. Final Tasbih visual design.
2. Final Daily Routine visual design.
3. Exact homepage utility placement.
4. Physical device haptic feedback intensity.
5. Prayer exemption interface and religious rules.
6. Prayer-end reminder rules.
7. Local notification scheduling limitations.
8. Monthly habit scheduling edge cases.
9. Streak qualification criteria.
10. XP qualification criteria and reward values.
11. XP handling after historical corrections.
12. Interaction between streaks and exempt periods.
13. Local record isolation on shared devices.
14. Local storage and offline application-shell implementation.

These decisions must be documented before their respective workstreams begin.

They must not be used to introduce unrelated features.

---

### 21. Acceptance criteria

#### Tasbih

- [ ] Large bottom-positioned tapping area is accessible.
- [ ] Every valid tap increments the counter immediately.
- [ ] Rapid consecutive taps register correctly.
- [ ] Reverse counting works.
- [ ] Counter cannot decrement below zero.
- [ ] Reset requires confirmation.
- [ ] Preset targets work.
- [ ] Custom targets work.
- [ ] Free counting works.
- [ ] Target progress is displayed correctly.
- [ ] Target completion feedback works.
- [ ] Light haptic feedback works on physical devices.
- [ ] Optional tapping sound works.
- [ ] Sound and haptics can be controlled independently.
- [ ] Multiple named counters can be saved.
- [ ] Counter state persists after application restart.
- [ ] Counter operates offline.

#### Salah Tracker

- [ ] Five obligatory prayers are available automatically.
- [ ] Existing Namaz timings are reused.
- [ ] Upcoming prayer availability is handled correctly.
- [ ] Completion popup provides On time and Qaza.
- [ ] Prayer completion records persist.
- [ ] Historical records can be corrected.
- [ ] Duplicate prayer records are prevented.
- [ ] Unrecorded prayers are not classified automatically as missed.
- [ ] Approved exemption behaviour works.
- [ ] Location changes preserve historical records.
- [ ] Additional prayers can be created and managed.

#### Personal habits

- [ ] Habits can be created, edited and deleted.
- [ ] Daily recurring schedules work.
- [ ] Selected weekday schedules work.
- [ ] Monthly schedules work.
- [ ] One-time tasks work.
- [ ] Habits can be marked completed or incomplete.
- [ ] Historical completion records remain accurate.
- [ ] Quran content can be linked.
- [ ] Devotional content can be linked.
- [ ] Tasbih counters can be linked.
- [ ] Articles can be linked.
- [ ] Unavailable linked content is handled gracefully.
- [ ] Habit management works offline.

#### Reminders

- [ ] Optional local reminders can be enabled.
- [ ] Reminder permission handling works.
- [ ] Recurring reminders follow applicable schedules.
- [ ] Editing a habit updates its reminders.
- [ ] Deleting a habit cancels its reminders.
- [ ] Duplicate reminders are prevented.
- [ ] Approved Salah reminder behaviour works.
- [ ] Timezone and location changes are handled appropriately.
- [ ] Android physical device reminder testing is completed.
- [ ] iOS physical device reminder testing is completed.

#### Calendar and statistics

- [ ] Monthly calendar navigation works.
- [ ] Historical dates can be selected.
- [ ] Salah records are displayed correctly.
- [ ] Personal habit records are displayed correctly.
- [ ] On-time and Qaza statistics remain separate.
- [ ] Exempt prayers are excluded appropriately.
- [ ] Future prayers do not distort elapsed-period statistics.
- [ ] Individual prayer breakdowns are accurate.
- [ ] Habit completion percentages are accurate.
- [ ] Historical corrections update statistics.
- [ ] Statistics work offline.

#### Streak and XP

- [ ] Approved streak qualification rules are implemented.
- [ ] Current streak persists locally.
- [ ] Missed days are handled correctly.
- [ ] Duplicate daily streak increments are prevented.
- [ ] Approved XP activities award the correct values.
- [ ] Duplicate XP rewards are prevented.
- [ ] Historical corrections follow approved reward rules.
- [ ] XP totals persist after application restart.
- [ ] Homepage displays current streak and XP.
- [ ] Indicators open the appropriate progress screen.
- [ ] Streak and XP calculations work offline.

#### Integration and regression

- [ ] Existing Qibla functionality remains operational.
- [ ] SC-001 Hijri functionality remains operational.
- [ ] Existing Q&A search behaviour remains unchanged.
- [ ] Existing question submission functionality remains operational.
- [ ] SC-002 Quran and devotional content integration works.
- [ ] Existing authentication remains operational.
- [ ] Existing notification functionality does not regress.
- [ ] English and Kannada interfaces work correctly.
- [ ] Private routine records are not exposed to other users.
- [ ] No unnecessary Firebase requests are introduced.
- [ ] Relevant security and regression tests pass.

---

### 22. Implementation sequencing

Recommended implementation order:

1. Review shared offline storage architecture from SC-002.
2. Finalize Tasbih visual design.
3. Implement Tasbih counting and saved counters.
4. Implement shared local scheduling and completion infrastructure.
5. Integrate existing prayer timings into Salah Tracker.
6. Implement On-time and Qaza recording.
7. Implement additional prayers and personal habits.
8. Implement linked content navigation.
9. Implement local reminders.
10. Implement calendar history and statistics.
11. Finalize streak and XP rules.
12. Implement streak and XP calculations.
13. Integrate homepage indicators.
14. Complete offline, privacy, physical device and regression testing.

### 23. Implementation status

Not started.

Implementation must begin only after the additional scope discussion is complete and development has been explicitly authorized.

All implementation decisions, progress, blockers and test results must be recorded in `docs/REMAINING_WORK.md`.

---

## SC-004 — Language and Appearance Preferences

**Status:** LOCKED — Functional scope agreed

**Implementation status:** Not started

**Platform:** Android and iOS

### 1. Objective

Make Al Ansar Weekly accessible to a wider multilingual audience while allowing users to personalize the application's appearance.

The application must move away from an architecture restricted to English and Kannada and towards a scalable language and theme system.

Adding a new supported language or theme in the future should not require substantial changes to individual application components.

---

### 2. Multilingual architecture

#### 2.1 Candidate languages

The application shall be designed to accommodate the following languages:

| Language | Code | Direction |
|---|---|---|
| English | en | LTR |
| Kannada | kn | LTR |
| Malayalam | ml | LTR |
| Tamil | ta | LTR |
| Hindi | hi | LTR |
| Urdu | ur | RTL |
| Arabic | ar | RTL |
| Turkish | tr | LTR |
| Indonesian | id | LTR |

English and Kannada are already supported.

The final selection of additional languages for the initial release shall be confirmed during implementation planning.

The architecture must not be restricted to the languages listed above.

#### 2.2 Centralized interface translations

Application interface translations shall use centralized language dictionaries or an equivalent scalable internationalization architecture.

Translations must cover:

- Navigation labels.
- Buttons.
- Screen headings.
- Form labels.
- Validation messages.
- Error messages.
- Empty states.
- Confirmation dialogs.
- Settings.
- Notification messages.
- Date and number formatting.
- Accessibility labels.

Interface translations shall be stored locally.

Switching the application language must not require a translation API request.

Existing English and Kannada translations must be preserved during migration.

The existing language implementation must be audited before selecting the final internationalization architecture.

#### 2.3 Right-to-left language support

Arabic and Urdu require appropriate right-to-left interface support.

The implementation must account for:

- Text direction.
- Text alignment.
- Navigation direction.
- Directional icons.
- Form layouts.
- Mixed-language content.
- Appropriate font rendering.

Arabic religious text must retain its correct reading direction regardless of the selected application language.

---

### 3. Independent language preferences

Users shall be able to configure interface and content languages independently.

The language settings screen shall provide the following preferences:

| Setting | Controls |
|---|---|
| App language | Application interface |
| Q&A language | Published questions and answers |
| Articles and Hadith language | Editorial content and daily Hadith |
| Quran translation | Quran meanings displayed alongside Arabic text |
| Devotional language | Category names and devotional headings |

Content language preferences shall provide a **Same as app** option where applicable.

For example, a user may select:

- Application interface: English.
- Q&A: Malayalam.
- Articles: Kannada.
- Quran translation: Urdu.
- Devotional headings: English.

Changing one content language must not unnecessarily change other language preferences.

Only languages supported by the corresponding content type should be selectable, with appropriate handling when a preferred translation is unavailable.

Language preferences must persist locally across application restarts.

---

### 4. Content translation strategy

#### 4.1 General principles

The application must not call a translation service every time a user opens previously translated content.

The preferred architecture is a combination of:

- Local interface dictionaries.
- Verified religious translation datasets.
- Persistently stored editorial translations.
- Cached translations.
- Background content synchronization where applicable.

The original published content must always be preserved.

#### 4.2 Q&A translations

The existing English and Kannada Q&A archive must remain intact.

Additional language translations may be generated using the existing Gemini translation infrastructure, subject to client approval.

The proposed translation workflow is:

1. User requests content in a supported language.
2. Check whether a current translation already exists.
3. Retrieve the existing translation if available.
4. Generate a missing translation when permitted.
5. Store the generated translation persistently.
6. Reuse it for subsequent requests.

Requirements:

- Avoid duplicate translation generation.
- Avoid repeated translation costs.
- Preserve the original approved answer.
- Allow authorized administrators to correct translations.
- Identify machine-generated translations appropriately.
- Track the source content revision.
- Invalidate outdated translations when the original content changes.
- Handle translation failures gracefully.
- Prevent uncontrolled translation API usage.

The religious review and publication policy for machine-generated translations must be approved before implementation.

The existing client-approved semantic search algorithm, ranking, thresholds and embeddings must not be modified as part of SC-004.

Supporting search input in additional languages requires a separate compatibility assessment of the existing search pipeline.

#### 4.3 Articles and Hadith

Articles and Hadith shall reuse a common multilingual editorial content architecture.

Existing translation infrastructure should be extended rather than duplicated.

Additional translations should be generated once and stored for subsequent retrieval.

The decision between translating during publication and translating on demand shall be finalized during implementation.

Original article content must remain accessible.

Religious translation accuracy and editorial review requirements must be respected.

#### 4.4 Quran translations

Quran translations must come from verified, appropriately licensed translation datasets.

AI-generated Quran translations are not permitted.

Requirements:

- Original Arabic Quran text remains unchanged.
- Arabic-only reading remains available.
- Users may select an available translation language.
- Translations must correspond to the correct Surah and Ayah.
- Translation sources and attribution must be documented.
- Downloaded translations should remain locally available.
- Opening a previously downloaded translation must not require a server request.

The application should avoid bundling every available translation dataset if this would unnecessarily increase installation size.

The exact translation sources, supported languages and distribution mechanism shall be finalized alongside SC-002.

#### 4.5 Devotional content

Devotional headings and category names shall support additional languages through the shared multilingual architecture.

The existing English and Kannada headings supplied by content managers must be preserved.

Additional headings may be prepared through an approved translation workflow.

Published translated headings shall be included in the local devotional content synchronization mechanism defined in SC-002.

Original Arabic devotional text must not be modified when changing language.

Translated devotional meanings are not automatically included in this requirement.

#### 4.6 DigiPaper

DigiPaper shall continue displaying the original published PDF.

Automatic translation of entire DigiPaper issues is excluded.

---

### 5. Appearance preferences

#### 5.1 Appearance modes

Users shall be able to select one of three application appearance modes:

| Mode | Behaviour |
|---|---|
| Light | Always use the light appearance |
| Dark | Always use the dark appearance |
| System | Follow the device's current appearance preference |

System mode must respond appropriately when the device changes between light and dark appearance.

Appearance changes must apply immediately without requiring an application restart.

#### 5.2 Theme colours

Users shall be able to select from a limited collection of predefined theme colour palettes.

Initial proposed palettes:

- Al Ansar Blue — existing brand identity.
- Emerald Green — alternative Islamic-inspired colour palette.

The existing Al Ansar blue theme shall remain the default brand palette.

The final colour values and palette names must be approved during visual design.

Unrestricted custom colour selection is not required.

Additional predefined palettes should be straightforward to introduce in the future.

#### 5.3 Independent preferences

Appearance mode and theme colour must be independent settings.

For example:

- Light mode with Al Ansar Blue.
- Dark mode with Al Ansar Blue.
- Light mode with Emerald Green.
- Dark mode with Emerald Green.
- System mode with either colour palette.

Changing the theme colour must not reset the selected appearance mode.

---

### 6. Centralized theme architecture

The application shall use a centralized theme system based on reusable design tokens, CSS custom properties or an equivalent approach compatible with the existing Tailwind CSS architecture.

Theme-aware design values shall include:

- Primary colour.
- Secondary colour.
- Accent colour.
- Application background.
- Card background.
- Elevated surfaces.
- Primary text.
- Secondary text.
- Borders and dividers.
- Input backgrounds.
- Button colours.
- Navigation backgrounds.
- Selected states.
- Disabled states.
- Shadows.
- Dialog and overlay backgrounds.

Individual components should consume semantic theme values rather than relying on hardcoded colours.

A new theme must not require manually changing every application screen.

The existing website appearance must not be unintentionally affected by mobile application theme changes.

---

### 7. Theme coverage

Appearance modes and theme palettes must apply consistently across the mobile application, including:

- Homepage.
- Bottom navigation.
- Authentication screens.
- Profile and settings.
- Q&A search and results.
- Question submission.
- Published Q&A answers.
- Articles and Hadith.
- DigiPaper browsing.
- Saved content.
- Notifications.
- Namaz timings.
- Qibla compass.
- Interactive Hijri calendar.
- Quran navigation.
- Devotional library.
- Tasbih.
- Daily Routine.
- Salah Tracker.
- Statistics.
- Streak and XP indicators.
- Mobile administrative workflows.
- Dialogs and bottom sheets.
- Loading and error states.

Embedded PDF viewers and third-party interfaces must be evaluated separately where their appearance cannot be controlled directly.

Published PDFs, article images and other original media must not be automatically inverted or recoloured.

---

### 8. Quran and devotional reader preferences

The reading preferences defined in SC-002 shall remain available independently of the general application theme.

These include:

- Arabic font size.
- Reading background.
- Reading text colour.

A user may prefer a dark application interface but a warm paper background when reading Quran.

Explicit reader preferences must not be overwritten when the general application theme changes.

The shared reader and application theme systems should reuse compatible design infrastructure without removing independent reading controls.

---

### 9. Accessibility and visual consistency

All supported appearance modes and palettes must maintain readable contrast.

Requirements:

- Text must remain readable against its background.
- Arabic and Kannada typography must remain legible.
- Buttons and interactive controls must remain distinguishable.
- Selected and disabled states must remain identifiable.
- Error and success states must remain meaningful.
- Information must not depend solely on colour.
- Theme changes must not cause layout shifts.
- Existing Al Ansar branding must remain recognizable.

Status colours, such as prayer completion indicators and administrative workflow states, must retain their intended meaning across themes.

---

### 10. Native application appearance

Where supported, the selected appearance mode should also apply to:

- Android status bar.
- Android navigation bar.
- iOS status bar appearance.
- Native application background.
- Application startup appearance.

The implementation must avoid unnecessary flashes of the incorrect theme during startup.

Native appearance behaviour must be verified on physical Android and iOS devices.

---

### 11. Settings navigation

The existing Profile and Preferences section shall provide access to:

- Language preferences.
- Appearance preferences.

The language preferences screen shall contain independent interface and content language settings.

The appearance preferences interface shall contain:

- Light, Dark and System selection.
- Available theme colour palettes.
- Visual indication of the currently selected palette.

A separate settings infrastructure or duplicate profile screen is not required.

The final layout must follow Al Ansar's established visual identity rather than directly copying the reference application.

---

### 12. Local preference storage

The following preferences shall persist locally:

- Application language.
- Q&A content language.
- Article and Hadith language.
- Quran translation language.
- Devotional heading language.
- Appearance mode.
- Theme colour palette.
- Independent reader preferences.

Requirements:

- No authentication required to change preferences.
- No Firebase requests required for appearance changes.
- No translation API requests required for interface language changes.
- Preferences persist across normal application restarts.
- Preferences remain accessible offline.
- Existing user preferences must be preserved during migration where possible.

Cross-device preference synchronization is not required under the initial scope.

---

### 13. Performance requirements

- Interface language switching must be immediate once the dictionary is locally available.
- Appearance changes must be immediate.
- Theme switching must not trigger unnecessary content retrieval.
- Language switching must not unnecessarily regenerate existing translations.
- Previously downloaded Quran translations must remain locally accessible.
- Existing devotional content must remain accessible during synchronization.
- Translation failures must not prevent access to original content.
- The application must not download every available content translation during startup.
- Existing Q&A, Articles and DigiPaper performance must not regress.

---

### 14. Implementation boundaries

#### Included

- Extensible multilingual architecture.
- Centralized interface translations.
- Additional supported languages.
- Independent interface and content language preferences.
- Reusable content translation infrastructure.
- Persistent translation caching.
- Verified Quran translation support.
- Right-to-left interface support.
- Light mode.
- Dark mode.
- System appearance mode.
- Predefined theme colour palettes.
- Centralized theme design tokens.
- Independent Quran and devotional reading preferences.
- Local preference persistence.
- Mobile application-wide theme integration.

#### Excluded

- Automatic translation of complete DigiPaper PDFs.
- AI-generated Quran translations.
- Modification of original Arabic religious text.
- Unapproved changes to semantic Q&A search.
- Repeated translation API calls for unchanged content.
- Unlimited custom theme colours.
- Custom theme creation tools.
- Downloadable community themes.
- Cloud synchronization of appearance preferences.
- Unrelated homepage redesign.
- Public website multilingual and theme feature parity.

Website feature parity shall be reviewed separately through `POST_APP.md`.

---

### 15. Decisions to finalize during implementation

The overall functional scope is locked.

The following details remain open:

1. Initial additional language selection.
2. Internationalization library or dictionary architecture.
3. Religious and editorial translation review policy.
4. Client approval of on-demand machine translations.
5. Q&A translation storage structure.
6. Article translation generation strategy.
7. Additional-language search compatibility.
8. Verified Quran translation datasets and licensing.
9. Quran translation download mechanism.
10. Final theme palette colours.
11. Default appearance mode for new installations.
12. Native status bar and navigation bar integration.
13. Appropriate fonts for additional scripts.
14. Migration of existing language and appearance preferences.

These decisions must be documented before their corresponding implementation workstreams begin.

---

### 16. Acceptance criteria

#### Multilingual support

- [ ] Existing English and Kannada support remains operational.
- [ ] Interface translations use a centralized architecture.
- [ ] Approved additional interface languages are available.
- [ ] Interface language switching works without translation API requests.
- [ ] Independent content language preferences work.
- [ ] Same as app behaviour works correctly.
- [ ] Language preferences persist across application restarts.
- [ ] Unsupported translations are handled gracefully.
- [ ] Original approved content remains accessible.
- [ ] Existing translations are reused.
- [ ] Outdated translations are identified after source corrections.
- [ ] Machine-generated translations follow the approved review policy.
- [ ] Arabic and Urdu right-to-left layouts work correctly.
- [ ] Additional scripts render without clipping or missing characters.
- [ ] Existing semantic Q&A search behaviour remains unchanged.

#### Quran and devotional translations

- [ ] Approved Quran translation sources are documented.
- [ ] Quran translation licensing requirements are satisfied.
- [ ] Translations correspond to the correct Ayahs.
- [ ] Arabic-only Quran reading remains available.
- [ ] Downloaded translations work offline.
- [ ] Original Arabic Quran text remains unchanged.
- [ ] Devotional headings switch correctly.
- [ ] Original devotional text remains unchanged.
- [ ] Local devotional synchronization supports approved translated headings.

#### Appearance

- [ ] Light mode works.
- [ ] Dark mode works.
- [ ] System mode follows device appearance.
- [ ] Approved theme colour palettes work.
- [ ] Theme colour and appearance mode remain independent.
- [ ] Appearance changes apply immediately.
- [ ] Appearance preferences persist locally.
- [ ] All applicable mobile screens support the selected theme.
- [ ] Dialogs, navigation and forms remain readable.
- [ ] Loading and error states support all appearance modes.
- [ ] Reading preferences remain independent of the general theme.
- [ ] Original PDFs and media remain unchanged.
- [ ] Native system bar appearance is verified.
- [ ] No significant incorrect-theme flash occurs during startup.
- [ ] Theme switching works offline.
- [ ] Accessibility and contrast checks pass.

#### Integration and regression

- [ ] SC-001 interactive Hijri calendar remains operational.
- [ ] SC-002 Quran and devotional library remain operational.
- [ ] SC-003 daily utilities remain operational.
- [ ] Existing Q&A functionality remains operational.
- [ ] Existing Articles and DigiPaper functionality remains operational.
- [ ] Existing authentication remains operational.
- [ ] Existing administrative workflows remain operational.
- [ ] Public website appearance remains unaffected.
- [ ] Android physical device testing is completed.
- [ ] iOS physical device testing is completed.
- [ ] Relevant regression tests pass.

---

### 17. Implementation sequencing

Recommended implementation order:

1. Audit the existing language and styling architecture.
2. Establish centralized internationalization infrastructure.
3. Migrate existing English and Kannada translations.
4. Establish centralized theme design tokens.
5. Implement Light, Dark and System appearance modes.
6. Implement approved theme colour palettes.
7. Implement language and appearance settings.
8. Integrate approved additional interface languages.
9. Implement right-to-left layout support.
10. Implement approved multilingual content translation infrastructure.
11. Integrate verified Quran translations.
12. Integrate multilingual devotional headings.
13. Complete application-wide language and theme coverage.
14. Complete accessibility, physical device and regression testing.

The foundational internationalization and theme architecture should be established before extensive SC-001, SC-002 and SC-003 interface development to avoid unnecessary rework.

### 18. Implementation status

Not started.

Implementation must begin only after the additional scope discussion is complete and development has been explicitly authorized.

All implementation decisions, progress, blockers and test results must be recorded in `docs/REMAINING_WORK.md`.

---
## SC-005 — Qibla Compass Redesign

**Status:** LOCKED

**Implementation status:** Not started

### 1. Objective

Redesign the existing Qibla compass to provide a bold, immersive and intuitive direction-finding experience.

The redesign shall prioritize immediate visual and physical feedback over unnecessary interface elements.

### 2. Visual design requirements

- Large, prominent compass occupying most of the screen.
- Bold directional indicator.
- Clearly identifiable Kaaba marker.
- Minimal interface clutter.
- Large, readable typography.
- Current Qibla bearing.
- Current device heading.
- Clear directional guidance.
- Full-screen colour feedback based on alignment.
- Original graphical assets consistent with Al Ansar's design identity.

The reference application serves as visual inspiration and must not be directly replicated.

Custom compass assets shall be designed and generated during the implementation phase.

### 3. Colour feedback

The compass interface shall visually communicate the user's alignment with the Qibla.

| State | Visual feedback |
|---|---|
| Not aligned | Default theme background |
| Approaching alignment | Progressive visual feedback |
| Correctly aligned | Prominent green background |
| Sensor unavailable | Clear explanatory message |

Colour transitions should be smooth and responsive.

The user must be able to identify correct alignment without relying exclusively on colour.

Display an explicit confirmation message when the user is facing the Qibla.

### 4. Haptic feedback

Provide distinct haptic feedback when the device becomes correctly aligned with the Qibla.

Requirements:

- Haptic feedback upon successful alignment.
- No continuous vibration while remaining aligned.
- Feedback reactivates after moving sufficiently away and returning to alignment.
- Reuse the existing Capacitor Haptics integration.
- Provide an option to disable haptic feedback.
- Verify feedback on physical Android and iOS devices.

### 5. Existing functionality reuse

The existing Qibla implementation must remain the technical foundation.

Reuse:

- Compass sensor integration.
- Geolocation infrastructure.
- Qibla bearing calculations.
- Magnetic declination correction.
- Device heading calculations.
- Alignment detection.
- Existing haptic integration.
- Permission handling.

Do not introduce a separate compass engine or duplicate location services.

The redesign must not compromise directional accuracy.

### 6. Language and theme integration

The redesigned compass must support the shared multilingual and appearance architecture defined in SC-004.

Correct-alignment feedback must remain recognizable regardless of the selected application theme.

### 7. Performance requirements

- Immediate response to device rotation.
- Smooth directional indicator movement.
- No unnecessary server requests during compass usage.
- No noticeable delay between alignment and feedback.
- No excessive vibration caused by minor sensor fluctuations.
- No fabricated heading information when sensors are unavailable.

### 8. Acceptance criteria

- [ ] Original bold compass design implemented.
- [ ] Custom graphical assets integrated.
- [ ] Directional indicator responds smoothly.
- [ ] Correct alignment triggers prominent colour feedback.
- [ ] Correct alignment triggers haptic feedback.
- [ ] Haptic feedback does not repeat continuously.
- [ ] Moving away and realigning reactivates feedback.
- [ ] Existing Qibla calculations remain accurate.
- [ ] Sensor and permission errors are handled correctly.
- [ ] Multilingual support works.
- [ ] Theme integration works.
- [ ] Physical Android device testing completed.
- [ ] Physical iOS device testing completed.

### 9. Pending design decisions

- Final compass artwork.
- Directional indicator design.
- Exact background colours.
- Colour transition behaviour.
- Animation style.
- Final typography.
- Haptic feedback intensity.

These are visual and interaction decisions to be finalized during implementation, not additional functional scope.

### 10. Implementation boundaries

This requirement is a redesign and interaction improvement of the existing Qibla compass.

No additional compass engine, external API, map-based Qibla finder or unrelated functionality is included.

---
### 11. Dedicated Namaz Dashboard

**Status:** LOCKED

**Implementation status:** Not started

#### 11.1 Objective

Expand the existing homepage Namaz timing card into a dedicated prayer dashboard that combines prayer timings, Salah tracking, reminders, personal statistics and nearby mosque discovery.

The dashboard must reuse existing functionality and the requirements defined under SC-003 and SC-004.

#### 11.2 Navigation

- Clicking the Namaz timing card on the homepage shall open a dedicated page.
- The page must display timings for the selected city.
- The selected city must be clearly displayed.
- Users must be able to change the city using the existing location selection functionality.
- Returning to the homepage must preserve the selected location.
- No additional permanent bottom navigation item is required.

#### 11.3 Next prayer overview

The upper section shall prominently display:

- Name of the next prayer.
- Arabic prayer name.
- Scheduled prayer time.
- Live countdown until the next prayer.
- Visual progress indicator between the previous and upcoming prayer.
- Previous prayer time.
- Selected city.

The countdown must update locally without repeated server requests.

The next prayer must automatically update when the applicable prayer time is reached.

Midnight and next-day Fajr transitions must be handled correctly.

#### 11.4 Daily prayer timetable

Display the complete daily prayer timetable:

- Fajr.
- Sunrise.
- Dhuhr.
- Asr.
- Maghrib.
- Isha.

Each applicable prayer row shall display:

- Localized prayer name.
- Arabic prayer name.
- Scheduled time.
- Salah completion status.
- Individual reminder control.

Sunrise shall be displayed for informational purposes and must not be treated as an obligatory prayer or included in Salah completion statistics.

The existing prayer timing sources, calculation preferences and manual timetables must remain unchanged.

---

### 12. Integrated Salah Tracker

#### 12.1 Completion recording

The Namaz dashboard shall integrate directly with the Salah Tracker defined under SC-003.

Selecting an applicable prayer completion control shall display a small popup with:

- On time.
- Qaza.

Existing historical correction and exemption rules shall apply.

The Namaz dashboard and Daily Routine module must share the same underlying prayer records.

Recording or correcting a prayer in either module must immediately reflect in the other.

No duplicate Salah tracking database or completion system shall be introduced.

#### 12.2 Prayer reminders

Each obligatory prayer shall provide an individual reminder control.

Reminder settings must use the shared local notification infrastructure defined under SC-003.

Changing a reminder preference from the Namaz dashboard must update the corresponding preference in Daily Routine.

Exact reminder scheduling options and religiously appropriate prayer-end calculations remain subject to approval.

#### 12.3 Personal Salah overview

The dashboard shall display a compact personal progress section containing:

- Daily Salah completion.
- Current Salah streak.
- Recorded Qaza count.
- Weekly completion overview.

Selecting the progress section shall open the relevant Daily Routine calendar or statistics view.

Salah streak calculations must follow the approved SC-003 rules.

Unrecorded prayers must not automatically be classified as Qaza.

All personal prayer records and statistics must remain local and private.

---

### 13. Nearby Mosque Discovery

#### 13.1 Objective

Allow users to discover mosques near their physical location directly from the Namaz dashboard.

Mosque discovery shall be positioned below the prayer timetable and personal Salah overview.

#### 13.2 Google Maps integration

The preferred implementation shall use Google Maps Platform services.

| Service | Purpose |
|---|---|
| Google Places API | Discover nearby mosques |
| Google Maps SDK or compatible map integration | Display mosque locations |
| Google Maps URLs | Open external directions |

Use the supported mosque place category when retrieving nearby locations.

No manually maintained mosque database is required.

#### 13.3 Mosque discovery interface

The mosque section should provide:

- Map showing nearby mosque locations.
- User's current location, when permission is granted.
- Mosque location markers.
- Mosque name.
- Address.
- Distance from the user's location.
- Directions action.
- Ability to explore additional nearby results.

Selecting Directions shall open the corresponding mosque in Google Maps.

Distance information must clearly distinguish straight-line distance from actual travel distance if applicable.

#### 13.4 Physical location versus selected prayer city

The selected Namaz city and the user's physical location must be treated independently.

Example:

- User's physical location: Mangaluru.
- Selected Namaz city: Dubai.
- Prayer timings displayed: Dubai.
- Nearby mosques displayed: Mangaluru.

The mosque section must clearly identify the location being used.

Changing the selected prayer city must not silently replace the user's physical location for nearby mosque discovery.

#### 13.5 Location permissions

Reuse the existing application geolocation infrastructure.

Requirements:

- Request location permission only when necessary.
- Handle denied permissions gracefully.
- Handle unavailable location services.
- Provide an appropriate fallback when physical location cannot be determined.
- Do not prevent access to prayer timings if mosque discovery is unavailable.
- Do not fabricate mosque locations or distances.

#### 13.6 API usage and cost control

Google Maps integration must be implemented with controlled API usage.

Requirements:

- Do not fetch mosque results during homepage initialization.
- Retrieve mosque results only when the mosque section is accessed.
- Avoid unnecessary repeated requests.
- Restrict API credentials appropriately.
- Configure usage quotas and billing alerts.
- Handle API failures and quota exhaustion gracefully.
- Comply with Google Maps attribution and data storage restrictions.

Current API pricing, billing requirements and applicable usage restrictions must be verified before implementation.

The exact map integration approach must be selected after reviewing compatibility with the existing Capacitor application architecture.

#### 13.7 Mosque information limitations

The application must not assume that Google Maps provides accurate:

- Jama'at timings.
- Friday prayer timings.
- Mosque-specific prayer schedules.
- Religious affiliations.
- Temporary mosque availability.

Such information must not be displayed unless obtained from a reliable and approved source.

Mosque discovery is an online feature. Offline failure must not affect the remaining Namaz dashboard functionality.

---

### 14. Visual design requirements

The Namaz dashboard shall follow the bold, minimal design principles observed in the reference application while maintaining Al Ansar's independent visual identity.

Design priorities:

- Prominent next-prayer typography.
- Clear visual hierarchy.
- Generous spacing.
- Minimal interface clutter.
- Compact prayer timetable.
- Clearly distinguishable completion states.
- Accessible reminder controls.
- Integrated personal progress indicators.
- Consistent mosque discovery section.

Custom graphical assets may be generated during the design phase.

The reference application's interface must not be directly copied.

All components must support the multilingual and appearance architecture defined under SC-004.

---

### 15. Existing infrastructure reuse

| Functionality | Source |
|---|---|
| Prayer timing calculations | Existing Namaz system |
| Regional prayer timing sources | Existing implementation |
| Manual prayer timetables | Existing implementation |
| Next-prayer calculation | Existing prayer logic |
| Location selection | Existing location infrastructure |
| Salah completion records | SC-003 |
| Prayer reminders | SC-003 |
| Personal statistics | SC-003 |
| Streak infrastructure | SC-003 |
| Language preferences | SC-004 |
| Theme preferences | SC-004 |
| Mosque discovery | New Google Maps integration |
| Dedicated Namaz dashboard | New interface |

Existing functionality must be extended or reused rather than independently recreated.

---

### 16. Implementation boundaries

#### Included

- Dedicated city-specific Namaz dashboard.
- Next-prayer countdown.
- Prayer interval progress indicator.
- Complete daily prayer timetable.
- Integrated On time and Qaza recording.
- Individual prayer reminder controls.
- Personal Salah progress overview.
- Weekly completion overview.
- Salah streak display.
- Nearby mosque discovery.
- Interactive mosque map.
- Google Maps directions.
- Existing location infrastructure reuse.
- Multilingual and theme integration.

#### Excluded

- Independent prayer timing calculation engine.
- Duplicate Salah Tracker.
- Separate mosque database.
- Mosque registration or management portal.
- User-submitted mosque listings.
- Mosque reviews and ratings system.
- Unverified Jama'at timings.
- Built-in turn-by-turn navigation.
- Continuous background location tracking.
- Unrelated homepage redesign.

---

### 17. Pending implementation decisions

1. Final Namaz dashboard visual design.
2. Custom prayer-related graphical assets.
3. Exact prayer interval progress behaviour.
4. Approved Salah streak qualification rules.
5. Approved prayer reminder scheduling rules.
6. Google Maps API pricing and billing approval.
7. Map integration compatibility with Capacitor.
8. Default mosque search radius.
9. Maximum number of initial mosque results.
10. Location permission fallback behaviour.

These decisions must be finalized before their corresponding implementation workstreams begin.

---

### 18. Acceptance criteria

#### Namaz dashboard

- [ ] Homepage Namaz card opens the dedicated dashboard.
- [ ] Correct selected city is displayed.
- [ ] Existing prayer timings are reused.
- [ ] Next-prayer countdown updates correctly.
- [ ] Prayer interval progress indicator works.
- [ ] Next-day Fajr transition works.
- [ ] All six timetable entries are displayed.
- [ ] Sunrise is excluded from Salah completion records.
- [ ] Location changes update the applicable prayer timings.

#### Salah integration

- [ ] On time and Qaza popup works.
- [ ] Records synchronize locally between Namaz and Daily Routine.
- [ ] Duplicate prayer records are prevented.
- [ ] Individual prayer reminder controls work.
- [ ] Daily completion overview is accurate.
- [ ] Weekly completion overview is accurate.
- [ ] Approved Salah streak rules are applied.
- [ ] Recorded Qaza count is accurate.
- [ ] Personal records remain private and local.

#### Mosque discovery

- [ ] Nearby mosques are retrieved successfully.
- [ ] Mosque markers appear correctly on the map.
- [ ] Mosque names and addresses are displayed.
- [ ] Distance information is accurate and appropriately labelled.
- [ ] Directions open Google Maps.
- [ ] Physical location remains independent of the selected prayer city.
- [ ] Location permission denial is handled gracefully.
- [ ] API failures do not affect prayer functionality.
- [ ] Unnecessary API requests are prevented.
- [ ] API credentials are appropriately restricted.
- [ ] Billing and quota controls are configured.
- [ ] Google Maps usage and attribution requirements are satisfied.

#### Integration and regression

- [ ] Existing homepage Namaz card remains operational.
- [ ] Existing Qibla functionality remains operational.
- [ ] SC-003 Daily Routine integration works.
- [ ] SC-004 language and appearance integration works.
- [ ] Available cached prayer timings remain accessible offline.
- [ ] Salah recording remains operational offline.
- [ ] Android physical device testing completed.
- [ ] iOS physical device testing completed.
- [ ] Relevant regression tests pass.

---

### 19. Implementation status

Not started.

The functional scope is locked.

Implementation must reuse existing and previously approved infrastructure.

All implementation progress, technical decisions, blockers and test results must be recorded in `docs/REMAINING_WORK.md`.

---

## SC-006 — Native Home Screen and Lock Screen Widgets

**Status:** LOCKED

**Implementation status:** Not started

**Platforms:** Android and iOS

### 1. Objective

Provide quick access to essential Islamic daily information without requiring users to open the Al Ansar application.

The initial implementation shall be restricted to two widgets.

### 2. Next Namaz Countdown Widget

Display:

- Upcoming prayer name.
- Scheduled prayer time.
- Remaining time until the next prayer.
- Selected city.
- Visual prayer interval progress indicator, where widget size permits.

Requirements:

- Reuse the existing Namaz timing infrastructure.
- Respect the selected city, calculation preferences and approved manual timetables.
- Automatically transition to the next prayer.
- Correctly handle midnight and next-day Fajr transitions.
- Use locally cached prayer timings.
- Avoid unnecessary server requests.
- Open the dedicated Namaz dashboard when tapped.
- Support home screen and lock screen placement where supported by the operating system.

### 3. Hijri Date Widget

Display:

- Current Hijri day.
- Current Hijri month.
- Hijri year.
- Gregorian date.
- Associated city.
- Confirmed or estimated date status.

Requirements:

- Reuse the existing location-specific Hijri calendar infrastructure.
- Respect the applicable moon-sighting authority.
- Reflect confirmed moon-sighting updates and subsequent corrections.
- Follow the approved Maghrib rollover and late-confirmation rules.
- Clearly distinguish estimated dates from confirmed dates.
- Retain the latest available calendar data locally.
- Open the corresponding interactive Hijri calendar defined under SC-001 when tapped.
- Support home screen and lock screen placement where supported.

### 4. Native Widget Architecture

Use platform-native widget infrastructure:

- Android: App Widgets or Jetpack Glance.
- iOS: WidgetKit and SwiftUI.
- Capacitor bridge for sharing application data with native widgets.

Both widgets must consume existing application data rather than introduce independent prayer or Hijri calculation systems.

The shared widget infrastructure should accommodate additional widgets in the future without requiring architectural changes.

### 5. Appearance and Language

Widgets must:

- Maintain Al Ansar's visual identity.
- Support appropriate light and dark appearances.
- Respect supported language preferences.
- Maintain readable typography.
- Adapt to supported widget dimensions.
- Use original graphical assets where necessary.

Final widget designs shall be prepared during implementation.

### 6. Performance and Refresh Behaviour

- Widgets must remain usable without opening the application.
- Cached data must remain available offline.
- Avoid independent, repeated Firebase queries.
- Update when relevant application preferences or source data change.
- Respect operating system background execution and refresh restrictions.
- Handle unavailable or outdated data gracefully.
- Use native countdown rendering where supported.

Continuous background execution and unrestricted real-time widget refreshes are not required.

### 7. Deferred Features

The following widgets are not included in the initial implementation:

- Full daily Namaz timetable.
- Salah Tracker.
- Habits and Daily Routine.
- Streak and XP.
- Tasbih counter.
- Quran reading progress.
- Daily Hadith.
- Ramadan countdown.
- Qibla shortcut.
- Dynamic Island and Live Activities.

Additional widgets shall be reconsidered after substantial completion of the existing scope creep requirements.

### 8. Acceptance Criteria

- [ ] Next Namaz widget can be added to the home screen.
- [ ] Correct upcoming prayer and countdown are displayed.
- [ ] Prayer transitions work correctly.
- [ ] Selected city changes are reflected.
- [ ] Hijri date widget can be added to the home screen.
- [ ] Correct Hijri day, month and year are displayed.
- [ ] Confirmed and estimated dates are distinguishable.
- [ ] Moon-sighting updates and corrections are reflected within supported refresh constraints.
- [ ] Approved Hijri rollover behaviour is respected.
- [ ] Both widgets work with locally cached data.
- [ ] Widget taps open the corresponding application pages.
- [ ] Supported lock screen configurations work.
- [ ] Language and appearance integration works.
- [ ] Physical Android device testing completed.
- [ ] Physical iOS device testing completed.

### 9. Pending Implementation Decisions

- Final widget designs and dimensions.
- Native shared data storage architecture.
- Background synchronization mechanism.
- Supported Android and iOS versions.
- Platform-specific lock screen availability.
- Countdown refresh behaviour.
- Moon-sighting update propagation.

### 10. Implementation Status

Not started.

Only the two approved widgets shall be implemented under the initial scope.

Further widget requirements must receive explicit approval.

---

## SC-007 — Pre-release App Fixes and Improvements

**Status:** AUDIT RECORDED — implementation sequencing and listed decisions remain open

**Date recorded:** 17 December 2026

**Scope boundary:** This record preserves all completed and unfinished SC-002 work. It does not authorize implementation, deployment, production-data changes, an APK rebuild or scheduler creation by itself.

### Classification

- **Approved for planning:** SC-007.01, SC-007.02, SC-007.03, SC-007.04, SC-007.05, SC-007.06, SC-007.08 and SC-007.10.
- **Proposal requiring confirmation:** SC-007.06 haptic thresholds of 15°/3°; SC-007.12 mandatory authentication before submission; the exact Google account-selection/return path; the final Question of the Day repetition and scheduling policy.
- **Deferred:** SC-007.07 Articles and DigiPaper cards until the wider UI/UX redesign; SC-007.11 Membership until benefits, pricing and restrictions are approved.
- **Pending details:** SC-007.09 additional client requirements.

### Requirements

#### SC-007.01 — Education classification

Set the Android application category to Education and record **Education** as the intended Google Play category. The manifest/category change belongs in the next Android build; store-console metadata and disclosures remain release-owner tasks.

#### SC-007.02 — Question of the Day

Provide one authoritative daily Q&A selection using the `Asia/Kolkata` civil date. It must select published Q&A entries only, return the same result to the website and app, support an authorized admin override and future scheduling, and use a deterministic rotation/cooldown policy that prevents frequent repetition. Reuse the existing published-Q&A/read and semantic-search data model where suitable. Do not add another Cloud Scheduler job; daily selection should be request-time/date-keyed or use an already approved execution path. Override, schedule and repetition semantics require final acceptance before implementation.

#### SC-007.03 — Notification navigation

Remove the redundant authenticated header notification bell from the mobile app. Retain the existing bottom Alerts item and unread badge. The existing notification inbox, destination validation and read-state APIs remain the source of truth.

#### SC-007.04 — Native push notifications

Reuse the existing native registration, device-binding, notification-event ledger, processor, FCM adapter and notification-tap navigation. The production investigation status is: the required production `notification_events` indexes are already `READY`; authentication succeeded; processor execution still returns HTTP 503. Do not repeat index creation, authentication or completed infrastructure configuration. The remaining work is to isolate the runtime 503, deploy/enable only the already-reviewed route/configuration through the approved release path, then verify native delivery on an approved staging/device matrix before any production enablement. No new scheduler job is authorized by this item.

#### SC-007.05 — Mobile superadmin account management

Add Accounts Management to the mobile superadmin dashboard. It must search registered users and show role/status, and allow an authorized superadmin to assign User, Ustaad or Admin roles. Reuse the existing workflow account API and `accountAccess` authorization, confirmation/UI patterns, `workflow_audit`, session cutoff/revocation and retry handling. Do not create a second account-management backend.

#### SC-007.06 — Qibla compass

Prioritize the existing SC-005 compass redesign. Improve presentation and responsiveness while preserving the existing bearing, location and sensor pipeline. Add two-stage, debounced haptic feedback for approaching alignment and confirmed alignment. The proposed thresholds are 15° and 3°; final thresholds and haptic accessibility behaviour require approval. Sensor fluctuation must not cause repeated vibrations.

#### SC-007.07 — Articles and DigiPaper cards

Deferred until the broader UI/UX redesign. No isolated card redesign is included here.

#### SC-007.08 — Intelligent startup screen

Provide a startup experience that can show a Quranic verse with a verified translation and reference, initialize essential application data in the background, offer Skip and hold-to-pause controls, avoid artificial delays and unnecessary downloads, and use locally available offline content when present. Dataset provenance, translation approval, pause semantics and the shared SC-002 offline-content contract must be finalized before implementation.

#### SC-007.09 — Additional client requirements

Track separately as details arrive. Each addition requires classification and explicit scope recording before implementation.

#### SC-007.10 — Simplified authentication

Support native Google account selection, automatic profile creation for new users, preservation of existing accounts and duplicate-profile prevention, while retaining email authentication. Reuse the existing UID-based profile model and account lifecycle protections. The native OAuth callback/return path, provider configuration, account-linking rules and staging credentials require approval and device verification.

#### SC-007.11 — Membership experience

Deferred pending client approval of subscription benefits, pricing and access restrictions. No paid access or payment integration is authorized.

#### SC-007.12 — Intelligent question submission

Before submission, reuse the existing semantic Q&A search to recommend similar answered questions in English and Kannada. Preserve the draft, allow continuation when results are insufficient, and provide sign-in and question-tracking paths. Do not introduce paid submission. Mandatory authentication is a proposal requiring final client confirmation; guest/optional-auth behaviour remains unchanged until that decision.

### Consolidated implementation plan and dependencies

1. **Release baseline and shared hosted shell:** resolve the header-bell removal, QOD API/data contract, submission-flow recommendations, and startup orchestration together with existing app navigation, language and offline foundations. These are hosted application changes and do not require an APK rebuild unless native code/configuration changes.
2. **Privileged operations:** expose the existing account-management API through the mobile superadmin dashboard, then verify search, role protections, confirmation, audit and session-revocation retry. No backend duplication.
3. **Compass interaction:** complete the SC-005 visual work and haptic state machine using the existing compass/location/haptics plugins. A rebuild is required only if the native plugin set or native configuration changes; hosted UI changes alone are not sufficient reason to rebuild.
4. **Notification operations:** first diagnose the current processor 503 using existing sanitized diagnostics/logging and the already-READY indexes; then perform approved staging route/configuration and physical-device verification. Native push activation requires an Android rebuild/configured artifact when Firebase native configuration or plugin packaging changes; backend route/configuration changes alone are hosted release work.
5. **Authentication and startup data:** finalize client/provider/offline decisions, then implement native Google return handling and any required native configuration before the release build. Email authentication and existing profiles must remain intact.
6. **Release certification:** after hosted changes stabilize, run the approved staging/device matrix, then prepare a signed APK. Store category, disclosures, provider credentials, signing and production flags remain release-owner/operations gates.

### Genuine blockers and approval decisions

- Notification processor runtime cause and approved staging/production release path for the HTTP 503; real FCM delivery still needs an approved physical-device test.
- QOD admin override/scheduling model, repetition cooldown and whether future scheduled entries are data-driven or release-managed.
- Qibla haptic thresholds, approach feedback semantics and accessibility/permission behaviour.
- Startup verse/translation source approval, offline dataset ownership and hold-to-pause semantics.
- Google provider enablement, native OAuth callback/deep-link design, account-linking/duplicate policy and staging credentials.
- Final decision on mandatory authentication for question submission.
- Membership benefits/pricing/access restrictions and all SC-007.09 client requirements.
- Android release signing, versioning, Play disclosures and final Education store metadata.

### Android rebuild versus hosted application changes

| Change | Android rebuild? | Boundary |
| --- | --- | --- |
| Education manifest category | Yes | Native manifest/store release metadata |
| Header bell removal, QOD, Accounts UI, startup UI, submission recommendations, compass UI/haptics | Usually no | Hosted `/app`; rebuild only if native packaging/configuration changes |
| Native push with new Firebase native configuration or plugin changes | Yes | Staging/release artifact and physical-device verification |
| Notification processor diagnosis, route deployment, secrets and flags | No | Hosted/operations; do not add a scheduler job |
| Native Google account selection/callback | Yes | Native auth bridge, provider configuration and callback verification |
| SC-007.07 and SC-007.11 | No | Deferred |

### Audit evidence and non-goals

- The current mobile app still mounts `MobileNotificationBell`; bottom Alerts and its unread badge already exist.
- Question of the Day is currently hardcoded in `AppShell`; no authoritative daily selection exists.
- Existing semantic Q&A search, draft-preserving submission flow, account-access backend, audit/session-revocation mechanisms, compass sensor pipeline, native push client and processor are reusable.
- The current worktree contains unrelated uncommitted launcher/icon, manifest and CSS changes. They are preserved and are not part of this audit.
- This audit did not modify application code, deploy, rebuild an APK, create a scheduler, or modify production data.

---

#### SC-002.15.9 — Replace Open Azkar import with the master devotional dataset

**Client direction:** Replace the previous Open Azkar import with the supplied root file `AlAnsar_Master_Devotionals_v1.json`.

- Validate the supplied curated JSON against the existing devotional schema. Import its 321 regular entries as unpublished, unreviewed editable drafts, map its 24 bilingual topics to existing category IDs, preserve Arabic/headings/references/source metadata, use stable IDs and safe retry/deduplication, and make no Gemini or translation API requests.
- Keep the three structured work candidates outside this regular-entry import for separate review. Do not create empty public topic chips.
- Identify records specifically registered to Open Azkar. Only delete records proven unpublished and unmodified, after a complete backup of affected entries, revisions, source registry and related audit records. Remove only unused, unmodified Open Azkar topic records. Preserve modified, published, missing/unverifiable records, manually created records and unrelated topics.
- Replace the old Open Azkar admin import option. The authenticated read-only dry-run must report dataset validation, current source cleanup eligibility, conflicts and intended counts before an explicit cleanup/import approval. No production mutation is allowed before the report is reviewed and approved.
- Preserve the existing 11 categories, publication safeguards, published library and offline synchronization. Keep Devotionals Manager redesign, entry/topic reordering, PDF extraction and Ramadan dashboard in the backlog; none is part of this stage.

**Implementation status (25 December 2026):** Local dataset validation, dry-run reporting, protected/repeat-safe batch import, backup-first digest-bound Open Azkar cleanup, old UI/API retirement, and nonempty published-topic filtering are implemented. The supplied file audits as 321 unique valid drafts, 24 bilingual topics, 317 source references, four missing references, zero duplicate record IDs, zero exact Arabic duplicate groups and three separately retained structured works. Production inventory was not queried during this implementation; no cleanup or import has run. The protected website dry-run must be reviewed and explicitly approved before either production action.

**Production dry-run follow-up (25 December 2026):** The project owner reported a live read-only result of 290 eligible Open Azkar entries, zero blocked entries and zero eligible unused topics. The cleanup action was hidden for any client role other than exact `superadmin`, although admins could prepare and view the report. The panel now shows the cleanup action state to admins and explicitly disables it with a superadmin requirement when appropriate; API authorization remains unchanged. Topic classification now recognizes the legacy importer’s untouched topic shape (`source=open-azkar`, `sourceTopicOriginal`, `createdBy`, with no `updatedBy` or `topicRevision`) while requiring that no preserved entry references the topic. Edited/versioned topics and topics with unverifiable provenance remain preserved. The report now includes topic counts and preservation reasons; final deletion rechecks topic provenance and references transactionally. No production endpoint was called by this follow-up.

**Checkpoint/resume follow-up (25 December 2026):** Cleanup now stores backup and deletion cursors, performs at most 20 backup rows or 20 entry/topic/audit work units per request, verifies the protected backup before deletion and resumes the current server-side phase. The website drives subsequent requests and displays server checkpoint progress. Master draft import is also capped at 20 records per request and persists its next offset in a repeat-safe job. No timeout setting was increased. A local read-only attempt to inspect live Firestore checkpoint documents did not return, so actual production checkpoint state remains unknown; the admin dry-run now surfaces saved checkpoint state/progress for review. No production mutation was run.
