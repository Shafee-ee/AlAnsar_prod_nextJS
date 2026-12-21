# Al Ansar Weekly — Development handover

**As of:** 22 December 2026. This handover reports repository evidence, not a new release certification.

## Project architecture

- Next.js 15 App Router application, React client features and Tailwind/CSS tokens. Hosted public website routes and the mobile `/app` route tree share one repository; `.app-container` scopes much of the mobile design system.
- Firebase Auth, Firestore and Storage are accessed through server routes/admin helpers and existing client session providers. Q&A moderation, accounts and editorial operations use shared server authorization and audit/session-cutoff infrastructure. Do not bypass these with direct client writes.
- Android is a Capacitor hosted-WebView application using `capacitor.config.ts` and the checked-in `android/` project. Prayer timing, Qibla sensors, native push, local notifications and some appearance/system-bar behavior cross this boundary. No iOS project is present.
- Quran and devotional reading use local browser stores/IndexedDB with network synchronization. The isolated `/app/offline-poc` does not establish cold offline startup for the actual hosted `/app` shell.
- Source of truth for agreed additional scope is [SCOPE_CREEP.md](SCOPE_CREEP.md). The current consolidated state, individual SC acceptance matrix and active issues are in [REMAINING_WORK.md](REMAINING_WORK.md). Detailed operational steps are in [SC-002_ADMIN_GUIDE.md](SC-002_ADMIN_GUIDE.md) and [qna-workflow.md](qna-workflow.md).

## Current development and deployment state

- At the start of this reconciliation, branch `main` pointed to `a04313f` (`namaz timing container monotone`) and tracked `origin/main`. Recent history includes `b79192e` (Namaz timing container fix), `62facd9` (Qibla/themes), `56f733f` (Namaz art), `27fbb0a` (phase 1), `b117e7a` (design final), and `c472c08` (Azaan notification implementation). Full recent log remains in Git; no commit/push was made.
- `git status --short` at investigation start showed pending UI-013.5 work: modified `docs/REMAINING_WORK.md`, `AppLanguageContent.jsx`, `AppLanguageContext.jsx`, prayer card, adjustment-preference hook and `globals.css`; untracked design reference/previews, dev preview route and `src/middleware.js`. Treat these as existing shared-workspace changes. Do not reset, stage, commit or overwrite them.
- UI-013.5 was visually approved by the user on 21 December 2026 after local browser verification. It is accepted and not deployed. No further design refinement is required at this stage. The preview URL is `http://127.0.0.1:3000/app/dev/prayer-card-preview`; run `npm run dev` in the repo if no dev server is active. The route is blocked by a production middleware redirect.
- The previous task built a Next production bundle to verify the route guard; this was not an APK build or deployment. No deployment was performed. The existing Preview was inspected read-only for REL-003 on 21 December 2026; it is not production-release evidence, and its Firebase project isolation is unverified.
- Playwright and Chromium are temporary and installed at `/tmp/ui0135-playwright`. They are not package dependencies. Their availability may disappear with temporary storage cleanup; reinstall only with authorization and without changing package manifests.

## Approved design references

- Prayer card: [docs/design-references/prayer-card-six-states.png](design-references/prayer-card-six-states.png).
- Rendered local approval previews: [docs/design-references/previews/UI-013.5/](design-references/previews/UI-013.5/), including six-state comparison and all 12 EN/KN × Light/Dark × 320/360/390 screenshots.
- Future visual work must begin with user-approved references stored under `docs/design-references/`, then local implementation and direct screenshot comparison. Verify English/Kannada, Light/Dark/System and 320/360/390px. Any further visual changes must first be driven by client feedback and recorded in the consolidated backlog; obtain manual approval before implementation/deployment as applicable.

## Important architectural and product decisions

- Preserve existing prayer calculations, location-specific effective timing/adjustments, countdown and midnight progress behavior. Celestial state illustrates the current period; it is not calculated astronomy.
- Preserve accepted Qibla sensor, bearing, reliability, alignment and haptic behavior. UI-014 visual redesign is deferred until approved; do not reinterpret the redesign as authorization to change performance.
- Appearance mode (`Light`, `Dark`, `System`) and color theme are separate preferences. Al Ansar Blue is the only exposed palette; future palettes require registration/approval. Continue migrating remaining app routes without recoloring semantic/category artwork or the six approved prayer states.
- Q&A search receipt/submission quota implementation exists locally; signed-in-only submission supersedes the older proposal state, but emulator-backed security/quota tests were skipped and must be run before release.
- Native prayer reminders are device-local, based on shared effective timings and currently schedule a replenished seven-day horizon. Do not confuse this with FCM push or claim physical delivery without device evidence.
- Existing subscription and any proposed ad-free membership are separate from free core utilities. No monetization implementation is authorized; benefits/pricing/payment/entitlement decisions require client approval.
- **SC-003 client confirmation boundary:** Daily Routine, Salah completion/history, Qaza, habit tracking and schedules, and dependent personal statistics, streaks, XP and related integrations are deferred pending client confirmation. Preserve the original locked SC-003 and SC-005 requirements; do not implement those features until the client reconfirms. Tasbih remains an independently approved SC-003 feature and may proceed separately. Its standalone functional plan and acceptance criteria are in `REMAINING_WORK.md` under “Standalone Tasbih functional plan — SC003-TASBIH.” Tasbih linkage into Daily Routine remains deferred.
- Standalone Tasbih local implementation is complete and browser-verified at `/app/tasbih`; it is local-only and excludes reverse counting, Islamic Library/Daily Routine integration and cloud sync. The 48 English/Kannada × Light/Dark × 320/360/390 captures for counter, target sheet, saved counters and settings are in `docs/design-references/previews/SC-003-TASBIH/`. The two supplied visual reference screenshots were not present in the repository or accessible task context, so direct reference comparison remains outstanding. Await manual visual acceptance; do not deploy or rebuild the APK. Local preview: `http://127.0.0.1:3115/app/tasbih`.

