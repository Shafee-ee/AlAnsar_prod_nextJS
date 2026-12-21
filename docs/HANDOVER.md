# Al Ansar Weekly — Development handover

**As of:** 21 December 2026. This handover reports repository evidence, not a new release certification.

## Project architecture

- Next.js 15 App Router application, React client features and Tailwind/CSS tokens. Hosted public website routes and the mobile `/app` route tree share one repository; `.app-container` scopes much of the mobile design system.
- Firebase Auth, Firestore and Storage are accessed through server routes/admin helpers and existing client session providers. Q&A moderation, accounts and editorial operations use shared server authorization and audit/session-cutoff infrastructure. Do not bypass these with direct client writes.
- Android is a Capacitor hosted-WebView application using `capacitor.config.ts` and the checked-in `android/` project. Prayer timing, Qibla sensors, native push, local notifications and some appearance/system-bar behavior cross this boundary. No iOS project is present.
- Quran and devotional reading use local browser stores/IndexedDB with network synchronization. The isolated `/app/offline-poc` does not establish cold offline startup for the actual hosted `/app` shell.
- Source of truth for agreed additional scope is [SCOPE_CREEP.md](SCOPE_CREEP.md). The current consolidated state, individual SC acceptance matrix and active issues are in [REMAINING_WORK.md](REMAINING_WORK.md). Detailed operational steps are in [SC-002_ADMIN_GUIDE.md](SC-002_ADMIN_GUIDE.md) and [qna-workflow.md](qna-workflow.md).

## Current development and deployment state

- At the start of this reconciliation, branch `main` pointed to `a04313f` (`namaz timing container monotone`) and tracked `origin/main`. Recent history includes `b79192e` (Namaz timing container fix), `62facd9` (Qibla/themes), `56f733f` (Namaz art), `27fbb0a` (phase 1), `b117e7a` (design final), and `c472c08` (Azaan notification implementation). Full recent log remains in Git; no commit/push was made.
- `git status --short` at investigation start showed pending UI-013.5 work: modified `docs/REMAINING_WORK.md`, `AppLanguageContent.jsx`, `AppLanguageContext.jsx`, prayer card, adjustment-preference hook and `globals.css`; untracked design reference/previews, dev preview route and `src/middleware.js`. Treat these as existing shared-workspace changes. Do not reset, stage, commit or overwrite them.
- UI-013.5 is implemented and browser-verified locally but awaits manual user visual acceptance. It is not deployed. The preview URL is `http://127.0.0.1:3000/app/dev/prayer-card-preview`; run `npm run dev` in the repo if no dev server is active. The route is blocked by a production middleware redirect.
- The previous task built a Next production bundle to verify the route guard; this was not an APK build or deployment. No production deployment state was checked during this reconciliation.
- Playwright and Chromium are temporary and installed at `/tmp/ui0135-playwright`. They are not package dependencies. Their availability may disappear with temporary storage cleanup; reinstall only with authorization and without changing package manifests.

## Approved design references

- Prayer card: [docs/design-references/prayer-card-six-states.png](design-references/prayer-card-six-states.png).
- Rendered local approval previews: [docs/design-references/previews/UI-013.5/](design-references/previews/UI-013.5/), including six-state comparison and all 12 EN/KN × Light/Dark × 320/360/390 screenshots.
- Future visual work must begin with user-approved references stored under `docs/design-references/`, then local implementation and direct screenshot comparison. Verify English/Kannada, Light/Dark/System and 320/360/390px. Obtain manual approval before deployment.

## Important architectural and product decisions

- Preserve existing prayer calculations, location-specific effective timing/adjustments, countdown and midnight progress behavior. Celestial state illustrates the current period; it is not calculated astronomy.
- Preserve accepted Qibla sensor, bearing, reliability, alignment and haptic behavior. UI-014 visual redesign is deferred until approved; do not reinterpret the redesign as authorization to change performance.
- Appearance mode (`Light`, `Dark`, `System`) and color theme are separate preferences. Al Ansar Blue is the only exposed palette; future palettes require registration/approval. Continue migrating remaining app routes without recoloring semantic/category artwork or the six approved prayer states.
- Q&A search receipt/submission quota implementation exists locally; signed-in-only submission supersedes the older proposal state, but emulator-backed security/quota tests were skipped and must be run before release.
- Native prayer reminders are device-local, based on shared effective timings and currently schedule a replenished seven-day horizon. Do not confuse this with FCM push or claim physical delivery without device evidence.
- Existing subscription and any proposed ad-free membership are separate from free core utilities. No monetization implementation is authorized; benefits/pricing/payment/entitlement decisions require client approval.

## Active task and release blockers

Active task is manual visual acceptance of UI-013.5. The detailed open issues and all 321 per-criterion SC-001–SC-006 statuses are in [REMAINING_WORK.md](REMAINING_WORK.md). Highest release gates include: UI-013.5 manual approval; Android/iOS physical acceptance where supported; notification processor HTTP 503 and native push delivery; skipped Firebase emulator suites; offline actual `/app` cold-start; audio background/lock screen; Android status/system bars and final signed APK; production environment/secret/scheduler verification; and client decisions for rollover, Azaan licensing, additional languages, Qibla redesign, accounts/test-account cleanup and monetization.

## Development restrictions

- Follow repository [AGENTS.md](../AGENTS.md). Preserve pending work and inspect before editing.
- Never commit, push, merge, rebase, reset or stash without explicit authorization. Never deploy to Vercel, mutate production Firebase/Storage/Firestore, rotate secrets, change Cloud Scheduler, build/install an APK or publish content without explicit authorization.
- Do not install dependencies into the project without approval. Playwright/Chromium are currently temporary under `/tmp`.
- Keep locked scope intact. “Deferred” means sequencing/status, not removal from accepted scope, except exclusions expressly written in `SCOPE_CREEP.md`.
- Keep historical records; append dated evidence rather than rewriting earlier findings. Distinguish automated/local tests from production, physical-device and client acceptance.

## Recommended continuation point

1. Open the six-state comparison sheet and the 320/360/390 language/theme previews at the URL above; record user approval or requested corrections for UI-013.5. Do not deploy before approval.
2. Continue from the **Active task** and **Release blockers** sections of `docs/REMAINING_WORK.md`, not from superseded UI-013 through UI-013.4 design sections.
3. For any new task, consult its exact parent scope in `docs/SCOPE_CREEP.md`, inspect current source/tests, preserve the uncommitted workspace snapshot, and update the backlog with status, deployment evidence, verification boundary, dependencies and next action.
4. Prioritize isolated emulator tests and approved staging diagnostics before production work; prepare APK/device work only after explicit authorization.