## Current continuation point and release blockers

UI-013.5 visual acceptance is complete. BUG-007 is **Verified locally**: its website admin publication API fixture test passed 4/4; its previous production build passed. REL-011 is **Verified locally**: `backend-security.test.mjs` passed 8/8 and `account-access.test.mjs` passed 11/11 on fresh isolated demo-stage22 Auth/Firestore/Storage emulators, using loopback hosts and clean environments. Fixture corrections changed tests only; authorization policies and application source were unchanged. The latest `npm run build` on 22 December 2026 passed with Next.js 15.3.6, lint/type validation and 147 static pages. Next loaded `.env.local`; no values were exposed or independently verified. The build is not deployment, production configuration validation or an APK. Full readiness assessment and grouped acceptance criteria are in the **Release readiness assessment** section of `REMAINING_WORK.md`.

The current app can support a limited guided localhost UI walkthrough using deterministic previews and non-mutating screens. Do not exercise live API writes until runtime Firebase identity is confirmed non-production; `.env.local` was loaded for build but its values were not inspected. The hosted `/app` shell has not been proven to cold-start offline after force-stop; `/app/offline-poc` is only a narrow synthetic-data POC. Users can read content online and use locally cached Quran/prayer capabilities where available, but full offline launch and recovery cannot be promised. Local prayer reminders are device-local and currently replenish a seven-day horizon. In-app inbox/preferences exist, and registration lifecycle code is present, but queued server push delivery is not accepted. REL-003’s current Preview 503 is the intentional disabled processor gate; historical enabled processing remains undiagnosed and Preview Firebase isolation is unproven. Do not enable that processor or FCM there. REL-003, REL-008 and REL-012 need safe staging/environment prerequisites before push claims. No deployment or APK build was performed in this assessment.

## Development restrictions

- Follow repository [AGENTS.md](../AGENTS.md). Preserve pending work and inspect before editing.
- Never commit, push, merge, rebase, reset or stash without explicit authorization. Never deploy to Vercel, mutate production Firebase/Storage/Firestore, rotate secrets, change Cloud Scheduler, build/install an APK or publish content without explicit authorization.
- Do not install dependencies into the project without approval. Playwright/Chromium are currently temporary under `/tmp`.
- Keep locked scope intact. “Deferred” means sequencing/status, not removal from accepted scope, except exclusions expressly written in `SCOPE_CREEP.md`.
- Keep historical records; append dated evidence rather than rewriting earlier findings. Distinguish automated/local tests from production, physical-device and client acceptance.

## Recommended continuation point

1. Review the SC003-TASBIH local preview at `http://127.0.0.1:3115/app/tasbih` and the 48 captures under `docs/design-references/previews/SC-003-TASBIH/`. Direct reference matching and physical haptic/audio acceptance remain unverified. Stop for manual visual acceptance before deployment.
2. Do not start Salah tracking, Qaza records, habits, streaks, XP, personal statistics or dependent Daily Routine integrations until client scope reconfirmation. Keep original SC-003 and SC-005 requirements intact. Tasbih-to-routine linkage remains deferred with the routine.
3. Keep REL-003 / SC-007.04 blocked until its exact external prerequisites in `REMAINING_WORK.md` are met. Never run enabled processing in the current Preview or alter production scheduling/delivery.
4. Continue from the **Release blockers**, **Pending functional requirements**, and SC003-TASBIH planning sections of `docs/REMAINING_WORK.md`, not from superseded UI-013 through UI-013.4 design iterations.
5. Treat UI-013.5 as accepted. Do not refine it absent client feedback recorded in the consolidated backlog.
6. For any authorized task, consult its exact parent scope in `docs/SCOPE_CREEP.md`, inspect current source/tests, preserve the uncommitted workspace snapshot, and update the backlog with status, deployment evidence, verification boundary, dependencies and next action.
7. Prioritize isolated emulator tests and approved staging diagnostics before production work; prepare APK/device work only after explicit authorization.
