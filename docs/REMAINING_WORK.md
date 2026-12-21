# AlAnsarWeekly remaining work

## Application-wide design consolidation and homepage redesign — Stage 1 investigation

**Status:** Read-only investigation completed on 20 December 2026. This stage authorizes documentation only; no application source, dependency, build, APK, Git, deployment or production infrastructure changes were made.

### Repository instructions and scope

- No `AGENTS.md` file was found under the repository's parent directory. There are no repository-local agent instructions to apply.
- The approved mobile visual references are `/app/namaz` and `/app/qibla`. Preserve their current functionality and approved appearance while extracting reusable patterns. Any later visual change to these two screens needs explicit review against those baselines.
- Preserve existing business logic, Firebase/API contracts, published content, location and prayer preferences, and role-aware navigation during the design migration.

### Findings by area

#### Global styling and theme

- `src/app/globals.css` is the global stylesheet and imports Tailwind CSS. It defines base page colors, the 430px mobile container, app bottom-navigation geometry, safe-area clearance, a few responsive prayer rules, Arabic font-face, and isolated devotional-library variables. It also retains homepage-era masthead and blue-background rules (`.app-masthead`, `.app-home`, and `:has(.app-container)`), which encode the superseded decorative shell.
- `tailwind.config.js` only sets source scanning and an empty `theme.extend`; there is no existing Tailwind token palette or component plugin to preserve.
- There is no application-wide appearance context/provider. The root layout is `src/app/layout.js`; the hosted mobile app's provider/layout boundary is `src/app/app/layout.jsx` plus `src/app/app/AppLanguageContent.jsx`.
- The devotional library has a partial, separate theme in `globals.css` (`--library-*`, `.al-library-shell`) but `DevotionalLibrary.jsx` and both library route screens currently force `data-theme="light"`. This is duplicated/local styling, not complete Light/Dark/System support.
- Qibla defines its own CSS custom properties and transitions inside `src/app/app/features/qibla/QiblaCompassScreen.jsx`; the aligned state changes those colors locally. It has no shared appearance selection and should migrate by mapping its current approved colors/states to shared tokens, preserving alignment contrast and compass status colors.
- Many mobile components use literal Tailwind colors, arbitrary values, one-off borders/shadows/radii, and embedded styles. Examples include `AppShell.jsx`, `PrayerAndQiblaCard.jsx`, `HijriDatesCard.jsx`, `AppNavigation.jsx`, `NamazDashboardScreen.jsx`, `QiblaCompassScreen.jsx`, `MobileAuthUI.jsx`, article/digipaper cards and library screens. Repeated blue, neutral, border, surface and focus values are strong token candidates; feature-specific status colors and data visualization should stay semantic and explicit.

#### Mobile shell, route layouts, navigation and safe areas

- `src/app/app/AppLanguageContent.jsx` mounts shared location, prayer-adjustment initialization, prayer-reminder coordinator, native back handling, native push, audio, profile prompt, header and navigation. It is the natural integration point for one appearance provider, but provider ordering and initialization must avoid changing current startup/auth behavior.
- `src/app/app/AppShell.jsx` owns `AppHeader`, `AppHomeScreen` and generic feature placeholders. `AppHeader` is currently a 155px arch/geometry SVG masthead with a tagline and language selector. `AppHomeScreen` owns the homepage structure and current cards.
- `src/app/app/AppNavigation.jsx` implements role-aware bottom navigation and hides it on library/Quran routes and unsupported route groups. Existing route eligibility and role rules must remain unchanged. `src/app/globals.css` owns the fixed bar dimensions and bottom clearance; navigation styling is separately hardcoded in `AppNavigation.jsx`.
- The mobile route tree is under `src/app/app/**`; important route adapters include `page.jsx`, `namaz/page.jsx`, `qibla/page.jsx`, `library/page.jsx`, `quran/page.jsx`, articles, calendar and DigiPaper routes. Route-specific layouts also exist at `src/app/digipaper/layout.jsx` and `src/app/admin/layout.js` and should not be swept into a mobile-only pass without review.
- Safe-area support is split among global CSS (`env(safe-area-inset-bottom)` and app top inset), the mobile viewport (`viewportFit: "cover"` in `src/app/app/layout.jsx`), and feature-local inline Tailwind/CSS in Namaz, Qibla, DigiPaper, dialogs and library screens. Consolidation should centralize shared shell insets while retaining full-screen reader and sheet exceptions.

#### Appearance support

- Current behavior is effectively Light for the main mobile app. The library has unused local Dark variables; no persisted `light | dark | system` preference, system media listener, effective-theme resolution or app-level theme attribute was found.
- Recommended model: store the user preference (`light`, `dark`, `system`) through the existing mobile preference helpers in `src/app/app/mobilePreferences.js`; resolve `system` using `prefers-color-scheme`; publish both the preference and effective theme from a single `AppearanceProvider` under `src/app/app/`; set a stable `data-theme` on the mobile app root; and keep the selected preference separate from the effective theme.
- Introduce semantic CSS custom properties in `src/app/globals.css` for page/canvas, surface/elevated surface, primary/on-primary, text/muted text, border/divider, focus, selected, success/warning/error, overlay and navigation. Keep the approved Namaz Light palette as the initial Light mapping and define Dark mappings deliberately. Map existing library and Qibla variables to these shared semantics rather than maintaining parallel palettes.

#### Fonts and language

- `src/app/globals.css` registers `/fonts/NotoNaskhArabic[wght].ttf` as `Noto Naskh Arabic`; `.quran-arabic` uses it. Arabic text elsewhere inconsistently relies on `font-serif` or platform fallback.
- English and Kannada do not have a dedicated web font configured. `@theme inline` refers to Geist variables, but the root layout does not load Geist; `body` explicitly uses Arial/Helvetica. Kannada currently depends on the device/browser fallback, which should be reviewed on Android and supported browsers before selecting/bundling a Kannada font.
- The mobile `AppLanguageContext` currently supports English and Kannada only, persists through `mobilePreferences.js`, and sets document language. Arabic UI is not a third app-language option; Arabic content should receive explicit `lang="ar"`, `dir="rtl"` and the Arabic text token/font where rendered.
- Keep language and appearance independent. The compact selector requirement concerns the existing English/Kannada selector; no language expansion is implied by this stage.

#### Approved Namaz and Qibla visual patterns

- Namaz reference: `src/app/app/features/prayer/NamazDashboardScreen.jsx` has a compact blue header with safe-area padding, neutral page canvas, stacked white cards, thin dividers, restrained rounded corners, clear hierarchy, readable countdown, progress bar and explicit loading/error states. It includes location/settings actions and reminder affordances. Keep prayer math, timings, location selection, calculation settings, adjustments, reminder links and fallback states unchanged.
- Homepage prayer data currently comes from `src/app/app/features/prayer/PrayerAndQiblaCard.jsx`, which uses shared prayer timing/location logic and links its body to `/app/namaz`; it is a compact preview but still has ornament/hardcoded colors. The approved homepage next-prayer card should open `/app/namaz` and retain its timing source/adjustment semantics.
- Qibla reference: `src/app/app/features/qibla/QiblaCompassScreen.jsx`, `qiblaVisuals.js`, `qiblaAlignment.js`, `qiblaHaptics.js` and `qiblaLifecycle.js`. Qibla uses its own full-screen, minimal compass layout and aligned state. Keep sensor permissions, compass lifecycle, bearing, calibration/accuracy feedback, Kaaba marker, orientation and haptic state transitions unchanged. Extract stable color values only; do not redesign the compass as part of a broad token sweep.
- Reusable styling infrastructure is the global CSS safe-area/container/nav geometry, shared `MobileSelect`, publication carousel/card primitives in `features/PublicationCarousel.jsx` and `features/HomePublicationCard.jsx`, and feature interaction/data hooks. Duplicated styling includes literal semantic colors and repeated control/card recipes across screens. Obsolete homepage styling includes the decorative SVG masthead, tagline, geometry pattern, gradient canvas and ornament overlays; removal belongs to the homepage/shell implementation stage.

#### Native Android bars

- `capacitor.config.ts` configures the hosted Capacitor app and Firebase Authentication, but no StatusBar or NavigationBar appearance call or bar-color preference was found in application source. `android/app/src/main/res/values/styles.xml` supplies `AppTheme` and `AppTheme.NoActionBar` / launch themes, but contains no explicit coordinated light/dark system-bar icon policy. Native generated assets/config also exist under `android/app/src/main`.
- Native bars are therefore a separate integration dependency for theme parity. A later stage should inspect the installed Capacitor version/plugins and Android API behavior before choosing whether app-side plugin calls, native theme resources or both own status/navigation bar colors and icon contrast. Do not infer runtime behavior solely from the XML theme or change native configuration during CSS migration without device review.

#### Homepage content, fetching and lazy-loading

- Current homepage is `src/app/app/AppShell.jsx` composed with `PrayerAndQiblaCard.jsx`, `HijriDatesCard.jsx`, `features/articles/FeaturedCarousel.jsx`, `features/digipaper/LatestDigiPaperCard.jsx`, `features/PublicationCarousel.jsx`, `features/HomePublicationCard.jsx`, and `features/HijriDatesCard.jsx`. It currently places prayer preview before Hijri dates, then Q&A search/question of day, a generic Library link, Hadith/featured articles and DigiPaper cards.
- Prayer timings are sourced by the existing shared prayer timing engine and local cache (`features/prayer/prayerLogic.js`, `prayerTimingEngine.js`, `prayerSources.js`) and reused across the homepage and Namaz dashboard. Do not add a second fetch/calculation path for the countdown.
- `HijriDatesCard.jsx` uses `usePublicHijriDates` (`src/hooks/usePublicHijriDates.js`), refreshing on visibility and on a five-minute/next-rollover schedule. It must keep its city selection separate from the prayer location and preserve estimate/status labels.
- Question of the Day currently fetches `/api/question-of-day?lang=...` with `cache: "no-store"`, cancellation and retry state in `AppShell.jsx`. The search submits to `/app/qna?query=...`; preserve this route and query behavior while keeping search visible without scrolling on small English and Kannada screens.
- `FeaturedCarousel.jsx` uses `useArticles` (`features/articles/useArticles.js`) for published Hadith and featured articles. The hook retains existing response data during refresh/error, refreshes on focus and every minute while visible. `ArticleCover` renders actual published cover imagery. The homepage should use published imagery/thumbnails and retain empty, loading, retry/error and navigation behavior.
- `LatestDigiPaperCard.jsx` requests `/api/digipaper/latest` with `cache: "no-store"`, keeps previously loaded issues on failure, and refreshes when the app becomes visible. `PublicationCarousel.jsx` and `DigiPaperCover` render actual publication covers. Al Ansar Weekly and Moilanjee covers should use the existing publication APIs/components and actual published assets, not decorative placeholders.
- Direct library routes currently avoid the bottom nav. `DevotionalLibrary.jsx` invokes `useDevotionalLibrary()` on mount, which reads IndexedDB then may fetch the full active devotional snapshot/manifest; `/app/quran` mounts `useQuranReader()`, which loads the full Quran JSON into memory/IndexedDB. Homepage/library shortcuts must link directly to their intended content screens, and must not mount either dataset loader on the homepage or preload the complete devotional/Quran collection. The library has custom SVG category icons in `public/icons/library/` and the mapping in `features/devotionals/LibraryIcons.jsx`; Quran read-and-listen should remain a direct Quran content entry with its playback control.
- The requested homepage sequence is: (1) compact app name/language selector, (2) location/Hijri date, (3) next-prayer countdown/progress opening Namaz, (4) Keli Nodi search/Question of the Day, (5) Namaz/Qibla/Hijri/DigiPaper quick access, (6) Hadith with published imagery, (7) Latest Articles with actual thumbnails, (8) Al Ansar Weekly and Moilanjee covers, (9) compact Islamic Library grid using existing custom SVGs including Quran read-and-listen, (10) anchored bottom navigation. Existing bottom-nav route and role conditions remain authoritative.

### Shared design-system recommendation

Build one small design layer inside the existing Next/Tailwind/CSS architecture: semantic CSS custom properties in `src/app/globals.css`, resolved by one mobile `AppearanceProvider` integrated at `AppLanguageContent.jsx`, and thin reusable React primitives under `src/app/app/components/` for page headers, cards, buttons/icon buttons, dividers, bottom sheets, confirmation dialogs, and loading/empty/error states. Continue using Tailwind for layout and responsive composition, but route semantic colors, focus/selection, borders, surfaces, and elevation through those tokens. Do not add a second component framework, styling runtime, or competing theme system.

Treat the Namaz screen as the primary palette/spacing/control reference. Keep Qibla's own compact full-screen composition and its approved aligned state, mapping its color variables onto shared semantic tokens where the mapping is sound. Retain feature-specific geometry and status meaning. Use component primitives only where interaction semantics and visual treatment truly repeat; avoid forcing publication cards, the compass, readers and admin workflows into a single generic card pattern.

### Staged implementation plan

1. **Stage 0 — Baseline and inventory:** record current screenshots/interaction behavior for `/app`, `/app/namaz`, `/app/qibla`, library, Quran, sheets/dialogs, navigation and Android system bars at representative narrow sizes, languages and Light/Dark/System device settings. Capture existing network requests and route/data-loading boundaries. Do not alter approved benchmark behavior.
2. **Stage 1 — Shared tokens and appearance:** add the semantic token map, preference/effective-theme provider, persisted Light/Dark/System selection and browser system-change handling. Initially map Light tokens to the approved Namaz values and migrate only shell-level page/surface/text/divider/focus styles. Add explicit Arabic font/language utilities; assess Kannada glyph coverage before bundling any font. Verify all three appearance modes and first-render hydration behavior before continuing.
3. **Stage 2 — Shared mobile primitives:** implement and adopt consistent button/icon-button, card, divider, sheet, confirmation dialog, focus, loading/empty/error and safe-area primitives. Migrate location picker, mobile selects, prayer settings/reminders and notification controls as bounded pilot surfaces. Preserve keyboard/back handling and existing state/data operations.
4. **Stage 3 — Homepage structure:** replace the oversized masthead, tagline, geometric background and decorative overlays with a compact blue title/language header and neutral canvas. Reorder existing and new links/cards to the approved sequence. Keep Keli Nodi search visible above the fold at small widths in English and Kannada. Use the shared prayer engine for countdown/progress, existing API clients/hooks for published content and real publication/feature imagery. Ensure all shortcuts navigate directly and do not mount eager devotional/Quran dataset loaders.
5. **Stage 4 — Incremental mobile route migration:** migrate mobile route groups in reviewable slices (calendar, articles, Q&A/account, library/Quran/DigiPaper, then staff/admin-in-mobile) to shared tokens/primitives. Preserve route behavior, role visibility, offline/cached content, saved state, media playback, scroll position and existing content publication contracts. Keep desktop/admin surfaces out of scope unless separately approved.
6. **Stage 5 — Native integration and release verification:** align Android status/navigation bars with effective theme using the verified Capacitor/native mechanism; check contrast, edge-to-edge insets, splash-to-web transition and OS theme changes. Run targeted browser and native regression checks, then physical-device verification. Rebuild the APK only after the web/native changes are approved and the hosted-web delivery dependency is resolved.

### Additional outstanding work to track

- Redesign prayer reminder settings as compact rows with per-prayer sound-selection bottom sheets and working previews. Keep existing reminder preference/scheduling behavior. Resolve native scheduling reliability through the physical-device matrix already documented under **Namaz — Stage 6: Native Prayer Reminders and Short Azaan Sounds**.
- Source and approve short licensed Azaan recordings, with documented redistribution rights and religious-content approval, before enabling those options. Do not fabricate or substitute unlicensed recordings.
- Recover the Q&A review workflow for accidentally approved questions: provide a safe reject/return-to-pending path, preserve audit/history and assignment/publication invariants, and verify role authorization. Related completed lifecycle evidence and processor blocker remain in the existing SC-007 record below.
- Standardize navigation transitions, cached content behavior, scroll preservation, and loading/empty/error states across mobile routes without invalidating existing cache freshness, visibility refresh or retry policies.
- Complete the application-wide design migration using the shared system above.
- Perform physical-device verification for appearance/system bars, safe areas, navigation, reminders, Qibla, audio, and hosted content; rebuild/install the APK only after approved changes and required web release are available.

### Migration risks and dependencies

- **Approved visuals:** token extraction can subtly change Namaz/Qibla contrast, spacing, progress/status colors or alignment states. Use baseline comparisons and keep both screens protected from incidental redesign.
- **Theme propagation:** theme preference, effective system theme, SSR/hydration and local preference reads can cause flashes, mismatched bars or forced-Light subtrees. Resolve preference once, define deterministic initial rendering, and keep user preference distinct from effective theme.
- **Native bars and hosted app:** Capacitor loads the hosted `/app`; native system-bar work depends on actual plugin/runtime versions and an approved web release plus APK rebuild. Local web source alone cannot prove installed-device behavior.
- **Homepage viewport:** Kannada labels and accessibility text can increase card height. Validate the search is still visible above the fold on small devices with large text/display scaling and system insets.
- **Data and cache behavior:** Q&A, Hijri, article, DigiPaper and prayer sources have different refresh/cancellation/stale-data semantics. Reuse existing hooks and avoid adding duplicate fetches or changing publication visibility.
- **Dataset eagerness and memory:** a generic library link or shared wrapper must not mount `useDevotionalLibrary()` or `useQuranReader()` on the homepage. Keep category and Quran entry points direct and load content only after navigation.
- **Navigation and state:** route grouping, role-based nav, hidden-nav reader routes, browser history, Android back, portal sheets, scroll restoration, audio player and notification badge behavior can regress when shell components move.
- **Fonts/localization:** a new Kannada font may alter line wrapping and above-fold layout; a global Arabic font could unintentionally affect Latin/Kannada text. Scope fonts by language/script and verify bundled font licensing, file size and Android rendering.
- **Scope/dependencies:** this documentation stage does not choose new dependencies. The recommended design system needs no styling framework dependency; Android bar integration may require a compatible existing Capacitor plugin or native resource change after version inspection.

---

## Stage 2 — Shared Design System and Appearance Infrastructure

**Status:** Implemented locally on 20 December 2026; visual approval is pending. No new dependencies, deployment, production change, Git operation, full build or APK rebuild was performed.

### Design tokens and appearance architecture

- Added semantic mobile CSS variables in src/app/globals.css, scoped to .app-container so the public website keeps its existing styles. Token groups cover page/surfaces, brand and interactive colors, text, borders/dividers, focus/selection, success/warning/error, disabled states, overlays, navigation, typography, spacing, radii, shadows, motion and safe-area insets.
- Light retains the approved Namaz blue (#104B80), neutral page (#F2F5F7) and white surfaces. Dark uses a deep neutral page (#0D1B27), slate surfaces (#152736 / #1B3041), a deep blue header (#123D5C), light blue interaction colors (#83C5FF) and light neutral text. Qibla aligned/unaligned states have distinct shared semantic palettes in both modes.
- Added AppearanceProvider / useAppearance in src/app/app/AppearanceContext.jsx. It defaults to system, persists only to localStorage key alansar-app-appearance, follows prefers-color-scheme changes, and exposes both preference and resolved theme. No Firebase/account synchronization is used.
- The mobile app layout runs a small early bootstrap in src/app/app/layout.jsx to resolve the saved preference or system mode before the app surface paints. Its theme attribute affects only the mobile application container; src/app/layout.js uses suppressHydrationWarning on the root element for that pre-hydration attribute mutation. The website's visual CSS remains outside the mobile token scope.
- Homepage markup and content order were not changed. Its current blue canvas is explicitly preserved until the separate homepage redesign stage.
- The existing Kannada variable font was already present at public/fonts/NotoSansKannada-VariableFont_wdth,wght.ttf; it is registered and used for Kannada mobile interface text. The bundled Noto Naskh Arabic font remains available for explicit Arabic script/direction content. No font asset or dependency was added.
- Existing library CSS variables now alias the shared mobile tokens, and the library/category screens no longer force Light mode.

### Shared component inventory

- Added src/app/app/components/MobilePrimitives.jsx with compact screen headers, primary/secondary buttons, icon buttons, content surfaces, section headings, bottom sheets, confirmation dialogs and loading placeholders. Controls use 44px minimum touch targets and visible focus styling; sheets support Escape, focus trapping/restoration and the existing Android Back event.
- Existing MobileSettingsRows, MobileSelect, LocationPicker, and ConfirmationDialog remain in place where their established row, portal, focus, or workflow behavior already serves the same role; a duplicate generic settings-row primitive was removed.
- The Namaz timing surface and section heading now consume the shared surface/heading primitives. Existing layout and control geometry are retained.

### Pilot migration and changed files

- AGENTS.md — restored the requested repository working restrictions.
- src/app/globals.css — shared mobile tokens, Kannada font registration, reusable primitive styles, reduced-motion behavior and mobile page theme handling.
- src/app/app/AppearanceContext.jsx, src/app/app/mobilePreferences.js, src/app/app/layout.jsx, src/app/app/AppLanguageContent.jsx, src/app/layout.js — provider, persisted preference, early theme bootstrapping, mobile scope and hydration handling.
- src/app/app/components/MobilePrimitives.jsx — shared mobile component primitives.
- src/app/app/features/account/MobileProfileScreen.jsx and mobileAccountCopy.js — Light/Dark/System selection under existing Profile → Preferences.
- src/app/app/features/prayer/NamazDashboardScreen.jsx and PrayerAndQiblaCard.jsx — semantic color migration for dashboard/page surfaces and controls; timing calculations, source selection, offsets, countdown and reminder behavior remain unchanged.
- src/app/app/features/qibla/QiblaCompassScreen.jsx — component-local palette now references shared tokens; typography and safe-area spacing use the shared system. Compass sensor handling, alignment transitions, haptics and lifecycle logic were not changed.
- src/app/app/features/devotionals/DevotionalLibrary.jsx and src/app/app/library/category/[categoryId]/page.jsx — removed forced Light marker and connected library surface variables to the shared tokens.

### Verification

- Focused logic suites passed: tests/namaz-dashboard.test.mjs (4/4), tests/prayer-timing-engine.test.mjs (15/15), tests/prayer-adjustment-preferences.test.mjs (10/10) and tests/qibla-alignment.test.mjs (13/13).
- Browser verification used the actual local /app/namaz and /app/qibla routes at 320px and 390px in English and Kannada with Light and Dark preferences (16 route/viewport/language/theme combinations). The checks covered resolved theme/language, text/surface contrast, horizontal overflow, browser console errors and page exceptions. System mode was changed from Light to Dark at runtime; a missing preference resolved to System/Light without writing a forced preference. No failures were reported.
- Namaz adjustment controls were opened and dismissed without saving. Existing timing source requests returned successfully during route checks. No prayer preference or calculation behavior was edited.
- Screenshots for visual review (390px, English):
  - Namaz — Light: /tmp/alansar-stage2-namaz-light.png
  - Namaz — Dark: /tmp/alansar-stage2-namaz-dark.png
  - Qibla unaligned — Light: /tmp/alansar-stage2-qibla-unaligned-light.png
  - Qibla unaligned — Dark: /tmp/alansar-stage2-qibla-unaligned-dark.png
  - Qibla aligned palette — Light: /tmp/alansar-stage2-qibla-aligned-light.png
  - Qibla aligned palette — Dark: /tmp/alansar-stage2-qibla-aligned-dark.png
- The aligned-state screenshots applied the existing aligned CSS state to the rendered screen for visual inspection; they do not claim physical compass alignment verification. Browser runtime tests confirm existing Qibla alignment logic separately.
- Targeted ESLint invocation completed with no reported source errors, but the repository configuration ignored the mobile JSX paths because no matching configuration was supplied. A production build was not run.

### Native appearance limitation

- At Stage 2, no StatusBar/NavigationBar calls or explicit Android light/dark icon policy were present. Web content followed Light/Dark/System; the later UI-004 record below documents the Capacitor 8 SystemBars and inset correction. Physical Android system-bar verification remains outstanding.

### Remaining migration work and risks

- Shared appearance infrastructure is mounted above all mobile routes, but the pilot does not replace every existing literal style across the entire mobile route tree. Calendar, articles, Q&A/account, staff, DigiPaper, Quran and other settings surfaces still need incremental token migration; visual consistency on those unconverted screens is not yet claimed.
- Verify the appearance selector interaction in an authenticated Profile session; the route matrix exercised persisted preferences through local bootstrap, while the browser fixture did not sign into Profile.
- Migrate repeated controls to the new primitives where useful, while retaining established portal, focus, dialog and back behavior. Avoid forcing domain-specific readers or publication cards into generic surfaces.
- Review native Android system-bar integration and device behavior separately; no Android runtime appearance claim is made here.
- Capture remaining localized/device-scale states and physical-device screenshots after the route migration. Preserve the current Namaz and Qibla Light screenshots as visual approval baselines.

## SC-007 Batch D — Qibla compass redesign and intelligent startup
## SC-007 Batch D — Qibla compass redesign and intelligent startup

Implemented on 17 December 2026. No deployment, production-data change or Android rebuild was performed.

### SC-007.06 Qibla compass

- Preserved the existing Kaaba bearing, location preference, magnetic-declination correction, native compass plugin, browser sensor fallback, tilt checks and accuracy handling.
- Replaced the cluttered compass presentation with a larger responsive compass stage, inline Kaaba marker, directional indicator, minimal status panel and green aligned state. The existing decorative ornament was removed from this screen; no new image assets were added.
- Added a shared alignment state machine with a 15° approach threshold, stable 3° confirmation threshold, 500 ms stability requirement and 18° release hysteresis. It emits one medium approach pulse and one stronger confirmation pulse per alignment cycle, then permits retriggering only after deliberate movement away.
- English and Kannada compass copy remain supported through the existing language provider and appearance classes.

### SC-007.08 Intelligent startup

- Added a session-scoped fresh-launch overlay to the existing hosted Capacitor app layout. Ordinary route navigation and background resume do not show it again in the same WebView session. It now waits for the existing Firebase auth observer, language preference and saved-location preference initialization before dismissing automatically; app rendering remains non-blocking behind the overlay.
- Startup initialization remains non-blocking: existing language and saved-location providers initialize in the background, cached preferences are reused, and no network request or artificial timer delays app rendering.
- Added immediate Skip and pointer hold-to-pause controls. The branded content uses Qur’an 94:5 with the Saheeh International English translation and reference; the source was checked against Quran.com before inclusion. Kannada controls are localized, while an approved Kannada Quran translation remains a content-approval item rather than being invented here.

### Focused verification and remaining blockers

- Passed: `tests/qibla-alignment.test.mjs` (thresholds, stable confirmation, hysteresis and retriggering), `tests/startup-state.test.mjs`, `node --check` for the pure state modules, targeted ESLint for all Batch D source files, and source checks confirming the old ornament/alignment timer paths are gone.
- Physical-device verification remains required for real compass calibration/orientation, Android medium/heavy haptic intensity, sensor fluctuation behavior, permission denial, and cold-process startup. The existing Capacitor Android splash/native launch behavior was not changed or rebuilt, so the first native frame still needs device review.
- Before release, obtain client/religious-review approval for the Kannada Quran translation and confirm licensing/attribution policy for the selected English translation. SC-007.04 notification processor investigation remains isolated.

## SC-007 Q&A lifecycle acceptance record

Completed on 17 December 2026 against isolated Firebase Auth and Firestore emulators using the existing Playwright mobile workflow fixture. This record documents the result; the workflow and screenshot capture are not being repeated as part of this update.

### Verified workflow functionality

- A regular User submission persisted as `pending_review`.
- An Admin approved the question and assigned it to a Ustaad.
- The assigned Ustaad workflow accepted an answer submission and preserved assignment ownership.
- Admin review/edit/publication completed the release transaction and exposed the answer to the User's Submitted account, public Q&A read path and existing semantic search path.
- Persisted workflow history, audit records, publication identity, owner visibility, public release visibility, stale-assignment denial, duplicate-operation handling and role authorization checks passed.
- The mobile Admin workflow and Ustaad assignment route were exercised through Playwright browser contexts; final Admin, Ustaad and User screen captures were produced under `/tmp/alansar-qna-admin-published.png`, `/tmp/alansar-qna-ustaad-assignments.png` and `/tmp/alansar-qna-user-submitted.png`.

### Test-boundary distinctions

- The fixture used emulator-authenticated tokens and API-assisted setup/actions for portions of intake, role setup and workflow mutation. It was not a claim that every mutation was performed through independent browser UI controls.
- The run used a deterministic, test-only embedding fixture, including an intentional failed-embedding publication check. No Vertex embedding request or paid provider call was used.
- Email delivery was mocked by the existing loopback test mail server.
- Workflow mutations created the expected queued `notification_events` with correct recipient scopes and destinations. The notification processor was not run because its separate runtime investigation remains unresolved; therefore inbox materialization, unread counts and native push delivery are not verified by this acceptance record.

### Follow-up release gate

- Prioritize SC-007.04: deploy the already-reviewed diagnostic/runtime path through the approved staging route, inspect the sanitized processor 503 cause, and correct that runtime blocker without repeating completed secret, authentication or index configuration.
- After the processor is operational, rerun the existing workflow fixture's notification assertions for Admin review, Ustaad assignment, Admin answer review and User publication delivery. Do not repeat the full lifecycle investigation unless those focused delivery checks expose a workflow defect.
- Continue SC-007.10 native Google Sign-In configuration separately: approve/install the Capacitor 8-compatible Firebase Authentication plugin, configure staging Firebase/OAuth credentials and Android signing fingerprints, then perform physical-device account selection and profile-preservation verification.

## SC-007.04 notification processor investigation status

Reviewed again on 17 December 2026. Cloud Scheduler remains paused and no secret rotation, Firestore index operation, Q&A workflow rerun or production configuration change was performed.

- `notification-prod-logging` (`b1999d4`) is already included in the current `main` history; sanitized processor runtime and per-event failure logging are present.
- The latest diagnostic sequence is on `notification-fix`: `2206360` added the read-only diagnostic route, `cf8b3b0` restricted it to protected Preview access without the processor secret, and `8c86dfc` added pending/retry discovery and Firebase Messaging checks. This branch is not merged into the current worktree, and no deployment record or runtime output for it exists in the repository.
- Restored the diagnostic route locally at `src/app/api/internal/notifications/diagnostic/route.js`. It is read-only, Preview-gated, redacts credential-like values and never sends FCM or changes event state. Syntax and targeted ESLint checks pass.
- The actual production 503 cause is therefore not yet determinable from available evidence: the deployed diagnostic output or sanitized processor runtime log is required. The precise next action is an approved staging/Preview deployment of this reviewed diagnostic route, followed by one protected diagnostic request and inspection of its failing check. Keep Scheduler and processor execution paused until that result identifies and verifies the targeted runtime fix.
- After successful processor execution is verified, use the existing Q&A fixture's focused notification assertions for Admin review, Ustaad assignment, Admin answer review and User publication delivery. Do not repeat secret/index setup or the full Q&A lifecycle.

## SC-007 Batch C — Simplified authentication and intelligent question submission

Implemented on 17 December 2026. No production authentication configuration, deployment, production-data change, Android rebuild or broad regression suite was performed.

### SC-007.10 Simplified authentication

- Added a shared `googleSignIn` method to the existing Firebase Auth provider. Website sign-in uses Firebase Google popup authentication; the Android path is prepared for the native `FirebaseAuthentication.signInWithGoogle` bridge and exchanges its ID token through the existing Firebase Auth session.
- Existing email/password authentication is unchanged. Profile loading still uses the UID-keyed `/api/auth/profile` transaction: existing profiles, roles, activity and subscription-related fields are preserved; missing profiles are provisioned as regular active users from Firebase name/email claims.
- Added English/Kannada Google sign-in controls and cancellation, invalid-credential, provider-conflict and unavailable-native-configuration handling.
- Native Android Google account selection is not production-ready in this workspace because the Capacitor Firebase Authentication plugin is not installed and no approved Android/Firebase credentials are present.
- Required approval/configuration before native verification: enable Google in Firebase Console Authentication → Sign-in method; register the Android package `com.alansarweekly.app`; add the release/debug SHA-1 and SHA-256 fingerprints; obtain the generated Android OAuth client/`google-services.json`; configure the Capacitor Firebase Authentication plugin and verify its callback; add approved authorized domains and any web OAuth client settings. Do not apply these changes to production without approval.

### SC-007.12 Intelligent question submission

- Reused `/api/qa-search` without changing its similarity thresholds, ranking or chatbot behavior. The existing submission form now checks for suggestions immediately before final submission.
- Up to three published suggestions are displayed with links that open in a separate tab, preserving the original form draft. Users can choose **Submit Anyway**; no-match and search-failure paths submit normally.
- Draft fields are retained in session storage across sign-in navigation and restored when the form returns. Signed-in users have a tracking link; guests retain anonymous submission and receive a sign-in/tracking option.
- The submission API validates and stores up to three published `qna_items` IDs in `suggestedQnaIds` for admin review. No paid access or mandatory authentication was introduced.

### Focused verification and consolidated concerns

- Passed: `node --check` for the changed submission API; targeted ESLint with no errors. Existing warnings include ignored JSX paths and pre-existing website image optimization warnings. Prettier reports style differences in legacy files touched by this batch; no broad formatting rewrite was performed.
- No native Google account selection can be verified until the approved plugin, OAuth credentials, signing fingerprints and Firebase Console provider configuration exist. Account-linking policy remains a product/security decision; provider conflicts currently fail safely without changing the existing account.
- Record for consolidated verification: QOD public reads perform a persisted selection read plus eligibility validation and first-selection candidate work; measure this against production traffic before adding caching or changing the 90-day history. Accounts Management currently paginates after reading the user-profile collection; measure profile volume and consider cursor/index optimization before high-scale rollout.

## SC-007 Batch B — Question of the Day and mobile Accounts Management

Implemented on 17 December 2026. SC-007.04 notification processor investigation was intentionally left isolated.

### Question of the Day

- Added the shared `/api/question-of-day` endpoint and persistent `question_of_day/{YYYY-MM-DD}` selections.
- Automatic selection uses the `Asia/Kolkata` calendar date, published/public Q&A only, deterministic selection and a rolling 90-day history. Firestore transactions make first selection and concurrent overrides safe without a new Cloud Scheduler job.
- Website and mobile app now read the same selection and localize English/Kannada content with fallback handling.
- Added admin controls under the existing Q&A Manager for a selected date, manual published-Q&A override, future scheduling and return to automatic selection.

### Mobile Accounts Management

- Added superadmin-only Accounts Management at `/app/staff/accounts`, linked from the existing mobile staff dashboard.
- Added a paginated/searchable account read mode to the existing `/api/workflow` route. Role changes continue through `manageAccountAccess`, preserving authorization, audit and session-revocation behavior.
- The UI displays UID/email/name, role and status, protects superadmin rows, requires confirmation before role changes and supports English/Kannada.
- Advanced administration remains website-only; no duplicate backend was introduced.

### Verification and remaining blockers

- Passed: `tests/question-of-day.test.mjs` (3 focused tests), `node --check` for new QOD modules/routes and the workflow route, and targeted ESLint with no errors.
- Targeted ESLint reported only existing website `<img>` optimization warnings. `git diff --check` reports CRLF trailing-whitespace warnings on added lines in existing CRLF files; no line-ending normalization was performed.
- No deployment, production-data change, Android rebuild, broad regression suite or notification processor change was performed.
- Remaining blockers: production/staging verification of the new Firestore collections and admin flows, focused browser/device acceptance, and the separate SC-007.04 processor HTTP 503 investigation.

## SC-007 Batch A — Education classification and notification navigation

Implemented on 17 December 2026. This targeted batch did not rebuild the APK, deploy, modify production data, run broad regression suites or alter unrelated existing worktree changes.

- Corrected the earlier category assumption: Android does not support `education` as an `android:appCategory` value, so the invalid manifest attribute was removed. **Education** remains the intended Google Play Store category and must be set in Play Console metadata. Existing manifest attributes and uncommitted launcher/icon changes were preserved.
- Removed the redundant authenticated mobile header notification bell and its import from `src/app/app/AppShell.jsx`.
- Retained the existing bottom Alerts navigation item, unread badge, notification routes, inbox APIs and count refresh behavior. The header language selector remains independently positioned at the top right.
- Targeted verification: manifest attribute inspection, affected-source reference checks and `git diff --check` passed. XML parser tooling was unavailable; no APK build or broad regression suite was run.

Remaining release blockers are the existing signed-APK/device certification and store metadata/disclosure decisions. Native notification processor HTTP 503 investigation and delivery verification remain outstanding and were not changed by this batch.

## Phase 1 · Hijri calendar management

### Confirmed requirements

- Advance daily and roll over automatically across all 12 Hijri months. A local authority's confirmed sighting on day 29 ends the month at the configured boundary. Otherwise the month completes day 30.
- Admins and superadmins can confirm a sighting. The normal workflow needs at most one confirmation per authority per month.
- The website and mobile app share one authoritative calendar. Cities may share a calendar when they follow the same authority. Preserve the approved homepage design.
- Day-29 reminders are due at 9 AM in the authority's local timezone and 30 minutes before Maghrib in its designated reference city. A confirmed sighting records an immediate event for other admins and superadmins.

### Progress

- The initial repository investigation found sample dates on the mobile homepage and published artwork on the web calendar. The artwork archive has a 31-day gap and is unsuitable as authoritative history.
- Stage 1.2 complete. The core resolver and fixture tests cover civil-date progression, configurable boundaries, regional isolation, sighting validation, provenance and reminder keys. The resolver has no persistence or delivery side effects.
- Stage 1.3 was unstarted at the beginning of this session. The admin workflow is implemented and uses the Stage 1.2 resolver. Admins and superadmins can confirm sightings during day 29 and view history. Superadmins can configure authorities and city mappings and withdraw a historical confirmation with a recorded reason.
- Admin → Calendar now shows Moon Sighting, Calendar Issues and Namaz Timetables. The Moon Sighting tab displays setup-required states for missing authority configuration, city mappings and rollover coverage. Calendar Issues retains the existing upload and management tools.
- The mobile-first admin interface separates setup from routine sighting decisions. Setup uses searchable city and timezone selectors with a city-based suggestion. Initial setup generates the authority ID and audit reason and saves the first mapping atomically. Maghrib rollover accepts a verified CSV schedule. The month selector uses the client’s published names with numeric values, including Jumadil Akhir as month 6.
- Stage 1.4 connects the website calendar and mobile homepage to the server-side resolver. The Mangaluru mapping was configured through the admin dashboard. Stage 1.5 implements notification event scheduling and recording. Shared notification delivery remains for later stages.

### Stage 1.3 data schema

| Firestore path                                          | Data                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hijri_calendars/{calendarId}`                          | Authority ID/name, IANA timezone, rollover policy, optional `maghribReferenceCityId`, verified anchor with numeric Hijri year and month and Gregorian day-1 civil date, verification provenance, and revision. Fixed rollover uses a verified local time. Date-specific rollover uses verified UTC instants keyed by civil date with a boundary source reference. |
| `hijri_calendars/{calendarId}/sightings/{hijriYear-MM}` | One active confirmation per month. Store the numeric Hijri year and month, the civil date on which Hijri day 29 begins, confirmation timestamp, and confirming administrator UID. Store confirmation time as epoch milliseconds. The adapter supplies the parent calendar ID to the resolver. An absent confirmation lets day 30 run.                             |
| `hijri_calendars/{calendarId}/history/{eventId}`        | Append-only audit entries for confirmations, corrections, city mapping changes, and calendar policy or anchor revisions, including actor, timestamp, reason, and old/new values. The admin API writes active state and history in one transaction. Confirmation events use the stable month-scoped event ID as the audit document ID.                             |
| `hijri_city_calendars/{cityId}`                         | Stable app location ID, city name, calendar ID and mapping revision. Multiple cities can point to one authority. Removing a mapping preserves its revision and history.                                                                                                                                                                                           |

Firestore rules deny all direct client access to these collections. The admin API uses the centralized authorization helper. Revisions and transactional creates prevent competing confirmations from overwriting one another. A correction withdraws the active confirmation and preserves the original audit record. The API rejects changes that would invalidate a later recorded sighting.

### Resolver behavior

A civil date names the local date on which that day's rollover starts. For evening rollover, an authority's daylight date label may need conversion to the prior evening's civil date. The engine computes day offsets using Gregorian date labels in the chosen timezone and skips elapsed months from the anchor. It needs no daily writes, scheduled jobs, or external Hijri calendar API. Its output includes the next rollover instant, the date's status, and the month-start source. Verified or sighting-based day 1 is confirmed. Later dates and automatic starts are derived.

Fixed local times use the earlier instance of a repeated clock time and shift a skipped clock time forward by the DST gap. A supplied policy receives a synchronous, trusted date-to-boundary function for variable times such as sunset. Missing or invalid boundaries raise an error. Whole skipped civil dates from historical timezone changes are outside the supported policy. The normal confirmation window runs from the start of Hijri day 29 through its ending boundary, inclusive. After the window closes, only the reason-required withdrawal of an existing confirmation is available. Recording a late sighting remains pending client policy.

The stable month ID is `calendarId:hijriYear-MM`. The resolver exposes the current month's day-29 confirmation window and confirmation timing. A confirmed new month carries the prior month's `:confirmed` key so a confirmation at the boundary retains its identity.

### Mobile admin dashboard

Stage 3.1 implements the routine workflow with the shared Hijri manager, moon-sighting card, confirmation dialog and authenticated API. See [Stage 3.1](#stage-31-mobile-staff-dashboard-and-moon-sighting) for the mobile scope and verification.

### Stage 1.3 changed files

- `docs/REMAINING_WORK.md` records implementation progress, verification and pending client decisions.
- `src/app/admin/calendar/page.jsx` and `src/app/admin/layout.js` provide the responsive Calendar tabs and compact Calendar navigation.
- `src/components/HijriCalendarAdmin.jsx` and `src/components/hijri-admin/` provide the reusable manager, setup form, Moon Sighting card and confirmation dialog.
- `src/app/api/admin/hijri-calendars/route.js` and `src/lib/hijriCalendarAdmin.js` provide role-checked reads, transactional configuration and confirmation, and audit history.
- `firestore.rules` explicitly protects calendar configuration, sightings, history and city mappings.
- `tests/hijri-calendar-admin.test.mjs`, `tests/hijri-calendar-admin.browser.mjs` and `tests/fixtures/hijri-calendar-admin.mjs` cover the service, route authorization and admin browser workflows.

### Stage 1.3 verification

- Automated regression tests passed with 23 passing and one deployment-only Namaz test skipped. Run with `node --test --test-isolation=none tests/hijri-calendar*.test.mjs tests/namaz*.test.mjs`. The isolated in-memory Firestore fixture includes route tests through centralized authorization with fixture Firebase tokens.
- Four Playwright Chromium scenarios passed against a localhost production build compiled with `NEXT_PUBLIC_FIREBASE_API_KEY=fixture-key`. The desktop test covers the existing Calendar tabs and HTTP 401 for an unauthenticated request. Touch-enabled tests at 360px, 390px and 430px cover searchable selectors, timezone suggestion and override, all 12 month values, date previews, confirmation and correction dialogs, and 44px touch targets without horizontal overflow. Firebase-facing requests use isolated fixture data and external-origin requests are blocked. Use `PLAYWRIGHT_MODULE` to point to an existing Playwright installation and `HIJRI_TEST_URL` to override the default localhost URL.
- Targeted ESLint passed, including JSX, and the Next.js production build passed with isolated demo Firebase settings.
- A local Firestore emulator run with the `demo-stage13` project passed concurrent setup and confirmation, history and correction checks. It denied all 24 tested direct reads and writes across anonymous users, signed-in users and clients with an admin claim. Production Firestore received no changes.

### Stage 1.4 public calendar

- `GET /api/calendar/hijri` returns `asOf` and a `cities` array for mapped authorities and the app's preset cities. The optional `cityId` adds a selected GeoNames city using the existing place lookup. Each city has `id`, `name`, `source` and `date`. A resolved date contains `hijriYear`, `hijriMonth`, `hijriDay` and `nextRolloverAt`. Timestamps are UTC epoch milliseconds.
- The API reads mappings, authority policies and active sightings in a read-only Firestore transaction on every request. A mapped city's `source` is `authority`. An unavailable authority gives `date: null`, and a failed mapping read returns HTTP 503. A newly added mapping takes priority on the next refresh, including when a prior estimate is cached. Administrative reminders and confirmations use the configured-authority resolver exclusively.
- For cities without a mapping, the API sends the city's local Gregorian date to Aladhan's `gToH` endpoint and rolls the estimate over at local midnight. Aladhan supports `HJCoSA`, `UAQ`, `DIYANET` and the deprecated `MATHEMATICAL` method. The app uses `UAQ` because Aladhan documents it as a civil calendar with coverage through November 2077. A valid estimate has `source: "estimated"` and `method: "UAQ"`. If conversion fails, both `source` and `date` are null. [Aladhan methods](https://api.aladhan.com/v1/islamicCalendar/methods)
- The public API response uses `no-store`. Each warm server process shares conversion requests for the same Gregorian date, caches valid results for 24 hours and retries failed conversions after 30 seconds. Both public views refresh at rollover and periodically while visible. The website and the four-column mobile widget label estimates in English and Kannada and explain that dates may vary with local moon sightings.
- A read-only check against the configured Mangaluru authority returned 24 Jumadil Akhir 1448 on 4 December 2026. With no confirmed sighting in that month, it returned day 29 on 9 December, day 30 on 10 December and 1 Rajab on 11 December. Fixture tests cover an earlier start following confirmation and the effect of a subsequent withdrawal.
- Read-only checks using live Firestore and Aladhan returned authority data for Mangaluru and estimates for Bengaluru, Delhi and Dubai. Bengaluru and Delhi advanced at 18:30 UTC on 4 December 2026. Dubai advanced at 20:00 UTC. Automated fixtures cover cache reuse, invalid and failed conversions, and transition from estimate to authority, including a temporary authority read failure.
- The production build passed. Chromium verified both languages, the four-column mobile layout at 360 px, and the source label changing when an authority takes over. The regression suite passed 29 tests with one deployment-only Namaz test skipped. Targeted lint reported two existing warnings about calendar artwork image elements.

### Stage 1.5 notification triggers

- The scheduler reads configured authorities and their active sightings. Public Aladhan Hijri estimates have no role in scheduling. Day 28 has no reminder.
- The first local 9 AM within Hijri day 29 determines the morning time and daylight date. For evening rollovers, that is typically the civil date after the opening boundary. The Maghrib lookup uses the reference city's local date at that morning instant. Its source priority is published year-specific manual timetable, published recurring manual timetable, official regional provider and Aladhan prayer timings. The pre-Maghrib instant must fall within the day-29 window.
- In Calendar setup, a superadmin can designate one mapped Maghrib reference city per authority. To remap that city, first change or clear its designation. Existing authorities can continue resolving dates and recording confirmations without a reference city. Their 9 AM reminder remains available, and the scheduler reports the missing designation for the pre-Maghrib reminder.
- Call `POST /api/internal/hijri-reminders` from a trusted scheduler with `Authorization: Bearer <HIJRI_REMINDER_SECRET>`. The endpoint is disabled until that server environment variable is set. It returns created event IDs and per-authority failures. A partial failure returns HTTP 503 and can be retried. Morning events stay eligible until day 29 closes. Pre-Maghrib events stay eligible from their due time until Maghrib or the closing boundary, whichever comes first. Invoke the endpoint at least once per minute if events should be recorded within a minute of their due times. Scheduling infrastructure remains to be configured when this stage is deployed.
- The server-only `notification_events/{eventId}` collection stores versioned events with a type, subject, role-based audience, actor UID, schedule and expiry timestamps, payload and status. The month ID uses the suffixes `:day-29-morning`, `:day-29-before-maghrib` and `:confirmed`. Reminder transactions check for existing events before creating them. Confirmation writes the sighting, audit and immediate event together and cancels pending reminder events. The audience excludes the confirming UID. The envelope can also represent Q&A events.
- The fixture regression suite passed 45 tests. It skipped the emulator-only rules check and the deployment-only Namaz check. All eight Stage 1.5 tests passed on the loopback `demo-stage15` Firestore emulator, including concurrent reminders, confirmation rollback and notification event rules. Four Chromium admin scenarios and targeted ESLint passed. The live Mangaluru calendar was left unchanged.
- FCM, mobile notification permissions, email, and the mobile admin dashboard are later phases.

### Outstanding client clarifications

- Verify the production anchor with each authority. Confirm whether its Gregorian date describes the opening evening or the following daylight date.
- Confirm the authority mappings for Bengaluru, Delhi, and Dubai and the timezone and rollover policy for each. For sunset, confirm the reference location and boundary source.
- Agree how to handle announcements that arrive after the configured boundary and whether corrections should trigger notifications.

### Stage 1.6 Ramadan Fajr and Islamic occasions

- Published recurring and year-specific Namaz timetables may include `ramadanFajr`. In the Namaz import form, select no adjustment, mark the source as already accounting for Ramadan (`{ mode: "included" }`), or enter a separate Adhan offset (`{ mode: "adhan-offset", offsetMinutes: -3 }`). The signed offset accepts nonzero whole minutes from −120 to +120. The rule belongs to the selected timetable. A source marked as already accounting for Ramadan uses the published value directly, including when it takes priority over a recurring timetable with an offset.
- Each manual timetable response resolves Ramadan at the published Fajr instant using the timetable's timezone and the selected city's authority, policy and sightings. Tomorrow's Fajr uses tomorrow's timetable request, so it can enter or leave Ramadan while the current evening is still on a different Hijri date. A mapped city's authoritative date can be determined by a sighting or by automatic 30-day completion. A city without a usable authority, including a GPS-only location without a city mapping, receives the published timetable. Official regional and Aladhan timings use their existing paths.
- The manual prayer API retains the published value in `timings.Fajr` and returns a separate `adhanTimings.Fajr` object when a configured rule applies. Its fields are `date`, local `time`, Unix milliseconds `at` and `offsetMinutes`. The local date may differ from the prayer date if the offset crosses midnight. The homepage display and countdown use the published time pending client review. The Mangaluru source instruction calls for Subhi Adhan three minutes earlier during Ramadan. The production timetable received no rule or data update.
- The recurring registry contains Islamic New Year, Ashura, Ramadan Mubarak, the Day of Arafah, Eid al-Fitr and Eid al-Adha. Each entry has a stable ID, a numeric Hijri month and day, and draft English and Kannada titles and messages. All occasions default to disabled for each authority.
- The existing Hijri calendar admin API returns the registry and each authority's settings. A superadmin can post `action: "configure-occasion"` with `calendarId`, `revision`, `occasionId`, `reason` and a complete `settings` object for that occasion. Enabling requires `enabled: true`, an `approvalReference` for the bilingual content and schedule, and either `schedule: { kind: "rollover" }` or `schedule: { kind: "local-time", time: "09:00" }`. Optional `content.en` and `content.kn` each contain a `title` and `message`. The approved copy is saved with the configuration and changes are audited. Set `enabled: false` to disable an occasion.
- The trusted `POST /api/internal/hijri-occasions` endpoint uses its own `HIJRI_OCCASION_SECRET` bearer token. It reads configured authorities and checks due events up to the closing Hijri boundary. A local-time schedule uses the first matching clock time within that Hijri date. Events use the shared server-only `notification_events` envelope, a public-calendar audience scoped to the authority, and IDs of the form `hijri-occasion:<authority>:<hijriYear>:<occasion>`. Transactional creates deduplicate concurrent runs across mapped cities. This endpoint is separate from the administrative reminder endpoint.
- The Day of Arafah is pending policy clarification. A local authority's 9 Dhul Hijjah may fall on a different date from the observance in Saudi Arabia. Enabling the local event additionally requires an explicit `datePolicy: "local-9-dhul-hijjah"` approval. If the client chooses Saudi Arabia's observance instead, it will require its own verified source and scheduling policy.
- The automated regression suite passed 59 tests with two skips for the Stage 1.5 emulator-only rules check and the deployment-only Namaz check. All six Stage 1.6 cases passed on the isolated `demo-stage16` Firestore emulator. Targeted ESLint and a production build with demo credentials passed.

### Final Phase 1 status

- Implemented authoritative calendar resolution, admin confirmation and corrections, public calendar integration, administrative notification triggers, Ramadan-aware manual timetables and disabled-by-default occasion triggers.
- Pending client decisions include approval to configure the Mangaluru Subhi Adhan offset, how to present published Fajr and Adhan times, approval of bilingual occasion content and schedules, and the Day of Arafah policy.
- Production scheduler configuration and shared delivery remain pending. FCM, mobile notification permissions, email delivery and the mobile admin dashboard belong to later phases.

### SC-001 Stage 2 · Shared Calendar Range Resolver

- Implemented the isolated `src/lib/hijriCalendarRange.js` helper and `tests/hijri-calendar-range.test.mjs`. The helper uses `resolveHijriDate()` as the authoritative point resolver and does not modify the existing resolver, Firestore adapter, rollover policies or application surfaces.
- `resolveCalendarRange({ source, mode, year, month, asOf, today, boundaryForDate, maxFutureMonths })` supports `gregorian` and `hijri` modes through one canonical day model. The response includes normalized `days`, seven-column `weeks`, current date, selected period, source metadata, rollover timestamps and `knowledgeCutoff`.
- Authority ranges use the supplied calendar snapshot and sightings. Sightings with `confirmedAt` after `asOf` are excluded from future projections, so the resolved date and the instant at which confirmation information is known remain distinct. The default future navigation limit is 12 months and is configurable per call.
- Each day separates `temporalStatus` (`historical`, `current`, `upcoming`), confirmation status, provenance and the derived classification (`historical`, `confirmed`, `provisional` or `estimated`). A confirmed month beginning does not imply that its final length is confirmed; the response also exposes `month.lengthStatus`.
- Gregorian ranges return unavailable cells for dates before the verified anchor and reject ranges entirely before the anchor with `BEFORE_VERIFIED_ANCHOR`. Hijri ranges before the anchor are rejected. Existing fixed and supplied timezone boundaries, DST behavior and rollover semantics remain in force.
- Confirmed sightings produce 29-day ranges; absent or not-yet-known sightings produce 30-day projections. Range generation recalculates from the supplied snapshot and does not persist or manually edit dates. Estimated sources require an injected `resolveDate` function, preserve UAQ provenance, perform no network requests, and cache each requested civil date within the range operation.
- Verification passed: 7 focused range tests, all six existing `tests/hijri-calendar*.test.mjs` files, and targeted ESLint with zero errors or warnings.
- Limitations: estimated Hijri-month lookup uses a bounded ±14-day search around an arithmetic approximation and the injected date resolver; a future API integration should supply a batched/cached provider if its external service cannot tolerate the bounded lookup. No API, homepage link, dedicated calendar page, UI, or external estimate integration was implemented in this stage.
- Next SC-001 stage: add the approved mobile API/page integration using a consistent authority snapshot, city context and the range response. Keep administration, website calendar behavior, late-confirmation policy and correction policy unchanged.

### SC-001 Stage 3 · Public Calendar Range API

- Added read-only `GET /api/calendar/hijri/range` without changing `GET /api/calendar/hijri` or its current response contract. The route accepts `cityId`, `mode` (`gregorian` or `hijri`), `year` and `month`, validates bounded numeric periods, returns `Cache-Control: no-store`, and delegates all calendar semantics to `resolveCalendarRange()`.
- Mapped cities are resolved from `hijri_city_calendars/{cityId}` and the authority configuration plus `sightings` subcollection are read in the same read-only Firestore transaction. The response carries the selected city context, authority revision, canonical day cells, seven-column weeks, current date, rollover instants, confirmation/provisional/historical status, and `knowledgeCutoff`. No history or write paths are read.
- Unmapped preset or GeoNames cities reuse the existing manual/place timezone data and Aladhan UAQ converter. Estimated ranges use a bounded 24-hour, 64-entry month-result cache in addition to the existing per-Gregorian-date Aladhan cache, so repeated month navigation does not repeat conversion requests. Cache keys include city, timezone, mode, requested period, local as-of/today dates and converter identity; authority ranges are never range-cached, so new sightings are visible on the next request.
- Errors return structured `{ error, code }` responses: invalid city/mode/period/input/limit/provider requests are 400, missing cities are 404, historical-anchor and future-limit violations are 422, and missing authority configuration, invalid boundaries or unavailable estimation providers are 503. The endpoint does not modify saved location preferences.
- Verification passed: 4 focused API tests, the 7 Stage 2 range tests, all six existing Hijri test files, with 47 passing and one environment-dependent Firestore rules test skipped in the combined 48-test run. Targeted ESLint passed with zero errors and warnings.
- The Stage 3 range tests exposed and corrected an estimated-Hijri normalization/distance defect in the shared range layer; the authoritative `resolveHijriDate()` resolver was not changed. The estimated provider still relies on the existing bounded lookup and external UAQ date conversion rather than a batch Aladhan month endpoint.
- Pending: mobile API client/hook, dedicated calendar page, homepage city links, Gregorian/Hijri UI, and mobile loading/error presentation. These are intentionally deferred to the next SC-001 stage.

### SC-001 Stage 4 · Client Calendar Data Hook

- Added `useHijriCalendarRange({ cityId, mode, year, month, refreshOnFocus })` in `src/hooks/useHijriCalendarRange.js`. It requests only the public range endpoint and exposes `data`, `current`, `loading`, `refreshing`, `error`, `retry` and `refresh`. The hook accepts an independent calendar city ID and never reads or writes the saved prayer location or `LocationContext` selection.
- Requests are keyed by city, mode, year and month. Changing the selection aborts the obsolete `fetch`, and response guards prevent late results from replacing a newer selection. Same-period refreshes retain the existing range while setting `refreshing`; initial loads use `loading`. Retry and refresh calls are deduplicated while a request is in flight.
- Visibility changes, window focus and the server-provided `current.nextRolloverAt` trigger refreshes using the existing five-minute/rollover conventions. Background refreshes preserve the selected period and use the API as the sole source of Hijri calculations. Structured API codes and HTTP statuses are retained for unsupported historical periods, future limits, unavailable estimates and network failures.
- Initial uncached UAQ estimate measurement remains unchanged from the Stage 3 provider: the fixture's Hijri-mode month request made 45 unique Aladhan `gToH` conversions (one current-date lookup, a bounded search around the estimated month start, and 30 month cells). A Gregorian 31-day range requires 31 unique conversions. Subsequent equivalent requests reuse the existing provider/range caches. No provider integration was modified.
- Verification passed: 3 focused hook contract tests, 4 Stage 3 API tests, all Stage 2 range tests, and the full Hijri suite with 50 passing and one environment-dependent Firestore rules test skipped. Targeted ESLint passed with zero errors and warnings.
- Pending: calendar page/grid UI, homepage city links, mobile presentation and interaction states. The hook is intentionally not connected to any UI in this stage.

### SC-001 Stage 5 · Interactive Calendar Grid and Dedicated Mobile Calendar Page

- Replaced the `/app/calendar` placeholder with a location-specific page using `useHijriCalendarRange()`. It reads the independent `calendarCity` preference when present and otherwise uses the validated prayer-location city/fallback; it never writes either preference. The page supports direct server-period rendering through query parameters for fixture/future integration, while navigation and mode controls remain disabled until Stage 6.
- Added reusable `CalendarRangeView`, `HijriCalendarGrid` and `calendarPresentation` components. The grid consumes API `weeks` and canonical `days` directly, renders Gregorian-primary or Hijri-primary cells, shows weekday headings, current-month highlighting, today treatment, 29/30-day ranges, historical/unavailable cells, and explicit confirmed-start, provisional, historical and estimated status markers. Confirmed month beginnings remain distinct from provisional month length.
- Added English and Kannada copy for page headings, date summaries, statuses, loading/error/empty states, retry, disabled controls and grid labels. Back uses the existing `router.back()` mobile convention. The page is excluded from the bottom navigation by the existing route rules and remains narrow-screen safe with a seven-column min-width-constrained grid.
- Verification passed: 3 focused presentation tests, the full Hijri/presentation suite with 53 passing and one environment-dependent Firestore rules test skipped, targeted JSX ESLint, and the production build (121 routes). A mocked 360px Chromium visual check passed with no horizontal overflow, one calendar grid and the dedicated page heading; screenshot saved as `/tmp/alansar-stage5-calendar-360.png`.
- Pending production performance concern: the initial uncached estimated Hijri month still requires 45 unique UAQ `gToH` conversions in the measured fixture scenario (31 for a 31-day Gregorian range). Existing provider/range caching reduces repeat navigation, but production monitoring or an approved batch-provider change may be needed before broad rollout.
- Pending: enabled month navigation, Today behavior, mode switching, homepage city links and any additional calendar interaction/UI polish. These are intentionally deferred to Stage 6.

### SC-001 Stage 6 · Calendar Navigation and Mode Switching

- Added controlled browsing state to `/app/calendar` with `{ mode, year, month }`. Query parameters seed the initial period only; subsequent navigation is local state and remains independent of the saved prayer location and calendar-city preferences.
- Added `calendarNavigation.js` for month stepping, current-period detection, mode-switch mapping and boundary checks. Gregorian December/January and Hijri Dhul Hijjah/Muharram transitions use numeric month arithmetic, while mode switches use the API's canonical date mappings and never perform client-side Hijri conversion.
- Reference-date behavior is explicit: switching modes while viewing the current period selects the API `current` mapping, preserving today's context. When viewing a historical or future period, it selects the first mapped canonical day in the displayed range and opens that day in the target mode. This keeps the selected period meaningful without inventing a conversion.
- Previous/next controls are enabled in both modes. Known authority anchor and configured future limits disable the corresponding control. If the server rejects an otherwise navigable period, the page shows the structured error and restores the last valid period, so a failed request cannot leave the calendar trapped in an invalid state. Today returns to the API current period in the selected mode without changing city.
- Background rollover, visibility and focus refreshes retain the selected period. The hook's abort and stale-response guards, together with the page's last-good-range fallback, prevent rapid navigation or refreshes from mixing headings and grids.
- Verification passed: focused navigation/presentation tests and the full Hijri suite completed with 56 passing and one environment-dependent Firestore rules test skipped. Targeted ESLint and `git diff --check` passed. The production build passed with 121 routes. Mocked Chromium checks at 360px and 390px covered Gregorian and Hijri switching, previous/next navigation, a Gregorian year transition, Today, a rejected historical boundary with recovery, request sequencing and no horizontal overflow.
- Screenshots: `/tmp/alansar-stage6-calendar-360.png` and `/tmp/alansar-stage6-calendar-390.png`.
- No resolver, API contract, Firestore schema, administration workflow, homepage, public website or Aladhan integration was changed. The measured uncached estimated Hijri month concern remains: 45 unique UAQ `gToH` conversions in the fixture scenario; existing caching reduces repeat requests but production monitoring or an approved batch-provider change is still pending.
- Remaining SC-001 work includes homepage city-link integration and any approved interaction polish. Native-device validation, production boundary configuration and the future-limit coordination between client display and server configuration remain deployment limitations.

### SC-001 Stage 7 · Homepage Hijri Calendar Integration

- The existing homepage `HijriDatesCard` keeps its current `/api/calendar/hijri` data source, layout, city selector and English/Kannada presentation. Its four featured city entries are now accessible links to `/app/calendar?cityId={canonicalCityId}` with visible focus/active feedback. The selector remains the separate saved calendar-city control.
- The calendar page gives an explicit valid `cityId` query parameter precedence over the saved calendar city and prayer location for that browsing session. It does not call `selectCalendarCity`, `selectLocation` or write any location preference. A missing city parameter retains the existing calendar-city, prayer-location and Mangaluru fallback order. An invalid explicit city produces the hook's structured invalid-context error without falling back to another city; an unknown but well-formed city is handled by the existing API/provider error contract.
- Route parameters remain compatible with Stage 6: `cityId` is required for homepage links, while optional `mode`, `year` and `month` continue to seed the dedicated page. Mapped cities use the authority snapshot; unmapped featured cities use the existing UAQ estimate path. Existing mode switching, navigation, Today, refresh and back behavior are preserved.
- Verification passed: the full Hijri regression suite completed with 56 passing and one environment-dependent Firestore rules test skipped. Focused navigation, presentation and hook tests passed. ESLint and `git diff --check` passed. The production build passed with 121 routes.
- Mocked Chromium verification passed at 360px and 390px. It opened Bengaluru, Delhi and Dubai from homepage entries, checked city IDs on range requests and estimated/authoritative rendering, confirmed direct fallback and invalid-city handling, preserved the saved calendar selection, exercised back navigation and Kannada rendering, and found no horizontal overflow. Screenshots: `/tmp/alansar-stage7-calendar-360.png` and `/tmp/alansar-stage7-calendar-390.png`.
- Remaining SC-001 work is limited to approved follow-up polish and native-device validation. Homepage links do not modify the saved calendar selection by design; users can still change that preference through the existing selector. Production monitoring of the uncached estimated-month UAQ request volume remains pending.

### SC-001 Stage 8 · Moon-Sighting Propagation and Authority Consistency Verification

- Added `tests/hijri-calendar-stage8.test.mjs`, an isolated fixture-backed integration scenario. It provisions a verified Asia/Kolkata authority anchor and fixed rollover, maps two cities to that authority, provisions a separate unrelated authority, and leaves an estimated UAQ city unmapped.
- Before confirmation, the current-date surface and Hijri range both reported day 29 and a 30-day provisional month. A confirmation submitted through `writeHijriCalendar()` at the permitted day-29 time changed the range to 29 days and moved the following month to the expected Gregorian start. A request with a knowledge cutoff before `confirmedAt` continued to return the provisional 30-day projection and preserved its cutoff timestamp.
- Both cities sharing the authority reflected the same confirmation and subsequent correction. The unrelated authority retained its own 30-day result, and the estimated city retained `source: "estimated"` and was not affected. Withdrawing the confirmation through the existing permitted correction action restored the 30-day month and shifted the following month forward by one civil day.
- The existing current-date API helper (`listPublicHijriDates`) and public range resolver were compared against the same fixture state at rollover boundaries. Existing snapshot reads, no-store route behavior and authority cache isolation were exercised by the public/range API tests; authoritative ranges are recalculated on each request, so the confirmation was visible immediately without stale range-cache reuse.
- Existing admin tests continue to cover authenticated admin confirmation, superadmin-only correction/configuration, revision conflicts, audit behavior and invalidating-later-sighting protection. Existing resolver and public tests cover fixed/supplied boundaries, timezone behavior, automatic 30-day completion, shared-city consistency and independent authority isolation.
- Client propagation was verified through the existing Stage 6/7 mocked Chromium and hook coverage: refresh requests preserve city, mode and browsing period; the homepage and dedicated calendar use their existing refresh paths; location preference isolation remains intact. No real-time listener or push mechanism was introduced.
- Test environment: the new Stage 8 test uses the repository's deterministic in-memory Firestore fixture. `FIRESTORE_EMULATOR_HOST` was not configured and no local Firestore emulator was running, so no emulator-backed write was attempted. No production authority records were read or modified.
- Verification found no resolver, administration, API, caching, authority-isolation or client-refresh defect requiring a code correction. The range model intentionally keeps month-length certainty separate from confirmed month-start provenance; confirmed starts do not imply an unqualified final-length label on every cell.
- Remaining production-readiness work: run the same propagation matrix against a deployed staging Firestore/Auth emulator or staging project, verify live admin/browser refresh timing after a real confirmation, monitor uncached UAQ request volume, and complete native-device validation. SC-001 Stage 9 and SC-002 remain unstarted.

### SC-001 Stage 9 · Final Verification, Performance Review and Production Readiness

#### Estimated calendar performance review

- The current estimated path uses `src/lib/aladhanHijri.js` and the AlAdhan `gToH/{DD-MM-YYYY}?calendarMethod=UAQ` endpoint. Successful per-Gregorian-date results are shared for 24 hours; failures cool down for 30 seconds. The public range layer adds a bounded 64-entry, 24-hour estimated-month cache. Authority ranges are never range-cached.
- AlAdhan's official Islamic Calendar API documents `gToHCalendar/{gregorianMonth}/{gregorianYear}?calendarMethod=UAQ`, returning one record per Gregorian day, and `hToGCalendar/{hijriMonth}/{hijriYear}?calendarMethod=UAQ`, returning one record per Hijri month. Both accept the same UAQ method as the current converter. See the [official AlAdhan Islamic Calendar API](https://aladhan.com/islamic-calendar-api) and [UAQ method documentation](https://api.aladhan.com/v1/islamicCalendar/methods).
- The documentation establishes method and response intent, but a live sample-by-sample comparison against the current per-day converter was not completed in this restricted review. Month-level results must be compared for every returned Gregorian date, Hijri day, month length, method and date formatting across representative 29/30-day months before adoption.
- Proposed bounded strategy, pending approval: use one validated `gToHCalendar` request for a Gregorian month, or one validated `hToGCalendar` request for a Hijri month, plus at most one `gToHCalendar` request for the city's current local Gregorian month when the current date is outside the selected month. Keep local-timezone date selection and rollover calculation in the application. Validate exact requested dates, UAQ method, Hijri day range and month length; cache validated month payloads by provider method/calendar/period with the existing short failure cooldown and bounded LRU/TTL. Treat malformed, partial or provider-error responses as estimate-unavailable rather than silently mixing provider strategies.
- Expected request volume is approximately 1 request for a current Gregorian month, 1–2 for a non-current Gregorian month, and 1–2 for a Hijri month, versus the measured 45 unique per-day conversions for an uncached Hijri month and 31 for a Gregorian month. This is an estimate, not an implementation result. The canonical `resolveCalendarRange()` response, provenance, timezone rollover and failure semantics must remain unchanged.
- No provider integration was modified in Stage 9. Approval is required before implementing or deploying this strategy.

#### Configuration consistency review

- The server-side resolver uses `DEFAULT_MAX_FUTURE_MONTHS = 12` in `src/lib/hijriCalendarRange.js`; `src/lib/publicHijriCalendar.js` passes the resolver default through the public range API. The client mirrors this as `MAX_FUTURE_MONTHS = 12` in `src/app/app/features/calendar/calendarNavigation.js`.
- This is duplicated configuration. A safe future correction is a small dependency-free client-safe module exporting the approved limit, imported by the resolver and client navigation. It must contain no Firebase/Admin SDK or server-only imports. The public API should continue enforcing the server value regardless of client state. No configuration change was implemented pending approval.

#### SC-001 acceptance matrix

| Locked requirement | Implementation | Evidence | Status |
| --- | --- | --- | --- |
| Homepage city entries open the dedicated calendar | `HijriDatesCard.jsx`, `buildCalendarRoute()` | Stage 7 Chromium at 360/390px opened Bengaluru, Delhi and Dubai | Complete in mocked browser |
| City context is retained while browsing | `calendar/page.jsx`, `useHijriCalendarRange.js` | Stage 6 navigation tests and Stage 7 city-request checks | Complete in mocked browser |
| Opening another city does not change saved location | `calendar/page.jsx`, `LocationContext.jsx` | Stage 7 preference-isolation check; hook contract test | Complete in mocked browser/fixture |
| Dedicated page, not popup/modal | `/app/calendar` | Stage 6/7 Chromium page navigation | Complete in mocked browser |
| Back returns to previous screen | `router.back()` in calendar page | Stage 6/7 Chromium back navigation | Complete in mocked browser |
| City, current Hijri/Gregorian dates and source status | `CalendarRangeView.jsx` | Presentation tests and screenshots | Complete in mocked browser |
| Seven-column grid and both date systems | `HijriCalendarGrid.jsx` | Presentation tests and browser screenshots | Complete |
| Dynamic current Islamic-month highlighting | `hijriCalendarRange.js`, `calendarPresentation.js` | Range and presentation tests across Gregorian boundaries | Complete in fixtures |
| Distinct today treatment | `HijriCalendarGrid.jsx` | Presentation tests and Stage 6 browser checks | Complete in mocked browser |
| Gregorian mode | Range API and grid mode rendering | Presentation and Stage 6 mode tests | Complete |
| Hijri mode with complete 29/30-day month | Range resolver/API and grid | Range tests, Stage 8 propagation test | Complete in fixtures |
| Previous/next navigation and year transitions | `calendarNavigation.js` | Navigation tests and Stage 6 Chromium checks | Complete in mocked browser |
| Today button | Calendar page/view | Navigation tests and Stage 6 Chromium checks | Complete in mocked browser |
| Confirmed, provisional, historical and estimated labels | Range status model and presentation | Range/presentation tests and screenshots | Complete in fixtures/mocked browser |
| Automatic moon-sighting propagation | Existing admin writer, resolver, current/range APIs | Stage 8 fixture integration plus emulator admin suite | Partially verified; staging API propagation pending |
| Shared authority consistency | `hijriCalendarStore.js`, public resolver | Stage 8 fixture test and existing emulator scheduler tests | Partially verified; staging matrix pending |
| Unrelated authorities remain isolated | Public resolver and authority snapshot | Stage 8 fixture test and existing public tests | Partially verified; no staging run |
| Estimated cities remain estimated | `publicHijriCalendar.js`, AlAdhan infrastructure | Stage 8 fixture test and public estimate tests | Complete in fixtures; provider production review pending |
| Homepage and dedicated calendar remain consistent | Current-date API, range API, homepage hook, range hook | Stage 8 fixture comparison and Stage 7 browser request checks | Partially verified; live staging refresh pending |
| English and Kannada | Existing app language context and calendar copy | Presentation tests and Stage 7 Chromium | Complete in mocked browser |
| Loading, error and retry states | Hook and `CalendarRangeView.jsx` | Hook/presentation tests and invalid-city Chromium check | Complete in fixtures/mocked browser; network-loss device test pending |
| Narrow mobile layout without overflow | Existing mobile styles/grid | Stage 6/7 Chromium at 360/390px | Complete in mocked browser; physical devices pending |
| Existing administration, authorization, revisions and audit preserved | `hijriCalendarAdmin.js`, admin route | Admin regression suite and 8-test Firestore emulator run | Complete for tested paths; staging deployment pending |
| Existing application regression remains green | Existing resolver/API/admin/client tests | 59 Hijri tests: 58 pass, 1 environment skip | Partially verified; full repository and release matrix outside SC-001 |

#### Emulator, staging and native verification

- `firebase.json` loads the checked-in Firestore rules and indexes. `.firebaserc` points to the production project by default, so emulator commands must always pass an explicit `demo-*` project. The cached Firebase CLI and Firestore emulator ran successfully with cached JBR Java using `demo-stage15`; all 8 existing Hijri administration/notification tests passed, including the Firestore rules case. No production project or data was accessed.
- Required staging verification: use a separate Firebase project with Auth/Firestore emulators or staging credentials; seed one authority, two shared cities, one unrelated authority and one estimated city; exercise admin confirmation, public current-date/range reads, correction, stale revision, permission denial, knowledge cutoff, rollover and client refresh; capture Firestore reads/writes and confirm no production endpoints or records are involved.
- Android checklist: install a staging-signed debug build, verify homepage city links and back behavior, 360/390/430dp layouts, English/Kannada, offline/online retry, background/foreground rollover refresh, rapid navigation, saved-location isolation, admin confirmation propagation and WebView persistence. Keep production Firebase configuration and notification providers disabled.
- iOS checklist: test the equivalent staging build on narrow and large phones, foreground/background refresh, cancellation, back-swipe/navigation, language switching, timezone/device-date changes, location preference isolation, network recovery and confirmation propagation. Verify no production Firebase project is embedded.

#### Final production-readiness assessment

- SC-001 implementation is functionally complete for the locked mobile calendar surface, but not fully production-certified. Remaining blockers are month-level UAQ equivalence/performance approval, shared future-limit configuration approval, staging confirmation-to-client verification, native Android/iOS validation, production authority-anchor review and the unresolved policy decisions listed in SC-001 (Maghrib transition, late confirmation deadline and correction policy).
- No application code, provider integration, configuration, database schema or production data was modified during Stage 9. Stage 9 stops here pending approval for any performance or configuration implementation.

## Phase 2 · Authentication, profiles and access

### Stage 2.1 audit scope

The audit and findings below describe the repository before Stages 2.2 and 2.3. See those later sections for changes and remaining deployment work.

Reviewed source, Firebase rules and Android configuration. Findings describe this workspace. Deployed routes, Firebase Console identity providers and authorized domains, live accounts and claims, deployed rules, ingress controls, and physical-device session behavior were outside this read-only review. The priority findings below are based on reachable Next.js handler code, with production reachability still to be verified through an approved read-only deployment review.

### Authentication and sessions

- `src/app/layout.js` and `src/components/ClientAppWrapper.js` mount a shared `src/components/AuthProvider.js` for website and `/app` routes. The wrapper hides website chrome under `/app`. `src/lib/firebaseClient.js` initializes the Firebase JavaScript SDK with public API key, auth domain, project ID and Storage bucket. `src/lib/firebaseAdmin.js` initializes the server/Admin SDK with server-held service credentials. `firebase.json` links the checked-in Firestore and Storage rules.
- `src/app/login/page.js` signs in by email and password. The username is a registration and display identifier, and sign-in takes email. The login page says “Admin Login” and sends every successful sign-in to `/admin`. The admin layout sends regular users and Ustaads to the website home. There is no return-to flow back to a requested dashboard, question or mobile route. `src/components/Navbar.js` shows the signed-in email, role-coloured initials and Logout. Its account menu appears after sign-in.
- `src/app/signup/page.jsx` calls `src/app/api/auth/registration/{send-code,verify-code,complete}/route.js`. Signup requires verified email, a case-insensitively unique username of 3–24 letters, digits or underscores, and a password of 8–128 characters with a letter and digit plus matching confirmation. The email code is six digits, expires after 10 minutes, allows five guesses, and has a 60-second resend cooldown. The send path has email and IP rate limits. Verification produces a signed short-lived registration token. Completion reserves the username, creates the Firebase Auth account with verified email and the username as Firebase display name, and commits the Firestore profile and reservation. The signup screen then signs in via Firebase and returns to the website home. Code hashing, token signing and request IP extraction are in `src/lib/registrationOtp.js`. The registration email uses `src/lib/email.js`.
- The Ustaad invitation in `src/app/api/workflow/route.js` creates a Firebase account with `emailVerified: false` and emails a Firebase password-reset link for first password setup. General “forgot password”, password change, post-signup email verification, MFA and Google sign-in or provider linking have no implementation in the reviewed application. A reset link for an invitation and the public signup email code are distinct flows. The central access helper and profile endpoint do not enforce verified email.
- `AuthProvider.js` listens to Firebase `onAuthStateChanged`, gets an ID token, and posts it as a bearer token to `/api/auth/profile`. It exposes Firebase user, profile, role, loading, readiness and error separately. It relies on the SDK's default browser persistence and has no application session cookie, custom persistence policy, token-change subscription or profile refresh on foreground. Browser persistence is normally local to the origin when supported. The provider can retain a Firebase user after profile loading is denied or fails. In-flight profile requests have no cancellation or identity check before updating context, so logout or account switching can race a delayed response. An unused second provider remains in `src/context/AuthContext.js`. [Firebase authentication state persistence](https://firebase.google.com/docs/auth/web/auth-state-persistence)
- Logout calls Firebase client `signOut` and clears provider state. It has no server-side session revocation or all-devices action, and leaves local language and location choices in place. The website navbar exposes it. The dedicated app shell has no independent logout action.
- `capacitor.config.ts` points the Android WebView at the hosted HTTPS `/app`. `android/app/src/main/java/com/alansarweekly/app/MainActivity.java` is a plain `BridgeActivity`. `android/app/src/main/AndroidManifest.xml` has a launcher intent plus Internet and location permissions, and no auth callback intent filter. The tracked app has no native Firebase sign-in integration, OAuth callback bridge or iOS app. `android/app/build.gradle` can conditionally apply Google Services when a local config file exists. That hook alone does not provide Google sign-in or FCM. Validate WebView cold start, restart, relaunch and external-browser reset-link behavior on Android. Do not assume an external browser shares WebView session storage. If Google sign-in is approved, use an approved native or external-browser flow with a tested return to the app. Google disallows OAuth authorization inside an embedded WebView. [Google OAuth policies](https://developers.google.com/identity/protocols/oauth2/policies)

### Profile model and lifecycle

| Record or surface                   | Current behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Firebase Auth user                  | UID is the account identifier used for ownership. Firebase holds email/password credentials and the Firebase `emailVerified`, display name and disabled state.                                                                                                                                                                                                                                                                                                                                     |
| `users/{uid}`                       | Access requires a supported `role` and `status: "active"` when a profile exists. Public registration writes `uid`, `email`, `username`, `role`, `status`, `createdAt` and `updatedAt`. Invites and first-access provisioning write `displayName`, `email`, `phoneNumber`, `role`, `status` and timestamps, with the UID in the document path. Name and phone may be empty.                                                                                                                         |
| `src/app/api/auth/profile/route.js` | Checks revocation and loads or creates the UID's profile. Missing profiles are provisioned as active regular users using token identity fields. Existing profiles are read without reconciling changes from Firebase Auth. The returned view includes `uid`, `displayName`, `email`, `phoneNumber`, effective role and status. It omits username and photo. Signup sets Firebase display name, but the signup profile omits `displayName`, so that response may show a blank name until corrected. |
| Auxiliary records                   | `usernames/{normalizedUsername}` reserves ownership. `registration_challenges`, `registration_email_challenges`, and `registration_rate_limits` support registration. `admins/{uid}` is a legacy access grant. `workflow_audit` records privileged account actions.                                                                                                                                                                                                                                |
| Editing, deletion and deactivation  | No profile edit UI/API, verified email-change flow, account deletion request, or deletion cleanup exists. Rules currently permit owners to directly update `displayName`, `email`, `phoneNumber`, `photoURL` and `updatedAt` without field validation or active-status check. The only Firebase account deletion calls are failed-registration cleanup. Workflow deactivation sets the Firestore profile inactive, without disabling Firebase Auth or revoking sessions.                           |
| Preferences                         | Website `src/context/LanguageContext.js` uses `?lang` and the browser `lang` setting. App `src/app/app/AppLanguageContext.jsx` stores EN/KN separately and `AppShell.jsx` mirrors to the website key. `src/app/app/features/location/LocationContext.jsx` and `locationService.js` store the selected location on the device, use Mangaluru as a default, and support city search or GPS. Prayer method and school are also local. None of these settings is associated with a UID in Firestore.   |

### Current role and permission matrix

The matrix describes the checked server workflow, including the default question scope. Legacy exceptions and access gaps follow below. There is no role hierarchy where every role automatically inherits every permission. The centralized helper grants superadmins the admin requirement, while specific workflows separately check ownership or assignment.

| Capability                                                                                | Regular user    | Ustaad               | Admin                                 | Superadmin                                                                                                |
| ----------------------------------------------------------------------------------------- | --------------- | -------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Submit a question                                                                         | Yes             | Yes                  | Yes                                   | Yes                                                                                                       |
| Default workflow list and detail                                                          | Own submissions | Assigned submissions | All submissions                       | All submissions                                                                                           |
| In-app notices and read state                                                             | Own UID         | Own UID              | Own UID                               | Own UID                                                                                                   |
| Draft and submit an answer                                                                | —               | Own assignment       | —                                     | Self-assigned                                                                                             |
| Correct or approve/reject incoming questions, assign/reassign, review answers and publish | —               | —                    | Yes, assign to eligible Ustaads       | Yes, can also self-assign and publish own submitted answer directly                                       |
| Invite Ustaads and view workload                                                          | —               | —                    | Yes                                   | Yes                                                                                                       |
| Set profile active/inactive                                                               | —               | —                    | Ustaads only                          | Non-superadmin accounts other than self                                                                   |
| Assign/demote roles and read account audit                                                | —               | —                    | —                                     | User, Ustaad and admin only, subject to target protections. Superadmin grants are managed outside the UI. |
| Manage protected Q&A catalogue and delete all catalogue entries                           | —               | —                    | Manage catalogue, individual deletion | Manage catalogue, individual and bulk delete-all                                                          |
| Admin layout, calendar history, moon-sighting confirmation and Namaz workbooks            | —               | —                    | Yes                                   | Yes                                                                                                       |
| Configure authority, mapping and occasion settings, withdraw a sighting                   | —               | —                    | —                                     | Yes                                                                                                       |

- Anonymous visitors can browse public surfaces and submit a question with valid contact details. An optionally authenticated submission is linked to the verified token UID and appears in the relevant account workflow. Anonymous presentation can hide the name while preserving the signed-in UID. Guest submissions have no UID, and there is no claim-by-email flow. `src/app/api/workflow/route.js` scopes question detail and list by role, history by privileged access, assignment or ownership, and inbox items by recipient UID. The account workflow is distinct from older email submissions, as detected by `src/lib/qnaWorkflow.js`.
- `src/lib/roles.js` defines `user`, `ustaad`, `admin` and `superadmin`. `src/lib/authorization.js` verifies Firebase ID tokens with revocation checking, obtains the UID from the token, and reads `users/{uid}` and `admins/{uid}` per request. An existing inactive or invalid profile is denied. A missing profile starts as a regular user and remains eligible for trusted legacy grants. Effective access can also come from boolean `admin` / `isAdmin` or `superadmin` / `isSuperAdmin` claims, `ADMIN_UIDS` / `SUPERADMIN_UIDS`, or a legacy membership document. The profile display helper `resolveUserRole` can report admin for a stored superadmin with a lower legacy admin grant, while `authorizeRequest` preserves the superadmin role.
- Role updates in `src/app/api/workflow/route.js` block self-edits, superadmin targets and role changes to allowlisted admins. The role and audit entry are transactional in Firestore. A demotion separately clears admin claims and attempts legacy membership deletion, ignoring deletion errors. No current role-change path revokes sessions. Firestore-only roles apply on the next centralized check, but an already issued admin claim can still override a demotion while that token is accepted. Client navigation can lag until profile reload. Changing an active profile to inactive blocks the next centralized call and the privileged Firestore and Storage checks that consult it. The legacy Calendar Issues handlers use a different gate, and Firebase Auth itself still permits login for a profile-only deactivation. The current token error lists also omit Firebase's `auth/user-disabled`, so a genuinely Firebase-disabled account can be reported as a server error instead of a handled denial. [Firebase custom claims](https://firebase.google.com/docs/auth/admin/custom-claims), [Firebase session management](https://firebase.google.com/docs/auth/admin/manage-sessions)
- `firestore.rules` denies direct client access to Q&A records, workflow and registration data, authoritative calendars, timetables and notification events. It permits published DigiPaper and Calendar Issues reads and grants privileged clients broad writes to those two collections. `storage.rules` allows public reads of all bucket objects and broad admin writes. Rule-side elevation uses claims, a valid active profile when one exists, and legacy membership. It cannot see environment allowlists. The gate for legacy Calendar Issues upload, Dua update and deletion in `src/app/api/calendar/{upload,dua,delete}/route.js` accepts admin claims, the admin UID allowlist or legacy membership, without checking profile status or revocation. It omits superadmin-only grants and profile-only roles. The unused-in-app `src/app/api/is-admin/route.js` is narrower still, accepting only legacy admin claims or the admin UID allowlist.

### Mobile routes and dashboard reuse

| Surface                                          | Finding and reuse path                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App shell, Profile and authentication            | `src/app/app/layout.jsx` uses the shared provider through the root wrapper. `src/app/app/AppShell.jsx` uses three account links wherever its bottom navigation is mounted. Profile opens `/dashboard` (question overview), and Submitted/Saved open sections of that website dashboard. No dedicated mobile login, signup, profile editor, logout, role home or permission-aware navigation exists. Opening a protected dashboard as a guest leads to the general website login and loses the original destination.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Mobile Q&A                                       | `src/app/app/qna/page.jsx` reuses the discovery/search experience in `src/app/app/AppHome.jsx`. `src/app/app/qna/submit/{page.jsx,QnaSubmitScreen.jsx}` embeds shared `src/components/AskQuestionBox.jsx`, which prefills profile name/email and uses `src/app/api/qna/user-submission/route.js` with an optional bearer token. Submission and account ownership are functional in source. The initial question text can be passed in the URL by the mobile shell/search, so it can appear in history or logging.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Submitted questions and Saved                    | `src/app/dashboard/page.jsx` and `src/components/WorkflowDashboard.jsx` have functional question history, status/detail and inbox for a regular user's own questions. Saved content is a static placeholder with no add/remove flow or persisted records. For a privileged user, that same route still asks the workflow API for the role-default list. Consequently its “My questions” can show assignments or the admin queue rather than the person's own submissions. Phase 3 needs an explicit owner-scoped view for all roles. Anonymous guests cannot track their questions through that account view.                                                                                                                                                                                                                                                                                                                                                                                                          |
| Existing website Ustaad workspace                | `src/app/ustaad/page.jsx` mounts the shared `WorkflowDashboard`. The assigned queue, awaiting/draft/submitted answers, bilingual editor, revision requests, answer history and inbox are implemented. Superadmins can open this surface for their assignments. Reuse workflow list, detail, history and answer actions after the response contracts are checked.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Existing website admin and superadmin workspaces | `src/app/admin/page.js` and `src/app/admin/workflow/page.jsx` mount the same dashboard. `src/app/admin/layout.js` adds the client-side gate and sidebar. Admins can review intake, manage assignments, review/return/publish answers, view workload, invite or activate/deactivate Ustaads, and use the inbox. Superadmins use the same pages with additional account role controls, audit history, and self-assignment. There is no separate superadmin dashboard route. The separate admin catalogue and submission screens under `src/app/admin/qna/` and components `SingleUpload.jsx`, `BulkUpload.jsx` and `ManageQnA.js` contain legacy flows. Reuse `/api/workflow` and its state transitions for account Q&A, then decide which legacy queues to retain.                                                                                                                                                                                                                                                      |
| Calendar and content management                  | `src/app/admin/calendar/page.jsx` combines Moon Sighting, Calendar Issues and Namaz. `src/components/HijriCalendarAdmin.jsx`, `src/components/hijri-admin/MoonSightingCard.jsx`, `src/components/hijri-admin/AuthoritySetup.jsx` and `src/components/NamazTimetableAdmin.jsx` have reusable UI backed by the centralized `src/app/api/admin/{hijri-calendars,namaz-timetables}/route.js` endpoints. Calendar Issues still use legacy APIs and some direct Firestore writes. `src/app/admin/digipaper/page.jsx` uses `src/components/{DigiUpload,DigiManage}.jsx` with direct Storage/Firestore writes. `src/app/admin/articles/` and `src/app/admin/ads/page.jsx` use the unauthenticated management handlers listed below. Reuse stable server contracts after hardening and keep publishing tools outside the first mobile release unless approved. The app's article, DigiPaper and Qibla surfaces are implemented; `src/app/app/calendar/page.jsx` remains a placeholder, alongside the working home Hijri widget. |

### Security findings and priority

| Severity | Evidence and impact                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| High     | Article and ad management endpoints have no identity or role guard before privileged Admin SDK actions. Article handlers under `src/app/api/articles/` include `create/route.js`, `delete/route.js`, `update-status/route.js`, `update-featured/route.js`, `update-category/route.js`, `upload-image/route.js`, and `translations/{create,update}/route.js`. `src/app/api/ads/{route.js,upload/route.js}` likewise permits create, activation changes and uploads from the handler. Firestore rules do not apply to these Admin SDK operations. Separate public reads from management and enforce the server role before reuse.                                                                   |
| High     | Legacy Calendar Issues authorization and claim-backed demotion are inconsistent. An inactive Firestore profile with a qualifying legacy grant can still satisfy the Calendar Issues handler. A demoted user can retain claim-based access until replacement/revocation of the old token, or retain membership if the legacy delete failed. Role changes and external legacy cleanup have no single recovery policy. See `src/lib/authorization.js`, `src/app/api/calendar/{upload,dua,delete}/route.js`, `src/app/api/workflow/route.js`, `firestore.rules` and `storage.rules`.                                                                                                                  |
| High     | The legacy Resend handler at `src/app/api/webhooks/resend/route.js` parses and logs webhook data, writes event records, fetches the real provider email, then stores a legacy response by subject-linked submission. There is no webhook signature or authorized-sender check in the handler. Account-workflow submissions are explicitly excluded. Logging includes email metadata and body, and some failed records retain the body. Verify production ingress separately and require signed events, sender authorization and restricted logging, or retire the handler.                                                                                                                        |
| High     | The public article list and detail helpers can expose unpublished content. `src/app/api/articles/route.js` uses `src/lib/articleCache.js` to list all article states. `src/app/api/articles/{by-id,translations/list}/route.js` return data without publication/visibility checks. The dedicated mobile and by-slug article paths already have publication filtering. The ads management list also allows unprivileged inspection of inactive ads.                                                                                                                                                                                                                                                |
| High     | `src/app/api/articles/translations/create/route.js` builds its server-side translation destination from the incoming Origin header and sends the submitted text there. Route the request through a trusted translation service with a fixed destination.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Medium   | Workflow list and detail return broad Firestore document payloads. A regular submitter can receive fields from an unapproved answer on their submission, and Ustaad responses remove only email and phone. History exposes raw details and actor IDs to permitted owners/assignees. Apply audience-specific field and state projections. `src/app/api/workflow/route.js`.                                                                                                                                                                                                                                                                                                                         |
| Medium   | Storage rules make draft and unpublished files publicly readable if present and allow admins broad object writes. Direct privileged DigiPaper and Calendar Issues writes bypass application-level content validation and auditing. User rules allow inactive identities to read/update their own permitted profile fields and allow unverified contact changes that the workflow may reuse. Profile contact claims and Firebase Auth identity should have separate, verified ownership semantics. `storage.rules`, `firestore.rules`, `src/components/{DigiUpload,DigiManage,CalendarManage}.jsx`.                                                                                                |
| Medium   | The account lifecycle lacks recovery for ordinary users, verified identity/contact reconciliation, an end-user deletion path, and coordinated Firebase disable/revoke and device cleanup. The invite path can leave an account when profile or invitation work partially fails, and account verification policy is undefined for privileged accounts. Check Google Play's in-app and external deletion requirements before an Android release that offers account creation. `src/app/{login,signup}/`, `src/app/api/auth/profile/route.js`, `src/app/api/workflow/route.js`. [Google Play account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111) |
| Medium   | Q&A audit and export handlers read the catalogue without authorization and have no public field contract review. Unauthenticated translation/embedding routes can consume paid capacity. Public registration reveals existing emails, and guest submission rate limiting depends on trusted forwarding headers and a nontransactional counter. Review service abuse limits and privacy boundaries while preserving approved public search and question submission. `src/app/api/qna/{audit,export,export-html}/route.js`, `src/app/api/{embed,translate}/route.js`, `src/app/api/qna/user-submission/route.js`, `src/app/api/auth/registration/send-code/route.js`.                               |
| Lower    | Client role/profile state can be stale after token changes, interleaved sign-outs or account switches. Missing handling for Firebase-disabled users and conflicting role resolvers obscure legitimate denials. Mobile routes send private question drafts in URL query strings and do not preserve login destinations. Resolve the state and navigation issues before displaying role-specific mobile controls. `src/components/AuthProvider.js`, `src/lib/authorization.js`, `src/app/api/auth/profile/route.js`, `src/app/app/{AppHome,AppShell}.jsx`.                                                                                                                                          |

### Phase 2 sequence and later dependencies

1. **Secure entry points first.** Inventory actual deployed endpoints and protect article/ad mutations and draft reads, unify Calendar Issues gates, and secure or retire the legacy email webhook. Establish public/owner/assignee/admin/superadmin response projections and document which direct client writes are still required. Prepare fixture and emulator tests for guest, active, inactive, disabled, revoked, demoted, grant-only and out-of-scope identities, stale tokens, and ownership/assignment boundaries.
2. **Unify identity and lifecycle.** Agree on the role source of truth, bootstrap and migration plan for legacy grants, handling for missing profiles, trusted status synchronization and revocation semantics. Keep role/status edits audited, reconcile claims and rules, and establish deterministic client revalidation. Clarify the distinction between Auth identity and verified contact fields. Add consistent signup/profile synchronization, recovery, profile editing and deletion planning with retention rules.
3. **Fix account entry before role dashboards.** Share the auth state machine between the website and app, preserve a validated return destination, and add mobile account entry, logout and recovery links. Verify cold restart, denied profiles, account switching and changed permissions in a real Android test package with isolated Firebase. If Google is approved, validate provider linking, redirect ownership and native/browser return before enabling it.
4. **Prepare Phase 3.** Treat permission parity, profile readiness, owner-scoped history and tests as launch dependencies. Reuse `/api/workflow` for intake, assignments, answers, history and inbox, and the trusted Hijri/Namaz APIs for approved staff controls. Use a mobile shell to render capabilities from the shared contract. Decide whether the first release includes bookmarks, and define persistence/ownership if it does. Avoid porting legacy content writers until their server policies are aligned.

### Phase 4 notifications

- Today, `src/app/api/workflow/route.js` and `src/app/api/qna/user-submission/route.js` write UID-scoped in-app `notifications/{id}` records with recipient, type, question, title/body, timestamp and read state. The workflow also uses email for selected transitions and invitations. `src/lib/workflowNotifications.js` resolves admin recipients from profile, claims, membership and allowlists. Its pre-seeded legacy and environment recipients bypass the later active-profile check, and the fast profile-admin path does not verify Firebase disablement. Resolve effective recipient eligibility again at delivery.
- Phase 4 can keep the account UID as the durable identity and register multiple private installation records per UID. Track platform, delivery identifier for the chosen FCM integration, permission and lifecycle state, last-seen timestamp and active ownership. Rebind on account switch, remove or suspend on logout/deactivation/deletion, rotate identifiers and prune invalid registrations. Store delivery preferences separately from OS permission, and support different language or location choices per installation if approved. There is no existing device registry, token lifecycle, push permissions UI, subscriptions or push delivery. [FCM registration management](https://firebase.google.com/docs/cloud-messaging/manage-tokens)
- Use the selected stable city and authoritative `hijri_city_calendars` mapping for public opt-ins. Reconcile device subscriptions on city or authority changes, remove the former subscription when switching, and handle unmapped/estimated cities without subscribing to authority events by inference. Decide whether account preferences follow the latest device or each device keeps its own city. Location selection changes currently affect only local UI state. GPS without a stable mapped city should not automatically select an authority.
- Public occasions already have an authority-scoped event in the shared `notification_events` envelope. Public moon-sighting announcements need their own approved public event, with audience and localized text. Existing `src/lib/hijriNotificationEvents.js` events are administrative and the confirmation event excludes the confirming UID. Resolve current admin roles and privileges before private delivery. For Q&A, retain UID ownership/read state, deduplicate by event and recipient, and use minimal lock-screen content and authenticated deep links. Use public fan-out only for approved public content and private per-installation targets for admin and Q&A. [Firebase topic messaging](https://firebase.google.com/docs/cloud-messaging/topic-messaging)

### Client decisions before implementation

- Confirm initial authentication methods, whether Google or stronger staff authentication is part of the first release, required verification for all roles, and the invited Ustaad activation/recovery policy.
- Confirm who may provision and revoke privileged roles, how existing trusted grant sources will be reconciled, session/device revocation expectations, and whether any role scopes should be restricted by responsibility or authority.
- Confirm required profile fields and verified contact changes, recovery/support ownership, account deletion and Q&A anonymization/retention (including published answers and audit history), and handling of guest questions.
- Approve the first mobile dashboard scope, including bookmarks, legacy/website content tools, and privileged access expectations on shared devices.
- Approve notification defaults, channels, lock-screen privacy, account-versus-device language and location, public moon-sighting announcements and audience, and the occasion content, timing and Arafah policy already listed in Stage 1.6.

### Stage 2.2 backend authorization and security hardening

- Article and ad editorial operations now require the centralized admin check, which also accepts superadmins. Article management listing uses `GET /api/articles?manage=true`. Editorial by-ID and translation-list reads require staff access. Advertisement management mode, uploads, creation and activation use the same guard. The public article lists, related results, slug readers and mobile API serve published articles and omit hidden or draft translations. The public ad list serves active ads. Likes and views require a published parent and cannot create a missing article. The website DigiPaper reader checks publication before rendering the issue title or reader.
- The website and mobile article handlers read publication state afresh. The old process-local caches could continue to expose an unpublished record on a different server instance. Article responses, website article metadata lookups and Open Graph images now use `no-store`. Editorial responses use `private, no-store`. Open Graph cover fetching is limited to the configured site origin or Firebase Storage, with redirects disabled. Other external cover URLs can still appear as ordinary reader images. Fresh reads trade caching for current publication checks.
- Calendar Issues upload, Dua upload and deletion now use the same guard as Hijri and Namaz administration. Existing role grants supported by the centralized helper still work, and inactive profiles are denied even when they retain a legacy admin claim or membership record. Firebase-disabled accounts receive a handled denial. The legacy `/api/is-admin` boolean check uses that same helper. The updated article, ad, Q&A and Calendar callers use Firebase bearer tokens.
- Article translation calls the shared server translation service directly, which uses a fixed Gemini destination and disallows redirects. The translated pair and article metadata are committed together after both translations succeed. The Q&A editor translation API is available to Ustaads, admins and superadmins. The standalone embedding API and Q&A audit/export handlers are restricted to admins and superadmins. The Q&A catalogue download uses an authenticated request to preserve its existing text format. Public Q&A discovery and question submission keep their existing entry points. No roles were added.
- The legacy Q&A email path remains connected in source. `src/app/api/qna/update-submission-status/route.js` and `src/app/api/qna/resend-imam-email/route.js` use `sendEmailToImam`. It sends to the three existing legacy recipients and sets Reply-To to the Resend inbox. Incoming replies are linked by the original submission ID in the subject and stored in `qna_submissions/{id}/responses/{emailId}` for the legacy admin page. This route still excludes account-based Q&A. The active Resend endpoint, dashboard settings, last deliveries and production aliases could not be confirmed from the workspace. No live provider request or change was made. See also `docs/qna-workflow.md`.
- `/api/webhooks/resend` uses the installed Resend verifier on the raw body and signed Svix headers before mailbox lookup. It validates the exact normalized sender returned by Resend against the existing legacy recipients by default or a configured allowlist. Rejected senders cannot write an answer or event record. A Firestore transaction records an accepted response, legacy submission status and processed event together, preserving retries and deduplicating concurrent deliveries. Handler logs exclude message bodies and addresses. Signature verification establishes delivery from Resend. The mailbox allowlist is a separate check and does not independently authenticate the original SMTP sender. [Resend webhook signature verification](https://resend.com/changelog/managing-webhooks-via-api)

#### Changed files

- `src/lib/authorization.js`, `src/app/api/{auth/profile,is-admin}/route.js`, `src/app/api/calendar/{upload,dua,delete}/route.js`, `src/components/{CalendarUpload,CalendarManage}.jsx`.
- `src/app/api/articles/`, `src/app/api/ads/`, `src/lib/articleReads.js`, `src/app/{article,digipaper}/[slug]/page.jsx`. Removed the old article caches in `src/lib/{articleCache,mobileArticleCache}.js`.
- `src/lib/articleTranslation.js`, `src/app/api/{translate,embed}/route.js`, `src/app/api/qna/{audit,export,export-html}/route.js`, `src/components/WorkflowDashboard.jsx`, `src/components/ManageQnA.js`.
- `src/lib/authenticatedFetch.js`, `src/app/admin/articles/{page.jsx,new/page.jsx,[id]/page.jsx}`, `src/app/admin/ads/page.jsx`.
- `src/app/api/webhooks/resend/route.js`, `src/lib/{email,legacyQnaEmail}.js`, `tests/{backend-security,mobile-articles}.test.mjs`.

#### Verification

- The local regression run passed 59 tests. It skipped five Stage 2.2 emulator cases, the Stage 1.5 emulator-only rules check, and the deployment-only Namaz check.
- All five Stage 2.2 tests passed on isolated Firebase Auth and Firestore emulators using `demo-stage22`. They covered guest, regular-user, Ustaad, inactive legacy grant, and Firebase-disabled denials, admin and superadmin mutations, public visibility, fixed translation and cover destinations, and signed inbound email with sender rejection and concurrent replay. Storage, Resend content retrieval and Gemini used fixtures.
- Targeted ESLint passed with zero errors and eight existing image and React Hook warnings. The production build passed with isolated demo credentials. A Chromium smoke test against that build verified bearer tokens from the website article and ad management pages and public article rendering on the website and mobile routes.

#### Deployment requirements and remaining risks

1. Confirm the currently configured Resend `email.received` webhook and Reply-To inbox in the provider dashboard. Set server-only `RESEND_WEBHOOK_SECRET` to that endpoint's signing secret and verify that the existing `RESEND_API_KEY` can retrieve inbound email. The new handler returns HTTP 503 when required settings are missing. If contributors use other approved From addresses, set `RESEND_LEGACY_QNA_SENDERS` to the complete comma-separated authorized list. An omitted list uses the existing recipient addresses. Verify a signed legacy-reply flow in staging before promoting the release and replay any failed deliveries through Resend as needed.
2. Release the updated website callers with the guarded handlers so the editorial screens send bearer tokens. Review CDN caching of old article and Open Graph responses and purge old entries when deploying. Verify intended Open Graph cover origins. No new Firestore composite index or change to Firebase Security Rules is required by these handler changes.
3. The publication gate protects application responses. Existing direct Firebase Storage URLs and download tokens, including draft assets, can still be accessible. Storage access rules and asset URLs need a separate migration for private draft media. Direct privileged Calendar Issues and DigiPaper editing remains governed by existing Firebase rules.
4. Confirm inbound sender authentication at the provider or gateway before treating an allowlisted From address as proof of identity. Legacy replies still go through the existing editorial workflow. Role-claim demotion convergence and legacy grant cleanup, tighter Q&A response projections and inactive catalogue visibility, account recovery/deletion, and public endpoint abuse controls remain follow-up work. No production data, settings, rules, or provider configuration were changed.

### Stage 2.3 role management and session security

- Stage 2.2 had centralized many API guards and enabled Firebase revocation checks. Stage 2.3 makes `users/{uid}` authoritative for application role and status across protected APIs, the profile response, the Q&A workflow, Firestore rules, and Storage writes. A verified UID with a missing profile has regular-user access and can provision a baseline profile. An inactive or invalid profile is denied. Firebase Auth still verifies identity, checks revocation and rejects Firebase-disabled accounts. The four legacy privilege claims, `admins/{uid}`, and the UID allowlists grant no runtime privileges after cutover.
- The existing Accounts panel changes roles and activates or deactivates eligible accounts. Only a superadmin may change an existing role, and an admin may change status only for an Ustaad. The API blocks self-edits, profile superadmins, and accounts identified by current legacy superadmin claims or `SUPERADMIN_UIDS`. Superadmin provisioning remains a trusted operator action. Firebase custom claims, membership documents and environment allowlists are retained for migration review.
- A role or status change commits the profile, a Firestore session cutoff and an audit entry together. The pending operation blocks access until Firebase refresh-token revocation and audit finalization succeed. Both API and direct Firebase checks compare the cutoff with the verified session's original `auth_time`. A token refresh cannot satisfy a newer cutoff for the same sign-in. Promotion, demotion, deactivation and reactivation require a new sign-in across sessions. The cutoff excludes sign-ins made in the same second as finalization. [Firebase session management](https://firebase.google.com/docs/auth/admin/manage-sessions)
- If revocation or finalization fails, the Accounts panel shows **Retry session revocation**. The API returns HTTP 503 with `revocation-pending` after the profile change is committed. Retrying the pending operation keeps the original audit entry, and a conflicting change waits for that operation to finish. Concurrent retries can repeat the Firebase revoke call. Clearing the pending marker and recording completion are atomic. A failed initial Firestore transaction leaves the account and its sessions unchanged.
- Deactivation is an application status. Firebase may still authenticate credentials for an inactive profile, but protected endpoints and direct rule-governed access reject that session. An operator can independently disable an account in Firebase Auth. Account changes in the app preserve that Auth flag. Operations that depend on immediate removal of direct Firestore or Storage access must use the profile lifecycle or update the profile cutoff as well as performing an out-of-band Auth revocation.
- The shared provider gets current role and status from `POST /api/auth/profile`, revalidates on token changes, focus, visibility, a one-minute foreground interval, and denials from shared authenticated requests. Profile authorization failures clear protected UI state and sign out. A permission denial for a specific action rechecks the profile and preserves a valid session. A transient profile failure clears the role until a later successful check. Website login uses the verified role to open the existing Admin, Ustaad, or My Questions page. Future mobile dashboards should use the provider's `role` and `profile.status` and continue to authorize every action on the server.

#### Migration and deployment prerequisites

1. Pause privileged account edits and inventory all grant sources in the target environment. Export the role/status fields from `users`, UID membership from `admins`, both effective deployment UID allowlists, and current Firebase Auth role claims and disabled state. Secure the snapshot and record its time and project. Review conflicts against account audit history and the current staff roster. A legacy grant on a demoted or inactive user must not be used as evidence for reinstatement.
2. Approve the expected role and status per affected UID with an authorized operator. Backfill the confirmed role into `users/{uid}` through trusted Admin SDK access, merging existing fields. For a missing profile, verify the Firebase UID and create the profile with its approved role and status. Preserve inactive and Firebase-disabled accounts. Keep the existing last-known-good superadmin grants in place while the old code is serving. Before switching, verify that every approved legacy superadmin has an active `superadmin` profile and usable Firebase sign-in, and that the team has a tested operator recovery path. Hold the release if this verification fails.
3. Rehearse the backfill and a recovery sign-in in staging. Confirm the application service account can read Firebase users and revoke refresh tokens. Confirm Cloud Storage Rules can read the default Firestore database using the Firebase cross-service permission. Apply the application and both rulesets in a coordinated maintenance window. Disable privileged traffic while versions differ, since previous code or rules can still accept legacy grants. Preserve the existing Stage 2.2 prerequisites, including the Resend signing settings. [Cloud Storage Rules conditions](https://firebase.google.com/docs/storage/security/rules-conditions)
4. Verify existing superadmins, admins, Ustaads and regular users through website sign-in on the new release, including Q&A and direct Calendar Issues and DigiPaper edits for staff. Check former staff with legacy grants and old sessions. Monitor account-update failures and resolve any pending revocations in Accounts. Retire obsolete grants only after approved reconciliation and rollback review. Keep the legacy superadmin protections until those grants have been reviewed.

#### Rollback

- Prefer rolling back the affected website behavior while retaining the Stage 2.3 profile guard, session fields and both rulesets. Preserve the current authorization profiles and audit history. To correct a role or status, review subsequent audit entries, apply the approved value through the lifecycle operation, and require fresh sign-in.
- For a rollback to legacy authorization, pause privileged traffic and account changes. Reconcile legacy grants against current approved roles, including changes made after the snapshot. Keep disabled and inactive accounts blocked. Handle any potentially valid ID tokens that carry superseded privilege claims before reopening traffic or reverting rules that lack a cutoff. Firebase revocation cannot restore old sessions. Verify the approved superadmin sign-ins, the recovery path and former staff denials before reopening. A blanket restore of the legacy snapshot can restore privileges that were intentionally removed.

#### Verification and next stage

- All eight Stage 2.3 tests passed on local Firebase Auth, Firestore and Storage emulators using `demo-stage23`. They cover stale claims, membership and UID allowlists, superadmin protection, attempted privilege escalation, promotion and demotion across two sessions, Ustaad lifecycle, signed-in Q&A, direct rules and injected failures before and after Auth revocation. Run `firebase emulators:exec --only auth,firestore,storage --project demo-stage23 'node --test tests/account-access.test.mjs'` from the project root.
- All five Stage 2.2 backend security tests passed on a separate `demo-stage22` Auth and Firestore instance. The local regression command `node --test --test-isolation=none tests/*.test.mjs` passed 59 tests with 15 environment-dependent tests skipped. The Stage 1.5 notification suite also passed all eight tests on the Firestore emulator, including the anonymous rules check. The only test not exercised across these runs was the deployment-only Namaz check.
- Six Chromium checks passed against a localhost production build with fixture data, including existing Calendar workflows at desktop and three mobile viewport sizes, revalidation after a permission denial, and clearing revoked, inactive and disabled sessions. Targeted ESLint reported zero errors and two existing Calendar Manage image warnings. The final Next.js production build passed with isolated demo configuration.
- Production grant inventory, backfill, rules deployment and staging sign-in checks are outstanding. This stage made changes only in the working tree and the isolated test projects. Published asset URLs and Firebase download tokens still require a separate private-media migration. An already authorized request may finish during a role change. Client view updates follow the provider's revalidation triggers.
- Next is Stage 2.4, shared account entry and logout/recovery behavior, safe return destinations and Android validation before role-specific dashboards. Google authentication, notification delivery and account deletion remain deferred.

### Stage 2.4 mobile login and registration

- Added mobile sign-in at `/app/login`, registration at `/app/register`, and a protected landing page at `/app/profile`. All three use the existing mobile masthead, container, colours, typography, and English/Kannada selector. The three bottom tabs keep their layout and now target Profile, Submitted, and Saved within the mobile app. The homepage cards and public routes are unchanged.
- The mobile forms use the shared Firebase AuthProvider and existing email-code and profile APIs. Registration validates the email, one-time code, username, and passwords. It uses the server's resend cooldown and lets the user request a new code after expiry or lockout. The server creates a verified Firebase identity and an active regular-user profile in `users/{uid}`. The forms provide visibility controls, appropriate mobile input and autofill settings, localized errors, and an in-flight submission lock. The existing website login and signup screens keep their Stage 2.3 behavior and destinations.
- The mobile account gate waits for Firebase restoration and server profile validation. The same checks handle profile retries and invalidation. When Firebase clears a remembered session before its listener reports the reason, a per-tab flag lets mobile sign-in display a general session-ended message. The flag stores no account identifiers, credentials, tokens, or roles and is cleared by mobile sign-out. Profile and Saved/Submitted entry use an allowlisted mobile destination, preserved through login and signup. Public browsing and anonymous question submission remain available to guests.

#### Changed files

- `src/app/app/{login,register,profile}/page.jsx` and `src/app/app/features/auth/` add the mobile forms, auth gating, account landing, bilingual copy and safe return handling.
- `src/app/app/{AppShell,AppLanguageContext}.jsx` connect the existing bottom navigation and preserve the language and search parameters during mobile navigation. `src/components/AuthProvider.js` adds structured session errors and an explicit profile retry.
- `src/lib/{registrationFields,registrationOtp}.js` and `src/app/api/auth/registration/complete/route.js` share existing validation rules and add response codes for translated account-creation errors. Existing response messages and statuses continue to work for the website.
- `tests/mobile-auth-navigation.test.mjs` and `tests/mobile-auth.browser.mjs` cover the destination allowlist and mobile and website browser flows.

#### Verification and Stage 2.5 handoff

- The local regression run passed 61 tests with 15 emulator- or deployment-dependent checks skipped. The separate Stage 2.3 account-security rerun passed all eight cases on Auth, Firestore and Storage emulators. Targeted ESLint reported zero errors and warnings. The Next.js production build passed with isolated demo Firebase settings.
- All six Chromium smoke tests passed against the production build and the loopback `demo-stage24` Auth and Firestore emulators. Coverage includes EN and KN at 360px, 390px and 430px, duplicate-submission guards, incorrect credentials, email-code expiry and resend, a verified regular-user profile, session restoration, logout, protected return destinations, unsafe redirects, revoked/disabled/inactive sessions, a simulated expired-session response, public browsing, anonymous submission, and the existing website login and registration. The test server captured verification email locally with a fake Resend inbox. No production test accounts or real emails were used.
- To rerun Chromium, build with the public Firebase project set to `demo-stage24` and a fixture API key. In the repository root, run `firebase emulators:exec --only auth,firestore --project demo-stage24 'MOBILE_AUTH_BUILD_DIR=/path/to/isolated-build node --test --test-isolation=none tests/mobile-auth.browser.mjs'`. Set `PLAYWRIGHT_MODULE` when Playwright is installed outside the repository. The harness starts its own application server on port 3124 and denies browser requests to external origins except Firebase Auth requests forwarded to the local emulator.
- The account landing shows the signed-in email and sign-out. The Submitted and Saved destinations preserve the selected section but have no question history or saved-content data. Stage 2.5 can replace the landing with the approved role-specific experience and add owner-scoped submission history without changing the sign-in routes. Keep server-side authorization on every account action.
- Native Android WebView persistence and keyboard behavior remain to be checked on a device. Password recovery, full profile editing, saved content, staff dashboards, Google sign-in, notification delivery, and account deletion remain deferred. Stage 2.3 production migration and staging sign-in checks remain outstanding.

### Stage 2.5 mobile profile, preferences and bottom navigation

- The mobile shell uses a white, 58px floating pill for Profile, Submitted and Saved, with equal touch targets, current-page labels for assistive technology, and a pale blue active state. It reserves bottom space on screens that display the pill and offsets it above the device safe area. The homepage cards retain their existing layout.
- The three tabs open `/app/profile`, `/app/submitted`, and `/app/saved`. Stage 2.4 profile URLs with a section parameter redirect to the corresponding new route. Each destination waits for a verified profile and returns there after mobile authentication. Submitted and Saved show separate temporary pages.
- Profile displays initials, the profile display name or existing username, the Firebase sign-in email, device preferences, and sign-out. Staff see their verified role and a link to the protected `/app/staff` placeholder. The staff route redirects regular users to Profile. Its dashboard actions remain pending.
- `PATCH /api/auth/profile` accepts only `displayName`. It derives the target UID from the verified Firebase token and rechecks active account status and the session cutoff in the Firestore transaction. It updates only the name and timestamp. The shared provider updates the visible name and revalidates the profile after the save. Email and other contact changes remain outside the editor. Firestore rules deny direct profile writes, and the checked-in website has no direct profile-write caller. Release the application with the updated Firestore rules.
- Language and location remain per-device preferences. The app uses the existing `alansar-app-language` and `alansar-app-location-v1` records through one preference module. Profile uses the same language provider and location picker as the existing app. The prayer calculation method and Asr school keep their existing device settings. Changing the selected city updates prayer and the Hijri card's default city. The Hijri card's temporary city preview continues to be independent of the saved location.
- For future notifications, keep delivery consent and transport state per installation and associate private delivery with the current verified UID. Read the current device language and stable city ID through the same preferences rather than storing another language or location choice. Continue resolving the city-to-authority mapping server-side before subscribing to calendar events. Stage 2.5 adds no notification permission, delivery setting, registration, or push channel.

#### Changed files

- `src/app/app/AppNavigation.jsx`, `src/app/app/{layout,AppShell}.jsx`, `src/app/globals.css`, and the mobile article screen wrappers implement the shared pill and its scroll clearance.
- `src/app/app/{profile,submitted,saved,staff}/page.jsx`, `src/app/app/features/account/`, and `src/app/app/features/auth/mobileAuthNavigation.js` provide the localized account screens, role gate, and canonical return paths.
- `src/app/app/mobilePreferences.js`, `src/app/app/AppLanguageContext.jsx`, and the location context and picker keep one language and location setting per device.
- `src/app/api/auth/profile/route.js`, `src/lib/profileDisplayName.js`, `src/components/AuthProvider.js`, and `firestore.rules` provide authenticated display-name editing. `tests/mobile-auth-navigation.test.mjs` and `tests/mobile-auth.browser.mjs` extend the existing regression harness.

#### Verification and Stage 2.6 handoff

- The local regression suite passed 62 tests with 15 environment-dependent skips. All eight Stage 2.3 security cases passed on isolated Auth, Firestore and Storage emulators with the updated rules. Targeted ESLint reported zero errors and warnings. The production build passed with demo Firebase configuration.
- All ten checks in the updated mobile harness passed on loopback Auth and Firestore emulators. Nine Chromium scenarios covered the floating pill and content clearance in English and Kannada at 360px, 390px and 430px, persisted name edits and device preferences, the prayer and Hijri requests for the new city, staff visibility, distinct account destinations, and the existing website and public mobile flows. The API case verified authenticated ownership, strict field validation, direct Firestore write denial, and inactive, disabled and stale-session denials. Use the Stage 2.4 browser command with a Stage 2.5 demo build and the current rules.
- Stage 2.6 should replace the Submitted and Saved placeholders as their server contracts become available. Submitted needs an explicit owner-scoped view for every role, with assignment and staff queues kept on their own authorized routes. Keep the account gate and canonical tab paths. Staff dashboards, email changes, account deletion, password recovery, and notification delivery remain deferred.
- Verify native safe-area insets, keyboard behavior, and persistence on a physical Android device. The preferences currently apply only to the current browser or WebView installation.

### Stage 2.6 submitted questions and saved content

- `/app/submitted` lists submissions by their stored `userId`. `/app/submitted/[id]` shows an individual question and its released answer when available. The read-only `GET /api/workflow/submitted` uses the same Q&A workflow records and verifies the Firebase token and exact owner UID for each request, including staff accounts. It returns only the submitted text, timestamp, user-facing status and, on detail reads, the public answer. An answer must come from the live, visible catalogue record linked to the finalized submission. An unpublished or withdrawn answer stays out of the response. Historical guest submissions remain without an owner.
- `/app/saved` filters All, Q&A, Articles and DigiPaper. Save controls live on the existing mobile Q&A answer, article/Hadees and DigiPaper readers. Q&A answers gain a deep link to the existing answer screen. The controls show the current state, block repeat clicks while writing, and keep the previous state if a request fails. Signing in from a reader returns to that reader. The current mobile language follows the user through the library and readers.
- The server stores `users/{uid}/bookmarks/{hash}` with only `type`, `contentId` and `createdAt`. The ID is a deterministic SHA-256 hash of the type and ID. Articles use the parent document ID and resolve the current slug when opened. Q&A and DigiPaper use their catalogue document IDs. Repeating a save leaves the original bookmark and timestamp in place. Deleting a bookmark is idempotent. All reads and writes derive the UID from the verified Firebase session. Account write transactions recheck profile status and the session cutoff.
- The bookmark list reads live catalogue metadata and suppresses missing or restricted items. No answer text, PDF URL, hidden translation, or contact data is copied into bookmark documents. A temporarily unpublished bookmark stays stored and can reappear when the content becomes public again. The API accepts removal by ID even if the item is unavailable. Both lists return at most 20 records per page with stable cursors. A bookmark page can show fewer visible items when some entries have been withdrawn.
- Firestore rules explicitly deny direct bookmark reads and writes. Direct Q&A submission access stays denied. The existing `qna_submissions` owner/date index serves personal history. Deploy the new `bookmarks` type/date index with the current rules before opening the saved-content filters. Existing staff moderation and publication actions continue through their current endpoints.

#### Changed files

- `src/app/api/workflow/submitted/route.js`, `src/app/api/bookmarks/route.js`, `src/lib/{bookmarkContent,contentIdentifiers,contentVisibility,personalPagination,releasedQna}.js`, `firestore.rules`, and `firestore.indexes.json` implement the protected reads, persistence and visibility checks.
- `src/app/app/{submitted,saved}/`, `src/app/app/features/account/`, and the mobile auth return-path and navigation components provide the bilingual screens, bookmark controls and active-tab behavior. The homepage cards and floating pill design were preserved.
- `src/app/app/AppHome.jsx`, the mobile article and DigiPaper readers, and the related read handlers add bookmark entry points and check current reader visibility. `tests/mobile-auth-navigation.test.mjs` and `tests/mobile-auth.browser.mjs` extend return-path, emulator and browser coverage.

#### Verification and Stage 2.7 handoff

- The local regression suite passed 63 tests with 15 environment-dependent skips. Targeted ESLint and the Next.js production build passed with demo Firebase settings.
- All 14 tests in the extended mobile harness passed on isolated Auth and Firestore. The API checks cover all four submission roles, historical guest records, draft and finalized answers, cursor pagination, concurrent duplicate saves, cross-session and cross-account access, current content visibility, and inactive, disabled and stale sessions. Chromium covered English and Kannada, the 360px, 390px and 430px layouts, reader-to-login return paths, bookmark failure recovery, the three content readers, and the previous website and mobile workflows. The five separate Stage 2.2 backend security tests also passed. Use the Stage 2.4 browser command with the Stage 2.6 demo build, current Firestore rules and indexes.
- Stage 2.7 can build on the existing staff-only account entry and the verified roles from AuthProvider. Keep personal submissions scoped to the submitter UID and use separate authorized staff queues for assignments and moderation. Staff dashboards, notification delivery, password recovery and account deletion are still pending.
- Verify native Android navigation and PDF viewing on device. The browser suite uses a local PDF viewer fixture and verifies the mobile reader and bookmark controls. Firebase production index activation and the Stage 2.3 migration checks remain deployment prerequisites.

### Stage 2.7 account data audit

| Surface                         | Account data and dependency                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Firebase Auth                   | UID, email, credentials, display name, verification and disabled state, claims, sessions and out-of-band actions. The application must fence access before disabling the account, revoking refresh tokens and deleting the Auth identity. Previously issued tokens and missing-profile fallback require a deletion marker.                                                                                                                                                              |
| Firestore account data          | `users/{uid}` may contain name, username, email, phone and photo URL. `users/{uid}/bookmarks` must be deleted explicitly because removing a parent document leaves descendants. `usernames/{normalized}` reserves names. Registration's UID-keyed challenge and current email pointer can retain raw email. Rate documents use keyed email/IP hashes. Account deletion must release only the target's own reservations and avoid touching a newer registration.                         |
| Access and attribution          | `admins/{uid}`, Auth claims, and deployment UID allowlists may still identify legacy staff. `workflow_audit` keeps actor and target UIDs and may contain invited email addresses. Calendar configuration, sightings, history and notification events can retain staff actor UIDs. Staff and legacy grants require manual review.                                                                                                                                                        |
| Q&A                             | `qna_submissions` stores owner UID, names, contact details, original text, workflow state, assignee UID/name and published item links. `history` and `responses` contain actors, reasons or email-derived records. `qna_items` may contain copied contact fields, editorial text and a submission link. Deleting a submission outright can break published-answer linkage and catalogue visibility. Guest submissions have no verified UID and cannot be matched by email for deletion. |
| In-app and future notifications | `notifications` identifies the recipient UID and may include question text. Existing workflow writes can otherwise recreate inbox records after cleanup. Shared Hijri notification events use staff audience/actor data. There is no current device-token collection. Future device registration needs an explicit deletion hook and installation-level cleanup.                                                                                                                        |
| Storage and integrations        | Firebase Storage holds editorial assets, including DigiPaper, Calendar, article and Q&A media, with content-based or editor paths. No account-owned Storage namespace or avatar uploader was found. A profile photo URL does not prove object ownership. Resend messages and webhooks, recipient mailboxes, downloaded Q&A exports, provider logs and backups can contain independent personal copies. Account cleanup here cannot erase those copies.                                  |
| Device data                     | Language, location, prayer settings and Firebase client persistence are local to the browser/WebView. They do not establish account ownership. Sign-out clears the Firebase session.                                                                                                                                                                                                                                                                                                    |

**Proposed retention policy for approval.** Preserve approved public question and answer text, stable IDs and publication links. Remove direct contact data and replace owner and contributor references only under an approved rule for each private submission, published item, assignment and history record. Review free text, message mirrors, webhook payloads, exports and backups separately. Decide how to handle unpublished submissions, audit retention, legal holds and erasure requests for published text before opening deletion. Keep guest records out of account matching. Until this policy is approved, exercise deletion only in isolated emulators and leave Q&A records unchanged.

### Stage 2.7 password recovery and gated account deletion

- Website and mobile sign-in now link to English/Kannada recovery screens. A well-formed request gets the same HTTP 202 response whether the address is active, missing, disabled or rate-limited. Transactional counters enforce a 60-second cooldown, five requests per address per hour and twenty per client IP per hour. The counters store keyed digests. The server looks up the account and sends the email after responding. It only sends to eligible accounts.
- Firebase issues the single-use password-reset code. The configured application origin supplies the website or mobile confirmation URL. The code travels in the URL fragment and is removed from the address bar before the user completes the form. The Firebase SDK verifies the code and applies the new password. The mobile sign-in continuation accepts the existing mobile allowlist and returns users to their requested screen after they sign in. Website users return to website sign-in. [Firebase email action links](https://firebase.google.com/docs/auth/admin/email-action-links?hl=en) [Firebase custom handlers](https://firebase.google.com/docs/auth/custom-email-handler/)
- Profile offers password management and a separated Delete account entry. The deletion page explains the session, account data and Q&A consequences. The confirmation form and API require explicit emulator enablement, a demo project and loopback Auth and Firestore hosts. The production UI explains the restriction. In the emulator, the form reauthenticates with the current password and requires typing `DELETE`. The API accepts only self-service requests with a recent Firebase sign-in within five minutes. It checks current role, legacy membership, allowlists and privilege claims before accepting.
- Acceptance atomically blocks the profile and creates an `account_deletions/{uid}` job. The worker disables Firebase Auth and revokes refresh tokens before removing bookmarks, private inbox records, username reservations, the UID-bound registration challenge and its pointer if it still points to that challenge. It calls a scoped cleanup hook for the reserved `users/{uid}/notification_devices` subcollection. It then deletes Auth and the profile, leaving a minimal job marker that prevents stale profile recreation. Retrying either cleanup phase is idempotent. Workflow account mutations cannot reactivate a pending deletion. Q&A submission and in-app inbox writers check the deletion fence, and published-answer email is skipped for a fenced owner. Purging existing provider messages or handling already-dispatched mail needs separate operational work.
- Firestore rules deny direct access to deletion jobs and recovery counters. Firestore and Storage active-profile checks reject pending deletion. Existing Q&A submissions, answers, assignments, histories and audit records follow the audit and proposed retention policy above. The production deletion gate remains closed.

#### Changed files

- `src/app/{forgot-password,reset-password}/`, `src/app/app/{forgot-password,reset-password}/`, both sign-in screens, `src/components/{PasswordRecovery,WebsitePasswordRecovery}.jsx`, and `src/app/app/features/auth/MobilePasswordRecovery.jsx` implement recovery in both surfaces.
- `src/app/api/auth/{password-recovery,account-deletion}/route.js`, `src/lib/{passwordRecovery,accountDeletion,accountDeletionAvailability,accountSecurityCopy,email}.js`, and `scripts/retry-account-deletion.mjs` implement recovery delivery, the deletion job and trusted retry.
- `src/app/app/delete-account/`, `src/app/app/features/account/{MobileProfileScreen,MobileDeleteAccount}.jsx`, and the mobile return-path allowlist provide the Account section and confirmation. `src/lib/{authorization,accountAccess}.js`, the profile and Q&A workflow handlers, `firestore.rules`, and `storage.rules` enforce the deletion fence. `tests/account-deletion.test.mjs` and `tests/mobile-auth.browser.mjs` cover the new flows.

#### Verification

- The local regression suite passed 64 tests with 17 emulator- or deployment-dependent checks skipped. The final targeted ESLint run had zero errors or warnings. The Next.js production build passed using isolated demo configuration.
- All 20 checks in the mobile and website harness passed on loopback Auth and Firestore using the fake Resend inbox. They cover uniform known/unknown/disabled recovery, cooldown and hourly limits, invalid and reused codes, session invalidation after reset, safe mobile destination restoration, website reset, both languages at 360px, 390px and 430px, password reauthentication, explicit confirmation and privileged-role rejection.
- The three deletion checks passed in `demo-stage27`, including the environment gate, stale authentication, and injected failures before cleanup and after Auth removal. Tests verified that retry removes the owned records, leaves newer registration pointers and retained Q&A intact, and rejects an old token. All eight Stage 2.3 security cases passed with the updated Auth, Firestore and Storage rules. No production account or mail provider was used.

#### Deployment prerequisites and Stage 2.8 handoff

- Recovery requires the canonical HTTPS `NEXT_PUBLIC_SITE_URL` (or existing fallback `NEXT_PUBLIC_BASE_URL`), the current Firebase Admin credentials and email/password provider, the existing `REGISTRATION_OTP_SECRET`, configured Resend sender credentials and a runtime that supports Next.js post-response work. Verify that ingress supplies a trusted client IP and Resend preserves the reset link fragment. Configure Firestore TTL on `password_recovery_limits.expiresAt` to remove expired counters. Verify Firebase email-enumeration protection for direct provider requests. Registration's existing response for already-registered addresses is a separate surface. [Firebase email enumeration protection](https://docs.cloud.google.com/identity-platform/docs/admin/email-enumeration-protection)
- For an interrupted emulator deletion, run `node scripts/retry-account-deletion.mjs <uid>` from the repository under the same isolated emulator and demo credential environment. The operator uses the UID from the pending job. The job phases are `cleanup`, `delete-auth` and `complete`. Leave the fence in place while retrying. Production needs an approved retention policy, an operational recovery process, explicit review of external data lifetimes, and staging validation before this gate can change.
- Stage 2.8 should carry forward the client decision on private and public Q&A retention, deletion-job monitoring and permanent marker retention. Verify opening the recovery link from an actual Android mail client. Chromium verified the hosted mobile return path. The current WebView has no native app-link registration, so the flow does not automatically open the installed app.

### Stage 2.8 final Phase 2 verification

Stages 2.1 through 2.7 establish the inventory, API guards, authoritative roles and session lifecycle, hosted mobile login and registration, profile and device preferences, personal history and bookmarks, and bilingual password recovery. The account deletion job remains restricted to explicit loopback emulator configuration. The approved mobile homepage and floating navigation are ready for Phase 3 to build on.

#### Security fixes and authorization review

- Q&A search, topic exploration, related questions, website readers and Open Graph previews, and sitemap entries now use the catalogue release checks. Search ranking may use cached embeddings and question text. Each result is re-read and checked against current catalogue visibility and workflow publication before sending any content. Legacy catalogue items retain their supported publication defaults. Public catalogue editor notes remain part of the existing website reader for released items. Staff workflow notes and unpublished answers stay private.
- The website workflow projects regular users' own submissions and resolves answers from the released catalogue. Staff history requires a current admin or superadmin role, or the current assigned Ustaad. A previously assigned, demoted user cannot use a stale assignment to read history. Operation retries check the recorded actor UID and current role before replaying side effects. Staff queues and publication actions continue through the existing workflow.
- Website article lists, detail and related results, the mobile article lists, and anonymous article reactions respect restricted and withdrawn content. DigiPaper lists, previews, readers, the PDF proxy and the legacy calendar page respect those flags. The PDF proxy uses no-store. Firestore public issue rules now reject explicitly restricted or withdrawn documents while allowing public document reads and authorized staff management.
- The legacy Q&A CSV processor and fixture-PDF endpoint now require an admin or superadmin. The route inventory found no further privileged Next.js handler using claims, UID allowlists or legacy membership as a runtime permission. Intentional alternatives are Resend signature and sender verification, scheduler bearer secrets, verified-email registration challenges, and public reads, intake and article reactions. Firestore and Storage rules independently enforce roles for the legacy direct Calendar Issues and DigiPaper writers. These legacy writers have no verification round trip to Firebase Auth on each operation.
- Changed areas include `src/lib/{releasedQna,digiPaper}.js`, `src/app/api/{qa-search,explore-topics,qna,workflow,articles,pdf}/`, `src/app/{qna,digipaper,calendar,sitemap.js}`, `src/components/WorkflowDashboard.jsx`, `firestore.rules`, `firestore.indexes.json`, and the backend and mobile browser suites. DigiPaper counts and pagination now come from visibility-filtered metadata. Profile, personal history, bookmarks, recovery and deletion continue through the shared Stage 2.3 session checks.

#### Final verification

| Status               | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Passed               | Local Node regression run with `node --test --test-isolation=none tests/*.test.mjs` passed 64. It skipped 19 environment-gated checks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Passed               | Five isolated Firebase suites passed 32 checks with zero failures and zero skips. Backend security passed 7, authoritative roles/sessions and Storage passed 8, deletion passed 3, calendar notifications passed 8, and Hijri Stage 1.6 passed 6.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Passed               | The mobile/website suite passed 22 checks against a Next.js production build, loopback Auth and Firestore, and a fixture inbox. This covers registration and OTP failures, credential failures, restoration, logout, safe return paths, recovery caps and uniform responses, and both languages at 360px, 390px and 430px. It also covers personalized data for all four roles, cross-session bookmarks, released content, and the Stage 2.8 website and Firebase boundaries. A targeted rerun verified website reload restoration, logout and return to login when revisiting the protected dashboard. The six additional Chromium calendar checks used mocked API/identity fixtures to cover staff visibility, denied sessions, and touch interactions. |
| Passed with warnings | Targeted ESLint had zero errors. A temporary JSX overlay exercised files the repository config otherwise ignores. Existing warnings concern the Qibla effect dependency and the Open Graph image alt attribute. The isolated Next.js production build compiled and generated 110 static pages.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Failed               | Zero failures on completed final runs. An intermediate browser assertion expected a 404 status for a streamed Next.js not-found page. The final check verifies the noindex response and absence of private content.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Skipped              | Eighteen base-run skips were exercised by the emulator suites. The production Mangaluru deployment fixture remained skipped.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Manually unverified  | Native Android and actual email clients, hosted provider delivery and security settings, production role and Storage inventories, production indexes and CDN behaviour. No production data, settings, email, or account operations were used.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

#### Remaining security risks

| Severity | Risk and release decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Critical | The lockfile pins Next.js 15.3.6 and resolves Sharp 0.34.5 inside Next.js. Vendor advisories identify App Router denial-of-service and source exposure issues, and a critical Sharp-backed image optimization issue on applicable Linux deployments. The app exposes the Next image optimizer for Firebase Storage URLs. Upgrade Next.js, React and the resolved Sharp dependency through a separate dependency release and rerun the production-build and browser matrices before deployment. Production exploitability was not tested. [Next.js App Router security update](https://nextjs.org/blog/security-update-2025-12-11), [Next.js image optimization advisory](https://github.com/vercel/next.js/security/advisories/GHSA-2464-fhr4-w9xw) |
| High     | Storage rules currently allow public reads across the bucket, and existing tokenized URLs may continue to expose drafts or files that were withdrawn. Before handling confidential drafts, inventory public objects and download tokens, then design separate public and private paths, gated previews, a publication transition and old-link revocation. This requires migration and published-link compatibility testing. Avoid putting sensitive files in the existing draft paths.                                                                                                                                                                                                                                                              |
| High     | A mismatched application/rules cutover or a missing superadmin profile can lock out approved operators or leave old authorization pathways serving traffic. Treat the verified role inventory, staged cutover and independent operator recovery as release gates.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Medium   | An Auth-console-only account disable or revocation cannot update the Firestore cutoff used by direct SDK access. Use the account lifecycle or apply a matching Firestore fence during incident response. API calls already use revocation checking. Privileged operations admitted before a fence can finish where their implementation lacks an in-transaction role recheck. Moving legacy direct writers to authorized APIs and adding transaction-level checks where needed are separate architectural work.                                                                                                                                                                                                                                     |
| Medium   | Password recovery returns a uniform response and throttles by email and IP. Legacy registration still explicitly reports an existing address on its send-code endpoint. Closing site-wide enumeration requires a coordinated change to registration response, delivery and existing-account guidance on both surfaces. Separately verify Firebase provider-level enumeration protection and generic sign-in errors in the target project.                                                                                                                                                                                                                                                                                                           |
| Medium   | Signature validation establishes that Resend sent the webhook. Sender allowlisting relies on the From identity supplied by that provider. Verify sender authentication at ingestion and approve the actual inbound sender roster. Broad anonymous search and reactions still merit ingress quotas and monitoring for cost and counter abuse.                                                                                                                                                                                                                                                                                                                                                                                                        |
| Low      | The public Q&A statistic is an aggregate catalogue count. Visibility changes can also increase candidate reads in Q&A search and DigiPaper pagination. Check staging query costs and latency with representative archive sizes before committing to an index or visibility-schema redesign.                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

#### Production deployment checklist and rollback

1. Resolve the framework security advisories and rerun the verification matrix on the patched lockfile. Rehearse the role cutover in staging. Pause privileged role changes, export the effective `users` roles and statuses, `admins` membership, Firebase role claims and disabled flags, and both deployment UID allowlists. Review conflicts against the trusted staff roster and account audit. Backfill only approved profiles using the Admin SDK, preserving disabled and inactive status. Confirm active `superadmin` profiles and fresh sign-in for every approved operator, and test a second operator's recovery access. Retain legacy grant records during the coordinated migration.
2. Apply and wait for READY on the manifest indexes before serving traffic. Check the `bookmarks` type/date filter, the Q&A owner/date and assignment/status/answer-status combinations, the workflow inbox recipient/read/date combinations, and the article publication indexes. The manifest now captures DigiPaper status/type with the archive and latest-issue sort orders. Test archive month and year queries and review target-project indexes before changing any existing definitions. Firebase's emulator executes valid queries without enforcing their production composite indexes. [Firestore emulator differences](https://firebase.google.com/docs/emulator-suite/connect_firestore#how_the_cloud_firestore_emulator_differs_from_production)
3. Prepare the environment. Verify the Firebase project, browser credentials, email/password provider, Admin SDK permissions to read, generate email action links and revoke sessions, and Storage Rules access to the default Firestore database. Confirm canonical HTTPS `NEXT_PUBLIC_SITE_URL` or the existing `NEXT_PUBLIC_BASE_URL` fallback, trusted Firebase authorized domains, and a runtime that executes Next.js post-response callbacks. Verify ingress overwrites client-supplied forwarding headers. Configure Firestore TTL for `password_recovery_limits.expiresAt` and ensure stable `REGISTRATION_OTP_SECRET` and valid `RESEND_API_KEY`. Verify the Resend sender domain and the reset URL fragment through a real provider staging message. [Firebase action link configuration](https://firebase.google.com/docs/auth/admin/email-action-links)
4. Check `RESEND_WEBHOOK_SECRET` against the actual signed `email.received` webhook, the expected Reply-To inbox and inbound mail retrieval. Explicitly set `RESEND_LEGACY_QNA_SENDERS` to the reviewed authorized addresses. Test one signed approved staging reply, rejection for the wrong sender, and retry safety. Keep account deletion unavailable and record the draft-media decision before promotion.
5. Coordinate the application and both Firebase rulesets with privileged traffic paused during any mixed-version window. Deploy website callers with their guarded API handlers. Deploy Firestore and Storage rules together, verify profile-based read/write authorization, then purge cached article, Q&A and PDF responses where withdrawal or an older public handler could leave stale copies. Smoke-test all four roles, stale sessions, anonymous intake, signed email intake, personal ownership and the public readers before reopening privileged traffic. Confirm external Firestore consumers use the public issue APIs for listing if their old queries only constrained publication status.
6. Monitor denied staff requests, Firestore index and rules errors, mailbox delivery failures, and pending revocation operations. Retry failed role changes from Accounts using the existing pending audit. Prefer rolling back presentation or individual behavior while retaining the authoritative roles, cutoffs, audit and rules. For any unavoidable authorization rollback, close privileged traffic, reconcile all legacy grants with the current approved state, preserve disabled/inactive users and deletion markers, and require fresh sessions before reopening. Preserve already-ready indexes during an application rollback. Revocation and later account changes cannot be rolled back by restoring a stale snapshot.

#### Client approvals and manual verification

- Obtain sign-off on private versus published Q&A retention, author attribution and anonymization, staff/audit record retention, third-party email retention, permanent deletion-marker life and the operator recovery process. The gated job keeps Q&A intact. Review public/private Storage migration and the footprint and authorization expectations of the first staff dashboards.
- In staging, use approved fixtures and an owned mailbox to verify actual registration and recovery delivery, browser link opening and one-time use, Firebase authorized domains and provider enumeration behavior, webhook sender verification, proxy/IP quota behavior, and cross-service rules permissions. Confirm real indexes, CDN invalidation and staff fallbacks.
- On an Android device using a staging build, test cold start, resume, offline/online transitions, login and registration in both languages, session persistence across force-close, demotion, deactivation and logout on two devices, and protected return paths. Open a recovery email from the actual mail client. Verify reset, sign-in and return to the hosted mobile route, then explicitly check switching back into the WebView. The current Android manifest has no verified app-link handler. Automatic reopening of the installed app requires future app-link design and verification. Verify the native PDF reader and mobile layout safe area separately.

#### Phase 3 handoff

- Build the mobile staff shell on `AuthProvider`, `authenticatedFetch`, the canonical role and server-side `authorizeRequest`. Treat client role visibility as presentation. Reuse the account lifecycle for role/status changes and clear in-memory staff views whenever the provider loses its eligible session.
- Reuse `/api/admin/hijri-calendars`, `HijriCalendarAdmin.jsx` and `hijri-admin/MoonSightingCard.jsx` for moon-sighting administration. Admins and superadmins can use the day-29 confirmation action. Keep authority setup, anchor and city corrections, and occasion policy under superadmin authorization.
- Reuse `/api/workflow`, `WorkflowDashboard.jsx` and existing server state transitions for assigned Ustaad queues, drafting, revisions, review, publishing, staff history and inbox. Reuse `/api/workflow/submitted` for UID-owned personal history for all roles. Scope mobile actions by assignment and allowed transition on the server. Keep legacy direct content writers, delivery, and deletion activation outside the dashboard scope until their outstanding decisions are approved.

## Phase 3 · Mobile staff workflows

### Stage 3.1 mobile staff dashboard and moon sighting

- `/app/staff` uses the verified active profile from `AuthProvider` through the shared mobile account gate. Signed-out visitors return through mobile sign-in. Regular users are routed to Profile. Ustaads have a role-specific dashboard shell. Admins and superadmins see the shared calendar manager. The calendar view remounts when the eligible user or role changes. An HTTP 401 or 403 clears the mobile calendar view and the shared authenticated fetch triggers a profile recheck.
- The mobile manager displays configured authority names, mapped cities, the current Hijri date, the upcoming month, day-29 eligibility, and the resulting Gregorian rollover date. Before confirmation it explains the automatic 30-day completion and, during day 29, previews the earlier start. Confirmation uses the shared review dialog. History is paginated and appears within the authority's card, with the event time and the recorded start date for sightings. English and Kannada cover the controls and states. Names come from configured authority and city records.
- Both surfaces use `/api/admin/hijri-calendars` with centralized authorization. The existing day-29 validation, transaction, audit and month-scoped notification event remain authoritative. Calendar setup, anchor and city mapping, rollover and occasion policy, and historical corrections are administered on the website.

#### Changed files

- `src/app/app/staff/page.jsx` and `src/app/app/features/staff/MobileStaffDashboard.jsx` replace the account placeholder with the reusable staff layout and Profile back link. `src/app/app/features/account/mobileAccountCopy.js` supplies the staff labels, and the superseded `MobileAccountPlaceholder.jsx` was removed.
- `src/components/HijriCalendarAdmin.jsx`, `src/components/hijri-admin/{MoonSightingCard.jsx,controls.jsx,mobileCopy.js}` and `src/lib/hijriDateLabel.js` share the calendar interactions and date formatting with the website and supply the mobile presentation.
- `tests/mobile-auth.browser.mjs` adds the emulator-backed staff dashboard and calendar scenarios. This document records the implementation and handoff.

#### Verification

- The local Node regression run passed 64 tests with 19 environment-gated skips. The loopback Firestore suites passed 14 calendar notification, automatic rollover and occasion tests. The account access and backend security suites passed 14 additional checks with the Storage-only check skipped.
- The mobile and website account Chromium suite passed all 25 checks against a demo production build, Firebase Auth and Firestore on loopback, and fixture authorities. All six website calendar Chromium checks passed. The final runs had zero failures. Earlier runs identified a missing loopback URL in the recovery fixture and an overly broad authority-card selector in the new checks. Both were corrected before the full rerun.
- The staff Chromium scenarios use the same isolated build and emulators. They cover admin and superadmin confirmation, regular user and Ustaad denial, revocation, inactive profiles and demotion during an open dashboard session. They verify premature rejection, day 29, day 30 and the subsequent automatic start, independent authorities, concurrent writes, one audit and notification event per confirmed authority-month, and shared mobile and website state. The layout matrix exercises English and Kannada at 360px, 390px and 430px, including the review dialog, 44px touch targets, Profile navigation and the floating pill. Loading, retry and empty states use intercepted error and empty responses.
- Targeted ESLint including JSX and the production build passed. The build used demo Firebase credentials and a loopback site URL. The browser commands are `node --test tests/mobile-auth.browser.mjs` and `node --test tests/hijri-calendar-admin.browser.mjs`. The first uses the `demo-stage24` Auth and Firestore project and `MOBILE_AUTH_BUILD_DIR`. The second uses `HIJRI_TEST_URL` and fixture identity and calendar responses. Both accept `PLAYWRIGHT_MODULE`. All calendar changes in verification were made only to isolated fixtures.

#### Outstanding work and Stage 3.2 handoff

- Stage 3.2 can add assigned Ustaad and administrative Q&A workflow modules to `MobileStaffDashboard`. Use the existing workflow API and its assignment, role and transition checks. Keep UID-owned personal history on the existing Submitted screen. Cover session loss and assignment changes while a queue or draft is open.
- Q&A management, Ustaad answering, notification scheduling and delivery, and native Android device verification remain outstanding. Mobile history exposes a summary of the recorded events. Full audit details and the existing correction workflow are available on the website.
- Carry forward every Phase 2 production deployment and rollback prerequisite, client decision and manual staging check in Stage 2.8. Stage 3.1 did not use live accounts or calendar records.

### Stage 3.2 mobile Admin dashboard and Q&A management

- `/app/staff` links to `/app/staff/qa` and `/app/staff/moon-sighting`. The Q&A entry shows live counts for questions awaiting review, questions awaiting assignment, and answers awaiting review. The role-aware gate, Profile back link, masthead, and floating navigation cover the landing page and subpages. Ustaads retain their staff landing page. Admin and superadmin permissions come from the verified active profile and the server.
- The Q&A queue filters by the existing status and paginates in groups of 12. The URL preserves the status and page. Returning from a detail view also restores the list scroll position when browser session storage is available. List responses project the original preview, date, state, and assignee display name and omit structured submitter contacts, draft answers, and account records. The existing staff backend has no text search across submissions.
- A question detail shows the preserved original, bilingual editorial fields, contributor, review comments, and paginated audit history. Admins can save corrections, approve or reject intake, assign or reassign, save edits to submitted answers, request revisions, reject answers, and approve for publication. Consequential actions show a confirmation. Reasons and missing language fields are checked before submission. The contributor's original answer language is preserved.
- The admin projection is part of the existing `/api/workflow` handler. Mobile and website use the same records, audit history and notifications. Both editors send the revision they reviewed. The server checks the question update time and the current actor profile in the write transaction and uses the recorded operation when a request is replayed. Assignment also checks the selected contributor's eligibility and profile revision.
- Publication generates the required embedding before writing. The catalogue entry, the submission's published status and reference, and the approval and publication events commit in one transaction. A concurrent edit or different publication request cannot replace the winning content. Successful retries reuse the existing publication identity and notification keys. Previously interrupted publications can be resumed from eligible records with their existing publication IDs.
- The Moon Sighting card now shows the authority-local Gregorian day-29 opening date and its opening time when the policy supplies it. It labels the start with a confirmed sighting and the automatic 30-day start separately. Confirmation and history still use the shared calendar manager and API. The Mangaluru verification fixture reproduces 26 Jumadil Akhir 1448 on 6 December 2026, day 29 on 9 December, and the two Rajab start dates on 10 and 11 December. These dates come from the fixture anchor and rollover policy.

#### Existing workflow states and transitions

| Current state                                                                              | Action and requirements                                                                                                                                                                            | Result                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pending_review`                                                                           | Admin or superadmin saves or approves both corrected question languages, or rejects with a reason.                                                                                                 | Save keeps the state. Approval sets `approved`. Rejection sets `rejected` as a closed submission.                                                                                                            |
| `approved`, `assigned`, `revision_requested`, or `rejected` with `answer_status: rejected` | Admin or superadmin selects an active, enabled Ustaad. A superadmin may assign to their own eligible account.                                                                                      | `assigned`. Reassignment records both contributors. Reassigning a rejected answer clears its rejected answer status.                                                                                         |
| `assigned`, `revision_requested`, or a rejected answer                                     | Only the assigned Ustaad or superadmin can save a draft or submit a complete bilingual question and answer. Website answering can use optional machine translation, which the contributor reviews. | A draft uses `assigned` with `answer_status: draft`. Submission uses `answer_submitted` with `answer_status: submitted`. An assigned superadmin can use the existing direct-publication path on the website. |
| `answer_submitted` or `revision_requested`                                                 | An admin or superadmin can save editorial changes.                                                                                                                                                 | Current workflow state is retained and the edit is audited.                                                                                                                                                  |
| `answer_submitted`                                                                         | An admin or superadmin requests revision or rejects the answer with instructions or a reason.                                                                                                      | `revision_requested` or `rejected` with the matching answer status. A rejected answer remains eligible for reassignment or resubmission.                                                                     |
| `answer_submitted`                                                                         | An admin or superadmin approves both corrected question and answer versions. Embedding generation must succeed.                                                                                    | `published` with a released catalogue reference. The owner-facing Submitted view shows an answered question and resolves its answer through the release checks.                                              |

Intake preserves the original question, attempts translation, records the submission and creates staff inbox notices. Assignment and reassignment notify the affected contributors. Answer submission, revision and rejection use the existing staff notifications. Existing status email for eligible anonymous submissions and final answer email for opted-in submissions remain in the workflow. Publication records the existing owner and contributor notices. The site has a WhatsApp intake link. The audited workflow has no WhatsApp dispatch action. Provider email delivery and its existing error handling remain separate from the publication transaction.

#### Changed files

- `src/app/app/staff/` adds Q&A, question detail and Moon Sighting routes. `src/app/app/features/staff/` supplies the shared staff layout, navigation, bilingual queue and editorial screens.
- `src/app/app/AppNavigation.jsx` and `src/app/app/features/auth/mobileAuthNavigation.js` extend the existing pill and protected return paths to the staff subpages.
- `src/app/api/workflow/route.js`, `src/lib/{qnaWorkflow,staffWorkflow}.js` and `src/components/WorkflowDashboard.jsx` share the current workflow, optimistic revision checks, and atomic release across surfaces.
- `src/lib/hijriCalendarAdmin.js`, `src/components/HijriCalendarAdmin.jsx` and `src/components/hijri-admin/{MoonSightingCard.jsx,mobileCopy.js}` supply the opening time and both rollover scenarios using the existing authority policy.
- `tests/mobile-auth.browser.mjs` and `tests/hijri-calendar-admin.test.mjs` cover the new workflow, navigation and dates using isolated fixtures.

#### Website-only scope and limitations

- Manual catalogue entry, article creation and publication, DigiPaper upload, Namaz timetables, calendar authority and city configuration, historical corrections, and staff accounts and roles stay on the website.
- Ustaad drafting, translation and answer submission, including direct answering by an assigned superadmin, stay on the website until Stage 3.3. Staff text search and mobile push delivery are outside this implementation. The existing email provider and notification inbox still handle their existing side effects.
- Existing Phase 2 production deployment, rollback, provider, account and native Android prerequisites continue to apply.

#### Verification

| Check                              | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Local regression                   | `node --test --test-isolation=none tests/*.test.mjs` passed 65 with 19 environment-gated skips. The new calendar fixture verified the opening timestamp and the earlier and automatic start dates.                                                                                                                                                                                                                                                     |
| Firebase emulators                 | Passed 14 calendar notification and rollover tests plus 14 account-access and backend security tests. The Storage-only test was skipped because these runs used Auth and Firestore.                                                                                                                                                                                                                                                                    |
| Chromium                           | Passed all 28 mobile and account scenarios and all six website calendar scenarios. The mobile run included long English and Kannada questions and answers at 360px, 390px and 430px, filter and scroll restoration, touch targets, safe-area and pill spacing in Chromium, action confirmations, form validation, and session loss.                                                                                                                    |
| Workflow integration               | On loopback Auth and Firestore, verified both administrator roles, denied regular users and Ustaads, assignment ownership, mobile and website reassignment, revision, rejection, concurrent edits and publications, duplicate requests, audit and notice deduplication, owner status, and public release. A deliberately failed embedding created no catalogue entry. The test also exercised the existing website superadmin direct-publication path. |
| Targeted lint and production build | ESLint with JSX enabled passed. The unchanged-provider production build with demo credentials compiled and generated 112 static pages. The Chromium publication tests used an isolated copy with deterministic Vertex and Gemini fixtures. Resend was redirected to a loopback inbox. No live calendar or Q&A records or external deliveries were used.                                                                                                |
| Intermediate failures              | The first Chromium run selected an older fixture in the layout check and found that populated editorial fields needed explicit label associations. The corrected full run had zero failures.                                                                                                                                                                                                                                                           |
| Manual checks outstanding          | Native Android safe-area and back-stack behavior, production provider delivery, and the existing Phase 2 deployment prerequisites remain open.                                                                                                                                                                                                                                                                                                         |

#### Manual verification checklist and Stage 3.3 handoff

- In staging on Android, verify both staff entries and Profile navigation, sticky pill clearance and safe-area insets, long English and Kannada text, filter and page restoration, and revocation while editing or reviewing a question.
- Use an approved test question and two eligible contributors. Compare assignment, answer submission, revision, rejection, and publication across website and mobile. Confirm one catalogue entry, a complete audit, one notice per recipient, and release to the owner and public readers only after publication. Check provider email using an owned staging inbox.
- Check dates and opening time for a fixed-clock authority and one with supplied rollover times. Confirm the availability, review dialog, history and resulting dates around the day-29 boundary using staging fixtures.
- Stage 3.3 should reuse the staff layout and existing assigned-Ustaad workflow. Link only assigned work to the signed-in contributor and honor the current assignment on every answer request. Use the existing draft, translation-source, bilingual correction and answer fields, revision comments, submit-for-review, inbox, and history behavior. Test reassignment or role loss while a draft is open, retry safety, and preservation of entered text when translation fails.

### Stage 3.3 mobile Ustaad dashboard and answering

- The Ustaad home at `/app/staff` shows counts and links for questions awaiting answers, drafts, revisions, answers under review, and completed work. `/app/staff/assignments` paginates the current contributor's assignments. The status filter and page travel in the URL and the tab restores queue scroll when available. A list row shows the original question preview, state, assignment date when recorded, and a revision indicator. The mobile projection omits submitter contact fields.
- `/app/staff/assignments/[id]` shows the original question, corrected English and Kannada versions, both answer versions, the optional original answer language, the current administrative revision or rejection comment, and paginated workflow history. The editor keeps multiline Unicode text in the existing plain-text fields. Optional translation uses the same website translation API and preserves already-entered text. A failed translation leaves both fields intact.
- The mobile contributor view uses the existing `/api/workflow` route and the same submission, audit and inbox records as the website. The server requires an active Ustaad role and the current assignment. Mobile contributor writes admit only `save-answer` and `submit-answer`. An Ustaad cannot approve, publish, reassign or open another contributor's work. Read-only history checks assignment ownership in the same Firestore snapshot as its events. Stage 3.2's administrator and assigned-superadmin website permissions continue to apply.

#### Existing fields and transitions

| Queue or action                        | Existing state and behaviour                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Questions awaiting answers             | `assigned` without `answer_status: draft`. The list includes legacy rows with null or missing answer status.                                                                                                                                                                                                                                                                                                                                    |
| Answers in progress                    | `assigned` with `answer_status: draft`.                                                                                                                                                                                                                                                                                                                                                                                                         |
| Questions requiring revision           | `revision_requested` and rejected answers with `answer_status: rejected`. The existing workflow allows them to be edited or resubmitted.                                                                                                                                                                                                                                                                                                        |
| Answers awaiting administrative review | `answer_submitted`. The contributor can read the answer and its history.                                                                                                                                                                                                                                                                                                                                                                        |
| Completed assignments                  | `published` for the current assignee. The editor is read-only and links to the released answer.                                                                                                                                                                                                                                                                                                                                                 |
| Save draft                             | An eligible assignee can leave fields unfinished. The API writes `question_corrected_en`, `question_corrected_kn`, `answer_en`, `answer_kn` and optional `answer_language`, preserving the original question and recording `answer_draft_saved`. The existing transition sets `assigned` and `answer_status: draft`, including when a contributor saves partway through a revision. Existing revision instructions remain visible on the draft. |
| Submit or resubmit                     | The existing API requires the corrected question and answer in both languages and accepts an optional original language. Confirmation sends the same fields and sets `answer_submitted` with `answer_status: submitted`. The API audits the transition and notifies eligible administrators with the existing operation-scoped inbox keys.                                                                                                      |
| Administrative review                  | Admins can request a revision with instructions or publish through the Stage 3.2 transaction. The current contributor receives the existing notices. Public readers and the submitter's answer view continue to use release checks.                                                                                                                                                                                                             |

#### Draft recovery and concurrent editing

- A server draft becomes visible on both surfaces after a successful save. Unsubmitted browser edits and the current request identifier are kept in that tab's session storage under the authenticated user and assignment. The editor displays the copy only after the server verifies assignment ownership. In-app links warn before leaving. Reloads and supported browser history traversal use the browser's navigation protections. Tab closure or operating-system eviction can remove the local copy. A failed storage write is shown while the in-memory copy is still available.
- Mobile and website send the revision they opened. The transaction checks the record version and actor's current profile. Reassignment or a newer edit prevents the old write. A conflict leaves the user's text intact. After loading the latest version, the editor displays both copies and requires an explicit choice before rebasing the local text. An ambiguous request can be retried with the same operation ID and the API deduplicates its audit and notification writes.
- Submission search remains outside scope. The new interface uses the existing inbox side effects and has no new provider delivery flow. Native Android keyboard, safe-area, Back and tab-eviction behaviour still require staging verification.

#### Changed files

- `src/app/app/staff/assignments/` adds the Ustaad queue and detail routes. `src/app/app/features/staff/` adds the Ustaad summary, assignment editor, tab draft recovery and English/Kannada copy. Staff route matching carries the existing navigation pill and authentication return path to both screens.
- `src/app/api/workflow/route.js` and `src/lib/ustaadWorkflow.js` supply the assignment-scoped projection, counts and history access. `src/lib/qnaWorkflow.js` supplies the shared editability rule also used in `src/components/WorkflowDashboard.jsx`.
- `tests/mobile-auth.browser.mjs` and `tests/mobile-auth-navigation.test.mjs` cover the assignment lifecycle and protected routes.

#### Verification

| Check                         | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node regression               | 66 passed with 19 environment-gated skips. Protected return paths preserve the Ustaad queue filter and page; invalid assignment paths return to Profile.                                                                                                                                                                                                                                                                                                                                     |
| Firebase emulators            | 14 calendar tests and 14 account-access and security tests passed on loopback. The Storage-only case was skipped because these runs used Auth and Firestore.                                                                                                                                                                                                                                                                                                                                 |
| Chromium                      | All 31 mobile and account scenarios and all six website calendar scenarios passed. The Ustaad matrix checked both languages at 360px, 390px and 430px, long multiline answers, touch targets, pill clearance, filtering and scroll restoration. The complete fixture flow covered user intake, admin approval and assignment, website and mobile drafts, revision instructions after another draft save, resubmission, and admin publication.                                                |
| Draft and permission recovery | Verified a failed translation and draft save, canceling and accepting in-app navigation, restoring the tab copy, explicit conflict resolution against a newer website edit, and reauthentication after revocation. A lost successful submission response could be retried with its original ID. Audit and notification counts stayed one per operation. Reassignment, inactive status and demotion blocked stale actions. The owner and public could only read the answer after publication. |
| Lint and build                | Targeted JSX ESLint passed. The standard production build with isolated demo settings generated 113 static pages. The end-to-end build used deterministic translation and embedding fixtures and a loopback email inbox. All workflow and notification writes stayed in the emulators.                                                                                                                                                                                                       |
| Intermediate failure          | The first broad run had one existing Admin session test time out when revalidation removed its Refresh button before a tap. The test now triggers the shared focus revalidation explicitly, and the final run passed.                                                                                                                                                                                                                                                                        |
| Manual checks outstanding     | Native Android keyboard, safe areas, hardware Back, WebView storage and background/resume, and the existing staging provider checks.                                                                                                                                                                                                                                                                                                                                                         |

#### Manual verification and Stage 3.4 handoff

- Keep the complete Stage 3.2 manual verification checklist and Phase 2 deployment prerequisites. On a staging Android device, verify Gboard and Kannada/English input, keyboard focus and scrolling, pill and safe-area clearance, hardware Back, background/resume, and recovery after session expiry or reassignment. Verify how the host WebView behaves when the tab is evicted or storage is disabled.
- Repeat an end-to-end fixture assignment with an admin and two Ustaads. Check draft visibility in both surfaces, revision instructions after saving a revision draft, conflicted edits, rejected writes by a previous assignee, one submission audit and notice per operation, and owner/public answer visibility after publication.
- Stage 3.4 should start from the current active superadmin role and website permissions. Keep the existing assignment-to-self and direct-publication safeguards, atomic release, role lifecycle checks and audit. Review which superadmin operations are approved for mobile before exposing them. Preserve the Ustaad assignment boundary, Stage 3.2 editorial flow, client approvals and maintenance-window requirements.

### Stage 3.4 mobile Superadmin dashboard and direct publication

- The existing role-aware dashboard uses the verified Superadmin role and the localized Superadmin title. It retains the Admin Q&A Management queue, editorial review, assignment and reassignment, revision and rejection, approval and publication, and Q&A history. Moon Sighting still uses the shared manager for day-29 confirmation and history.
- The Q&A detail's existing contributor picker includes the signed-in eligible Superadmin as “You.” The existing assignment API checks the target's active profile and enabled Firebase account. A Superadmin can assign to their own account or an eligible Ustaad. The shared answer editor appears on an editable self-assigned question. It uses the Stage 3.3 bilingual fields, optional translation, original answer language, draft recovery and version checks. The regular editorial action to save edits on a revision remains available.
- “Publish answer” confirms release of both languages through the existing assigned-Superadmin `submit-answer` transition. The workflow requires both corrected questions and both answers. The existing embedding requirement, release transaction, publication reference, audit events and notification keys still apply. Submission stages the selected revision before publication. An interrupted attempt can retry its original operation. An older operation cannot release a newer staged answer or claim a different operation's release. Previously staged website answers remain recoverable when the recorded attempt matches the saved answer.
- The staff API allows the contributor save and submit actions for the verified Superadmin on their current assignment. The Ustaad endpoint retains its separate assignment-scoped permissions. Other administrators continue reviewing and publishing submitted answers through the existing editorial transition. Mobile and website use the same records.
- The dashboard displays a short website administration note in English and Kannada. User and staff account management, role changes and deactivation, calendar authority configuration, historical moon-sighting corrections, Namaz timetables, manual catalogue Q&A creation, article and DigiPaper management, and notification configuration stay on the website.
- The changes are in the existing mobile staff components, `/api/workflow` and `tests/mobile-auth.browser.mjs`. The shared editor now lives in `AssignmentEditor.jsx`. The Superadmin tab draft uses a role-scoped key. Native WebView storage, keyboard and lifecycle behavior remain staging checks.

#### Verification

| Check                                   | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node regression                         | 66 passed with 19 environment-gated skips.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Firebase emulators                      | 14 calendar and notification checks and 14 account-access and backend security checks passed on loopback. The Storage-only test was skipped. The account and backend suites require their own demo project IDs and passed when started with those IDs.                                                                                                                                                                                                                                                      |
| Targeted Chromium                       | Eight mobile scenarios and two website Calendar scenarios passed across focused runs. The final publication run passed the Admin workflow and both Superadmin scenarios. Coverage included role-specific entry, inherited Moon Sighting, Admin and Ustaad workflows, bilingual self-assignment and direct publication, a lost success response, blocked stale and unauthorized requests, failed embeddings, concurrent writes, audit and notice deduplication, and release to the owner and public readers. |
| ESLint and production build             | Targeted JSX ESLint passed. The standard build compiled and generated 113 static pages with demo Firebase settings. The Chromium fixture build used deterministic translation and embedding and a loopback email inbox.                                                                                                                                                                                                                                                                                     |
| Browser issue found during verification | The review panel and history shared a React key. A question refresh could leave stale fields and dialogs attached. The two components now use distinct keys and the Admin editor captures each textarea value before scheduling its state update.                                                                                                                                                                                                                                                           |

#### Stage 3.5 final dashboard verification checklist

- [x] Run the combined mobile authentication, account and staff Chromium suite and the full website Calendar Chromium suite against isolated fixtures. Include the public, profile, saved content, recovery, navigation and website layout scenarios and the complete English/Kannada 360px, 390px and 430px staff layout matrix.
- [x] Verify Profile and protected deep links for signed-out visitors, regular users, Ustaads, Admins and Superadmins. Check session expiry, logout, demotion, disabled and inactive users, revocation across fixture sessions and loss of access with a dashboard or draft open. Repeat the staging two-device check below.
- [x] Complete editorial lifecycle and two-Ustaad reassignment fixtures across mobile and website. Include intake, draft/translation failure, revision and rejection, normal approval and release, and one publication plus its audit and notices. Run Superadmin self-assignment and direct publication. Confirm that concurrent or retried requests preserve the winning answer and that owner/public visibility begins at release.
- [ ] Check both administrator roles on staging Moon Sighting around the day-29 window, with fixed and supplied boundaries, closed-window denial, automatic rollover, earlier confirmed rollover and shared audit history. Confirm the website administration note and check that the designated advanced operations are available to the authorized roles through the website.
- [ ] Verify native Android keyboard and Kannada input, safe areas and floating navigation, hardware Back, filter and scroll restoration, background/resume, offline recovery, WebView storage and session handling, and app links as described in the earlier staging checks.
- [ ] Carry forward the Stage 2.8 deployment, rollback, security and provider prerequisites, the earlier manual verification checklists, client approvals and maintenance-window requirements. Include the Storage rules check and approved staging delivery, real indexes and cache invalidation before release.

### Stage 3.5 final staff dashboard and Q&A verification

Stages 3.1–3.4 share the verified profile, app shell, administrative Q&A and Moon Sighting surfaces, and the assignment editor. Both surfaces use the same Q&A and authoritative calendar records. The verification suite now follows one signed-in mobile submission through mobile editorial review, assignment and revision, website and mobile drafting, mobile publication, and the owner's bilingual released answer in Submitted. Separate fixtures cover rejection, reassignment, direct Superadmin publication, and blocked access.

#### Final mobile role and permission matrix

The mobile account and staff screens require a verified Firebase session and active profile. The API grants staff privileges from the canonical Firestore role. A valid token without a profile has regular-user scope after the account deletion check. Legacy claims, membership documents and UID lists grant no staff privileges. Expired, revoked and Firebase-disabled sessions are denied. Inactive profiles, deletion and revocation fences, and assignment or role changes also block the affected operations.

| Surface or operation                                                 | Regular user                                                                         | Ustaad                                                                                                     | Admin                                                                                                                                              | Superadmin                                                                                                                                                         |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Public app content, question intake, Profile, Submitted and Saved    | Public browsing and intake. Own account data and released answers through Submitted. | Same personal scope.                                                                                       | Same personal scope.                                                                                                                               | Same personal scope.                                                                                                                                               |
| `/app/staff`                                                         | Returns to Profile.                                                                  | Ustaad dashboard.                                                                                          | Admin dashboard.                                                                                                                                   | Superadmin dashboard.                                                                                                                                              |
| `/app/staff/assignments` and `view=ustaad`                           | Denied.                                                                              | Own current assignments and paginated history. Save draft, translate and submit for review where eligible. | Denied.                                                                                                                                            | Denied. Self-assigned work opens in Q&A Management.                                                                                                                |
| `/app/staff/qa` and `view=staff`                                     | Denied.                                                                              | Denied.                                                                                                    | All workflow submissions and Q&A history. Review intake, assign an eligible Ustaad, edit, request revision, reject, and publish submitted answers. | Same editorial operations. Can also self-assign, save an answer draft and directly publish an eligible current self-assignment.                                    |
| `/app/staff/moon-sighting` and authoritative calendar administration | Denied.                                                                              | Denied.                                                                                                    | View authority dates and history. Confirm during the authorized day-29 window.                                                                     | Same mobile scope. Website authority configuration, city mappings, historical corrections and occasion configuration require Superadmin.                           |
| Advanced administration                                              | Denied.                                                                              | Denied.                                                                                                    | Existing website scope, including Ustaad account status and session remediation, Ustaad invitations and authorized content tools.                  | Existing website scope, including eligible account role/status changes and session remediation. Superadmin role provisioning has no account-management transition. |
| Q&A inbox API                                                        | Own UID-scoped records only.                                                         | Own UID-scoped records only.                                                                               | Own UID-scoped records only.                                                                                                                       | Own UID-scoped records only.                                                                                                                                       |
| Legacy Storage access                                                | Existing public reads. Writes denied.                                                | Existing public reads. Writes denied.                                                                      | Existing public reads. Writes require an active profile and current session cutoff.                                                                | Same Storage rule as Admin.                                                                                                                                        |

Signed-out staff routes require sign-in and preserve an allowed return path. Guest intake remains available. The website retains account and staff management, role changes, deactivation, authority setup and correction, Namaz timetables, manual catalogue Q&A, article and DigiPaper management and notification configuration under the existing role checks. The browser staff matrices exercise the approved layouts, localized role titles, protected routes, long content, input validation, error states, draft and list restoration, and navigation clearance.

#### Verification

| Area                        | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node regression             | 66 passed and 19 environment-gated checks skipped in the base command.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Isolated Firebase           | 32 checks passed across the account-access, backend security, account-deletion and two Hijri suites. The Storage check ran against the Firebase Storage Rules emulator and real emulator-backed profile lookups. It verified public reads, writes for both administrator roles, denials for guests, regular users, Ustaads, inactive staff and legacy/stale grants, and session fencing through promotion and demotion.                                                                                                                                                                                                                                  |
| Chromium                    | 34 mobile/account/staff scenarios and six website Calendar scenarios passed across the full suites and focused reruns. The layout matrix covers all four roles in both languages at 360px, 390px and 430px. The Q&A lifecycle verified duplicate intake, bilingual release through Submitted, draft recovery, failed translation and embeddings, concurrent publication, stale assignment denial, stable audit entries and one notice per intended operation and recipient. The calendar checks verified authority-local dates and timing, both possible starts, multiple authorities, shared history, role restrictions and the versioned event fields. |
| ESLint and production build | Targeted JSX ESLint passed. The standard Next.js build compiled and generated 113 static pages using demo Firebase settings. The browser workflow build uses deterministic translation and embedding, a loopback email inbox and isolated fixture accounts.                                                                                                                                                                                                                                                                                                                                                                                              |

The full mobile run was followed by focused reruns for two fixture issues. The signed-in intake fixture needed its required submitter details, and the Superadmin test question needed a current creation date to appear on the first populated queue page. The Storage guest fixture now omits the Authorization header. The reruns passed. Stage 3.5 changed verification and documentation only.

#### Remaining risks and deployment gates

- Keep all Phase 1 client approvals and Stage 2.8 security, cutover, rollback, provider and manual requirements. The pinned Next.js, React and Sharp dependency release and its full verification matrix remain deployment prerequisites. Confirm READY indexes, production Firebase identity and Storage rule access, the staff roster, a working independent operator recovery path, and release and withdrawal cache invalidation before opening privileged traffic.
- Storage write rules use the current canonical profile and Firestore session cutoff. Existing Storage reads are public. The public-object and token inventory, protected draft media design and old-link migration are still required before storing confidential material. Firebase Auth console revocation alone does not advance the Firestore cutoff for direct SDK access. Use the account lifecycle or synchronize the cutoff as specified in Stage 2.8.
- Q&A mutations and publication recheck actor and record state in their write transactions. The calendar API authorizes at entry and separately checks the authority revision and confirmation window. A role change after entry and before the calendar transaction remains a case for the existing review of in-flight privileged writes. Check account changes on multiple devices during staging.
- Provider delivery and legacy reply controls need verification with approved senders, an owned staging mailbox, real Firebase action links, proxy quotas and the actual authorized domains. Keep account deletion gated pending its retention decisions. Use the Phase 4 delivery design to address email delivery visibility and retry gaps documented below.

#### Manual staging and native Android checklist

- [ ] Use approved fixture accounts for guest, regular, Ustaad, Admin and Superadmin entry points on the real staging Firebase project. Exercise deep links, staff and owner scoping, two-device logout/revocation, demotion and deactivation, with an assignment open. Rehearse the role cutover and recovery in the approved maintenance window.
- [ ] Complete one mobile-to-website Q&A lifecycle with two Ustaads and both administrator roles. Check bilingual input, rejection and reassignment, one winning publication, audit and notice counts, linked Submitted/public visibility and controlled email delivery using an owned mailbox.
- [ ] On staging calendar fixtures, verify a fixed-clock authority and supplied rollover times across the day-29 opening and closing boundaries. Review both possible Gregorian start dates, including authorities with different local dates, and shared calendar/history across mobile and website. Obtain sign-off for late announcements, corrected sightings, city mappings and source policies.
- [ ] Run an installed staging Android package with the staging WebView target. Cover cold start, force close and resume, offline to online transitions, English and Kannada Gboard input, long multiline text, IME overlap, focus and scroll, floating pill and safe areas, hardware Back, rotated or narrow displays, and filter/scroll restoration. Check tab drafts after resume, storage denial or eviction, session expiry and reassignment.
- [ ] Open recovery email in an actual mail client. Verify the reset and protected return path and the switch back to the WebView. The Android manifest has no verified app links. Keep automatic reopening, the native PDF reader and device-only navigation checks open until exercised on hardware.
- [ ] Complete earlier client approvals for retention and deletion, staff access, draft media, Ramadan Adhan presentation, authority scope, occasion text and schedules, and the Arafah source. Native Android, external provider delivery and production configuration were outside the isolated checks.

### Stage 3.6 mobile navigation and usability

- The floating pill uses the verified active profile from the shared authentication provider. It waits for the initial session check, uses the guest navigation when there is no verified profile, and updates after profile revalidation, session expiry or logout. Home and the existing Profile sign-in entry remain available to guests. The white pill keeps equal-width touch targets, bilingual labels, safe-area spacing and content clearance.
- The Dashboard tab stays active on administrative Q&A lists, question details and Moon Sighting. The Ustaad Assignments tab opens the full assignments list and stays active through filtered lists and the answer editor. From a detail screen, tapping it returns to the originating filter and page and restores the remembered scroll position. The list's Back to staff dashboard link opens the Ustaad summary. The main staff view uses the pill for Profile, and nested screens keep their existing Back destinations. Regular-user Submitted details and the Account & security and deletion screens highlight their parent tab. Staff can still open their personal Submitted and Saved routes, which fall under Profile in staff navigation.
- Profile groups initials, name, email, verified staff role and an icon-size edit action in the identity area. Compact preferences show the current language and city, with the existing language selector and location picker. Account & security and Sign out are the two account rows. The authenticated `/app/account-security` screen links to the existing password reset and deletion flows and preserves the security return path. The existing recent-password check, explicit deletion confirmation, privileged account restrictions, retention policy and disabled production deletion gate apply.
- Dashboard count tiles use the existing URL-backed queues. Each tile, including zero counts, is independently selectable. Counts use the list's creation-date ordering so legacy rows missing the field do not count toward results that the existing lists cannot show. No workflow statuses, transition rules or assignment permissions changed. Answer editors continue to warn before leaving through the pill and recover saved tab drafts.

#### Role-aware pill

| Verified role       | Items in order                  |
| ------------------- | ------------------------------- |
| Guest               | Home, Profile                   |
| Regular user        | Home, Submitted, Saved, Profile |
| Ustaad              | Home, Assignments, Profile      |
| Admin or Superadmin | Home, Dashboard, Profile        |

#### Dashboard shortcuts

| Shortcut                               | Existing destination                      |
| -------------------------------------- | ----------------------------------------- |
| Q&A Management heading                 | `/app/staff/qa` with all statuses         |
| To review                              | `/app/staff/qa?status=pending_review`     |
| To assign                              | `/app/staff/qa?status=approved`           |
| Answers to review                      | `/app/staff/qa?status=answer_submitted`   |
| Moon Sighting                          | `/app/staff/moon-sighting`                |
| Questions awaiting answers             | `/app/staff/assignments?bucket=awaiting`  |
| Answers in progress                    | `/app/staff/assignments?bucket=drafts`    |
| Questions requiring revision           | `/app/staff/assignments?bucket=revisions` |
| Answers awaiting administrative review | `/app/staff/assignments?bucket=review`    |
| Completed assignments                  | `/app/staff/assignments?bucket=completed` |

#### Changed files

- `src/app/app/AppNavigation.jsx` builds the verified-role pill and nested active states.
- `src/app/app/features/account/{MobileProfileScreen,MobileDeleteAccount}.jsx` and `mobileAccountCopy.js` provide the compact layout and localized account navigation. The new `MobileSettingsRows.jsx`, `MobileAccountSecurity.jsx` and `src/app/app/account-security/page.jsx` provide reusable settings rows and the dedicated screen.
- `src/app/app/features/auth/{MobileAuthUI,MobilePasswordRecovery}.jsx` and `mobileAuthNavigation.js` provide labeled back navigation, a compact sign-out row and the approved security return path.
- `src/app/app/features/staff/{MobileStaffDashboard,MobileAssignments,StaffDashboardLayout,StaffWorkflowUI}.jsx` connect the summary tiles and keep nested staff navigation. `src/app/api/workflow/route.js` and `src/lib/{staffWorkflow,ustaadWorkflow}.js` align mobile queue counts with list ordering.
- `tests/mobile-auth.browser.mjs` and `tests/mobile-auth-navigation.test.mjs` cover role transitions, active routes, layouts, recovery, deletion restrictions, queue links, count parity and draft handling.

#### Verification

- Node regression passed 66 tests. The base command reported 19 environment-gated skips.
- 16 distinct targeted Chromium scenarios passed across the isolated fixture runs. Coverage included the guest and four authenticated menus, role revalidation and session expiry, account entry and security return links, password recovery and deletion guards, all eight count shortcuts, zero counts and legacy count parity, filter/page/scroll restoration, and canceling and accepting pill navigation with an unsaved answer. Profile, security and staff layouts were exercised in English and Kannada at 360px, 390px and 430px.
- The Account & security fixture now waits for the screen to reopen before switching languages. It passed on the focused rerun. A final focused run verified Ustaad scroll restoration through the Assignments tab and draft recovery through the same tab.
- Targeted JSX ESLint and the isolated production build passed. The build generated 114 static pages with demo Firebase configuration.

#### Manual verification and Phase 4 handoff

- [ ] On a staging Android device, exercise the pill with all four roles and as a guest. Check Gboard, safe areas, orientation and text scaling, hardware Back, background/resume, offline transitions, and pill clearance on long editors and short settings screens.
- [ ] Open Profile in English and Kannada. Check profile edits, the language selector and location picker, security and deletion back navigation, recovery through an owned staging mailbox, and immediate sign-out.
- [ ] Compare each staff count with its live staging queue, including empty queues. Reopen a filtered page from its details and confirm scroll restoration. Cancel and accept pill navigation with an unsaved editor open, including after background/resume and under WebView storage limits.
- [ ] Repeat role changes, revocation and logout on two staging devices. Verify the pill updates and inaccessible controls are removed. Check app-link and hardware Back behavior with the hosted staging WebView. Native Android and real provider delivery remain pending.
- [ ] Carry forward Stage 2.8 deployment and rollback requirements, the Phase 3.5 checklist and all outstanding client approvals. Confirm READY indexes, including the existing status and assignment indexes ordered by creation date.
- Phase 4 can extend the role-aware shell with an inbox entry after the notification functionality and placement are approved. The existing notification producers and handoff below remain the contract for dispatch, preferences and delivery.

## Phase 4 · Notification architecture handoff

This current inventory supersedes earlier Phase 2 descriptions of notification recipient resolution. It records the producer and delivery contracts for design. Phase 4 delivery is pending.

| Producer and stored data                                                     | Intended readers or recipients                                                                                                                                                                                                                          | Current delivery and deduplication                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account Q&A intake in `/api/qna/user-submission`                             | Active Admin and Superadmin profiles resolved against Firebase Auth. The resolver skips pending revocations and disabled/missing Auth users.                                                                                                            | Creates the submission, one intake history item and one English inbox record per staff UID in one transaction. The submission ID derives from the client request ID. The inbox ID derives from submission and recipient.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Editorial workflow in `/api/workflow`                                        | Owner for approval, rejection and published answer; new/prior assignee for assignment or reassignment; active administrative recipients for answer submission; current assignee for revisions, rejected answers and publication.                        | UID-scoped `notifications` store type, title/body, question ID, timestamp and read state. Transition notices use operation-derived IDs plus UID. Publication uses the released Q&A ID and recipient slot. The transaction makes the record, release and Q&A audit authoritative. Subsequent inbox writes are replayable and deduplicated. A separate worker does not currently reconcile missed notices.                                                                                                                                                                                                                                                                                                                    |
| Existing inbox on website `WorkflowDashboard`                                | Any signed-in role reads and updates only its own inbox.                                                                                                                                                                                                | `GET /api/workflow?notifications=true` returns the newest 100 with an unread count. `mark-read` checks the recipient, and `mark-all-read` batches by recipient. The website uses this data and authenticated question links. The mobile staff shell has no inbox screen and the records provide no push or localized template layer.                                                                                                                                                                                                                                                                                                                                                                                        |
| Resend production adapters and legacy Q&A                                    | Eligible anonymous status-email recipients, final-answer email recipients according to delivery choice and legacy defaults, Ustaad invitees, registration and recovery recipients. The legacy staff email paths use the existing Imam recipient policy. | Account Q&A sends status and opted-in publication email via `src/lib/email.js`. Publication sends after commit and records delivery fields. The workflow suppresses duplicate publish sends on normal replay, and there is no durable retry or provider idempotency contract. The send helper returns Resend results and the publication caller does not inspect a returned provider error before setting its success flag. Legacy inbound `/api/webhooks/resend` verifies the signed raw event and configured sender, handles only legacy submissions, and deduplicates its response and receipt by provider email ID in one transaction. Keep auth mail and legacy reply processing separate from notification transport. |
| WhatsApp contact and sharing                                                 | Visitors can use the published Q&A WhatsApp number in the website footer. Public preview metadata can be used by share clients.                                                                                                                         | Contact and preview surfaces only. The account workflow has no WhatsApp dispatch, delivery receipts, subscription list or message deduplication.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `POST /api/internal/hijri-reminders` and `src/lib/hijriReminderScheduler.js` | Admin and Superadmin audience.                                                                                                                                                                                                                          | Trusted `HIJRI_REMINDER_SECRET` call creates server-only pending `notification_events`. The first authority-local 09:00 during day 29 and 30 minutes before verified Maghrib have separate authority/month keys. Morning expires at day close. The later reminder expires at the earlier of Maghrib and day close. The scheduler checks existing events and rechecks authority revision before committing the later event. It returns created IDs and per-authority failures for retry.                                                                                                                                                                                                                                     |
| Moon-sighting confirmation through the shared Calendar admin API             | Admin and Superadmin audience, excluding the confirming UID.                                                                                                                                                                                            | Sighting, audit, authority revision and pending confirmation event commit together at `<calendarId>:<year>-<month>:confirmed`. The record includes the authority timezone and day-29 civil date, and cancels existing pending reminders. The confirmation event has no expiration. Historical withdrawal records a correction in history. A future dispatcher needs to recheck the active sighting and apply the approved late/correction policy.                                                                                                                                                                                                                                                                           |
| `POST /api/internal/hijri-occasions` and `src/lib/hijriOccasionScheduler.js` | The `public-calendar` audience scoped to an authoritative calendar ID.                                                                                                                                                                                  | Trusted `HIJRI_OCCASION_SECRET` call creates an approved bilingual `hijri.occasion` event on its configured rollover or local time within the authoritative date. All occasions start disabled. One authority/year/occasion key deduplicates across cities and concurrent calls. The event expires at the authorized date boundary. The producer does not deliver messages.                                                                                                                                                                                                                                                                                                                                                 |
| Public location-based moon-sighting announcements                            | Consenting readers of a city with the matching authoritative calendar.                                                                                                                                                                                  | A future approved public event can use the same authoritative mapping and moon-sighting state. The existing confirmation record is private to staff. Estimated dates and unmapped GPS locations provide no authority subscription.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

The calendar envelope includes `schemaVersion`, type, subject, audience, actor, epoch-millisecond schedule and recording timestamps, expiry, payload and status. Reminder, confirmation and occasion tests exercise those fields and transaction deduplication. The shared authenticated profile and UID checks can support native installations and in-app access. The queued account deletion cleanup already references a `notification_devices` subcollection. The repository has no registry producer, device or topic reconciliation, OS notification permissions, native push handlers, central dispatcher, retry ledger or deployed scheduler configuration.

The website's legacy Q&A approval and manual resend routes send staff mail directly and refuse account-workflow submissions. The approved legacy inbox and sender roster still need the Stage 2.8 provider checks. Keep manual resend semantics separate from automated at-least-once delivery.

#### Recommended Phase 4 implementation sequence

1. Obtain approval for default opt-ins, channel selection, language/location ownership, device and delivery retention, private lock-screen copy, late and corrected sightings, bilingual occasion schedules and the Arafah authority policy. Preserve existing Phase 1 and Phase 2 decisions and rollout gates.
2. Establish the shared server-side event and delivery contract. Preserve Q&A operation IDs, existing recipient inbox IDs and the calendar event IDs. Use idempotent event-to-recipient/channel writes and a delivery-attempt ledger with claim expiry, bounded retry, permanent-failure handling and metrics. Recheck recipient roles, lifecycle, assignment or ownership, release state, authority revisions and event expiry at dispatch. Reconcile failed product email results explicitly and keep account-auth email flows in their existing boundaries.
3. Reuse the UID-scoped inbox API for the mobile in-app surface with localized templates and protected navigation. Track read state independently of push delivery. Verify privacy and notification counts across account switching and multiple devices using isolated fixtures.
4. Add the private native installation registry and approved push adapter. Handle OS permission, token rotation, stale-token pruning, logout, deactivation, deletion and account switching. Make private lock-screen payloads minimal and require authentication after opening staff or owner links. Test foreground, background and cold taps on an installed staging build before any production enablement.
5. Integrate the trusted reminder and occasion scheduler callers with a staging dispatcher. Validate real calendars, authority-local deadlines, cancellation, partial retry, event deduplication and removal of stale audiences. Use a staff-only rollout before expanding public delivery.
6. Add the approved public moon-sighting event and authority-based audience reconciliation. Map the selected stable city via `hijri_city_calendars`, update subscriptions after city/authority changes, and separate delivery to public audiences from private staff/Q&A targets. Use authoritative occasion events and approved translation/policy for public rollout. Treat WhatsApp delivery as a separate client decision.

### Stage 4.1 shared notification infrastructure

The existing Q&A inbox and Hijri event collection are the shared storage boundaries. The processor is available for isolated testing and later scheduled execution. Its production entry point is disabled by default.

#### What was reused

| Surface                         | Stage 4.1 behavior                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `notifications/{noticeId}`      | The account-scoped inbox for both website audiences. Q&A intake and workflow use the shared notice writer shape and retain their existing IDs, payloads and transaction boundaries. Staff-only intake, review and calendar notices are excluded from an ineligible recipient's API responses and unread counts after demotion. Mark-read operations use the same visibility rules. |
| Q&A source transitions          | The intake transaction still creates staff notices alongside the question and audit. Existing operation-scoped notices and the publication-specific IDs remain. No second Q&A outbox event is generated for those notices. Future Q&A producers can opt into typed owner, assignment or staff-review events using the same processor contract.                                     |
| `notification_events/{eventId}` | Existing reminder, confirmation and occasion IDs and schema version remain valid. The worker uses the Firestore document ID as the stable event identifier. It reads v1 events directly. No rewrite or backfill is needed. Producers now include the authority revision when present, and a confirmation cancels pending or processing reminders for that month.                   |
| Existing email and WhatsApp     | Resend invite, recovery, Q&A email and signed legacy inbound flows retain their existing callers. The website WhatsApp number and sharing behavior remain. The repository has no automatic WhatsApp sender. Existing product email success flags and provider reconciliation remain a separate rollout concern.                                                                    |

#### Event and delivery model

- A v1 event identifies its source through `type` and `subject: { kind, id }`. It carries an audience and any excluded UIDs, optional actor, `recordedAt`, `scheduledAt`, optional `expiresAt`, and type-specific payload. Calendar events identify the authority and its local civil date. Timestamps are UTC epoch milliseconds. An optional channel list defaults to in-app. Existing calendar producers continue to use a deterministic authority/month or authority/year/occasion document ID.
- The message projection uses the event type as the English/Kannada template key for private events. Approved occasion data already carries its localized copy. Destinations are generated from allowed route types and validated IDs. Adapters receive only the message projection, recipient UID, stable idempotency key and cancellation signal. Question text, submitted answers, contact fields, raw event payload and arbitrary redirect URLs are excluded. The in-app adapter separately receives private transaction context.
- `notification_events/{eventId}/notification_deliveries/{deliveryId}` is the delivery ledger. Its SHA-256 ID derives from event ID, recipient UID and channel. It stores channel, UID, attempt count, due time while actionable, status and terminal time or failure category. The parent tracks the worker lease, expansion state, retry time and terminal result. The inbox continues to use server timestamps for display and read state independently of dispatch.
- Firestore rules deny client reads and writes to events, delivery records, the inbox and device records. Clients access only the server-authorized inbox response. The existing gated account deletion job removes inbox entries, devices and ledger rows for that recipient. Expansion checks deletion markers before writing ledger rows, and the in-app transaction checks the fence again. Source Q&A, calendar and audit history retain the existing policies.

#### Recipient resolution

- Staff resolution joins active canonical Firestore profiles with enabled Firebase Auth accounts. Admin and Superadmin audiences can be requested independently. The processor tests the revocation cutoff against the last Firebase sign-in for account delivery and against the verified installation authentication time for future calendar registrations. Suspended lifecycle records, disabled or missing Auth users, stale sessions, account deletion markers and excluded UIDs are ineligible. The inbox API also verifies the token in the reading session.
- Direct account and owner notices resolve the intended UID. Assignment notices are limited to the current Ustaad on the source record. An explicitly intended UID can fence a queued assignment event to its original recipient. Publication notices check the linked released catalogue record. The processor rechecks these relationships before calling an adapter. In-app delivery rechecks Firestore role, session cutoff and source in its write transaction. Firebase Auth and an external provider operation cannot share that transaction.
- Calendar followers are discovered from trusted `users/{uid}/notification_devices/{installationId}` records with an explicit calendar opt-in, selected stable city ID, derived authority ID and verified installation authentication time. Current `hijri_city_calendars` mappings are checked before delivery, so remapping a city removes eligibility for its previous authority. The processor deduplicates followers by UID for this stage. There is no client registration writer, token storage or public subscription activation. Stage 4.3 must register protected installations, verify or refresh their sessions and map their device-local city choices on registration and change. GPS-only and estimated locations remain outside authoritative audiences until mapped. Signed-out devices will need a separate consent and installation identity model for approved public notices. They have no access to account or staff audiences.

#### Processing and adapter contract

1. Discover at most five due events per run using indexed queries for pending schedules and due or expired processing leases. The first claim is a transaction. It writes a random lease token and a 90-second deadline.
2. Resolve the audience and create the ledger once in a transaction. Initial expansion is capped at 100 candidate accounts or installation rows and four channels. An oversized audience fails closed with an explicit reason. Large public fan-out will need paginated, durable expansion before rollout.
3. Claim up to ten due deliveries per event per run. Revalidate the current recipient, event expiry and source. The in-app adapter checks the account fence and commits an inbox document under the delivery ID, making repeats idempotent. The adapter contract accepts the deduplication key and an abort signal with a five-second worker deadline. It must return `delivered` only after successful acknowledgement, `permanent` for a terminal rejection, `skipped` for an intentional suppression, or `retry` for transient or uncertain outcomes. The processor records the outcomes independently.
4. Retriable failures wait one, two and four minutes before the remaining attempts, for at most four attempts per delivery. A current lease prevents overlap, and an expired lease is recoverable. Ledger state and fencing prevent a stale worker from overwriting a newer attempt. An event completes after its last outstanding delivery or records a terminal failure, expiry or cancellation. Expired or cancelled parents make remaining ledger rows ineligible.
5. A successfully recorded sibling delivery is never retried because another channel or recipient failed. A timeout or worker interruption after provider acceptance can still leave an unknown outcome. A future adapter must reuse the stable provider idempotency key wherever supported. Provider acknowledgement is not proof of a notification reaching a device. Future push fan-out needs installation-level delivery IDs and invalid-token handling. Permanent failures stay in the ledger for operators. The retention and operational replay policies are still open.

The only installed adapter is the Firestore in-app writer. FCM, email and WhatsApp share the injectable adapter interface and can be exercised with mock providers. The scheduler entry point admits only staff Hijri reminder and confirmation types and the in-app channel. It does not consume public occasion events or external channels. Processor logs and responses expose operational counts or failure categories. Provider error bodies and private content stay out of those logs.

#### Secure scheduling and cost assumptions

- `POST /api/internal/notifications` uses the existing trusted scheduler authorization wrapper. It requires `NOTIFICATION_PROCESSOR_ENABLED=true`, a parseable UTC timestamp in `NOTIFICATION_PROCESSOR_FROM`, and a high-entropy `NOTIFICATION_PROCESSOR_SECRET` supplied as an exact bearer token over HTTPS. The timestamp is the earliest eligible scheduled time and prevents accidental delivery of historical confirmations. Keep the cutover timestamp stable across retries. An unset flag, timestamp or secret leaves the processor disabled. Retain the separate `HIJRI_REMINDER_SECRET` and `HIJRI_OCCASION_SECRET` for their existing producer endpoints.
- After approval, use a trusted scheduler such as Google Cloud Scheduler. If the host uses IAM, use an OIDC-authenticated private relay to forward the bearer secret from secret storage. An existing secure hosted runner can also supply the header directly. Start with a one-minute reminder producer and processor cadence in staging for day-29 timing. Schedule the occasion producer only after approval of its content, authority policy and rollout. Keep all schedules disabled in production during this stage.
- Google Cloud Scheduler lists three free jobs per billing account and USD 0.10 per additional job per 31 days. The processor issues two discovery queries per invocation, or roughly 2,880 minimum billed reads per day when its queue is empty at one-minute polling and 86,400 per 30-day month. There are no idle processor writes. Matching events, Firestore index reads, recipient lookups, attempts and inbox writes add usage. A one-authority reminder producer with 12 stored sightings can add about 20,160 reads per day for the authority and sighting scans at the same cadence before due-window and prayer-provider lookups. With unused Scheduler slots and enough room in Standard edition's shared daily quotas of 50,000 reads and 20,000 writes, those example jobs and idle Firestore operations would add approximately USD 0. Check the deployed region, history size and traffic against billing, and measure host execution and egress separately. Provider delivery charges are outside this estimate. [Cloud Scheduler pricing](https://cloud.google.com/scheduler/pricing) [Firestore billing](https://firebase.google.com/docs/firestore/pricing) [Firestore Standard edition](https://firebase.google.com/docs/firestore/standard-edition)
- The calendar still resolves dates from the existing records and policy. The processor writes only for eligible events and claims. No daily Hijri date documents or production configuration were added.

#### Verification and Stage 4.2 handoff

- Base Node regression passed 67 tests with 29 environment-gated skips. The production build compiled and generated 115 static pages with demo Firebase credentials. Targeted ESLint passed.
- The isolated processor suite passed 10 checks. It covered v1 compatibility, concurrent claims, stable IDs across an interrupted lease, scheduled eligibility, independent channel results, bounded and permanent failures, current roles and sessions, assignment and release changes, expiry and correction, authority mapping, safe destinations, endpoint authorization and Firestore isolation.
- Isolated account and calendar regression runs passed 25 checks. This includes Q&A intake/inbox authorization, account deletion cleanup, and the existing reminder and occasion suites. The Storage-only test was outside Stage 4.1 and remains recorded as passed in Stage 3.5.
- Seven backend security regressions passed, including signed Resend webhook validation and provider-event replay deduplication using fixtures. The final focused Q&A rerun confirmed revoked administrators are excluded from new intake notices and role changes restrict the inbox.
- Stage 4.2 can use the UID-scoped inbox query, unread count and read actions. Add localized templates and render the safe destination for new records. Legacy Q&A records still carry `questionId` and need role-aware authenticated routing. Keep website compatibility, owner isolation, role loss and unread-count behavior in the verification plan. Leave the processor disabled in production until the inbox consumer, staff rollout and deployment are approved.
- Retain all Stage 2.8 security, role cutover, rollback, real index, email-provider and staging prerequisites and the Phase 1 authority and occasion approvals. Deploy and wait for READY on the processor, inbox, follower and cleanup indexes when the stack is approved. The emulator does not validate production composite-index readiness. Native Android verification and all live delivery are pending.

### Stage 4.2 mobile notification inbox and preferences

- Staff navigation now includes Home, Dashboard or Assignments, Alerts and Profile. Regular users retain Home, Submitted, Saved and Profile with the header bell. Alerts and the bell use the same unread count and refresh on authentication restoration, inbox mutations, foreground return and role changes without a separate polling loop.
- Preferences cover Q&A updates, future moon-sighting announcements and Islamic occasions. Optional preferences are checked for future recipient eligibility and do not hide existing inbox records. Staff workflow communications remain essential and cannot be disabled through optional preferences. Existing email and WhatsApp delivery is unchanged, and native push permission controls remain deferred to Stage 4.3.
- The Stage 4.5 public calendar announcement producer should use the existing safe internal calendar destination. Event-provided external URLs are never trusted by mobile navigation.

- The English and Kannada inbox at `/app/notifications` uses the existing `notifications` documents from the Q&A workflow and shared in-app delivery adapter. There is no new inbox, event migration or duplicate notice. The authenticated header bell shows the visible unread count and refreshes after inbox changes, preference changes and returning to a visible app. The Stage 3.6 bottom navigation keeps its role-specific items.
- The mobile inbox groups by local date and displays relative times, type icons, unread indicators and paginated All and Unread views. The Unread filter is URL-backed. Each row has separate open and mark-read actions. Fixed bilingual previews exclude raw question text, editorial feedback, unpublished answers, contact details and stored URLs.
- `GET /api/notifications` uses the verified token UID, current role and preferences for an indexed page, or only a count with `count=true`. The cursor orders by Firestore timestamp and document ID, preserving records with tied timestamps. `POST /api/notifications` marks one, marks all currently visible unread records in bounded batches with a request-start time cutoff, or opens one. Admin and Superadmin are subject to the same UID boundary as other users. Reads and mutations recheck the active profile, effective role and session cutoff in Firestore.
- Opening a notification validates the source and builds the destination server-side. Admin intake and review notices open Q&A Management detail, Ustaad assignment and revision notices open the assignment and its editor, and a released answer opens the owner's Submitted detail or the current staff view. A removed assignment, missing source or withdrawn release shows an unavailable message. Staff calendar notices open Moon Sighting and focus the corresponding authority when the source event names one. The website keeps its existing Q&A notification display, actions and read state, and shared calendar notices can open the website calendar. Reading a shared record on either surface updates the same stored read flag.
- Profile links to `/app/notification-preferences`. The verified account can choose whether Q&A and Islamic occasion notices appear in the mobile inbox and unread total. Admins and Superadmins can also filter staff moon-sighting notices. Account updates remain visible. Defaults are on for each eligible category. `GET/PATCH /api/notifications/preferences` stores these choices under `users/{uid}.notificationPreferences`. These settings affect mobile presentation. The website inbox and delivery policy use their existing behavior, and existing account deletion removes the profile field and user's notification records through the established gated cleanup.
- Firestore client rules already deny direct inbox access and protected profile updates. This stage adds the `notifications` composite index for recipient UID, type, read state and descending creation time. Confirm the new index is READY in staging before rollout. The emulator verifies query behavior and permissions, while production index deployment remains a separate prerequisite.

#### Verification

- The Node suite passed 67 tests with 31 environment-gated skips. Isolated Firebase Auth and Firestore account regressions passed 10 tests, with the previously verified Storage test outside this run. The two new inbox tests also passed on the final query and index configuration. They cover UID isolation across all four roles, tied-timestamp pagination, private previews, preferences, legacy website compatibility, read cutoffs, reassignment, publication release, staff calendar links, inactive accounts and revoked sessions.
- Targeted Chromium passed with a signed-out and a signed-in fixture. It covered login return to Unread, the verified header badge, date grouping, private previews, single read, profile navigation, preference persistence, and English at 360px and Kannada at 390px and 430px. Staff destination access was verified through the emulator API checks. The complete native device walkthrough remains pending.
- Targeted ESLint and the production build passed with isolated demo Firebase configuration. The build generated 119 static pages. Production data and delivery configuration were untouched.

#### Manual staging and Stage 4.3 handoff

- In English and Kannada, sign in as each role and compare the header badge with the Unread view after marking a single notice or all visible notices. Check the empty view, pagination across a same-time batch, foreground refresh, sign-out, role change, and the Profile preferences screen at narrow mobile widths.
- Open current and stale assignment, publication and staff calendar fixtures. Check that the released-answer link works through Submitted, the correct authority is focused when several are configured, and the other roles cannot open a staff notice. Confirm legacy website Q&A notices share read state with the app.
- Keep the Stage 4.1 processor rollout, real production indexes, Stage 2.8 security prerequisites, Phase 1 calendar approvals and all outstanding client approvals. Stage 4.3 should register verified account installations, reconcile role and calendar authority on updates, and define push consent and per-installation delivery independently of the inbox display preferences. The Android WebView, native deep links, process restart and notification permissions still require device testing. External delivery, public announcements, occasion activation and production scheduling remain pending.

### Stage 4.3 native FCM

- Capacitor Push Notifications 8.1.3 and App 8.1.2 provide token registration and rotation, app foreground events and retained notification taps. Android uses the existing Gradle Google Services integration for `com.alansarweekly.app`. Android 13+ declares the notification permission, and FCM auto-init starts when the app registers. The in-app preferences screen offers device push permission and public-calendar consent, with a native link from sign-in for signed-out visitors.
- `POST /api/notifications/devices` stores server-only installations in `native_push_devices` and unique token ownership in `native_push_token_bindings`. A random installation secret and increasing request serial fence rotation, logout and account switching. Private registration also requires a verified Firebase session and an active matching profile. Registrations expire for delivery after seven days without a successful update. Account deletion removes that account's active token bindings. Before public rollout, define how to purge expired records and throttle or attest anonymous registration at the hosting boundary.
- Language and city follow the app selectors. The API derives the calendar authority from `hijri_city_calendars`. Public delivery requires explicit installation consent and a fresh mapping check. Signed-out installations qualify only for public-calendar events. Account preferences still apply to signed-in recipients. The processor rechecks the installation binding, role, revocation cutoff, source, assignment and preferences before a send, and keeps one FCM ledger entry per event and installation. A retry targets the current token for the same binding. Definitive invalid-token responses clear only the matching token.
- The lock-screen payload is generic in English or Kannada. It carries an opaque delivery ID and a fixed action. Private taps enter the authenticated inbox, where existing link resolution revalidates access to individual source records. Public taps enter `/app/calendar`. Foreground delivery refreshes the inbox badge and presents a tappable notice. Background and cold-start taps use the native plugin action listener.
- FCM acknowledgement means the provider accepted the message. It does not confirm display or device receipt. Android uses a zero TTL and iOS uses zero APNs expiration, so offline devices can miss the push and still recover private updates through the inbox. An ambiguous provider timeout can produce a duplicate on retry. The Android notification tag and APNs collapse ID limit visible duplication where supported. A provider-accepted alert cannot be recalled. Offline logout and location changes reconcile when connectivity returns, and any alert that raced the change carries only the generic payload. [FCM message lifespan](https://firebase.google.com/docs/cloud-messaging/customize-messages/setting-message-lifespan) [FCM error codes](https://firebase.google.com/docs/cloud-messaging/error-codes)

#### Staging configuration and physical device checklist

- Keep `NATIVE_PUSH_REGISTRATION_ENABLED`, `NATIVE_PUSH_DELIVERY_ENABLED` and the existing notification processor flag unset or false in production. In a separately approved staging environment, configure the existing scheduler secret and cutover, wait for both `native_push_devices` indexes to become READY, then enable registration. The delivery flag additionally permits FCM for the existing staff calendar event allowlist. Public calendar production selection and Q&A push event production belong to later stages.
- For Android, download the staging Firebase Android app's `google-services.json` for `com.alansarweekly.app` into the ignored `android/app/` path, use `CAPACITOR_APP_URL=https://<staging-host>/app` for `npx cap sync android`, and use Java 21 and the installed Android SDK to build. The Firebase Admin credentials and the device's Firebase configuration must use the same staging project.
- The repository has no iOS app target. On macOS, provision the Capacitor 8 iOS target and signing, add the staging `GoogleService-Info.plist` and Firebase Messaging SDK, enable Push Notifications, and connect the staging APNs key to Firebase. Configure Firebase in `AppDelegate`, set `Messaging.messaging().apnsToken` on APNs registration, and forward the **FCM token string** through `.capacitorDidRegisterForRemoteNotifications` on registration and refresh. Forward errors through `.capacitorDidFailToRegisterForRemoteNotifications`. Keep Firebase auto-init opt-in and verify the Capacitor notification delegate receives tap events. [Capacitor Firebase setup](https://capacitorjs.com/docs/v8/guides/push-notifications-firebase) [Capacitor Push Notifications API](https://capacitorjs.com/docs/v8/apis/push-notifications)
- On approved physical staging devices, check permission grant, denial, reopening preferences, recovery from system settings, two devices signed into one fixture account, logout, account switch, token rotation, account-role change, assignment change, and city remapping. Check foreground taps, tray taps and cold-start taps in both languages. Verify a signed-out opted-in device can receive the matching public calendar fixture and can only open the public calendar. Use mock FCM for repository checks. Any real staging smoke send requires separate approval.

#### Changed files and Stage 4.4 handoff

- Native configuration is under `capacitor.config.ts`, `package*.json` and `android/`. The web bridge, permission screen, sign-in link and cleanup hooks are in `src/app/app/features/notifications/`, `src/app/app/features/auth/MobileLoginScreen.jsx`, `src/app/app/layout.jsx` and `src/components/AuthProvider.js`. Registration, delivery, cleanup and storage are in `src/app/api/notifications/devices/route.js`, `src/app/api/internal/notifications/route.js`, `src/lib/nativePushDevices.js`, `src/lib/fcmNotificationAdapter.js`, `src/lib/notificationProcessor.js`, `src/lib/accountDeletion.js`, `firestore.rules` and `firestore.indexes.json`. Targeted fixtures are in `tests/notification-processor.test.mjs`.
- Stage 4.4 can use existing Q&A workflow events and recipient scopes with the same ledger. Pair private push with its existing inbox record so a user can open and revalidate the specific Q&A update. Reconcile IDs with the legacy notice creation path to prevent duplicate inbox rows. Exercise ownership, release and reassignment changes before extending the gated event allowlist. Stage 4.5 owns public event types, authority selection and public scheduling.

#### Verification

- Twelve isolated Firebase Auth and Firestore checks passed with mock FCM. Coverage included two-device fan-out, independent retry and deduplication, stale install and account-switch fencing, rotation and invalid-token removal, anonymous public routing, city remapping, role and reassignment checks, and existing inbox and processor authorization.
- Targeted ESLint, the isolated production web build, Android Capacitor sync and Java 21 Android debug assembly passed. The debug APK compiled without a Firebase configuration file. Verification of a Firebase-configured installation requires staging credentials and a physical device. iOS build verification is pending. FCM was exercised only through the mock provider.
- The homepage Hijri card and the public calendar route share the saved calendar city. The public route reuses the same card, and native push registration follows the explicit selection or falls back to the app location. These changes are in `src/app/app/calendar/page.jsx`, `src/app/app/features/HijriDatesCard.jsx`, `src/app/app/features/location/LocationContext.jsx` and `src/app/app/mobilePreferences.js`. The inbox and both unread badges listen for the same push-triggered refresh.

### Stage 4.4 Q&A workflow notification integration

- Q&A workflow transitions now create the existing shared `notification_events` records transactionally with the workflow mutation. Covered transitions are question submission, approval and rejection, assignment and reassignment, answer submission/resubmission, revision requests, answer rejection and publication. The event subject is the submission ID; recipient resolution remains role-, owner- and assignment-scoped in `notificationRecipients.js`.
- The producer uses the existing `qna.review`, `qna.owner-update`, `qna.assignment` and `qna.answer-published` event types. Existing email and WhatsApp paths were not changed. Staff Q&A delivery remains essential even when optional user preferences are disabled; owner events continue to honor the user's Q&A preference.
- Event payloads contain only a workflow variant, expected state, assignment fence and optional public Q&A ID. The shared message renderer supplies bilingual English/Kannada copy and fixed authenticated destinations. It never includes question text, contact fields, internal notes or unpublished answer fields. Publication recipients are revalidated against the released public item.
- Event IDs are derived from the workflow operation and recipient scope. Firestore transaction creation prevents an event for a failed, conflicted or rolled-back action, and the event/delivery ledger preserves retry and concurrent-run deduplication. Delivery rechecks active profile/session status, account deletion, current role, assignment/ownership, publication visibility and notification preferences before writing the shared inbox or sending mock FCM.

#### Changed files

- `src/lib/qnaNotificationEvents.js` adds the shared transactional Q&A event envelope helper.
- `src/app/api/qna/user-submission/route.js` records the pending-review event atomically with anonymous or owned intake.
- `src/app/api/workflow/route.js` records all covered staff and contributor transitions atomically and removes the parallel direct-notification producer. Existing email delivery remains in place.
- `src/lib/notificationRecipients.js` adds Q&A source-state and publication/assignment fences. `src/lib/notificationMessage.js` adds safe bilingual variants.
- `tests/qna-notification-events.test.mjs` covers event shape, audience validation, bilingual copy, fixed destinations, sensitive-content exclusion and stable retry IDs.

#### Verification

- Focused Q&A event-contract tests passed: 2 tests. Targeted ESLint passed with zero errors for all changed source and test files.
- The existing notification processor test command passed its runnable non-emulator checks. The isolated Firestore processor run started successfully with the demo-stage44 project, but the repository's Firebase configuration does not define an Auth emulator, so the Auth-dependent processor cases remained environment-gated skips. No production project, data or delivery configuration was accessed.
- A full production build was not run in this stage to avoid a redundant regression run; the changed modules passed ESLint and Node module loading through the focused tests. Mock-FCM delivery remains covered by the existing Stage 4.3 processor fixtures; no real push was sent.

#### Outstanding issues and Stage 4.5 handoff

- Run the Q&A workflow/browser lifecycle against an isolated Auth + Firestore emulator pair with the processor enabled, then verify one event and one inbox/FCM ledger per operation across concurrent retries and reassignment. The current local `firebase.json` lacks an Auth emulator declaration, so this requires the established external fixture harness or a temporary test-only emulator configuration.
- Confirm staging notification indexes are READY and stage the processor cutover before enabling Q&A push. Keep `NOTIFICATION_PROCESSOR_ENABLED`, native push delivery and all production scheduler/provider flags disabled until staging approval.
- Stage 4.5 owns public calendar/moon-sighting announcements, authority-scoped audience selection, approved public bilingual copy and public scheduling. It should preserve the same event processor, safe destination allowlist, installation ledger and production-delivery gate.

### Stage 4.5 Hijri calendar notification integration

- Day-29 morning and pre-Maghrib reminder producers remain on the existing authority-local timing, verified Maghrib source, expiry and retry rules. Their existing staff audiences and event IDs were preserved. Confirmation now also creates one immediate `hijri.sighting.announcement` event for the confirmed authority while retaining the staff `hijri.sighting.confirmed` event and cancelling pending/processing reminders in the same transaction.
- Public moon announcements are scoped to `{ kind: "public-calendar", calendarId }`, use a fixed bilingual message and `/app/calendar` destination, and contain only the authoritative calendar/month metadata needed for source validation. They are never created from public estimated dates. Shared mapped cities therefore produce one authority-level event rather than one event per city.
- The notification processor allowlist now includes public moon announcements and `hijri.occasion`. Native FCM delivery supports authenticated and anonymous opted-in installations. Authenticated recipients are checked against current moon-sighting preferences; anonymous installations require public opt-in. Both paths recheck the current city-to-authority mapping, installation binding, expiry and source confirmation before delivery.
- Occasion scheduling continues to use the authoritative Hijri resolver, including automatic 30-day month transitions. Existing disabled-by-default settings, approved bilingual content, local/rollover schedules, Arafah policy gate and Ramadan adjustment policy were not changed. Occasion events remain deduplicated by authority/year/occasion across repeated scheduler calls and shared cities.
- Shared inbox presentation now recognizes public moon announcements. Push payloads remain generic and omit religious source text beyond the safe bilingual title/body, internal data and arbitrary URLs. Staff reminder recipient resolution and the confirming-administrator exclusion remain unchanged.

#### Changed files

- `src/lib/hijriNotificationEvents.js` adds the authority-scoped public confirmation event.
- `src/lib/hijriCalendarAdmin.js` creates the public event atomically with the sighting, audit, staff confirmation and reminder cancellation.
- `src/lib/notificationEvents.js`, `src/app/api/internal/notifications/route.js`, `src/lib/notificationRecipients.js` and `src/lib/notificationMessage.js` integrate public event validation, source fences, processor selection and bilingual safe rendering.
- `src/lib/notificationInbox.js`, `src/lib/notificationInboxActions.js`, `src/lib/notificationPresentation.js` and the mobile notification icon map expose the public event through the existing inbox/calendar destination.
- `tests/hijri-notification-contract.test.mjs` covers authority scoping, safe content and anonymous/account preference behavior. Existing Hijri scheduler tests were updated for the additional public confirmation event. `tests/notification-processor.test.mjs` adds anonymous mock-FCM fan-out, deduplication and remapping invalidation.

#### Verification

- Focused Hijri reminder/occasion suite: 14 passing checks on isolated demo-stage45 Firestore with checked-in rules. Coverage includes authority isolation, morning and pre-Maghrib timing, shared-city deduplication, concurrent scheduler execution, confirmation cancellation and rollback, automatic 30-day rollover, independent authorities, approved occasion content, Arafah gating, disabled defaults and estimated-date exclusion.
- Focused notification processor suite: 13 passing checks on isolated demo-stage41 Auth + Firestore with mock FCM. Coverage includes staff reminders, confirmation compatibility, authenticated and anonymous public installation delivery, language-safe payload projection, preference/session/device fences, location remapping, retry/deduplication, invalid tokens and processor authorization.
- Public event contract tests: 2 passing checks. Targeted ESLint passed with zero errors for changed source and test files. No production registration, delivery, scheduling, data or provider configuration was enabled or changed.

#### Outstanding issues and Stage 4.6 handoff

- Stage 4.4 still has one verification gap: the Q&A workflow lifecycle has not been run with the established Auth + Firestore emulator pair and processor enabled. The focused Stage 4.5 processor run now proves the Auth emulator harness works, but a dedicated Q&A lifecycle run must still verify transactional event creation, retries, reassignment and inbox/FCM ledger counts.
- Keep `NOTIFICATION_PROCESSOR_ENABLED`, `NATIVE_PUSH_DELIVERY_ENABLED`, registration and all reminder/occasion scheduler secrets disabled in production. Confirm real staging indexes and cutover timestamps before any approved staging delivery.
- Stage 4.6 should perform end-to-end staging readiness and delivery-gate review: processor scheduling, Q&A and Hijri event allowlists, native registration cleanup, preference and authority remapping, inbox/deep-link behavior, provider observability, rollback and production-disable checks. It must not activate unapproved occasions, messages, Ramadan adjustments or live public announcements.

### Stage 4.7 Q&A lifecycle hardening

- The shared notification processor now selects `qna.review`, `qna.assignment`, `qna.owner-update` and `qna.answer-published` in addition to the existing Hijri event types. Q&A producers continue to write transactional, safe events; the existing inbox and native FCM adapters remain the only delivery path. Recipient and source fences still recheck active accounts, ownership, assignment, release state, preferences and stable internal destinations before delivery. Q&A event payloads do not contain question text, answers, notes or contact data.
- Guest intake now requires a valid email address. Phone numbers remain normalized and stored as contact information. Authenticated users may submit with phone-only contact data, retain account ownership when selecting anonymous, and see bilingual copy explaining that anonymity hides their name rather than unlinking the account. The submission UI has only email as an external answer-delivery channel; unrelated WhatsApp/contact infrastructure was not changed.
- Intake validation is aligned at the client and server: 10–5,000 trimmed characters, valid contact data, and a name for non-anonymous submissions. The request ID is checked before the rate-limit transaction, so idempotent retries do not consume quota. New rate-limit increments are transactional and concurrency-safe, and Vercel's trusted forwarded-IP header is preferred with validated fallback handling.
- Q&A status and publication emails escape user-generated HTML. A stable provider idempotency key is supplied where supported. Post-commit email attempts use `qna_email_deliveries` with a 90-second lease and at most four attempts; publication remains committed when email fails. `POST /api/internal/qna-emails` is secret-gated and disabled until an operator explicitly configures its retry secret.

#### Stage 4.7 verification

- Focused Q&A notification-contract and notification-processor tests passed: 2 tests, with the processor suite runnable locally and environment-gated Auth/Firestore cases remaining skipped when the emulator pair is absent. The existing isolated mock-FCM processor coverage remains available for the shared ledger, duplicate suppression, recipient fences and private payload projection.
- Targeted ESLint passed with no errors (the JSX file is outside the repository ESLint configuration and reports only an existing ignored-file warning). The production build passed and generated 121 routes, including the secret-gated Q&A email retry route. No real email, push, scheduler, deployment or production data operation was performed.
- The focused workflow/browser lifecycle, guest email mock, concurrent intake/rate-limit, publication-failure and Auth + Firestore Q&A processor verification remain to be run with the established isolated emulator fixture. Existing browser assertions for the removed answer-delivery selector also need to be updated in that focused check.

#### Outstanding production requirements and Stage 4.8 handoff

- Run the complete authenticated and guest lifecycle on an isolated Auth + Firestore emulator with mock FCM and mock email: approve, assign/reassign, draft, revision, resubmit, reject, publish, duplicate retry, failed embedding/publication, concurrent operations, inbox counts and delivery-ledger counts. This is the outstanding Stage 4.4 Auth emulator verification gap carried forward from Stage 4.5.
- Confirm Firestore indexes and the processor cutover in staging. Keep `NOTIFICATION_PROCESSOR_ENABLED`, `NATIVE_PUSH_DELIVERY_ENABLED`, native registration, `QNA_EMAIL_RETRY_SECRET` and all production scheduler/provider flags disabled. Configure the email retry scheduler only in approved staging, with provider idempotency behavior and bounded-failure observability verified.
- Stage 4.8 should complete the isolated end-to-end lifecycle and staging release-gate review, including the updated bilingual submission UI and no-WhatsApp Q&A delivery wording. Do not activate production delivery, scheduling, registration or provider changes until that review is approved.

### Stage 4.8 final Q&A and notification lifecycle verification

#### Verification scope and result

- A temporary `demo-stage23` Auth + Firestore emulator run loaded the checked-in rules and indexes. The account/workflow fixture passed 10 tests, covering authenticated ownership, inactive and stale sessions, role changes, Q&A intake, inbox isolation, release access and notification authorization. One Storage-only test was skipped because no Storage emulator was started.
- A temporary `demo-stage41` Auth + Firestore emulator run passed all 13 notification processor tests. This includes the actual `/api/internal/notifications` selector with a Q&A owner event, one transactional inbox record, unsupported-channel failure, mock FCM delivery, retry and deduplication, inactive/stale recipient fences, reassignment, release checks, anonymous public-device handling and Firestore client denial. The Q&A event selector is now verified rather than only unit-tested.
- A temporary `demo-stage48` Firestore emulator run passed 2 email-ledger tests. They verify concurrent claim deduplication, stable delivery records, bounded retries, retry exhaustion and duplicate suppression. The retry endpoint uses single-field status queries and therefore requires no new composite index; the repository index file loaded successfully in every emulator run.
- `qna_email_deliveries` is explicitly server-only in `firestore.rules`; its client read/write denial was included with the notification security boundary. No new composite index is required for its retry queries.
- The focused Q&A contract test passed 1 test. It verifies the complete Q&A event allowlist and private bilingual email/payload projection.
- Targeted mobile browser checks passed 4 scenarios: shared submission → reassignment → revision → publication with Submitted/public visibility and public Q&A search, Ustaad draft/revision/resubmission recovery, Superadmin direct bilingual publication, and concurrent/stale Superadmin publication protection. The browser fixture used mock email and a test-only embedding fixture; no real provider was contacted.
- Targeted ESLint passed with zero errors. `AskQuestionBox.jsx` remains outside the repository ESLint configuration and reports one ignored-file warning. The production build passed and generated 121 routes, including the secret-gated `/api/internal/qna-emails` route.

#### Defects found and fixed during verification

- The first email-ledger attempt used `Number(undefined) + 1`, causing immediate retry exhaustion. It now initializes attempts at zero before incrementing; the retry and exhaustion tests pass.
- Existing workflow fixtures still expected legacy direct `notifications` rows and an answer-delivery selector removed by Stage 4.7. The focused fixtures now assert transactional `notification_events` and the email-only UI contract. No production compatibility path was removed.
- The initial browser run reused seeded emulator accounts and was reset before the final clean run. No unresolved product test failure remains.

#### Passed, failed and skipped accounting

- Passed: 10 account/workflow tests, 13 processor tests, 2 email-ledger tests, 1 Q&A contract test, 4 targeted mobile scenarios, targeted lint, and production build.
- Failed during verification and fixed: 1 email-ledger retry-counter defect; stale fixture assertions and one dirty-emulator browser attempt were corrected/re-run.
- Skipped: 1 Storage-emulator test; full unrelated browser/regression matrices and real email/FCM/provider delivery. These were intentionally outside the focused Stage 4.8 scope.

#### Stage 4.6 scheduling and reliability closure

- The shared notification processor, Q&A event allowlist, transactional delivery ledger, mock FCM path, recipient revalidation and production-disable gates are verified. The bounded `qna_email_deliveries` ledger and `POST /api/internal/qna-emails` retry worker are now included in the same release-gate inventory.
- `NOTIFICATION_PROCESSOR_ENABLED`, `NOTIFICATION_PROCESSOR_FROM`, `NOTIFICATION_PROCESSOR_SECRET`, `NATIVE_PUSH_DELIVERY_ENABLED`, native registration, `QNA_EMAIL_RETRY_SECRET` and all reminder/occasion scheduler secrets were unset or disabled for verification. No production registration, delivery, scheduling, provider call or data mutation occurred.
- The code-level scheduler configuration is complete, but operational scheduler jobs, provider idempotency confirmation, alerting and READY production/staging index confirmation remain deployment tasks. No production scheduler should be created as part of this handoff.

#### Phase 5 handoff

- Phase 4 Q&A and notification lifecycle verification is complete for isolated repository fixtures. Phase 5 may perform approved staging release operations: configure scheduler jobs and secrets in staging only, confirm indexes and provider observability, run a real staging mailbox/push smoke test with explicit approval, and validate rollback.
- Keep production delivery, native registration, scheduler jobs, email retry scheduling and provider credentials disabled until staging approval. Preserve the Stage 4.4 Auth-emulator verification evidence, now closed by the demo-stage23/demo-stage41 runs, and retain the Storage-emulator skip as a separate prerequisite if Storage authorization is included in Phase 5.
- Do not activate unapproved Hijri occasions, religious messages, Ramadan adjustments, public announcements or WhatsApp Q&A delivery. No production data migration, deployment or commit was performed in Stage 4.8.

### Stage 5.1 consolidated production-readiness audit

This is a read-only audit of the current repository after Stage 4.8. No code, provider, scheduler, deployment or production-data changes were made. The classifications below assume the intended public launch includes the website, authenticated accounts, Q&A email delivery, notifications and the Android/iOS mobile experience. If mobile or religious notifications are explicitly removed from the launch scope, the affected P0 items must be reclassified by the release owner rather than silently ignored.

#### Findings

| ID    | Priority | Finding and evidence                                                                                                                                                                                                                                                                                                                                                                                                                                               | Required resolution                                                                                                                                                                                                                                                                                    | Owner / dependency                                                                                                                                                                                                                                                                                    |
| ----- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P5-01 | P0       | Dependency certification is not complete. `package.json`/`package-lock.json` resolve Next.js `15.3.6`, React `19.2.0` and Sharp `0.35.4`. Next `15.3.6` is patched for CVE-2025-66478, but Next 15 is now Maintenance LTS and the installed Sharp release is below the maintainer's currently listed high-severity `librsvg` advisory line. `npm audit --omit=dev` could not reach the npm registry (`ENOTFOUND`), so a clean advisory result was not established. | Run a networked lockfile audit and dependency review; upgrade Sharp to a release containing all applicable fixes, review the current Next/React release line, rebuild and rerun targeted security/browser checks. Rotate application secrets after any deployment made with a vulnerable Next release. | Developer plus networked CI/security owner; credentials for the registry/deployment are required. See [Next advisory](https://nextjs.org/blog/CVE-2025-66478), [Next support policy](https://nextjs.org/support-policy), and [Sharp advisories](https://github.com/lovell/sharp/security/advisories). |
| P5-02 | P0       | Test-only embedding behavior remains production-selectable: `src/lib/vertexEmbedding.js` honors `QNA_EMBEDDING_FIXTURE=true` and the fixture failure sentinel, with no `NODE_ENV`/production hard stop. A production environment mistake could replace paid embedding behavior or intentionally force failures.                                                                                                                                                    | Hard-disable fixture code in production and preferably move it behind test-only dependency injection; add a negative production-config test.                                                                                                                                                           | Developer work and CI configuration review.                                                                                                                                                                                                                                                           |
| P5-03 | P0       | Every Storage object is publicly readable in `storage.rules` (`match /{allPaths=**} allow read: if true`). Admin-only writes do not prevent direct reads of draft Q&A media, unpublished uploads or files whose download token/URL is known.                                                                                                                                                                                                                       | Define public versus draft paths, require an active authorized session for draft reads, and verify published-media access with Storage emulator rules and signed/controlled URLs.                                                                                                                      | Developer work plus product approval for media visibility; Storage emulator/device/browser testing.                                                                                                                                                                                                   |
| P5-04 | P0       | Production identity and secrets cannot be certified from the repository. `src/lib/firebaseAdmin.js` requires parseable `GOOGLE_APPLICATION_CREDENTIALS_JSON`; provider secrets include Resend, Google/Vertex, registration/recovery, webhook, processor and scheduler secrets. Ignored `.env.local` contains live-looking credentials and is not an auditable production configuration source.                                                                     | Rotate any exposed or reused credentials, move production secrets to the hosting secret manager, validate the production project/bucket/authorized domains and provider sender/webhook configuration, and document a redacted environment checklist. Do not copy local env files into deployment.      | Release operator/client plus external Firebase, Resend, Google and hosting credentials; security review.                                                                                                                                                                                              |
| P5-05 | P0       | Notification delivery is code-complete but operationally disabled: `NOTIFICATION_PROCESSOR_ENABLED`, native registration/FCM, Q&A email retry scheduling and Hijri scheduler secrets/jobs remain unset or disabled. `firebase.json` contains rules/indexes/functions/storage but no checked-in scheduler definition.                                                                                                                                               | Configure and monitor jobs in approved staging first, confirm indexes are READY, verify provider idempotency/alerts and rollback, then obtain explicit production approval. Keep production disabled until that gate passes.                                                                           | Release operator and provider credentials; staging mailbox/push smoke test and scheduler access.                                                                                                                                                                                                      |
| P5-06 | P0       | Mobile release readiness is incomplete. `android/app/build.gradle` has version `1.0`/code `1`, release minification disabled, and conditionally omits Google services when `google-services.json` is absent; the manifest declares notification/location permissions but no release evidence exists. No `ios/` target, Xcode project or iOS signing configuration exists.                                                                                          | Create/approve native release targets, package IDs, privacy manifests/permission rationale, staging Firebase configuration, signing and store metadata; perform physical Android and iOS push/deep-link/permission checks and produce signed release builds.                                           | Developer plus Apple/Google developer credentials, signing assets and physical devices.                                                                                                                                                                                                               |
| P5-07 | P0       | Account deletion is intentionally emulator-only: `src/lib/accountDeletionAvailability.js` requires loopback Auth/Firestore and the UI says it is unavailable while retention policy is under review. `src/lib/accountDeletion.js` has cleanup logic, but there is no production-enabled end-user deletion path or approved retention/anonymization policy.                                                                                                         | Approve retention, Q&A anonymization, published-answer/audit treatment and support ownership; enable and test the production deletion path only after the policy, Auth disable/revoke, descendant cleanup and provider/device cleanup are reviewed.                                                    | Client/legal approval plus developer work and production Auth/Firestore testing; app-store account-deletion review.                                                                                                                                                                                   |
| P5-08 | P0       | Authoritative religious-calendar release remains approval-gated. The registry and occasion system intentionally default occasions off, while the handoff still lists pending authority scope, bilingual occasion text/schedules, Arafah source, Ramadan/Adhan presentation and production scheduler approval.                                                                                                                                                      | Obtain signed approval for each authority, source, enabled occasion, bilingual copy, schedule and correction policy; configure only approved dates and verify no estimated-date announcement path is enabled.                                                                                          | Client/religious authority approval plus staging verification.                                                                                                                                                                                                                                        |
| P5-09 | P1       | Privacy and store disclosures are incomplete for the implemented surface. `src/app/privacy-policy/page.jsx` says Q&A email is optional, while guest Q&A now requires email; it does not clearly inventory native push/device tokens, location, account ownership/anonymity, AI processing, retention/deletion behavior or mobile app data disclosures.                                                                                                             | Update bilingual/privacy and store data-safety disclosures to match the current code, including guest email/phone, notification devices, location/calendar use, AI processors, retention and deletion contact/process; obtain client/legal approval.                                                   | Client/legal approval and developer/content work.                                                                                                                                                                                                                                                     |
| P5-10 | P1       | Legacy account migration remains an operational risk. Runtime authorization is profile/session based, but `admins/{uid}`, custom claims and `ADMIN_UIDS`/`SUPERADMIN_UIDS` remain consulted for protection/deletion/migration compatibility. The repository does not prove that production Auth claims, profiles and legacy grants are reconciled.                                                                                                                 | Export an audited production inventory, reconcile roles/status/claims and remove stale legacy grants only under an approved migration/rollback plan; verify inactive staff and stale assignments after migration.                                                                                      | Developer/release operator plus production Firebase access and client approval.                                                                                                                                                                                                                       |
| P5-11 | P1       | Required-index readiness is not proven in production. `firestore.indexes.json` contains the expected Q&A/notification/native-push composites and the retry ledger uses single-field queries, but local emulator loading is not evidence that deployed indexes are READY.                                                                                                                                                                                           | Check deployed Firestore index state against `firestore.indexes.json`, run representative Q&A, inbox, processor, native-device and retry queries in staging, and retain the result.                                                                                                                    | Release operator with Firebase console/CLI access; staging data only.                                                                                                                                                                                                                                 |
| P5-12 | P1       | Abuse and boundary review remains incomplete even though the Q&A rate-limit transaction and Vercel header handling are implemented. `src/app/api/qna/user-submission/route.js` trusts the validated Vercel/forwarded-IP path, while other public AI/Q&A utility routes and legacy handlers require a separate production abuse/privacy review.                                                                                                                     | Verify trusted proxy configuration, quotas, body limits, authentication and public field contracts for all public routes; add hosting/WAF limits where required.                                                                                                                                       | Developer/security owner plus Vercel/provider configuration; targeted security tests.                                                                                                                                                                                                                 |
| P5-13 | P1       | The mobile auth copy still contains a stale placeholder for submitted questions (`src/app/app/features/auth/mobileAuthCopy.js`: `submittedPending`), despite the implemented Submitted screen and Stage 4.8 tracking verification. This can expose contradictory UI depending on the rendering path.                                                                                                                                                               | Trace the rendered locale path and remove or replace the unreachable/stale placeholder only after a focused mobile check confirms no regression.                                                                                                                                                       | Developer work; targeted mobile browser/device check.                                                                                                                                                                                                                                                 |
| P5-14 | P1       | Release configuration lacks evidence for webhook/provider boundaries. `src/app/api/webhooks/resend/route.js` verifies signed webhooks and sender allowlists, but production domain, sender, webhook secret, bounce handling, authorized Firebase domains and recovery/registration mailbox behavior are not verified.                                                                                                                                              | Perform approved staging provider smoke tests with real test mailbox/webhook fixtures, confirm sender/domain authentication and failure alerts, then document production values without storing secrets in the repository.                                                                             | External provider credentials and client/release approval; mailbox/webhook test.                                                                                                                                                                                                                      |
| P5-15 | P2       | Repository reproducibility is weaker than the application rules: `firebase.json` does not declare emulator ports/configuration, while the verification runs use temporary external emulator configuration. This is not a production exposure, but it increases the chance of running tests against the wrong project.                                                                                                                                              | Add a documented, non-secret isolated emulator profile or CI fixture and a fail-closed project/host check; keep production project IDs out of test defaults.                                                                                                                                           | Developer/CI work.                                                                                                                                                                                                                                                                                    |
| P5-16 | P2       | Unapproved occasion defaults, legacy direct management handlers, static Saved/other placeholders and non-release admin surfaces remain in the repository. They are not all launch blockers if excluded from the public scope, but must be explicitly excluded from navigation and launch acceptance.                                                                                                                                                               | Record the accepted launch surface and either hide/disable or schedule the remaining surfaces; do not activate religious dates or unrelated WhatsApp infrastructure by implication.                                                                                                                    | Client scope approval; developer work where exposure is found.                                                                                                                                                                                                                                        |

#### Evidence boundaries

- Confirmed in this audit: current dependency versions, failed networked `npm audit`, public Storage read rule, fixture environment branch, disabled/missing operational scheduler configuration, emulator-only account deletion gate, absent iOS target, native Android release configuration, privacy-policy mismatch, stale Submitted copy, and the checked-in rules/indexes/config files named above.
- Not certified by this audit: live provider credentials, deployed Firestore index state, production Auth claims/profile inventory, Firebase/Resend domain verification, physical-device behavior, store review acceptance, or real email/FCM delivery. No production systems were contacted or changed.
- The existing Stage 4.8 emulator, mock-provider, lint and build results remain valid evidence for code paths already recorded there; they do not close the operational, dependency, Storage, native-release or approval findings above.

#### Ordered Phase 5 completion checklist

1. **Security gate:** rotate/reissue any exposed credentials; run a networked dependency audit; upgrade/fix Next/React/Sharp as required; hard-disable test fixtures in production; review webhook and public-route abuse boundaries.
2. **Data and access gate:** approve retention/deletion/anonymity policy; reconcile production Auth profiles, claims and legacy grants; verify Firestore indexes READY; close the Storage draft-media exposure with emulator evidence.
3. **Provider gate:** configure redacted staging environment values, Firebase authorized domains, Resend sender/webhook, Google/Vertex, recovery/registration and Upstash/hosting settings; run mock and approved staging mailbox/webhook checks with alerts and idempotency evidence.
4. **Notification gate:** configure staging processor, Q&A email retry, Hijri reminder/occasion jobs and FCM registration only; verify cutover, retry exhaustion, deduplication, authority revalidation and rollback; keep all production flags disabled.
5. **Calendar approval gate:** obtain authority, date-source, bilingual-copy, occasion, Arafah, Ramadan/Adhan and correction approvals; configure only approved authoritative dates and preserve disabled defaults.
6. **Account/privacy gate:** publish corrected privacy/data-safety/account-deletion disclosures and support contact; verify registered/guest Q&A email policy and account ownership/anonymity wording in both languages.
7. **Native release gate:** complete Android staging Firebase/signing configuration and physical checks; create iOS target/signing/configuration and physical checks; verify permissions, push, deep links and release builds.
8. **Client acceptance gate:** resolve or explicitly accept the Submitted placeholder and any launch-scope placeholders/routes; confirm staff access, draft media visibility and calendar presentation.
9. **Final evidence gate:** run only the approved focused staging matrix, record passed/failed/skipped results and rollback evidence, then obtain written launch approval. Do not enable production delivery, scheduling, registration or provider credentials until every P0 is closed and P1 exceptions are explicitly accepted.

#### Stage 5.2 handoff

### Stage 5.2 production security and dependency hardening

Stage 5.2 verified the three code-level P0 items in scope before changing them. No production project, provider, deployment or production data was contacted or changed.

#### Resolved or materially remediated findings

- **P5-02 is resolved in code.** `src/lib/embeddingConfig.js` now throws when `NODE_ENV=production` and `QNA_EMBEDDING_FIXTURE=true`; `src/lib/vertexEmbedding.js` uses that guard before any fixture output or failure sentinel. `tests/embedding-config.test.mjs` covers the production denial and the test-only enablement path. CI/deployment configuration must still reject the variable rather than relying only on application behavior.
- **P5-01 is partially resolved.** The application and Functions manifests/lockfiles now pin Sharp `0.35.6`, which includes the current Sharp maintainer fix for the librsvg advisory. No Next.js major-version migration was made. Next `15.3.6` still carries its own optional nested Sharp `0.34.5`; it was not overridden because that dependency is owned by the pinned Next release and changing it independently needs compatibility certification.
- **P5-03 is materially reduced for new rule-governed objects.** `storage.rules` now denies catch-all reads, permits draft reads only to an active admin/superadmin session, and permits anonymous reads for published article covers and published DigiPaper documents. New calendar uploads and Duas use `calendar/{calendarDocumentId}/...`, allowing publication-gated reads. The intended future Q&A layout is `qna-images/{publishedQnaId}/...`; timestamp-based legacy Q&A objects remain private under rules until migrated. Existing ad signed URLs continue to work independently of rules, while direct SDK reads are no longer globally public.

#### Storage and URL security boundary

The rules change does **not** revoke existing Firebase download-token URLs. Existing article, calendar, DigiPaper, ad and `qna-images/{timestamp}.jpg` URLs stored in Firestore or submitted Q&A records require a production inventory and migration decision. In particular, legacy calendar paths cannot be mapped to a publication document from their object name, and legacy Q&A paths cannot prove release state from their object name. Do not treat a successful rules deployment as revocation of those URLs. A follow-up migration must inventory object metadata and Firestore URL fields, map released media to the new paths, issue controlled published URLs, and revoke or rotate old download tokens only after published readers and Open Graph/PDF routes are verified.

The application still uses direct Firebase URLs for several public readers, while server APIs use fresh publication reads and `no-store` responses. Direct token URLs therefore remain an independent cache and authorization boundary. Before release, review CDN/browser caches for old article, Q&A, PDF and image responses and test withdrawal/unpublish behavior using the new paths. Admin SDK upload endpoints remain role-guarded; the Storage rules independently fence direct SDK writes and draft reads, including inactive and revoked sessions through the Firestore profile/session cutoff.

#### Verification

- Passed: `node --test tests/embedding-config.test.mjs tests/backend-security.test.mjs tests/account-access.test.mjs` (3 test files passed; account/backend cases not using an emulator were covered by their existing fixtures).
- Passed: targeted ESLint for `src/lib/embeddingConfig.js`, `src/lib/vertexEmbedding.js`, the calendar upload/Dua routes and the new embedding test.
- Passed: `npm run build` using the repository's existing isolated build environment; Next.js production compilation, static generation and type/lint checks completed.
- Passed: lockfile/package consistency check shows application Sharp `0.35.6` and Functions Sharp `0.35.6`.
- The initial Stage 5.2 run skipped the Firebase emulator matrix because no shell `firebase` executable was available. Stage 5.2B supersedes that gap: the cached Firebase CLI/JBR run passed the focused Auth/Firestore/Storage matrix; the remaining limitation is the Auth-disabled/revoked-token cutoff synchronization recorded below.
- Skipped/blocked: `npm audit --omit=dev`. The npm advisory endpoint returned `ENOTFOUND registry.npmjs.org`; the install summary is not a clean advisory certification. A networked CI audit remains required, including review of Next's nested optional Sharp dependency.

#### Remaining P0/P1 blockers and next Phase 5 handoff

- **P0 remains:** complete the networked dependency audit and certify the Next nested Sharp/Next release decision; inventory and migrate legacy public download URLs and timestamp-based Q&A media; operationally synchronize Auth disable/revoke actions with the profile cutoff; rotate and validate production secrets; complete provider/scheduler, mobile release, deletion-policy and religious-calendar approvals from P5-04 through P5-08.
- **P1 remains:** privacy/store disclosures, legacy role/grant reconciliation, deployed Firestore index readiness, public-route abuse limits, stale mobile Submitted copy and provider/webhook staging evidence (P5-09 through P5-14).
- **Next handoff:** Stage 5.3 should run in an isolated staging Firebase project. Reuse or pin the cached Firebase CLI in CI, load the checked-in Firestore and Storage rules, seed only fixture media and profiles, and retain the guest/owner/Ustaad/admin/inactive/revoked read/write evidence against published and draft article, DigiPaper, calendar and Q&A objects. Then produce the redacted URL/token inventory and approve the private-media migration and rollback plan. Keep production providers, schedulers, credentials and data unchanged.

Stage 5.2 did not deploy, commit, activate production delivery or scheduling, send communications, alter production data, or claim that existing public URLs were revoked.

### Stage 5.2B Firebase Storage security verification

Stage 5.2B reused the cached Firebase CLI v15.27.0 at `/home/shafee-ee/.npm/_npx/7750544ccf494d8b/node_modules/firebase-tools`, the cached Firestore emulator, the local JBR, and a temporary `/tmp/alansar-stage52-config/firebase.json`. Auth, Firestore and Storage ran under the demo-only `demo-stage23` project with the checked-in `firestore.rules`, `storage.rules` and indexes. No production project, bucket, credentials or data was accessed.

#### Results

- The focused emulator run passed **14 tests**: the new `tests/storage-rules-stage52.test.mjs` matrix (3 tests) and the existing `tests/account-access.test.mjs` suite (11 tests). The existing suite's arbitrary-object expectation was corrected from anonymous 200 to the now-intended 403.
- Anonymous reads succeeded for published article covers, published DigiPaper files, published calendar media and Duas under `calendar/{calendarDocumentId}/...`, and published Q&A media under `qna-images/{publishedQnaId}/...`.
- Anonymous reads were denied for draft/unpublished articles, DigiPaper, calendar, Q&A and miscellaneous objects, missing publication documents, and legacy timestamp-based `qna-images/{timestamp}.jpg` paths. Admin and superadmin sessions could read drafts/private objects; regular users and Ustaads could not.
- Actual Firestore `status` values controlled publication. A missing document is now explicitly denied with `firestore.exists(...)` before reading `.data`; this fixed the emulator's null-value warning and is the only rule defect found in this pass.
- Stale and inactive staff sessions were denied after the profile `sessionsValidAfter`/status fence. The test also demonstrated an important Firebase boundary: disabling an Auth user or revoking refresh tokens does not invalidate an already-issued Storage request by itself. The request remained allowed until the Firestore session cutoff was advanced. Account lifecycle and operator disable/revoke procedures must update the profile cutoff atomically or direct Storage Rules cannot observe the Auth-side change.
- The embedding production guard still passes `tests/embedding-config.test.mjs` and targeted ESLint passes. The lockfiles show application Sharp `0.35.6`, Functions Sharp `0.35.6`, and Next `15.3.6`'s nested optional Sharp `0.34.5`. No unrelated Next upgrade or override was made; the nested advisory decision remains a P0 certification item.

#### Non-destructive download-token migration and revocation plan

No inventory or token operation was performed. The repository identifies these URL-bearing surfaces: article `coverImage`, DigiPaper `pdfUrl`/`coverImageUrl`, calendar and Dua `imageUrl` plus `storagePath`, and Q&A `image_urls`. Existing writers also create Firebase download-token URLs for article and calendar media; the Q&A client historically uses timestamp-based `qna-images/{timestamp}.jpg`, while DigiPaper uses `digipaper/{slug}/...`.

The approved follow-up should be read-only first: export the URL fields and object names from an isolated/staging copy, list object metadata without downloading content, classify each object against its Firestore publication record, and produce a redacted mapping of legacy path → content document → released/draft state. Do not change or delete objects during inventory. For released media, copy to the publication-gated path, update the corresponding Firestore URL/path fields in a coordinated migration, dual-read during rollout, and verify website/mobile/Open Graph/PDF/Q&A readers. For drafts, move to the private path and update editorial references. Only after a successful rollback window should an operator rotate/remove legacy `firebaseStorageDownloadTokens` metadata or otherwise revoke old links. Existing token URLs must be treated as live until that operation is explicitly completed; this Stage 5.2B run did not revoke them.

#### Stage 5.2B handoff

The Storage rules and new calendar path are emulator-verified, but P5-03 remains open for legacy URL/token migration and for wiring future Q&A uploads to the publication-gated Q&A path. The Auth-disabled/revoked-token limitation is also an operational P0: every disable, demotion, deactivation or revoke workflow must advance the Firestore session cutoff before direct Storage access can be guaranteed closed. Stage 5.3 should run the read-only URL inventory and staging migration rehearsal, certify the nested Sharp/Next decision through a networked advisory audit, and retain the 14-test emulator evidence before any production rules or media operation is considered.

### Stage 5.3 account management and privacy compliance

Stage 5.3 prepared account deletion, account-security and privacy changes without enabling production deletion, deleting real accounts, sending real mail or changing production data.

#### Account deletion and session security

- `src/lib/accountDeletionAvailability.js` now supports a production-capable path only when both `ACCOUNT_DELETION_ENABLED=true` and `ACCOUNT_DELETION_POLICY_APPROVED=true` are explicitly set. Both are false by default. The existing emulator gate remains available only for a `demo-*` project with loopback Auth and Firestore hosts. No production environment was enabled.
- The deletion job still requires recent authentication, a `DELETE` confirmation, an active regular-user profile, no staff role/claim/allowlist/membership grant, and no cross-account target. Acceptance transactionally marks the profile inactive, sets `accountDeletionPending`, and advances `sessionsValidAfter` before cleanup. Cleanup disables Auth, revokes refresh tokens, deletes owned bookmarks, notification devices/inbox/delivery records and registration reservations, then deletes Auth/profile and retains only the minimal completion marker. Interrupted cleanup is resumable and idempotent.
- Application-controlled role/status changes already set `sessionsValidAfter` and hold `pendingSessionRevocation` until Firebase revocation and audit finalization complete. The deletion path now shares the same explicit enabled gate. Direct Firebase Auth disable/revoke alone still cannot fence an already-issued Storage token; every operator or lifecycle action must advance the Firestore cutoff as part of the same approved procedure.
- Registration now returns the same initial `202` shape for existing and new email addresses. Existing accounts receive no OTP; the final creation step remains protected by the verified registration token and returns a conflict only after that proof. This removes the initial email-enumeration response while preserving rate limits, cooldowns, OTP attempt limits and IP/email keyed counters.
- Password recovery continues to use a trusted HTTPS application origin, uniform responses, hashed rate-limit counters and the allowlisted mobile return-path validator. The targeted browser run verified reset completion and safe return behavior.

#### Personal information and decisions requiring client approval

The current deletion job removes the account profile, username reservation, bookmarks, private inbox/delivery records, notification-device records and owned registration challenge/pointer. It does not automatically remove Q&A submissions, original question text, names, email/phone contact fields, workflow history, responses, assignments, published answers, audit records, Firebase/Storage media, Resend mail/webhook copies, provider logs, exports, backups or legal-hold material. A profile photo URL is not treated as account-owned media.

The service owner/legal reviewer must approve, without assumption:

- retention and anonymization of unpublished submissions, published questions/answers, contact fields, owner/author attribution, assignments, workflow history and audit records;
- treatment of guest submissions, anonymous display, published-answer linkage and correction/withdrawal requests;
- retention of the completed deletion marker and account/security audit records;
- deletion scope for Storage media, email/webhook/provider copies, downloaded exports, backups, logs and device/provider records;
- support ownership, legal holds, recovery after an interrupted job and the production operator recovery path;
- whether staff and privileged accounts use manual review only, and the Android/store account-deletion support URL and wording.

No fixed retention period, legal assurance or automatic Q&A erasure promise was added.

#### Privacy and public deletion access

- `src/app/privacy-policy/page.jsx` now accurately identifies account identity/contact fields, Q&A contact requirements, bookmarks, selected location/city, notification/device information, local preferences, Firebase/Google Cloud, Resend and Gemini/Vertex processing, and the unresolved retention/deletion decisions. The prior statement that guest email was optional was corrected. A Kannada account/location/notification summary was added without inventing policy terms.
- `src/app/delete-account/page.jsx` provides a public bilingual deletion-information URL. It links to the sign-in flow, explains the current cleanup scope and pending policy decisions, and displays the disabled-by-default state. It does not delete an account or bypass authentication. The authenticated mobile deletion page remains protected by the current-session and confirmation checks.

#### Legacy account migration procedure

`scripts/plan-legacy-account-migration.mjs` is a read-only snapshot planner. It accepts a locally exported/redacted inventory of `users`, Firebase Auth users/claims, `admins/{uid}`, and the effective admin/superadmin UID lists; emits per-UID reconciliation/hold rows; flags missing Auth/profile records, inactive/disabled accounts and legacy superadmin grants; and refuses `--apply`. It performs no Firebase reads or writes and was exercised with a fixture snapshot.

The production procedure remains: freeze privileged edits, export and secure a timestamped inventory, reconcile expected role/status with an authorized owner, require at least one independently tested active superadmin recovery path, dry-run conflicts, backfill only approved profiles through Admin SDK, preserve legacy grants during the mixed-version window, verify sign-in and former-staff denials, then remove obsolete claims/membership/allowlist grants only after rollback review. Rollback is an audited forward correction, not a blanket snapshot restore, and must not restore intentionally removed privileges or lock out all superadmins.

#### Stage 5.3 verification

- Passed: isolated `demo-stage27` Auth/Firestore/Storage deletion suite, 3 tests. It covered disabled-by-default gating, recent-authentication/staff/legacy-grant/cross-account restrictions, interrupted cleanup, retry idempotency, session fencing, owned-record deletion and retained Q&A/audit records.
- Passed: targeted mobile browser suite on a production build against isolated `demo-stage24`, 4 tests: registration, existing-account non-enumeration, Kannada guidance, password recovery safe destinations and account deletion UI/cleanup.
- Passed: isolated production build with fixture public Firebase settings; the build includes `/delete-account` and all existing routes.
- Passed: targeted Node tests for embedding production guard and mobile return-path validation.
- Passed: targeted ESLint with zero errors. The repository configuration ignored the two JSX page paths and reported them as warnings; no lint failure occurred.
- Passed: read-only legacy migration planner fixture and explicit `--apply` refusal.
- Not rerun in this stage: the Stage 5.2B 14-test Storage publication matrix remains valid evidence; this stage reused the same cached emulator setup and added no Storage rule changes.

#### Remaining blockers and Stage 5.4 handoff

- **P0/client decision:** approve Q&A, published-answer, contact, audit, provider-copy, backup and legal-hold retention/anonymization rules before setting either production deletion gate flag.
- **P0/operational:** implement and rehearse a single operator workflow that advances `sessionsValidAfter` whenever Auth is disabled/revoked, including direct operator actions; otherwise Storage Rules cannot fence already-issued tokens.
- **P1:** complete the production legacy-account inventory, reconciliation, superadmin recovery validation and staged cutover; complete privacy/store data-safety disclosures and obtain organization/legal approval for the bilingual wording.
- **P1:** review registration and public AI/Q&A abuse limits, provider email configuration, real support contact, device-token cleanup and Storage URL migration together with the earlier Phase 5 gates.
- **Stage 5.4:** run the approved staging account-lifecycle rehearsal with deletion disabled in production: seed approved fixture roles, perform migration dry-run and rollback, exercise recovery and interrupted deletion, verify Storage/session cutoffs, confirm privacy/deletion links and capture client decisions. Keep production deletion flags false, providers inactive and all production accounts/data untouched.

### Stage 5.4A Android native application preparation

Stage 5.4A produced an installable Android debug APK from the current web application and Capacitor project. No deployment, provider activation, production mutation, signing-credential generation or commit was performed.

#### Build and artifact

- Web build passed with `npm run build` using Next.js `15.3.6`; static generation completed for 121 pages and the current account-deletion/privacy routes were included.
- Capacitor synchronization passed with `CAPACITOR_APP_URL=https://www.alansarweekly.com/app node_modules/.bin/cap sync android`.
- Android compilation passed offline with the existing Android Studio JBR and SDK: `JAVA_HOME=/opt/android-studio/jbr ANDROID_HOME=/home/shafee-ee/Android/Sdk ./gradlew --offline :app:assembleDebug` from `android/`.
- APK: [android/app/build/outputs/apk/debug/app-debug.apk](/home/shafee-ee/Projects/AlAnsarWeekly/android/app/build/outputs/apk/debug/app-debug.apk), 51 MiB, SHA-256 `361bd0708bddf96f68fad5499d31d09789fa2dd81bc9249edd7e4e7ecaf793f6`.
- The APK embeds the hosted HTTPS origin `https://www.alansarweekly.com/app`; `server.cleartext` is false. For staging/device validation, set `CAPACITOR_APP_URL` to the approved staging origin before `cap sync` and rebuild. Automated mutation tests were not run against the hosted origin.

#### Native configuration verified

- Application ID is `com.alansarweekly.app`; display name is `AlAnsar Weekly`; version is `1.0`/versionCode `1`; min SDK is 24 and compile/target SDK are 36.
- The existing launcher icons and portrait/landscape splash assets are packaged. No asset redesign was made.
- The APK manifest contains Internet, coarse/fine location and Android 13 notification permissions. Generated plugin metadata contains Capacitor App, Geolocation, Haptics, Push Notifications and Capgo Compass. The APK also contains the expected VIBRATE/network/FCM library permissions contributed by dependencies.
- Safe-area handling is present in the web shell, masthead, floating bottom navigation and DigiPaper reader via `env(safe-area-inset-*)`. The existing mobile UI supplies the WebView form controls and PDF reader; no redesign was made.
- Location, compass, haptics and native push code paths are registered and guarded for native availability. Authentication persistence remains the hosted Firebase WebView persistence path and requires a physical cold-start/relaunch check.
- The debug build uses the standard local debug signing configuration. No release keystore, password, signing key or Google service account was generated or exposed.

#### Release and compatibility gaps

- `google-services.json` is intentionally absent, so the build succeeds without applying the Google Services Gradle plugin, but FCM registration cannot be certified or activated. An approved staging Firebase Android app configuration is required before push testing; production FCM must remain inactive.
- No Android App Links/deep-link intent filter or Capacitor `appUrlOpen` handler exists. Password recovery safely targets the HTTPS `/app/reset-password` page, but a link opened from an external browser is not proven to reopen the installed app. Add and verify an approved HTTPS association only as part of the later deep-link/recovery release decision.
- No physical device or `adb` executable was available in this environment. Hardware Back, keyboard/IME resize and focus behavior, status-bar/safe-area rendering, location/compass sensor behavior, haptics, notifications, PDF viewing, external links and recovery links remain unverified on hardware. The App plugin is registered, but no application-level `backButton` listener was found; verify Capacitor/WebView history behavior and decide whether explicit handling is required.
- Version 1.0/code 1, release minification, store metadata, privacy/permission disclosures and release signing remain release-owner decisions. The release build must use a protected keystore supplied by the owner; do not place it in the repository or logs.
- No confirmed build or manifest defect was found in this pass. Gradle emitted only the existing `flatDir` warnings and a dependency deprecation warning from the push plugin.

#### Physical-device checklist

Use an approved staging origin and Firebase project for this checklist, with production providers and mutation automation disabled:

1. Install the debug APK; verify package/display/version, cold start, relaunch and Firebase Auth persistence, including account isolation and sign-out.
2. Exercise permission prompts and denial/retry for location, compass and notifications; verify Qibla heading, haptics, vibration and notification-token registration only in staging.
3. Check status-bar contrast, safe-area insets, floating bottom navigation, Android Back through nested pages/PDFs, keyboard open/close, focus order, labels and IME submission on login, registration, recovery, Q&A and profile forms.
4. Open a published DigiPaper PDF, rotate/relaunch, test loading/error states, external links and password-recovery links from both WebView and the device browser.
5. Verify no draft/private media is exposed, no production account/data is mutated, and network loss/recovery does not leave stale authenticated or privileged state.
6. Capture device model/Android version, permission results, backend origin, APK hash and any failure before preparing a release-signed build.

#### Stage 5.4 handoff

Stage 5.4B should perform the approved staging physical-device matrix, add Firebase Android configuration only for staging, verify deep-link/password-recovery behavior, and produce a release-readiness decision for versioning, disclosures, signing and FCM. Keep the current production-origin debug APK out of automated mutation tests, keep production FCM/providers disabled, and do not generate or share release credentials. The earlier P5-06 mobile-release blocker is partially advanced by this reproducible debug build but remains open until physical validation, staging Firebase configuration, deep-link behavior, store disclosures and release signing are complete.

### Stage 5.4B local-network manual-testing defect fixes

Stage 5.4B addressed two defects reported while using the mobile application over a non-secure LAN HTTP origin. No deployment, production-data change, security-rule change or production provider activation was performed.

#### Secure client operation IDs

- Added `src/lib/clientUuid.js`, a shared browser UUID utility. It uses `crypto.randomUUID()` when available and otherwise creates an RFC 4122 version-4 identifier from `crypto.getRandomValues()`. If no secure random source exists, it fails closed; it never uses `Math.random()`.
- Replaced browser-side UUID calls in the staff question/answer workflows, Q&A submission retry key, article likes, calendar event editing and website workflow operation map. Server-side Node `randomUUID()` usage remains unchanged.
- Existing retry/idempotency behavior is preserved: the staff question detail keeps the same ID for the same failed action, assignment drafts persist the operation ID, Q&A submission keeps its request ID, and workflow operation maps continue reusing IDs for a key.
- Root cause confirmed: `crypto.randomUUID()` is unavailable in the reported insecure LAN HTTP context, while `crypto.getRandomValues()` remains the appropriate secure fallback.

#### Shared mobile confirmation dialog

- `ConfirmationDialog` now accepts a `mobile` mode used by mobile staff dialogs. It applies a viewport-relative width with consistent 1rem side margins, a 430px maximum, max-height/scroll handling for short screens and the existing native modal backdrop/focus/keyboard behavior.
- Mobile dialog colors use the Al Ansar palette (`#104B84`, `#142C54`, `#42566E`, `#DCE4ED`, `#071B32` backdrop). The website Hijri calendar dialog remains on its existing non-mobile styling and sizing.
- The shared mobile shell was verified by the existing Q&A layout regression at 360px, 390px and 430px; document scroll width remained equal to the viewport.

#### Verification and limitations

- Passed: `node --test tests/client-uuid.test.mjs`, including forced absence of `randomUUID` and validation of the `getRandomValues()` v4 fallback.
- Passed: isolated production build with demo Firebase public settings; 121 static pages generated.
- Passed: focused mobile Q&A layout browser test against cached isolated `demo-stage24` Auth/Firestore/Storage emulators. It exercised the shared mobile confirmation dialog at 360/390/430px and passed.
- The broader workflow browser fixture reached its existing embedding-failure/publish section but could not complete because it expects a test embedding fixture while the production build correctly rejects `QNA_EMBEDDING_FIXTURE` under the Stage 5.2 fail-closed guard. This was not a failure of the UUID or dialog changes, and the fixture was not enabled or bypassed.
- Targeted lint passed for `src/lib/clientUuid.js` and `tests/client-uuid.test.mjs`. A broader lint invocation reported two pre-existing conditional-hook errors in `src/components/ArticleView.js` and ignored-file warnings for repository paths; those errors are unrelated to this change and were not refactored.
- The reported live `192.168.1.6:3000` server was not running in this environment, so direct LAN-origin browser execution could not be repeated here. The insecure-origin compatibility is covered by the fallback unit test; physical/LAN confirmation remains a manual staging check.

#### Stage 5.4B handoff

Repeat the Admin Reject Question action over the staging LAN HTTP origin and confirm the operation reaches the workflow API, retries with the same operation ID after a transient failure, and leaves exactly one workflow transition/audit record. Confirm the dialog remains within 360/390/430px device containers and that website dialogs remain unchanged. Keep the production embedding guard enabled and use isolated fixtures for any further mutation tests.

#### Stage 5.4B notification inbox index investigation

The confirmed manual failure was an index-readiness/deployment gap, not a notification route or security-rule defect. The local application uses Firebase project `alansarweekly-a8d84`: `.firebaserc`, `FIREBASE_PROJECT_ID` and `NEXT_PUBLIC_FIREBASE_PROJECT_ID` agree. The checked-in local credentials were not printed or copied into this record. The cached Firebase CLI is v15.27.0, but its local CLI session is not authenticated, so `firebase firestore:indexes` could not be used. A read-only authenticated Firestore REST lookup, using the existing local server identity in-process and printing no credential material, confirmed the deployed state for that project.

Actual notification query shapes are:

| Source/query                                                                                                                 | Required fields and order                                    | Purpose                                                                       | Local definition | Deployed state at this check |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------- | ---------------- | ---------------------------- |
| `src/app/api/workflow/route.js` → `notificationInboxQuery().orderBy("createdAt", "desc")` for an admin/superadmin            | `recipientUid ASC`, `createdAt DESC`                         | Legacy staff notification list                                                | Present          | Missing                      |
| Same route → `notificationInboxQuery().where("read", "==", true).count()`                                                    | `recipientUid ASC`, `read ASC`                               | Legacy read/unread calculation                                                | Present          | Missing                      |
| `src/lib/notificationInboxActions.js` → mobile All page and its count-independent page query                                 | `recipientUid ASC`, `type ASC`, `createdAt DESC`             | All-filter pagination; also the Ustaad/filtered legacy list                   | Present          | Missing                      |
| Same module → unread count (`read == false`)                                                                                 | `recipientUid ASC`, `type ASC`, `read ASC`                   | Unread count used by `/api/notifications?count=true` and every inbox response | Present          | Missing                      |
| Same module → Unread page and `markNotificationInboxRead` (`read == false`, `createdAt <= cutoff`, `orderBy createdAt desc`) | `recipientUid ASC`, `type ASC`, `read ASC`, `createdAt DESC` | Unread pagination and bounded mark-all-read batches                           | Present          | Missing                      |

`readPersonalPage` adds descending document ID as the tie-breaker. Firestore supplies that implicit key component for these composite definitions; it is not a separately declared local field. The All and Unread filters therefore require the third and fifth rows respectively, while unread counts require the fourth row. The count-only request returning HTTP 200 is consistent with its different query path succeeding locally or against an already-supported query plan; it does not prove that the list, filtered count and pagination composites are deployed.

The deployed Firestore index listing returned no `notifications` entries, and no notification index was observed in `READY`, `CREATING`/building, or an error state. Thus all five notification composites above are absent, rather than incorrectly configured or still building. No document, rule, index or production setting was changed during this investigation. The existing local notification entries in `firestore.indexes.json` are complete and correctly ordered; no local index-file edit is required.

The approved minimal resolution was to create only these five collection-scope indexes in the Firebase project that serves the approved environment:

```text
notifications: recipientUid ASC, createdAt DESC
notifications: recipientUid ASC, read ASC
notifications: recipientUid ASC, type ASC, createdAt DESC
notifications: recipientUid ASC, type ASC, read ASC
notifications: recipientUid ASC, type ASC, read ASC, createdAt DESC
```

If CLI authentication is approved and available, verify first with the cached CLI and then create only the individual missing definitions through the Firebase Console or the Firestore Indexes API. Do not run `firebase deploy --only firestore:indexes` because that would reconcile the entire checked-in file and could alter unrelated indexes. The verification command is:

```bash
node /home/shafee-ee/.npm/_npx/7750544ccf494d8b/node_modules/firebase-tools/lib/bin/firebase.js firestore:indexes --project alansarweekly-a8d84 --json
```

In Firebase Console, the equivalent manual path is: select `alansarweekly-a8d84` → Firestore Database → Indexes → Composite → Create index; choose collection ID `notifications`, scope `Collection`, add only the fields for one row above with the shown directions, and repeat for the other four rows. Wait until each is `Enabled/Ready`. The Console may display the automatic `__name__` tie-breaker; leave it at the default. Confirm the five exact field sequences are present and Ready before retesting `/api/notifications?filter=all&lang=en`, `/api/notifications?filter=unread&lang=en`, both paginated cursors, `/api/notifications?count=true`, and mark-all-read. This production creation was completed under the explicit authorization recorded below.

#### Notification index handoff

The index portion of P5-11 is complete: an authorized operator created only the five missing `notifications` composites, all reached `READY`, and the existing deployed indexes were preserved. After readiness, repeat the manual inbox test with All and Unread data, a second page with tied `createdAt` values, unread count/bell display, and bounded mark-all-read. Keep the production application, documents and rules unchanged while that manual retest remains outstanding.

#### Prior authorized index-creation attempt (blocked)

On 9 December 2026, the authorized creation attempt re-read the five target definitions from `firestore.indexes.json`, listed deployed indexes first, and found no matching notification signatures. The first exact create request was rejected by Firestore with HTTP 403 `PERMISSION_DENIED` (`The caller does not have permission`). The request therefore stopped before creating any index; no duplicate check was bypassed and no existing index was modified.

| Target definition                                            | Result                                             | Operation/index state            |
| ------------------------------------------------------------ | -------------------------------------------------- | -------------------------------- |
| `recipientUid ASC`, `createdAt DESC`                         | Not created; API rejected creation with 403        | No operation returned; not READY |
| `recipientUid ASC`, `read ASC`                               | Not attempted after the first permission rejection | No operation/index; not READY    |
| `recipientUid ASC`, `type ASC`, `createdAt DESC`             | Not attempted after the first permission rejection | No operation/index; not READY    |
| `recipientUid ASC`, `type ASC`, `read ASC`                   | Not attempted after the first permission rejection | No operation/index; not READY    |
| `recipientUid ASC`, `type ASC`, `read ASC`, `createdAt DESC` | Not attempted after the first permission rejection | No operation/index; not READY    |

The earlier failed attempt ended with a final read-only listing confirming that none of the five target signatures existed; the cached CLI then had no authorized accounts. That blocker was resolved when the operator authenticated the CLI account recorded below. No application code, rules, documents, existing indexes or full index configuration were deployed or changed.

#### Resumed authorized creation result

On 9 December 2026, the resumed task used the authenticated Firebase CLI account `alansarweekly786@gmail.com` for project access and the Firestore API calls. The account was verified against the target project and granted `datastore.indexes.create`, `datastore.indexes.get` and `datastore.indexes.list`. The precheck found all five notification signatures absent. Only those five definitions from `firestore.indexes.json` were submitted individually; no index deployment reconciliation, deletion, rule change, document write or application deployment was performed.

| Definition                                                   | Deployed index | Final state |
| ------------------------------------------------------------ | -------------- | ----------- |
| `recipientUid ASC`, `read ASC`                               | `CICAgLiIjZIK` | `READY`     |
| `recipientUid ASC`, `createdAt DESC`                         | `CICAgNi4o4sK` | `READY`     |
| `recipientUid ASC`, `type ASC`, `createdAt DESC`             | `CICAgLjRyYIK` | `READY`     |
| `recipientUid ASC`, `type ASC`, `read ASC`                   | `CICAgJjmnIgK` | `READY`     |
| `recipientUid ASC`, `type ASC`, `read ASC`, `createdAt DESC` | `CICAgNjaxJEK` | `READY`     |

The fully qualified deployed names are under `projects/alansarweekly-a8d84/databases/(default)/collectionGroups/notifications/indexes/` with the IDs shown above. The indexes briefly reported `CREATING` and all five subsequently reached `READY`. The remaining action is the authorized manual inbox retest for All, Unread, pagination, unread counts and mark-all-read.

#### Stage 5.4B mobile Q&A experience refinement

The mobile Q&A flow was updated to be search-first. The compact homepage search now routes to `/app/qna?query=...`; it no longer opens the submission form automatically. The dedicated screen reuses the existing `/api/qa-search` relevance thresholds and response shapes, including best matches, multiple matches, single-word/topic exploration, loading, empty and request-error states. Low-confidence results are not used as filler. Search results and the original query remain in the URL while opening and returning from an answer.

The answer view now presents the question, full answer, source/attribution, compact existing bookmark and share actions, related questions, and a contextual submission prompt in that order. The prompt carries the original search query into the existing submission form. The existing `/api/qna/by-id`, `/api/qna/[id]/related`, released-content checks and `BookmarkButton` infrastructure remain in use.

Sharing now uses `@capacitor/share` on native Capacitor platforms, the browser Web Share API where available, and a copy-link fallback. Links use the stable public HTTPS origin `https://www.alansarweekly.com` and the published answer ID with the selected language; localhost, private submissions and authenticated routes are not shared. Share cancellation is treated as a normal completion.

The existing `AskQuestionBox` backend and workflow were retained. The mobile form now has localized English/Kannada labels, stronger back-link contrast, responsive fields, consistent touch-sized controls, keyboard-friendly form submission, localized loading/error/success states, and cancellation back to the prior search query. Guest/authenticated rules, anonymous submission, validation, rate limits, idempotency, email delivery and the admin/Ustaad publication workflow were not changed; WhatsApp delivery was not reintroduced.

Changed files for this refinement:

- `src/app/app/AppShell.jsx`
- `src/app/app/AppHome.jsx`
- `src/app/app/qna/submit/QnaSubmitScreen.jsx`
- `src/components/AskQuestionBox.jsx`
- `src/components/QnaShareButton.jsx`
- `tests/mobile-auth.browser.mjs`
- `package.json` and `package-lock.json` (`@capacitor/share`)

Verification completed:

- Production build passed and generated the existing 121 routes.
- `npx cap sync android` passed with `@capacitor/share@8.0.3` installed.
- Android debug APK build passed with `JAVA_HOME=/home/shafee-ee/.jdks/jbr-21.0.11 ANDROID_HOME=/home/shafee-ee/Android/Sdk ./gradlew --offline :app:assembleDebug`. The Android Studio JBR at `/opt/android-studio/jbr` was incompatible with the installed Gradle tooling (class-file major version 69), so the repository JBR 21 was used.
- Direct Playwright smoke coverage passed for homepage search navigation, best and other matches, no-match submission, failed-search error handling, answer return-state/query preservation, explicit prefilled submission, cancellation, Kannada search and a 390px viewport. API responses were intercepted with isolated fixture data; no production documents were written.
- Direct share smoke passed and asserted `https://www.alansarweekly.com/qna/share-qna?lang=en`, rather than a localhost URL.
- The focused browser scenario was added to `tests/mobile-auth.browser.mjs`; the full repository fixture was not rerun because no additional emulator or mutation audit was requested.

Remaining manual checklist before physical Android testing is complete: verify native Android/iOS share sheets and opening the public HTTPS answer link without the app; Save/unsave on device; browser and Android Back behavior; keyboard/IME and cancellation; 360px, 390px and 430px layouts with no horizontal overflow; narrow Kannada wrapping; real published answer/source/related-content rendering; and individual notification navigation/read-state updates. The local development metadata warning about `metadataBase` remains unrelated to the canonical share URL and should be checked only if production metadata work is separately scheduled. No production deployment, database write, rule change or application-code deployment was performed.

#### Read-only investigation: 9 December 2026 Mangaluru moon-sighting notifications

A targeted production read-only check was performed against Firebase project `alansarweekly-a8d84` for authority `Al Ansar Mangaluru` (`1935e9c8-fa19-4f0d-9f77-ee423ba91ef3`). No confirmation, withdrawal, event creation, processing, flag change or other production write was performed.

The persisted confirmation is present and internally consistent:

- Sighting document: `hijri_calendars/1935e9c8-fa19-4f0d-9f77-ee423ba91ef3/sightings/1448-06`.
- `hijriYear: 1448`, `hijriMonth: 6`, `day29Date: 2026-12-09`, confirmed by the active admin UID, with confirmation time `2026-12-09T13:18:19.510Z` (`18:48:19.510` Asia/Kolkata).
- The corresponding audit record is `.../history/1935e9c8-fa19-4f0d-9f77-ee423ba91ef3:1448-06:confirmed`, with `type: confirmation`, the same actor/time, and the same next sighting state.
- The stored month is intentionally `1448-06`: confirming day 29 of Jumada al-Akhirah makes the next month Rajab `1448-07`, beginning on 10 December. The mobile wording “Rajab 1448” therefore does not imply that the sighting document should be named `1448-07`.

The confirmation transaction did create both expected event records:

| Event | ID suffix | State | Deliveries |
| --- | --- | --- | --- |
| Staff confirmation | `:1448-06:confirmed` | `pending` | none |
| Public announcement | `:1448-06:confirmed:public` | `pending` | none |

Both events have the correct 9 December recorded/scheduled timestamp and current authority/sighting payload. Neither event has been claimed or materialized by the processor. The event source checks would accept the confirmation event because its actor, timestamp and sighting match the persisted record.

No Day-29 reminder event exists for either `:day-29-morning` or `:day-29-before-maghrib`. This is consistent with the production scheduler never having created them before confirmation; the confirmation transaction only cancels an existing pending/processing reminder. The event collection contains exactly the two confirmation-related events for this authority/month.

Recipient and delivery checks found:

- There is one active `admin` profile in the production role query. Its Firebase Auth account is enabled and not disabled.
- That admin is the confirming actor, and the staff confirmation event deliberately excludes the confirming UID. Therefore the private confirmation event currently has zero eligible staff recipients.
- There are no `users/{uid}/notification_devices` records with calendar follow/opt-in state, no native push registrations, and no in-app inbox records linked to either event.
- The public announcement can only materialize in-app/push delivery for eligible calendar-following installations; none are currently registered. The private staff event is not expected to appear for the confirming admin by design.

The processor and scheduler are not operationally available in the deployed application. The production probes to `POST /api/internal/notifications` and `POST /api/internal/hijri-reminders` returned HTTP 404, rather than the route’s disabled (503) or unauthorized (401) response. The checked-in Firebase configuration contains no scheduler definition. Local environment inspection also found no values for `NOTIFICATION_PROCESSOR_ENABLED`, `NOTIFICATION_PROCESSOR_FROM`, `NOTIFICATION_PROCESSOR_SECRET`, `HIJRI_REMINDER_SECRET` or `NATIVE_PUSH_DELIVERY_ENABLED`; local absence is not treated as proof of a hidden provider setting, but the deployed 404 confirms these routes are not available at the tested production origin. The repository handoff already records that production scheduler configuration and shared delivery remain pending.

Conclusion: the confirmation was saved correctly and the expected events were created, but they remain queued because the deployed producer/processor scheduler endpoints are absent. Even after enabling processing, this specific confirmation would not create a private inbox row for the sole confirming admin because the event excludes its actor, and there are currently no calendar-following installations for the public announcement. This is an operational notification rollout gap, not a failed moon-sighting write or missing Firestore notification index.

Minimum safe resolution, requiring separate release/operations approval: deploy the already-reviewed internal scheduler routes (or an equivalent trusted scheduler target), configure the two high-entropy scheduler secrets and a stable `NOTIFICATION_PROCESSOR_FROM` cutover, schedule the reminder producer at least once per minute during day-29 windows, and schedule the processor. Keep FCM delivery disabled until native registration, device opt-in, provider credentials and staging verification are approved. Register/opt in the intended calendar-following installations through the existing authenticated device flow. Do not manually create or process the current production events as part of this investigation; after explicit approval, the normal processor can handle pending events according to its cutover and recipient rules.

#### Stage 5.4B Batch A — consolidated mobile UI refinements

Batch A refinements are implemented without changing the approved search pipeline, website search behavior, Hijri/calendar logic, notification configuration, workflow business logic, permissions, rules, indexes or production data.

Q&A changes:

- The best matching result now displays its complete answer immediately, with the question, source attribution, existing Save action and Share/copy-link action. The truncating preview and “Read full answer” action were removed from the results view.
- Introductory homepage content and Explore Topics are hidden after a search begins; topic exploration remains available before searching. Other matches remain compact clickable cards with increased section/card spacing, and the submission CTA remains below results.
- Related questions remain before the contextual submission CTA on individual answers. Existing URL query, result cache and scroll restoration behavior remains in use. The approved `/api/qa-search` engine, thresholds, ranking, embeddings, translation and language handling were not changed.
- The approximately 12-second manual search duration is recorded as a future performance investigation only; no search optimization was attempted in Batch A.

Navigation and account changes:

- The shared `AppNavigation` now remains active on Q&A results, individual answers and Q&A submission routes in addition to existing articles, personal, account, notification and staff routes. Existing role-specific tab sets are preserved. The existing CSS clearance and safe-area variables continue to provide bottom padding; no navigation component was duplicated.
- Profile now includes a localized My Activity section above Preferences for every authenticated role. It links to the existing Saved content and My submitted questions routes/APIs. Staff dashboard and assignment privileges remain unchanged, and ownership isolation remains enforced by the existing backend endpoints.

Submission changes:

- The Back to Q&A control now uses the staff-dashboard visual treatment: white text, a left arrow and a blue contrast surface. The existing cancel/back history path preserves the prior search state without changing the search API.
- Question, name, email, country and phone controls now have persistent localized labels and improved spacing. The email delivery note now clearly explains that answers are delivered by email. Prefilled questions, account details, validation, anonymous behavior, rate limiting, idempotency, email delivery and workflow handling remain unchanged.

Changed files:

- `src/app/app/AppHome.jsx`
- `src/app/app/AppNavigation.jsx`
- `src/app/app/features/account/MobileProfileScreen.jsx`
- `src/app/app/features/account/mobileAccountCopy.js`
- `src/app/app/qna/submit/QnaSubmitScreen.jsx`
- `src/components/AskQuestionBox.jsx`

Verification:

- Prettier passed for all changed files.
- Targeted ESLint returned no errors; it reported only the repository’s existing ignored-file warnings for these source paths.
- Production build passed on the second run and generated 121 routes. The first run had a transient page-data collection failure for unrelated `/admin/articles/[id]`; no code change was made for that route.
- Isolated Playwright smoke with intercepted Q&A API responses passed at 360px, 390px and 430px. It verified complete best-answer rendering, no introductory content after search, no Read full answer button, source attribution, persistent navigation on Q&A and submission, prefilled question state and no horizontal overflow.
- Existing targeted/manual coverage remains the evidence for Save/unsave, copy-link sharing, submission mutation behavior, staff workflow protections and personal ownership isolation. No production mutations were used for Batch A verification.

#### Stage 5.4B Batch B handoff — Hijri/Maghrib rollover and late-night moon-sighting requirements

Batch B is intentionally not implemented. Record and resolve the following as a separate approved task before changing calendar or notification behavior: define the exact Hijri day-29/day-30 rollover boundary for the authority, verify the Mangaluru Maghrib reference-city timetable and timezone behavior, specify late-night confirmation handling after Maghrib and before the civil-day boundary, decide whether late confirmations alter the next-month start or require correction, define reminder/announcement timing and expiry around that boundary, and obtain the required religious-authority approval and staging verification. Keep the current Hijri/calendar and notification implementations unchanged until that task is authorized.

Remaining Batch A manual checklist: verify full best-answer/source/action layout and Kannada wrapping on physical 360/390/430px devices; confirm persistent navigation does not cover content, form controls or staff actions with the keyboard open; verify role-specific navigation and My Activity for Admin, Superadmin, Ustaad and regular users; confirm Save/unsave persistence, canonical public share links, submission cancellation/search restoration and staff unsaved-change protections. The existing individual notification navigation/read-state verification remains outstanding. No deployment or commit was made.

#### Stage 5.4B read-only investigation: Ustaad/Admin workflow indexes

On 10 December 2026, the reported `GET /api/workflow?view=ustaad&bucket=&page=1&pageSize=12` failure was investigated without changing application code, indexes, documents or rules. The target Firebase project is `alansarweekly-a8d84`. The cached Firebase CLI session had expired and returned `Authentication Error: Your credentials are no longer valid`; the deployed index catalog was therefore read through the existing authenticated Firestore REST method, with index metadata only.

Workflow query shapes:

| Code path | Query shape | Composite requirement |
| --- | --- | --- |
| `src/lib/ustaadWorkflow.js` → `ustaadCounts()` awaiting/review/completed | `where assigneeUid == uid`, `where status ==/in ...`, `orderBy createdAt desc` | `assigneeUid ASC`, `status ASC`, `createdAt DESC` |
| `ustaadCounts()` drafts | `where assigneeUid == uid`, `where status == assigned`, `where answer_status == draft`, `orderBy createdAt desc` | `assigneeUid ASC`, `status ASC`, `answer_status ASC`, `createdAt DESC` |
| `ustaadCounts()` revisions | OR branch for `status == revision_requested`, and branch for `status == rejected && answer_status == rejected`, with assignee and date order | The preceding 3-field and 4-field signatures |
| `listUstaadAssignments()` all/awaiting/bucket pages | Assignee equality, optional status/answer-status equality, `orderBy createdAt desc`, offset/limit or cursor paging | The preceding assignment signatures; pagination adds the implicit `__name__ DESC` tie-breaker |
| Admin workload counts in `src/app/api/workflow/route.js` | `where assigneeUid == uid`, `where status in [...]`, count | `assigneeUid ASC`, `status ASC` |
| Admin staff queue | Optional `where status ==/in ...`, `orderBy createdAt desc`, count/page | `status ASC`, `createdAt DESC` |
| Generic Admin API answer-status filter | Optional `where status ==/in ...`, `where answer_status == ...`, `orderBy createdAt desc` | `status ASC`, `answer_status ASC`, `createdAt DESC` |
| Workflow history and audit | Single `orderBy createdAt desc` on a subcollection or root collection | No composite index; single-field ordering is sufficient |

The exact error signature shown by Firestore—`answer_status ASC`, `assigneeUid ASC`, `status ASC`, `createdAt DESC`, `__name__ DESC`—is the same logical four-field Ustaad draft/revision requirement as the local definition. Firestore may display equality fields in a different order; the required equality field set and date/document ordering are the same.

Local `firestore.indexes.json` contains these relevant definitions:

```text
qna_submissions: assigneeUid ASC, createdAt DESC
qna_submissions: assigneeUid ASC, status ASC, createdAt DESC
qna_submissions: assigneeUid ASC, status ASC, answer_status ASC, createdAt DESC
qna_submissions: assigneeUid ASC, status ASC
qna_submissions: status ASC, createdAt DESC
qna_submissions: userId ASC, createdAt DESC
qna_submissions: userId ASC, status ASC, createdAt DESC
```

The local file is missing the generic Admin answer-status definition:

```text
qna_submissions: status ASC, answer_status ASC, createdAt DESC
```

Deployed production state, read-only:

| Signature including implicit document tie-breaker | Deployed state | Index ID |
| --- | --- | --- |
| `assigneeUid ASC`, `createdAt DESC`, `__name__ DESC` | READY | `CICAgLjy8IAK` |
| `status ASC`, `createdAt DESC`, `__name__ DESC` | READY | `CICAgJim14AK` |
| `userId ASC`, `createdAt DESC`, `__name__ DESC` | READY | `CICAgLiIkYMK` |
| `__name__ DESC` | READY | `CICAgJj7z4EK` |
| `assigneeUid ASC`, `status ASC`, `createdAt DESC`, `__name__ DESC` | Missing | — |
| `assigneeUid ASC`, `status ASC`, `answer_status ASC`, `createdAt DESC`, `__name__ DESC` | Missing | — |
| `assigneeUid ASC`, `status ASC`, `__name__ DESC` | Missing | — |
| `status ASC`, `answer_status ASC`, `createdAt DESC`, `__name__ DESC` | Missing | — |

Therefore the currently failing Ustaad counts request is blocked by the missing four-field assignment index. The other missing workflow composites are the three-field assignment/date index, the assignment/status count index used by Admin workload counts, and the generic Admin status-plus-answer-status filter index. The simple assignee/date, status/date and user/date indexes are deployed and READY. No deployed workflow index was observed in `CREATING` or an error state.

The five previously created notification indexes were rechecked in the same catalog and remain `READY`: `recipientUid ASC + read ASC` (`CICAgLiIjZIK`), `recipientUid ASC + createdAt DESC` (`CICAgNi4o4sK`), `recipientUid ASC + type ASC + createdAt DESC` (`CICAgLjRyYIK`), `recipientUid ASC + type ASC + read ASC` (`CICAgJjmnIgK`), and `recipientUid ASC + type ASC + read ASC + createdAt DESC` (`CICAgNjaxJEK`).

Proposed remediation, pending explicit approval: add the missing generic Admin definition to `firestore.indexes.json`, then create only these four missing `qna_submissions` composites in `alansarweekly-a8d84`, preserving the existing deployed indexes and leaving notification indexes untouched:

```text
qna_submissions: assigneeUid ASC, status ASC, createdAt DESC
qna_submissions: assigneeUid ASC, status ASC, answer_status ASC, createdAt DESC
qna_submissions: assigneeUid ASC, status ASC
qna_submissions: status ASC, answer_status ASC, createdAt DESC
```

No index creation, deletion, full index deployment, query workaround, production document change or security-rule change was performed. Approval is required before creating any of these four production indexes.

#### Authorized Ustaad/Admin workflow index creation result

On 10 December 2026, the authorized remediation used the authenticated Firebase CLI session for `alansarweekly786@gmail.com`. IAM permission verification returned all three required permissions: `datastore.indexes.create`, `datastore.indexes.get` and `datastore.indexes.list`. The CLI’s high-level `firestore:indexes` command could not list the catalog because its wildcard request failed in this environment, so the same CLI OAuth session was used directly against the Firestore index API for the duplicate precheck, creation and polling. No service-account identity was used for creation.

The precheck found all four target signatures absent. Only the four authorized `qna_submissions` definitions were submitted individually; the implicit `__name__` component was not sent because Firestore adds it automatically according to the final sort direction.

| Authorized definition | Deployed index ID | Final state |
| --- | --- | --- |
| `assigneeUid ASC`, `status ASC`, `createdAt DESC`, implicit `__name__ DESC` | `CICAgJiH2JAK` | `READY` |
| `assigneeUid ASC`, `status ASC`, `answer_status ASC`, `createdAt DESC`, implicit `__name__ DESC` | `CICAgNi4t5oK` | `READY` |
| `assigneeUid ASC`, `status ASC`, implicit `__name__ ASC` | `CICAgJjm-pkK` | `READY` |
| `status ASC`, `answer_status ASC`, `createdAt DESC`, implicit `__name__ DESC` | `CICAgLiT6IEK` | `READY` |

The local `firestore.indexes.json` was updated only with the missing Admin definition `status ASC`, `answer_status ASC`, `createdAt DESC`. The final deployed qna workflow catalog contains the existing READY indexes plus all four new READY indexes. The five notification composites were rechecked and remain READY with their previously recorded IDs: `CICAgLiIjZIK`, `CICAgNi4o4sK`, `CICAgLjRyYIK`, `CICAgJjmnIgK` and `CICAgNjaxJEK`.

No index was deleted, no full Firebase index deployment was run, and no production document, security rule, application logic or semantic search behavior was changed. The workflow index remediation is complete; proceed with manual Ustaad assignment testing against the now-READY indexes.

## SC-001 Stage 9A — Estimated Calendar Optimisation and Shared Configuration

Stage 9A was implemented after the Stage 9 review approval. No authoritative resolver, administration workflow, Firestore schema, production record or Aladhan per-day converter contract was changed.

### Provider equivalence evidence

A bounded live sample of 28 read-only UAQ requests was compared before implementation. It covered Gregorian February 2023 (28 days), February 2024 (29), April 2024 (30), December 2024 (31), January 2025 (31), Gregorian year transition, complete ordered unique sequences, UAQ method markers, and first/middle/last cross-checks against existing `gToH` conversion. A dynamically selected 29-day Hijri month and 30-day Hijri month were checked with `hToGCalendar` and reverse sampled `gToH` conversions.

The sample passed with Gregorian lengths `28, 29, 30, 31`, Hijri samples `1444-07` = 29 days and `1445-09` = 30 days, ordered date sequences, no duplicates or gaps, and consistent UAQ markers. A live December 2026 response was additionally parsed successfully as 31 ordered rows, including the Bengaluru local current date. Provider documentation confirms the `gToHCalendar` and `hToGCalendar` endpoints and the `calendarMethod=UAQ` parameter.

This is bounded equivalence evidence, not an exhaustive historical/provider certification. The existing per-day converter remains in place for current-date and other application features.

### Implementation

- `src/lib/aladhanHijri.js` now validates Gregorian- and Hijri-month payloads, rejects malformed/incomplete/non-UAQ sequences, caches successful months for 24 hours, cools down failures for 30 seconds, bounds the cache to 32 entries, and deduplicates concurrent requests for the same provider month.
- `src/lib/publicHijriCalendar.js` uses the month provider only for default estimated range resolution. The public current-date API and injected/custom converter paths retain their existing behavior and contract.
- `src/lib/hijriCalendarRange.js` consumes validated canonical month rows while preserving estimated provenance, unavailable states, timezone/rollover handling, knowledge cutoffs and future limits. Authority resolution is unchanged.
- `src/lib/hijriCalendarConfig.js` exports the dependency-free client-safe `MAX_FUTURE_MONTHS = 12`. Calendar navigation imports this value, while server-side enforcement remains authoritative. The prior duplicated default is now an alias to the shared value.

### Request volume and caching

The prior uncached Gregorian estimated-range path required one current-date conversion plus one conversion per displayed day: 31 requests for a 31-day Gregorian month (45 requests in the existing broad range fixture including its additional mapping work). The month-backed path requires one Gregorian-month request for a Gregorian range, or one Gregorian-month request for the current-date lookup plus one Hijri-month request for a Hijri range; repeated rows, concurrent requests and subsequent navigations reuse bounded in-process caches. Thus the normal uncached target is one or two provider requests per range, while the existing per-day converter remains available elsewhere.

### Verification

- Focused month-provider, range, API and navigation tests: 7 focused tests passed.
- Full `tests/hijri-calendar*.test.mjs`: 62 tests, 61 passed, 1 expected Firestore-rules test skipped when no emulator is attached.
- ESLint: passed for all Stage 9A implementation and focused test files.
- `git diff --check`: passed.
- Production build with fixture Firebase configuration: passed; Next.js generated all 121 static pages and the Hijri range route.
- Firestore emulator-backed Hijri administration/rules suite: the accepted Stage 9 run remains valid and passed 8/8 tests, including rules coverage. Stage 9A does not touch administration or rules code, so no new emulator fixture or production record was required.
- Existing Chromium calendar verification remains applicable: prior 360px and 390px runs showed no horizontal overflow and successful calendar interactions. Stage 9A changes only provider/configuration internals, not calendar presentation or navigation behavior.

### Remaining limitations and production requirements

The live equivalence set is intentionally small and does not prove every provider month, timezone, or future provider response. Month cache state is process-local; multi-instance deployments may issue one request per instance. The 24-hour estimated cache and provider cooldown are bounded but should be observed in staging for operational tuning. Provider availability, malformed payloads and rate limits still produce structured estimated-unavailable responses.

SC-001 is not production-certified. Staging must verify representative mapped and unmapped cities, fresh moon-sighting propagation, cache behavior across multiple server instances, rate limits, logs and metrics. Android and iOS physical-device checks remain required for calendar navigation, background refresh, back navigation, narrow screens, English/Kannada rendering and saved-location isolation. No deployment was performed and SC-002 has not begun.

## SC-001 Stage 9B Part 1 — Final Browser Verification

### Previous browser failure root cause

The previous Stage 9A browser failure was a harness timing defect, not an application defect. `AppLocationProvider` restores local preferences and sets `ready` in a client effect. `CalendarFeaturePage` intentionally passes an empty city ID to `useHijriCalendarRange` until that readiness flag is true; the hook then starts the range fetch in its own effect. A harness assertion that expected the range request immediately after navigation could therefore run before the request was eligible to exist. The route and hook behavior were inspected and left unchanged. The corrected harness installs request observers before navigation, waits for the calendar route and readiness-driven request, and waits for rendered response content before asserting UI state.

### Repository browser verification

- Added `tests/hijri-calendar-stage9b.browser.mjs`, using isolated Playwright Chromium contexts at 360px and 390px. It covers homepage-to-calendar links, city-specific range requests, authoritative Mangaluru and estimated Bengaluru rendering, Gregorian/Hijri switching, previous/next and Today, delayed out-of-order navigation responses, retry after a 503, focus refresh, preference isolation, English/Kannada-capable UI wiring, back navigation and horizontal-overflow checks.
- Both 360px and 390px runs passed. Screenshots: `/tmp/alansar-stage9b-calendar-360.png` and `/tmp/alansar-stage9b-calendar-390.png`.
- No production application files, Firestore records, deployments or unrelated scope were changed.

### Actual UAQ month-provider verification

- Controlled read-only requests against the actual provider used `gToHCalendar/12/2026?calendarMethod=UAQ` and `hToGCalendar/6/1448?calendarMethod=UAQ`.
- The first Gregorian and Hijri range lookups required 2 provider requests total: 1 Gregorian month request and 1 Hijri month request. Repeating both lookups issued 0 additional provider requests through the in-process cache.
- Returned data was valid and consistent across repeated reads: Gregorian December 2026 returned 31 ordered rows (`1448-06-21` through `1448-07-22`); Hijri 1448-06 returned 29 ordered rows from 2026-11-11 through 2026-12-09. The parsed rows remained identical on cached reads and matched the validated UAQ method marker.

### Regression and blockers

- `tests/hijri-calendar*.test.mjs`: 61 passed, 1 expected Firestore-rules test skipped without an emulator.
- Targeted Stage 9B/calendar ESLint and `git diff --check` passed. Full `npm run lint` remains blocked by pre-existing generated Android/PDF assets and an unrelated existing conditional-hooks error in `src/components/ArticleView.js`; no Stage 9B file introduced an ESLint error.
- Remaining blockers are unchanged: staging/multi-instance provider observation, production authority-anchor review, native Android/iOS validation and the approved policy/deployment decisions listed above. Manual acceptance testing is intentionally deferred. SC-002 has not begun.

## SC-001 Stage 9B Part 3 — Final Calendar Presentation Corrections

Presentation-only corrections were applied after automated verification and manual functional acceptance identified minor mobile readability issues. The resolver, range API, provider, Firestore schema, administration workflow and calendar behavior were not changed.

### Corrections

- Gregorian-mode cells now show compact localized Hijri month abbreviations without the Hijri year. Full Hijri dates, including the year, remain in the current-date summary and accessible cell descriptions. All 12 English and Kannada month abbreviations are covered by presentation tests.
- The summary card no longer repeats the city or browsed month heading, keeps both complete current dates, and uses tighter spacing. The browsed month remains between the navigation arrows in the calendar section.
- Duplicate estimated-status text was removed while retaining the estimated-calendar disclaimer. Legend indicators now use distinct, matching colors for estimated, confirmed, historical and provisional states.
- Weekday labels, controls, status text and secondary dates received small typography/spacing adjustments for Kannada and narrow screens. Homepage Hijri city links received a subtle directional affordance without changing the card structure.
- Existing Islamic-month highlighting, today border, confirmation markers, navigation, mode switching, refresh/retry behavior and location isolation were preserved.

### Verification

- Focused presentation/navigation/hook tests: 3 passed, including all 12 month abbreviations and full-year accessible descriptions.
- Existing Stage 9B Chromium regression passed at 360px and 390px in English and Kannada, covering Gregorian and Hijri modes, with no horizontal overflow or truncated secondary labels observed.
- Screenshots captured for both widths and both modes in English and Kannada: `/tmp/alansar-stage9b-calendar-{360,390}.png`, `/tmp/alansar-stage9b-calendar-{360,390}-en-hijri.png`, `/tmp/alansar-stage9b-calendar-{360,390}-kn-gregorian.png` and `/tmp/alansar-stage9b-calendar-{360,390}-kn-hijri.png`.
- Full Hijri regression suite passed with 62 passing and 1 expected emulator-dependent skip. Targeted ESLint completed with no errors (three existing ignored-file warnings), and `git diff --check` passed. No production records or deployment operations were performed.

Manual final acceptance is complete for SC-001. Remaining limitations are production/staging certification, provider observation across instances, authority-anchor review and native Android/iOS validation. SC-002 remains unopened.

## SC-001 Final Calendar Grid Presentation Adjustment

The final grid-only presentation adjustment supersedes the earlier compact Hijri-cell abbreviations. Gregorian-mode cells now render the Gregorian day, Hijri day and full localized Hijri month name as separate vertical lines. Long month names wrap naturally across two lines; cells use a consistent fixed height and do not use ellipsis or clipping. Hijri-mode cells retain the existing Gregorian secondary date. Status indicators are positioned in the top-right corner in both modes while preserving their existing colors, highlighting, today border and accessible descriptions.

The presentation tests cover all 12 English and Kannada month names, including Jumadil Akhir and Rabiul Awwal. The existing Stage 9B Chromium regression passed at 360px and 390px in English and Kannada, with explicit checks for no horizontal overflow and no clipped secondary/month text. Updated screenshots were captured at `/tmp/alansar-stage9b-calendar-{360,390}.png`, `/tmp/alansar-stage9b-calendar-{360,390}-en-hijri.png`, `/tmp/alansar-stage9b-calendar-{360,390}-kn-gregorian.png` and `/tmp/alansar-stage9b-calendar-{360,390}-kn-hijri.png`.

No calendar logic, API, provider, Firestore or administration functionality changed. Remaining limitations are the existing production/staging certification and native Android/iOS validation requirements. SC-002 remains unopened.

## SC-001 Development Closure

SC-001 development is formally complete following project-owner final manual functional and visual acceptance. The locked requirements in `docs/SCOPE_CREEP.md` were not modified.

### Completed scope and stages

- Stages 1–8 completed the authoritative resolver integration, administration and authority mapping workflow, public current-date/range surfaces, client calendar page, bilingual presentation, navigation/refresh safeguards, shared-authority propagation and isolated estimated-city verification.
- Stage 9 review completed the implementation/readiness review and identified the estimated-range request-volume concern.
- Stage 9A implemented the optimized validated Aladhan month provider, bounded 24-hour month caching, concurrent request deduplication, failure cooldown, canonical range consumption and shared `MAX_FUTURE_MONTHS` navigation configuration. Gregorian estimated ranges use one provider month request; Hijri estimated ranges use the current-date Gregorian-month lookup plus one Hijri-month lookup when needed, with repeated requests served from cache.
- Stage 9B Part 1 completed final Chromium verification and established the prior failure as a harness readiness/request-timing race. The repository browser harness now covers city-specific requests, authority/estimate status, both modes, navigation, Today, stale responses, retry, focus refresh, preference isolation, language switching, back navigation and narrow-screen overflow/clipping checks.
- Stage 9B Part 3 and the final grid adjustment completed the accepted presentation decisions: compact summary without duplicate city/month headings, full current dates, readable bilingual legends, subtle homepage link affordances, full localized month names in Gregorian cells, vertical Gregorian/Hijri/month lines, natural two-line wrapping, consistent cell heights and top-right status dots in both modes. Existing highlighting, today border, confirmation indicators, accessible full-year descriptions and calendar behavior were preserved.

### Verification and acceptance record

- Full Hijri regression suite: 62 passing, 1 expected Firestore-rules test skipped without an emulator.
- Presentation/navigation/hook tests and all-12-month English/Kannada label coverage passed.
- Existing Stage 9B Chromium regression passed at 360px and 390px in English and Kannada, including explicit no-overflow and no-clipped-secondary/month assertions. English and Kannada Gregorian/Hijri screenshots were captured, including Jumadil Akhir and Rabiul Awwal coverage.
- Controlled read-only UAQ verification confirmed one Gregorian month request and one Hijri month request for the tested ranges, with repeated lookups issuing no additional provider requests through the in-process cache. Returned rows were ordered, validated and consistent with the UAQ provider results.
- Targeted ESLint completed with no errors and `git diff --check` passed. The project owner completed final manual functional and visual acceptance.

### Development completion versus production certification

Development completion means the approved SC-001 implementation, tests, documentation and accepted presentation are complete. It does not certify production readiness. The following remain release-level requirements:

- Staging verification, including representative authority/estimated cities, confirmation propagation, cache behavior, rate limits and observability.
- Physical Android and iOS testing, including native navigation, background/foreground refresh, offline recovery, language rendering, narrow layouts and location isolation.
- Production authority-anchor and city-mapping verification.
- Provider monitoring across production instances, including request volume, cache effectiveness, failures and rate limits.
- Approved decisions for Maghrib rollover, late-confirmation timing and correction policy.
- Unrelated existing repository-wide ESLint issues, including generated Android/PDF asset diagnostics and the existing `ArticleView.js` conditional-hooks error.

No deployment, production Firestore modification, provider configuration change or SC-002 work was performed. SC-001 is closed for development and remains release-certification gated by the requirements above.

## SC-002 Stage 1 and Stage 1B — Technical Audit, Architecture Assessment and Roadmap

SC-002 remains in planning. This section consolidates the Stage 1 audit and the Stage 1B outstanding architecture assessment. No application source, Firebase configuration, production data, dependency or deployment was changed during this assessment.

The locked SC-002 requirements in `docs/SCOPE_CREEP.md` were read in full, including all 22 sections, the Quran and Arabic-reader requirements, editorial engagement rules, local-first requirements, security boundaries, acceptance criteria and implementation sequencing.

### Repository state and SC-001 checkpoint

- Current branch: `main`.
- Current `HEAD`: `2c48e6a` (`calendar`).
- Remote tracking: `main...origin/main`; `HEAD`, `origin/main` and `origin/HEAD` point to the same commit.
- Worktree: clean; no staged, unstaged or untracked files at the time of this assessment.
- The preceding SC-001 implementation checkpoint is `41c95fc` (`SC-001`). Commit `2c48e6a` contains the final calendar-grid presentation adjustment, its presentation-test changes, the Stage 9B browser regression test and the corresponding documentation update.

The earlier audit report described uncommitted SC-001 files because that status snapshot was taken before the final `calendar` checkpoint was created. The later clean-worktree report was taken after that commit. The reflog records `2c48e6a` at `2026-12-13 21:27:21 +0530`, following `41c95fc` at `2026-12-12 21:05:13 +0530`. Thus the discrepancy is explained by the intervening commit, not by a reset, deletion or omitted untracked change. No uncommitted SC-001 changes are present now.

### Stage 1B.1 Quran and shared Arabic reader assessment

#### Existing implementation findings

The repository does not currently contain a Quran module, shared Arabic reader, Quran navigation model or local Quran search index. Relevant existing reading surfaces are:

- `src/app/app/features/articles/MobileArticleReader.jsx` and `ArticleBody.jsx` for mobile article reading.
- `src/app/app/features/digipaper/DigiPaperReader.jsx` for PDF/DigiPaper reading.
- `src/app/app/features/account/BookmarkButton.jsx` and `MobileSavedScreen.jsx` for saved-content actions.
- `src/app/app/AppLanguageContext.jsx` and `src/app/app/mobilePreferences.js` for language and mobile preference persistence.
- `src/app/globals.css` for global typography and layout styles.
- `public/fonts/NotoSansKannada-Regular.ttf` and `public/fonts/NotoSansKannada-VariableFont_wdth,wght.ttf` for bundled Kannada fonts.

Arabic currently relies on browser/system font fallback and generic typography classes. No Quran-compatible Arabic font, `@font-face` Arabic declaration, RTL reader abstraction, script-specific text normalization layer or audio reader exists. No local Quran text or Quran search index was found.

Existing search is not a reusable local Quran-search solution:

- Q&A search uses server-side APIs and embeddings through `src/app/api/qa-search/route.js` and `src/lib/vertexEmbedding.js`.
- Article library filtering is client-side over data returned by `src/app/api/articles/mobile/route.js` and `src/lib/mobileArticleData.js`.
- Neither provides offline Arabic search, Surah search or Ayah search.

Persistent preferences currently use browser storage rather than a content database. Relevant paths include `src/app/app/mobilePreferences.js`, `src/app/app/AppLanguageContext.jsx`, prayer preference storage in `src/app/app/features/prayer/PrayerAndQiblaCard.jsx` and prayer caching in `src/app/app/features/prayer/prayerLogic.js`. There is no existing reading-position store.

#### Quran dataset requirements

The dataset must be selected and documented before integration. It must provide:

- Complete Arabic text for all 114 Surahs.
- Stable Surah and Ayah identifiers independent of display text or translation.
- A stable global Ayah index if efficient local search or sequential reading requires it.
- Verified Juz membership and exact Juz start/end Ayah boundaries.
- Surah names and ordering metadata, with a clear policy for Arabic and transliterated labels.
- A source checksum/version and reproducible provenance record.
- A license permitting distribution inside Android, iOS and hosted application assets.
- Clear treatment of Unicode encoding, diacritics, tatweel, waqf marks, ligatures and any Uthmani text presentation choices.

The recommended logical identifier is `{surahNumber, ayahNumber}`. A bookmark should use a canonical serialized form such as `quran:002:255`, while the dataset may additionally store `globalAyahIndex` for search and sequential navigation. Juz boundaries must be read from the same verified dataset rather than reconstructed from an unrelated table.

Text integrity should be checked before packaging and on application startup/version activation using the published dataset checksum. The application must never normalize, rewrite or AI-generate the canonical Quran text. Search normalization, if used, must operate on a derived index and must not replace the displayed source text.

The initial locked scope does not automatically include translations. Any translation requires separate source, license, religious review and distribution decisions. Arabic-only reading must remain available regardless of translation availability.

#### Shared Arabic reader requirements

The shared reader should be a presentation layer over either a Quran Ayah sequence or a devotional entry. It should provide:

- RTL Arabic layout with correct shaping.
- Separate Quran and devotional font configuration when required.
- Arabic font-size controls with bounded, accessible values.
- Reader-specific background and text-color preferences.
- Persistent preferences available offline.
- Stable reader boundaries so the Quran text is never edited through devotional administration.
- Accessible labels that identify Surah/Ayah or devotional entry context without exposing private metadata.

The reader should not contain likes, comments or public reaction counts. Bookmark controls, last-recited position and audio controls should remain separate concerns.

### Stage 1B.2 Editorial engagement assessment

#### Existing identifiers and publication checks

The existing bookmark/content-resolution infrastructure provides the clearest identifier map:

| Content | Authoritative identifier | Existing public resolver |
| --- | --- | --- |
| Q&A | Released Q&A document ID | `src/lib/releasedQna.js`, `src/app/api/qna/by-id/route.js` |
| Article | Firestore article document ID; public URL also uses validated `slug` | `src/lib/bookmarkContent.js`, `src/app/api/articles/by-id/route.js`, `src/app/api/articles/by-slug/route.js` |
| DigiPaper | `digipaper_issues` document ID; public reader route uses the issue identifier | `src/lib/digiPaper.js`, `src/app/api/digipaper/by-slug/route.js`, `src/app/api/pdf/[slug]/route.js` |

Public visibility is centralized in `src/lib/contentVisibility.js`. Q&A publication is additionally checked by `src/lib/releasedQna.js`. Article and DigiPaper APIs verify publication status and public visibility before returning content. Engagement must use the same live resolver checks and must never make unpublished or withdrawn content visible.

#### Existing article likes

The existing implementation is in `src/components/ArticleView.js` and `src/app/api/articles/like/route.js`.

- The browser creates or reuses an anonymous `likeId` in `localStorage` under `alansar_like_id`.
- A per-article local marker records whether that browser has liked the article.
- The API stores likes at `articles/{articleId}/likes/{likeId}`.
- A transaction checks the published/public article, prevents the same anonymous identifier from being counted twice, and increments or decrements the article `likes` counter.
- The API does not require Firebase authentication.
- No dedicated like rate limit was found for this endpoint.
- The current model is device/browser identity, not account identity, and cannot safely be mapped to a user account.

These records must not be silently deleted or assigned to authenticated users. The safest migration path is to preserve the existing anonymous likes as legacy engagement, keep the legacy endpoint and counters read-only or compatibility-supported during a planned transition, and introduce a separate authenticated engagement namespace. Whether the displayed count combines legacy and authenticated counts requires owner approval and an explicit reconciliation plan. No anonymous `likeId` should be converted into an account like.

#### Authentication, rate limiting, moderation and deletion

- Authenticated server operations use `src/lib/authorization.js`, `src/lib/accountSession.js`, `src/lib/roles.js` and `src/lib/authenticatedFetch.js`.
- Existing rate-limiting patterns are present for registration, password recovery, Q&A submission and related workflows, but not for article likes and no reusable comment rate limiter currently exists.
- Existing publication checks use `src/lib/contentVisibility.js`, `src/lib/releasedQna.js`, `src/lib/mobileArticleData.js` and `src/lib/digiPaper.js`.
- Existing account deletion is implemented by `src/lib/accountDeletion.js` and `src/app/api/auth/account-deletion/route.js`. It recursively deletes `users/{uid}/bookmarks` and user-owned notification/registration records, disables and deletes the Firebase account, then removes the profile. New authenticated likes/comments must be included in the same user-owned cleanup.
- No public comment implementation or general-purpose comment moderation workflow was found. Q&A review comments in `src/components/WorkflowDashboard.jsx` are internal editorial workflow notes and must not be reused as public comments.

#### Proposed unified authenticated architecture

For Q&A, Articles and DigiPaper, use one logical engagement service keyed by `(contentType, contentId)` while retaining the existing content-specific publication resolvers.

Recommended structure:

```text
content_engagement/{sha256(contentType + ":" + contentId)}
  contentType
  contentId
  likeCount
  commentCount
  updatedAt

content_engagement/{engagementKey}/likes/{uid}
  uid
  createdAt

content_engagement/{engagementKey}/comments/{commentId}
  uid
  body
  status: visible | removed
  createdAt
  updatedAt
  removedAt
  removedBy
```

The exact collection names remain subject to implementation approval, but the following behavior is required:

- Firebase authentication is required for like, unlike, comment creation and comment deletion.
- One like per authenticated UID and content item, enforced transactionally and by deterministic document ID.
- Idempotency keys for comment creation so retries cannot duplicate comments.
- Server-side allowlisting of Q&A, Article and DigiPaper content types.
- A live publication/visibility check before every write and before public engagement reads.
- Comment bodies stored as plain text with a final owner-approved length limit.
- Comment responses expose display-safe author information only; never email addresses or phone numbers.
- Users can delete only their own comments; authorized administrators can remove inappropriate comments and record moderation metadata.
- Per-account and per-IP rate limits for comment creation and high-frequency engagement requests.
- Counts and current-user like state loaded independently from the main reader so engagement failure never blocks reading.
- User-owned engagement records included in account deletion; anonymous legacy article likes remain outside account deletion.

The existing bookmark model is a useful pattern for deterministic IDs, live content resolution and pagination, but likes/comments should not be placed inside `users/{uid}/bookmarks` because public counts, moderation and content-level queries have different access patterns.

### Stage 1B.3 Offline feasibility assessment

The current baseline is a remotely hosted Capacitor WebView: `capacitor.config.ts` sets `webDir: "public"` and `server.url` to `https://www.alansarweekly.com/app`. No service worker, IndexedDB layer, Cache Storage strategy, local Quran asset or native content database is present. The Android shell is `android/app/src/main/java/com/alansarweekly/app/MainActivity.java`; no iOS project is currently checked in.

| Approach | Cold start without internet | Android WebView / future iOS WKWebView | Next.js compatibility | Auth/API behavior | Regression and update risk | Local assets and snapshot | Complexity |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Hosted Capacitor app plus service-worker caching | Works only after an online visit has installed and populated the cache; first cold start offline is not reliable | Modern HTTPS WebViews can support service workers, but Android/iOS cache limits and lifecycle behavior require device testing | Requires careful caching of App Router documents, route chunks, fonts and static assets; server APIs remain unavailable | Authentication and all APIs fail offline; locally available readers must avoid them | Caching stale Next chunks, deploy invalidation and route-level regressions are significant | Possible for cached Quran/devotional assets, but persistent snapshot still needs IndexedDB or native storage | Medium to high maintenance |
| Bundled local application shell | Reliable cold start if all required shell assets are included in the native package | Strong Android compatibility; future WKWebView compatibility is good if the bundle uses standard web APIs | Requires a compatible local build/export strategy; server-only App Router routes cannot run locally | Auth/API connectivity resumes online; offline readers must be pure local routes | Requires build/package changes and explicit versioned asset updates; broader risk to the existing hosted app | Best fit for bundled Quran, fonts and an offline-capable snapshot store | High initial, moderate long-term |
| Dedicated locally bundled offline reader | Reliable cold start for the isolated reader if its route, data and fonts are bundled | Smallest surface to test on Android and later WKWebView; avoids converting every existing route | Can be a deliberately static/client-only reader, avoiding server-dependent App Router pages | Existing application/auth remains online-only; reader works independently without credentials | Lowest regression risk to existing features; requires a deliberate handoff route and duplicated shell integration only where necessary | Directly validates bundled Quran data, local devotional snapshot, local search and preferences | Lowest viable proof-of-concept complexity |

#### Recommendation

The smallest isolated proof of concept should be a dedicated locally bundled offline reader, tested with a tiny licensed/fixture-like Quran slice and devotional snapshot, bundled Arabic/Kannada fonts, local search, reader preferences and an application restart. It should deliberately avoid production Firebase data, production routes and the existing hosted shell until the storage and startup behavior are proven.

The proof of concept should answer:

1. Can the Android WebView cold-start and render a fully local reader without network access?
2. Do Arabic shaping, RTL layout, Kannada labels and bundled fonts remain correct after force-close and restart?
3. Can an IndexedDB snapshot be validated, atomically replaced and recovered after an interrupted update?
4. Can local Surah/Ayah search and last-recited position work without authentication?
5. Can the same static reader approach later run in a WKWebView-compatible iOS shell?

The proof of concept must not be implemented until its scope and packaging approach are approved. A service worker may be evaluated afterward for broader hosted-shell resilience, but it should not be assumed to satisfy SC-002’s first-install offline requirement.

#### Proposed local content model

Use an immutable Quran package and versioned devotional snapshot with separate namespaces:

```text
quran package
  datasetVersion
  license
  checksum
  surahs[]
  ayahs[]: { surahNumber, ayahNumber, globalAyahIndex, text, juzNumbers[] }
  juzBoundaries[]

devotional snapshot
  schemaVersion
  libraryVersion
  checksum
  publishedAt
  entries[]: {
    id, category, headingEn, headingKn, arabicText,
    sourceReference, displayOrder, status
  }
```

The Firestore editorial source should remain separate from the public snapshot. A recommended source/release arrangement is editable devotional records under a stable-ID collection plus a published release manifest and immutable snapshot in Firebase Storage or a server-controlled release endpoint. Drafts are never included. The client downloads a new snapshot to a temporary generation, validates its schema and checksum, then atomically advances an active-generation pointer while retaining the last valid generation.

### Reconciliation against all 22 locked SC-002 sections

| Locked section | Roadmap treatment | Dependency or approval |
| --- | --- | --- |
| 1. Objective | Covered by the SC-002 audit and dedicated workstreams below | Owner confirms roadmap and boundaries |
| 2. Core principles | Applied to local reading, no AI religious text generation, shared readers and account-independent content retrieval | Must remain invariant |
| 3. Islamic content library | Devotional data model, 11 categories, stable IDs and category navigation | Category labels and initial prepared content |
| 4. Application navigation and presentation | Homepage entry point, library, category list and reader UX | Homepage placement/design approval |
| 5. Devotional content structure | English/Kannada headings, unchanged Arabic, source/order/status fields | Content schema approval |
| 6. Devotional administration | Admin CRUD, publication, reorder, search/filter, Excel template/import/preview/validation | Content-manager authorization model and import rules |
| 7. Local-first devotional architecture | Published version manifest, background sync, validation and atomic replacement | Offline shell/storage decision |
| 8. Quran module | Verified local dataset, Surah/Juz navigation, search, bookmarks and last-recited position | Dataset/license, identifiers and translation policy |
| 9. Quran Radio | Separate streaming workstream | Provider and background-playback decisions |
| 10. Quran audio recitation | Separate on-demand audio workstream | Provider, reciters and lifecycle decisions |
| 11. Shared Arabic reading experience | Shared RTL reader controls, fonts, sizes, backgrounds and colors | Arabic font and control-range approval |
| 12. Bookmarks and saved content | Extend existing account bookmark API and saved screen for `devotional` and `quran` | Guest behavior decision; stable identifiers |
| 13. Likes for editorial content | Unified authenticated engagement service; preserve legacy anonymous article likes | Count reconciliation and migration decision |
| 14. Comments for editorial content | New authenticated plain-text comments with ownership, moderation and rate limits | Ordering and maximum length approval |
| 15. Shared Firebase engagement architecture | Shared content key, summary counts, idempotency, visibility and authorization layer | Firestore rule/API design approval |
| 16. Performance requirements | Local Quran/devotional reads; engagement loaded independently; offline limitations documented | Device performance targets and POC evidence |
| 17. Security and content integrity | Dataset checksum, publication gating, server authorization, moderation and deletion cleanup | Security review before release |
| 18. Implementation boundaries | No public website devotional library, no Quran editing, no AI religious generation, no religious-reader social features | Locked exclusions remain unchanged |
| 19. Decisions to finalize | Tracked below as owner decisions | Must be resolved before dependent implementation |
| 20. Acceptance criteria | Converted into stage-specific tests and final Android/iOS/browser verification | Test fixtures and platform access |
| 21. Implementation sequencing | Revised roadmap below; Excel preparation intentionally decoupled | Owner approval of sequence |
| 22. Implementation status | Not started beyond audit; this document records Stage 1 and 1B only | Authorization required before implementation |

### Revised provisional roadmap

#### Stage 2 — Content preparation and independent devotional schema

This stage can proceed independently of the offline-shell decision.

- Finalize the devotional field schema and stable IDs.
- Produce the English/Kannada category map and Excel template.
- Validate separate files for all categories using ExcelJS-compatible tooling.
- Add preview-only validation for headers, categories, required fields, Arabic text, duplicates, display order and cell-size handling.
- Prepare content-manager documentation and a content-quality checklist.

No public publication, production import or application reader is required for content preparation.

#### Stage 3 — Devotional administration and publication model

- Implement authorized admin/content-manager CRUD and workflow.
- Import validated Excel files as drafts.
- Add preview, confirmation, publish/unpublish, reorder and revision history.
- Define published release manifests and immutable snapshot generation.

This stage must not expose drafts to public readers.

#### Stage 4 — Offline proof of concept and shell decision

- Build only the approved isolated local-reader proof of concept.
- Compare IndexedDB persistence with any native storage requirement.
- Test cold start, restart, interrupted replacement, local search, fonts and RTL rendering.
- Decide between a bundled shell, dedicated reader integration and any service-worker use.

No production data or production Firebase records are required.

#### Stage 5 — Devotional local synchronization and reader

- Implement validated version checks, background synchronization and atomic snapshot replacement.
- Integrate library/category/reader routes with local content.
- Add shared Arabic reader controls and offline preferences.
- Add devotional bookmarks through the existing account bookmark infrastructure.

#### Stage 6 — Quran dataset and reader

- Approve and document the dataset license and provenance.
- Package the verified Quran data and checksum.
- Implement Surah/Juz navigation, local search, stable Ayah links, bookmarks and last-recited position.
- Keep translations out until separately approved.

#### Stage 7 — Quran Radio and audio

- Select and document providers.
- Implement streaming radio independently from local Quran reading.
- Implement on-demand recitation selection and failure isolation.
- Decide and test background playback separately for Android and iOS.

#### Stage 8 — Unified editorial engagement

- Implement authenticated likes for Q&A, Articles and DigiPaper.
- Add current-user state and counts without blocking readers.
- Preserve legacy anonymous article likes and execute only an explicitly approved presentation/reconciliation plan.
- Implement authenticated comments, ownership, moderation, rate limiting and deletion cleanup.

#### Stage 9 — Security, performance and regression verification

- Verify Firestore rules, API authorization, publication checks, content integrity, rate limits and account deletion.
- Test offline startup, sync failure, rollback to the last valid copy, local search and engagement failure isolation.
- Test Android, iOS/WKWebView, hosted web and narrow responsive layouts.
- Complete accessibility, English/Kannada, Arabic RTL and font verification.

#### Stage 10 — Release readiness

- Complete staging verification.
- Complete physical Android and iOS testing.
- Verify monitoring, provider limits, content release rollback and operational runbooks.
- Obtain owner acceptance and production certification before deployment.

### Decisions requiring project-owner approval

1. Quran dataset, license, provenance and exact text presentation.
2. Quran-compatible font and devotional Arabic font strategy.
3. Quran Radio provider.
4. On-demand audio provider and reciter list.
5. Native background audio policy.
6. Homepage placement and library presentation.
7. Arabic font-size range, backgrounds and text colors.
8. Guest bookmark behavior and any offline bookmark synchronization policy.
9. Devotional content-manager role versus existing administrator roles.
10. Published snapshot delivery location and release retention policy.
11. IndexedDB versus native SQLite/filesystem storage after the proof of concept.
12. Offline application-shell strategy: service worker, bundled shell or dedicated reader.
13. Default comment ordering and maximum comment length.
14. Comment moderation retention and administrator workflow.
15. Legacy anonymous article-like count presentation and reconciliation policy.
16. Quran translation sources, languages, license and religious approval.

### Stage 1/1B conclusion

Existing Firebase authorization, Admin SDK workflows, ExcelJS workbook utilities, publication checks, account deletion and bookmark infrastructure are suitable for reuse. The largest unresolved dependency is not content administration; it is genuine first-install offline startup and durable local content storage in the current remotely hosted Capacitor architecture.

Excel template design, validation and content preparation can proceed independently as Stage 2. The offline proof of concept should be approved before committing the full mobile shell or synchronization architecture. SC-002 implementation, dependency installation, production access, deployment and commit operations remain blocked pending project-owner approval.

## SC-002 Stage 2 — Category Definitions and Excel Content Preparation Template

Stage 2 prepares the two content managers to work independently of application development. It does not implement the administration interface, Excel importer, Firestore content model, Quran dataset, offline architecture, audio or engagement features.

### Category definitions

The reusable dependency-free module is `src/lib/devotionalCategories.js`. It exports exactly eleven devotional categories, in locked display order:

| Order | Stable ID | English label | Kannada label |
| ---: | --- | --- | --- |
| 1 | `adkar` | Adkar | ಅದ್ಕಾರ್ |
| 2 | `dua` | Dua | ದುಆ |
| 3 | `swalath` | Swalath | ಸ್ವಲಾತ್ |
| 4 | `aurad` | Aurad | ಔರಾದ್ |
| 5 | `prayer` | Prayer | ಪ್ರಾರ್ಥನೆ |
| 6 | `moulid` | Moulid | ಮೌಲಿದ್ |
| 7 | `qasida-baith` | Qasida / Baith | ಖಸೀದ / ಬೈತ್ |
| 8 | `rathib-mala` | Rathib / Mala | ರಾತಿಬ್ / ಮಾಲ |
| 9 | `jalsa` | Jalsa | ಜಲ್ಸಾ |
| 10 | `hajj-umrah` | Hajj / Umrah | ಹಜ್ಜ್ / ಉಮ್ರಾ |
| 11 | `ramadan` | Ramadan | ರಮದಾನ್ |

The identifiers and English labels are the reusable machine-facing/category-facing contract for this stage. Kannada labels are provisional and require confirmation by the content managers before publication. Quran is intentionally excluded and remains a separate content structure.

Published entry counts are not present in the module or workbook. Counts must be calculated from actual published content later.

### Workbook implementation

The reusable ExcelJS generator is `src/lib/devotionalWorkbook.js`. It imports the shared category definitions rather than duplicating category data. It exports the locked headers, template limits, `makeDevotionalTemplate()` and `writeDevotionalTemplate()` for future administration-module download support.

The generated workbook is:

`docs/templates/SC-002-devotional-content-template.xlsx`

The workbook contains:

- `Devotional Entries` worksheet with the exact columns, in order: `Category`, `Heading English`, `Heading Kannada`, `Dua Arabic`, `Display Order`, `Source Reference`.
- Eleven-category dropdown validation on the Category column, backed by a hidden named category range rather than a duplicated inline list.
- Positive whole-number validation for Display Order.
- Wrapped English, Kannada, Arabic and source cells with practical column widths; Arabic cells are top-aligned and right-aligned for multiline content.
- Required/optional notes on the header cells. The first five locked columns are required; Source Reference is optional.
- Frozen header row and an autofilter on the preparation sheet.
- No data rows or fabricated religious examples.
- `Instructions` worksheet covering preparation, required fields, separate files, Arabic preservation, provisional Kannada labels, draft-only future import behavior and the Excel cell limit.
- Hidden `Category Lists` worksheet used only as the workbook validation source.

Excel limits one cell to 32,767 characters. The workbook documents that exceptionally long devotional passages must be handled later through the individual content editor rather than being forced into the spreadsheet.

The template supports independent files from both content managers. A file may contain any subset of categories and does not need to contain all planned entries.

### Stage 2 verification

- Category definition test: exactly eleven categories, unique stable IDs, sequential display order and all locked English labels passed.
- Workbook structure test: exact six-column header order, separate instructions sheet, hidden category-list sheet, frozen header, wrapping and no example rows passed.
- Data-validation test: Category uses the named eleven-category dropdown and Display Order uses positive whole-number validation passed.
- Artifact readback test: `docs/templates/SC-002-devotional-content-template.xlsx` opened successfully with ExcelJS and retained headers, validations and instructions.
- Unicode round-trip test: Arabic diacritics, Arabic line breaks and Kannada text survived an ExcelJS write/read cycle. The test-only row was created in memory and is not present in the generated artifact.
- Focused tests: `tests/devotional-workbook.test.mjs` passed.
- Targeted ESLint for `src/lib/devotionalCategories.js`, `src/lib/devotionalWorkbook.js` and `tests/devotional-workbook.test.mjs` passed.
- `git diff --check` passed.

### Stage 2 affected files

- `src/lib/devotionalCategories.js` — dependency-free category contract and provisional localized labels.
- `src/lib/devotionalWorkbook.js` — reusable ExcelJS template generator.
- `tests/devotional-workbook.test.mjs` — category, workbook, validation, artifact-readback and Unicode tests.
- `docs/templates/SC-002-devotional-content-template.xlsx` — generated blank workbook for content-manager distribution.
- `docs/REMAINING_WORK.md` — Stage 2 implementation, instructions, limitations and verification record.

### Content-manager instructions

1. Use a separate copy of the supplied `.xlsx` template for each preparation file.
2. Add one devotional entry per row in `Devotional Entries`.
3. Select the English category label from the dropdown; do not enter Quran content in this workbook.
4. Complete the English heading, Kannada heading, original Arabic/devotional text and positive display order.
5. Preserve Arabic spelling, diacritics, paragraph breaks, line breaks and repeated phrases supplied by the approved source.
6. Add Source Reference when available; it is optional in the template.
7. Do not add fabricated examples, translations or AI-generated/corrected religious text.
8. The workbook is preparation-only. It does not publish or upload entries. A future importer will validate the file, show a preview and create drafts for review.
9. Kannada category labels are provisional until the content managers approve them.
10. Use the individual content editor later for passages that exceed Excel's per-cell limit.

### Remaining Stage 2 limitations

- The workbook does not import, deduplicate, preview, publish or write Firestore records.
- Stable permanent devotional entry IDs are assigned by the future administration/import workflow, not by this preparation template.
- The workbook cannot enforce religious accuracy or determine whether two entries are semantically duplicates.
- Display-order conflicts within a category will require future importer/admin review.
- Kannada labels remain provisional.
- The dropdown and numeric validation were verified by ExcelJS workbook readback; a manual desktop Microsoft Excel click-through was not performed in this environment.
- Quran remains outside this workbook and has not been downloaded or integrated.
- Local synchronization, offline storage, reader functionality and content release versioning remain unimplemented.

No Firestore records, production data, application configuration, dependencies, administration interface, importer, deployment or commit were changed in Stage 2.

### Stage 2 dropdown validation correction

Manual LibreOffice Calc verification found that the first generated workbook displayed one Category dropdown option, `Devotional Categories`, instead of the eleven category labels. The workbook opened and the worksheets were visually correct, but the validation source was not portable.

#### Root cause

`src/lib/devotionalWorkbook.js` called ExcelJS `workbook.definedNames.add()` with the arguments reversed. ExcelJS expects `(cellRange, definedName)`, while the generator supplied `(definedName, cellRange)`. Consequently, the serialized workbook did not contain a valid `DevotionalCategories` defined name even though the cell validation referred to `=DevotionalCategories`. LibreOffice treated the unresolved validation source as a single literal option.

#### Correction

The generator now registers the named range as:

```text
DevotionalCategories -> 'Category Lists'!$A$2:$A$12
```

The Category validation continues to use `=DevotionalCategories`, so category definitions remain sourced exclusively from `src/lib/devotionalCategories.js`. The workbook layout, instructions, hidden list sheet, display-order validation and blank import worksheet were preserved.

`tests/devotional-workbook.test.mjs` now verifies both the exact defined-name range and the eleven resolved values, in addition to checking the validation formula. The workbook was regenerated at `docs/templates/SC-002-devotional-content-template.xlsx`; serialized workbook inspection confirms the defined name and validation source.

Focused workbook tests, targeted ESLint and `git diff --check` passed. Manual LibreOffice Calc acceptance should be repeated for the corrected artifact before distribution. No importer, administration interface, production data, commit, push or deployment was performed.

### Stage 2 final manual acceptance

Stage 2 is complete. The project owner manually accepted the corrected workbook after verifying that:

- It opens correctly in LibreOffice Calc.
- Both worksheets passed visual inspection.
- The Category dropdown displays all eleven devotional categories.
- The workbook remains blank of religious example content and retains the approved layout and instructions.

The corrected artifact is approved for distribution to the two content managers. Stage 3A begins as planning only; no proof-of-concept implementation is included in this stage.

## SC-002 Stage 3A — Offline Architecture Proof-of-Concept Planning

Stage 3A defines an isolated proof of concept for offline reading. It does not implement the proof of concept, change production configuration, add a service worker, add IndexedDB code, install dependencies, modify Firebase, add religious content or build the administration interface.

### Current constraints

The current Android application is a basic Capacitor `BridgeActivity` in `android/app/src/main/java/com/alansarweekly/app/MainActivity.java`. `capacitor.config.ts` sets `webDir: "public"` but also sets `server.url` to the hosted HTTPS application, normally `https://www.alansarweekly.com/app`. The generated Android assets contain public static files and Kannada fonts, but not a complete bundled Next.js application shell.

No service worker, IndexedDB store, Cache Storage strategy, offline route or native SQLite/Preferences/Filesystem content plugin currently exists. There is no checked-in iOS project. The installed Capacitor plugins are unrelated to local content storage and no new storage dependency is currently required for a browser/Android WebView proof of concept.

### Recommended smallest viable approach

The first proof of concept should be a dedicated, client-only offline reader slice using synthetic data, a narrowly scoped service worker/cache experiment and IndexedDB persistence. It should be isolated from the existing homepage, authentication flows, Firebase APIs and production content routes.

The proof of concept should use:

- A dedicated `/app/offline-poc` route.
- Clearly labelled synthetic records such as `Synthetic Category A` and `Synthetic Arabic Test Text — not religious content`.
- The existing bundled `NotoSansKannada` font for a local supporting-asset check.
- Synthetic Arabic-shaped text only to exercise RTL/font fallback behavior; no Quran, devotional or sourced religious text.
- A versioned local snapshot with a manifest and two test generations.
- IndexedDB for the content snapshot and local reader state.
- A service worker only within the proof-of-concept scope, if the hosted route can be reliably controlled in Capacitor.

This approach tests the smallest set of browser capabilities needed for local reading while minimizing regression risk to the hosted Next.js application. It does not assume that caching the entire App Router application is safe or sufficient.

### Why the hosted service-worker approach must be proven

The hosted approach can support offline restart only after the user has visited online and the service worker has cached the required document, route chunks, CSS, fonts and POC assets. It cannot guarantee a first-ever cold start without network access. Authentication, Firebase APIs, server-rendered data and account synchronization remain unavailable offline.

Next.js App Router compatibility is the principal risk. The POC must verify that the exact route document and hashed JavaScript/CSS assets used by the client-only reader are cached before the service worker is activated. It must not cache arbitrary production API responses or assume that a future Next.js deployment will retain old chunk URLs.

Android WebView generally supports service workers and IndexedDB, but cache quota, process termination and WebView version differences require device/emulator verification. A future iOS WKWebView implementation should use standard service-worker, IndexedDB, Cache Storage and fetch APIs only; iOS storage eviction and background execution behavior remain platform risks. No iOS project exists today, so iOS validation is a later release requirement.

### Proposed proof-of-concept files

These are proposed files for a future implementation only; none are being created in Stage 3A planning:

- `src/app/app/offline-poc/page.jsx` — isolated route entry.
- `src/app/app/features/offline-poc/OfflinePocReader.jsx` — synthetic reader, navigation, online/offline state and recovery controls.
- `src/app/app/features/offline-poc/offlinePocCopy.js` — clearly labelled English/Kannada UI copy.
- `src/lib/offlinePocDataset.js` — synthetic dataset and manifest, with no religious content.
- `src/lib/offlinePocStore.js` — IndexedDB schema, validation, active-generation pointer and atomic replacement helpers.
- `src/lib/offlinePocServiceWorker.js` — registration and lifecycle helper, if the hosted service-worker path is selected for the POC.
- `public/sc002-offline-poc-sw.js` — narrowly scoped service worker for the POC route/assets, if route scope and hosting headers permit it.
- `tests/offline-poc.test.mjs` — dataset validation, versioning, atomic replacement and recovery tests.
- `tests/offline-poc.browser.mjs` — Chromium online/download/offline/restart/navigation/regression checks.
- A temporary isolated native build output or staging URL — never the production application configuration.

The POC must not reuse the future Quran/devotional Firestore schema or any production content path.

### Required configuration changes for the eventual POC

No production configuration change is approved or required for planning. If implementation is authorized, the minimum isolated configuration would be:

1. A non-production hosted URL or local POC build selected through `CAPACITOR_APP_URL`; the committed production `server.url` must remain unchanged.
2. A route- or environment-gated service-worker registration so normal users and production routes are not affected.
3. POC-only cache names and IndexedDB database names, for example `sc002-offline-poc-shell-v1` and `sc002-offline-poc-content`.
4. HTTPS for hosted service-worker testing. Cleartext traffic must remain disabled.
5. If the service worker cannot be scoped safely under the hosted `/app` route, stop that branch of the POC and test the dedicated locally bundled reader fallback instead of widening the worker scope.

No Firebase rule, Firestore collection, authentication configuration, production domain, Next.js API behavior or Android manifest permission is needed for the first POC.

### POC data and persistence model

The synthetic content store should use two generations:

```text
manifest
  schemaVersion
  contentVersion
  checksum
  generatedAt
  entryCount

entries
  id
  category
  headingEn
  headingKn
  syntheticText
  displayOrder

local state
  activeGeneration
  lastOpenedEntry
  readerPreferences
```

The update sequence must be:

1. Check the online manifest after the initial online route load.
2. Download the synthetic snapshot into a temporary generation.
3. Validate schema, required fields, IDs, ordering and checksum.
4. Commit the active-generation pointer only after validation succeeds.
5. Retain the prior valid generation until the replacement is confirmed.
6. Delete temporary or obsolete generations only after successful activation.

An interrupted download, malformed response or application termination during replacement must leave the prior generation readable.

### Authentication and account isolation

The POC content is account-neutral and must not call Firebase or require authentication to open, browse or read offline. This proves the SC-002 principle that content retrieval is independent of auth and engagement.

The POC must also verify that:

- No Firebase ID token, profile, bookmark or account record is copied into the content snapshot.
- Synthetic content is shared only as install-local public content.
- Any local reader preference is explicitly scoped as device/application state, not silently presented as account synchronization.
- Online authentication and existing account routes remain unchanged when the POC route is not used.

Account-scoped bookmarks and synchronized user state are outside the first POC and require a later design that handles sign-out, account switching and offline conflict resolution.

### Test procedure

#### Browser/hosted route

1. Start an isolated POC build with the synthetic route enabled.
2. Open the application online at the POC URL.
3. Confirm the service worker registers only within the approved POC scope.
4. Download synthetic generation 1 and verify the reader opens and navigates between entries.
5. Confirm the locally bundled Kannada font and synthetic RTL text render without network requests after the initial download.
6. Update the online manifest to synthetic generation 2 and verify background replacement.
7. Force a failed or malformed generation-2 update and confirm generation 1 remains available.
8. Disable network access, reload the POC route and verify cold offline startup after the online visit.
9. Navigate between entries, change local reader preferences and terminate the application completely.
10. Restart the application offline and verify content, navigation and preferences remain available.
11. Restore network access and verify recovery, manifest checking and successful replacement.
12. Exercise existing homepage, article, Q&A, DigiPaper, login and saved-content routes online to confirm no regression.

#### Android WebView

- Install the isolated POC build on an Android emulator and at least one physical Android device when available.
- Repeat online download, force-close, offline cold start, navigation, restart and online recovery.
- Clear only the POC cache/database and verify the next online visit can repopulate it.
- Record WebView version, cache behavior, startup time and any quota/eviction behavior.

#### Future iOS/WKWebView compatibility

- Keep the implementation to standard web APIs and avoid Android-only storage calls.
- Repeat the same matrix in a future iOS project or approved WKWebView harness.
- Treat iOS physical-device results as required release evidence, not as satisfied by Chromium or Android results.

### Acceptance criteria

The POC is successful only if all of the following pass:

- Initial online application access remains functional.
- Synthetic content downloads and persists locally.
- The dedicated reader opens without a server request after the first successful online preparation.
- Entry navigation works fully offline.
- Kannada and synthetic RTL supporting assets are locally available.
- Complete application termination followed by offline restart succeeds.
- Downloaded content survives application restart.
- A valid online update replaces the active generation atomically.
- An invalid, interrupted or failed update preserves the previous valid generation.
- Network restoration resumes version checking and synchronization.
- The POC makes no Firebase, authentication, engagement or account-content request while reading offline.
- Existing online application routes continue to work when the POC is enabled.
- The service worker does not claim unrelated production routes or cache private/API responses.
- Android WebView behavior is documented; WKWebView compatibility remains a separately identified follow-up if iOS is unavailable.

### Risks and limitations

- A service worker cannot provide first-install offline access and may not reliably control a remotely hosted Capacitor route if scope, headers or WebView lifecycle behavior prevent it.
- Next.js App Router deployments can invalidate hashed chunks, so cache versioning and an atomic shell update strategy are mandatory.
- Browser and WebView cache eviction can remove service-worker assets; IndexedDB durability is not an absolute guarantee on constrained devices.
- iOS storage quotas, service-worker lifecycle and background execution are not currently testable because no iOS project is checked in.
- A route-level POC does not prove the entire hosted application can be made offline. It proves only the isolated reader contract.
- Synthetic data cannot prove Quran text integrity, religious content approval or final Arabic-font suitability.
- Offline account synchronization, bookmarks, likes, comments and notifications are deliberately not covered.

### Native fallback decision

If the hosted service-worker POC fails cold offline startup or cannot safely scope its cached assets, the recommended fallback is a dedicated locally bundled offline reader. That fallback would package its client-only route, synthetic/approved local data, fonts and support assets in a native web bundle, while leaving the existing hosted application and online APIs unchanged. It would require a separate Capacitor packaging strategy and must be tested before any production `server.url` change is considered.

The fallback should not introduce SQLite or another native storage dependency until IndexedDB durability has been tested and shown insufficient. If a native store becomes necessary, it requires a separate dependency and platform review.

### Rollback procedure for the eventual POC

1. Disable the POC feature flag or remove the isolated POC route from the non-production build.
2. Unregister the POC service worker and delete only its versioned Cache Storage entries.
3. Delete only the `sc002-offline-poc-content` IndexedDB database during test cleanup.
4. Restore any temporary `CAPACITOR_APP_URL` environment override; do not edit the committed production URL.
5. Rebuild the isolated native artifact and verify the existing hosted application routes.
6. If the POC was implemented on a separate branch, discard that branch’s POC-only files after preserving test evidence. No production rollback or Firebase operation is required.

### Dependencies and estimated effort

The first POC requires no new runtime dependency. It can use standard service-worker, Cache Storage and IndexedDB APIs, the existing Capacitor Android package, the existing bundled Kannada font and the project’s existing browser-test approach. A Playwright module may be supplied through the existing test environment rather than added to `package.json`.

Estimated implementation and verification effort after approval:

- Hosted route, synthetic dataset, IndexedDB store and service-worker experiment: 1.5–2.5 working days.
- Chromium and Android WebView offline/restart/recovery matrix: 0.5–1 working day.
- Regression review, cache-scope review and documentation: 0.5 working day.
- Total initial POC estimate: approximately 2.5–4 working days, excluding physical iOS testing and any native fallback.

### Stage 3A status and approval gate

Stage 3A planning is complete. The recommended first experiment is an isolated synthetic-data reader using standard web storage APIs and a narrowly scoped hosted service-worker test, with a dedicated locally bundled reader as the fallback if cold offline startup or route scoping fails.

Project-owner approval is required before creating any POC files, changing any configuration, building a native test artifact or adding a dependency. No Quran or devotional dataset, Firebase data, production configuration, administration interface, audio or engagement functionality was changed.

## SC-002 Stage 3B — Isolated Offline Architecture Proof-of-Concept Implementation

Stage 3B implemented the approved synthetic-data proof of concept without changing the production Capacitor URL, adding dependencies, modifying Firebase or exposing the route through normal application navigation.

### Implementation details

- `/app/offline-poc` is a direct, isolated client-only reader route. No homepage, bottom navigation or normal production link points to it.
- `public/sc002-offline-poc/dataset-v1.json` contains three clearly marked synthetic entries only. It contains no Quran, devotional or production content.
- `src/lib/offlinePocDataset.js` provides dataset validation, IndexedDB availability detection, database generation storage, active-generation metadata, reader-state persistence and local-data removal.
- The IndexedDB database is `sc002-offline-poc-content`. The atomic write transaction stores a complete generation before advancing the `activeGeneration` pointer, preserving the previous valid generation if a write fails.
- `public/sc002-offline-poc-sw.js` is registered only with scope `/app/offline-poc`. It caches the POC navigation document, the synthetic dataset, the bundled Kannada font and static Next.js assets requested by the controlled POC client. It does not cache `/api` responses, Firebase responses, private data or unrelated application navigation.
- The reader persists the last-read synthetic entry, English/Kannada selection and paper/dark reader background in IndexedDB.
- The diagnostics panel reports connectivity, service-worker registration/control, cache readiness, local dataset version, IndexedDB availability, last synchronization time and content source.
- The reader provides sequential Previous/Next navigation, online synchronization, service-worker update checking, connectivity recovery and POC IndexedDB/cache/service-worker removal.
- `src/app/app/offline-poc/page.jsx` marks the route dynamic so the proof of concept is served through the production-mode Next.js server while remaining a client-only reader.

### Exact affected files

- `src/app/app/offline-poc/page.jsx`
- `src/app/app/features/offline-poc/OfflinePocReader.jsx`
- `src/lib/offlinePocDataset.js`
- `public/sc002-offline-poc/dataset-v1.json`
- `public/sc002-offline-poc-sw.js`
- `tests/offline-poc.test.mjs`
- `tests/offline-poc.browser.mjs`
- `docs/REMAINING_WORK.md`

No existing application route, authentication helper, Firebase API, Capacitor URL or native manifest permission was modified.

### Architecture result

The hosted route-level architecture is viable in a browser after an initial online visit:

- The synthetic dataset downloads successfully into IndexedDB.
- The POC route is controlled by the narrowly scoped service worker after reload.
- The reader remains available after network loss, browser reload and persistent browser restart.
- Navigation, reader preferences and the last-read entry survive offline restart.
- Online synchronization resumes when connectivity returns.
- Service-worker update checking and removal behavior are exercised.
- The existing online calendar application remains functional.

The complete installed-application requirement is not yet satisfied. The current Capacitor entry URL is `/app`, while the POC service worker scope is only `/app/offline-poc`. The actual `/app` entry is therefore not controlled or cached by this experiment and fails to load in the offline browser check. A successful offline reload of `/app/offline-poc` is intentionally not treated as proof of cold offline startup of the installed application.

This is an expected architecture finding, not a POC failure. It confirms that the isolated reader/storage mechanisms work, while the current remotely hosted shell still needs a separately approved strategy if the installed app must start offline from `/app`.

### Automated verification

- Production-mode `npm run build` passed after the implementation and generated all 121 routes, including `/app/offline-poc`.
- `tests/offline-poc.test.mjs` passed synthetic-data validation, ordering, local URL/database constants and IndexedDB capability checks.
- Targeted ESLint passed for the POC library, route, reader and tests with no errors or warnings after the final hook-dependency correction.
- `node --check public/sc002-offline-poc-sw.js` passed.
- The external existing Playwright module was used without adding a repository dependency.
- `tests/offline-poc.browser.mjs` passed against the production-mode local server for online preparation, dataset synchronization, service-worker control, cache readiness, update checking, offline reload, sequential navigation, Kannada/dark preference persistence, explicit `/app` offline-entry evaluation, persistent browser restart, network recovery and POC removal.
- Existing `tests/hijri-calendar-stage9b.browser.mjs` passed at 360px and 390px against the same rebuilt production-mode server, confirming no regression in the existing online calendar flow.
- `git diff --check` passed.

The browser test is browser-level evidence. It is not Android Capacitor WebView evidence.

### Manual Android testing instructions

The following procedure is required before claiming installed-application offline support. It must use an approved non-production HTTPS host or an isolated native build; do not change the committed production `server.url`.

1. Build or configure an isolated Android artifact with `CAPACITOR_APP_URL` pointing to the approved POC host. Keep the production Capacitor URL unchanged.
2. Install the artifact on an Android emulator and, when available, a physical Android device. Record Android version, WebView version and device model.
3. Launch the application normally while online. Confirm the actual entry URL is `/app` and confirm the existing homepage still loads.
4. Open the POC directly at `/app/offline-poc` using the approved test route. Confirm the diagnostics show Online, IndexedDB Available, an active/controlling service worker, Cache Ready and `synthetic-v1`.
5. Press Synchronize and confirm the content source reports Network download → IndexedDB and a synchronization timestamp.
6. Reload the POC route once online so the service worker controls it. Navigate Previous/Next, switch Kannada and the dark background, and confirm the last-read entry is retained.
7. Fully terminate the application through the Android recent-apps screen and force-stop it from system settings if required.
8. Enable Airplane mode or disable network access, then launch the application from the Android launcher. Record whether the actual `/app` entry loads. This is the decisive installed-shell test.
9. If `/app` loads offline, navigate to `/app/offline-poc`, verify the diagnostics, open the synthetic reader, navigate entries and confirm preferences/content survive restart.
10. If `/app` does not load offline, record that result as the current hosted-shell limitation. Do not widen the service-worker scope or implement the native fallback without approval.
11. Restore connectivity. Confirm the application returns online, synchronization can be requested and the local reader remains available during recovery.
12. Test POC removal and reload online to confirm the synthetic dataset/cache can be repopulated.
13. Repeat the relevant existing online homepage, login, article, Q&A, DigiPaper and calendar smoke checks after the POC is removed.

No Android Capacitor WebView verification was performed in this stage. The repository currently has no iOS project, so the equivalent WKWebView and physical iOS procedure remains outstanding.

### Known limitations

- The current POC proves an isolated route, not full offline startup from the installed application’s `/app` entry.
- The service worker is deliberately scoped to `/app/offline-poc`; widening it to `/app` would risk caching or intercepting unrelated application routes and was not attempted.
- No service-worker cache version migration beyond the POC version was deployed. The update button verifies the browser update path, but production cache rollout policy remains for the full offline-shell design.
- IndexedDB persistence was verified in Chromium, not Android WebView or WKWebView.
- Synthetic Arabic text and the existing Kannada font verify asset/storage plumbing, not final Quran typography or religious-text integrity.
- Authentication, bookmarks, likes, comments, notifications and account switching are intentionally outside the POC.
- No native fallback architecture was implemented after the `/app` offline-entry limitation was observed.

### Rollback and cleanup

For the isolated POC, remove the direct route and POC files from the test build, unregister `/sc002-offline-poc-sw.js`, delete the `sc002-offline-poc-shell-v1` cache and delete the `sc002-offline-poc-content` IndexedDB database. Restore any temporary `CAPACITOR_APP_URL` environment override and rebuild the isolated artifact. The committed production Capacitor URL, Firebase configuration and existing application routes require no rollback because they were not changed.

### Remaining platform verification and next decision

- Manual Android Capacitor WebView verification remains required, especially cold launcher startup from `/app` after force-stop and offline restart.
- A future iOS project and physical WKWebView testing remain required.
- If Android `/app` cold startup fails, obtain approval for the dedicated locally bundled reader/native-shell fallback described in Stage 3A. Do not automatically broaden the service-worker scope or migrate the existing hosted application.
- The devotional database, Quran dataset, administration interface, audio and engagement workstreams remain unopened.

Stage 3B stops here for review. No commit, push, deployment, Firebase change or production configuration change was performed.

## SC-002 Stage 3C — Offline Entry-Point Feasibility Assessment

Stage 3C is an investigation and planning stage. It does not change application source, the proof-of-concept service worker, Capacitor configuration, Android native code, dependencies or production hosting.

### Stage 3B conclusions and retained components

The Stage 3B browser result should not be classified as a definitive failure of the hosted service-worker architecture. It proves that the following components are viable and can be retained for a final design:

- `src/lib/offlinePocDataset.js` — IndexedDB database opening, schema validation, generation records, active-generation pointer, reader-state persistence and atomic snapshot activation.
- `src/app/app/features/offline-poc/OfflinePocReader.jsx` — the diagnostic model, synchronization lifecycle, local reader navigation, preference persistence and recovery behavior can be adapted to the final local-content reader.
- `src/app/app/offline-poc/page.jsx` — the isolated client-only reader route pattern.
- `public/sc002-offline-poc-sw.js` — the allowlisted fetch/cache pattern, versioned cache name, install/activate lifecycle, status messaging and explicit removal behavior.
- `tests/offline-poc.test.mjs` — synthetic snapshot validation and persistence-contract tests.
- `tests/offline-poc.browser.mjs` — online preparation, service-worker control, offline reload, browser restart, recovery, removal and explicit `/app` entry evaluation.
- `public/fonts/NotoSansKannada-Regular.ttf` — a locally available supporting font asset for the final local reader.

The current proof-of-concept service worker deliberately uses scope `/app/offline-poc`. Its `fetch` handler responds only to POC navigation and allowlisted static assets. It does not cache `/api`, Firebase, authenticated HTML or private data. This boundary should remain the default for the next experiment until the `/app` entry behavior is proven.

### Outstanding offline startup problem

`capacitor.config.ts` continues to launch `https://www.alansarweekly.com/app` through `server.url`. The current worker is not registered from or scoped over `/app`, so the installed application’s real entry navigation is outside its control. The Stage 3B browser test explicitly demonstrated this distinction: the prepared `/app/offline-poc` route survives offline reload and persistent browser restart, while the current hosted `/app` entry does not load offline.

This is a scope and registration limitation of the experiment, not proof that a hosted service worker cannot provide an offline entry fallback. The next experiment must determine whether `/app` can be controlled safely while returning a minimal offline landing response rather than cached authenticated homepage HTML.

### Recommended Stage 3C implementation approach

The smallest next experiment is a test-only, feature-gated service-worker registration with scope `/app` and an allowlisted offline navigation response:

1. Register the worker during an approved non-production online `/app` session, behind a test-only environment flag. The committed production URL remains unchanged.
2. Keep normal online `/app` navigation network-first. Do not write the online homepage response to Cache Storage.
3. On an offline navigation whose exact path is `/app`, return a small static offline landing document from a versioned cache. The document must state that it is an offline entry, show that local content is available, and link to `/app/offline-poc` or the future locally available reader.
4. Continue serving `/app/offline-poc` from the retained POC route/cache and IndexedDB snapshot.
5. Do not intercept or cache arbitrary `/app/*` documents. Requests for profile, saved, staff, login, registration and other authenticated routes must pass through to the network and fail normally offline.
6. Do not cache any request under `/api`, any Firebase endpoint, any request with an `Authorization` header, any non-GET request or any private response.
7. Cache only the static offline landing document, the POC/local-reader route assets, approved local fonts and versioned local-content assets. Next.js hashed assets should be cached only when requested by a controlled POC/offline-entry client and only if they are required by the allowlisted reader.
8. Use versioned cache names and activate a new worker only after all required offline-entry assets have been fetched successfully. Delete old POC/entry caches only after activation.
9. On restored connectivity, allow the normal `/app` network response to load and let the reader synchronize its local snapshot independently.

This approach preserves normal online application startup and avoids caching authenticated homepage HTML. It tests the real entry URL without globally converting the hosted Next.js application into an offline application shell.

#### Proposed Stage 3C files

These files are proposed only and must not be created until approved:

- `public/sc002-offline-entry.html` — static, non-authenticated offline landing document.
- `public/sc002-offline-entry-sw.js` — versioned worker with `/app` exact-navigation fallback and strict request allowlists; it may be evolved from `public/sc002-offline-poc-sw.js` rather than duplicated permanently.
- `src/lib/offlineEntryServiceWorker.js` — test-only registration/status helper and feature gate.
- `src/app/app/AppShell.jsx` or `src/app/app/layout.jsx` — narrowly gated registration point during an online `/app` session, subject to review of provider/auth initialization ordering.
- `src/app/app/offline-poc/page.jsx` and `src/app/app/features/offline-poc/OfflinePocReader.jsx` — retained and adapted only if the entry fallback links to the existing POC reader.
- `tests/offline-entry.browser.mjs` — `/app` online registration, exact offline fallback, authenticated/API non-caching, reader handoff, restart and recovery checks.
- `tests/offline-entry-security.test.mjs` — static allowlist and cache-boundary checks.

The proposed landing document should be static and account-neutral. It must not render the authenticated homepage, user profile, location, bookmarks, notifications or server response data.

### Service-worker scope and cache-boundary assessment

#### Scope

The worker script is served from the origin root, so a future registration may request scope `/app`. The scope would technically include all `/app/*` routes, but the fetch handler must respond only to these explicit navigation cases:

- Exact `/app` navigation: network online; static offline landing fallback offline.
- `/app/offline-poc` or the future local-reader route: allowlisted reader navigation fallback.
- Approved static reader/font assets: cache only when needed by the controlled reader.

All other requests must fall through without `respondWith`, allowing existing online behavior and normal offline errors to remain unchanged. A scope alone must never be treated as permission to cache all application routes.

#### Security boundaries

- Never cache `/api/*`, Firebase Auth/Firestore/Storage requests, notification requests or any request carrying `Authorization`.
- Never cache the normal authenticated `/app` HTML response.
- Never store Firebase ID tokens, profile data, bookmarks, location preferences or private user data in the offline content snapshot.
- Keep the offline landing response account-neutral and avoid exposing whether a user is signed in.
- Keep local reader content in its separate IndexedDB database/generation namespace.
- Test sign-in, sign-out, expired sessions and account switching online before accepting the worker.

#### Update strategy

Use an explicit cache version such as `sc002-offline-entry-v1`. Install a new worker only after the offline landing document and reader assets are available. The new worker should take control only after a successful activation; old caches should be removed in `activate` after the new cache is confirmed. A failed update must leave the prior worker/cache and local IndexedDB generation usable. The worker must not use stale cached authenticated HTML as an update fallback.

### Native testing feasibility

#### Local environment findings

- Android SDK is installed at `/home/shafee-ee/Android/Sdk`.
- Android platform tools contain ADB version `1.0.41`, platform-tools `37.0.3-16887417`.
- The installed emulator list includes `Medium_Phone_API_37.0`.
- Installed platforms include Android 36 and Android 37.0; build-tools include 35.0.0 and 36.0.0.
- Android project compile and target SDK are 36, with minimum SDK 24.
- `android/gradlew` uses Gradle `8.14.3` from `android/gradle/wrapper/gradle-wrapper.properties`.
- Java 21 is available at `/home/shafee-ee/.jdks/jbr-21.0.11`.
- The current native shell is `BridgeActivity`; the manifest has Internet, notification and location permissions but no app-link/deep-link intent filter.
- ADB is not on the normal PATH. The full path is `/home/shafee-ee/Android/Sdk/platform-tools/adb`.
- No physical device is currently connected. The ADB daemon could not start in this environment because the sandbox denied its local listener (`Operation not permitted`).
- The Gradle wrapper was not executed for this assessment because its user-level distribution lock is outside the writable workspace and the environment reported a read-only filesystem. No dependency download or native build was attempted.

#### Test-only Capacitor configuration

The existing `capacitor.config.ts` already supports an environment override through `CAPACITOR_APP_URL`. A future Android test artifact should use a non-production HTTPS URL through that environment variable during Capacitor synchronization/build. It must not edit or commit the production URL and must not point a released artifact at an experimental server.

Service workers require a secure context. For a physical device, use an isolated HTTPS hostname with a certificate trusted by the device. A plain HTTP LAN address is not suitable while `cleartext` is false and is not a valid service-worker deployment model. `localhost` is secure for browser development but does not refer to the development workstation from an Android WebView device.

Because the current manifest has no app-link handler and the POC is intentionally absent from normal navigation, a test-only build needs one of the following approved access methods:

- A temporary feature-gated link or test route visible only in the isolated build.
- A test-only initial URL/route selection in the local native shell.
- A debug-only WebView navigation mechanism provided by the test harness.

Adding a production deep link or normal-navigation link is not part of Stage 3C planning.

#### Physical Android procedure

After approval and creation of the test-only `/app` entry experiment:

1. Host the experiment on an isolated HTTPS environment with a valid certificate. Do not deploy it to the production website.
2. Build/synchronize an isolated Capacitor artifact with `CAPACITOR_APP_URL=https://<approved-host>/app` and the test-only feature flag enabled. Keep the committed `capacitor.config.ts`, production URL and manifest unchanged.
3. Build the debug APK using the approved Android SDK/JDK environment. If the Gradle distribution is unavailable, prepare it outside the repository environment; do not install it as part of this stage.
4. Connect the physical device by USB, enable Developer Options and USB debugging, accept the RSA prompt, and run `/home/shafee-ee/Android/Sdk/platform-tools/adb devices -l` until the device is listed as `device`.
5. Install only the isolated APK with `adb install -r <isolated-apk>`. Do not uninstall or overwrite the production application package unless the test artifact uses an explicitly approved separate application ID.
6. Launch the application from the launcher while online. Confirm the actual hosted entry is `/app`, normal online startup works and the worker registers only under the test flag.
7. Keep the application online long enough for the offline landing document, reader assets, local font and synthetic/local snapshot to become ready. Reload once to establish service-worker control.
8. Verify the offline diagnostics and open the reader. Confirm no authenticated response or `/api` response was added to the offline cache.
9. Disable network access, force-stop the app with `adb shell am force-stop com.alansarweekly.app`, then relaunch with `adb shell monkey -p com.alansarweekly.app 1`.
10. Confirm `/app` opens to the minimal offline landing screen, the reader link works, sequential reading works and local preferences/content survive the restart.
11. Restore network access, force-stop and relaunch. Confirm normal online `/app` startup returns and the local reader can synchronize.
12. Test sign-in/sign-out and a second test account online. Verify no account-specific data appears in the account-neutral offline landing or local content snapshot.
13. Clear only the test app data/cache when testing a fresh install. Record that clearing app data is expected to remove service-worker registrations and IndexedDB content.

Record device model, Android version, WebView version, APK build identifier, host URL, service-worker scope, cache version, cold-start result, network transition steps and screenshots/logcat evidence.

### Fallback architecture if hosted entry handling is not viable

The smallest fallback is not a migration of the complete hosted Next.js application. It is a dedicated locally bundled reader/entry shell:

| Option | Strength | Regression risk | Main cost |
| --- | --- | --- | --- |
| Scoped hosted worker with `/app` offline landing | Preserves current online app and Capacitor URL; smallest change if scope/control works | Service-worker scope/lifecycle and Next asset updates must be carefully controlled; browser/WebView behavior varies | Test-only registration, static landing asset, cache policy and device verification |
| Dedicated local reader route plus native/local entry shell | Reliable cold startup from packaged assets; avoids caching authenticated HTML | Requires native/local shell navigation and a separate online/offline handoff; larger Android/iOS surface | Static bundle packaging, native routing and platform maintenance |
| Full bundled Next.js application | Potentially broad offline shell | Highest regression risk; current server-rendered App Router/API model is not a local static bundle | Major build/export and API architecture work |

The dedicated local reader/entry shell is the recommended fallback if the scoped `/app` worker cannot reliably return the offline landing screen after Android force-stop/restart. It should package only the local reader, its data/assets and a minimal account-neutral entry. It should leave the current hosted application and server APIs intact when online. SQLite or another native database should not be added unless Android/iOS testing proves IndexedDB cannot retain the local content.

### Stage 3C acceptance criteria

Stage 3C planning is complete when the owner approves the following implementation gate:

- Normal online `/app` startup is unchanged.
- The test-only worker can register under `/app` without caching authenticated homepage HTML.
- Offline exact `/app` navigation returns only the account-neutral static landing document.
- Offline landing navigation reaches locally available reader content.
- `/api`, Firebase, authenticated and unrelated `/app/*` requests are not cached.
- Online recovery returns to normal `/app` behavior and local synchronization.
- Cache versioning, worker activation, failed update retention and removal are testable.
- Physical Android cold-start testing is completed from the real launcher entry.
- iOS/WKWebView testing remains separately recorded if no iOS project is available.
- If any criterion fails, the hosted approach is documented with evidence and the owner decides whether to authorize the local fallback.

### Rollback procedure

For a future test-only implementation, disable the feature flag first, unregister the worker, remove only `sc002-offline-entry-*` and POC cache names, and delete only the POC IndexedDB database. Restore the test `CAPACITOR_APP_URL` environment override and reinstall the isolated APK if necessary. Do not remove or alter the production worker, production application URL, Firebase data, authenticated responses or native production package.

### Stage 3C status

The Stage 3B components are reusable, and the hosted service-worker architecture remains technically plausible for an account-neutral offline entry fallback. The outstanding issue is specifically controlling the real `/app` entry after Capacitor restart without caching private homepage data. Stage 3C recommends a narrowly gated `/app` exact-navigation fallback experiment before considering the dedicated local reader/native shell.

No Stage 3C implementation was performed. No application source, service worker, Capacitor configuration, native code, dependency, Firebase record, deployment, commit or push was changed. Awaiting project-owner approval.

## SC-002 Stage 3D — Isolated Offline Entry-Point Proof of Concept

Stage 3D implemented and verified the approved, test-only hosted entry-point experiment. The experiment is opt-in because the service worker is registered only when the isolated `/app/offline-poc` route is opened. It does not alter normal application navigation, the production Capacitor URL or the production deployment.

### Affected files

- `public/sc002-offline-entry-sw.js` — narrowly scoped `/app` service worker.
- `public/sc002-offline-entry.html` — self-contained account-neutral offline landing document.
- `src/app/app/features/offline-poc/OfflinePocReader.jsx` — registers the `/app` worker, removes the legacy Stage 3B registration, reports diagnostics and reuses the IndexedDB reader state.
- `tests/offline-poc.browser.mjs` — production-build Chromium verification, cache inspection, restart, recovery, removal and no-dataset checks.
- `docs/REMAINING_WORK.md` — this record.

The Stage 3B synthetic dataset, IndexedDB implementation and `/app/offline-poc` reader remain reusable. No Quran or devotional content was added.

### Implementation and cache boundaries

- The worker is scoped to `/app` but handles only exact `/app` navigation, the isolated `/app/offline-poc` navigation, and reader assets needed by the controlled proof-of-concept context.
- Exact `/app` navigation is network-first. A successful online homepage response is returned to the browser but is never written to Cache Storage. If network navigation fails, the worker returns only `sc002-offline-entry.html`.
- The offline landing page has inline CSS and JavaScript and requires no remotely loaded JavaScript, font, image or API response. It checks the existing synthetic IndexedDB metadata and disables the reader link when no local dataset is prepared.
- The worker caches the account-neutral landing document, the isolated POC route, the synthetic dataset and the local Kannada font. It does not cache Firebase responses, `/api/*`, requests carrying `Authorization`, authenticated homepage HTML, arbitrary application routes or private user data.
- The worker removes the legacy `sc002-offline-poc-shell-v1` cache and legacy `/app/offline-poc` registration when the isolated POC is initialized. Cache names are versioned and the POC exposes update-check and removal controls.
- The existing IndexedDB snapshot remains the source of local synthetic content. Failed synchronization leaves the last valid snapshot in place; online recovery synchronizes again.

### Browser verification

Against a production-mode Next.js build served at `http://127.0.0.1:3110`, the isolated Chromium test passed all of the following:

- Initial online `/app/offline-poc` access and synthetic dataset preparation.
- Service-worker registration, `/app` scope and control after reload.
- Cache Storage inspection: the expected landing and POC resources were present; exact `/app`, `/api/*`, and authenticated/private response patterns were absent.
- Service-worker update check and removal behavior.
- Offline reload of the reader, persisted language/background/last-read state and sequential navigation.
- Direct offline navigation to the actual `/app` entry point and rendering of the account-neutral landing screen.
- Opening the locally stored synthetic reader from the offline landing screen.
- Complete persistent-browser termination and offline restart directly at `/app`.
- Online recovery and synchronization after the offline cycle.
- Removal of local POC data and the unprepared-state landing message.
- Existing Stage 9B Chromium calendar regression at 360px and 390px.

Verification commands/results:

- `npm run build` — passed; 121 Next.js routes generated.
- `node --test tests/offline-poc.test.mjs` — passed.
- `npx eslint src/lib/offlinePocDataset.js tests/offline-poc.test.mjs tests/offline-poc.browser.mjs` — passed.
- `npx eslint --ext .jsx src/app/app/offline-poc/page.jsx src/app/app/features/offline-poc/OfflinePocReader.jsx` — passed.
- `node --check public/sc002-offline-entry-sw.js` — passed.
- `node tests/offline-poc.browser.mjs` with the approved Playwright module and production server — passed.
- `node tests/hijri-calendar-stage9b.browser.mjs` with the production server — passed at 360px and 390px.
- `git diff --check` — passed.

These are browser-level results only. They do not establish that an installed Capacitor Android WebView can cold-start at `/app` after force-stop and loss of network access.

### Physical Android testing instructions

Physical testing requires project-owner approval for an isolated HTTPS host and test-only Capacitor build. Do not use the production website or modify the committed production URL.

1. Host the approved test build at an isolated HTTPS hostname with a certificate trusted by the device. Service workers require a secure context; a plain HTTP LAN URL is unsuitable.
2. Build an isolated Capacitor artifact with `CAPACITOR_APP_URL=https://<approved-host>/app` and a test-only feature flag. Keep the production `capacitor.config.ts`, package identity and Firebase configuration unchanged unless separately approved.
3. Use Java 21 at `/home/shafee-ee/.jdks/jbr-21.0.11`, Android SDK `/home/shafee-ee/Android/Sdk`, and the existing Android Gradle wrapper. The project targets/compiles SDK 36 and has minimum SDK 24.
4. Connect the device with USB debugging enabled and verify `/home/shafee-ee/Android/Sdk/platform-tools/adb devices -l` reports `device`. Install only the isolated APK, preferably with a separately approved application ID.
5. Launch while online, open the opt-in POC route, prepare the synthetic dataset, reload once for worker control and confirm the diagnostics. Inspect Cache Storage for absence of `/api/*` and private responses.
6. Disable network access, force-stop with `/home/shafee-ee/Android/Sdk/platform-tools/adb shell am force-stop <test.package>`, and relaunch from the launcher (or `adb shell monkey -p <test.package> 1`). Confirm the actual `/app` entry renders the offline landing screen, the reader opens, navigation works and state survives restart.
7. Restore connectivity, force-stop and relaunch. Confirm normal online `/app` startup and synchronization. Repeat offline/online transitions and test a fresh install with no local dataset.
8. Record device model, Android version, WebView version, APK identifier, host URL, worker scope/cache version, cold-start result, screenshots and logcat evidence.

The current restricted environment has no physical device connected; ADB could not start its local daemon here. No Android build or device test was claimed by Stage 3D.

### Limitations, rollback and remaining acceptance

The proof of concept still uses synthetic content and is not a production offline Quran/devotional reader. The browser demonstrated the hosted fallback after service-worker preparation, but Android WebView cold-start behavior and future iOS WKWebView behavior remain unverified. The dedicated locally bundled fallback architecture was not implemented.

To roll back the isolated experiment, stop exposing the POC route in the test artifact, unregister the `/app` service worker, delete only `sc002-offline-entry-shell-*` and `sc002-offline-poc-shell-*` caches, and delete only the `sc002-offline-poc-content` IndexedDB database. Remove the isolated test APK or restore its test-only URL. Do not alter the production Capacitor URL, production worker, Firebase data or authenticated application behavior.

Outstanding Stage 3D acceptance requirements are physical Android cold-start testing and separate iOS/WKWebView feasibility testing. Offline architecture must not be declared complete until those platform checks succeed and the project owner accepts the evidence.

## SC-002 Stage 3E and Stage 3F — Deferred platform verification

Stage 3A, Stage 3B, Stage 3C and Stage 3D are complete as planning, implementation and browser-level verification stages. Their browser evidence covers the synthetic POC dataset, IndexedDB persistence, service-worker scope and cache boundaries, offline reader restart, exact `/app` fallback, recovery and removal behavior. It does not constitute full acceptance of the offline architecture.

Stage 3E.1 environment verification was completed partially on 14 December 2026:

- Android SDK is available at `/home/shafee-ee/Android/Sdk`.
- Java 21 is available at `/home/shafee-ee/.jdks/jbr-21.0.11`.
- ADB 1.0.41 / platform-tools 37.0.3 is available and its daemon started successfully with elevated execution permission.
- `adb devices -l` returned no connected device, so device model, Android version and WebView version could not be retrieved.
- The Android Gradle wrapper is present and pinned to Gradle 8.14.3, but the distribution is not cached and the restricted environment cannot create its user-level wrapper lock file. No download, dependency installation or build was attempted.

Physical Android testing is deferred because the project owner's USB-connected device is currently unavailable. Stage 3F is deferred with it. The isolated HTTPS test environment, test-only Capacitor artifact, Android cold-start/restart evidence and iOS/WKWebView offline startup evidence remain outstanding. Android and iOS offline startup are therefore unverified, and the offline architecture must not be described as fully accepted.

All existing Stage 3 POC implementation and tests are retained unchanged. No POC file, production configuration, Firebase data, security rule or application source was removed or altered as part of this deferral.

## SC-002 Stage 4A — Devotional database architecture planning

Stage 4A is a planning stage only. No Firestore data, security rule, application source, production configuration or dependency was changed. The architecture below is proposed for owner approval before implementation.

### 4A.1 Design constraints and reused infrastructure

The design follows the locked SC-002 requirements:

- Firestore remains the authoritative editable source for devotional content.
- All devotional administration and Excel upload actions remain inside the website administration panel. There is no public devotional CMS, direct spreadsheet-to-Firestore path, or mobile content editor.
- The eleven category IDs in `src/lib/devotionalCategories.js` are the stable machine identifiers. Quran remains a separate module and is never imported through this schema.
- The blank workbook generated by `src/lib/devotionalWorkbook.js` and `docs/templates/SC-002-devotional-content-template.xlsx` remains the preparation contract. Its columns are `Category`, `Heading English`, `Heading Kannada`, `Dua Arabic`, `Display Order` and `Source Reference`.
- Server routes use the existing Admin SDK export in `src/lib/firebaseAdmin.js` and the existing authorization path in `src/lib/authorization.js`. The client should not receive draft data or write Firestore directly.
- Existing roles remain the starting permission model: `admin` and `superadmin` may administer content; `superadmin` retains the higher-risk account/audit authority already established by the workflow system. A separate content-manager role is an unresolved decision, not an implicit new role.
- The schema is independent of IndexedDB, SQLite, Capacitor Preferences or any other final mobile storage mechanism. A future synchronizer may consume a validated published snapshot through an API or another approved transport.

### 4A.2 Proposed Firestore collections

The proposed top-level collections are:

| Collection | Purpose | Client access in proposed first implementation |
|---|---|---|
| `devotional_categories` | Approved category labels, Kannada labels, order and active state | Server only |
| `devotionals` | Current editable record for each devotional entry, including drafts | Server only |
| `devotionals/{contentId}/revisions` | Immutable version history for content and publication changes | Server only |
| `devotional_imports` | Upload metadata, validation result, preview and confirmation state | Server only |
| `devotional_imports/{importId}/rows` | Per-row normalized values, errors, duplicate candidates and created/matched IDs | Server only |
| `devotional_publication_releases` | Immutable published snapshot metadata and release status | Server only |
| `devotional_publication_releases/{releaseId}/items` | Published snapshot items keyed by stable content ID | Server/API only |
| `devotional_audit` | Append-only administrative actions and actor metadata | Server only |

The `devotional_categories` documents should use the existing IDs exactly: `adkar`, `dua`, `swalath`, `aurad`, `prayer`, `moulid`, `qasida-baith`, `rathib-mala`, `jalsa`, `hajj-umrah` and `ramadan`. Their initial labels and order are sourced from `DEVOTIONAL_CATEGORIES`, but Kannada labels remain subject to content-manager confirmation before publication. Categories should not be deleted; an `active` flag and an administrative deprecation record preserve historical relationships.

### 4A.3 Editable devotional document schema

Document path: `devotionals/{contentId}`.

```js
{
  contentId: "dv_01J...",             // immutable, same as document ID
  schemaVersion: 1,
  categoryId: "jalsa",                // FK-like relationship to devotional_categories
  headingEn: "...",
  headingKn: "...",
  textArabic: "...",                  // exact supplied text; no generated translation
  sourceReference: "...",             // nullable
  displayOrder: 12,                    // positive integer within category
  status: "draft",                    // draft | published | unpublished | archived
  contentRevision: 3,
  sourceFingerprint: "sha256:...",    // duplicate-detection aid, not identity
  createdAt: Timestamp,
  createdBy: "uid",
  updatedAt: Timestamp,
  updatedBy: "uid",
  publishedAt: Timestamp | null,
  publishedBy: "uid | null",
  unpublishedAt: Timestamp | null,
  unpublishedBy: "uid | null",
  lastImportId: "import-id | null"
}
```

`contentId` is generated once by the server, preferably as a prefixed random UUID such as `dv_<UUID>`, and is never derived from a heading, category or display order. It must not change when content is renamed, reordered or moved. This is the identifier used by future bookmarks, snapshot items and local records. The document ID and `contentId` must agree.

`sourceFingerprint` is a normalized, server-computed hash used to identify exact or likely repeated imports. It is not a replacement for the stable ID and must not silently cause an existing document to be overwritten. A duplicate candidate must be displayed in preview and require an explicit administrator decision.

### 4A.4 Revision, audit and publication model

Every confirmed create, edit, reorder, category move, publish, unpublish, archive and import decision should create an immutable revision under `devotionals/{contentId}/revisions/{revisionId}`. A revision stores the complete content payload, the prior status, the resulting status, `contentRevision`, actor UID/role, action, source import ID, reason and server timestamps. Storing a complete snapshot rather than only a field diff makes religious-text recovery and publication reconstruction auditable.

`devotional_audit/{eventId}` should record the operational event needed for administration history: actor, role, action, target content ID or import ID, before/after status, affected category/order, revision ID, import ID and `createdAt`. This follows the existing `workflow_audit` pattern without mixing devotional records into Q&A workflow history. Audit records are append-only and server-created.

Publishing is a release operation, not merely a status update. The proposed sequence is:

1. Validate all records selected for publication and re-read them in a server transaction or equivalent guarded operation.
2. Create a new immutable `devotional_publication_releases/{releaseId}` metadata document containing `releaseNumber`, `schemaVersion`, `contentCount`, `categoryCounts`, `createdAt`, `createdBy`, `state: "building"` and a deterministic content digest.
3. Write one normalized published item under `.../{releaseId}/items/{contentId}` for every published entry, including stable ID, category ID, bilingual headings, original Arabic text, source reference, display order and content revision.
4. Validate item count, category membership, unique IDs, positive ordering, required fields, Unicode preservation and digest.
5. Mark the release `ready` and atomically update `devotional_catalog/current` with `releaseId`, release number, digest, item count and published timestamp.
6. Mark the previous release superseded only after the new pointer is valid. Never expose a partially built release as current.

The proposed current pointer is a small document at `devotional_catalog/current` (with a corresponding top-level collection if required by Firestore path conventions). It lets a future client or API check one revision identifier before downloading the snapshot. The snapshot is split into items rather than stored in one large document, avoiding Firestore document-size limits for long Arabic passages and allowing future transport chunking. The local storage implementation may later store the same release as one validated local generation, multiple records or a packaged asset; that choice is deliberately deferred.

Unpublishing or removing an entry creates a new release that omits it. Existing local clients continue using their last valid release until a complete newer release is validated; after successful synchronization the removed entry disappears. Historical revisions remain server-side for audit and recovery.

### 4A.5 Validation rules and content integrity

Validation must run both on individual form submissions and every Excel import/release operation. It should enforce:

- exact supported category ID/name mapping to the eleven approved categories;
- non-empty English and Kannada headings;
- non-empty `textArabic` with original Unicode, diacritics, punctuation, paragraph and line breaks preserved;
- positive integer `displayOrder`, with duplicate order values reported as warnings or conflicts according to the final ordering policy;
- optional source reference length and control-character limits;
- bounded heading, source and Arabic-text sizes, including the Excel cell limit of 32,767 characters;
- immutable `contentId` and server-managed timestamps/status transitions;
- no Quran category or unrelated content type;
- exact duplicate and likely duplicate detection without automatic overwrite;
- release validation that excludes drafts, unpublished and archived records and rejects missing category references;
- safe serialization that does not interpret Arabic text as HTML or executable markup.

The system must not translate, normalize, spell-correct or AI-rewrite `textArabic`. Preview should display the supplied value and clearly distinguish validation warnings from blocking errors.

### 4A.6 Bulk import compatibility

Proposed paths:

- `src/app/admin/devotionals/page.jsx` — management list, filters and import entry point.
- `src/app/admin/devotionals/import/page.jsx` — upload, validation results, preview and confirmation.
- `src/app/admin/devotionals/[id]/page.jsx` — create/edit/preview/publish form.
- `src/app/api/devotionals/route.js` — authenticated list/create/update operations.
- `src/app/api/devotionals/import/route.js` — upload and validation session creation.
- `src/app/api/devotionals/import/[importId]/route.js` — preview, row corrections, duplicate decisions and explicit confirmation.
- `src/app/api/devotionals/[id]/publish/route.js` — guarded individual publication transition.
- `src/app/api/devotionals/releases/route.js` — release build, validation and current-pointer publication.
- `src/lib/devotionalValidation.js` — shared field/category/order/text validation.
- `src/lib/devotionalImport.js` — Excel parsing, row normalization, fingerprints and preview preparation.
- `src/lib/devotionalPublication.js` — release construction, digest, atomic pointer activation and rollback-safe behavior.
- `src/lib/devotionalReads.js` — server-side editable and published snapshot readers.
- `tests/devotional-validation.test.mjs`, `tests/devotional-import.test.mjs`, `tests/devotional-publication.test.mjs` and `tests/devotional-security.test.mjs` — proposed test coverage.

The importer should reuse the existing ExcelJS dependency and workbook headers rather than introduce a second spreadsheet format. It must accept separate files and partial category coverage. Each upload creates a `devotional_imports/{importId}` session with uploader, filename, size, checksum, row count, parser/schema version, status and timestamps. Rows are stored as normalized preview data with errors and duplicate candidates. Confirmation creates drafts only; publishing remains a separate explicit action in the administration panel. Existing IDs are matched only through an explicit administrator decision, never by row position or mutable heading.

### 4A.7 Administration permissions and security

All proposed devotional routes must use `authorizeRequest`/`withRequiredRole` and re-check the actor's active session. Until a dedicated content-manager role is approved, `ROLE.ADMIN` and `ROLE.SUPERADMIN` are the permitted roles for list, create, edit, import, preview and publish operations, with superadmin-only access to destructive bulk actions, release rollback and audit export if that separation is retained.

The existing `firestore.rules` default deny posture should remain unchanged during architecture planning and initial server-mediated implementation. No browser or mobile client should write `devotionals`, imports, revisions, releases or audit records directly. A future public snapshot API should return only the current published release, use `Cache-Control` appropriate to the product, exclude actor/audit fields and never expose drafts or unpublished records. If direct client reads are later considered, rules must allow only published snapshot documents and must be reviewed separately; they must never allow client writes.

Input limits, request-body limits, MIME/extension checks, upload checksums, rate limits and private no-store responses should be applied to import APIs. Logs and audit records must not include Firebase credentials or unnecessary account data. The design must preserve existing account deletion, session revocation and admin authorization behavior.

### Complete Al Ansar notification system audit — 18 December 2026

This is a read-only audit and implementation plan. No application code, production data, notification event, environment variable, scheduler state, deployment, APK or production index was changed for this audit.

#### Current architecture

The existing notification path is:

```text
authoritative backend transition
  → notification_events/{deterministic event id}
  → internal notification processor
  → recipient revalidation + notification_deliveries/{delivery id}
  → in-app notifications and/or FCM
  → mobile inbox or safe native destination
```

- `notification_events` is the durable queue. `notificationProcessor.js` claims due events, validates their source state, materializes per-recipient/per-device deliveries, and retries delivery independently of the originating workflow.
- `notifications` is the in-app inbox. Its document ID is the delivery id, preventing duplicate inbox records.
- `native_push_devices` stores installation-scoped FCM tokens, UID/role binding, language, city/calendar scope, public calendar opt-in, serial, auth time and a seven-day expiry. Token ownership is enforced through `native_push_token_bindings`.
- `notification_devices` is the older calendar-following registry used for in-app public-calendar recipient selection. Native FCM selection uses `native_push_devices` and its calendar fields.
- `NativePushProvider.jsx` registers Capacitor listeners, obtains/refreshes the FCM token, syncs the token after auth/profile/language/location readiness, detaches on logout/disable, and refreshes the inbox on foreground.
- FCM currently sends deliberately generic safe previews (`Al Ansar Weekly` / `A new notification is available.` or calendar equivalent). The actual bilingual title/body and destination are stored in the in-app notice. Native tap data routes to the inbox or calendar; it does not currently deep-link directly to a specific Q&A record.

#### Event coverage against requested requirements

| Requirement | Current event/trigger | Recipients and filtering | Destination/copy | Status |
|---|---|---|---|---|
| New question submitted | `qna.review`, created transactionally in `qna/user-submission` | Active Admin/Superadmin roles; account/session checks at delivery | Staff Q&A route; safe bilingual “New question” copy | Implemented |
| Question assigned | `qna.assignment`, created in workflow `assign` transition | Assigned active Ustaad; assignment and current-status fence rechecked | Assigned-question route; bilingual assigned/reassigned copy | Implemented |
| Answer submitted for review | `qna.review`, created in authoritative answer-submit transition | Active Admin/Superadmin roles; direct Superadmin publication intentionally skips review event | Staff Q&A route; bilingual review copy | Implemented |
| Answer returned for revision | `qna.assignment`, created in `request-revision` transition | Current assigned Ustaad; current assignment/status rechecked | Assigned-question route; bilingual revision copy | Implemented |
| Answer approved and published | `qna.answer-published`, created in the publish transaction | Original `userId` when identifiable; also current assigned Ustaad | Owner submission route and assignment route; bilingual published copy | Implemented, with extra assigned-Ustaad notice |
| Moon sighting published/confirmed | `hijri.sighting.announcement`, created with the authoritative sighting confirmation | Calendar followers, current account/session and city→calendar mapping; native devices require calendar/public opt-in | Calendar route; bilingual safe calendar copy | Implemented |
| DigiPaper published | No notification event from current DigiPaper publish/status writes | No subscriber audience or DigiPaper preference exists | None | Missing |
| Article published | No notification event from article status transition | No article subscriber audience or article preference exists | None | Missing |

Q&A event IDs are deterministic from the workflow operation, so retries/replays do not enqueue duplicates. Moon/occasion event IDs are deterministic by calendar/month/occasion. Processor delivery IDs are deterministic from event, recipient/device and channel. FCM invalid/unregistered tokens are scrubbed by `fcmNotificationAdapter`; expired devices are excluded and later cleaned by lifecycle/update paths.

#### Proposed recipient and trigger matrix

| Transition/event | Event type | Audience | Safe English/Kannada preview | Destination |
|---|---|---|---|---|
| Successful question transaction | `qna.review` | Active Admin + Superadmin | New question / ಹೊಸ ಪ್ರಶ್ನೆ; review-safe body with no question text | Staff Q&A/inbox |
| Successful assignment transaction | `qna.assignment` | The assigned active Ustaad only | Question assigned or assignment changed / ಪ್ರಶ್ನೆಯನ್ನು ವಹಿಸಲಾಗಿದೆ or ವಹಿಸಿದ ಪ್ರಶ್ನೆ ಬದಲಾಗಿದೆ | Assigned work/inbox |
| Successful answer submission | `qna.review` | Active Admin + Superadmin | Answer awaiting review / ಉತ್ತರ ಪರಿಶೀಲನೆಗೆ ಕಾಯುತ್ತಿದೆ | Staff Q&A/inbox |
| Successful revision request | `qna.assignment` | Current assigned Ustaad only | Revision requested / ತಿದ್ದುಪಡಿ ಕೋರಲಾಗಿದೆ | Assigned work/inbox |
| Successful publication transaction | `qna.answer-published` | Identifiable original submitter; optionally current assignee as existing behavior | Answer published / ಉತ್ತರ ಪ್ರಕಟವಾಗಿದೆ | Owner submission/inbox |
| Successful authoritative sighting confirmation | `hijri.sighting.announcement` | Eligible calendar subscribers and registered opted-in devices for that calendar | Moon sighting confirmed / ಚಂದ್ರದರ್ಶನ ದೃಢವಾಗಿದೆ | Calendar/inbox |
| Successful DigiPaper draft→published transition | New deterministic publication event, proposed `content.digipaper-published` | Users with active DigiPaper subscription and valid native devices; preference/session/expiry filters | New DigiPaper issue / ಹೊಸ ಡಿಜಿಪೇಪರ್ ಸಂಚಿಕೆ | DigiPaper route/inbox |
| Successful Article draft→published transition | New deterministic publication event, proposed `content.article-published` | Users with active Article subscription and valid native devices; preference/session/expiry filters | New article available / ಹೊಸ ಲೇಖನ ಲಭ್ಯವಿದೆ | Article route/inbox |

The public-content events should carry only stable content identifiers and publication metadata needed for safe routing. They must not include question text, answer text, private email/phone data, or unpublished content. FCM should use the registered device language for the event-specific safe title/body; the in-app record should retain both localized variants.

#### Missing functionality and risks

1. Article publication is backend-authoritative through `api/articles/update-status`, but it currently updates only the article document; it must enqueue a deterministic event only on a real `draft → published` transition and not on republish/unpublish/replay.
2. DigiPaper publication currently uses direct client Firestore writes in `DigiManage.jsx`/`DigiUpload.jsx`; this is not sufficient for an authoritative notification trigger. The status transition must move behind an authenticated backend endpoint or an equivalent server-owned transition before enqueueing a publication event.
3. No Article/DigiPaper subscription fields or audience registry exist. Existing user notification preferences cover Q&A, moon sightings, occasions and staff calendar only; the native device record has calendar-specific public opt-in, not content subscriptions.
4. `notificationMessage.js` and `notificationPresentation.js` already provide safe bilingual copy, but the FCM adapter ignores that event-specific content and sends generic previews. It should select `message.content[device.language]` while retaining the no-private-content rule.
5. Native push tap handling currently routes FCM to `/app/notifications` or `/app/calendar`. In-app notices retain more specific destinations. The implementation should either explicitly accept inbox-first as the push contract or add validated, allowlisted public/staff destinations to the FCM data envelope; arbitrary URLs must remain prohibited.
6. Error isolation is correct after event creation: processor/provider failures become retry/failed delivery states and do not roll back the completed Q&A transition. New publication transitions must preserve the same separation and use idempotent event IDs.
7. Role changes are revalidated through profile/session/Auth checks during recipient selection and delivery. Token registration also re-syncs when the authenticated profile role changes. Logout/disable detaches the installation; invalid FCM tokens are removed. These paths should be covered by the implementation tests.

#### Files expected to change during approved implementation

- Shared event/copy/routing: `src/lib/notificationEvents.js`, `src/lib/notificationMessage.js`, `src/lib/notificationPresentation.js`, `src/lib/notificationRecipients.js`, `src/lib/notificationPreferences.js`, `src/lib/notificationProcessor.js`, `src/lib/fcmNotificationAdapter.js`, and `src/lib/nativePushDevices.js` if the content audience requires a new registry query.
- Article transition: `src/app/api/articles/update-status/route.js` plus a shared publication-event helper; article admin UI only if the API response or subscription controls require it.
- DigiPaper transition: a new protected API route and `src/components/DigiManage.jsx`/`src/components/DigiUpload.jsx` to stop treating a direct client write as publication authority.
- Notification preferences/settings UI and account/profile preference persistence for Article and DigiPaper subscriptions.
- Native/web inbox routing only if the approved design chooses direct validated deep links instead of inbox-first FCM taps.
- Tests for event idempotency, transition boundaries, recipient eligibility, bilingual safe payloads, token cleanup, role/session revocation, foreground/background behavior and failure isolation.

#### Indexes and configuration assessment

No new index or production configuration change is justified by this audit. Existing relevant local definitions include:

- `native_push_devices`: `uid ASCENDING + expiresAt ASCENDING` and `calendarId ASCENDING + publicOptIn ASCENDING + expiresAt ASCENDING`.
- `notification_events`: status/type plus scheduled/next-attempt indexes.
- `notifications`: recipient/type/read/createdAt inbox indexes.
- `notification_devices` collection-group: `calendarId ASCENDING + calendarOptIn ASCENDING`.
- `users`: `role ASCENDING + status ASCENDING` for staff recipient selection.

After the Article/DigiPaper subscription schema and exact queries are approved, run an emulator/query-shape check and compare production indexes before proposing any narrowly scoped additions. Do not deploy the full local index file.

#### APK impact

The current Capacitor app loads the hosted `/app` origin. Backend event creation, recipient filtering, copy, processor and FCM payload changes do not require an APK rebuild. A rebuild would be required only for native plugin/configuration changes, packaged-origin changes, or a change to native permission/token lifecycle code. Any client-side web changes served from the existing hosted origin can be deployed independently, subject to approval.

#### Implementation progress

- **Phase 1 complete locally:** Q&A variants are preserved through the shared event message into the in-app bilingual content and device-language FCM preview. Question submission, assignment/reassignment, answer submission, revision request and publication remain private-content-free. Existing generic FCM fallback remains for event types without localized content.
- **Phase 2 complete locally:** `articles` and `digipaper` are independent optional preference categories. They default to `false` when absent, so existing users are not auto-subscribed; stored explicit values are preserved. Role-based Q&A remains essential for staff roles. Public-content recipient selection requires an active account, valid Auth/session state and the enabled category preference.
- **Phase 3 complete locally:** Article `draft → published` transitions now create deterministic `content.article-published` events transactionally. DigiPaper status changes now use the protected `/api/digipaper/status` endpoint, which creates deterministic `content.digipaper-published` events transactionally. Editing published content does not create a second event; unpublish/republish creates a new publication version. Historical published documents are not backfilled.
- **Phase 4 complete locally:** FCM data now carries a server-generated allowlisted destination when available. The hosted client validates it with `mobileReturnTo`; invalid/missing destinations fall back to the inbox/calendar behavior. In-app opening rechecks source publication, recipient preference and authorization before returning public-content destinations. The existing APK remains compatible because the hosted JavaScript continues to accept the original `kind`/`deliveryId` payload.
- **Phase 5 verification:** focused notification contract tests passed (`public-content-notification`, `qna-notification-events`, `hijri-notification-contract`, `notification-processor`); targeted ESLint passed with only the repository's existing ignored-JSX warnings; and `npm run build` passed, including the new `/api/digipaper/status` route. A physical-device run was not performed in this environment. No deployment, production write, Scheduler change, production index creation or APK rebuild has been performed.

### Deployment preflight and deployment — 18 December 2026

Before deployment, the complete pending Git diff was reviewed: all tracked and untracked changes are confined to the notification implementation, its protected publication endpoint, tests, and this work log. No unrelated pending change was identified. `git diff --check` reports trailing-whitespace warnings in existing CRLF-formatted changed lines; this is a hygiene item, not a functional deployment blocker.

Local verification remained green: the focused notification tests passed, targeted ESLint reported no errors, and `npm run build` completed successfully. The APK was not rebuilt.

Pre-deployment confirmations:

- The deployment owner manually verified all five required notification environment variables in Vercel Production.
- Cloud Scheduler job `alansar-notification-processor` is enabled, runs every minute, targets the production notification endpoint, and reports successful execution. `firebase.json` does not define this external Scheduler job; that is expected.
- The required `native_push_devices(uid ASCENDING, expiresAt ASCENDING)` production index was created without changing the remaining index catalog. Physical-device push delivery was previously confirmed.
- The current deployment does not modify production data, environment variables, Scheduler configuration or Firestore indexes.

Physical-device verification checklist (run only after deployment approval and the production preflight blockers are cleared):

1. Prepare fresh test identities for an Admin, Superadmin, Ustaad, identifiable question submitter and ordinary subscriber. Install the currently approved APK, authenticate each required role, enable Android notification permission, and confirm the hosted app has the push preference enabled where applicable.
2. Verify registration after login and after app relaunch: one active device record per installation, correct UID/language/role metadata, non-expired token, no duplicate registration, and cleanup/detachment after logout, account disablement or invalid-token response.
3. Configure one English device and one Kannada device for each role needed below. Confirm Q&A role notifications remain essential and that Article, DigiPaper and Moon Sighting preferences are independently controlled. Existing users must remain unsubscribed from newly introduced Article/DigiPaper categories until explicitly enabled.
4. Submit a fresh question. Confirm only Admin and Superadmin receive it, the submitter and Ustaad do not, English/Kannada title/body match the recipient preference, the preview contains no private question text, the inbox entry is created once, and the destination opens the authorized question workflow.
5. Assign the question to a Ustaad. Confirm only the current assigned Ustaad receives the assignment notification; a previously assigned Ustaad does not. Verify localized copy, safe preview, direct authorized destination and one logical delivery.
6. Submit an answer for review. Confirm Admin and Superadmin receive the review notification, the Ustaad does not receive a duplicate review notification, localized copy identifies answer submission, and the destination opens the authorized review workflow.
7. Return the answer for revision. Confirm only the assigned Ustaad receives the revision request, reassignment boundaries are respected, localized copy distinguishes revision from assignment, and the destination is authorized.
8. Approve and publish the answer. Confirm the original identifiable submitter receives the publication notification. Confirm anonymous/unidentifiable submissions do not receive an incorrectly addressed push, the preview exposes no private answer content, and the destination opens the published/authorized content or the inbox fallback.
9. Publish a Moon Sighting item. Confirm only eligible users with the existing calendar subscription receive it; non-eligible users do not. Confirm English/Kannada copy, calendar destination, foreground notification, background notification, cold-start handling and inbox projection.
10. Publish a DigiPaper item. With the preference off, confirm no notification. Enable it for a test user and publish a new item; confirm one notification, safe localized copy and the authorized DigiPaper destination. Edit the already published item and confirm no second notification. Unpublish and republish it and confirm exactly one new publication event.
11. Publish an Article item with the same preference-off/on test. Confirm no historical content is backfilled, one event is created only on a real draft-to-published transition, edits while published do not duplicate, republish creates a new version event, and the validated article destination opens or falls back to the inbox.
12. Repeat representative events with the app foregrounded, backgrounded and cold-started. Confirm the correct presentation path, no duplicate foreground/background display, safe payloads, and working deep links on the currently installed APK.
13. Exercise invalid and unauthorized destinations by removing/unpublishing the target or changing the recipient role/preference before tapping. Confirm the client rechecks authorization and falls back to the notification inbox rather than opening stale or private content.
14. Retry each authoritative workflow submission and force a processor retry where safely available. Confirm business transitions remain successful when delivery fails, event/delivery idempotency prevents duplicate inbox entries or pushes, and invalid FCM tokens are cleaned up.
15. Review recipient, inbox, delivery and event records after the run. Confirm role changes and preference changes take effect for subsequent events, no historical published content generated an event, and no private question/answer content appears in notification title, body or FCM data.

The notification system remains short of full completion until the complete checklist passes on a physical device and the results are recorded here; prior push-delivery confirmation covers delivery only, not every event, preference and deep-link case.

Deployment result: production deployment `dpl_7M5CbXkXBGvYiE2pCsWfpw8XFKax` completed with Vercel state `READY` and target `production`. It was aliased to `https://www.alansarweekly.com`. No environment variables, Scheduler settings, Firestore indexes or production data were changed, and the APK was not rebuilt. A local HTTP smoke request could not resolve the production hostname in this environment; this is an environment DNS limitation, not a reported Vercel deployment failure.

First physical-device test — push registration and cold-start delivery:

1. On the already-installed approved Android APK, authenticate as the test Superadmin and ensure Android notification permission and the in-app push preference are enabled.
2. Force-stop and relaunch the app while authenticated. Confirm the app reaches the authenticated home screen without a registration error.
3. Confirm the installation remains registered once with the correct UID, language and non-expired FCM token; do not create or edit production records manually.
4. From the website, submit one fresh test question through the authoritative workflow.
5. Leave the APK backgrounded, wait for the enabled one-minute processor job to execute, and confirm exactly one safe push reaches the Superadmin. Confirm the English/Kannada title/body follows the device language and contains no private question or answer content.
6. Tap the notification. Confirm it opens the authorized Q&A workflow destination; if the destination is unavailable, confirm fallback to the notification inbox.
7. Verify the same event produces one inbox item and no duplicate push after app relaunch or processor retry.

This first physical-device test was not executed in this environment because no connected Android device/ADB target was available. Prior physical-device FCM delivery was confirmed before this deployment; the full post-deployment event, localization, preference, deep-link and duplicate-prevention checklist remains outstanding. The notification system is not fully complete until that testing passes and is recorded here.

Implementation verification must remain staging-first for any further testing and must not change production flags, modify production data, alter Scheduler or index configuration, or rebuild the APK without explicit approval.

### Native push delivery index investigation — 18 December 2026 (historical)

This investigation record predates the subsequent authorized production index creation and successful FCM delivery verification. The deployment preflight above is the current status; the historical permission error below is retained for audit traceability and is not a current claim that the index is absent.

The FCM delivery failure was traced without running the notification processor or changing notification data. For an authenticated Q&A event, `src/lib/notificationProcessor.js` calls `pushDeviceCandidates()` while materializing FCM deliveries. The exact Firestore query is:

```js
db.collection("native_push_devices")
  .where("uid", "in", uids.slice(index * 30, index * 30 + 30))
  .where("expiresAt", ">", clock())
  .limit(101)
  .get()
```

Required collection-scope composite index:

```text
Collection ID: native_push_devices
Fields: uid ASCENDING, expiresAt ASCENDING
```

The public-calendar alternative already has a separate local definition with `calendarId ASCENDING`, `publicOptIn ASCENDING`, `expiresAt ASCENDING`; it is not the query shape that failed for the fresh authenticated question. The exact `uid`/`expiresAt` definition is already present in `firestore.indexes.json`, so no local index-file edit was required.

The production Firestore index catalog for project `alansarweekly-a8d84` was read before creation. No `native_push_devices` composite indexes were present; the target definition was therefore confirmed missing. An individual create request for only this definition was submitted to the Firestore Index API and rejected with HTTP 403 `PERMISSION_DENIED: The caller does not have permission`. No index, document, rule, environment variable, scheduler state or application deployment was changed. Because creation was rejected, no new production index reached `READY`.

Required operator correction: in [Firebase Console → Firestore Indexes](https://console.firebase.google.com/project/alansarweekly-a8d84/firestore/indexes), create one composite index with collection ID `native_push_devices`, scope `Collection`, and fields `uid ASCENDING`, `expiresAt ASCENDING`; wait for its state to become `Enabled`/`READY`. The CLI session currently reports expired credentials (`firebase login --reauth`); the creating identity also needs `datastore.indexes.create` in addition to index list/get access. Do not deploy the complete local index configuration.

### 4A.8 Reads, costs and indexes

The default application read path should be a server endpoint that reads the current pointer and a published release in bounded pages/chunks, or serves a prevalidated response. Category lists should use the release item data and local state rather than querying Firestore on every reader open. Draft management queries are separate from public snapshot reads.

Expected Firestore cost controls:

- one small current-pointer read for a version check;
- bounded release metadata/item reads only when the local release is stale or absent;
- no per-entry read when opening an already synchronized local entry;
- no realtime listeners for devotional content in the first implementation;
- paginated admin lists, with server-side category/status/search filters where supported;
- batch writes for revisions/import rows/release items within Firestore operation limits, with chunking for larger imports;
- avoid storing the complete library in a single document and avoid unbounded `get()` calls in public routes.

The initial index proposal, subject to emulator/query verification, is:

- `devotionals`: `status ASC, categoryId ASC, displayOrder ASC, contentId ASC` for published/admin category ordering;
- `devotionals`: `status ASC, updatedAt DESC` for admin recent changes;
- `devotionals`: `status ASC, categoryId ASC, updatedAt DESC` for filtered administration;
- `devotional_imports`: `createdBy ASC, createdAt DESC` if uploader history is exposed;
- `devotional_imports/{importId}/rows`: `validationStatus ASC, rowNumber ASC` if row pagination is needed;
- `devotional_audit`: `targetContentId ASC, createdAt DESC` and `createdAt DESC` for history screens;
- `devotional_publication_releases`: `state ASC, createdAt DESC` for release management.

Exact composite indexes should be added only after the implementation query shapes are fixed and emulator tests demonstrate they are required. Single-field indexes should be disabled for large unqueried text fields such as `textArabic`, `headingEn`, `headingKn`, `sourceReference` and full revision payload fields where Firestore index exemptions are appropriate. Local heading search belongs to the downloaded snapshot; Firestore full-text search is not proposed.

### 4A.9 Proposed implementation stages after approval

1. Confirm category Kannada labels, content-manager roles and ordering-conflict policy.
2. Add shared schema/validation constants and emulator fixtures without touching production data.
3. Add server-only CRUD and audit helpers, with draft-only creation/edit tests.
4. Add the administration list/editor and explicit draft/publish/unpublish workflow.
5. Add Excel upload sessions, row validation, preview, duplicate decisions and draft confirmation.
6. Add immutable revisions and publication release generation with atomic current-pointer activation.
7. Add the published snapshot API contract and security/query/index tests.
8. Connect the eventual local synchronization implementation only after the offline platform decision is accepted; do not couple this database work to IndexedDB, SQLite or a native shell.

No stage above is authorized by this record. Implementation begins only after project-owner approval.

### 4A.10 Unresolved decisions

- Whether the current `admin` role is sufficient or a separate `content_manager` role is required.
- Final Kannada category labels and whether category metadata is editable after initialization.
- Whether duplicate display orders are blocking errors or review warnings, and the tie-break rule if allowed.
- Whether “remove” means `unpublished`, `archived` or a separately recoverable soft-delete state in the admin UI.
- Whether a single release contains all categories or release generation can be scoped by content version.
- Public snapshot transport shape, chunk size and cache headers.
- Whether admin search needs an external indexing service later; no such dependency is proposed now.
- Final retention period for import files, row data, revisions and audit events.
- Whether content managers may publish directly or publication requires a second reviewer.

### 4A.11 Stage 4A acceptance criteria

- [ ] The proposed schema preserves all locked devotional fields and stable IDs.
- [ ] Category IDs and relationships match the completed definitions without including Quran.
- [ ] Arabic text preservation and no-AI/no-automatic-translation boundaries are explicit.
- [ ] Draft, published, unpublished and archival behavior is defined.
- [ ] Excel imports remain panel-only, partial, previewed, validated and draft-first.
- [ ] Duplicate handling cannot silently overwrite existing religious content.
- [ ] Revisions, audit metadata and publication releases are reconstructable.
- [ ] A complete published snapshot can be version-checked and generated without coupling to mobile storage.
- [ ] Administration authorization reuses existing active-session role checks.
- [ ] Firestore client access remains denied unless a separately approved public-read rule is designed.
- [ ] Cost controls and required indexes are documented and testable.
- [ ] Proposed paths and implementation stages are reviewed by the project owner.

### Stage 4A status

Architecture planning recorded. No database implementation, Firestore data change, security-rule change, application-source change, dependency installation, production configuration change, commit, push or deployment was performed. Awaiting project-owner approval.

## SC-002 Stage 4C — Devotional database models and validation

Stage 4C implements the approved shared model and validation layer only. It does not implement Firestore CRUD, publication release generation, administration pages, Excel import processing, mobile synchronization, security-rule deployment or indexes.

### 4C.1 Approved architectural corrections

- `contentRevision` and `publishedRevision` are explicit revision-document references, not a single mutable publication version. `contentRevision` identifies the current editable revision; `publishedRevision` is either `null` or the explicitly approved revision currently represented in published releases.
- Editing an already published entry may change `contentRevision` while retaining the previous `publishedRevision`. This makes unapproved edits detectable through `contentRevision !== publishedRevision` without a redundant dirty flag. Editing does not implicitly approve or publish the new revision.
- Publishing a new revision must later set `publishedRevision` to the explicitly approved revision before a release can include it.
- Content IDs are server-generated as `dv_` plus a canonical `crypto.randomUUID()` value and never depend on mutable content fields.
- Duplicate category-local display orders are warnings, not validation errors. Deterministic ordering uses category definition order, `displayOrder`, then `contentId`.
- Stored Arabic text is never normalized. Duplicate fingerprints use a separate derived value that may collapse whitespace and apply NFC normalization; the source `textArabic` value remains byte-for-byte unchanged.
- The initial model stores Arabic content in one `textArabic` string. A conservative 900,000 UTF-8-byte document budget is enforced to remain below Firestore's approximately 1 MiB document limit with room for metadata. Chunked storage is not implemented unless real content requires it.
- Lifecycle transitions require explicit publication approval. An edit from `published` to `published` is allowed while retaining the prior `publishedRevision`; a later publication operation must approve the new editable revision.

### 4C.2 Implemented paths

Implemented:

- `src/lib/devotionalValidation.js` — shared schema constants, supported statuses, content/revision ID generation and validation, revision-reference validation, unpublished-change derivation, lifecycle transition validation, conservative UTF-8 document-size validation, duplicate fingerprints and deterministic ordering.
- `tests/devotional-validation.test.mjs` — focused Stage 4C tests.

Reused without duplication:

- `src/lib/devotionalCategories.js` — authoritative eleven category IDs and provisional Kannada labels.
- `src/lib/devotionalWorkbook.js` — existing ExcelJS workbook contract; no importer was added.
- `tests/devotional-workbook.test.mjs` — existing workbook regression coverage.

### 4C.3 Implemented model contract

The shared validator recognizes the following editable document fields:

```js
{
  contentId: "dv_018f1a2b-3c4d-5e6f-8a9b-0c1d2e3f4a5b",
  schemaVersion: 1,
  categoryId: "jalsa",
  headingEn: "Opening Jalsa Dua",
  headingKn: "ಆರಂಭಿಕ ಜಲ್ಸಾ ದುಆ",
  textArabic: "اللَّهُمَّ\\nرَبِّ اغْفِرْ لِي",
  sourceReference: "Approved manuscript",
  displayOrder: 12,
  status: "draft",
  contentRevision: "rev_018f1a2b-3c4d-5e6f-8a9b-0c1d2e3f4a5b",
  publishedRevision: null,
  sourceFingerprint: "sha256:...",
  createdAt: Timestamp,
  createdBy: "firebase-uid",
  updatedAt: Timestamp,
  updatedBy: "firebase-uid",
  publishedAt: null,
  publishedBy: null,
  unpublishedAt: null,
  unpublishedBy: null,
  lastImportId: null
}
```

`contentRevision` and `publishedRevision` use the `rev_<canonical UUID>` format. The Stage 4C validator checks the reference format and relationship rules but does not query Firestore to confirm that the referenced revision document exists; that belongs to a future server transaction.

### 4C.4 Validation behavior

Implemented validation covers:

- all eleven category IDs from `DEVOTIONAL_CATEGORY_IDS`;
- invalid category rejection;
- required non-empty English and Kannada headings;
- exact non-empty Arabic content, including Unicode, diacritics, whitespace and multiline values;
- invalid or non-positive display orders;
- valid `dv_` content ID format;
- valid `rev_` revision reference format;
- draft/published/unpublished/archived revision-reference relationships;
- explicit publication approval requirements;
- invalid lifecycle transitions;
- deterministic category/order/content ID sorting;
- deterministic duplicate fingerprints;
- conservative UTF-8 document-size boundaries.

The validator returns errors and warnings separately. Duplicate display-order warnings are intentionally not produced by a single-entry validator because they require a category collection; the ordering helper provides the deterministic tie-break behavior for the future list/release validator.

### 4C.5 Verification

Passed:

- `node --test tests/devotional-validation.test.mjs tests/devotional-workbook.test.mjs`
- `npx eslint src/lib/devotionalValidation.js tests/devotional-validation.test.mjs tests/devotional-workbook.test.mjs`
- `git diff --check`

The focused test suite covers all eleven categories, invalid categories, bilingual headings, exact Arabic preservation, empty content, invalid ordering, stable ID formats, fingerprint determinism, ordering, byte limits, lifecycle transitions, editable/published revision separation and invalid revision references.

### 4C.6 Limitations and remaining work

- Revision-reference validation is structural only; Firestore existence and optimistic concurrency checks require the later server implementation.
- No Firestore reads or writes were performed.
- No CRUD routes, revision persistence, audit writes, release generation, current-pointer activation or rollback were implemented.
- No Excel parser/import session, duplicate review UI or explicit target-content update flow was implemented.
- No administration interface was added.
- No Firestore rules or indexes were modified or deployed.
- No chunked text storage was implemented; entries exceeding the 900,000-byte conservative budget are rejected until actual content justifies an approved chunking design.
- No mobile synchronization or offline storage decision was made.

### Stage 4C status

Shared devotional models and validation are implemented and verified. Awaiting project-owner review before Stage 4D/server persistence work. No production Firebase data, security rules, indexes, application administration workflow, import processing, offline POC, dependency installation, commit, push or deployment was changed.

## SC-002 Stage 4D.1 — Devotional database operations and revision history

Stage 4D.1 implements server-side Firestore operations for category initialization, draft creation, entry retrieval, filtered pagination, content editing and revision-history retrieval. It does not implement publication release generation, public snapshot APIs, administration interfaces, Excel import processing or mobile synchronization.

### 4D.1.1 Affected files

Implemented:

- `src/lib/devotionalDatabase.js` — server-only Admin SDK operations and database error types.
- `tests/devotional-database.test.mjs` — isolated Firestore emulator coverage for Stage 4D.1.
- `docs/REMAINING_WORK.md` — this record.

Reused without modification:

- `src/lib/firebaseAdmin.js` — existing Admin SDK application and Firestore instance.
- `src/lib/authorization.js` and `src/lib/roles.js` — existing active-session and admin-role infrastructure; route handlers must authorize before calling these helpers.
- `src/lib/devotionalValidation.js` — all content, ID, revision-reference, lifecycle, fingerprint, ordering and size validation.
- `src/lib/devotionalCategories.js` — authoritative eleven category definitions and provisional Kannada labels.
- Existing `workflow_audit` conventions — the devotional audit shape follows the established actor/event/details/timestamp pattern but uses the separate `devotional_audit` collection.

### 4D.1.2 Implemented Firestore structures

Category documents:

```text
devotional_categories/{categoryId}
```

Missing category documents are created idempotently with:

```js
{
  categoryId: "jalsa",
  labelEn: "Jalsa",
  labelKn: "ಜಲ್ಸಾ",
  displayOrder: 9,
  active: true,
  schemaVersion: 1,
  createdAt: FieldValue.serverTimestamp(),
  updatedAt: FieldValue.serverTimestamp()
}
```

Existing category documents are not updated during repeated initialization. No duplicate category IDs are created. The eleven approved IDs are the only initialization targets; Quran is excluded.

Editable entry documents:

```text
devotionals/{contentId}
```

Creation writes the Stage 4C model with `status: "draft"`, a server-generated `dv_<UUID>` ID, a server-generated `rev_<UUID>` `contentRevision`, `publishedRevision: null`, a derived `sourceFingerprint`, actor UID/role and server timestamps. Arabic text is copied exactly from the input.

Revision documents:

```text
devotionals/{contentId}/revisions/{revisionId}
```

Each revision stores the complete content snapshot, status, `contentRevision`, `publishedRevision`, fingerprint, action, actor UID/role, optional import ID and a server timestamp. Revision records are created, never updated by these operations.

Audit documents:

```text
devotional_audit/{eventId}
```

Each successful creation/edit records `actorUid`, `actorRole`, event name, target content ID, revision ID, structured details and a server timestamp. Actor data comes only from the authorized server-side actor argument; content input cannot override it.

### 4D.1.3 Implemented operations

`initializeDevotionalCategories(db)`:

- Reads all eleven known category references in a transaction.
- Creates only missing documents.
- Preserves existing labels, including later client-confirmed Kannada labels, and any existing fields.

`createDevotionalDraft(db, input, actor)`:

- Requires an `admin` or `superadmin` actor object.
- Generates a permanent content ID and initial revision ID.
- Validates content using `validateDevotionalEntry`.
- Creates the draft, immutable initial revision and audit event atomically.
- Never accepts a requested published status.

`getDevotionalEntry(db, contentId)`:

- Validates the permanent ID format.
- Returns one server-read entry or a not-found error.

`listDevotionalEntries(db, options)`:

- Supports `categoryId`, `status`, `pageSize` and a deterministic cursor.
- Orders by `categoryId`, `displayOrder` and `contentId`.
- Returns `entries` and a `nextCursor`.
- Limits pages to 1–100 entries.

`updateDevotionalEntry(db, contentId, changes, options)`:

- Allows only category, bilingual headings, exact Arabic text, source reference and display order changes.
- Requires an expected `contentRevision`.
- Preserves the permanent content ID.
- Preserves `publishedRevision` when editing published content.
- Never accepts direct status, revision, timestamp, actor or ID changes.
- Creates no revision or audit event when editable content is unchanged.
- Creates a new immutable revision and audit event for a successful content edit.

`listDevotionalRevisions(db, contentId, options)`:

- Returns immutable revision history ordered newest first.
- Supports bounded pagination and revision cursors.
- Remains a server-side helper; no public route exposes it in this stage.

### 4D.1.4 Transaction and concurrency behavior

Creation uses one Firestore transaction containing three creates: the entry, its initial revision and its audit event. An error aborts the transaction and leaves no partial documents.

Editing reads the entry inside the transaction and compares its stored `contentRevision` with the caller's expected revision. A mismatch raises `STALE_REVISION` with HTTP-oriented status 409. If two edits use the same expected revision, Firestore transaction retry/concurrency behavior permits one winner; the other observes the new revision and fails as stale.

For a published entry, editing changes only the editable content, `contentRevision`, fingerprint and update metadata. The previous `publishedRevision` remains unchanged. Consequently, the entry can have unapproved edits without implicitly changing its approved published content. Publication release generation must later select and explicitly approve a revision; that work is not part of Stage 4D.1.

The operations do not implement permanent deletion. Entries remain recoverable through later lifecycle/release operations.

### 4D.1.5 Security boundaries

- The module imports the existing Admin SDK and is intended for server routes only.
- No direct client-side Firestore access was added.
- Future route handlers must call `authorizeRequest`/`withRequiredRole` before invoking the operations.
- The helper rejects missing or non-admin actors, but trusted actor identity must still be obtained from the verified authorization result rather than request body fields.
- Drafts, revisions and audit events are not exposed through public APIs.
- No Firestore rule or index was changed or deployed.
- No production Firebase project was used.

### 4D.1.6 Required future indexes

The current implementation uses these query shapes and will require emulator/query verification before index deployment:

- `devotionals`: `status ASC, categoryId ASC, displayOrder ASC, contentId ASC` for status-filtered deterministic listing.
- `devotionals`: `categoryId ASC, displayOrder ASC, contentId ASC` for category-filtered deterministic listing if Firestore requires a separate equality-query composite.
- `devotionals/{contentId}/revisions`: `createdAt DESC, revisionId DESC` for revision history pagination.
- `devotional_audit`: `targetContentId ASC, createdAt DESC` for future entry audit history.

No index deployment was performed in Stage 4D.1. The current test emulator accepted the implemented queries.

## SC-002 Stage 4D.3 — Published devotional manifest and snapshot APIs

Stage 4D.3 is implemented. It adds a server-mediated, read-only public layer over activated immutable publication releases. It does not change Firestore rules, the offline POC, administration UI, import processing or mobile storage.

### 4D.3.1 Affected files

- `src/lib/devotionalReads.js` — reusable manifest and snapshot readers. Public responses are allowlisted and read release metadata/items only; editable `devotionals`, revisions, imports, audits, actors and operation records are never used to construct responses.
- `src/app/api/devotionals/manifest/route.js` — `GET /api/devotionals/manifest`.
- `src/app/api/devotionals/snapshot/route.js` — `GET /api/devotionals/snapshot`, with `releaseId` or numeric `version` selection.
- `tests/devotional-reads.test.mjs` — isolated emulator coverage for manifest/snapshot behavior.
- `docs/REMAINING_WORK.md` — this record.

### 4D.3.2 Public contracts

An active manifest is lightweight and does not read release items:

```json
{
  "schemaVersion": 1,
  "activeRelease": true,
  "release": {
    "releaseId": "release_<uuid>",
    "releaseNumber": 3,
    "schemaVersion": 1,
    "publishedAt": "2026-12-14T10:00:00.000Z",
    "contentCount": 42,
    "categoryCounts": { "adkar": 4, "dua": 8 },
    "contentDigest": "sha256:<hex>"
  },
  "snapshot": { "path": "/api/devotionals/snapshot", "releaseIdParam": "releaseId", "versionParam": "version" }
}
```

With no active pointer, the response remains structured: `activeRelease: false`, `release: null`, and the same snapshot information. A snapshot contains the public release metadata, approved category metadata, and deterministically ordered entries with `contentId`, `approvedRevision`, category/order fields, English/Kannada headings, exact `textArabic`, and optional `sourceReference`. No internal metadata is present.

Errors use `{ "error": { "code": "...", "message": "..." } }`. Invalid IDs/versions return 400; unavailable or absent releases return 404; inconsistent release data returns 409; unexpected public-read failures return a generic 503. Explicit requests never fall back to another release.

### 4D.3.3 Eligibility and consistency

The current pointer is the sole source for the active manifest and default snapshot. The pointer's release must be a successfully activated `active` release. An explicitly selected release may be `active` or `superseded`, provided it has publication metadata; this keeps an already-issued manifest usable after a newer activation. `building`, `built`, `failed` and other unactivated states are rejected. Version lookup is exact and does not substitute the current release.

The snapshot reads only the selected release document and its immutable `items` subcollection. It validates item count, category counts, category metadata shape, deterministic ordering and `devotionalReleaseDigest(items, categories)` before returning. This ensures activation cannot mix versions: one release ID is selected for all reads, and old activated releases remain addressable after pointer movement. Arabic text is copied without normalization.

### 4D.3.4 Cache behavior and costs

Manifest responses use `Cache-Control: public, max-age=0, must-revalidate` and a release-number/digest ETag, with 304 support. Snapshots use a version-specific ETag and `public, max-age=31536000, immutable`, with 304 support. Rollback is a new monotonically numbered release, so clients detect it as a newer version even when its content matches an older release. No external cache or persistent-process assumption is made.

Manifest cold-start cost is one current-pointer read plus one release-metadata read and no item reads. A snapshot cold start is one release read plus one collection read of all immutable items; response size grows with Arabic text, headings and source references, so transport chunking remains deferred until actual platform limits justify it. Firestore reads are not avoided through an unsafe process-local cache.

### 4D.3.5 Verification and acceptance coverage

The focused Stage 4D.3 suite passed 5/5 tests in isolated demo project `demo-stage4d3`: active manifest, absent manifest, manifest item-read isolation, snapshot retrieval with exact Arabic and allowlisting, explicit old-release selection after newer activation, and built/unavailable/invalid release exclusion. The implementation also validates item count, category counts, approved revision references, category metadata and the reused release digest; the HTTP verification exercised digest/count-bearing manifest and snapshot responses.

The existing publication/validation/workbook regression run passed 26 tests and skipped 9 database tests because those tests select their own `demo-stage4d1` project while that emulator was not available during the combined run. Stage 4D.1's recorded isolated verification remains 23/23 database tests passed under `demo-stage4d1` (documented above). A subsequent bounded attempt to restart that emulator failed in firebase-tools before test execution, with no test assertion failure. No production Firebase was accessed.

Actual local production-server HTTP checks passed: active manifest and snapshot returned 200; manifest returned `public, max-age=0, must-revalidate`; snapshot returned `public, max-age=31536000, immutable`; both returned version/digest ETags and returned 304 for matching `If-None-Match`; invalid snapshot IDs returned structured 400 JSON; absent/unavailable manifest returned generic structured 503 JSON. The active manifest release ID, number, count and digest matched the snapshot, and the snapshot preserved Arabic content and deterministic entries.

Acceptance criteria coverage: (1) current-pointer-only active resolution — covered by helper and manifest/read tests; (2) immutable release-only reads — covered; (3) no drafts/unapproved revisions — covered through release construction and approved-item tests; (4) failed/incomplete/unactivated exclusion — covered; (5) exact Arabic — covered; (6) deterministic ordering — covered; (7) reused digest — covered; (8) lightweight no-item manifest — covered; (9) structured no-release response — covered; (10) exact release ID/version selection — covered; (11) old manifest remains usable — covered; (12) public allowlist — covered; (13) counts/digest validation — implemented and exercised by live response; (14) empty library — covered by publication regression; (15) rollback forward versioning — covered by publication regression; (16) versioned cache identifiers — covered; (17) ETag/304 — covered live; (18) server-mediated/default-deny security boundary — covered by route/helper design; (19) no mixed-version substitution — covered by exact release reads and selection; (20) bounded Firestore cost/no external cache/chunking — documented and implemented.

Production build verification passed with `npm run build`; both routes compiled as dynamic Node.js handlers. Targeted ESLint passed for all Stage 4D.3 source and tests. `git diff --check` passed after restoring emulator log artifacts.

Run the Stage 4D suites with an isolated loopback emulator project (never production Firebase):

```text
FIRESTORE_EMULATOR_HOST=127.0.0.1:<port> GCLOUD_PROJECT=demo-stage4d3 \
  node --test tests/devotional-reads.test.mjs tests/devotional-publication.test.mjs \
  tests/devotional-database.test.mjs tests/devotional-validation.test.mjs tests/devotional-workbook.test.mjs
npx eslint src/lib/devotionalReads.js src/app/api/devotionals/manifest/route.js \
  src/app/api/devotionals/snapshot/route.js tests/devotional-reads.test.mjs
git diff --check
```

Known limitations: deployed-platform response-size and multi-instance propagation measurement remain; category metadata is bounded to the eleven approved categories; no chunking or external cache is implemented. The route-level HTTP checks were run against the local production server, not a deployment. Future mobile synchronization must persist and validate the manifest release number/digest, download an exact release, verify its digest before activation, retain the last known-good snapshot, and handle rollback as a forward version. Stage 4E remains for the approved next-stage work. The website administration panel must eventually expose pending publication recovery and the superadmin post-rollback rebase workflow.

### 4D.1.7 Verification

The isolated Firestore emulator ran under demo project `demo-stage4d1` at `127.0.0.1:8080`. The test suite passed all 23 tests:

- category initialization and repeated initialization;
- valid draft creation;
- invalid-content rejection before writes;
- stable ID preservation;
- exact Arabic Unicode, whitespace and multiline round trip;
- entry retrieval;
- category/status filtering;
- deterministic pagination;
- content editing;
- immutable revision history;
- audit creation;
- stale revision conflict rejection;
- concurrent edit handling with one winner;
- preservation of approved `publishedRevision`;
- atomic transaction-failure rollback;
- unchanged-content handling;
- all Stage 4C validation tests;
- existing devotional workbook regression tests.

Passed commands:

```text
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 GCLOUD_PROJECT=demo-stage4d1 \
  node --test tests/devotional-database.test.mjs \
  tests/devotional-validation.test.mjs tests/devotional-workbook.test.mjs

npx eslint src/lib/devotionalDatabase.js tests/devotional-database.test.mjs \
  src/lib/devotionalValidation.js tests/devotional-validation.test.mjs \
  tests/devotional-workbook.test.mjs

git diff --check
```

The sandbox initially denied emulator loopback listeners; the emulator was run with elevated execution against the isolated demo project only. Its process was stopped after testing. The pre-existing `firestore-debug.log` was restored after emulator execution.

### 4D.1.8 Known limitations and remaining Stage 4D work

- Firestore revision-reference existence is structurally validated but is not yet checked against a referenced revision document during a future release approval transaction.
- Category initialization has no separate audit event because it only fills missing canonical metadata; future administrative category changes require explicit design.
- The list query requires the future composite indexes documented above when deployed to Firestore.
- No status transition endpoint exists yet; publication approval is intentionally deferred.
- No publication release, atomic current-pointer activation or rollback exists yet.
- No public snapshot API exists yet.
- No administration pages or authenticated routes exist yet.
- No Excel import, duplicate review or explicit content-ID update mapping exists yet.
- No mobile synchronization or local-storage implementation exists yet.

Remaining Stage 4D work is publication release generation and snapshot preparation, followed separately by the website administration and Excel import workstreams. Mobile synchronization remains dependent on the later offline architecture decision.

### Stage 4D.1 status

Server-side devotional database operations and revision history are implemented and verified in the isolated Firestore emulator. No production Firebase data, security rules, indexes, administration interface, publication release, import processing, offline POC, dependency installation, commit, push or deployment was changed.

## SC-002 Stage 4D.2 — Devotional publication lifecycle and immutable releases

Stage 4D.2 implements server-only publication lifecycle operations and complete immutable library release generation. It does not implement public snapshot APIs, website administration interfaces, Excel import processing or mobile synchronization.

### 4D.2.1 Affected files

Implemented:

- `src/lib/devotionalPublication.js` — publication lifecycle, release generation, activation, idempotency and superadmin rollback operations.
- `tests/devotional-publication.test.mjs` — isolated Firestore emulator coverage for publication and rollback behavior.
- `docs/REMAINING_WORK.md` — this record.

Reused without modification:

- `src/lib/devotionalValidation.js` — lifecycle, revision-reference, content, ordering and digest-input validation.
- `src/lib/devotionalDatabase.js` — Admin SDK database paths, actor/error conventions and server-only collection constants.
- `src/lib/devotionalCategories.js` — eleven stable category IDs and provisional Kannada labels.
- `src/lib/firebaseAdmin.js`, `src/lib/roles.js` and existing authorization conventions — server Admin SDK and `admin`/`superadmin` boundaries.

### 4D.2.2 Revision approval semantics

An editable entry has two separate references:

- `contentRevision` — the current editable revision.
- `publishedRevision` — the explicitly approved revision eligible for future releases.

Publishing a draft approves its current `contentRevision` by assigning that revision to `publishedRevision`. Publishing an edited published entry requires the caller to provide the current expected `contentRevision`; the operation explicitly moves `publishedRevision` to that selected revision. Editing alone never changes `publishedRevision`.

An entry can therefore have an unapproved edit while remaining publicly represented by its earlier approved revision:

```js
{
  status: "published",
  contentRevision: "rev_new-edit",
  publishedRevision: "rev_previous-approved"
}
```

Release generation reads the revision document referenced by `publishedRevision`; it never uses the latest editable fields from `devotionals/{contentId}`. A successful approval changes the server catalog `approvalEpoch`, but does not make the content publicly available until a release containing that revision is activated.

Lifecycle operations implemented:

- `publishDevotionalRevision(db, contentId, { actor, expectedContentRevision })` — draft, unpublished or edited published content approval.
- `unpublishDevotionalEntry(db, contentId, { actor, expectedContentRevision })` — removes the entry from future releases while retaining its approved revision/history.
- `archiveDevotionalEntry(db, contentId, { actor, expectedContentRevision })` — recoverable archive state; no deletion.
- `restoreArchivedDevotionalEntry(db, contentId, { actor, expectedContentRevision })` — restores to draft and clears `publishedRevision`.

Lifecycle changes create audit events and update the approval epoch. They do not create a duplicate content revision when the Arabic/content payload is unchanged. Repeated requests with the same current reference and already-achieved state return an unchanged result. Stale expected references produce a 409-style `STALE_REVISION` error.

### 4D.2.3 Release documents and catalog state

Release metadata:

```text
devotional_publication_releases/{releaseId}
```

Example:

```js
{
  releaseId: "release_018f1a2b-3c4d-5e6f-8a9b-0c1d2e3f4a5b",
  releaseNumber: 4,
  schemaVersion: 1,
  state: "active",                    // building | built | active | superseded | failed
  sourceApprovalEpoch: 7,
  sourceReleaseId: null,
  operationId: "release-operation-4",
  acknowledgeRollback: false,
  contentCount: 331,
  categoryCounts: { jalsa: 70, ramadan: 33 },
  categoryMetadata: [
    { categoryId: "jalsa", labelEn: "Jalsa", labelKn: "ಜಲ್ಸಾ", displayOrder: 9, active: true }
  ],
  contentDigest: "sha256:...",
  createdAt: Timestamp,
  createdBy: "firebase-uid",
  createdByRole: "admin",
  builtAt: Timestamp,
  publishedAt: Timestamp,
  publishedBy: "firebase-uid",
  previousReleaseId: "release_previous"
}
```

Immutable release item:

```text
devotional_publication_releases/{releaseId}/items/{contentId}
```

```js
{
  contentId: "dv_018f1a2b-3c4d-5e6f-8a9b-0c1d2e3f4a5b",
  approvedRevision: "rev_018f1a2b-3c4d-5e6f-8a9b-0c1d2e3f4a5b",
  categoryId: "jalsa",
  headingEn: "Opening Jalsa Dua",
  headingKn: "ಆರಂಭಿಕ ಜಲ್ಸಾ ದುಆ",
  textArabic: "اللَّهُمَّ\\nرَبِّ اغْفِرْ لِي",
  sourceReference: "Approved manuscript",
  displayOrder: 12,
  category: {
    categoryId: "jalsa",
    labelEn: "Jalsa",
    labelKn: "ಜಲ್ಸಾ",
    displayOrder: 9,
    active: true
  }
}
```

The current public pointer is:

```text
devotional_catalog/current
```

It is written only during successful activation and contains the active release ID, monotonically increasing release number, schema version, counts, digest, publication timestamp/actor and source approval epoch. There is no pointer to a `building` or `failed` release.

Server-only operation idempotency and release allocation state are stored in:

```text
devotional_publication_operations/{operationId}
devotional_catalog/state
```

`devotional_catalog/state` contains `approvalEpoch`, `nextReleaseNumber` and an optional rollback lock. Its transaction-protected counter prevents concurrent release operations from receiving the same release number. Failed builds consume a number rather than reusing it; release numbers remain monotonically increasing, with possible gaps.

### 4D.2.4 Release generation, validation and activation

`generateDevotionalPublicationRelease(db, { actor, operationId, acknowledgeRollback })` performs these steps:

1. Transactionally reserve an operation and release number. Reusing an existing operation ID returns its prior result instead of creating a duplicate release.
2. Capture the current `approvalEpoch`, all eleven category documents and all entries currently in `published` state.
3. Resolve every entry's `publishedRevision` document. The editable document's current content is not used for the snapshot.
4. Copy approved items with exact Arabic content and category metadata.
5. Sort deterministically by category definition order, display order and stable content ID.
6. Calculate category counts and a SHA-256 digest over canonical schema version, category metadata and ordered item content.
7. Write items in bounded batches of at most 400 writes. The release remains `building` and inaccessible while this happens.
8. Reread the written items and verify item count and digest before marking the release `built`.
9. Activate in a transaction only if the release is complete, the approval epoch is unchanged and no newer release is already active.
10. Atomically mark the release `active`, update `devotional_catalog/current`, complete the operation record and write the release audit event.

If another approval/unpublish/archive/restore operation changes the approval epoch during generation, activation rejects the release as stale. If a newer release activates first, the older release is marked `superseded` and cannot overwrite the pointer. If a candidate has the same digest as the active release, it is also marked `superseded` rather than becoming a duplicate active release.

The current pointer remains unchanged throughout generation. Therefore the previous active release remains available while a new release is being built, and failed generation or activation cannot expose a partial release.

### 4D.2.5 Failure recovery and retry behavior

Generation failures mark the release and operation `failed` when possible. Partial item batches may remain under the failed release, but no public pointer references them. The approved `publishedRevision` references remain in the editable documents, so a later operation with a new operation ID can regenerate the pending publication.

Activation failures leave the previous current pointer unchanged and mark the candidate failed when the failure-marking transaction succeeds. A transient failure before that mark can leave a recoverable `building` release; retrying the same operation ID resumes the same release rather than creating another one. A completed operation ID never creates a second active release.

An approved content revision and an active public release are deliberately different states: approval is recorded on the entry, while public availability exists only when a release containing that approved revision is the current pointer.

### 4D.2.6 Rollback semantics

`rollbackDevotionalRelease(db, sourceReleaseId, { actor, operationId, reason })` is superadmin-only. It:

- accepts only a previously completed `active` or `superseded` release;
- creates a new release with a higher release number;
- copies the source release's immutable items and category metadata;
- validates the source digest and copied item digest;
- never mutates the source release;
- does not update editable devotional documents or drafts;
- activates the new release atomically;
- records `sourceReleaseId`, rollback reason and a rollback audit event.

Activation sets a rollback lock in `devotional_catalog/state`. Subsequent normal release generation is rejected with `ROLLBACK_REBASE_REQUIRED`, even if a new content approval occurs. An administrator must explicitly set `acknowledgeRollback: true` on a later full release generation to rebase the current approved content after rollback. This prevents rolled-back content from being silently republished. Editable drafts remain untouched during rollback.

### 4D.2.7 Verification

The isolated Firestore emulator was run with demo project `demo-stage4d2` at `127.0.0.1:8080`. Stage 4D.2 publication tests passed all 12 tests, covering:

- draft publication;
- explicit edited-revision approval;
- unpublishing, archiving and restoration;
- invalid transitions;
- unauthorized and stale operations;
- complete release generation;
- approved-revision isolation;
- exact Arabic preservation;
- deterministic ordering, digest, category metadata and counts;
- empty releases;
- failed generation;
- failed activation;
- concurrent release operations;
- idempotent retries;
- monotonic release numbers;
- historical release preservation;
- superadmin rollback;
- subsequent explicit rebase after rollback;
- editable-draft preservation.

The existing Stage 4D.1 database suite passed 9 tests, and the Stage 4C validation plus workbook regression suite passed 14 tests. Total verified tests across the Stage 4D.2 run: 35 passed, 0 failed.

Targeted ESLint passed for all affected modules/tests. `git diff --check` passed after the emulator log was restored. No production Firebase project was accessed.

### 4D.2.8 Known limitations and remaining Stage 4D.3 work

- No public API exposes `devotional_catalog/current`; public snapshot transport remains deferred.
- No website administration controls call the publication lifecycle operations yet.
- No Excel import session or bulk duplicate-review workflow exists yet.
- The server assumes publication lifecycle mutations use these helpers; direct Admin SDK writes outside the helper cannot update the approval epoch safely.
- The release item query and revision-history query require the future composite indexes documented in Stage 4D.1; no indexes were deployed.
- Release generation currently reads the complete published set and revision documents server-side; further scaling/chunking work may be required beyond the initial approximately 331-entry volume.
- Rollback rebases all currently approved content only after explicit operator acknowledgement; per-entry selective rebase remains undecided.
- Mobile synchronization, local storage and offline startup remain deferred.

Remaining Stage 4D.3 work is the public published-snapshot API contract and security/query verification, followed by the separate website administration and Excel import workstreams.

### Stage 4D.2 status

Publication lifecycle, immutable release generation, atomic activation, failure recovery, idempotency and superadmin rollback are implemented and verified in an isolated emulator. No production Firebase data, security rules, indexes, administration interface, Excel import processing, mobile synchronization, offline POC, dependency installation, commit, push or deployment was changed.

## SC-002 Stage 4E — Devotional database security and final acceptance

Stage 4E closes the approved Stage 4 database integration scope. It adds focused rules coverage, records the implemented query/index contract, verifies the complete lifecycle against isolated demo-project emulators and does not deploy rules or indexes. Stage 5 website administration remains separate.

### 4E.1 Complete Stage 4 inventory

- `src/lib/devotionalCategories.js` — eleven stable categories and localized labels.
- `src/lib/devotionalValidation.js` — schema, ID, lifecycle, revision, size, fingerprint and ordering validation with exact Arabic preservation.
- `src/lib/devotionalDatabase.js` — server-only initialization, draft creation, optimistic-concurrency edits, immutable revisions, audit records and bounded reads.
- `src/lib/devotionalPublication.js` — explicit approval, lifecycle transitions, immutable releases, digest/count validation, activation, failure recovery, idempotency and superadmin rollback.
- `src/lib/devotionalReads.js` — current-manifest and exact-release snapshot readers with consistency checks and public allowlisting.
- `src/app/api/devotionals/manifest/route.js` and `src/app/api/devotionals/snapshot/route.js` — public manifest/snapshot APIs with ETags and safe errors.
- `tests/devotional-validation.test.mjs`, `tests/devotional-workbook.test.mjs`, `tests/devotional-database.test.mjs`, `tests/devotional-publication.test.mjs` and `tests/devotional-reads.test.mjs` — Stage 4 model, database, lifecycle, release and public-read regressions.
- `tests/devotional-security.test.mjs` — direct client read/write denial for every implemented devotional path.
- `firestore.rules` — reviewed and retained with server-only/default-deny access; not deployed.
- `firestore.indexes.json` — existing indexes preserved; implemented devotional composites and text exemptions added.
- `docs/REMAINING_WORK.md` — implementation, security, index, verification and closure record.

The implementation reuses `src/lib/firebaseAdmin.js`, `src/lib/authorization.js` and `src/lib/roles.js`; these shared files were reviewed but not changed in Stage 4E. No administration UI, Excel importer, mobile synchronization, Quran functionality, reader interface or native offline testing was added.

### 4E.2 Security audit findings

- Devotional Firestore access is through server-side Firebase Admin modules. Public routes call server readers and expose no client Firestore path.
- Helpers accept only trusted server-provided `{ uid, role }` metadata and reject missing, user, or malformed actors. Future administrative routes must still construct actors from verified active-session authorization.
- `admin` and `superadmin` may perform lifecycle operations; rollback additionally requires `superadmin` and a non-empty reason. Stale revision checks and operation IDs protect against unsafe overwrite/replay.
- Drafts, unpublished/archived entries, editable revisions, audits, operations and catalog state are excluded from public responses. Releases contain only explicitly approved revisions, and only activated `active`/`superseded` releases are readable by exact ID/version.
- Revisions and release items are server-written immutable records. Existing rules deny all direct client access to devotional top-level collections and nested `revisions`, `rows` and `items`; the catch-all deny protects catalog paths and future devotional paths.
- Public responses use explicit field allowlists. Actor/audit/operation/failure metadata is excluded; unexpected route errors are generic 503 responses.
- Arabic text is copied and returned exactly, including Unicode, diacritics, whitespace and line breaks; no translation or normalization is performed.

The focused rules test passed all 11 implemented path cases for both read and write attempts under the local rules emulator. Permission-denied diagnostics were expected. No production Firebase project was accessed.

### 4E.3 Firestore index contract

Required before production use, after owner review and deployment through the normal Firebase release process:

- `devotionals`: `categoryId ASC, displayOrder ASC, contentId ASC` for the unfiltered deterministic list.
- `devotionals`: `status ASC, categoryId ASC, displayOrder ASC, contentId ASC` for status-filtered deterministic lists.
- `devotionals/{contentId}/revisions`: `createdAt DESC, revisionId DESC` for bounded revision-history pagination.

No composite index is required by implemented release reads: release metadata is read by document ID, release items by subcollection read, and version lookup filters only on `releaseNumber`. No import, audit-history or release-management query is implemented in Stage 4, so those Stage 4A proposals remain intentionally unadded.

Field-index exemptions were added for unqueried `textArabic`, `headingEn`, `headingKn` and `sourceReference` in the implemented `devotionals`, `revisions` and release `items` collection groups. Neither rules nor indexes were deployed in Stage 4E.

### 4E.4 Final verification

| Suite | Isolated project | Passed | Failed | Skipped |
|---|---|---:|---:|---:|
| Database + validation + workbook | `demo-stage4d1` | 23 | 0 | 0 |
| Publication lifecycle and rollback | `demo-stage4d2` | 12 | 0 | 0 |
| Manifest, snapshot and complete acceptance workflow | `demo-stage4d3` | 6 | 0 | 0 |
| Firestore direct-client security rules | `demo-stage4e` | 1 | 0 | 0 |
| **Stage 4E total** | — | **42** | **0** | **0** |

The previously blocked fresh `demo-stage4d1` database regression completed successfully after storage verification. The complete acceptance test covered category initialization, draft creation/editing, explicit approval/publication, manifest and snapshot retrieval, unapproved-edit isolation, higher-version republishing, unpublish exclusion, superadmin rollback as a newer release, draft preservation and unauthorized rollback rejection. Targeted ESLint passed for all affected devotional source, routes and tests. `git diff --check` passed. The production build was not repeated because no application change invalidated the previously recorded successful build; this stage changed database metadata, tests and documentation only.

### 4E.5 Remaining production requirements and known limitations

- Deploy the reviewed `firestore.rules` and `firestore.indexes.json` through an approved production release process; this stage deliberately did not deploy either.
- Add website administration routes/UI with `authorizeRequest`/`withRequiredRole`, active-session checks and trusted actor construction before exposing helpers to staff.
- Stage 5 must decide the content-manager role, final Kannada labels, duplicate-order policy, reviewer policy, import retention and pending-release recovery/rebase UX.
- Excel import processing, duplicate review, content-ID mapping and administration screens remain unimplemented.
- Mobile synchronization, local snapshot storage, offline startup, Quran data, reader interfaces and native offline testing remain outside Stage 4.
- The public snapshot reads all items in the selected immutable release; chunking and deployed-platform response-size measurement remain future scaling work.
- Direct Admin SDK writes outside the helpers could bypass approval-epoch protections; future administration must use the centralized helpers.
- Category Kannada labels remain provisional until content-manager confirmation.

### 4E.6 Acceptance and Stage 5 dependencies

**Stage 4 acceptance: ACCEPTED for the implemented server-side devotional database, immutable publication, public manifest/snapshot and security-test scope.** Acceptance is local/emulator-based and conditional on production deployment of the reviewed rules/indexes and completion of the Stage 5 administration surface.

Stage 5 depends on the stable category IDs; validated document and immutable revision format; trusted active-session admin/superadmin authorization; draft-first editing; explicit revision approval; immutable release/digest validation; superadmin rollback with reason; server-only Firestore access; public manifest/snapshot allowlists; and the indexes/exemptions listed above. Stage 5 must not add Excel processing, mobile synchronization, Quran functionality or reader interfaces implicitly to this acceptance.

Proposed checkpoint commit message (not created):

`SC-002 Stage 4E: secure devotional database and record acceptance`

## SC-002 Stage 5A — Website administration architecture and existing UI audit

Stage 5A is inspection and planning only. No application code, devotional database logic, Firestore rule/index file, offline POC, dependency, production configuration or deployment was changed.

### 5A.1 Existing website administration audit

#### Administration shell, authentication and authorization

- `src/app/admin/layout.js` is the existing administration layout and sidebar. It uses `useAuth()` from `src/components/AuthProvider.js`, waits for `authReady`, checks `isAdmin`, redirects unauthorized users to `/`, and renders the navigation shared by all `/admin/*` pages. The sidebar currently links Dashboard, Q&A Manager, Q&A Workflow, Articles, Submitted Questions, Digipaper, Calendar and Ads.
- `src/components/AuthProvider.js` obtains the Firebase client session, posts the Firebase ID token to `/api/auth/profile`, checks the active profile/session state, exposes `user`, `profile`, `role`, `isAdmin`, loading and retry state, and revalidates on focus, visibility and session-denial events.
- `src/lib/authenticatedFetch.js` is the client request helper. It obtains a current ID token, adds `Authorization: Bearer <token>`, disables caching, and triggers session revalidation after 401/403 responses.
- `src/lib/authorization.js` is the server boundary. `authorizeRequest()` verifies the ID token, checks revocation and active account session, reads the server profile and resolves the role. `withRequiredRole()` and `authorizationErrorResponse()` provide the established protected-route wrapper and structured 401/403 responses.
- `src/lib/roles.js` defines the existing roles: `user`, `ustaad`, `admin` and `superadmin`. `admin` and `superadmin` are the only current devotional administration roles; no `content_manager` role is assumed.
- `src/app/admin/layout.js` is useful for navigation and a first visual gate, but it is not a security boundary. Every proposed devotional API must independently call `authorizeRequest()` with the required role and must derive the actor from its returned identity, never from the request body.

#### Existing administrative API conventions

- `src/app/api/admin/hijri-calendars/route.js` is the clearest role-specific server route: it calls `authorizeRequest()` with `ROLE.ADMIN`, separates normal admin confirmation from superadmin configuration, delegates to a server library, returns `no-store` responses and maps domain/authorization errors.
- `src/app/api/admin/namaz-timetables/route.js` uses a small protected route wrapper, bounded upload validation, preview/publish actions, structured 400/404/413 responses and server-side metadata resolution.
- `src/app/api/workflow/route.js` demonstrates a larger protected API with role-dependent actions, active-session rechecks, optimistic conflict handling, idempotent operation IDs, audit records, pagination and structured authorization errors.
- Existing article routes under `src/app/api/articles/` commonly use `withRequiredRole(ROLE.ADMIN, handler)` and return JSON errors. They are useful conventions but have inconsistent validation and should not be copied as the devotional security model.
- Existing Q&A routes under `src/app/api/qna/` use `authorizeRequest()` and role checks, with `src/app/api/workflow/route.js` as the preferred newer pattern.
- The public devotional routes `src/app/api/devotionals/manifest/route.js` and `src/app/api/devotionals/snapshot/route.js` are intentionally separate and unauthenticated. Stage 5 administrative routes must not alter or reuse their public response contracts.

#### Existing management interfaces

- Q&A: `src/app/admin/qna/page.jsx`, `src/components/SingleUpload.jsx`, `src/components/BulkUpload.jsx`, `src/components/ManageQnA.js`, `src/app/admin/qna/qna-submissions/page.jsx` and `src/components/WorkflowDashboard.jsx`. These provide tabs, queue/status views, modal detail editing, paginated history, role-aware actions, loading/empty states and notifications.
- Articles: `src/app/admin/articles/page.jsx`, `src/app/admin/articles/new/page.jsx`, `src/app/admin/articles/[id]/page.jsx` and the article API routes. These provide create/edit pages, bilingual language switching, textareas, image upload, save state and `react-hot-toast` feedback.
- DigiPaper: `src/app/admin/digipaper/page.jsx`, `src/components/DigiUpload.jsx`, `src/components/DigiManage.jsx`, `src/app/admin/digipaper/upload/page.jsx` and `src/components/DigiFilters.jsx`. These provide upload/manage tabs, type filters, title search, inline editing, loading states and toast feedback. `DigiManage` and the upload page also use direct client Firestore/Storage access; that pattern is explicitly unsuitable for devotional records, revisions, audit data and publication releases.
- Calendar: `src/app/admin/calendar/page.jsx`, `src/components/HijriCalendarAdmin.jsx`, `src/components/hijri-admin/`, `src/components/CalendarManage.jsx`, `src/components/CalendarUpload.jsx` and `src/components/NamazTimetableAdmin.jsx`. These provide responsive tabs, setup-required states, searchable selectors, confirmation dialogs, preview/upload flows, compact mobile navigation and role-dependent configuration.
- Dashboard/workflow: `src/app/admin/page.js`, `src/app/admin/workflow/page.jsx` and `src/components/WorkflowDashboard.jsx` provide the strongest existing status-card, queue, notification, modal and history patterns.

#### Reusable UI patterns and limitations

- Reuse the existing `/admin` sidebar and visual language; add one `Devotionals` navigation entry without creating a second admin shell.
- Reuse `authenticatedFetch`, `useAuth`, `react-hot-toast`, the existing `Toaster` placement convention, `WorkflowDashboard`-style status badges/cards, `QuestionModal`-style focused detail/history modal behavior, `DigiFilters`-style URL-preserved filters and the Calendar tab/compact navigation pattern.
- Reuse native `input`, `select` and `textarea` controls with existing Tailwind classes. No generic table/form library or rich-text editor is currently present.
- Existing confirmation behavior is a mixture of `window.confirm()` and explicit modal/action controls. Devotional destructive or publication actions should use a deliberate confirmation dialog that displays the target, expected revision/release and required reason; `window.confirm()` alone is insufficient for rollback and archive decisions.
- Existing loading and error handling includes inline “Loading…” text, empty states, disabled buttons, `alert()` and `react-hot-toast`. The devotional panel should standardize on visible loading skeleton/label, inline retryable errors and toast success, while keeping conflict errors visible beside the stale form.
- Existing Arabic/multilingual editing is limited to ordinary textareas: article language tabs and Q&A English/Kannada textareas. No existing component provides RTL Arabic preview, exact-text warnings or long-passage handling. A small devotional Arabic textarea/preview component is required; a rich-text dependency is not justified.

### 5A.2 Proposed devotional administration architecture

The interface remains inside the existing website administration panel and delegates all writes to the accepted Stage 4 server helpers. The UI never imports Firebase Admin SDK, never writes Firestore directly and never sends actor UID/role fields.

#### Navigation and pages

Add one sidebar link in `src/app/admin/layout.js`:

```text
/admin/devotionals
```

Proposed pages and components:

- `src/app/admin/devotionals/page.jsx` — overview, eleven-category summary, status counts, filters, search state and paginated category-wise list.
- `src/app/admin/devotionals/new/page.jsx` — individual draft creation form.
- `src/app/admin/devotionals/[id]/page.jsx` — individual editor, status/revision comparison and lifecycle actions.
- `src/app/admin/devotionals/[id]/history/page.jsx` — paginated immutable revision and audit-facing history view, or a detail-page history tab if the final layout is simpler.
- `src/app/admin/devotionals/releases/page.jsx` — release history, pending builds, failed operations, current release and recovery/rebase controls.
- `src/components/devotionals/DevotionalStatusBadge.jsx` — consistent lifecycle and derived-publication-state labels.
- `src/components/devotionals/DevotionalFilters.jsx` — category, status and approved/publication-state filters synchronized to the URL.
- `src/components/devotionals/DevotionalList.jsx` — bounded table/card list with cursor pagination, empty/loading/error states and row actions.
- `src/components/devotionals/DevotionalEditor.jsx` — create/edit form using controlled fields and expected revision tracking.
- `src/components/devotionals/DevotionalArabicEditor.jsx` — multiline RTL textarea, exact-value preservation and readable preview.
- `src/components/devotionals/DevotionalRevisionHistory.jsx` — revision list, selected revision comparison and immutable snapshot display.
- `src/components/devotionals/DevotionalReleasePanel.jsx` — release status, recovery, rollback and rebase controls with role-aware actions.
- `src/lib/devotionalAdmin.js` — server-only administration read/projection adapter and release-history/pending-operation readers. It must call `devotionalDatabase.js` and `devotionalPublication.js`, not duplicate lifecycle or release business rules.

#### Overview, categories, filters and status model

The overview displays all eleven categories from `DEVOTIONAL_CATEGORIES`/`DEVOTIONAL_CATEGORY_IDS`, including zero-count categories, active state, category order and counts by lifecycle/publication state. Category labels are read from server category documents after initialization; the stable IDs remain the source for URL/query values.

The list supports:

- category filter, including “All categories”;
- lifecycle status filter: `draft`, `published`, `unpublished`, `archived`;
- derived publication-state filter: current, unapproved changes, approved-awaiting-release, unpublished, archived;
- bounded page size and cursor pagination, preserving category/status/search parameters in the URL;
- deterministic order matching Stage 4: category order, `displayOrder`, then `contentId`;
- row actions constrained by the current role and lifecycle state.

The UI must distinguish these states without inventing database statuses:

| UI state | Derivation | Meaning |
|---|---|---|
| Draft | `status === "draft"` | Editable content has not been approved for publication. |
| Currently published | `status === "published"`, `contentRevision === publishedRevision`, and the active release item matches `publishedRevision` | Public release represents the approved content. |
| Published with unapproved changes | `status === "published"` and `contentRevision !== publishedRevision` | Public content remains the earlier approved revision. |
| Approved awaiting release | `publishedRevision` is newer/different from the active release item revision, while status is publishable | Approval exists but no active release yet contains it. |
| Unpublished | `status === "unpublished"` | Excluded from newly generated releases; history and approved revision remain. |
| Archived | `status === "archived"` | Recoverable administrative archive; excluded from releases. |

“Approved awaiting release” is a projection against the active release, not a new Firestore status. The administration read adapter must return this projection consistently so the UI does not infer it from incomplete client data.

#### Heading search and database implications

Firestore has no full-text search in the accepted Stage 4 implementation. `headingEn`, `headingKn` and `sourceReference` are intentionally exempted from indexing, and the current list helper supports category/status filters plus deterministic pagination only. A client-side `contains` filter over one loaded page must not be presented as complete administration search, and an unbounded server scan must not be introduced.

Before Stage 5B, the owner must choose one of:

1. bounded exact/prefix search using server-maintained normalized heading fields and approved composite indexes;
2. a separately approved search/index service; or
3. no heading search in the first administration release, with category/status/cursor filters only.

The recommended initial decision is exact/prefix search only, separately indexed and clearly labeled, with no fuzzy/full-text search or automatic normalization of stored religious text. Any derived search field must never replace or mutate the original headings and must be added only after the index/cost decision is approved.

#### Creation and editing

Creation uses `src/lib/devotionalDatabase.js:createDevotionalDraft()` and always begins as a draft. The form contains category, English heading, Kannada heading, multiline Arabic text, positive display order and optional source reference. IDs, revision IDs, fingerprints, actor metadata, timestamps and status are server-generated.

Editing loads the current entry and stores its `contentRevision` as the expected revision. Only Stage 4 editable fields are submitted. A successful edit refreshes the entry and revision history; a `STALE_REVISION` conflict preserves the user’s text locally, reloads the server version and asks the editor to compare before retrying. Status, IDs, revision references, actor fields, timestamps and publication fields are never accepted from the form.

#### Arabic editor and preview

`DevotionalArabicEditor` should use a plain controlled `<textarea dir="rtl" lang="ar">` with multiline support, `whitespace-pre-wrap`, readable line height, a character/UTF-8-size indicator based on the Stage 4 limit, and a separate escaped preview panel with the same RTL direction. The editor must preserve exact JavaScript string content, including whitespace, punctuation, diacritics and line breaks. It must not trim before submission, normalize Unicode, translate, spell-correct, autoformat or rewrite text.

Long passages should remain in a scrollable textarea/preview with a visible size warning near the 900,000-byte server document budget. The Excel cell limit is not imposed on individual editing. No rich-text editor dependency is proposed: devotional text is plain source text, and introducing HTML/markup would increase preservation and safety risk without a locked requirement.

#### Revisions and comparison

The detail page shows current editable content alongside the approved/published revision when they differ. Revision history is read-only, newest first, cursor-paginated and displays revision ID, created time, actor role/UID as permitted to admins, action, status transition and complete bilingual/Arabic snapshot. A selected revision can be compared field-by-field against the current editable and approved revisions; no history record is edited or deleted.

#### Lifecycle and release controls

- Publish/approve calls `publishDevotionalRevision()` with the current expected `contentRevision`; it does not itself claim that a public release is active.
- Unpublish calls `unpublishDevotionalEntry()` and requires the expected revision; the next generated release excludes the entry.
- Archive calls `archiveDevotionalEntry()` with a required confirmation and expected revision.
- Restore calls `restoreArchivedDevotionalEntry()` and returns the entry to draft; it does not publish automatically.
- Release generation calls `generateDevotionalPublicationRelease()` with a client-generated stable `operationId`; retries reuse that operation ID and show the existing result.
- Pending publication recovery lists `building`, `built` and failed operations/releases and lets an admin retry a recoverable operation by its original operation ID. Recovery must preserve the previous active pointer and surface stale-approval/conflict results.
- Release history displays release number, state, content count, digest, creator, publication time, source release and failure/recovery state without exposing internal failure text to non-superadmins.
- Rollback is visible only to superadmins, requires selecting a completed release and entering a non-empty reason, and calls `rollbackDevotionalRelease()` to create a newer release. It never edits devotional drafts or historical releases.
- After rollback, the normal release action remains blocked until an explicit post-rollback rebase acknowledgment. The rebase action calls `generateDevotionalPublicationRelease(..., { acknowledgeRollback: true })`, shows the approved-content delta and requires an explicit confirmation. This is a release rebase, not a per-entry silent restore.

### 5A.3 Protected administrative API plan

All routes below are proposed under `/api/admin/devotionals/*`, use `authorizeRequest()` and return `Cache-Control: private, no-store`. They are separate from `/api/devotionals/manifest` and `/api/devotionals/snapshot`.

| Route | Roles | Contract and server behavior |
|---|---|---|
| `GET /api/admin/devotionals/categories` | admin, superadmin | Return all eleven categories, counts/projections and initialization state. No client writes. |
| `POST /api/admin/devotionals/categories/initialize` | admin, superadmin | Idempotently call `initializeDevotionalCategories()`. Return created/existing summary; never accept category labels as an arbitrary write. |
| `GET /api/admin/devotionals` | admin, superadmin | Query `categoryId`, lifecycle `status`, derived `publicationState`, approved search option, `pageSize` and opaque cursor. Return bounded entries, projections and `nextCursor`. |
| `POST /api/admin/devotionals` | admin, superadmin | Validate the payload and call `createDevotionalDraft()`. Ignore/reject actor, status, IDs, timestamps and revision fields supplied by clients. Return entry and initial revision reference. |
| `GET /api/admin/devotionals/{contentId}` | admin, superadmin | Validate `dv_` ID and return the editable entry plus approved/current-release projection. Never return unrelated audit or operation data. |
| `PATCH /api/admin/devotionals/{contentId}` | admin, superadmin | Accept only editable fields plus required `expectedContentRevision`. Call `updateDevotionalEntry()`. Return 409 `STALE_REVISION` with expected/actual revision references and a safe current-entry summary. |
| `GET /api/admin/devotionals/{contentId}/revisions` | admin, superadmin | Accept bounded `pageSize` and opaque cursor; call `listDevotionalRevisions()`. Return immutable snapshots and pagination metadata. |
| `POST /api/admin/devotionals/{contentId}/lifecycle` | admin, superadmin | Body `{ action, expectedContentRevision, reason? }`, where action is `publish`, `unpublish`, `archive` or `restore`. Call the matching Stage 4 helper. Return 409 for stale/invalid transitions and 403 for unauthorized roles. |
| `GET /api/admin/devotionals/releases` | admin, superadmin | Return bounded release history, current pointer, pending operations and safe recovery status. This requires a server read adapter; no client Firestore access. |
| `POST /api/admin/devotionals/releases` | admin, superadmin | Body `{ operationId, acknowledgeRollback? }`; call `generateDevotionalPublicationRelease()`. `operationId` is required, validated and reused for retries. Return active/superseded/failed/building conflict state. |
| `POST /api/admin/devotionals/releases/recover` | admin, superadmin | Body `{ operationId }`; resume a recoverable operation through the existing idempotent release helper. Do not create a second operation for the same pending build. |
| `GET /api/admin/devotionals/releases/{releaseId}` | admin, superadmin | Return release metadata, state, item count, digest, source release and safe failure/recovery status. Validate release ID. |
| `POST /api/admin/devotionals/releases/{releaseId}/rollback` | superadmin | Body `{ operationId, reason }`; call `rollbackDevotionalRelease()` with server actor identity. Require a completed source release and non-empty reason. |
| `POST /api/admin/devotionals/releases/rebase` | admin, superadmin | Body `{ operationId, acknowledgeRollback: true }`; explicitly regenerate current approved content after rollback lock. Return a structured `ROLLBACK_REBASE_REQUIRED`/stale conflict if acknowledgment is absent or content changed. |

Every protected handler must follow the existing pattern: authorize first, construct `{ uid, role }` from the verified identity, pass that actor to the Stage 4 helper, and map domain errors to stable codes without returning stack traces, credentials, raw Firestore errors or arbitrary actor fields. Expected revision references are mandatory for edits/lifecycle actions. Release and recovery calls require stable operation IDs. Lifecycle retries rely on the Stage 4 unchanged-result behavior; ambiguous failures must be resolved by refetching the entry/release rather than blindly generating a new revision.

Suggested conflict response shape:

```json
{
  "error": {
    "code": "STALE_REVISION",
    "message": "The devotional entry changed. Refresh and compare before retrying.",
    "expectedContentRevision": "rev_...",
    "actualContentRevision": "rev_..."
  }
}
```

### 5A.4 Controlled Stage 5 roadmap

| Substage | Scope and proposed paths | Dependencies | Acceptance criteria |
|---|---|---|---|
| **5A — Architecture and audit** | This record; audit existing admin shell, auth, routes and reusable components. | Stage 4 acceptance; owner decisions below. | Architecture approved; no application behavior changed; public/admin boundary documented. |
| **5B — Protected administrative APIs** | Proposed `/api/admin/devotionals/*` routes and `src/lib/devotionalAdmin.js`; route/auth/security tests under `tests/devotional-admin-api.test.mjs`. | Approved role model, search decision, route contracts. | Unauthenticated/user requests rejected; trusted actor only; all CRUD/lifecycle/release actions delegate to Stage 4 helpers; conflict/idempotency/error contracts tested. |
| **5C — Management page, filters and pagination** | `src/app/admin/devotionals/page.jsx`, `DevotionalFilters.jsx`, `DevotionalList.jsx`, `DevotionalStatusBadge.jsx`. | 5B list/category APIs; approved search behavior. | Eleven categories visible; all required derived states distinct; URL filters, bounded cursors, loading/error/empty states and role-aware actions work without direct Firestore access. |
| **5D — Individual creation and editing** | `src/app/admin/devotionals/new/page.jsx`, `[id]/page.jsx`, `DevotionalEditor.jsx`. | 5B create/get/edit APIs. | Draft-first create; bilingual headings, Arabic, order/source validation; stale-edit conflict preserves local work; no client-controlled IDs/status/actor fields. |
| **5E — Arabic preview and revision history** | `DevotionalArabicEditor.jsx`, `DevotionalRevisionHistory.jsx`, history route/page or detail tab. | 5B revisions API; Stage 4 exact-text rules. | Multiline RTL editing/preview preserves exact content; long text is readable; history is immutable, paginated and compares editable versus approved revisions. |
| **5F — Publication and lifecycle controls** | Detail actions and lifecycle controls; `DevotionalReleasePanel.jsx`. | 5B lifecycle/release APIs; confirmation UX. | Publish/unpublish/archive/restore use expected revisions; public release semantics are explained; no action silently activates a release. |
| **5G — Recovery and rollback management** | Releases page, recovery/rebase/rollback routes and superadmin-only confirmation flows. | 5B release read/recovery APIs; owner rollback/rebase policy. | Pending/failed release recovery is safe and idempotent; rollback creates a newer release; drafts/history remain unchanged; post-rollback rebase requires explicit acknowledgment and correct role. |
| **5H — Integration testing and acceptance** | `tests/devotional-admin-api.test.mjs`, focused browser test for admin UI, targeted lint and emulator regression. | 5B–5G complete; isolated auth/Firestore emulator fixtures. | Complete workflow, role matrix, stale conflicts, Arabic preservation, safe errors, release recovery/rollback, no direct client Firestore access and no regression to public APIs all pass. |

Excel import remains deferred to Stage 6. The management page should reserve an import action slot and route link, but it must remain disabled or clearly marked “Stage 6” until the approved preview/duplicate/confirmation workflow exists. No spreadsheet upload should be wired directly into Stage 5 APIs.

### 5A.5 Security, data and operational considerations

- Keep the existing Firestore default-deny posture. The browser communicates only with protected server routes; no devotional collection is added to client SDK code.
- Recheck active session and role on every request. Superadmin is required for rollback; admin may not elevate itself by sending a role field.
- Treat every revision, release, audit and operation record as server-owned. The UI may display safe projections but cannot patch historical records or publication pointers.
- Use `no-store` for all administrative responses. Do not put Arabic drafts, actor metadata or audit details into public caches, URLs, logs or toast messages.
- Escape Arabic preview as text, set `dir="rtl"`/`lang="ar"`, preserve line breaks, and do not render user text as HTML.
- Enforce request body, field-length and page-size bounds in the server adapter/routes. Keep the Stage 4 900,000 UTF-8-byte document limit and never silently truncate text.
- Use stable operation IDs for release generation/recovery and expected revision IDs for edits/lifecycle transitions. Return structured 409 conflicts instead of overwriting.
- Keep public manifest/snapshot contracts unchanged. Administration can show internal projections, but public reads remain allowlisted release data only.
- Do not expose raw Firebase errors, private credentials, full internal operation failure messages or unnecessary personal profile data in administration responses.

### 5A.6 Decisions requiring project-owner approval

1. Confirm `admin`/`superadmin` as the Stage 5 role model, or approve a separate `content_manager` role and its exact permissions.
2. Choose exact/prefix heading search with derived indexed fields, an approved external search service, or defer heading search until after the first administration release.
3. Confirm whether duplicate category-local `displayOrder` values remain warnings with deterministic `contentId` tie-breaking, or become blocking UI errors.
4. Confirm whether publication requires a second reviewer or whether an authorized admin may approve and release independently.
5. Confirm whether category labels/Kannada labels are editable in administration or remain initialized, server-controlled metadata.
6. Confirm the release recovery policy for `building`, `built` and failed operations, including who may retry and how long pending operations are retained.
7. Confirm whether rollback is whole-release only as implemented, or whether selective per-entry rollback is required later.
8. Confirm the retention period and visibility of revision, audit, operation, release and failed-build metadata.
9. Confirm whether the release page should permit an admin to generate a release directly or only prepare it for a superadmin/reviewer activation.
10. Confirm the Stage 6 Excel import handoff and whether import-created drafts require an explicit duplicate decision before entry creation.

### 5A.7 Stage 5A acceptance criteria

- [x] Complete SC-002 requirements and Stage 4 contracts reviewed for administration dependencies.
- [x] Existing admin layout/navigation, authentication, authorization, API conventions and management surfaces identified by exact path.
- [x] Reusable forms, lists, filters, pagination, dialogs, loading/errors, notifications and multilingual text patterns recorded.
- [x] Direct-client Firestore patterns identified and explicitly excluded from devotional reuse.
- [x] Complete devotional page structure, status projection, Arabic editor behavior, revision comparison, lifecycle, recovery, rollback and rebase architecture proposed.
- [x] Protected API paths, role boundaries, actor derivation, expected revisions, operation IDs and structured conflicts proposed.
- [x] Controlled 5A–5H roadmap, exact proposed paths, dependencies and acceptance criteria recorded.
- [x] Excel import remains deferred to Stage 6 while the interface accommodates a future entry point.
- [x] Android/iOS offline verification remains deferred and untouched.
- [ ] Project owner approves the unresolved decisions in section 5A.6.

**Stage 5A status: READY FOR PROJECT-OWNER REVIEW.** No Stage 5 application implementation has begun.

## SC-002 Stage 5B — Protected devotional administration APIs

Stage 5B implements the protected server API layer described by Stage 5A. It does not implement administration pages, forms, editors, navigation, Excel import, mobile synchronization, Quran functionality, reader interfaces or native offline testing. Public manifest and snapshot routes, Firestore rules and indexes remain unchanged.

### 5B.1 Implemented files and smallest capability extension

Implemented:

- `src/lib/devotionalAdmin.js` — protected-route wrapper/error mapping, verified-identity actor construction, cursor encoding, category/count reads, administrative entry projections, bounded search projection, release history, pending-operation reads and safe release metadata reads.
- `src/lib/devotionalDatabase.js` — minimal `listDevotionalEntries()` extension for bounded English/Kannada heading search and search result pagination; stored fields and Arabic text are not changed.
- `src/app/api/admin/devotionals/categories/route.js` — protected category retrieval.
- `src/app/api/admin/devotionals/categories/initialize/route.js` — protected idempotent category initialization.
- `src/app/api/admin/devotionals/route.js` — protected entry listing and draft creation.
- `src/app/api/admin/devotionals/[contentId]/route.js` — protected entry retrieval and revision-aware editing.
- `src/app/api/admin/devotionals/[contentId]/revisions/route.js` — protected read-only revision history.
- `src/app/api/admin/devotionals/[contentId]/lifecycle/route.js` — explicit publish/approval, unpublish, archive and restore actions.
- `src/app/api/admin/devotionals/releases/route.js` — protected release history/current pointer and release generation.
- `src/app/api/admin/devotionals/releases/recover/route.js` — protected pending/failed-operation recovery contract.
- `src/app/api/admin/devotionals/releases/[releaseId]/route.js` — protected release detail.
- `src/app/api/admin/devotionals/releases/[releaseId]/rollback/route.js` — superadmin-only rollback.
- `src/app/api/admin/devotionals/releases/rebase/route.js` — explicit post-rollback rebase.
- `tests/devotional-admin-api.test.mjs` — focused protected API, authorization, search, pagination, lifecycle, release and error tests.
- `docs/REMAINING_WORK.md` — Stage 5B contracts, verification, limitations and Stage 5C dependencies.

No Stage 5 page, component, admin navigation entry, Firestore rule/index, public API or offline POC file was changed.

Stage 4 has no separate failed-operation resume primitive: a `building` or `built` operation can be resumed with its original operation ID, while a `failed` operation is terminal and Stage 4 generation intentionally returns that failed result for the same ID. The smallest safe Stage 5B extension is therefore route-level recovery behavior: `building`/`built` recovery reuses the original ID; failed recovery requires a distinct client-supplied `retryOperationId` and starts a new idempotent generation while preserving the failed record. Reusing the failed ID is rejected with `RECOVERY_OPERATION_REUSE`; no publication business logic was duplicated in the route.

### 5B.2 Protected route contracts

All administrative routes use `withDevotionalAdmin()` from `src/lib/devotionalAdmin.js`, which calls the existing `authorizeRequest()` helper, derives `{ uid, role }` from the verified identity, and returns `Cache-Control: private, no-store`. No request body actor fields are accepted. All routes are separate from `/api/devotionals/manifest` and `/api/devotionals/snapshot`.

#### Categories

- `GET /api/admin/devotionals/categories` — requires `admin` or `superadmin`; returns all eleven category documents in stable ID order, `initialized`, lifecycle counts and read-cost metadata. It performs one category collection read and one devotional entry collection read.
- `POST /api/admin/devotionals/categories/initialize` — requires `admin` or `superadmin`; accepts `{}` and calls `initializeDevotionalCategories()` idempotently. Category labels and IDs are not client-controlled.

#### Entries and revisions

- `GET /api/admin/devotionals?categoryId=&status=&search=&pageSize=&cursor=` — requires `admin` or `superadmin`; returns `{ entries, nextCursor, currentRelease, search }`. `entries` contain the server entry projection plus `publicationState`; cursors are opaque base64url values. Supported lifecycle statuses are `draft`, `published`, `unpublished` and `archived`.
- `POST /api/admin/devotionals` — requires `admin` or `superadmin`; accepts only `categoryId`, `headingEn`, `headingKn`, `textArabic`, `sourceReference` and `displayOrder`. The server calls `createDevotionalDraft()` and returns HTTP 201 with `{ contentId, revisionId }`. Client IDs, status, revision references, timestamps and actor fields are ignored by the route’s allowlist.
- `GET /api/admin/devotionals/{contentId}` — requires `admin` or `superadmin`; validates the `dv_` ID and returns the editable server entry.
- `PATCH /api/admin/devotionals/{contentId}` — requires `admin` or `superadmin`; accepts `{ expectedContentRevision, categoryId?, headingEn?, headingKn?, textArabic?, sourceReference?, displayOrder? }` and delegates to `updateDevotionalEntry()`. Lifecycle, identity, timestamp and publication fields are rejected by the existing helper. Stale edits return HTTP 409 with `error.code: "STALE_REVISION"` and safe expected/actual revision references.
- `GET /api/admin/devotionals/{contentId}/revisions?pageSize=&cursor=` — requires `admin` or `superadmin`; delegates to `listDevotionalRevisions()` and returns immutable snapshots with an opaque revision cursor. No revision mutation route exists.

#### Lifecycle and publication

- `POST /api/admin/devotionals/{contentId}/lifecycle` — requires `admin` or `superadmin`; accepts `{ action, expectedContentRevision, reason? }`, where `action` is `publish`, `unpublish`, `archive` or `restore`. It delegates to the corresponding Stage 4 publication helper. Publish is explicit revision approval; it does not activate a public release.
- `GET /api/admin/devotionals/releases` — requires `admin` or `superadmin`; returns a bounded release list, current pointer and bounded operation list. Only safe release/operation projections are returned; raw failure messages and internal metadata are excluded.
- `POST /api/admin/devotionals/releases` — requires `admin` or `superadmin`; accepts `{ operationId, acknowledgeRollback? }` and delegates to `generateDevotionalPublicationRelease()`. Reusing an operation ID preserves Stage 4 idempotency.
- `POST /api/admin/devotionals/releases/recover` — requires `admin` or `superadmin`; accepts `{ operationId, retryOperationId?, acknowledgeRollback? }`. `building`/`built` operations resume with `operationId`; failed operations require a distinct `retryOperationId`. Missing, terminal, malformed or ambiguous operations return structured errors.
- `GET /api/admin/devotionals/releases/{releaseId}` — requires `admin` or `superadmin`; returns safe release metadata, state, digest, source release and failure code.
- `POST /api/admin/devotionals/releases/{releaseId}/rollback` — requires `superadmin`; accepts `{ operationId, reason }`, requires a completed source release and non-empty reason, and delegates to `rollbackDevotionalRelease()`.
- `POST /api/admin/devotionals/releases/rebase` — requires `admin` or `superadmin`; accepts `{ operationId, acknowledgeRollback: true }`. Missing acknowledgment returns HTTP 409 `ROLLBACK_REBASE_REQUIRED`; successful calls delegate to Stage 4 generation with rollback acknowledgment.

Structured errors use this shape for both authorization and domain failures:

```json
{
  "error": {
    "code": "STALE_REVISION",
    "message": "The devotional entry changed; refresh before editing.",
    "details": {
      "expectedContentRevision": "rev_...",
      "actualContentRevision": "rev_..."
    }
  }
}
```

Validation errors include safe field errors/warnings. Internal exceptions return a generic HTTP 500 response and are logged server-side only. Credentials, stack traces, raw Firestore exceptions and client-supplied actor metadata are never returned.

### 5B.3 Search and pagination implementation

The accepted Stage 5A decision is implemented without an external search service or stored-field mutation:

- `search` is applied after the selected `categoryId` and `status` Firestore filters, so the search scope is the selected category/status set rather than only the displayed page.
- The server reads at most `DEVOTIONAL_SEARCH_SCOPE_MAX = 1000` candidate entries. It uses a bounded `limit(1001)` probe; if the selected scope exceeds 1,000 documents, the request fails with HTTP 413 `SEARCH_SCOPE_TOO_LARGE` and `{ details: { scopeLimit: 1000 } }` rather than silently returning incomplete results.
- English and Kannada headings are compared in memory using case-insensitive/whitespace-collapsed query matching. Stored headings, Arabic text, fingerprints and database fields are not normalized or changed.
- Matching entries are sorted deterministically using the existing category definition order, display order and stable content ID. Search cursors are opaque base64url encodings of the deterministic tuple.
- `pageSize` is bounded from 1 to 100. Non-search listing retains the Stage 4 Firestore cursor query and deterministic cursor contract.
- Search read cost is one bounded filtered devotional query, up to 1,000 candidate document reads, plus the current-release pointer/release/item reads needed to derive `publicationState`. Category retrieval costs one category collection read plus one entry collection read for exact counts.
- Search is intentionally bounded and not full-text/fuzzy search. The 1,000-document limit, 413 response and read-cost metadata are exposed/documented so incomplete results cannot be mistaken for complete search.

### 5B.4 Authorization and security behavior

- Missing or invalid authentication returns HTTP 401.
- `user` and `ustaad` roles return HTTP 403 for every administrative route.
- `admin` and `superadmin` can retrieve/init categories, create/edit/read entries and revisions, run lifecycle actions, generate/recover releases and rebase after rollback.
- Only `superadmin` can call rollback.
- Actor UID/role is obtained from verified server authorization and passed to Stage 4 helpers. Spoofed `actorUid`, `actorRole`, IDs, timestamps, status or revision fields in request bodies cannot override it.
- Expected `contentRevision` is required for edits and lifecycle actions. Stage 4 stale checks return safe 409 conflicts; repeated achieved lifecycle actions return the existing unchanged result.
- Release generation/recovery/rollback/rebase require validated operation IDs. Failed-operation retries require a distinct retry ID.
- All administrative responses are private and non-cacheable. Public manifest/snapshot behavior remains unchanged.
- No client Firestore SDK access was added and no Firestore rule/index change was made.

### 5B.5 Verification

Storage was checked before emulator/build work: 25 GB available and 12% inode use on both the workspace and `/tmp` filesystem.

Passed:

- `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 GCLOUD_PROJECT=demo-stage5b node --test tests/devotional-admin-api.test.mjs` — 6 passed, 0 failed, using the deterministic route authorization fixture because the cached Firebase CLI did not include the Auth emulator. The repository’s existing real authorization/backend security suite remains unchanged and was not bypassed in production code.
- `demo-stage4d1` database + validation + workbook regression — 23 passed, 0 failed.
- `demo-stage4d2` publication lifecycle + rollback regression — 12 passed, 0 failed.
- `demo-stage4d3` manifest + snapshot + acceptance regression — 6 passed, 0 failed.
- Targeted ESLint for the Stage 5B library, routes and API tests — passed.
- `git diff --check` — passed.
- `npm run build` — passed. The build compiled all new protected routes, including dynamic content/release routes. No dependencies were installed.

The test emulator processes were stopped after each bounded run. No production Firebase project, rules deployment, index deployment, push or commit was performed.

### 5B.6 Remaining limitations and Stage 5C dependencies

- The Stage 5B route tests use a deterministic authorization fixture because the local Firebase CLI cache lacks the Auth emulator. Stage 5H should run the same route matrix with an isolated Auth emulator or the repository’s established backend-security fixture when available.
- The administration list currently derives publication state by reading the active release items for each list request. This is correct but adds a release pointer, release metadata and item-collection read cost; a later bounded projection/cache decision must not expose drafts publicly.
- Search is bounded at 1,000 entries per selected category/status scope. Larger libraries require a separately approved indexed prefix strategy or search service; no incomplete search result is returned today.
- Failed publication recovery requires a new retry operation ID because Stage 4 treats failed operation IDs as terminal. Recovery does not resume partial failed items; it regenerates safely while retaining the failed record.
- Category initialization remains idempotent and does not create a category audit event. Category label editing is not exposed.
- No administrative UI or navigation exists yet. Stage 5C depends on these routes, the approved URL/filter contracts, the derived `publicationState` projection, cursor encoding, private response behavior and the search-limit error contract.
- The existing Firestore index file was not changed. Search currently uses equality filters plus a bounded read and in-memory heading comparison; no speculative search index was added.

### 5B.7 Stage 5B status

**Stage 5B implementation and verification complete, awaiting project-owner review.** Stage 5C may begin only after approval of the bounded search limitation, route contracts and the Auth-emulator verification follow-up.

## 5C — Devotional management page, categories, filters and pagination

### 5C.1 Implemented paths and reused infrastructure

Stage 5C adds the first read-only devotional administration surface without creating a new administration framework:

- `src/app/admin/layout.js` — adds the existing-shell `Devotionals` navigation entry at `/admin/devotionals`; existing admin/superadmin gating remains unchanged.
- `src/app/admin/devotionals/page.jsx` — protected management page using `useAuth()` and `authenticatedFetch()`.
- `src/components/devotionals/DevotionalFilters.jsx` — category, lifecycle-status and English/Kannada heading filters.
- `src/components/devotionals/DevotionalList.jsx` — responsive server-result table for headings, category, display order, authoritative state and last update.
- `src/components/devotionals/DevotionalStatusBadge.jsx` — labels and visual treatment for the server-projected publication states.

The page reuses the existing `AdminLayout`, `AuthProvider`, `authenticatedFetch`, Tailwind admin styling and Stage 5B protected APIs. It does not use client Firestore access, alter mobile navigation, or add editor/lifecycle controls. Stable content IDs are shown for the Stage 5D individual editor route; row editing/navigation is intentionally deferred so Stage 5C does not expose a dead action.

### 5C.2 Page and API behavior

- The page presents all eleven approved categories, plus an all-categories view. It uses API category data when present and the locked category definition only for stable labels while the API is uninitialized.
- If categories are absent, an authenticated administrator can invoke the existing idempotent `POST /api/admin/devotionals/categories/initialize` endpoint. No category counts or dashboard statistics are displayed, avoiding extra collection-wide reads for presentation.
- Entry data comes only from `GET /api/admin/devotionals`. Category, lifecycle status and English/Kannada heading search are sent to the server. Search is debounced by 350 ms, and changing any filter/search resets the opaque cursor history.
- Previous/next navigation stores only the server-issued opaque cursors needed for the current page path. Requests use `AbortController` plus a monotonically increasing request ID so stale or out-of-order responses cannot replace current results.
- HTTP 413 `SEARCH_SCOPE_TOO_LARGE` is presented as an actionable request to narrow category, status or heading search. 401, 403, network failures and empty library/category/search states have separate safe messages and retry behavior.
- The status filter uses the Stage 4 lifecycle values (`draft`, `published`, `unpublished`, `archived`). For every returned entry, the badge uses the Stage 5B `publicationState` projection, distinguishing `draft`, `current` (Published), `unapproved_changes`, `approved_awaiting_release`, `unpublished` and `archived`. The UI never treats editable `published` status alone as public availability.
- Search remains the bounded Stage 5B implementation: selected category/status scope, up to 1,000 candidate reads, deterministic server pagination, and no heading/Arabic text mutation. No Firestore rules or indexes changed.

### 5C.3 Verification

Storage was checked before emulator/build work: 25 GB available and 12% inode use on the workspace and `/tmp` filesystem.

Passed:

- Corrected Stage 5B focused API suite after both requested fixes — 6 passed, 0 failed, 0 skipped (`demo-stage5b`). This confirms search cursor handling and failed-operation retry-ID enforcement.
- `npm run build` — passed; `/admin/devotionals` compiled and all protected Stage 5B routes remained in the build.
- `git diff --check` — passed after restoring `firestore-debug.log` to its tracked baseline and removing the generated untracked `firebase-debug.log`.
- Targeted ESLint invocation completed without errors for the existing configured files. The repository ESLint configuration does not provide matching direct configuration for the newly added page/component paths; Next production build lint/type validation passed for them.

The Firebase Auth emulator limitation remains documented in Stage 5B: the cached Firebase CLI does not include the required Auth emulator package, so focused API tests use the existing deterministic authorization fixture. No production Firebase project was accessed and no dependencies were installed. Browser role/visual verification remains a manual follow-up because the available local auth path cannot establish a real emulator-auth session.

### 5C.4 Manual verification instructions

With an isolated authenticated admin or superadmin session, open `/admin/devotionals` and verify the navigation entry, eleven category controls, initialization-required state, empty states, category/status/search filtering, 413 narrowing guidance, cursor pagination, responsive table layout and the six publication-state labels. Confirm a `user`/`ustaad` session is redirected by the existing admin shell and that expired authentication receives the existing session handling. Confirm no row offers edit/publish/archive/rollback actions until Stage 5D–5G implement those workflows.

### 5C.5 Limitations and Stage 5D dependencies

- Individual entry creation/editing, Arabic multiline RTL editing, revision history, publication controls, recovery, rollback and rebase UI are not part of Stage 5C. Stage 5D must add the editor route and safe row navigation using the existing protected entry contracts.
- The page does not display category counts. The current categories endpoint still returns exact counts for API consumers and has the Stage 5B collection-read cost; a future dashboard must not add unbounded statistics reads.
- Search remains bounded at 1,000 documents per selected category/status scope and is not fuzzy/full-text search.
- Real Auth-emulator browser verification is still required when the repository has a supported isolated Auth emulator path.

**Stage 5C implementation complete, awaiting project-owner approval.** Stage 5D depends on the protected entry retrieval/edit contracts, authoritative publication-state projection, cursor/filter behavior and the existing authentication/administration shell established here.

### 5C.6 Runtime correction — uninitialized category response

Manual browser verification confirmed a runtime error in `src/app/admin/devotionals/page.jsx`: the category API response contains one slot per approved category, but each slot is `null` before category initialization because `readAdminCategories()` maps missing Firestore category documents to `null`. This is expected and is how the API communicates `initialized: false`; it is not a contract violation. The Stage 5B contract specifies stable eleven-category ordering and the initialization state, while uninitialized category documents have no authoritative metadata yet.

The smallest correction filters null API slots before constructing the authoritative metadata map. `DEVOTIONAL_CATEGORIES` still supplies all eleven stable fallback labels and IDs, while initialized API documents override those fallback values. The page continues to render the explicit “Categories require initialization” state and does not initialize categories automatically. No API, database, Firestore rule/index or production data behavior changed.

Added focused regression coverage in `tests/devotional-admin-api.test.mjs`: an uninitialized categories response must be `initialized: false` with eleven null slots; after the explicit initialization request, all eleven slots must contain authoritative category IDs.

### 5C.7 Production Firestore index deployment

On 2026-12-15, the deployed Firestore index configuration for project `alansarweekly-a8d84` was re-read before deployment. An isolated temporary Firebase configuration was assembled from all 22 existing production composite indexes plus only the two SC-002 devotional composites and twelve SC-002 long-text field exemptions:

- `devotionals`: `categoryId ASC, displayOrder ASC, contentId ASC`.
- `devotionals`: `status ASC, categoryId ASC, displayOrder ASC, contentId ASC`.
- Field exemptions for `textArabic`, `headingEn`, `headingKn` and `sourceReference` on `devotionals`, nested `revisions` and release `items` collections.

The temporary deployment configuration contained 24 composite indexes and 12 field overrides. Validation confirmed zero missing pre-existing production indexes, zero pre-existing field overrides removed, and no unrelated local-only indexes or overrides included. The command used was:

```bash
firebase deploy --only firestore:indexes --project alansarweekly-a8d84 --config /tmp/alansar-sc002-index-deploy/firebase.json --non-interactive
```

Deployment completed successfully and deployed only Firestore indexes. Post-deployment read-only verification reported 24 composite indexes and 12 field overrides: all original 22 remained, two `devotionals` indexes were newly present, and the twelve approved `devotionals`/`revisions`/`items` exemptions were present. The Firebase CLI configuration output does not expose per-index build state; the deployment was accepted successfully, with normal Firestore index propagation/readiness potentially still pending. No production content documents were read or modified, and no rules, functions or application code were deployed. The temporary configuration was removed after verification.

### 5C.8 Manual acceptance

Stage 5C was manually accepted on 2026-12-15 for the current empty-library state. Verification confirmed that administration navigation works, all eleven categories render, category switching works, category buttons and the dropdown remain synchronized, category-specific empty states render correctly, and the production Firestore composites allow the devotional listing endpoint to work. This acceptance covers the read-only management surface; individual creation/editing begins in Stage 5D.

## SC-002 Stage 5D — Individual devotional content creation and editing

### 5D.1 Implemented paths

- `src/components/devotionals/DevotionalEditor.jsx` — shared authenticated create/edit form, category loading/initialization state, client validation, exact Arabic textarea handling, stale-revision recovery and unsaved-change protection.
- `src/app/admin/devotionals/new/page.jsx` — creation route using the existing `/api/admin/devotionals` POST contract; accepts an optional `categoryId` query value for preselection.
- `src/app/admin/devotionals/[contentId]/page.jsx` — stable-content-ID editing route using the existing GET/PATCH contracts.
- `src/app/admin/devotionals/page.jsx` — functional `Add entry` navigation, including the selected category, and saved-entry list navigation.
- `src/components/devotionals/DevotionalList.jsx` — headings now link to the stable individual editor route.
- `eslint.config.mjs` — narrowly scoped JSX matching for the devotional administration paths so the new files receive actual ESLint coverage.
- `docs/REMAINING_WORK.md` — Stage 5C acceptance and Stage 5D implementation/verification record.

No Stage 5E preview/history UI, publication controls, rollback UI, Excel import, mobile/offline or reader functionality was added.

### 5D.2 Creation workflow

`/admin/devotionals/new` loads categories through the protected categories endpoint. If the library is uninitialized, the form is withheld and an administrator must explicitly invoke the existing initialization endpoint; the page never initializes categories on load. Once initialized, the form exposes all eleven categories, English and Kannada headings, a multiline RTL Arabic textarea, positive display order and optional source reference. Client validation provides immediate required-field feedback, while the server remains authoritative for category, document-size and all other validation. POST is sent only through `authenticatedFetch` and the Stage 5B protected route; the Stage 4 helper creates a permanent `dv_` ID and draft revision/status. Duplicate submissions are prevented while saving.

### 5D.3 Editing workflow and conflicts

`/admin/devotionals/{contentId}` loads the current editable entry through the protected GET route, preserves the permanent content ID, and submits the server-provided `contentRevision` as `expectedContentRevision` on PATCH. The Stage 4 update helper creates a new editable revision while preserving `publishedRevision`; the UI never calls publication operations and never auto-publishes. A 409 `STALE_REVISION` response leaves local edits untouched, explains that another session changed the entry and offers an explicit reload that discards local changes only after the administrator chooses it. Saving changes and publishing are visibly separate operations; publication controls remain deferred.

### 5D.4 Arabic and form behavior

Arabic content uses a plain `<textarea dir="rtl" lang="ar" spellCheck="false">` with multiline/long-form sizing. The submitted value is the textarea value as entered: no translation, normalization, rewriting, HTML interpretation or automatic correction occurs. Existing server validation and the 900,000 UTF-8-byte document budget remain authoritative. Dedicated readable preview and immutable revision history remain Stage 5E work.

The form has loading/saving states, duplicate-submit prevention, required-field validation, structured server-error display, 401/403 handling, cancel/return navigation and `beforeunload` protection. Cancel uses an explicit discard confirmation when changes are unsaved. Category labels use the locked fallback definitions until authoritative category metadata is available, while initialized API metadata takes precedence.

### 5D.5 Verification

Passed:

- Isolated protected Stage 5B API/write regression (`demo-stage5b` emulator fixture) — 7 passed, 0 failed, 0 skipped. This covers authentication/roles, category initialization, draft creation, retrieval, actor spoofing rejection, exact Arabic preservation, revision-aware editing, stale conflicts, lifecycle separation and structured errors.
- Targeted ESLint now actually matched `src/app/admin/devotionals/**/*.jsx` and `src/components/devotionals/**/*.jsx` through the scoped `eslint.config.mjs` entry — all new Stage 5D and existing devotional management JSX passed with 0 errors.
- `npm run build` — passed; `/admin/devotionals/new` and `/admin/devotionals/[contentId]` compiled along with existing protected APIs.
- `git diff --check` — passed.

The repository’s local Firebase CLI setup still lacks the Auth emulator package. API verification therefore uses the established deterministic authorization fixture; real authenticated browser write verification remains a manual follow-up when an isolated Auth emulator path is available. No production content was written.

### 5D.6 Manual testing instructions and Stage 5E dependencies

With an isolated authenticated admin or superadmin session, initialize categories explicitly if needed, select a category, choose `Add entry`, confirm the category is prefilled, submit required-field omissions, then save a draft containing multiline Arabic with diacritics, punctuation, whitespace and line breaks. Confirm the new draft appears in the selected list, open it by heading, verify the permanent ID and exact field values, edit and save, and confirm the entry remains draft/unpublished. Open the same entry in a second session or alter its revision through the API to verify the stale conflict and reload choice. Confirm browser cancellation prompts for unsaved changes and that unauthorized roles cannot load or save through the protected routes.

Stage 5E depends on these stable editor routes, exact-text behavior, revision references and conflict handling. It will add the dedicated Arabic preview and read-only revision-history UI only; it must continue to keep publication actions separate.

### 5D.7 Production smoke-test planning note

The expected production devotional library size is approximately 300–350 entries. This estimate should inform future bounded heading-search/read-cost decisions and offline synchronization sizing. It is an estimate pending read-only production inspection and does not authorize category initialization or content writes.

### 5D.8 Controlled production smoke test

Production smoke-test writes were explicitly approved on 2026-12-15. The pre-write read-only inspection found all eleven category documents present and zero devotional entries, despite the expected future library estimate of approximately 300–350 entries.

The existing `initializeDevotionalCategories()` helper was called once. It reported all eleven categories initialized and created no category documents; a before/after metadata comparison confirmed that every existing category ID, English/Kannada label, display order, active flag and schema version was preserved. No category metadata was modified.

Exactly one clearly marked draft was created through `createDevotionalDraft()` using the trusted server-side admin actor, then edited through `updateDevotionalEntry()` with its expected revision:

- Content ID: `dv_f9fa9066-acc2-44dd-ae1f-47e9792578cb`
- Direct editor URL: `http://localhost:3000/admin/devotionals/dv_f9fa9066-acc2-44dd-ae1f-47e9792578cb`
- Category: `jalsa`
- Final English heading: `SC-002 Stage 5D production smoke test — edited`
- Kannada heading: `SC-002 ಹಂತ 5D ಉತ್ಪಾದನಾ ಸ್ಮೋಕ್ ಪರೀಕ್ಷೆ`
- Display order: `9999`
- Source reference: `SC-002 Stage 5D production smoke test — archive after verification`
- Final status: `draft`
- `publishedRevision`: `null`
- Exact multiline Arabic content, including CRLF/LF line breaks, diacritics, punctuation and surrounding whitespace: preserved.

Verification passed for category filtering, English heading search, Kannada heading search, edited-heading search, stable content ID, two revision records, exact Arabic preservation and exclusion from public devotional content. No release was generated or activated; the public manifest had no active release and the draft was not present in any public snapshot path.

Exact production documents created or modified:

- `devotionals/dv_f9fa9066-acc2-44dd-ae1f-47e9792578cb` — created as draft, then modified for the heading edit.
- `devotionals/dv_f9fa9066-acc2-44dd-ae1f-47e9792578cb/revisions/rev_369034b0-d884-410e-9d0e-87f692493d91` — creation revision.
- `devotionals/dv_f9fa9066-acc2-44dd-ae1f-47e9792578cb/revisions/rev_55221ca1-a354-4aa7-ba8c-d9386c425010` — editing revision.
- `devotional_audit/HjsXiCQaiV2vzL0qyJ8S` — creation audit.
- `devotional_audit/FeWBL0z30vBx2rOWeFHF` — editing audit.

The ordered revision-history helper could not be used in production because the narrowly scoped index deployment intentionally excluded the `revisions` composite index (`createdAt DESC, revisionId DESC`). Revision records were verified by a read-only direct subcollection read instead. This index must be deployed through a separately approved index change before Stage 5E revision-history UI acceptance. The initial duplicate-marker check also confirmed that querying the exempted `sourceReference` field is unsupported; the smoke test safely used the existing collection listing and in-memory marker check instead.

The test draft is intentionally left unpublished for browser verification. It must be archived after testing through the protected lifecycle operation; it must not be published or included in a release.

### 5D.9 Dashboard row navigation usability

The devotional management table now makes each entry row a keyboard-accessible navigation target for `/admin/devotionals/{contentId}`, while preserving the existing heading link. Rows have a subtle hover/focus treatment and pointer cursor. Clicks and keyboard activation originating from links, buttons or future form controls are excluded from row navigation so those controls can operate independently.

### 5D.10 Stage 5D acceptance

Stage 5D is accepted after manual browser verification. The verified manual behaviors were: all eleven categories available; populated management dashboard rendered correctly; English heading search worked; clicking an entry row opened the editor; existing devotional fields loaded; Arabic content rendered RTL with multiline formatting; browser editing and saving worked; and required-field validation displayed `English heading is required`.

Evidence is intentionally separated:

- Manual browser verification: the behaviors listed above were confirmed by the user in the authenticated administration interface.
- Automated verification: the protected API/write regression passed 7/7; targeted ESLint covered the devotional JSX paths; the production build passed; and `git diff --check` passed.
- Production backend verification: the approved smoke test created and edited exactly one unpublished draft, preserved its Arabic text and stable ID, recorded two revisions/audits, verified category/search filtering and public exclusion. The draft remains available for Stage 5E verification and must not be archived until Stage 5F.

**Stage 5D accepted. Stage 5E preparation may proceed; Stage 5E implementation remains pending approval.**

## SC-002 Stage 5E — Arabic preview and revision history preparation

### 5E.1 Stage 5D acceptance and preserved verification fixture

Stage 5D manual browser acceptance is recorded in section 5D.10. The production smoke-test draft `dv_f9fa9066-acc2-44dd-ae1f-47e9792578cb` remained unpublished through Stage 5E verification; it was later approved unintentionally during Stage 5F.2 browser testing, with no release activation. Its archival remains separately pending authorization and it must not be changed in this implementation pass.

### 5E.2 Revision index audit

`listDevotionalRevisions()` in `src/lib/devotionalDatabase.js` queries the nested `devotionals/{contentId}/revisions` collection with:

```text
createdAt DESCENDING
revisionId DESCENDING
```

The exact required Firestore definition is:

```json
{
  "collectionGroup": "revisions",
  "queryScope": "COLLECTION",
  "fields": [
    { "fieldPath": "createdAt", "order": "DESCENDING" },
    { "fieldPath": "revisionId", "order": "DESCENDING" }
  ]
}
```

This composite is present in the repository `firestore.indexes.json` but is absent from the deployed production configuration. The read-only production audit reported 24 deployed composite indexes and 12 deployed SC-002 field overrides. The deployed set contains both devotional listing indexes and all existing unrelated production indexes, but no `revisions` composite.

The deployed field exemptions for `devotionals`, `revisions` and `items` are already present and must be preserved. No additional Stage 5E field exemption is required.

### 5E.3 Narrow deployment plan — pending approval

Prepare a fresh temporary configuration from the current 24 production composite indexes and 12 production field overrides, then add only the single `revisions` composite above. Validate that all 24 pre-existing indexes and all 12 field overrides remain present, that the only addition is the `revisions` definition, and that no deletion or unrelated change is proposed. Deploy only with the existing authenticated Firebase CLI using:

```bash
firebase deploy --only firestore:indexes \
  --project alansarweekly-a8d84 \
  --config /tmp/alansar-sc002-stage5e-index-deploy/firebase.json \
  --non-interactive
```

The command must be aborted if Firebase reports a deletion or any unexpected index/override change. No deployment has been performed during Stage 5E preparation.

### 5E.4 Existing API and editor dependencies

- `src/app/api/admin/devotionals/[contentId]/revisions/route.js` already provides protected, private, read-only revision history with bounded `pageSize` and opaque revision cursors.
- `src/lib/devotionalDatabase.js` already validates the content ID, revision cursor and delegates deterministic ordered history reads.
- `src/components/devotionals/DevotionalEditor.jsx` already loads the current editable revision, preserves exact Arabic input and handles stale edit conflicts. Stage 5E should add preview/history presentation without changing save or publication behavior.
- The existing protected authorization wrapper and `authenticatedFetch` must remain the only administrative data path.

### 5E.5 Proposed implementation plan and acceptance criteria

Proposed paths:

- `src/components/devotionals/DevotionalArabicPreview.jsx` — read-only `dir="rtl"`, `lang="ar"`, preformatted preview using exact text and preserved line breaks; no HTML interpretation, translation or normalization.
- `src/components/devotionals/DevotionalRevisionHistory.jsx` — read-only paginated history using the existing revisions API, showing revision ID, timestamp/actor metadata where available, headings, Arabic text and whether a revision is current/editable or approved/published.
- `src/components/devotionals/DevotionalEditor.jsx` — compose the preview and history sections without changing the existing draft-save or stale-conflict workflow.

Acceptance criteria:

- Arabic preview preserves exact characters, diacritics, punctuation, whitespace and line breaks in a readable RTL layout.
- No rich-text dependency or HTML rendering is introduced.
- Revision history is private, read-only, paginated and deterministic.
- Current editable revision and approved/published revision are clearly distinguished.
- Revision history cannot mutate content, publish entries or activate releases.
- The preserved production smoke-test draft shows both creation and edit revisions.
- Unauthorized access is rejected; public manifest/snapshot routes remain unchanged.
- The deployed `revisions` composite is ready before browser acceptance.

Stage 5E implementation and index deployment require explicit project-owner approval.

### 5E.6 Approved Firestore index deployment result

On 2026-12-15, the approved Stage 5E production index change was completed for `alansarweekly-a8d84`.

- Fresh read-only inspection confirmed the recorded baseline: 24 composite indexes, all `READY`, and 12 field exemptions for the `devotionals`, `revisions` and `items` long-text fields.
- A temporary deployment configuration was generated from every live production index and exemption, then appended with only `revisions: createdAt DESCENDING, revisionId DESCENDING` at `COLLECTION` scope.
- Firebase deployed exclusively `firestore:indexes`. No deletion, replacement or unrelated configuration change was proposed or performed.
- Final read-only verification reports 25 composite indexes, all `READY`, and 12 field exemptions. The new index is `READY` with Firestore’s implicit `__name__ DESCENDING` suffix.
- The existing ordered revision-history query now succeeds against `dv_f9fa9066-acc2-44dd-ae1f-47e9792578cb`, returning four revisions in descending `createdAt`, then descending `revisionId` order. The smoke-test entry remains `draft` with `publishedRevision: null`.

No production content was modified, the smoke-test draft was not published, and no Stage 5E UI or unrelated deployment was performed. Temporary deployment and audit files were removed after verification.

### 5E.2 Arabic content preview implementation — manually accepted

SC-002 Stage 5E.2 adds Arabic content preview only. No revision-history UI, publication control, mobile reader functionality, production data change, Firestore deployment or new dependency was added.

Affected files:

- `src/components/devotionals/DevotionalArabicPreview.jsx` — reusable preview component accepting English heading, Kannada heading and Arabic content props. It displays a clearly marked live, not-published preview, an Arabic empty state, responsive bounded content, RTL direction, readable line spacing and a system Arabic font stack based on the locally available `Noto Naskh Arabic`/`Noto Sans Arabic` fonts with graceful fallbacks.
- `src/components/devotionals/DevotionalEditor.jsx` — renders the preview from the existing live `form` state immediately below the Arabic editor. No API, save, revision, publication, navigation or conflict behavior was changed.

The preview renders values as React plain-text children, never HTML. `whitespace-pre-wrap` preserves Arabic whitespace and line breaks, while `break-words`/`overflow-wrap:anywhere` keeps long content within the responsive editor layout. Headings and Arabic content update with unsaved edits and the component performs no side effects or additional requests.

Verification passed:

- Targeted ESLint for `DevotionalEditor.jsx` and `DevotionalArabicPreview.jsx` — passed.
- Existing devotional validation, database and protected admin API regression tests — 3 test files passed, 0 failed.
- Production build — passed; devotional editor routes compiled successfully.
- `git diff --check` — passed.
- Source review confirms multiline/diacritic preservation, safe HTML-like text handling through plain React text rendering, long-content wrapping, responsive classes, empty-state behavior and no preview-triggered writes/requests.

Manual browser verification accepted Stage 5E.2: English and Kannada headings render correctly; Arabic RTL alignment, diacritics and multiline formatting are preserved; unsaved edits update the preview immediately; clearing Arabic shows the appropriate empty state; and the preview clearly indicates unpublished content. The remaining Stage 5E.2 checks are limited to the previously recorded edge-case smoke checks (HTML-like literal text, long content and responsive layout) if needed during the combined editor/history pass.

### 5E.3 Read-only revision history implementation

Stage 5E.3 adds read-only historical inspection to the existing edit route. It reuses the protected `GET /api/admin/devotionals/{contentId}/revisions` endpoint, `authenticatedFetch`, the existing admin authorization wrapper and the existing ordered/paginated database helper. No revision, content, lifecycle, publication or release write path was added or changed.

Affected files:

- `src/components/devotionals/DevotionalRevisionHistory.jsx` — collapsible history section that fetches only after first expansion, renders API pages in the server-provided descending order, supports “Load older revisions”, and handles loading, empty, error and retry states. Revision IDs, timestamps, actions, masked actor identifiers/roles, category, display order and source reference are shown. Current saved and approved revisions are labeled when applicable. Selecting a revision renders its immutable English, Kannada and Arabic snapshot through `DevotionalArabicPreview` with explicit historical/read-only labeling.
- `src/components/devotionals/DevotionalArabicPreview.jsx` — accepts optional labels/title/status props so the same safe plain-text RTL preview is used for both live draft content and historical snapshots. Existing live-preview defaults are unchanged.
- `src/components/devotionals/DevotionalEditor.jsx` — passes the loaded current and approved revision references into the history section. History selection never writes to or replaces the editable `form`, so unsaved changes and existing save/conflict behavior remain intact.

Verification passed:

- Targeted ESLint for `DevotionalEditor.jsx`, `DevotionalRevisionHistory.jsx` and `DevotionalArabicPreview.jsx` — passed.
- Existing devotional database, security and protected admin API regression tests — 3 test files passed, 0 failed.
- Production build — passed; editor and revision API routes compiled successfully.
- `git diff --check` — passed.
- Source review confirms the history component is read-only, uses the protected authenticated API only, does not expose full actor UIDs, preserves exact Arabic text through the shared preview, and does not mutate editor state while inspecting history.

Remaining manual acceptance checks: with an authenticated admin session, open the preserved unpublished smoke-test draft `dv_f9fa9066-acc2-44dd-ae1f-47e9792578cb`; verify the section makes no request while collapsed and fetches once when opened; confirm descending ordering, revision metadata, current/approved labels, historical category/order/source, exact Arabic diacritics and line breaks, pagination, empty/error/retry states, and narrow/desktop layout. Type unsaved editor changes, inspect multiple revisions, and confirm the draft remains unchanged. Verify an unauthorized session is rejected by the protected route, browser network inspection shows no POST/PATCH/write request during inspection, and existing editor save/stale-conflict regression behavior remains unchanged. Do not restore, roll back, publish, unpublish, archive, deploy, modify production content, commit, push or begin Stage 5F.

### 5E.4 Integration and final acceptance

Manual browser acceptance completed for the preserved editor flow:

- Live Arabic preview and empty-state behavior passed.
- All four saved revisions rendered in descending chronological order.
- The current saved revision indicator was correct.
- Historical revision selection rendered accurate immutable snapshots.
- Historical category/source metadata, action and masked actor information were correct.
- Historical preview was clearly read-only.
- Unsaved editor changes remained intact while switching between historical revisions.

Automated isolated verification completed with the Firestore emulator fixture in `tests/devotional-admin-api.test.mjs`:

- Created an approved baseline and twelve subsequent edits, then walked all revision pages with `pageSize=5`; concatenated pages matched the complete deterministic descending history, with unique revisions and correct opaque cursor continuation.
- Admin and superadmin revision reads returned successfully; missing authentication returned 401 and an authenticated non-admin returned 403. Invalid cursors returned 400.
- The approved baseline and latest current revision were both identifiable from the fixture and history; Arabic content remained exact.
- Entry content, current/published revision references, publication status, revision count and audit count were snapshotted before and after history inspection and remained identical. No write request or database mutation occurred during history reads.
- Existing devotional database, protected admin API and Firestore security suites passed: 3 files, 0 failed, 0 skipped.
- Targeted ESLint for devotional editor/history/preview code and the focused admin API test passed.
- Production build passed, including devotional editor and revision API routes.
- `git diff --check` passed.

The loading, empty, error and retry branches, and on-demand fetch guard, were also source-reviewed against the isolated component implementation: the collapsed section does not call the API, first expansion fetches once, empty results render an explicit state, failures render retry, and pagination exposes a separate loading state. No component-test harness exists in the repository, so those UI state branches were not separately mounted in an automated browser test; the supplied manual acceptance covered the rendered history interaction and snapshot behavior.

SC-002 Stage 5E is accepted. The unpublished production smoke-test draft `dv_f9fa9066-acc2-44dd-ae1f-47e9792578cb` was preserved unchanged for Stage 5F. No production revisions, deployments, commits, pushes, restoration/rollback/publication controls or Stage 5F work were performed. Remaining limitation: runtime automation for transient loading/error/retry UI states would require adding a component-test harness; the implementation is covered by source-path review and the protected emulator/API tests above.

## SC-002 Stage 5F.1 — Publication and lifecycle workflow audit

Stage 5F.1 was an audit and planning stage only. No application functionality, index, rule, deployment, commit or push was changed. The production smoke-test draft was not modified during the audit; its later unintended approval during Stage 5F.2 browser testing is recorded below, and no release was activated.

### Audit findings

#### Approval and release are separate authoritative steps

The existing backend has two distinct publication gates:

1. `POST /api/admin/devotionals/{contentId}/lifecycle` with `action: "publish"` delegates to `publishDevotionalRevision()`. It requires the exact saved `expectedContentRevision`, changes the entry status to `published`, and sets `publishedRevision` to that revision. This is explicit approval of one immutable revision; it does not change the public catalog or release pointer.
2. `POST /api/admin/devotionals/releases` delegates to `generateDevotionalPublicationRelease()`. It captures only entries whose status is `published`, dereferences each entry's `publishedRevision`, validates the approved snapshot and category metadata, writes immutable release items, verifies the digest, and atomically activates the release by updating `devotional_catalog/current`. This is public release activation.

The public manifest and snapshot readers use only the active catalog pointer and active release items. They do not read editable devotional documents directly. A draft, an unapproved revision or a `built`/`failed` release therefore cannot become public through a partial or accidental path.

#### Revision separation and editing published content

- `contentRevision` identifies the latest saved editable revision.
- `publishedRevision` identifies the separately approved revision, or `null` for never-approved content.
- Editing a published entry creates a new revision and changes `contentRevision` while retaining the previous `publishedRevision`. The current entry remains `published`, but the administration projection becomes `unapproved_changes` until the new revision is explicitly approved.
- The active release continues serving the previously released approved snapshot. A release cannot capture the unapproved edit because generation reads the immutable `publishedRevision`.
- Approving the new revision updates `publishedRevision`; public availability still does not change until a new release is generated and activated.
- Unpublication removes the entry from the next generated release but does not retroactively mutate the currently active immutable release. A new release must be generated to make the removal public. Archival/restoration follow the same release-boundary rule.

#### Lifecycle operations and permissions

| Operation | Existing helper/route | Allowed roles | Required reference and result |
|---|---|---|---|
| Approve/publish revision | `publishDevotionalRevision()` through `/lifecycle` | `admin`, `superadmin` | Exact current `expectedContentRevision`; sets status `published` and `publishedRevision` to that revision. |
| Unpublish | `unpublishDevotionalEntry()` through `/lifecycle` | `admin`, `superadmin` | Exact current `expectedContentRevision`; sets status `unpublished`, retains the approved reference until a later restore clears it. |
| Archive | `archiveDevotionalEntry()` through `/lifecycle` | `admin`, `superadmin` | Exact current `expectedContentRevision`; sets status `archived`. |
| Restore | `restoreArchivedDevotionalEntry()` through `/lifecycle` | `admin`, `superadmin` | Exact current `expectedContentRevision`; transitions archived content to `draft` and clears `publishedRevision`, requiring new approval before future release. |
| Generate and activate release | `generateDevotionalPublicationRelease()` through `/releases` | `admin`, `superadmin` | Client-supplied validated `operationId`; captures approved published entries and atomically updates the current release pointer. |

Every lifecycle mutation is transactionally checked against the current entry. A stale expected revision returns `409 STALE_REVISION` with safe expected/actual references. Invalid transitions are rejected; repeated achieved lifecycle operations return an unchanged result. Lifecycle operations audit the actor, revision and status transition, and increment the approval epoch used by release activation.

#### Release operations, concurrency and failures

Release generation uses a validated `operationId` as an idempotency key. Reusing an existing operation returns the existing operation/release rather than creating another release. Concurrent generation allocates unique monotonic release numbers; activation compares the captured `sourceApprovalEpoch` and supersedes an obsolete or duplicate digest instead of replacing a newer/different active release.

The sequence is: create `building` release and operation records transactionally; capture approved source; write release `items` in bounded batches; validate item count and digest; mark the release `built`; then activate in a transaction. A generation or activation error marks the candidate release and operation `failed` while leaving the prior active pointer intact. The existing recovery route can resume `building`/`built` operations or retry failed operations with a new ID, but recovery is deliberately reserved for Stage 5G UI. Rollback and rebase are also Stage 5G concerns and must not appear in the Stage 5F controls.

#### Existing authoritative status labels and interface gap

`src/lib/devotionalAdmin.js` derives the authoritative `publicationState` from the entry, approved revision and active release item. `DevotionalStatusBadge` renders:

- `Draft`
- `Published`
- `Published with unapproved changes`
- `Approved, awaiting release`
- `Unpublished`
- `Archived`

The list already explains that labels come from the server projection. `DevotionalEditor` currently edits only content and intentionally has no lifecycle controls. No separate publication/release interface exists yet. Stage 5F must therefore present approval and release generation as separate explicit administrator actions; a single “Publish” button must not combine them.

### Production index audit

The repository contains the required devotional composites for the current workflows: deterministic devotional listing (`categoryId`, `displayOrder`, `contentId`), filtered listing (`status`, `categoryId`, `displayOrder`, `contentId`) and revision history (`createdAt DESC`, `revisionId DESC`). The 5E production audit recorded the revision composite as `READY`, bringing the deployed total to 25 composites, with the approved 12 long-text field exemptions preserved.

Current publication queries do not identify a missing production composite: release generation uses an equality filter on `devotionals.status`, reads known release item documents, and lists releases/operations with single-field `createdAt` ordering. No additional index deployment is proposed for Stage 5F. Any future query/filter change must be audited separately before deployment.

### Affected files and dependencies for implementation

The audit found these existing contracts to reuse:

- `src/lib/devotionalPublication.js` — lifecycle transitions, approval epoch, approved-revision capture, release digest, bounded item batches, idempotent operation records, atomic activation and failure marking.
- `src/lib/devotionalDatabase.js` — saved revision creation, exact `contentRevision` concurrency checks and immutable entry projections.
- `src/lib/devotionalAdmin.js` — verified admin actor, safe release/operation projections, authoritative `publicationState` derivation and private error responses.
- `src/app/api/admin/devotionals/[contentId]/lifecycle/route.js` — protected publish/unpublish/archive/restore endpoint.
- `src/app/api/admin/devotionals/releases/route.js` and `[releaseId]/route.js` — protected release generation and read-only status endpoints.
- `src/components/devotionals/DevotionalEditor.jsx` — dirty-state, saved revision and stale-conflict behavior to preserve while adding controls.
- `src/components/devotionals/DevotionalList.jsx` and `DevotionalStatusBadge.jsx` — list navigation and authoritative status presentation to extend without client-side status inference.

Planned Stage 5F UI additions/changes are limited to the admin devotional surface: a lifecycle/approval control component, a release status/confirmation component, and composition changes in the editor/list. They must continue using `authenticatedFetch` and the existing routes; no client Firestore access, public reader change or Stage 5G recovery/rollback/rebase route is required.

### Proposed administrator workflow

The proposed UI reuses the existing protected routes, authenticated fetch path, server projection and optimistic concurrency references.

#### 5F.2 Publication controls

Add a read-only “Approval and publication” panel to the existing editor/list context.

- Show saved revision, approved revision, current status and public release state separately.
- If the editor is dirty, disable approval actions and explain that changes must be saved first; never submit unsaved form values for approval.
- For a draft or published entry with unapproved changes, provide “Approve saved revision”. The confirmation names the exact revision ID, states that approval changes editorial status but does not activate a public release, and requires an explicit confirmation.
- Submit the server-loaded `contentRevision` as `expectedContentRevision`; disable the action while pending, preserve stale edits on failure, and offer an explicit reload/review path after `STALE_REVISION`.
- Generate a stable client operation ID only for an explicit release-generation intent, disable duplicate submission, and do not reuse lifecycle controls to create releases.

#### 5F.3 Unpublication, archival and restoration

Use a separate lifecycle menu with status-appropriate actions and confirmation dialogs.

- “Unpublish” explains that the entry will be excluded from the next release, while the currently active public release remains unchanged until that release is replaced.
- “Archive” explains that the entry leaves future approved content management and is not included in later releases.
- “Restore to draft” explains that archival is cleared, the approved revision reference is cleared by the existing backend, and fresh approval is required.
- Show the exact current revision in each confirmation, require a second confirmation for destructive/visibility-changing actions, disable while pending, and surface stale/invalid-transition errors without changing local draft state.
- Do not add restore-to-published, rollback, release recovery or rebase actions; those remain explicit Stage 5G scope.

#### 5F.4 Publication status and release feedback

Extend the existing authoritative badge/list context with a release panel, not a merged lifecycle state.

- Display current active release number/ID, content count, digest/status and last activation metadata from safe `GET /releases` projections.
- Show a release readiness summary: approved entries included, entries with unapproved changes, drafts/unpublished/archived entries excluded, and the approval epoch/revision snapshot used for generation where safe.
- Offer “Generate and activate release” only as an explicit action after a confirmation summary. The summary must state that only approved revisions are included and that unsaved/unapproved changes remain out of the release.
- Show `building`, `built`, `active`, `superseded` and `failed` operation states with bounded failure codes and a clear “previous active release remains live” message on failure.
- Keep recovery, retry-failed-operation, rollback and rebase controls hidden/reserved for Stage 5G. Stage 5F may link to the operation detail/read-only status but must not expose mutation controls for those flows.

#### 5F.5 Integration and acceptance

Integrate the controls with the existing editor/list without adding client Firestore access or changing public readers. The acceptance fixture must contain a draft, an approved-but-not-released entry, a released entry with an unapproved edit, an unpublished entry and an archived/restored entry.

Acceptance must prove, using isolated Auth/Firestore emulator fixtures first:

- approval and release generation are separate actions;
- dirty/unsaved content cannot be approved or released;
- only the explicitly approved revision is captured in a release;
- drafts and unapproved edits never appear in public snapshots;
- unpublish/archive take effect publicly only after a subsequent release activation;
- restore clears approval and requires re-approval;
- stale revision conflicts preserve local edits;
- duplicate lifecycle/release submissions are idempotent or blocked;
- failed generation/activation leaves the previous public pointer intact;
- admin and superadmin permissions match the existing contracts, while ordinary users are rejected;
- status labels match the authoritative server projection;
- no rollback, recovery or rebase controls are exposed in Stage 5F;
- existing editor, list, public manifest/snapshot, publication, security, ESLint, build and diff checks remain green.

### 5F.1 audit status and approval gate

The publication and lifecycle audit is complete. The backend contracts are sufficient for the planned controls; the principal UI safety requirement is to keep saved-revision approval and public release activation visibly and operationally separate. No missing production index is known for the audited workflows. Stage 5F.2 implementation requires project-owner approval of the proposed confirmation language, role matrix, release failure presentation and the boundary that recovery/rollback/rebase remain in Stage 5G.

## SC-002 Stage 5F.2 — Individual publication approval control

Stage 5F.1 was approved for implementation. Stage 5F.2 adds only the individual saved-revision approval control; release generation/activation remains deferred to Stage 5F.4. No unpublication, archival, restoration, recovery, rollback or rebase control was added.

Implementation:

- `src/components/devotionals/DevotionalEditor.jsx` now renders a “Publication approval” panel on existing-entry editors with the administrator terminology `Save draft`, `Approve for publication`, `Approved — awaiting release`, and `Published`.
- Approval calls the existing protected `POST /api/admin/devotionals/{contentId}/lifecycle` route with `{ action: "publish", expectedContentRevision: contentRevision }`. It never sends form values and never creates a release.
- The approval button is disabled for new entries, while saving/approving, when the editor is dirty, when no saved revision is available, and when `contentRevision === publishedRevision` (already approved). The existing live preview, save flow, conflict handling and read-only revision history remain unchanged.
- Approval requires the exact suggested confirmation: “Approve this saved revision for publication? It will become publicly available only after a new library release is activated.”
- Successful lifecycle responses refresh the editor’s authoritative `contentRevision`, `publishedRevision` and status fields and show `Approved — awaiting release`. Previously published entries with a newer unapproved edit explain that the existing approved public version remains unchanged until approval and a separate release activation.
- Stale, unauthorized, expired-session, duplicate and general server failures are handled without replacing local form data. A duplicate approval is also idempotently handled by the existing backend unchanged response.

Focused isolated emulator verification:

- Draft approval succeeded and returned `status: published` with `publishedRevision` equal to the exact requested saved revision.
- Repeating approval for the same already-approved revision returned the existing unchanged result; no redundant approval mutation occurred.
- Editing a previously approved/published entry, approving with the old revision was rejected with `409 STALE_REVISION`, and approving the new saved revision succeeded.
- Admin and superadmin approval access succeeded; missing authentication returned 401 and an ordinary user returned 403.
- The active catalog pointer and release item remained unchanged before and after approving a newer revision. Public content therefore remains on the prior release until a later release activation.
- `tests/devotional-admin-api.test.mjs` adds the focused protected approval/public-release isolation test.

Verification passed:

- Targeted ESLint for devotional editor components and the focused admin API test — passed.
- Devotional admin API, database, publication, public reads, security and validation suites — 6 files passed, 0 failed.
- Production build — passed; devotional editor and lifecycle routes compiled successfully.
- `git diff --check` — passed.
- During manual browser testing, the production smoke-test revision was approved outside the intended read-only test. It displayed the expected `Approved — awaiting release` state and no library release was activated. This was an unintended production approval and is recorded explicitly here; no deployment, commit or push was performed.

Manual Stage 5F.2 browser verification recorded: the approval control rendered correctly; the production smoke-test revision was approved during manual testing; `Approved — awaiting release` displayed correctly; saved and approved revision IDs matched; redundant approval was disabled; and no library release was activated. The production approval occurred outside the intended read-only test and must not be repeated. Remaining isolated/manual checks are limited to confirmation cancellation, dirty-form blocking, stale approval preservation, list refresh and unauthorized UI access; do not activate a release or perform further lifecycle mutation on the production smoke-test draft.

## SC-002 Stage 5F.3 — Unpublication, archival and restoration controls

Stage 5F.3 adds only individual lifecycle controls to the existing editor. It reuses the protected lifecycle endpoint and Stage 4 transition rules; release activation remains deferred to Stage 5F.4, and recovery, rollback and rebase remain Stage 5G scope.

Implementation:

- `src/components/devotionals/DevotionalEditor.jsx` now shows `Unpublish` only for published entries, `Archive` for published or unpublished entries, and `Restore to draft` only for archived entries.
- Each action requires explicit confirmation. Confirmations explain that an already active public release remains unchanged until a new release is activated; archival is recoverable and preserves content/revision history; and restoration clears approval without automatically approving or publishing.
- Actions are disabled while the form is dirty, saving, approving or another lifecycle request is pending. Requests contain only the action and the exact saved `expectedContentRevision`; no form values are sent.
- Successful responses refresh `contentRevision`, `publishedRevision` and entry status from the authoritative server response. The editor preserves the existing Arabic preview, editing behavior and revision history.
- Stale revision, unauthorized, expired-session, invalid-transition and general server failures are surfaced without replacing local editor content. Repeated backend lifecycle operations remain idempotent through the existing helper.

Isolated Firestore emulator verification:

- Invalid draft unpublish was rejected with `INVALID_TRANSITION`.
- Published content was unpublished, retaining its approved revision; it was then archived and restored to `draft`, with `publishedRevision` cleared on restore.
- Revision history count remained unchanged across unpublish, archive and restore; no revision documents were created or deleted.
- The active catalog pointer and existing release item remained unchanged after unpublish, proving that removing approval does not immediately alter an already active public release.
- Admin and superadmin lifecycle access succeeded, while existing protected route authorization coverage rejects missing and ordinary-user access.
- Existing valid/invalid lifecycle, stale-revision, publication, public-read, database, security and validation fixtures passed.

Verification passed:

- Targeted ESLint for devotional components and the focused protected admin API test — passed.
- Relevant devotional regression suites — 6 files passed, 0 failed.
- Development-server check completed before build; no Next dev/start process was running, so the production build used the available `.next` directory without concurrent build use.
- Production build — passed.
- `git diff --check` — passed.
- No production smoke-test lifecycle action was performed in this implementation pass. No release activation, deployment, commit or push occurred.

Remaining manual acceptance checks for Stage 5F.3: in an isolated authenticated admin session, verify each confirmation can be cancelled without a request; dirty editor changes disable all lifecycle buttons; published/unpublished/archived entries expose only the appropriate actions; unpublish and archive warnings distinguish the active release from future releases; archive/restore preserve revision history; restore shows `Draft` with no approved revision; stale and unauthorized errors preserve local edits; and preview/history remain intact. Do not archive or otherwise modify the production smoke-test entry until separately authorized during browser verification. Stage 5F.4 release activation controls remain deferred.

### Stage 5F.3 focused usability improvement — confirmation modals and unpublished reapproval

Manual browser verification had already confirmed that unpublication succeeds and the entry displays `Unpublished`. This follow-up replaces native lifecycle confirmations and corrects the approval eligibility edge case without changing the backend contract.

Implementation:

- Reused and extended the existing admin `ConfirmationDialog` in `src/components/hijri-admin/controls.jsx`. It now restores focus to the triggering control after dismissal, preserves native modal Escape handling, supports action-specific confirm styles/labels, disables both buttons while processing and displays a loading label.
- `src/components/devotionals/DevotionalEditor.jsx` now uses the styled modal for approval, unpublication, archival and restoration. Each action retains its existing title/description wording, exact revision safeguard and lifecycle request. Cancel/Escape only closes the modal and never calls a mutation.
- Approval eligibility now allows `Approve for publication` when an entry is `unpublished` even if `contentRevision === publishedRevision`. This matches the existing backend transition from `unpublished` to `published`; already approved `published` and archived entries remain protected from redundant approval.
- Duplicate submissions are blocked while the modal action is processing. Existing dirty-form protection, stale errors, preview, revision history and authoritative status refresh remain intact.

Focused isolated verification:

- The protected emulator lifecycle test now unpublishes an approved entry, reapproves it successfully with matching saved/approved revision references, then archives and restores it.
- Invalid draft unpublication, authorization, public-release isolation and revision-history preservation continue to pass.
- Relevant devotional suites: 6 files passed, 0 failed.
- Targeted ESLint for devotional components, the shared confirmation control and focused admin API coverage passed for configured paths; the shared controls file is outside the repository’s normal ESLint target and reports only the existing ignore warning when invoked directly.
- Production build passed with no development server running; `git diff --check` passed.
- No production data, release pointer or active release was modified; Stage 5F.4 remains deferred.

Remaining manual checks: open each approval/unpublish/archive/restore modal in an isolated admin session; verify title, description, action-specific styling, focus placement/return, Escape and Cancel dismissal, and no network mutation on cancellation. Verify the loading state blocks duplicate confirmation, dirty editor changes disable lifecycle actions, an unpublished entry with matching revision IDs can be reapproved, and Arabic preview/history remain unchanged. Do not modify the production smoke-test entry, activate a release, deploy, commit or push.

### Stage 5F.3 draft archival workflow adjustment

Manual browser verification confirmed custom confirmation modals, successful unpublication, reapproval availability after unpublication, successful archival, and restoration to `Draft` with the approved revision cleared. It also exposed that draft entries could not be archived directly, which is needed for Stage 6 Excel bulk-import cleanup of unwanted or duplicate drafts.

Audit and implementation:

- The existing transition validator allowed `draft -> published` but not `draft -> archived`, and it required every archived entry to have a `publishedRevision`. Those rules were narrowed so archived entries may have `publishedRevision: null`, while unpublish and publish requirements remain unchanged.
- `draft -> archived` is now an allowed transition. The existing transactional lifecycle helper still checks the exact `expectedContentRevision`, writes the lifecycle audit event, preserves the content and revisions, and never creates an approval reference.
- `archived -> draft` remains the existing restoration path and leaves `publishedRevision: null`, requiring fresh approval before publication.
- The editor now offers `Archive` for draft, published and unpublished entries, reusing the existing styled confirmation modal. Modal descriptions no longer repeat their titles, and the archive loading label is `Archiving…`.
- Release generation continues to capture only `status: published` entries, so archived drafts are excluded without any release or public-reader changes.

Focused emulator verification:

- A draft archived successfully with its exact current revision, `publishedRevision: null`, unchanged revision-history count and preserved content.
- A release generated after archival contained zero items and did not include the archived draft.
- The archived draft restored successfully to `draft` with no approved revision and unchanged revision history.
- Existing invalid-transition, authorization, stale-revision, publication, public-read, lifecycle and regression suites passed: 6 files, 0 failures.
- Targeted ESLint passed for configured touched paths; the shared reusable confirmation file remains outside the repository’s ESLint target and reports only its existing ignore warning when invoked directly.
- `git diff --check` passed.

Remaining manual checks: in an isolated admin session, confirm draft entries expose Archive, cancellation/Escape causes no mutation, the modal has no duplicated title text, and draft archival/restoration preserves Arabic preview and revision history. Confirm dirty drafts cannot be archived and ordinary users remain rejected. No production data, release activation or Stage 5F.4 work was performed.

### Stage 5F.3 final acceptance

Manual browser verification completed:

- Unpublication succeeded.
- Reapproval became available after unpublication.
- Archival succeeded.
- Restoration returned the entry to `Draft` and cleared its approved revision.
- Direct draft archival succeeded.
- Custom confirmation modals rendered correctly with corrected non-duplicated descriptions.

Read-only production inspection completed for `dv_f9fa9066-acc2-44dd-ae1f-47e9792578cb`:

- Current status is `archived`.
- `publishedRevision` is `null`.
- The original content and revision history remain retained. Four revision documents are present, including the original creation revision, the original edited revision, and two later manual-test edits; no revision documents were deleted. Arabic content remains present with the original multiline/diacritic text.
- Eleven audit records are present, including creation, edits, publication, unpublication, restoration and archival lifecycle events.
- The archived entry is ineligible for future release generation because release capture selects only entries with `status: published`; its approved reference is also null.
- `devotional_catalog/current` is absent, zero active publication releases were found, and no active release item references this entry.
- No production release was generated or activated during inspection.

The original creation and first edited snapshots retain the documented original English/Kannada/source metadata. The current entry’s English/Kannada/source fields reflect later manual browser edits and are retained as later revision snapshots; this was observed read-only and was not corrected or overwritten.

Acceptance review separation:

- Automated: six isolated devotional emulator suites passed with 0 failures, including draft archive → restore, release exclusion, lifecycle authorization/transition rules, revision preservation and public-release isolation. Targeted ESLint passed for configured touched paths, the production build passed, and `git diff --check` passed.
- Manual: the lifecycle and modal behaviors listed above were confirmed in the browser. The archived production test entry is retained for audit purposes.
- Source-reviewed: modal Cancel/Escape handlers only clear confirmation state; mutations occur only from the explicit confirm handler. Dirty-form guards disable approval and lifecycle actions, while loading guards prevent duplicate submissions. No release activation, recovery, rollback or rebase control is present.

SC-002 Stage 5F.3 is accepted. The archived production smoke-test entry must remain retained for audit purposes. No production data was modified, no release was activated, and Stage 5F.4 has not begun.

### SC-002 Stage 5F.4 — Library release controls and feedback

Implementation completed for the library release dashboard controls. The existing two-step lifecycle remains intact: individual entries are approved first, then an administrator explicitly generates and activates a whole-library release through the existing protected release API.

Affected files:

- `src/app/admin/devotionals/page.jsx` adds a server-backed Library publication section, active-release summary, no-active-release state, authoritative readiness counts, styled confirmation, processing/success/failure feedback, retry handling and dashboard refresh.
- `src/lib/devotionalAdmin.js` extends the protected release summary with active release category counts, activation time and authoritative entry readiness counts. Draft, unpublished, archived and unapproved states are projected from the same active-release data used by the entry dashboard.
- `tests/devotional-admin-api.test.mjs` adds coverage for active release metadata, category counts, readiness and admin-only release-status access.

Workflow details:

- The confirmation explicitly states that `Publish library update` affects the entire devotional library, not the selected category, and only approved eligible revisions are included.
- The browser supplies one operation ID per submission and disables the control while an operation is building or built. Existing server-side idempotency, approval-epoch checks, rollback/rebase lock checks and transaction concurrency safeguards remain authoritative.
- A lost response triggers a status refresh against the operation ID. The UI reports the known operation state or an uncertain outcome and does not silently start a second release. Recovery, rollback and rebase controls remain absent and reserved for Stage 5G.
- Successful activation refreshes release metadata and the devotional entry list, causing authoritative entry publication labels to update. Failed generation or activation continues to preserve the previous active catalog pointer under the existing backend contract.

Verification:

- Source review: the release route remains protected for `admin` and `superadmin`; no release activation, recovery, rollback or rebase controls were added outside the existing contract. The UI has no category-scoped publication path and does not publish drafts, unsaved edits, unapproved revisions, unpublished entries or archived entries.
- Targeted ESLint passed for `src/app/admin/devotionals/page.jsx`, `src/lib/devotionalAdmin.js` and `tests/devotional-admin-api.test.mjs`.
- The production build passed after confirming no Next development or start server was running.
- `git diff --check` passed.
- The existing six-file devotional test command completed without assertion failures when run without emulator configuration; those tests are skipped in that mode and therefore are not counted as emulator verification.
- Isolated Firestore emulator verification was attempted with project `demo-stage5b`, but the emulator could not start because Java is unavailable in this environment (`Could not spawn java -version`). Consequently, first/subsequent release, multi-entry inclusion, exclusion, authorization, duplicate-operation, failure-preservation and authoritative-refresh fixture checks remain pending and are not claimed as passed.

Remaining acceptance checks:

- Run the full release/admin suites against an isolated Firestore emulator after Java is available, including first and subsequent releases, multiple approved entries, approved-edit exclusion, unpublished/archive exclusion, authorization, duplicate/concurrent operations and failed-release preservation.
- Complete manual admin browser verification of the empty state, active release metadata/category counts, awaiting-release indicator, confirmation cancellation/Escape, processing feedback and post-activation status refresh using non-production fixtures.
- Do not generate or activate a production release. The archived production smoke-test entry remains untouched and retained for audit purposes.

Stage 5F.4 implementation is not yet accepted because the required emulator and browser acceptance checks could not be completed in this environment. Stage 5F.5 has not begun.

### Stage 5F.4 emulator verification update — 2026-12-15

The previously identified Java installation is present and functional:

- `/home/shafee-ee/.jdks/jbr-21.0.11/bin/java` reports OpenJDK/JBR `21.0.11`.
- `JAVA_HOME` was initially unset and system `java` was not on `PATH`.
- The emulator session used `JAVA_HOME=/home/shafee-ee/.jdks/jbr-21.0.11` and prepended its `bin` directory to `PATH`; no permanent system configuration was changed.
- Firestore ran on `127.0.0.1:8080` with the demo project `demo-stage5b`. The Firebase CLI confirmed that demo-project traffic uses emulated services and cannot access non-emulated services. The emulator was stopped cleanly after verification.

Automated isolated-emulator results:

- `tests/devotional-admin-api.test.mjs`: 11 passed, 0 failed, 0 skipped. This includes protected admin/superadmin access, release metadata, category counts, readiness counts, lifecycle/public-release isolation, duplicate/idempotent operation behavior and deterministic revision pagination.
- `tests/devotional-database.test.mjs`: 9 passed, 0 failed, 0 skipped.
- `tests/devotional-publication.test.mjs`: 12 passed, 0 failed, 0 skipped. This covers first and subsequent releases, multiple approved entries, approved-revision selection with newer unapproved edits, lifecycle exclusions, concurrent operations, duplicate operation IDs and failed generation/activation preserving the prior active release.
- `tests/devotional-reads.test.mjs`: 6 passed, 0 failed, 0 skipped, including authoritative public release isolation and status behavior.
- `tests/devotional-security.test.mjs`: 1 passed, 0 failed, 0 skipped.
- `tests/devotional-validation.test.mjs`: 10 passed, 0 failed, 0 skipped.

Combined result: 49 passed, 0 failed, 0 skipped. The suites were run serially (`--test-concurrency=1`) because their emulator fixtures intentionally share a database and reset it between tests. The admin test fixtures were completed with category initialization where release generation is required, and its timestamp assertion now includes nanosecond precision so the deterministic server ordering is checked accurately.

The first concurrent run produced four fixture-interference failures; those were not implementation failures and were eliminated by the serial rerun. No test operation used production Firebase, and no production release or content was modified. `git diff --check` passed after cleanup.

Remaining manual acceptance checks: browser verification of the dashboard empty state, active release metadata/category display, confirmation cancellation/Escape, processing feedback and post-activation status refresh using isolated fixtures. Stage 5F.5 remains not started.

## SC-002 consolidated publication milestone — Stage 5F.5 and Stage 5G

Implementation completed on 2026-12-15 using the existing protected release infrastructure. No production Firebase project was accessed, no production release was generated, and no deployment, commit or push was performed.

Implementation details:

- Added `src/components/devotionals/DevotionalReleasePanel.jsx` and integrated it into the existing devotional dashboard. The panel now presents bounded release history, current release metadata, pending operations, safe failure codes, recovery/resume actions, rollback-lock feedback and explicit rebase controls.
- Release recovery uses `/api/admin/devotionals/releases/recover`. `building`/`built` operations reuse their original operation ID; failed operations require a distinct retry operation ID. The previous active release remains the fallback on failure.
- Rollback uses the existing `/releases/{releaseId}/rollback` route, is rendered only for superadmins and requires a non-empty reason inside the styled confirmation dialog. It creates a newer whole-library release and does not edit drafts or revision history.
- Rebase uses the existing `/releases/rebase` route, requires an explicit acknowledgment dialog and is available only while the authoritative catalog state reports a rollback lock. It does not restore individual entries or approve unsaved content.
- Extended `listAdminReleases()` with a safe rollback-lock projection while keeping actor data and internal failure messages out of the response.
- Extended the shared `ConfirmationDialog` with optional action content and included `src/components/hijri-admin/controls.jsx` in the scoped ESLint configuration. Existing focus management, Escape cancellation, disabled processing state and cancellation-without-mutation behavior remain in place.
- No client Firestore access or new publication mechanism was introduced. Existing role authorization, operation IDs, approval epochs, stale/conflict handling and atomic release activation remain authoritative.

Automated verification:

- Isolated Firestore emulator started with `/home/shafee-ee/.jdks/jbr-21.0.11` and `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`; the emulator was stopped cleanly afterward.
- `tests/devotional-admin-api.test.mjs`: 11 passed, 0 failed, 0 skipped.
- `tests/devotional-database.test.mjs`: 9 passed, 0 failed, 0 skipped.
- `tests/devotional-publication.test.mjs`: 12 passed, 0 failed, 0 skipped, including recovery/idempotency, concurrent release operations, failed generation/activation preservation, rollback and rollback-lock behavior.
- `tests/devotional-reads.test.mjs`: 6 passed, 0 failed, 0 skipped.
- `tests/devotional-security.test.mjs`: 1 passed, 0 failed, 0 skipped.
- `tests/devotional-validation.test.mjs`: 10 passed, 0 failed, 0 skipped.
- Combined isolated regression result: 49 passed, 0 failed, 0 skipped. Suites ran serially with `--test-concurrency=1` to prevent shared fixture resets from racing.
- Targeted ESLint passed for the dashboard, release panel, shared confirmation dialog, admin adapter and API tests; the shared confirmation component is now covered by the repository configuration.
- `npm run build` passed with no Next development or start server running.
- `git diff --check` passed.

Isolated browser acceptance setup:

- Start Firestore with the session-local JBR command documented above and use only a demo project such as `demo-stage5b` with `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`.
- Run the application locally with the same emulator environment and an isolated authenticated admin/superadmin fixture. Do not load `.env.local` credentials against the production project for this check; the cached Firebase CLI still lacks the Auth emulator, so a deterministic authenticated browser fixture or an already-approved local auth harness is required.
- Open `/admin/devotionals` and verify the empty state, release history, pending operation status, `Publish library update`, recovery/resume, superadmin-only rollback, required rollback reason, rollback lock and rebase acknowledgment. Verify Cancel and Escape never issue POST requests, duplicate clicks remain disabled, failed operations preserve the previous release, and entry status labels refresh after activation.
- Use separate admin and superadmin sessions to verify the role matrix. Confirm ordinary users cannot access the dashboard or protected release routes. Keep all fixtures disposable and do not use the archived production smoke-test entry.

Remaining manual acceptance checks are limited to the isolated browser flow above, including visual confirmation of release history/recovery/rollback/rebase feedback and network inspection that all requests remain protected and emulator-bound. Stage 5F.5/5G implementation and automated acceptance are complete; no Stage 5H or Stage 6 work has begun.

### SC-002 Stage 5H browser environment attempt — blocked by isolated Auth

The Firestore emulator was started successfully with JBR 21.0.11 and demo project `demo-stage5b`, but the browser environment was not started because isolated authentication is unavailable:

- `firebase emulators:start --only firestore,auth --project demo-stage5b` reported `auth: Not starting the auth emulator, make sure you have run firebase init` and started Firestore only.
- `firebase.json` has no Auth emulator configuration, and the cached Firebase CLI does not contain a usable Auth emulator package.
- The client Firebase setup does not call `connectAuthEmulator`; its current `.env.local` points to the production Firebase project. Using it would violate the isolated-testing requirement, so no development server was started and no production credential was used.
- No test fixtures were seeded and no browser URL is provided because there is no safe authenticated admin/superadmin session.

Stage 5H is blocked pending an approved isolated Auth emulator or other local authenticated fixture. Do not resolve this by using production credentials. The Firestore emulator was stopped cleanly and the tracked emulator log was restored to its pre-test state.

### Stage 5H isolated browser environment resolved

The local Auth blocker was resolved without changing production authentication behavior:

- `firebase.json` now declares loopback Auth (`9099`), Firestore (`8080`), Storage (`9199`) and Emulator UI services.
- `src/lib/firebaseClient.js` connects Auth, Firestore and Storage emulators only when `NEXT_PUBLIC_FIREBASE_EMULATOR_MODE=true`, and rejects emulator mode unless the project is `demo-stage5b` and the host is loopback. The default path remains unchanged.
- `src/lib/firebaseAdmin.js` binds Admin Auth/Firestore/Storage to emulator environment variables only when `FIREBASE_EMULATOR_MODE=true`, requiring `demo-stage5b` and loopback Auth/Firestore hosts. Emulator mode uses no production credential and a demo storage bucket; production mode still requires the existing service credential and production bucket.
- `.stage5h-seed.mjs` creates the isolated accounts and representative devotional/release fixtures through existing database/publication helpers. It is reusable and does not add application behavior or authorization exceptions.

Current isolated services:

- App: `http://127.0.0.1:3000`
- Auth emulator: `http://127.0.0.1:9099`
- Firestore emulator: `127.0.0.1:8080`
- Storage emulator: `127.0.0.1:9199`
- Emulator UI: `http://127.0.0.1:4000`
- Project: `demo-stage5b`

Local-only browser credentials:

- Admin: `stage5h-admin@example.test` / `Stage5H-local-only-2026!`
- Superadmin: `stage5h-superadmin@example.test` / `Stage5H-local-only-2026!`

Seeded fixtures include approved released entries, an unapproved edit, approved-awaiting-release content, unpublished and archived entries, two active-release generations, a failed operation (`stage5h-failed-release`), release history and an active rollback lock with a rollback release. No production credentials, project, data or release were used.

The local app was smoke-verified with an emulator-issued admin token: Auth sign-in returned 200 and `/api/admin/devotionals/releases` returned 200 with the seeded release data. The development server is running with explicit emulator environment overrides; do not remove them or substitute `.env.local` production values during Stage 5H browser testing.

### Stage 5F.3 status inconsistency investigation and correction

Manual browser verification exposed a regression after the Stage 5F.3 controls were added: reopening the production smoke-test editor showed `Published` even though no library release had been activated. The cause was confirmed as a mismatch between two existing status paths, not a lifecycle mutation:

- The dashboard calls `listAdminDevotionals()` and renders the derived `publicationState`, which compares the entry's approved revision with the active release item.
- The individual editor GET route previously returned only raw entry data from `getDevotionalEntry()`, and the editor mapped raw `status: "published"` directly to `Published` after a reload. Its transient post-approval state was lost on reopening.

Read-only production inspection on 2026-12-15 confirmed the raw entry and catalog state without invoking any write or lifecycle operation:

- Smoke-test entry `dv_f9fa9066-acc2-44dd-ae1f-47e9792578cb`: `status: published`, `contentRevision: rev_9608b3a8-b16e-4ca5-a3b8-4fb52665c1c7`, `publishedRevision: rev_9608b3a8-b16e-4ca5-a3b8-4fb52665c1c7`.
- `devotional_catalog/current`: absent; no current release pointer, active release or release item exists for this entry.
- Therefore the authoritative state is `approved_awaiting_release`, not public `current`/`Published`.

Correction:

- `src/lib/devotionalAdmin.js` now exposes `readAdminDevotional()`, using the same active-release projection as the dashboard for an individual entry.
- `src/app/api/admin/devotionals/[contentId]/route.js` now returns that authoritative `publicationState` and safe current-release summary.
- `src/components/devotionals/DevotionalEditor.jsx` maps `approved_awaiting_release`, `current`, `unapproved_changes`, `unpublished` and `archived` consistently after initial load while retaining raw lifecycle status for action availability.
- `tests/devotional-admin-api.test.mjs` now reopens an approved entry with no active release and asserts `publicationState: "approved_awaiting_release"`.

No production data was changed and no release was activated. The remaining browser check is to reopen the smoke-test editor read-only and confirm it now displays `Approved — awaiting release`, matching the dashboard; no further production lifecycle action is authorized in this pass.

### Stage 5H workflow restoration — 2026-12-16

Stage 5H isolated browser testing is stopped and the normal local development workflow is restored. The outstanding manual publication acceptance checks are deferred:

- Verify the devotional dashboard empty state, release history, active-release metadata and category counts with isolated fixtures.
- Verify confirmation cancellation/Escape, duplicate-click protection, processing feedback and post-activation status refresh.
- Verify recovery/resume, superadmin-only rollback, required rollback reason, rollback lock and rebase acknowledgment.
- Verify admin/superadmin authorization boundaries and that all browser requests remain emulator-bound during the isolated flow.
- Reopen the smoke-test editor read-only and confirm it displays `Approved — awaiting release` consistently with the dashboard.

No additional tests or builds were run during workflow restoration. No application features were reverted and no production data or release was modified.

### SC-002 Stage 5 checkpoint — automated verification and deferred acceptance

The completed Stage 5 devotional administration implementation and its isolated emulator verification are included in the SC-002 checkpoint. Automated verification passed 49 tests with 0 failures and 0 skips. The remaining manual publication acceptance checks are deferred until final integration; they must use isolated fixtures and must not use production credentials or activate a release during this checkpoint.

## SC-002 Stage 6 — Excel bulk importer — accepted and closed

Stage 6 adds the consolidated devotional content-entry workflow for the expected initial library of approximately 331 entries. It reuses the existing workbook template, category definitions, validation, server-only database helpers, protected admin authorization and immutable revision/audit infrastructure. Imported content is always created as a `draft`; the importer never approves, publishes, activates a release or writes to unrelated collections.

### Implementation

- `src/lib/devotionalWorkbook.js` now reads the existing `Devotional Entries` worksheet, requires the six locked headers, enforces the `.xlsx`/10 MB/1,000-row limits, preserves supplied text values including leading/trailing whitespace, Unicode, diacritics and line breaks, and reports row-numbered validation errors for required fields, categories, Arabic cell size and positive display order.
- `src/lib/devotionalImporter.js` builds a read-only preview against existing devotional entries, identifies exact normalized-content duplicates and potential category/heading/source matches, and requires explicit row selection for the final import. Exact duplicates are blocked; potential duplicates may be imported only as explicitly acknowledged new drafts. Existing entries are never overwritten or updated by bulk import.
- `src/app/api/admin/devotionals/import/route.js` provides protected `preview` and `commit` multipart actions. The commit revalidates the workbook and selection server-side, uses a client-generated `imp_…` idempotency key, records import row results, and safely returns the prior result for a repeated completed submission.
- `src/app/api/admin/devotionals/import/template/route.js` provides the protected downloadable copy of the standard template.
- `src/components/devotionals/DevotionalBulkImport.jsx` adds the dashboard Bulk upload action, template download, validation preview, invalid-row error display, Arabic preview, duplicate acknowledgment, explicit confirmation, progress/status feedback and post-import dashboard refresh.
- `src/lib/devotionalDatabase.js` records import IDs on created entries/revisions/audit events and stores per-import row claims so retries cannot silently create duplicate drafts.

### Verification

- Focused importer and workbook verification against the isolated `demo-stage5b` Firestore emulator: 9 passed, 0 failed.
- Existing protected devotional admin API regression against the isolated emulator: 11 passed, 0 failed.
- Targeted ESLint for the importer, workbook, admin adapter/database, routes, component and focused test: passed.
- `npm run build`: passed; the dashboard and both protected import routes compiled successfully.
- `git diff --check`: passed.

### Manual acceptance — completed 2026-12-16

Manual acceptance confirmed the following in the restored local administration workflow:

- The protected template download works and exposes all eleven category dropdown options.
- The generated workbook opens and remains usable in LibreOffice.
- Workbook validation and row-level preview work, including invalid-row reporting and duplicate review.
- English, Kannada and Arabic values are preserved, including the accepted multiline/diacritic content.
- A selected workbook row was imported successfully as a draft only.
- Exact duplicate detection blocks the duplicate row.
- The imported entry was archived successfully and remains retained with its history.
- No active public release exists; the imported entry is not publicly represented.

The following read-only production verification was then performed against project `alansarweekly-a8d84`:

- Import `imp_bd046a2c-5c5f-4d05-a91b-45a859a69658` is `completed`, with one selected row and one created entry.
- The import row claim for workbook row 2 points to `dv_fa0efb89-dce3-4a0f-8cc8-3596594dc5ef` and revision `rev_17596133-f92e-453d-a99e-651ea4cb4d5b`.
- That entry is `archived`, has `publishedRevision: null`, and retains one creation revision.
- The entry has two audit records: `devotional_created` and `devotional_archived`.
- `devotional_catalog/current` does not exist and `devotional_catalog/state.rollbackLock` is null, so no active public release or rollback lock is present.

An externally generated test workbook still has an unresolved `.xlsx` compatibility issue with the importer. Its producing application/format difference and the precise failing workbook feature were not isolated during acceptance. The generated template and LibreOffice round-trip are accepted; compatibility hardening for that external workbook is deferred as noncritical to final integration.

The following noncritical manual checks are also deferred to final integration: repeated browser submission/idempotency feedback, ordinary-user rejection in the browser, and confirmation that Q&A, Articles, DigiPaper and other unrelated collections remain untouched during the browser flow. No production content should be used for those checks.

### Closed scope and final-integration follow-up

Stage 6 is closed for the accepted implementation and manual scope. Imported content remains draft-first, exact duplicates remain blocked, potential duplicates require explicit acknowledgment, and the importer never approves, publishes or activates a release. Final integration may address the external workbook compatibility issue and the deferred noncritical browser checks; Stage 7 must not be started as part of those checks.

### Historical manual acceptance instructions

Using an isolated authenticated admin/superadmin fixture, open `/admin/devotionals` and verify:

1. `Download Excel template` returns `SC-002-devotional-content-template.xlsx`; the workbook has the six expected columns and eleven-category dropdown.
2. Upload a workbook containing valid rows, an invalid row, an exact duplicate and a potential duplicate. Confirm row numbers, actionable errors, Arabic whitespace/line breaks, blocked exact duplicate status and the explicit potential-duplicate acknowledgment.
3. Uncheck an invalid/problematic row, acknowledge one intentional potential duplicate, confirm the import, and verify the selected rows appear as drafts with revision history and audit records.
4. Confirm no imported entry is approved/published and no public release is activated. Refresh the dashboard and verify the new drafts appear.
5. Submit the same import action twice or repeat the browser confirmation during processing; verify only one set of drafts is created and progress/success/failure feedback remains clear.
6. Verify ordinary users are rejected by both import endpoints and that existing Q&A, Articles, DigiPaper and unrelated collections remain untouched.

Do not use production credentials, upload real religious content during acceptance, approve/publish imported rows, activate a release, deploy, push, commit or begin Stage 7 as part of these checks.

## SC-002 Stages 7–9 — Offline devotional library and shared Arabic reader implementation

Stages 7–9 were implemented locally as one integration batch without changing the administration, importer, publication, Qibla, authentication or Android navigation paths.

### Implementation

- `src/lib/devotionalLocalStore.js` provides a separate IndexedDB database for published devotional generations, reader state and the active-generation pointer. Snapshot validation happens before the read/write transaction that advances the pointer, so a failed or interrupted replacement leaves the last valid generation active.
- `src/app/app/features/devotionals/useDevotionalLibrary.js` reads the last local snapshot first, checks the public manifest in the background, downloads the exact advertised release, validates its identity/count/digest metadata and activates it atomically. Offline use, failed synchronization and application restarts retain local content.
- `/app/library` provides the mobile devotional library with the Quran entry point, all eleven localized categories, published counts, global/category search, ordered entries and last-valid-snapshot/offline messaging.
- `src/components/ArabicReader.jsx` is the shared RTL reader surface with exact Arabic whitespace/text preservation, previous/next navigation, bounded font-size controls, white/sepia/dark backgrounds, readable color presets and local preference persistence. It contains no likes or comments and exposes devotional bookmarks through the existing bookmark API.
- `/app/library/[contentId]` uses only the active local published snapshot. `BOOKMARK_TYPES` and `resolveBookmarkContent` now support published devotional bookmarks without exposing drafts.
- `/app/quran` is now the Stage 10 Quran reader, backed by the preserved Tanzil Uthmani source and generated read-only index described below.
- The existing mobile homepage now has a compact Islamic Library entry card; no homepage structure was rebuilt.

### Focused verification

- `npm run build` passed; 138 routes generated, including `/app/library`, `/app/library/[contentId]` and `/app/quran`.
- `node --test tests/devotional-local-store.test.mjs tests/devotional-reads.test.mjs tests/devotional-publication.test.mjs tests/devotional-workbook.test.mjs tests/offline-poc.test.mjs tests/account-access.test.mjs tests/mobile-auth-navigation.test.mjs` passed: 7 files, 0 failures.
- Targeted ESLint passed for the new local store, bookmark integration, reader/library modules and focused test; existing app-path configuration emitted only ignored-file warnings for several pre-existing app JSX paths.

### Remaining limitations and approval decisions

- The devotional local store still requires final browser/device release testing with an active published release; no production release was activated.
- IndexedDB atomic validation and local-store lifecycle were covered by deterministic validation tests and the existing browser-level offline POC regression. A new real published devotional snapshot was not activated; production releases remain untouched. Full browser/device offline testing with an active release and Android force-stop restart remains required before release certification.
- No production devotional release, record or test data was created or activated. The existing production smoke-test records remain unchanged.

## SC-002 Stages 10–11 — Quran reader, bookmarks and reading progress

Stages 10–11 were implemented locally without changing the administration, importer, publication, authentication, Qibla or Android navigation paths.

### Dataset provenance and preservation

- The selected source is the official Tanzil Project Quran Text Uthmani Version 1.1, published through the [Tanzil download page](https://tanzil.net/download/), with the [Tanzil text license](https://tanzil.net/docs/Text_License) and [official update log](https://tanzil.net/updates/) retained in `public/quran/SOURCES.md`.
- `public/quran/source/tanzil-quran-uthmani-v1.1.txt` is the complete verbatim source, including its copyright/license/update block. SHA-256: `ac0724796cbbda0f4801470fbbd11d0f3c5802067bae0493466d0128b0c667af`.
- Official metadata is retained as `tanzil-quran-data.xml` and `tanzil-quran-data.js`; their SHA-256 values are recorded in `public/quran/SOURCES.md`. The generated `public/quran/quran.json` is a read-only index and preserves every source Ayah string without normalization or translation.
- The build validator confirms 114 Surahs, 6,236 numbered Ayahs, 30 Juz boundaries, sequential global Ayah IDs and exact source-line preservation, including Tanzil’s Bismillah placement.
- `public/fonts/NotoNaskhArabic[wght].ttf` and its SIL OFL notice provide a locally available Arabic font suitable for the RTL reader.

### Implementation

- `scripts/buildQuranDataset.mjs` creates the checked-in derived index only from the preserved Tanzil text and metadata files.
- `src/lib/quranLocalStore.js` validates and atomically stores the bundled Quran snapshot in IndexedDB, retains the last valid snapshot across failed fetches/restarts, and keeps search normalization separate from displayed text.
- `src/app/app/features/quran/useQuranReader.js` loads local content immediately, refreshes the bundled package in the background, persists reading position and reader preferences, and exposes stable `quran:SSS:AAA` identifiers.
- `/app/quran` supports Surah/Juz navigation, Surah name/number and Arabic search, direct Ayah navigation, sequential reading, English/Kannada labels and Tanzil attribution/source linking. The shared `ArabicReader` now uses quran bookmarks as well as devotional bookmarks.
- Existing bookmark APIs and Saved Content integration are reused; bookmark identifiers remain account-scoped, while reading position and reader preferences remain local to the device and work without authentication.

### Focused verification and remaining limitations

- `tests/quran-dataset.test.mjs` verifies source hashes, 114/6,236/30 completeness, verse ordering, Juz metadata, exact displayed text and independent search normalization.
- Existing devotional publication/local-store/reader/auth/navigation regressions remain in the focused suite. No production Firebase data or devotional release was created or activated.
- The browser IndexedDB/offline data path is implemented and validated locally. A physical Android cold-start/offline route-and-font cache check was not run, and the user explicitly prohibited an APK rebuild; this remains the release certification limitation.

## SC-002 Stages 12–13 — Islamic audio and editorial engagement

Stages 12–13 were implemented locally without changing devotional administration, bulk import, Quran text/storage, authentication, Qibla or Android navigation.

### Audio provenance and implementation

- Quran.com Radio was reviewed through its official [Radio page](https://quran.com/radio) and [terms](https://quran.com/terms-and-conditions). Its service content is available for personal, non-commercial use but the terms prohibit copying, redistribution or derivative use without permission, so the app does not scrape, proxy or re-host Quran.com audio.
- MP3Quran’s official [v4 API documentation](https://docs.mp3quran.net/quickstart) and [audio endpoint documentation](https://docs.mp3quran.net/play-audio) provide read-only catalogue data, stable recitation codes and direct streaming URLs. The API health endpoint, Mishary Alafasy `mishary-alafasy/r1` catalogue, complete Surah coverage and radio catalogue were verified during implementation. MP3Quran’s published contact statement also grants reuse permission; the app preserves MP3Quran attribution and source links.
- `src/app/api/audio/recitation/route.js` validates Surah numbers and only returns HTTPS MP3Quran-hosted audio URLs for Mishary Alafasy’s complete Hafs recitation. `src/app/api/audio/radio/route.js` resolves the selected MP3Quran Quran-radio stream without downloading or storing audio.
- `src/app/app/features/audio/AudioPlayerContext.jsx` provides one shared HTML audio element, radio/recitation exclusivity, play/pause/stop, loading/error states, progress seeking for Surahs, navigation persistence and Media Session metadata/action handlers. `/app/radio` and the Quran reader are the user entry points.
- No audio files, custom broadcasting infrastructure, paid service or new native dependency was added. The browser Media Session path is Capacitor-compatible; Android foreground-service/lock-screen behavior still requires physical-device verification in the existing hosted WebView shell.

### Editorial engagement

- `src/lib/editorialEngagement.js` and `/api/engagement` implement a single server-mediated service for published Q&A, Article and DigiPaper content only. Every read/write rechecks live publication visibility and account authorization.
- Authenticated likes are UID-keyed and idempotent. Comments are plain text, capped at 2,000 characters, idempotent, display-safe, removable by their owner or authorized staff, and stored with moderation status/audit fields. Engagement reads are independent of text readers and failures do not block reading.
- `EditorialEngagement` is integrated into the article, Q&A and DigiPaper readers. Quran and devotional readers remain free of likes, comments and reaction counts. Legacy anonymous article likes remain unchanged and are not silently migrated.
- Account deletion now removes user-owned likes/comments and adjusts aggregate counts while preserving unrelated anonymous legacy likes.

### Focused verification and remaining limitations

- Quran, devotional local-store/publication, account-access and mobile-auth navigation tests passed: 6 files, 0 failures.
- Final `npm run build` passed with 142 routes, including `/app/radio` and `/api/engagement`.
- Official MP3Quran API availability and catalogue responses were verified; a live audio playback session, Android background continuation, lock-screen controls, audio focus/interruption behavior and connectivity recovery require physical-device testing. No APK rebuild or deployment was performed.

## SC-002 Stage 14 — Final integration review

Stage 14 reviewed the locked Stages 1–13 requirements against the implementation and added only integration corrections and operator documentation.

- The administrator-to-reader path is documented in `docs/SC-002_ADMIN_GUIDE.md`: add/edit, workbook validation/import as drafts, revision review, approval, whole-library publication, correction release and separate recovery controls.
- The publication panel keeps versioned release/recovery safeguards but places release history, rollback and rebase controls under an advanced disclosure. Ordinary administrators see the straightforward publish workflow first.
- Editorial comment moderation is now reachable from the admin navigation and the Devotionals administration page. It lists visible Q&A/Article/DigiPaper comments and uses the existing protected removal path.
- New engagement comments record their approved editorial content type and stable content ID. The moderation endpoint uses a collection-group read filtered by status; no composite index or Firestore client-rule change is required. Existing Firestore default-deny rules remain appropriate because all engagement access is server-mediated.
- Legacy anonymous article likes remain in the existing article subcollection/counter and are not merged into authenticated `content_engagement` counts. There is no identifier collision or silent migration; any future combined presentation requires a separate reconciliation decision.
- The actual Capacitor architecture remains a hosted WebView (`server.url`). The current opt-in service worker only proves the isolated offline-entry experiment; it does not make `/app/library` or `/app/quran` cold-start offline after Android force-stop. This remains a production prerequisite requiring a packaged local reader/shell or a separately approved real `/app` offline rollout.
- HTML audio and Media Session provide web/hosted playback controls and are implemented without a new dependency. Reliable Android background playback and lock-screen behavior cannot be certified from the hosted WebView alone; native foreground-service/media-session integration and a new APK remain physical-device/release prerequisites if testing shows WebView suspension stops playback.
- Focused Quran, devotional, publication, account and mobile-auth regression tests passed; the final production build passed with 142 routes. No production data, release, deployment, Git state or APK was modified.

### Islamic Library appearance note

- The Islamic Library and dedicated devotional category screens are intentionally pinned to the light theme for now. The dark-theme tokens and explicit styles remain preserved for future SC-004 integration; automatic system dark-mode activation is deferred until application-wide appearance settings are implemented.

## Native push registration lifecycle correction — 18 December 2026

Implemented locally in the hosted mobile client. Native push is now enabled by default when the local setting is absent; only a saved `enabled: false` is treated as an explicit opt-out. On startup, the existing Capacitor `PushNotifications` plugin checks Android permission, invokes the standard native permission prompt when the permission is still in a prompt state, and registers the FCM token automatically when permission is granted. The Notification preferences screen is no longer required for initial registration; its control remains available for explicit disable/re-enable and now remains visible on supported devices.

Existing installations are migrated on their next app open through the same startup path. Saved category preferences remain authoritative, while missing applicable categories now default to enabled for new users. Existing role-based recipient checks, token binding, serial ordering, seven-day renewal, duplicate prevention, logout/disable detachment and invalid-token cleanup were not changed.

Registration and permission failures remain visible in the UI and emit sanitized console diagnostics containing only a lifecycle phase and non-sensitive error code/name; FCM tokens, installation secrets and credentials are not logged. Focused verification passed for the public-content preference contract, Hijri notification contract and mobile auth navigation tests; targeted ESLint reported no errors and only the repository's existing ignored-JSX warnings. No deployment, production record/configuration change, APK rebuild or commit was performed. No native Android source change is required: the correction is hosted JavaScript using the already packaged Capacitor plugin. Physical-device permission, relaunch, token renewal and delivery checks remain release verification work.

## SC-005 — Qibla Compass Redesign — 18 December 2026

Implemented the dedicated full-screen compass in `src/app/app/features/qibla/QiblaCompassScreen.jsx`. It uses the approved white/brand-blue palettes, 250 ms color transition, 72 tick marks, rotating dial with upright cardinal labels, fixed device needle, dynamic upright Kaaba vector marker, direction correction, Qibla bearing and current heading. Alignment only renders when sensor data passes existing freshness, flatness, sample-count and accuracy checks. English and Kannada strings and the existing native/browser sensor, location, declination correction and haptic state machine remain in use. The full-screen view uses the safe-area insets and overlays the shared masthead/navigation; its back link remains available.

Focused verification: `tests/qibla-alignment.test.mjs` passed (1 file); targeted ESLint reported no errors and noted the screen JSX is outside its configured lint paths. Mobile browser checks confirmed English/Kannada rendering, captured `/tmp/qibla-unaligned-en.png`, `/tmp/qibla-unaligned-kn.png`, and used controlled test-only orientation events to reach confirmed alignment for `/tmp/qibla-aligned-en.png`. No demonstration values were added to production code. No application build, deployment, APK rebuild, production data/configuration change, or Git operation was performed.

Remaining verification: verify live compass rotation/Kaaba placement, alignment-to-blue and realignment-to-white/haptics, shortest correction direction, safe-area/back behavior on physical Android and iOS devices. The alignment unit tests cover stability, hysteresis and realignment feedback logic.

### Screenshot review refinement

The confirmation tick now occupies a reserved centered slot above the dial and animates on the transition into confirmed alignment with a 420 ms scale/fade pop and 650 ms expanding ring. The animation follows the same alignment state as the blue background, runs once per entry, resets when alignment is lost, and has a reduced-motion rule. The dial container was increased so the visible SVG dial is approximately 84% of viewport width on a 390 px mobile viewport; vertical gaps were tightened. Kaaba artwork renders below cardinal labels, and the direction needle/marker are neutralized while heading data is unavailable. Compass colors now use semantic `--qibla-*` variables.

Updated mobile captures: `/tmp/qibla-unaligned-refined.png` and `/tmp/qibla-aligned-refined.png`. Browser verification with test-only orientation events confirmed the aligned state, fired both CSS animations, showed the enlarged dial at 397.8 px container width on a 390 px viewport, lost alignment after rotating away, and returned to the confirmed state on realignment. The existing `tests/qibla-alignment.test.mjs` remains the focused state-machine check. Physical sensor, safe-area and haptic validation remain outstanding.

### Visual heading interpolation — 18 December 2026

Added a display-only `requestAnimationFrame` interpolator in `QiblaCompassScreen.jsx`. The existing sensor throttle (100 ms / 1°), `smoothHeading`, authoritative heading state, Qibla correction, reliability checks, alignment transitions and haptics remain unchanged. The animation loop updates only the SVG dial rotation, cardinal-label rotation and Kaaba position via element refs; it does not set React state per frame. Interpolation advances along `shortestAngle` with a short 32 ms time constant to avoid visible lag during fast rotation. It snaps under `prefers-reduced-motion`, stops at the target or after stale sensor data, and cancels on restart/unmount. The fixed device needle remains outside the transformed groups.

Focused verification passed: the existing Qibla alignment test (1 file); targeted lint had no errors (the screen remains outside configured JSX lint paths); shortest-angle spot checks passed for 359°→0° and 0°→359° as well as 359°↔1°. In a browser harness, 25 controlled heading events produced 258 SVG transform updates, and the frame loop stopped after settling at its target. No production changes, full build, APK rebuild, deployment or Git operation was performed. Physical-device verification remains for slow/fast turns, direction reversals and wraparound on the target Android WebView, plus sensor-loss and teardown behavior under real lifecycle conditions.

### Progressive haptics and alignment reliability — 19 December 2026

- Alignment enters within ±5° and remains confirmed through ±8°; movement beyond ±8° or any unreliable, stale, unavailable or tilted reading ends the alignment state. The confirmation dwell remains 500 ms and is driven by a cancellable timer that rechecks the latest heading and sensor state, so a stationary phone can confirm without another heading-change event.
- Progressive guidance uses native Light impacts at these absolute-angle intervals: above 45° none; above 20° through 45° every 1,200 ms; above 10° through 20° every 800 ms; above 5° through 10° every 400 ms; within ±5° while awaiting confirmation every 250 ms. Progressive impacts stop on unreliable/stale readings, backgrounding, route exit or unmount. The single Heavy impact is dispatched by the same confirmation event as the preserved blue transition and confirmation tick, after any in-flight Light impact completes.
- Existing heading smoothing, Qibla bearing/declination calculations, sensor filtering and visual interpolation are unchanged. The approved artwork, color transition and tick animation remain unchanged; no new UI was added.
- Focused verification passed: `node tests/qibla-alignment.test.mjs` (11 checks covering stationary confirmation, hysteresis, interrupted dwell, reliability loss, exact pulse bands/timing, no overlapping or background-queued confirmation impact, realignment and timer/lifecycle cleanup). Targeted ESLint passed for the new pure modules and tests; ESLint reports the existing configuration warning that `QiblaCompassScreen.jsx` is ignored because no matching JSX configuration is supplied. No full application build, APK rebuild, deployment, production change or Git operation was performed. Physical Android checks of sensor noise and native Light/Heavy intensity remain outstanding.

### Continuous target alignment visual — 19 December 2026

- Replaced the inset Kaaba marker with an upright black-and-gold marker on a 136-unit orbit in the 300×300 compass SVG. Its orbital point is calculated from the interpolated visual heading and unchanged Qibla bearing using the existing shortest-angle function. The fixed forward needle and thin aiming line share the same SVG coordinate system; the line starts at the needle tip and reaches the Kaaba's orbital radius. The 124-unit dial circumference and marker scale keep the full orbit inside the SVG on narrow screens.
- The unaligned state keeps the white background and blue needle, shows the dashed blue aiming line, localized left/right correction and “Connect the pointer to the Kaaba.” Confirmation keeps the existing progressive Light haptic cadence, changes the screen to brand blue, fades the aiming line from dashed blue to solid gold, changes the needle to gold, displays the existing tick and emits the existing Heavy impact once. The ±5° entry tolerance, ±8° release hysteresis and 500 ms dwell are unchanged.
- The retained tolerance can create a visible discrepancy while the background remains blue: at 5° entry, the Kaaba center is about 15 px off the aiming line on a 390 px viewport; hysteresis retains the blue state through 8°, where the offset reaches about 25 px. A 7° in-hysteresis capture demonstrates this deliberate tolerance. Physical-device review should confirm this remains acceptable with real sensor noise and visual interpolation lag.
- Browser verification on the local `/app/qibla` route passed for inactive, 45° and 10° offset, confirmed, 7° hysteresis and alignment-lost states; English and Kannada; simulated compass startup/headings; cardinal orbit placement; 359°↔1° shortest-angle wraparound; route away/back; and a 320 px viewport with the marker inside bounds at all four cardinal directions. Browser console/page errors: none. `node tests/qibla-alignment.test.mjs` passed (12 checks); targeted ESLint passed for the visual geometry module and focused tests. No full application build, APK rebuild, deployment, production change or Git operation was performed.
- Captures: `/tmp/qibla-inactive.png`, `/tmp/qibla-active-45.png`, `/tmp/qibla-active-10.png`, `/tmp/qibla-aligned.png`, `/tmp/qibla-aligned-hysteresis-7deg.png`, `/tmp/qibla-alignment-lost.png`, and `/tmp/qibla-kannada.png`. Remaining release verification: live Android sensor orbit tracking, transition timing, alignment tolerance visibility and native progressive/confirmation haptic feel.

### Final Qibla compass refinement — 19 December 2026

- Replaced the two-sided pointer with one fixed, notched arrow. It is brand blue `#104B80` while unaligned and mint `#86E3A5` while aligned. The external upright Kaaba marker was increased to 0.72 scale while remaining inside the 300×300 SVG orbit; the compass ring and markings are thinner and more subdued. Cardinal labels follow the interpolated rotating dial while counter-rotating around their own centers so the letters remain upright.
- Added a muted grey X and mint tick in the same reserved circular status slot. The transition crossfades within the fixed slot. Removed repeated aligned copy: the aligned screen has one “Facing the Qibla.” heading plus the bearing and heading footer. The white/brand-blue backgrounds, foreground, arrow, markings, aiming line and status icon coordinate on 300 ms transitions. Reduced-motion preferences disable these transitions.
- The initial compass stays north-up until a reliable pose is available. Its first reliable heading then animates the dial, cardinal labels and Kaaba orbit from north-up via the existing requestAnimationFrame interpolation; authoritative heading smoothing and Qibla bearing calculations are unchanged. Alignment still requires reliable/fresh/flat readings and the cancellable stationary dwell.
- Final alignment values: entry **±3°**, release **beyond ±4°**, confirmation dwell **500 ms**. The existing progressive Light cadence and one Heavy confirmation impact remain. A cancellation guard now prevents a queued Light impact from firing after timer/lifecycle cleanup.
- Local browser verification passed on `/app/qibla`: inactive and active compass, first-heading interpolation, 360° orbit and upright labels, 500 ms stationary confirmation without additional heading events, 3°/4° hysteresis and alignment loss, progressive web-adapter Light pulses and Heavy confirmation, no pulses after alignment or navigation cleanup, English and Kannada, navigation away/back, and full Kaaba bounds at all cardinal directions on a 320 px viewport. Browser console/page errors: none. Focused `node tests/qibla-alignment.test.mjs` passed (13 checks), including revised thresholds and the queued-impact cleanup race. Targeted ESLint passed for changed pure modules/tests; the screen JSX remains excluded by the repository ESLint configuration. No full build, APK rebuild, deployment, production change or Git operation was performed.
- Final captures: `/tmp/qibla-final-inactive.png`, `/tmp/qibla-final-active-unaligned.png`, `/tmp/qibla-final-aligned.png`, `/tmp/qibla-final-alignment-lost.png`. Physical Android checks remain for real sensor orbit tracking and interpolation, transition/readability behavior, 3°/4° tolerance under sensor noise, and native progressive/Heavy haptic feel.

## Namaz Dashboard and Prayer Timing Adjustments — Stage 1 investigation — 19 December 2026

**Status:** Read-only architecture investigation complete; implementation not started. This entry records the approved scope and findings only. No source files, dependencies, services, builds or deployed environments were changed.

### Approved Stage 1 requirements

- The homepage Prayer Times card will open a dedicated Namaz dashboard with selected location, next-prayer name/time/live countdown and interval progress, five prayer timings plus informational sunrise, per-prayer reminder controls, Salah completion tracking, actual weekly history/streak statistics, and timing adjustment settings.
- Each calculated prayer's offset is an integer minute value from −15 through +15, scoped to a location and saved offline; account synchronization is appropriate for timing preferences. Original source timings must remain immutable and the shared effective value must apply each saved offset once.
- Existing location, calculation method, Madhab/Asr school, manual timetable, and source-priority behavior must be reused. The daily routine/Salah activity remains private and local under SC-003; that constraint does not prohibit synchronizing the separate prayer-time preference with an authenticated user's profile.

### Current timing data flow and code references

1. `/app` renders `AppHomeScreen` in `src/app/app/page.jsx` and `src/app/app/AppShell.jsx:194-199`; the homepage currently renders `PrayerAndQiblaCard` in place. Its Prayer Times card itself is not a dashboard link; only the separate Qibla panel links to `/app/qibla` (`src/app/app/features/prayer/PrayerAndQiblaCard.jsx:84-85, 106-107`). No `/app/namaz` route or dedicated Namaz dashboard exists. `src/app/app/layout.jsx` and `src/app/app/AppLanguageContent.jsx:44-55` provide the existing app shell, language/location contexts, native push provider, header and navigation.
2. `AppLocationProvider` loads and saves the selected location through `readMobilePreference("location")` / `writeMobilePreference` (`src/app/app/features/location/LocationContext.jsx:10-29`; key `alansar-app-location-v1` in `src/app/app/mobilePreferences.js:1-14`). `LocationPicker.jsx` is the existing selector. Device location uses Capacitor Geolocation on native and browser geolocation on web (`src/app/app/features/location/locationService.js`). The location is currently a device-wide preference, not an account-synced preference.
3. `PrayerAndQiblaCard` persists calculation method and Asr school as global browser-local keys `alansar-prayer-method` (default `auto`) and `alansar-prayer-asr-school` (default `0`) (`src/app/app/features/prayer/PrayerAndQiblaCard.jsx:28-29, 38-46, 81-82`). Available methods are `auto`, AlAdhan method IDs `0, 1, 2, 3, 4, 5, 99`; schools are `0` standard Shafi'i/Maliki/Hanbali and `1` Hanafi (`src/app/app/features/prayer/prayerLogic.js:5-16`). For published manual timetables, school chooses the corresponding Asr and Isha values (`src/lib/namazTimetable.js`, `manualPrayerTimes`); the selected calculation method is used by AlAdhan and does not supersede a higher-priority manual or regional source.
4. The card derives the Gregorian date in the selected location's IANA time zone (`prayerLogic.js:19-29, 44`), requests today's and tomorrow's timings in parallel, and repeats both requests every 5 minutes (`PrayerAndQiblaCard.jsx:48-69`). Device-location timezone can be corrected from a timing response (`:58-60`). The countdown is recalculated locally every second (`:47`) and `getUpcomingPrayer` converts local wall times to instants, selecting tomorrow's Fajr after today's Isha (`prayerLogic.js:41-69`).
5. `fetchPrayerTimes` resolves the first non-null source in this order: published manual timetable, official regional schedule, AlAdhan (`src/app/app/features/prayer/prayerLogic.js:98-102`; source resolver `src/app/app/features/prayer/prayerSources.js:3-9`). The manual client calls `/api/prayer/manual` with a 5-second timeout (`prayerSources.js:11-25`); `src/app/api/prayer/manual/route.js` delegates to `src/lib/resolveManualPrayerTimes.js`, which prefers an exact published year-specific schedule, nearby year-specific coverage, exact recurring schedule, then nearby recurring coverage (`resolveManualPrayerTimes.js:5-29`). Timetable records live in the existing `namaz_timetables` collection (`src/lib/namazTimetable.js:1`); the admin UI/API is under `src/components/NamazTimetableAdmin.jsx` and `src/app/api/admin/namaz-timetables/`.
6. The regional client only applies where a regional timezone exists and calls `/api/prayer/regional` with a 6.5-second timeout (`prayerSources.js:27-45`). `src/app/api/prayer/regional/route.js` uses `src/lib/regionalPrayer/resolver.js`; the resolver supports MUIS and JAKIM, stores provider/year data in the existing `regional_prayer_cache` Firestore collection, refreshes on a 24-hour interval and retries failed refreshes after 15 minutes (`resolver.js:1-5, 14-38`). The regional API response is `no-store`; this server cache is not a client offline cache.
7. AlAdhan is requested directly from `https://api.aladhan.com/v1/timings/{day}-{month}-{year}` with coordinates, school and optional method (`src/lib/aladhanPrayer.js:1-9`). Its client cache key is `alansar-prayer-times-v1:{latitude rounded to 4 decimals},{longitude rounded to 4 decimals}:{date}:method={method}:school={school}` (`prayerLogic.js:17, 31-33`). Valid timing JSON is stored in `window.localStorage` and read without an expiry check before fetching (`:80-95`). This cache serves offline only after that location/date/method/school result was previously fetched. Manual and regional responses currently have no browser-local cache and therefore are not available offline through this path. Because sources resolve sequentially, on supported regional locations an offline request can spend up to 5 seconds on the manual route and another 6.5 seconds on the regional route before reaching the AlAdhan cache.
8. `src/app/app/features/prayer/PrayerAndQiblaCard.jsx` is the only runtime consumer found of `fetchPrayerTimes` / `getUpcomingPrayer`; `src/lib/resolveMaghrib.js` independently resolves manual/regional/AlAdhan Maghrib for the Hijri day-29 reminder/calendar workflow. `src/lib/resolveManualPrayerTimes.js`, `src/lib/namazTimetable.js` and `src/app/api/admin/namaz-timetables/` also serve published timetable administration and Hijri rollover use. There are no mobile prayer-time reminder or widget consumers yet. SC-006 explicitly requires a future countdown widget to consume existing cached/shared timing data rather than introduce another calculation source.

### Adjustments, tracking and reminders found

- There is no user-configurable per-prayer offset implementation. The only adjustment-like existing setting is a published timetable's Ramadan Fajr Adhan rule: `src/lib/namazTimetable.js:4-10` accepts a nonzero whole-minute offset from −120 to +120, and `src/lib/resolveManualPrayerTimes.js:31-35` may return separate `adhanTimings`. It is a timetable-source rule, not a general user offset, and must not be repurposed or applied a second time.
- No mobile Salah completion records, routine history, weekly prayer history, or streak calculation/persistence were found in `src/app`, `src/lib` or `src/components`. SC-003 remains marked “Implementation status: Not started” (`docs/SCOPE_CREEP.md:1549-1555`). SC-003 defines On time/Qaza/exempt history and local/private storage, but its streak qualification rules still require agreement (`docs/SCOPE_CREEP.md:1748-1795, 2068-2099`). These dashboard requests are new functionality, not existing screens to reuse.
- There is no prayer reminder scheduling or Capacitor Local Notifications integration in the app. `package.json:13-21` includes Capacitor Push Notifications, not Local Notifications. `src/app/app/features/notifications/NativePushProvider.jsx` and `src/app/api/notifications/` implement remote notification registration/inbox flows for content/public updates; they do not schedule reliable prayer alerts on-device. SC-003 requires local scheduling, no FCM/server scheduler, and explicitly calls for evaluation of Capacitor Local Notifications (`docs/SCOPE_CREEP.md:1939-1976`). Reminder lead time, prayer-end rules, timezone/location rescheduling, OS delivery limits and completed-prayer behavior still need the decisions listed there. Do not label the existing remote push channel as a local reminder capability.
- Existing notification preferences are account-authenticated settings for push/content categories (`src/app/api/notifications/preferences/route.js`, `src/app/app/features/notifications/MobileNotificationPreferences.jsx`). The authenticated profile document is `users/{uid}` and the profile route authorizes access (`src/app/api/auth/profile/route.js`); its current GET response does not expose arbitrary preferences and PATCH only allows `displayName`, `username`, and `profileSetupComplete` (`:60-68`). Thus there is an existing per-user profile document and authorized API pattern, but no prayer preference synchronization contract. No new Firestore collection is justified for timing adjustments.

### Recommended shared effective timing and preference architecture

- Introduce one shared timing service in the existing prayer feature boundary (rather than a second provider): resolve the authoritative **base/original** result through the current source order; read validated offset preferences for the selected location; derive a separate effective result exactly once; return source, timezone, source date, original timings, effective timings/instants, and cache freshness metadata. All screens, countdowns, local reminders and future widgets must consume this contract. Keep the existing source values and cached base data unchanged; never cache an already adjusted value as a base.
- Cache base timing responses from **all** source types locally using a key that includes source identity, canonical location identity/coordinates, IANA timezone, local date, method and school as applicable. Use the same cached payload offline and visibly retain source/freshness; never invent a missing time. Do not treat a failed network read as proof the cache is unusable. Keep the existing regional Firestore server cache as a provider cache, not a replacement for device cache. The existing AlAdhan cache has no expiry, so define a freshness policy separately from offline fallback.
- Apply the signed minute delta to each prayer occurrence in the selected location timezone, then normalize the resulting local date/time. Preserve the original occurrence/date so an offset crossing midnight is represented correctly by next-prayer logic and reminder scheduling. Use a single explicit base→effective boundary to prevent repeated application when consumers share the result. Preserve the existing calculation method, school, source precedence, manual timetable and timezone conversion logic. Sunrise is informational in the approved Namaz dashboard scope (`docs/SCOPE_CREEP.md:3280-3301`) and is not one of the five obligatory prayer rows; recommendation is to expose adjustments only for Fajr, Dhuhr, Asr, Maghrib and Isha, leaving Sunrise unchanged unless its inclusion is explicitly clarified.
- Store a versioned preference document/object with exact keys for the five prayers and integer values `-15..15`. Suggested client/account shape: `prayerTimePreferences: { schemaVersion: 1, locations: { [locationKey]: { offsetsMinutes: { Fajr, Dhuhr, Asr, Maghrib, Isha }, updatedAt } } }`. Use a stable manual-city ID for presets; for GPS/custom locations use a deterministic location fingerprint that includes normalized coordinates and timezone, while avoiding storing raw GPS in the account preference if possible. Omitted offsets default to `0`; reject malformed fields, unknown prayer names and non-integer/out-of-range values (safest repair is zero for invalid fields and surface a validation result). Ensure only the five supported offsets can be written.
- Keep an anonymous/local copy in the existing mobile preference storage pattern. When signed in, synchronize the preference under the existing authenticated `users/{uid}` profile using a narrowly validated profile/API field or a dedicated profile-preference endpoint; do not create a new collection. Keep current method/school keys readable for backward compatibility and migrate only by copying validated values into the versioned settings shape. Define account switching and conflict resolution explicitly (per-user server value plus local last-edited timestamp/revision; do not leak or upload SC-003 Salah activity). If profile synchronization is temporarily unavailable, local settings continue working offline and queue a safe retry.
- For future SC-006 Android/iOS widgets, publish the same effective snapshot and location/date/timezone metadata through the planned native shared-data bridge. A native widget must not calculate offsets separately. The account profile sync is for preference recovery across devices; device cache remains the offline execution source.

### Recommended implementation stages and focused verification

1. **Shared timing contract and cache:** add pure offset validation/application and a single source-resolving effective timing service; retain every existing source and precedence. Verify source outputs remain unchanged, each delta is applied exactly once, zero/default and ±15 boundaries, malformed values, Sunrise behavior, all three source types, offline cached fallback, location/method/school cache separation, timezone/date rollover, DST and next-day Fajr. Regression-run the focused existing suites `tests/namaz-timetables.test.mjs`, `tests/jakim-prayer-times.test.mjs`, `tests/muis-prayer-times.test.mjs` and the relevant Hijri calendar tests.
2. **Preference persistence/synchronization:** add versioned local preference persistence and authenticated profile synchronization using the existing `users/{uid}` contract; retain old method/school settings and avoid user-data mixing. Verify anonymous/offline operation, sign-in/out and switching between two accounts, merge/conflict behavior, stale local data, unauthorized profile writes, schema rejection and round-trip on another signed-in session. No activity records are uploaded.
3. **Namaz route/dashboard:** add `/app/namaz`, link the homepage prayer card, and make it consume the shared effective service and existing location selector. Implement timing/countdown/progress and offset controls; share the same preferences and timing data with the homepage card. Verify English/Kannada, narrow viewport, selected-location changes, countdown boundaries, full daily timings, original/effective display correctness, offline rendering, and no duplicate provider/fetch path.
4. **Salah history/statistics:** first settle the unresolved SC-003 streak qualification and date/privacy behavior; implement a single local completion store shared with the dashboard (On time/Qaza/exempt, corrections and occurrence de-duplication) before adding weekly/streak summaries. Verify actual recorded data drives week totals, streak edge cases, timezone/day boundaries, historical corrections, exemptions and app/account switching. Keep these activity records local per SC-003.
5. **Prayer reminders:** only after reminder semantics are approved, implement local device scheduling from the same effective timing contract, with stable IDs and cancel/reschedule on location, offset, timezone, date, timetable or preference changes. Verify permission denial, duplicate prevention, offline scheduling, background/reboot behavior and cancellation when occurrence is completed on physical Android; document OS delivery limits. This stage requires a native notification plugin/platform integration and an APK rebuild for Android verification; it does not require a server scheduler or FCM.
6. **SC-006 widget integration:** expose the shared effective timing snapshot to a native widget bridge, then implement the approved Next Namaz widget from that cache. Verify offline, preference/location change propagation, date rollover and platform refresh limits on real devices. Android App Widget/Glance integration is native Android work and requires an APK rebuild; iOS WidgetKit work requires its own native target/build. Widgets are explicitly “not started” in `docs/SCOPE_CREEP.md:3618-3685`.

### Compatibility and migration notes

- No existing user's per-prayer offsets exist to migrate. Preserve the current local method/school keys and `alansar-prayer-times-v1` base timing cache; do not reinterpret the Ramadan Fajr timetable rule as a user offset. Add a schema version so future settings/cache changes can be migrated safely.
- Manual and regional source results currently bypass device cache. The sequential network timeouts can delay even a usable AlAdhan offline cache by up to 11.5 seconds where both fallback routes apply. Introducing shared offline caching must preserve source priority and distinguish validated source data from a stale offline copy, while avoiding network-first delays when suitable local data is already available. A location/date change must not reuse another location's timings; device location keys must include timezone/date and sufficient coordinate identity. Account synchronization must be user-scoped and independent of selected device cache and private Salah records.
- No native work or APK rebuild is needed for a web-only dashboard, local timing adjustments, localStorage persistence, or profile API synchronization. A local reminder plugin and native Android widgets each require native Android integration and an APK rebuild to verify. Existing remote push remains separate.

### Scope references reviewed

- SC-003 is locked but not implemented; routine activity is private/local, reminders are local device notifications, and caching should preserve previously available prayer times (`docs/SCOPE_CREEP.md:1549-1563, 1939-1976, 2196-2242`).
- SC-005 defines the existing Qibla interaction only; it does not implement Namaz offsets or a prayer dashboard (`docs/SCOPE_CREEP.md:3113`; implementation notes and verification are above in this document under the SC-005 sections).
- SC-006 is locked and not started; its Next Namaz widget must reuse existing timing preferences and locally cached data, with native Android/iOS widget infrastructure (`docs/SCOPE_CREEP.md:3618-3685`).
- The dashboard scope requires a dedicated route, current timing reuse, integrated shared Salah records and local reminder controls (`docs/SCOPE_CREEP.md:3249-3350`). The existing SC-003 and SC-006 open decisions remain prerequisites for streak and reminder behavior.

**Investigation verification:** source searches and read-only inspection only; no tests were run because this Stage 1 request is an architecture investigation and permits documentation updates only. No Git operations, implementation changes, dependency installation, application build, APK rebuild, deployment or production changes were performed.

## Namaz Dashboard — Stage 2: Shared Prayer Timing Engine and Cache — 19 December 2026

**Status:** Implemented locally; Stage 2 focused verification complete. No dashboard/settings UI, account sync, Salah tracking, reminders, widgets, native changes, deployment or build was included.

### Implementation

- Added `src/app/app/features/prayer/prayerTimingEngine.js` as the shared base/effective timing boundary. It retains the current resolution order (manual → regional → AlAdhan), source metadata, requested location, timezone and date. `originalTimings` is cloned from the source; offsets are validated as integer minutes in `[-15, 15]` for Fajr, Sunrise, Dhuhr, Asr, Maghrib and Isha. Defaults are all zero. `effectiveTimings` and legacy-compatible `timings` expose the once-adjusted result; the source/cache object is not mutated. Sunrise remains outside `PRAYER_NAMES` and is not included in the five obligatory prayer countdown sequence.
- Adjustments operate on timezone-aware occurrence instants, then normalize the local clock and occurrence date. Seconds are retained. An offset may move a prayer to the prior or following local date, and `occurrences`, `occurrenceDates` and `occurrenceEpochs` retain that information. If offsets would produce non-increasing prayer order, all offsets for that result safely fall back to zero with `adjustmentStatus: "invalid-chronology"`. Invalid individual values/unknown fields are zeroed and listed in `invalidOffsets`; a source with malformed clocks or invalid chronological order is rejected so the next source can be tried.
- `src/app/app/features/prayer/prayerLogic.js` re-exports the shared engine and retains existing calculation method, Asr school, bearing and countdown APIs. `getUpcomingPrayer` uses the effective epoch metadata when present and continues to accept the legacy plain timings shape. Its countdown therefore follows effective times and midnight-crossing occurrence dates.
- `src/app/app/features/prayer/prayerSources.js` now distinguishes a successful no-timetable response from temporary network/timeout/server failures. Successful empty responses continue to the next source; a failure remains a failure so the engine can retain an authoritative cached result instead of treating the failure as proof that no timetable exists.
- `src/app/app/features/prayer/PrayerAndQiblaCard.jsx` subscribes through `watchEffectivePrayerTimes` for today and tomorrow. It renders exact-key cached data immediately, keeps current same-request timings visible during revalidation, and revalidates in the background on load/return, online events and the existing 5-minute refresh. Request-keyed state prevents yesterday's or another location/settings' timings from being presented as today's values. Existing labels, timing layout, location picker, method/school settings, source labels and zero-offset values are retained.
- Added focused coverage in `tests/prayer-timing-engine.test.mjs`.

### Cache format and policy

- New entries use the versioned `alansar-prayer-times-v2:` prefix. The encoded cache identity includes source (`manual`, `regional` or `aladhan`), location ID/source and six-decimal coordinates, IANA timezone, country/region/district/locality qualifiers, requested local date, calculation method and school. Separate source keys prevent a lower-priority result from overwriting a manual or regional result.
- Cache entries contain unadjusted source timings plus source/date/timezone/location metadata and `fetchedAt`. No effective offset is persisted, so changes cannot compound across reads. Freshness is **24 hours**; stale exact-date entries remain eligible offline through **45 days** while online revalidation runs. Entries older than 45 days are invalidated. Storage is capped at **180 newest v2 entries**; writes prune expired and oldest entries.
- Cache lookup uses the exact requested date, so yesterday is never substituted for today. Cached data is emitted before network revalidation. Offline state skips network calls entirely. During online revalidation, temporary failures preserve the best cached source; a lower-priority live/cached result cannot replace a cached higher-priority source merely because its refresh failed. A successful empty response does permit moving down the existing source priority.
- Existing `alansar-prayer-times-v1` entries are still read as AlAdhan-only fallback entries and migrated to v2 on access; the old entry is then removed. The public `prayerCacheKey` retains its old key format for compatibility. New writes use the v2 source-specific key only.

### Verification

- `node --input-type=module -e 'import("./tests/prayer-timing-engine.test.mjs")'`: **15/15 passed**. Coverage includes zero-offset compatibility; signed offsets and all six fields; malformed offsets; source/offset chronology failures; timezone and midnight crossings; source priority and source cache writes; location/date/method/school/source key isolation; offline exact-date retrieval; one-time offset application; freshness expiry; immediate cached emission and delayed revalidation; protection of cached authoritative data after temporary source failure; and effective countdowns.
- `node --test tests/jakim-prayer-times.test.mjs tests/muis-prayer-times.test.mjs tests/hijri-calendar-stage16.test.mjs`: **3 files passed**. These preserve JAKIM/MUIS behavior and the existing Hijri prayer-time integration.
- Local browser verification used the actual `/app` homepage with locally intercepted manual timetable responses. All five displayed prayer times and source label matched the fixture. It navigated through the Qibla panel and its Back to home link; on return, cached timings remained visible before the manual response was delayed for 1.5 seconds and then revalidated. Browser console/page errors: **none**.
- Targeted ESLint reported **0 errors**. It emitted the existing configuration warning that `PrayerAndQiblaCard.jsx` is ignored because no matching JSX configuration is supplied.
- `tests/namaz-timetables.test.mjs` was also attempted and has one existing admin authorization fixture failure: the fixture's verified admin token omits `email_verified: true`, while the current admin route returns 403 for unverified privileged access (`tests/namaz-timetables.test.mjs:210`; guard in `src/lib/authorization.js`). The timetable test's earlier pure workbook/countdown cases pass. This authorization fixture is outside Stage 2 and was not changed.
- No full application build, APK rebuild, Git operation, production change or deployment was performed.

### Stage 3 items tracked at Stage 2 completion

- Build the dedicated Namaz dashboard and adjustment controls over this engine; implement location-specific preference persistence for anonymous/offline use and the approved authenticated profile synchronization. The engine accepts validated offsets, but this stage intentionally adds no settings UI or preference storage.
- Keep Salah completion/history local and separate from timing preference sync. Resolve SC-003 streak rules before implementing weekly/streak summaries. Add local reminders and native widgets only in their later approved stages, consuming the same effective timing contract.

## Namaz Dashboard — Stage 3: Prayer Adjustment Preferences and Account Synchronization — 19 December 2026

**Status:** Local preference persistence, shared timing integration and authorized profile synchronization implemented and focused verification complete. No Namaz dashboard/adjustment UI, Salah records, reminders, widgets, native changes, deployment or build were included.

### Implementation and schema

- `src/lib/prayerAdjustmentPreferences.js` defines schema version `1`, the six language-independent keys `Fajr`, `Sunrise`, `Dhuhr`, `Asr`, `Maghrib`, `Isha`, and exact integer bounds `-15..+15`. A missing location preference yields six zero offsets. Preferences hold at most **100** locations; invalid or oversized structures are rejected at the storage/API validation boundary.
- Stored shape: `{ schemaVersion: 1, locations: { [locationKey]: { offsetsMinutes: { Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha }, updatedAt } } }`. Preset locations use a stable hash of the selected place ID (`loc:place-…`). A `current-location` selection uses a stable hash of normalized country, IANA timezone and city; it deliberately omits GPS coordinates when a city is known. If no city is available, coordinates are rounded to two decimal places before hashing. Small GPS fluctuations therefore do not create preference rows for a selected city. Preference keys contain no language or raw coordinates.
- Anonymous preferences use `alansar-prayer-adjustments-v1:anonymous`; account-local preferences use `alansar-prayer-adjustments-v1:user:{encoded uid}`. They are separate from the Stage 2 source timing cache. Applying/resetting an adjustment never writes to or mutates original cached source timings. `setPrayerAdjustmentOffset` and `resetPrayerLocationAdjustments` are the reusable operations intended for the future plus/minus controls; reset writes a new timestamped zero entry so it synchronizes as an edit.
- `src/app/app/features/prayer/prayerAdjustmentSession.js` manages local-first edits, validated chronology, account-scoped state, offline pending sync and synchronization retry. A change is accepted only when it remains an integer in bounds and its application to both available original today/tomorrow source timings preserves chronological order; while those timings are unavailable, the edit is rejected with a localized validation result. The timing engine safely exposes zero adjustments if source chronology later makes a saved adjustment inapplicable.
- `src/app/app/features/prayer/usePrayerAdjustmentPreferences.js` binds one browser-scoped session to the existing auth/profile and language contexts. `PrayerAdjustmentInitializer` in `src/app/app/AppLanguageContent.jsx` restores and synchronizes preferences when the app shell starts, including when the first route is Qibla. The session singleton lives on `window` (not in the server module realm) and is shared by the initializer, homepage card and future dashboard consumers, avoiding duplicate preference sessions/providers. It exposes preferences, effective offsets, localized status/validation messages, set-offset and per-location reset operations, with no new provider or UI. `src/app/app/features/prayer/PrayerAndQiblaCard.jsx` selects the location-specific offsets and applies them to today/tomorrow through the shared timing watchers. `src/app/app/features/prayer/prayerTimingEngine.js` now offers watcher `setOffsets()`: it recomputes from the latest unadjusted source response immediately, without another network request or applying an offset twice. The homepage countdown already consumes the effective occurrence epochs.
- `src/app/api/auth/profile/route.js` exposes a validated `prayerAdjustmentPreferences` field on the existing `users/{uid}` profile and allows only that exact additional field in PATCH. The write retains existing authorization/session/role checks and transactionally merges per-location entries. No Firestore collection or dependency was added. `tests/namaz-timetables.test.mjs` now marks its admin authorization token fixture as email-verified (`email_verified: true`), preserving the production verification rule; its cache fixture now explicitly models a temporary AlAdhan error while a legacy exact-date cache entry is available.

### Synchronization, conflict and privacy rules

- **First sign-in:** a guest preference set is adopted only when this browser has not already claimed its anonymous settings and the account has no nonempty remote preference set. The merged set is written under that UID, then the anonymous bucket is cleared and a local claim marker records the first UID. If the account already has settings, guest data is discarded and the account/local per-UID data is merged instead. A valid but empty profile field is treated as no remote settings.
- **Conflicts:** settings merge independently per location. The greatest client `updatedAt` timestamp wins; the remote entry wins equal timestamps. Identical offsets retain the remote timestamp regardless of clock skew, avoiding repeated uploads. The server performs the same merge in the existing profile transaction, so concurrent devices preserve unrelated locations and a deterministic latest edit wins for the same location.
- **Offline edits:** local storage and the homepage effective timings update immediately. Authenticated sync failures keep the local edit and pending state. A serialized sync queue retries on `online` and window focus; the existing profile revalidation cadence (60 seconds) observes cross-device profile changes. Sunrise is adjustable in the timing engine but remains outside the five obligatory prayer countdown entries.
- **Sign-out/account switch:** in-memory state is reset while authentication is loading and preferences are read only from the active UID's local key plus that UID's remote profile. A request uses the matching active Firebase user and the profile API independently authorizes the token. One account's local or in-flight response cannot be loaded into another account's state. Once the anonymous set is claimed, it is not imported again on later sign-outs or by a second account on the shared device; later anonymous edits remain in the anonymous namespace.
- **Reset:** the location entry becomes six zeros with a newer timestamp, applies immediately, and synchronizes like any other edit. No account authentication is required for local edits. Original timing source data and source cache identity remain unchanged.
- English and Kannada validation/sync strings live in the UI-independent preference module; stored prayer names and schema are language-independent. Changing app language only changes the rendered message and leaves location identity, offsets and effective timings intact.

### Verification

- `node tests/prayer-adjustment-preferences.test.mjs`: **9/9 passed**. Covers six-entry defaults and validation, range/reset, location identity/isolation, reload persistence, bilingual preference independence, per-location conflict resolution, first sign-in adoption with an empty profile field, offline edit/retry, sign-out/account switching, real-engine chronological rejection, offset-only recomputation without a source request, one-time application, and authenticated profile validation/user isolation.
- `node --test tests/prayer-timing-engine.test.mjs tests/jakim-prayer-times.test.mjs tests/muis-prayer-times.test.mjs tests/account-access.test.mjs`: **all 4 files passed**.
- `node tests/namaz-timetables.test.mjs`: **7/7 passed**. The admin fixture now meets the existing `email_verified` guard; production authorization was not changed. The malformed-workbook fixtures intentionally produce parser diagnostics while asserting their validation responses.
- Local Playwright verification opened the real `/app` route at a 390×844 viewport in English and Kannada with a locally intercepted manual-timetable response and seeded local offset. Both languages displayed Fajr at **4:35 AM** from original **4:30 AM** with the other five displayed timings unchanged; this confirms the offset was applied once and language-independent. Each run navigated to Qibla and back, retained the adjusted timings and preference record, and reported **no browser console errors or page exceptions**.
- Targeted ESLint completed with **0 errors**. It reported the existing warning that `PrayerAndQiblaCard.jsx` is ignored because no matching JSX lint configuration was supplied.
- No full application build, APK rebuild, Git operation, deployment or production change was performed.

### Stage 4 items tracked at Stage 3 completion

- Implement the dedicated Namaz dashboard and final adjustment controls using the preference hook and shared effective timing engine. Keep five obligatory prayer rows separate from informational Sunrise. Verify accessible localized controls, validated rejection feedback, reset, selected-location switching, offline rendering and all countdown/date-boundary behavior.
- Salah completion/history and streak calculations still require the SC-003 rules and must remain private and separate from profile preference synchronization. Prayer reminders and SC-006 widgets remain later stages and must consume the same effective timing contract; those integrations may require native Android changes and an APK rebuild for device verification.

## Namaz Dashboard — Stage 4: Dashboard and Timing Adjustment Interface — 19 December 2026

**Status:** The local dashboard and adjustment interface are implemented and focused route, preference and timing verification passed. The work is ready for design review. No Salah tracking, streaks, reminder scheduling, widgets, native changes, deployment or application/APK build was included.

### Implementation

- Added the dedicated `/app/namaz` route. The homepage Prayer Times section opens it, while the Qibla entry remains separate. The Namaz screen uses the existing mobile screen conventions without the global app masthead or bottom navigation.
- `NamazDashboardScreen.jsx` consumes the existing shared effective timing watcher, location-specific adjustment preference hook, location picker and calculation/Madhab settings. It requests adjacent occurrence dates from the shared source/cache path to calculate prior-to-next prayer progress, handle Isha-to-following-Fajr and pre-Fajr transitions, and keep countdowns tied to effective occurrence instants. It does not add a second timing fetch or calculation system. Cached content remains visible through background source revalidation.
- The dashboard presents the selected location, next prayer name/Arabic name/effective time/live countdown, progress, and six chronologically sorted timing entries. Sunrise is marked informational. Original time is shown alongside an adjusted time. No completion, reminder or activity state is fabricated.
- The adjustment surface retains a draft until save. All six entries have one-minute controls and signed values bounded to **-15..+15 minutes**; controls disable at their limits. Reset sets the complete draft to six zeros, the selected-location scope is explicit, and the complete draft is validated against available today/tomorrow source timings before saving. Stage 4.1 removes the standalone Cancel action and confirms before discarding a changed draft.
- Added `setPrayerAdjustmentOffsets()` and the session/hook `setOffsets()` operation to atomically validate and persist all six values as a single location preference update. Existing local/account synchronization, chronology validation and preference storage are reused. The mounted timing watcher immediately recomputes effective timings from original source data after save, without a timetable refetch or duplicate offset application.
- Reused the existing calculation method and Madhab preference keys through `PrayerCalculationSettings.jsx`; no competing preference store or new dependency was added. English and Kannada strings include Arabic prayer labels and localized time-adjustment feedback.

### Changed files

- `src/app/app/AppShell.jsx` — avoid a duplicate global masthead on the dedicated Namaz route.
- `src/app/app/namaz/page.jsx` — new route.
- `src/app/app/features/prayer/NamazDashboardScreen.jsx` and `namazDashboard.js` — dashboard, draft surface and occurrence/progress helpers.
- `src/app/app/features/prayer/PrayerCalculationSettings.jsx` — shared existing calculation/Madhab settings UI and hook.
- `src/app/app/features/prayer/PrayerAndQiblaCard.jsx` — Prayer Times navigation, independent Qibla link, and shared settings UI.
- `src/app/app/features/prayer/prayerAdjustmentSession.js`, `usePrayerAdjustmentPreferences.js` and `src/lib/prayerAdjustmentPreferences.js` — atomic full-offset operation.
- `tests/namaz-dashboard.test.mjs` and `tests/prayer-adjustment-preferences.test.mjs` — occurrence behavior and atomic offset save coverage.
- `docs/REMAINING_WORK.md` — this implementation and verification record.

### Verification

- Preference tests passed **10/10**. Focused Node tests passed for `namaz-dashboard`, `prayer-timing-engine`, `jakim-prayer-times` and `muis-prayer-times`.
- Targeted ESLint reported **0 errors**. It emitted the existing no-matching-config warning for the JSX settings component.
- Playwright opened the real `/app`, `/app/qibla` and `/app/namaz` routes in English and Kannada at **320px and 390px** mobile widths. Verified separate Qibla navigation, six rows and informational Sunrise, settings access, countdown/progress, six adjustment controls, one-minute limit disabling, invalid chronology rejection, reset, draft cancellation, save, location isolation, reload persistence, immediate dashboard/homepage updates without an extra timing request, cached homepage timings during delayed revalidation and no horizontal overflow. Browser console errors and page exceptions: **none**.
- Fresh review screenshots:
  - English dashboard: `/tmp/namaz-stage4-dashboard-en.png`
  - English adjustments: `/tmp/namaz-stage4-adjustments-en.png`
  - English adjustment actions: `/tmp/namaz-stage4-adjustment-actions-en.png`
  - Kannada dashboard: `/tmp/namaz-stage4-dashboard-kn.png`
  - Kannada adjustments: `/tmp/namaz-stage4-adjustments-kn.png`
  - Kannada adjustment actions: `/tmp/namaz-stage4-adjustment-actions-kn.png`
- No full application build, APK rebuild, Git operation, deployment or production change was performed.

### Stage 5 outstanding

- Define and implement private Salah completion records, weekly history and streak rules under SC-003; Sunrise must remain excluded from obligatory Salah tracking. Keep records separate from prayer timing preference synchronization and avoid presenting placeholders as real activity.
- Stage 6 prayer reminders are implemented locally below. Physical Android delivery/permission/restart checks remain outstanding; no APK has been rebuilt.
- Add native widgets only in the approved widget stage, consuming the shared effective timing contract and the same location-specific offsets. Verify update and stale-data behavior on physical devices.

## Namaz Dashboard — Stage 4.1: Visual Refinement — 19 December 2026

**Status:** Visual refinement is implemented and checked in the local English/Kannada mobile routes. Ready for visual approval. The shared timing engine, source priority/cache, preference schema/synchronization and atomic persistence were not modified.

### Refinement details

- `src/app/app/features/prayer/NamazDashboardScreen.jsx` now uses clean sans-serif headings and prayer labels, a restrained brand-blue next-prayer card, integrated Arabic prayer name, distinct time-of-day Lucide icons, a more readable muted Sunrise information label and an explicitly interactive location control. Repetitive clock icons and decorative shadows were removed or reduced.
- Replaced six separate adjustment cards and the ORIGINAL/ADJUSTED strip with one white six-row surface and subtle dividers. Rows show localized/Arabic names, effective time, and a muted struck-through original time only when the draft offset is nonzero. Zero adjustments display one timing plus a zero-minute stepper value.
- Minus/value/plus controls use a shared neutral background, **44px minimum touch targets**, bounded one-minute increments and readable disabled states. Reset changes the draft only. Save stays in a dedicated bottom action area with safe-area padding; the rows remain in the independently scrollable content region above it.
- Simplified adjustment header to one back arrow, title, location and brief explanation. Back closes an unchanged draft immediately; a modified draft uses the existing `ConfirmationDialog` pattern to confirm discard. No standalone Cancel or close button remains.
- English and Kannada screens retain Arabic font support and use appropriately larger Kannada secondary text. Interactive controls provide restrained active-state feedback and respect reduced-motion settings. No dependency or icon library was added.

### Changed files

- `src/app/app/features/prayer/NamazDashboardScreen.jsx` — dashboard typography/icons/spacing and adjustment rows, navigation confirmation, reset draft and anchored actions.
- `docs/REMAINING_WORK.md` — Stage 4.1 record and future Stage 6 proposal.

### Verification

- `node tests/prayer-adjustment-preferences.test.mjs`: **10/10 passed**.
- `node --test tests/namaz-dashboard.test.mjs tests/prayer-timing-engine.test.mjs tests/jakim-prayer-times.test.mjs tests/muis-prayer-times.test.mjs`: **4/4 test files passed**.
- Local Playwright opened the actual homepage and `/app/namaz` in English and Kannada. Both dashboard and adjustment screens were checked at **320px and 390px** for each language. Verified six rows, zero/positive/negative display (including struck-through source time), reset without saving, immediate clean back, dirty-draft confirmation, save placement/visibility, atomic save and immediate effective timing update without a timing request, no horizontal overflow, and no browser console errors or page exceptions.
- Final screenshots:
  - Dashboard English: `/tmp/namaz-stage4.1-dashboard-en.png`
  - Dashboard Kannada: `/tmp/namaz-stage4.1-dashboard-kn.png`
  - Adjustments English: `/tmp/namaz-stage4.1-adjustments-en.png`
  - Adjustments Kannada: `/tmp/namaz-stage4.1-adjustments-kn.png`
  - Positive and negative draft values (English local fixture): `/tmp/namaz-stage4.1-adjusted-values-en.png`
- No full application build, APK rebuild, Git operation, deployment or production change was performed.

### Future scope proposal — Stage 6

- Superseded by the approved Stage 6 scope below: the client requested **short Azaan excerpts in prayer notifications**, not full Azaan playback or a background audio service. Licensed excerpts are still pending asset approval.

## Mobile Language Selector — Targeted bug fix — 20 December 2026

**Status:** The homepage selector and menu were corrected and verified against the actual local `/app` route in English and Kannada. No deployment or application/APK build was performed.

### Root cause

- `AppShell.jsx` rendered the globe as a sibling beside `MobileSelect`'s trigger, so it could never appear inside the button. The compact trigger combined base classes `bg-white text-[#142C54]` with compact `bg-[#0A477F]/55 text-white`. In the actual browser, the generated CSS resolved the trigger to **white background (`rgb(255, 255, 255)`) and white text (`rgb(255, 255, 255)`)**. Its English/Kannada label and chevron were therefore invisible against the rounded white control.
- `MobileSelect.jsx` created the fixed, dark full-screen sheet inside its render parent. The language selector's ancestors include `.app-masthead.relative.isolate.overflow-hidden`, which both clips overflow and establishes a stacking context. The sheet's `z-[120]` was only effective inside that context; it could not rise above later homepage siblings. Local hit-testing at the Hijri calendar returned the later `.app-bottom-nav` despite the open sheet. The clipped backdrop dimmed only part of the page and clicks could reach underlying homepage content. Raising the nested `z-index` alone could not fix either boundary.

### Fix

- `src/app/app/AppShell.jsx` now passes the existing Lucide `Globe` into `MobileSelect` and removes the sibling icon. The compact trigger has a distinct white/brand-blue style with the icon, current language and chevron inside the same 118px-wide button.
- `src/app/app/components/MobileSelect.jsx` now renders open menus/sheets through `createPortal(..., document.body)`, outside masthead clipping and stacking contexts. The compact language choice is a 160px anchored listbox with English/ಕನ್ನಡ options and a current-language checkmark. A full-screen **transparent** hit surface dismisses it on outside taps and prevents those taps from reaching Hijri links or the bottom navigation; it does not dim the page. The component responds to Escape and the existing `alansar:mobile-sheet-back` bridge consumed by `NativeBackHandler`.
- Compact and standard trigger styles are separate class sets, avoiding the conflicting background utility. The existing `AppLanguageContext` and `readMobilePreference`/`writeMobilePreference` storage are unchanged. Selecting a language still updates the current tree directly and persists it through the existing `alansar-app-language` key; authentication, selected location and prayer adjustment records are untouched.

### Verification

- Local Chromium opened `/app` in English and Kannada at **320px and 390px**. Verified actual computed trigger colors, all three visual elements inside the trigger, current-option checkmark, compact menu layering, transparent backdrop, outside tap close without Hijri navigation, Android Back event bridge close, language selection close/update, Qibla navigation and return, reload restoration without a `lang` URL override, preservation of the selected prayer location and a seeded Fajr adjustment, no homepage DOM remount, no prayer-timing source refetch on language switch, no horizontal overflow and **no browser console errors or page exceptions**.
- Screenshots:
  - English selector closed: `/tmp/mobile-language-selector-closed-en.png`
  - English selector open: `/tmp/mobile-language-selector-open-en.png`
  - Kannada selector closed: `/tmp/mobile-language-selector-closed-kn.png`
  - Kannada selector open: `/tmp/mobile-language-selector-open-kn.png`
- The existing localized Question of the Day remains subscribed to language changes and may request its translated copy; the selector does not reload the route or refetch prayer timings. No language persistence, authentication, location or prayer-adjustment architecture was duplicated or replaced.
- No new dependency, Git operation, deployment, production change, full application build or APK rebuild was performed.

## Namaz — Stage 6: Native Prayer Reminders and Short Azaan Sounds — 20 December 2026

**Status:** Local implementation and focused browser/logic verification are complete. The implementation is Android-only. No deployment, production change or APK rebuild was performed. Stage 5 Salah tracking and streaks remain deferred.

### Approved behavior and preference model

- Reminders cover only the five obligatory prayers: Fajr, Dhuhr, Asr, Maghrib and Isha. Sunrise remains informational.
- Every prayer is **Off by default**, including for existing installations. Preferences are device-local and are available anonymously, without modifying account reminder or push preferences.
- Version 1 schema is stored under `alansar-prayer-reminders-v1`:

  ```json
  { "version": 1, "prayers": { "Fajr": "off", "Dhuhr": "off", "Asr": "off", "Maghrib": "off", "Isha": "off" } }
  ```

- Available modes are `chime`, `system`, `silent` and `off`, selected independently for each prayer. Azaan options are hidden because no recording with verified redistribution permission was available in the repository or could be approved for this implementation. No YouTube or unverified recording was used. The settings screen explains that approved short excerpts may be added later.
- The Namaz dashboard now has a reminder action beside each obligatory prayer and a link to the reminder settings surface. The existing `/app/notification-preferences` route also exposes the local reminder panel before account-only push preferences, so reminder choices remain accessible anonymously. English and Kannada UI strings are provided.

### Native architecture and scheduling

- Added `@capacitor/local-notifications` **8.3.2**. `npx cap sync android` registered its native plugin. Android integration uses its scheduled local notification API, permission APIs, notification channels, exact-alarm status APIs and boot restoration receiver. Firebase Cloud Messaging, Vercel and Cloud Scheduler are not used for personal reminders; existing editorial/account push behavior was not changed.
- `PrayerReminderCoordinator` is mounted in the existing app-language/location shell. It watches the existing shared effective timing engine for the next **seven location-local calendar dates**, using the selected location, existing calculation method, Madhab/school and currently applied saved offsets. It uses `occurrenceEpochs`, `occurrenceDates` and the source timezone directly; it does not recalculate prayer times or apply offsets a second time.
- Reminder IDs are stable by prayer and effective occurrence date. Reconciliation cancels/replaces only scheduled records tagged `alansarKind: prayer-reminder`; unrelated local notifications and FCM notifications are not cancelled. Off preferences remove the corresponding prayer's future schedules on reconciliation.
- The seven-day horizon is replenished on app start, app foreground/resume, network reconnection and every six hours while active. App resume re-reads the device timezone for a device-selected location and refreshes after clock/timezone changes. Date-specific source data must come from the shared timing engine/cache; a missing requested date is not replaced with yesterday's values. Previously scheduled alarms can deliver offline. The plugin restores saved notifications after device boot.
- Android 13+ notification permission is requested only following an explicit reminder mode choice or the in-screen Allow action. Android 12+ exact-alarm access is separately inspected. When it is unavailable, reminders are scheduled as **inexact** rather than triggering a surprise system-settings prompt; the UI warns that delivery may be delayed and offers a direct Alarms & reminders settings action. The plugin declares `SCHEDULE_EXACT_ALARM` and boot permissions in its merged Android manifest; the app does not request the policy-restricted `USE_EXACT_ALARM` permission.
- The default system mode uses the plugin's `default` Android channel. The custom gentle chime and silent modes use separate channels. Channel sound is an Android channel property and can be changed by the user; channel behavior becomes immutable after the channel is created. Android system notification controls, Silent mode and Do Not Disturb remain authoritative; no DND bypass is configured. Five daily alarms are well separated for Android's allow-while-idle scheduling limits.
- System clock and timezone edits are detected when the app resumes; OS RTC alarms remain scheduled by their absolute occurrence instant meanwhile. For a device-selected location, the app refreshes its timezone on resume before replacing the seven-day schedule. A force-stopped app cannot execute the JavaScript timing coordinator until reopened, so schedule replacement after a location/timezone edit waits for the next app start/resume.

### Audio provenance

- No Azaan audio was included. The required short religious excerpts need an explicit source and redistribution license/religious-content approval before they can be enabled.
- `gentle-chime.wav` is a **project-generated, non-religious** 1.25-second, 22.05 kHz mono PCM tone assembled from three softly enveloped sine notes. It has no third-party recording source or sample. `prayer_silence.wav` is generated PCM silence used to configure the silent Android channel without relying on an unspecified system default. Both are reproducible with `scripts/create-prayer-reminder-audio.mjs`; the chime is also previewable in the web settings surface.
- Files: `public/audio/gentle-chime.wav`, `android/app/src/main/res/raw/gentle_chime.wav`, and `android/app/src/main/res/raw/prayer_silence.wav`. No Azaan or other religious audio is fabricated.

### Changed files and dependency

- `package.json`, `package-lock.json` — Capacitor Local Notifications 8.3.2.
- `src/app/app/AppLanguageContent.jsx` and `src/app/app/features/prayer/PrayerReminderCoordinator.jsx` — app-wide scheduling lifecycle and shared timing integration.
- `src/app/app/features/prayer/prayerReminderPreferences.js`, `prayerReminderScheduler.js` and `prayerReminderNative.js` — validated local preference schema, occurrence generation, native channels, permission handling, replacement and cancellation.
- `src/app/app/features/prayer/PrayerReminderSettings.jsx` — localized per-prayer mode controls, permission/exact-alarm guidance and chime preview.
- `src/app/app/features/prayer/NamazDashboardScreen.jsx` — per-prayer reminder actions and settings access.
- `src/app/app/features/notifications/MobileNotificationPreferences.jsx` — local reminders accessible outside account-gated push settings.
- `src/app/app/features/prayer/PrayerCalculationSettings.jsx` — same-tab settings-change propagation so calculation method and Madhab changes replan reminders.
- `scripts/create-prayer-reminder-audio.mjs` and the three audio resources above.
- Generated by `npx cap sync android`: `android/capacitor.settings.gradle`, `android/app/capacitor.build.gradle`, `android/app/src/main/assets/capacitor.plugins.json`, and the copied web audio asset. The plugin's library manifest contributes `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `RECEIVE_BOOT_COMPLETED`, and its restore receiver during Android manifest merging. No custom receiver or background service was added.
- `tests/prayer-reminders.test.mjs` and this documentation section.

### Verification results

- `node tests/prayer-reminders.test.mjs`: **6/6 passed** for all-off defaults, independent validated modes, local persistence, seven-day effective occurrences, future-only scheduling, occurrence date/midnight handling, DST epoch preservation, replacement/offset changes, duplicate prevention, permission denial and preservation of unrelated notifications.
- Existing focused regressions passed: `node tests/prayer-timing-engine.test.mjs` (**15/15**), `node tests/prayer-adjustment-preferences.test.mjs` (**10/10**) and `node tests/namaz-dashboard.test.mjs` (**4/4**).
- Playwright exercised the actual local `/app/namaz` and `/app/notification-preferences` routes in English and Kannada at **320px and 390px**. It checked five per-prayer actions and radio groups, default Off, independent chime/silent selection, persistence across language change, chime preview start, no horizontal overflow and **no browser console errors or page exceptions**.
- Browser verification confirms UI and local behavior only; it does **not** prove Android notification delivery, channel sound, exact timing, lock-screen behavior, reboot restoration or permission prompts.
- Targeted ESLint reported no errors, but the repository ESLint configuration ignores the mobile JSX paths used here; this is not recorded as a lint pass. No full build was run.
- `npx cap sync android` completed and its generated plugin registry includes `@capacitor/local-notifications@8.3.2`. No Gradle build, APK rebuild or installation was run.

### Required Android build and physical-device checks

After review, rebuild and install the Android app (`npx cap sync android`, then the approved Android Studio/Gradle APK build). Because `capacitor.config.ts` loads the hosted app from `CAPACITOR_APP_URL`/the production app URL, actual device validation also needs the approved web release to contain these UI changes; no deployment is included here.

On a physical Android device, verify:

1. Start with notifications disabled; confirm all five reminders remain Off. Opt in to one prayer and inspect Android 13+ notification permission behavior.
2. Test exact-alarm access granted and denied on Android 12+ / Android 14+. Confirm denial results in an inexact warning, then grant through Alarms & reminders settings and verify schedule replacement after returning to the app.
3. Schedule a near-future fixture occurrence for each mode. Verify locked-screen delivery, chime preview and notification-channel sound, default system sound, silent no-sound behavior, user-modified channel behavior, and adherence to Silent mode/Do Not Disturb.
4. Change a prayer offset, location, calculation method and Madhab; confirm only future schedules are replaced and use the resulting effective times. Check Isha/Fajr across midnight and a timezone/DST boundary.
5. Deny/revoke notification and exact-alarm permissions, turn individual prayers Off, and verify stale app-owned reminders are removed without affecting editorial/account push.
6. Reboot the device and verify pending alarms restore. Test offline operation with an already scheduled occurrence, force-stopped reopen, foreground resume, manual clock/timezone changes, and the seven-day horizon replenishment.

### Outstanding Stage 6 items and platform scope

- Obtain and approve appropriately licensed **5–10 second Azaan excerpts** (one line only) with documented redistribution permission before displaying any Azaan mode. Preview each approved recording and verify Android channel behavior. Full-length playback and a background audio service remain out of scope.
- Physical-device checks above are outstanding; this is the blocker before claiming reliable native delivery. Request an APK rebuild only after review of this local implementation. No production deployment or APK rebuild was performed.
- Native delivery is currently enabled only on Android. For future iOS support, add/verify iOS notification authorization and scheduling limits, bundle approved custom sounds in the iOS app target, map the sound/silent modes without Android channel IDs, handle pending-notification limits and time/location changes, and repeat physical-device tests. The current UI can retain local preferences on iOS but does not schedule reminders there.
- Stage 5 Salah tracking/history/streaks remain deferred. Native widgets remain a separate future stage.

## Mobile Homepage — Stage 3 Redesign — 20 December 2026

**Status:** The homepage redesign and directly related shared-shell changes are implemented locally. It is ready for visual approval. No public website route, prayer calculation, notification behavior, editorial workflow or data source was changed.

### Approved layout and architecture

- The homepage now follows this order: compact Al Ansar Weekly/language header; selected prayer location and authoritative public Hijri date; compact next-prayer card; Keli Nodi search and Question of the Day; four quick links; Hadith of the Day; Latest Articles; weekly and Moilanjee publication covers; compact Islamic Library grid; anchored bottom navigation.
- The previous decorative masthead, ornament/background treatment, large question panel, full prayer timetable/Qibla preview and featured carousels were removed from the homepage. No feature screen is mounted as a hidden child.
- Homepage sections live in focused components under `src/app/app/features/home/`. They use the Stage 2 appearance provider, semantic variables and existing mobile primitives. The app uses its existing Tailwind/CSS architecture; no second styling system or dependency was added.
- Keli Nodi retains its published Question of the Day request and Q&A search route, with a direct submit-question link. The selected location still opens the existing `LocationPicker`. Hijri display and calendar navigation use `usePublicHijriDates`, `hijriDateLabel` and `buildCalendarRoute`; no new date calculation was introduced.
- The prayer card uses `PrayerAndQiblaCard`'s compact presentation and its existing effective timing watcher, calculation settings, location preference and offset application. It opens `/app/namaz` and reports the next prayer, effective time, countdown and progress only.
- Hadith and article lists reuse `useArticles` and the existing published `hadees` and `home-featured` scopes, preserving focus refresh, one-minute refresh and stale content on request failure. Actual cover-image URLs come from those published responses. Article navigation retains the existing article library routes.
- DigiPaper makes one request to `/api/digipaper/latest`, keeps visibility refresh and stale content behavior, and shows the returned weekly and monthly issue covers. It links to the same archive with the selected issue type/year/language query.
- The library grid links directly to existing category routes and uses the existing custom SVG category assets. Quran Read & Listen navigates to `/app/quran`; its adjacent play/pause control uses the existing `AudioProvider`. The home grid imports category metadata/icons only and did not request the complete devotional or Quran datasets.
- The existing role-aware navigation destinations, active location, notification badge and authentication gating remain in `AppNavigation`. Its surface is docked beneath the homepage's dedicated scroll region, with a top divider and safe-area inset; the initial viewport no longer places content behind the bar.

### Shared segmented control

- `MobileSegmentedControl` was added to `MobilePrimitives.jsx`. It uses a muted semantic surface track and selected semantic surface, compact sans-serif labels, 44px total track height, 38px segment buttons, horizontal overflow, and keyboard arrows/Home/End. It exposes a labelled radio group with `aria-checked` and one tab stop. It respects reduced-motion behavior through shared motion tokens.
- The homepage has no mutually exclusive topic filter or view selector: its library links are independent destinations and must remain multi-destination shortcuts. The segmented control is therefore available for the subsequent application-wide migration; no unrelated or multi-select control was converted in Stage 3.

### Changed files

- `src/app/app/AppShell.jsx` — compact application header and ordered homepage composition; preserves language URL synchronization.
- `src/app/app/AppNavigation.jsx`, `src/app/globals.css` — docked safe-area-aware bottom navigation, homepage canvas and shared segmented-control styling; removed obsolete masthead CSS after confirming no remaining app use.
- `src/app/app/components/MobilePrimitives.jsx` — reusable `MobileSegmentedControl`.
- `src/app/app/features/home/homeCopy.js`, `HomeHijriLocationRow.jsx`, `HomeQuestionSearch.jsx`, `HomeQuickAccess.jsx`, `HomeEditorialSections.jsx`, `HomeLibraryGrid.jsx` — localized, modular homepage content.
- `src/app/app/features/prayer/PrayerAndQiblaCard.jsx` — compact homepage variant while preserving the existing full card behavior for any other consumer.
- `src/app/app/features/digipaper/LatestDigiPaperCard.jsx`, `src/app/app/features/articles/ArticleUI.jsx` — weekly/monthly cover presentation from the existing latest-issues endpoint and neutral homepage-only missing-image fallback.
- `src/app/app/features/devotionals/LibraryIcons.jsx` — optional icon sizing for the compact home grid; default size is unchanged.
- `docs/REMAINING_WORK.md` — this Stage 3 record.

### Verification

- Local Chromium opened the real `/app` route in English and Kannada, Light and Dark appearance, at **320px and 390px** widths and a **640px** viewport height. The Keli Nodi search input remained fully within the initial viewport in all eight combinations (observed lower edge 314.5–350.5px); document width equalled viewport width; the bottom navigation sat beneath the scroll region without covering initial content; no browser console errors or page exceptions were reported.
- The published Question of the Day and actual published Hadith/Latest Article titles were rendered in the local route. The local APIs returned Firebase Storage URLs for article covers and weekly/monthly DigiPaper covers. The UI reserves stable image ratios and renders API image URLs directly. Most remote images did not load in local browser captures (0–2 successfully decoded remote images per tested combination); one Kannada Hadith cover rendered in the reviewed full-page capture. Visual confirmation of the entire image set remains outstanding in the review environment.
- Prayer data resolved through the existing manual timing API, the next prayer/countdown/progress rendered, and the page made no request matching devotional/Quran datasets. The inspected route links point directly to Namaz, Qibla, Calendar, DigiPaper, article library, existing devotional category routes and Quran. No horizontal overflow was found.
- Screenshots: initial viewport at `/tmp/alansar-stage3-home-{en,kn}-{light,dark}-{320,390}-viewport.png`; full-page captures at `/tmp/alansar-stage3-home-{en,kn}-{light,dark}-390-full.png`.
- Focused tests passed: `tests/namaz-dashboard.test.mjs`, `tests/prayer-timing-engine.test.mjs`, `tests/prayer-adjustment-preferences.test.mjs`, `tests/hijri-calendar-public.test.mjs`, and `tests/digipaper-widgets.test.mjs` (**5/5 test files**). `tests/mobile-articles.test.mjs` has 3 passing subtests and one existing fixture failure: its publish request expects HTTP 200 but `update-status` returns 403 for `fixture-admin` at line 166. That test failure is independent of the presentation changes. Targeted ESLint was not a useful check because the current ESLint config ignored the selected mobile JSX files.
- Re-ran the Stage 2 actual-route browser matrix for Namaz and Qibla in English/Kannada, Light/Dark, 320px/390px; it reported **no failures**, including Namaz adjustment controls and Qibla aligned/unaligned appearance.
- System appearance was checked on `/app`: the stored `system` preference followed an emulated OS change from Light to Dark without being replaced.
- No full application build, Git operation, deployment, production change, dependency install or APK rebuild was performed.

### Limitations and migration work

- Browser screenshots may show solid fallback fields instead of remote cover imagery when Firebase Storage image requests cannot complete in the local browser environment. The published records do include their cover URLs, and the page renders them as `<img>` elements; repeat image delivery checks in the approved visual-review environment.
- Native Android status/navigation bars still depend on the existing Capacitor bridge and device WebView behavior. This stage changed only web safe-area CSS; no native dependency/configuration or APK change was made. Physical-device verification remains outstanding.
- Appearance selection/persistence and system-change behavior remain owned by the Stage 2 provider. The home route consumes its root semantic variables and does not add Firebase synchronization or another theme state.
- The responsive screenshots verify the search remains above the bottom-navigation boundary at 640px height. Shorter devices, browser chrome changes and physical Android safe-area insets still need device review.
- Application-wide replacement of remaining component-local colors, typography and decorative elements remains later migration work. The Namaz/Qibla dashboard screens were regression-checked but not redesigned. Q&A workflow recovery, Azaan licensing/native notification reliability, scroll preservation across remaining routes and APK rebuild/device checks remain outstanding as previously recorded.

## Mobile Homepage — Stage 3.1: Compact Articles and DigiPaper Widgets — 20 December 2026

**Status:** Latest Articles, Hadith and DigiPaper now use the shared snap carousel as appropriate. Focused English/Kannada, Light/Dark route, interaction and DigiPaper regression checks passed. Actual-route browser screenshots are ready for visual review.

### Implementation

- Replaced the separate article and DigiPaper grids with aligned **Latest Articles** and **DigiPaper** widgets in a two-column home section. Each has the same fixed 176px carousel viewport and 28px pagination area, a compact section-heading link with a chevron, a single visible card, and stable cover dimensions. The headings and carousels remain equal height at 320px and 390px widths; the Islamic Library therefore begins substantially sooner than with the former grids.
- Added an opt-in `snap` presentation to the existing `PublicationCarousel`. Other consumers continue to use its prior carousel behavior. The home mode uses native horizontal overflow, mandatory scroll snapping, smooth movement, independent component state, no autoplay and no looping. Dot controls expose the active slide and keyboard arrows/Home/End move between slides. Horizontal swipe clicks are suppressed so a drag does not open the card. A requested-index guard keeps an in-progress pagination choice from being overwritten by a stale scroll event.
- Latest Articles reuses `useArticles` with the existing `home-featured` published scope and API/cache behavior. The source already returns published articles in descending publication order. The widget retains actual `coverImage` URLs, shows a two-to-three-line title without secondary metadata, and opens the corresponding article detail route. Its section heading opens the existing Articles listing.
- DigiPaper continues to make one request to `/api/digipaper/latest` and retains its existing foreground refresh and stale-content behavior. The weekly and monthly slides use the latest published issues returned by the existing API, actual cover URLs, publication names and issue dates. Card links retain the existing issue type/year/language query and reader-side access restrictions; the heading opens the archive.
- Schema inspection found the existing publication types `weekly`, `monthly` and `special`. The third DigiPaper slide uses the latest published `special` issue, displaying its actual title, cover and date. Weekly and monthly (Moilanjee) slides retain their existing labels and data. A genuinely missing issue uses the archive fallback rather than invented content. No yearly type or record was added.
- Restored the previous Hadith carousel selection and order: the existing `hadees` scope selects published Hadith entries, ordered newest `publishedAt` first with the existing `createdAt` fallback and deterministic tie-break, using the established seven-item limit and translation fallback. The redesigned card keeps the image above its title and short excerpt, uses fixed per-viewport card dimensions, and retains the Hadith detail route. Swiping and pagination reuse the loaded list.
- No data-fetching code was added for swipe or pagination. The homepage uses one existing `hadees` request, one `home-featured` request and one latest DigiPaper request per mount. Swiping retains each component and data instance.

### Changed files

- `src/app/app/AppShell.jsx` — places the two widgets side by side in the existing homepage composition.
- `src/app/app/features/PublicationCarousel.jsx` — adds the opt-in, accessible native scroll-snap presentation and guarded pagination while retaining the existing carousel mode.
- `src/app/app/features/home/HomeEditorialSections.jsx` — compact article card and linked section heading, using the existing published article hook and routes.
- `src/app/app/features/digipaper/LatestDigiPaperCard.jsx` — weekly/monthly/special slides with published issue routes and preserved cover handling.
- `src/app/app/features/home/homeCopy.js` — localized Hadith and special publication carousel labels.
- `docs/REMAINING_WORK.md` — this Stage 3.1 implementation and verification record.

### Verification

- Opened the actual `/app` route in English and Kannada, Light and Dark, at **320px and 390px**, with a 640px mobile viewport. All eight combinations kept Latest Articles and DigiPaper side by side at **144px each at 320px** and **179px each at 390px**, both with **176px** carousel viewports. The Hadith carousel spans the content width (**296px at 320px; 366px at 390px**) and stays **256px / 290px** tall. The document did not overflow horizontally. Keli Nodi search bottom remained at 350.5px in the initial viewport.
- Confirmed seven published Hadith entries in existing order and direct Hadith route navigation; actual published article and Hadith image URLs; weekly, Moilanjee and the `special` issue route. The current special slide displays **2026 Meelad Special**, dated **17 Aug 2026**, from the published API response. In the local browser environment, some Firebase Storage images did not decode, so screenshots show fallback surfaces for some covers; the cards retain the actual API image URLs. Image delivery should be reviewed in the visual-approval environment.
- The focused browser interaction check verified independent horizontal scrolling and active-dot changes for all three carousels, selection of the Special issue slide, Hadith card navigation, protection against a swipe triggering a card link, vertical homepage scrolling, stable dimensions and no additional requests while switching slides. The full English/Kannada, Light/Dark, 320px/390px route matrix reported no console errors or page exceptions.
- `node tests/digipaper-widgets.test.mjs`: **passed**. `tests/mobile-articles.test.mjs` was attempted but retains the existing admin-fixture authorization failure (the fixture publish request returns 403 instead of its expected 200), already recorded in the Stage 3 verification notes; this implementation did not change the route or authorization logic.
- Screenshots (full page and initial viewport): `/tmp/alansar-stage31-{en,kn}-{light,dark}-390-full.png` and `/tmp/alansar-stage31-{en,kn}-{light,dark}-{320,390}-viewport.png`.
- No dependency, full application build, Git operation, deployment, production change or APK rebuild was performed.

### Remaining limitations

- Actual cover image decoding depends on Firebase Storage delivery to the local review browser; some screenshots show fallback surfaces even though the published URLs are present. Review those covers where image access is available.
- The existing publication model has no yearly type. The homepage uses the existing published special issue without changing its type.

## BUG-001 — Yearly DigiPaper Publication Investigation — 20 December 2026

**Status:** Read-only investigation complete. The claimed yearly issue cannot be identified confidently from the stored publication metadata. No application source or publication record was changed.

### Confirmed model and selection path

- The `digipaper_issues` records use `weekly`, `monthly` and `special`. `src/lib/digiPaperEditions.js` is the shared type list. The active upload interface (`src/components/DigiUpload.jsx`; also the route wrapper at `src/app/admin/digipaper/upload/page.jsx`) offers those three choices, and `src/components/DigiManage.jsx` filters/labels those same types. The public archive in `src/app/digipaper/page.jsx` accepts exact type filters for weekly, monthly or special. No yearly type is represented in the current schema helpers, upload UI, public filter or latest-issues API.
- The public data helper `src/lib/digiPaper.js` selects `status == "published"`, applies the existing public-visibility rules (`visibility` absent/null/true/`public`, `isPublished` not false and no `deletedAt`), then filters by exact stored type. `getLatestDigiPapers()` selects the latest date-ordered displayable cover for each value in `editionTypes`; cover URLs are checked for Firebase Storage origin and an image response. The API route is `src/app/api/digipaper/latest/route.js`.
- `src/app/app/features/digipaper/LatestDigiPaperCard.jsx` maps the returned `weekly`, `monthly` and `special` issues to the three homepage slides. The homepage does not query or select a `yearly` type. The earlier documented Yearly slot was empty because the source type/API selection had no `yearly` entry or matching returned record; the empty slot alone does not establish that the owner's uploaded issue is absent. The later Stage 3.1 change points the third slide at the newest returned Special issue.

### Read-only record results

Queried the configured Firestore project `alansarweekly-a8d84` without writing. The collection contained **316** records: **193 weekly, 96 monthly and 27 special**. All 316 had `status: published`; none had a stored `yearly` type. No title or slug contained `year`, `yearly`, `annual` or `yearbook`. The homepage's current selections, matching its date ordering, visibility and image checks, are:

| Homepage slide | Stored type | Stored title | Status | Stored publish date (UTC) | Cover |
| --- | --- | --- | --- | --- | --- |
| Al Ansar Weekly | `weekly` | 2026 september 14-27 Volume: 36 - Issue: 04 | published | 2026-12-09 | Present; accessible image response |
| Moilanjee | `monthly` | 2026 October Moilanji | published | 2026-10-26 | Present; accessible image response |
| Special (current third slide) | `special` | 2026 Meelad Special | published | 2026-08-17 | Present; accessible image response |

The 27 published `special` records are the most relevant owner-confirmation candidates because they can represent one-off editions without a separate yearly type. Every row below has stored type `special`, status `published`, and a cover URL. Their visibility-related fields are absent, which the existing public-visibility helper treats as public for legacy compatibility. Cover availability is based on a read-only `HEAD` request and image content-type check; all were accessible except the specifically marked row.

| Candidate title | Stored slug | Publish date (UTC) | Cover response |
| --- | --- | --- | --- |
| 2026 Meelad Special | `2026meeladspecial` | 2026-08-17 | Image available |
| 2026 Eidul Fithar Special | `2026eidulfitharspecial` | 2026-03-16 | Image available |
| 2026 Ramzan Special | `2026ramzanspecial` | 2026-02-16 | Image available |
| 2025 Meelad Special | `2025meeladspecial` | 2025-09-01 | Image available |
| 2025 Bakrid Special | `2025bakridspecial` | 2025-06-02 | Image available |
| 2025 Eidul Fithr Special | `2025eidulfithrspecial` | 2025-03-24 | Image available |
| 2025 Ramzan Special | `2025ramzanspecial` | 2025-02-24 | Image available |
| 2024 Meelad Secial | `2024meeladsecial` | 2024-09-09 | Image available |
| Al Ansar Bakrid -2022 | `alansarbakrid-2022` | 2022-07-03 | Image available |
| Al Ansar Milad Special - 2021 | `alansarmiladspecial-2021` | 2021-10-11 | Image available |
| Al Ansar Milad Special - 2020 | `alansarmiladspecial-2020` | 2020-10-29 | Image available |
| 2020 Meelad Special | `2020meeladspecial` | 2020-10-19 | URL present; no accessible image response |
| 2020 July 27-Aug9 Volume: 29 - Issue: 27-28 | `2020july27-aug9` | 2020-07-27 | Image available |
| Al Ansar Bakrid -2020 | `alansarbakrid-2020` | 2020-07-27 | Image available |
| Al Ansar Milad Special - 2019 | `alansarmiladspecial-2019` | 2019-11-27 | Image available |
| 2019 November04-November 17 Volume: 29 - Issue: 01-2 | `2019november4-november17` | 2019-11-03 | Image available |
| Al Ansar Bakrid -2019 | `alansarbakrid2019` | 2019-08-05 | Image available |
| Al Ansar Edul Fithar - 2018 | `alansaredulfithar2019` | 2019-05-27 | Image available |
| 2019 may27-june9 Special | `2019may27-june9` | 2019-05-26 | Image available |
| 2019 APL29-may12 special | `2019apl29-may12` | 2019-04-29 | Image available |
| Al Ansar Ramzan Special - 2019 | `alansarramzanspecial2019` | 2019-04-29 | Image available |
| 2018 Meelad Special | `2018meeladspecial` | 2018-11-12 | Image available |
| Al Ansar Milad Special - 2018 | `miladspecial2018` | 2018-11-12 | Image available |
| Al Ansar Bakrid -2018 | `alansar-bakrid-2018` | 2018-08-13 | Image available |
| Al Ansar Edul Fithar - 2018 | `alansar-edul-fithar-2018` | 2018-06-11 | Image available |
| Al Ansar Ramzan Special - 2018 | `alansar-ramzan-special-2018` | 2018-05-14 | Image available |
| Al Ansar Milad Special - 2017 | `alansar-milad-special-2017` | 2017-11-20 | Image available |

The list includes records whose title is not overtly an annual publication; it also includes a July 2020 regular volume/issue stored as `special`, demonstrating that the type by itself is not enough to identify the yearly edition. No evidence supports naming **2026 Meelad Special** as the yearly issue. A yearly publication could also have been uploaded under weekly or monthly with no identifying title/slug, so the data cannot establish the owner's intended record without a title, cover or slug confirmation.

### Finding and smallest correction

The original Yearly slide was empty because its requested `yearly` category did not exist in the supported type list or latest-issues response. The current replacement successfully shows the latest Special issue, but this is not proof that it is the uploaded yearly publication. Ask the project owner to identify the matching title/cover from the existing records (starting with the Special candidates above). Once confirmed, point the homepage slide at that existing issue and display its stored title/date; keep the stored type and existing issue route/access checks unchanged. Do not add a type, relabel an issue or mutate a record. If none of the candidates matches, the owner should supply the existing issue's title or slug for a read-only lookup across the remaining types.

### Scope

- Read-only code inspection and Firestore query only. No app source, database record, production configuration, deployment, Git operation, build or APK was changed/run.
- Relevant implementation files inspected: `src/lib/digiPaperEditions.js`, `src/lib/digiPaper.js`, `src/lib/contentVisibility.js`, `src/app/api/digipaper/latest/route.js`, `src/app/app/features/digipaper/LatestDigiPaperCard.jsx`, `src/app/digipaper/page.jsx`, `src/app/admin/digipaper/upload/page.jsx`, `src/components/DigiUpload.jsx` and `src/components/DigiManage.jsx`.
- Physical-device swipe feel, browser chrome/safe-area differences and screen-reader interaction remain part of later device/accessibility review. No publication access policy or API/schema was changed.

## UI-001 — Restore Al Ansar Branding in the Mobile Homepage Header — 20 December 2026

**Status:** Implemented and verified locally. The compact homepage header now displays the supplied Al Ansar logo beside the localized application title. No other branding asset or homepage section was changed.

### Implementation

- `public/al-ansar-logo.png` is a 1312×1199 PNG. Its visible non-transparent artwork is approximately 987×982, with unnecessary transparent outer margins. `AppHeader` clips the image inside a fixed **34×34px** wrapper and scales the image proportionally to **45px** wide so the artwork fills that wrapper without distorting the source or editing/replacing the supplied asset.
- The logo sits immediately before the existing English/Kannada title with a consistent 6px gap. The title remains a single-line, non-truncated brand label at the tested widths.
- The language selector width is now **100px**. Its compact trigger has a **44px** minimum touch height. Header bottom padding was reduced to preserve the existing **56px** compact header height.
- The image uses explicit intrinsic dimensions and `priority`; the fixed wrapper reserves its final layout space before image decoding. Existing language selection state, menu and persistence behavior remain unchanged.

### Changed files

- `src/app/app/AppShell.jsx` — adds the cropped-in-CSS logo treatment and adjusts only header spacing/selector width.
- `src/app/app/components/MobileSelect.jsx` — raises the compact selector trigger to a 44px touch target while retaining its existing behavior.
- `docs/REMAINING_WORK.md` — records UI-001 implementation and verification.

### Verification

- Opened the actual `/app` route in English and Kannada, Light and Dark, at **320px and 390px**. All eight combinations reported a 56px header, loaded 34×34px logo wrapper, 100px selector, 44px selector height, no page overflow, and the complete localized title fitting its measured text width. No browser console errors were reported in the final matrix.
- Opened the selector and changed English to Kannada at 320px; the localized brand updated and the existing `alansar-app-language` preference persisted. No route or language logic changed.
- Screenshots: `/tmp/alansar-ui001-{en,kn}-{light,dark}-{320,390}.png`.
- No dependencies, unrelated homepage changes, full build, Git operation, deployment, production change or APK rebuild were performed.

## UI-002 and UI-003 — Keli Nodi Prominence and Full Question of the Day — 20 December 2026

**Status:** Implemented and verified locally. Changes are limited to the Keli Nodi card, its localized copy and app-scoped semantic border tokens.

### Implementation

- Added a compact Lucide conversation icon beside the Keli Nodi heading. The outer card now uses the shared `--mobile-border-strong` token, with restrained Light and Dark values. Existing surface, radius and subtle card shadow remain; no gradient or decorative effect was added.
- Kept the existing Ask a question link and search form behavior. The enabled Search button uses `--mobile-interactive` and its semantic hover token. Its disabled appearance uses `--mobile-disabled` and `--mobile-text`; submitting still navigates through the existing search route.
- Moved Question of the Day into a lightly blue-tinted `--mobile-selected` surface. The star and localized label remain. The question uses normal wrapping, explicit `overflow-wrap:anywhere`, readable 14px text and 1.5 line height, with no truncation or line clamp. Its height follows the content.
- Made the whole question surface the existing answer link and added a compact localized Read answer action. Question fetching, cache state, translation behavior, unavailable/error feedback and retry logic are unchanged. No question content or additional request was added.

### Changed files

- `src/app/app/features/home/HomeQuestionSearch.jsx` — icon, stronger semantic border, interactive/disabled search styles and full tappable Question of the Day surface.
- `src/app/app/features/home/homeCopy.js` — localized Read answer action.
- `src/app/globals.css` — app-scoped Light and Dark `--mobile-border-strong` values.
- `docs/REMAINING_WORK.md` — UI-002/UI-003 implementation and verification record.

### Verification

- Opened the real `/app` route in English and Kannada, Light and Dark, at **320px and 390px**. Long localized question fixtures rendered in full, without clipping or horizontal overflow. Keli Nodi’s search field ended at **315px** in the 640px initial viewport in every combination. No browser errors or page exceptions were reported.
- Compared short and long English questions at 320px: the card grew naturally from **223px to 622px**; returning to the long question restored the same card height. The complete long question had no line clamp and its content height fit the rendered text surface.
- Verified the question surface resolves to the existing `/app/qna?answer=…` route, Ask a question opens `/app/qna/submit`, and search submission opens `/app/qna?query=…`. The enabled search state uses the interactive brand token; the empty search remains disabled.
- Screenshots: `/tmp/alansar-ui002-003-{en,kn}-{light,dark}-{320,390}.png`.
- `node --test tests/question-of-day.test.mjs`: **passed**. No dependency, Git operation, deployment, production change, full build or APK rebuild was performed.

## BUG-002 — Quran Audio Playback Investigation — 20 December 2026

**Status:** Corrected locally and verified in Chromium using the actual application routes. No native WebView policy or Android source was changed. The hosted production route remains unchanged because deployment was not authorized.

### Confirmed cause and evidence

- The reader button calls `playRecitation()` in `src/app/app/quran/page.jsx`. It first awaits `/api/audio/recitation?surah=1`, then calls `player.playTrack(...)`. If the API request fails, the catch is intentionally empty and no player/error feedback is shown. Consequently, neither `AudioPlayerContext` nor `HTMLAudioElement.play()` is reached, and the Quran screen remains unchanged.
- The API handler in `src/app/api/audio/recitation/route.js` requests MP3Quran's `/v4/recitations/mishary-alafasy/r1/surahs/1?locale=en`. On 20 December 2026, the live MP3Quran endpoint returned **HTTP 400** with `unknown_parameter` for `locale`. The handler maps a non-OK upstream response to **HTTP 502** (`Recitation unavailable`). The actual local `/app/quran?surah=1&ayah=1` browser run made this API request, received 502, and reported that failed resource in the console. Its audio-play probe recorded **zero `play()` calls and zero media events**; the shared detached audio object never received a source. This reproduces a failure before playback in a standard Chromium browser; it is not evidence of an Android-only playback defect.
- The same endpoint without the unsupported query parameter returned **HTTP 200** and the valid Surah 1 URL `https://server8.mp3quran.net/afs/001.mp3`. That URL redirected to `https://cdn.mp3quran.net/audio/mishary-alafasy/r1/001.mp3`; the final response was **206** for a byte-range request, `Content-Type: audio/mpeg`, and the returned bytes were identified as an ID3/MP3 file. Thus the current catalogue URL and stream are accessible.
- To separate the API failure from player behavior, the actual Quran route was exercised with a test-only browser response supplying that verified URL; no repository source was changed. Following the real button tap, `audio.play()` resolved with user activation still active, emitted `playing` and `timeupdate`, stayed unpaused with no media error, and `currentTime` advanced to approximately **5.59 seconds**. This confirms the shared player and MP3 stream work in Chromium when the API returns a URL.
- The actual `/app/radio` route was also clicked in Chromium. `/api/audio/radio` returned the MP3Quran Radio 79 URL (`https://backup.qurango.net/radio/mishary_alafasi`); the stream responded `audio/mpeg`. `play()` resolved, `playing` and repeated `timeupdate` events fired, and `currentTime` advanced to approximately **8.82 seconds**. The radio API does not share the recitation endpoint's rejected `locale` parameter behavior.

### Tap lifecycle and Android assessment

- `src/app/app/features/audio/AudioPlayerContext.jsx` constructs one detached `new Audio()` in an effect, attaches `playing`, `waiting`, `pause`, `error` and timing listeners, and awaits `audio.play()`. Its `playing` status is driven by the media `playing` event, not merely by changing the icon. However, the reader swallows API/playback exceptions before exposing them to the user; the provider maps `NotAllowedError` to `paused` without a visible rejection detail.
- The reader has an asynchronous catalogue fetch between the tap and `audio.play()`. In this Chromium run, the verified asynchronous route response completed while `navigator.userActivation.isActive` was still true and playback succeeded. That makes a general browser activation failure unsupported by the observed evidence. Whether the same sequence is accepted by the target Android System WebView remains unverified.
- `capacitor.config.ts` points the Android app at a hosted `/app` URL. `MainActivity.java` only extends `BridgeActivity`; no application override of media gesture settings was found in `MainActivity.java` or `AndroidManifest.xml`. Android documents `WebSettings.setMediaPlaybackRequiresUserGesture` as defaulting to `true` ([Android WebSettings reference](https://developer.android.com/reference/android/webkit/WebSettings#setMediaPlaybackRequiresUserGesture%28boolean%29)). This default does not explain the reproduced failure because the broken request prevents the play call entirely. Native background continuation, audio focus and lock-screen behavior remain separate device checks.

### Affected files and correction

- `src/app/api/audio/recitation/route.js` — removed unsupported `locale=en`, retained the 24-hour upstream/cache headers and response shape, retained Surah validation and MP3Quran HTTPS host validation, and reads duration from the current payload's `data.duration_ms`. The route still resolves each Surah dynamically; no individual audio URL is hardcoded. Also imported the already-referenced `MP3QURAN_SOURCE` constant so successful responses do not fail while constructing the response.
- `src/app/app/quran/page.jsx` — replaced the empty catch with localized English/Kannada loading, confirmed-playing and failure feedback. Failed API or player starts show an accessible retryable message. A ref guard plus disabled/busy controls prevents repeat requests while a recitation is loading. The page only says playback is active after the shared player reports its media `playing` event.
- `src/app/app/features/audio/AudioPlayerContext.jsx` — `playTrack` now returns a start result to callers and reports rejected `play()` promises as `error`, including `NotAllowedError`, instead of treating them as a paused state. Toggle retries set loading until playback is confirmed and report rejection through the shared error state. Existing one-element playback, radio/recitation exclusivity, controls and Media Session behavior remain in place.
- `tests/audio-recitation.test.mjs` — focused route contract, validation, caching and untrusted-host regression coverage.
- `src/app/api/audio/radio/route.js` and `src/lib/audioCatalog.js` — inspected and exercised as comparison paths; the radio route works and the catalog constants resolve the expected provider/reciter IDs. No defect confirmed in these files.
- Android files inspected: `capacitor.config.ts`, `android/app/src/main/java/com/alansarweekly/app/MainActivity.java`, and `android/app/src/main/AndroidManifest.xml`. No native playback setting or missing Internet permission was identified.

### Stage 2 correction verification

- The corrected local `/api/audio/recitation` route returned **HTTP 200** from actual MP3Quran responses for Surahs **1, 2, 36 and 114**, with dynamically returned valid `server8.mp3quran.net` stream URLs, title, source and the expected cache header.
- Through the actual `/app/quran` route, all four Surah selections loaded their MP3 URLs and emitted `playing` and repeated `timeupdate` events. `currentTime` advanced beyond one second in each run. Surah selection switched the shared player's URL to the corresponding MP3. Pause set the element to paused; resume emitted `playing` and continued advancing time.
- The Radio route and live MP3Quran stream were exercised; its catalogue lookup timed out intermittently during one later run, so the same-element identity check supplied the already verified Radio 79 metadata URL to the actual `/app/radio` UI. Quran and Radio play calls used the same single `HTMLAudioElement`; no second player was introduced.
- A simulated recitation API 502 displayed the English failure message and the subsequent actual API request retried successfully and displayed the playing state. A Kannada route check displayed `ಪಠಣವನ್ನು ಪ್ಲೇ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.` During a delayed simulated response, the controls became disabled/busy and only **one** recitation request was sent despite the pending-tap check.
- `node --test tests/audio-recitation.test.mjs`: passed. `node --test tests/quran-dataset.test.mjs`: passed. Actual-route browser runs had no page exceptions; the only captured console resource error was the intentionally simulated HTTP 503.

### Rebuild and remaining verification

- A server-only correction to `/api/audio/recitation` does **not** require rebuilding the APK: Capacitor is configured to load the hosted application URL. It does require the corrected server code to be present in the environment the app uses. A future native WebView-setting change would require a new APK; none is recommended based on current evidence.
- Physical Android verification remains required: tap a recitation in the installed app, confirm the hosted recitation API returns 200 and the stream request returns audio bytes, observe `playing`/`timeupdate` and advancing current time, and listen for audible output. Repeat with Quran Radio, then test foreground/background, screen lock, audio focus/interruption and network recovery as separate lifecycle checks. If `play()` is rejected with `NotAllowedError` on device despite the corrected API, investigate WebView gesture timing with device logs; the native gesture policy remains unchanged.
- No APK build/rebuild, dependency operation, Git operation, deployment, production change or full build was performed.

## UI-008 — Minimal Quran Playback Feedback — 20 December 2026

The Quran reader now shows concise English/Kannada loading, playing and failed states beside the existing recitation control. The retryable error message explains that playback failed, and repeated taps are blocked while the request/player is loading. Success is shown only after the shared audio element emits its `playing` event. The broader shared player interface was subsequently implemented under UI-011 below.

## UI-007 and BUG-003 — Shared Quran Surah Metadata and Local Search — 20 December 2026

**Status:** Implemented locally and verified against the bundled Quran package and the actual English/Kannada `/app/quran` route. No Quran text, identifier, dataset schema, bookmark ID, reading-state shape or external data request was changed.

### Metadata and provenance

- `src/lib/quranSurahMetadata.js` is the shared 114-Surah name layer. It exposes number, canonical transliteration, original Arabic name, translated meaning, Ayah count, revelation classification and aliases. Arabic names, English meanings, counts, classifications and legacy transliterations are derived from the existing official Tanzil metadata already bundled in `public/quran/source/tanzil-quran-data.js`; it adds no competing Quran text or remote metadata source.
- Canonical display transliterations use the familiar spelling requested for the Quran module (for example **Al-Fatihah**, **Al-Baqarah**, **Ya-Sin**, **Ar-Rahman** and **Al-Mulk**). Existing Tanzil transliterations and translated names remain aliases; the reviewed common-alias table adds variants such as Fatiha/Fatihah, Yaseen/Yasin/Ya Sin, Baqara/Baqarah and Rahman/Rehman. Original Arabic names remain available as aliases and metadata.
- `public/quran/quran.json`, `public/quran/source/tanzil-quran-uthmani-v1.1.txt`, the dataset generator, schema version 1, all 6,236 Arabic Ayah strings and all Juz boundaries remain unchanged. Existing local snapshots remain readable because the metadata helper uses the existing Surah record fields and stable number ordering.

### Search and integration

- `src/lib/quranSearch.js` resolves canonical names and exact aliases before partial name matches and Arabic verse-text matches. It supports translated meanings, Arabic Surah names, numeric Surah lookup, name-plus-Ayah lookup and number-plus-Ayah lookup. Invalid Surah/Ayah ranges return no result. Results target existing `quran:SSS:AAA` identifiers and deep links.
- `src/lib/quranLocalStore.js` now normalizes Latin/Arabic combining marks and common hyphen/apostrophe variants for search only. Quran display text remains untouched.
- `src/app/app/features/quran/useQuranReader.js` attaches canonical labels to the existing reader entries and exposes the shared metadata. `src/app/app/quran/page.jsx` uses transliterated names as primary titles in the list, continue-reading card, recitation control and results; translated meanings remain secondary list/search data.
- `src/lib/bookmarkContent.js` resolves saved Quran bookmarks to the canonical Surah title while preserving their current IDs and route. The recitation API retains its fields and now gives the shared player title the canonical Surah name through `src/app/api/audio/recitation/route.js`.
- Search uses the already loaded bundled/local dataset and makes no Firebase or external search requests. It does not alter local reading-progress preferences or bookmark identifiers.

### Verification

- `tests/quran-search.test.mjs` passes: metadata exists for all 114 ordered Surahs; Surah numbers and generated first-Ayah IDs are unique; canonical and common alias examples resolve; Arabic/translated-name lookup works; direct Ayah lookup returns the exact stable ID; invalid Ayah numbers, empty and unmatched searches return no result; existing Arabic verse search still finds the bundled Ayah. It also asserts the current dataset schema and legacy `quran:SSS:AAA` format.
- `tests/quran-dataset.test.mjs` passes, retaining source hashes, all 114 Surahs/6,236 Ayahs/30 Juz and exact Arabic text. `tests/audio-recitation.test.mjs` passes with canonical audio titles, dynamic MP3Quran URLs, validation and cache contract.
- Chromium exercised the actual `/app/quran` route in English and Kannada. English `Yaseen 12` opened **Ya-Sin 36:12**; the translated query **The Opening** returned **Al-Fatihah**; invalid **Yaseen 84** returned no results. Kannada `Baqarah 255` opened **Al-Baqarah 2:255** and retained Kannada UI labels. The route used the bundled Quran JSON twice across the two isolated browser sessions and issued **zero remote search requests**. No console errors or page exceptions occurred.
- No full application build, dependency install, Git operation, deployment, production change or APK rebuild was performed.

### Remaining limitations

- The alias list covers the existing Tanzil transliteration, translated meaning and common reviewed spelling variants; transliteration has multiple community conventions, so new user-reported aliases may still be added to this same table.
- Android physical-device/offline verification remains outstanding under the existing Quran release checks. No native or dataset packaging changes were made.

## UI-005, UI-006 and UI-010 — Quran Listing, Reader Appearance and Surah Artwork — 20 December 2026

**Status:** Implemented locally and verified in Chromium on the actual `/app/quran` route. The design consumes the Stage 2 mobile tokens and existing Stage 3 `MobileSegmentedControl`; no second styling system or audio engine was introduced.

### Implementation

- Added `src/lib/quranArtwork.js` with the six approved Ocean, Emerald, Twilight, Desert, Midnight and Rose endpoint pairs. A seeded Fisher–Yates shuffle assigns all 114 stable Surah numbers evenly: exactly 19 per family. The mapping depends only on the Surah number and fixed seed, not language, appearance, session state or device. Added `src/app/app/features/quran/SurahArtwork.jsx`, which composes layered local CSS gradients and the bundled Noto Naskh Arabic font for compact square artwork and a larger 16:9 treatment. No image files, network artwork or storage were added.
- Replaced the decorative legacy Quran listing header and ivory/gold list with shared compact headers, semantic page/surface/text/border tokens, compact rows and the existing segmented primitive. Surah rows use the shared metadata for canonical transliterated titles, number, Ayah count and revelation classification. Main row and circular play control are separate accessible targets. Juz entries continue to navigate to their existing dataset boundary; Saved continues to link to `/app/saved`.
- Search remains entirely local through the completed BUG-003 `searchQuran` path. Search results use the same artwork and row, name/alias matches show the Surah’s Ayah/revelation summary, and direct Ayah/verse results visibly identify Surah and Ayah and show the Arabic excerpt. Added an accessible clear control and localized empty-result state. Search ranking, normalization, alias coverage and stable `quran:SSS:AAA` IDs are unchanged.
- Added list-side recitation actions that call the existing `/api/audio/recitation` route and shared `AudioPlayerContext`. The page-level request guard blocks repeated requests while loading; current track state drives loading, playing, pause/resume and retry feedback. The row play control does not navigate. The reader retains its existing recitation action and mini-player integration.
- Migrated the Quran reader shell and controls to mobile semantic tokens and sans-serif interface text. The persisted “white” reader surface now follows the app appearance; existing sepia/dark reader choices, Arabic text, font size, bookmarks, reading progress and previous/next navigation remain. `ArabicReader` receives an opt-in mobile appearance prop so its existing devotional-library presentation is unchanged. Its Quran bookmark action now uses theme tokens as well.

### Changed files

- `src/lib/quranArtwork.js` — deterministic balanced artwork mapping.
- `src/app/app/features/quran/SurahArtwork.jsx` — reusable gradient artwork component.
- `src/app/app/features/quran/SurahListRow.jsx` — independent row navigation and playback targets.
- `src/app/app/quran/page.jsx` — shared listing, search, Juz/Saved states, reader entry and one-engine recitation controls.
- `src/components/ArabicReader.jsx` — optional semantic mobile reader shell.
- `src/app/app/features/account/BookmarkButton.jsx` — optional theme-token button presentation used by the Quran reader; existing default presentation remains intact.
- `tests/quran-artwork.test.mjs` — exact palette, complete mapping, balance and determinism regression test.
- `docs/REMAINING_WORK.md` — this UI-005/UI-006/UI-010 implementation record.

### Verification

- `node --test tests/quran-artwork.test.mjs tests/quran-search.test.mjs tests/quran-dataset.test.mjs tests/audio-recitation.test.mjs`: **4 test files passed**. The artwork test confirms the six exact gradient endpoints, all 114 assignments, 19 assignments per family and repeatable lookup. Existing metadata/search, source-text/dataset and recitation tests remain passing.
- Opened the actual `/app/quran` route in English and Kannada at **320px, 360px and 390px** in Light and Dark. Also tested System resolving to both Light and Dark at all three widths. Each combination rendered all **114** Surah rows, used the expected app theme, and had no horizontal document overflow. No browser console errors or page exceptions were captured.
- On the actual route, verified `Yaseen 12` identifies and opens **Ya-Sin 36:12**, Kannada `Baqarah 255` identifies and opens **Al-Baqarah 2:255**, Juz selection, Saved navigation, clear-search and the reader’s previous/next controls. The localized and Arabic text rendered in their existing fonts. The shared player reached its actual playing state after a Surah-row play action; playback did not navigate away from the list. Existing audio regression tests passed.
- Full-page screenshots for visual review: [English Light listing](/tmp/quran-ui-en-light-list.png), [English Dark listing](/tmp/quran-ui-en-dark-list.png), [English Light search result](/tmp/quran-ui-en-light-search.png), [English Light reader](/tmp/quran-ui-en-light-reader.png), [Kannada Dark search result](/tmp/quran-ui-kn-dark-search.png), [Kannada Dark reader](/tmp/quran-ui-kn-dark-reader.png). Screenshots are local temporary artifacts.
- No dependency installation, full application build, APK rebuild, Git operation, deployment or production change was performed.

### Remaining checks

- Verify audible playback and the tap lifecycle on a physical Android device, including retries and audio interruptions. Confirm offline dataset behavior after application updates and test saved Quran bookmarks/progress on a signed-in device. No native plugin, Android WebView setting, system-bar behavior or APK packaging was changed.
- The expanded player and default playback queue have since been implemented under UI-011 below.

## UI-011 and UI-008 — Expanded Quran Recitation Player — 20 December 2026

**Status:** Implemented locally. The shared `AudioPlayerContext` remains the only Quran/Radio audio engine. Actual `/app/quran` Chromium checks covered English and Kannada, Light and Dark at 320px, 360px and 390px; actual MP3Quran audio was used for playback checks.

### Player and queue

- `src/app/app/features/audio/AudioPlayerContext.jsx` now owns the expanded player, persistent mini-player, 114-Surah queue, repeat state, previous/next controls, actual-duration seeking, media feedback and local listening progress. It continues to create one `HTMLAudioElement`, shared with Quran Radio. Loading/buffering, playing, paused, ended and error states are distinct; a successful state is only set from the media `playing` event. Recitation requests are guarded against repeated taps, and request IDs prevent older API responses replacing a newer selection.
- The full-screen player uses the stable family assignment in `src/lib/quranArtwork.js` through `SurahArtwork`, a restrained family-tinted ambient background, canonical transliterated title, reciter, whole-Surah bookmark, progress/times, repeat/previous/play/next/queue controls and Read Surah. Read Surah and collapse leave the audio running. The mini-player opens the expanded view and remains mounted across route changes. Its host now sits under the mobile app token/safe-area scope in `src/app/app/AppLanguageContent.jsx`. The native back handler in that shell dismisses the queue sheet first, then the expanded player.
- The default queue is the canonical numeric order 1–114, regardless of how playback began. Repeat cycles Off → Repeat Surah → Repeat Queue. Off and single-Surah repeat stop at the final Surah; queue repeat wraps at the ends. Queue selections are direct and search-result playback does not reduce the queue. Radio and recitation replace one another in the same media element.
- `src/lib/audioPlaybackState.js` contains the queue and a strict local listening-progress normalizer. Only valid MP3Quran HTTPS URLs and positions within a finite duration are accepted. The most recently listened Surah and position are stored under `alansar-quran-listening-progress-v1`; restoration preloads metadata and restores a seekable position without calling `play()`. Reading progress remains in its existing Quran store.

### Whole-Surah bookmarks and Saved

- `quran-surah:NNN` is a new distinct whole-Surah identity in `src/lib/contentIdentifiers.js`; existing `quran:SSS:AAA` Ayah IDs are unchanged. `src/lib/quranBookmarkContent.js` resolves each identity to its canonical title and exact reader destination. `src/lib/bookmarkContent.js` routes Quran types to that resolver, so the existing account-scoped `/api/bookmarks` transaction, ownership check, idempotent document key and delete behavior handle whole Surahs without changing stored records or schema.
- The expanded player uses the existing `BookmarkButton`. `src/app/app/features/quran/QuranSavedSections.jsx` divides the existing authenticated Quran bookmark listing into localized Saved Surahs and Bookmarked Ayahs. Surahs have artwork, metadata, independent playback, reader navigation and removal; Ayah bookmarks retain their precise destination and removal. `src/app/app/features/account/mobileLibraryCopy.js` adds the localized section labels. The shared Saved Content resolver also emits the new Surah identity with the correct canonical route/title.

### Changed files

- `src/app/app/features/audio/AudioPlayerContext.jsx` — shared player, controls, queue, progress persistence and media event state.
- `src/app/app/AppLanguageContent.jsx` — themed player host and expanded-player Android back handling.
- `src/app/app/features/quran/SurahArtwork.jsx` — large player-sized variant using existing artwork families.
- `src/app/app/quran/page.jsx` — route-owned Surah metadata and distinct list/search Play versus reader actions; Saved tab integration.
- `src/app/app/features/quran/SurahListRow.jsx` — optional Saved Surah remove-action slot.
- `src/app/app/features/quran/QuranSavedSections.jsx` — authenticated, separated Quran Saved view.
- `src/app/app/features/account/mobileLibraryCopy.js` and `src/app/app/features/account/MobileSavedScreen.jsx` — localized shared Saved Content interpretation for Surah bookmarks.
- `src/lib/audioPlaybackState.js`, `src/lib/contentIdentifiers.js`, `src/lib/quranBookmarkContent.js`, `src/lib/bookmarkContent.js` — validated local progress, queue and shared bookmark identities/resolution.
- `tests/quran-audio-playback-state.test.mjs`, `tests/quran-surah-bookmark.test.mjs` — queue/progress and Surah/Ayah identity coverage. `tests/mobile-auth.browser.mjs` includes emulator-backed idempotence, separation, listing and deletion assertions for whole-Surah bookmarks.

### Verification

- `node --test tests/quran-audio-playback-state.test.mjs tests/quran-surah-bookmark.test.mjs tests/quran-artwork.test.mjs tests/quran-search.test.mjs tests/quran-dataset.test.mjs tests/audio-recitation.test.mjs`: **6 test files passed**. `node --check tests/mobile-auth.browser.mjs` passed. The auth browser test itself requires the prebuilt `MOBILE_AUTH_BUILD_DIR` and isolated demo-stage24 Firebase emulators; those fixtures were not available in this session, so no bookmark records were created and the authenticated integration test was not run.
- Actual `/app/quran` route at all 12 language/theme/width combinations had document width equal to viewport width, including the expanded player. There were no browser console errors or page exceptions. The main Surah row opened its reader while Play opened the expanded player. Play/pause, actual duration and seekable media, previous/next, all repeat states, queue selection, collapse, Read Surah and continuing playback across the reader route were checked against a real MP3 stream. The media reported `duration=7539.67s`, seekable media and advancing `currentTime`.
- The separately captured full viewport was checked for the expanded player, queue sheet and mini-player: `/tmp/quran-player-expanded.png`, `/tmp/quran-player-queue.png` and `/tmp/quran-player-mini.png`. These are temporary local review artifacts.
- Focused automated tests cover progress acceptance/rejection and queue boundaries/wrap. In a fresh actual-route browser session, listening progress restored to the validated Al-Baqarah stream position with the media paused and no autoplay. On a seekable Al-Baqarah stream, the slider was enabled only when the full duration was seekable and keyboard seeking advanced the actual media position. A simulated 503 showed the player error; retry sent a second actual route request and started playback. A delayed Surah 2 response followed by a Surah 36 selection left Ya-Sin selected after the older response completed. Repeat Surah restarted Al-Fatihah after an `ended` event, and Repeat Queue advanced from An-Nas back to Al-Fatihah. The only browser console resource error was the deliberately injected 503; no page exception occurred.
- No dependency, full build, APK rebuild, Git operation, deployment, production mutation or native Android change was made.

### Remaining verification

- Run the authenticated whole-Surah bookmark browser assertions against the isolated emulator fixture and confirm Saved Surahs and legacy Ayah bookmarks coexist through list, delete and relaunch.
- Physical Android checks remain required for audible playback, gesture-to-play behavior, queue/repeat/seek interaction, back handling, safe areas, persistence after process restart, Radio/recitation exclusivity and audio interruptions. No Android WebView gesture policy or system-bar configuration was changed; an APK rebuild is not required for this hosted web player change.

## UI-004 — Android System Bars and Safe-Area Correction — 20 December 2026

**Status:** Implemented in the shared app shell and Capacitor configuration. Browser layout/theme checks passed. Native system-bar icon behavior has not been claimed as device-verified.

### Confirmed cause

- The project uses `@capacitor/android` and `@capacitor/core` **8.6.3**, with Android `targetSdkVersion` and `compileSdkVersion` both **36**. On Android 15 and later, targeting API 35 or higher enforces edge-to-edge: the app window draws behind transparent system bars and must provide the correct background and insets. Android 15 also deprecates `Window.setStatusBarColor`; setting a legacy bar color is not the right fix. [Android edge-to-edge guidance](https://developer.android.com/develop/ui/views/layout/edge-to-edge), [Android Window API](https://developer.android.com/reference/android/view/Window#setStatusBarColor(int)).
- Capacitor 8 already bundles and registers its native `SystemBars` plugin. It supports status/navigation icon styles and CSS inset handling; no StatusBar package or custom native plugin is needed ([Capacitor v8 System Bars API](https://capacitorjs.com/docs/v8/apis/system-bars)). The app had no SystemBars configuration or runtime style call, so icon contrast followed the native default (the Android theme is DayNight/Light) even while the web screen drew a dark blue header.
- Capacitor 8 CSS inset handling injects `--safe-area-inset-top/right/bottom/left` into the WebView. The UI mostly read browser `env(safe-area-inset-*)` directly, which can be zero in the Android WebView inset workaround path. For the home header, the top inset was padding on `.app-container`, so the inset showed the page background above the blue header. Some standalone headers used the same `env()` values, leaving top content too close to or under system bars on WebView versions where only injected CSS variables were reliable.
- The status/navigation bars are edge-to-edge surfaces. Their visual background must come from the content drawn beneath them, while the native plugin sets icon contrast. The correction therefore keeps edge-to-edge and gives the top and bottom app surfaces ownership of their respective safe-area padding.

### Implementation

- `capacitor.config.ts` and the Android app’s generated `android/app/src/main/assets/capacitor.config.json` explicitly configure the built-in `SystemBars` plugin with `insetsHandling: "css"`, `initialViewportFitValueHint: "cover"`, and an initial dark-surface/light-icons style. The `cover` hint avoids a late viewport-fit correction; the Capacitor plugin still reads the live insets.
- `android/app/src/main/java/com/alansarweekly/app/MainActivity.java` now calls the existing AndroidX Core 1.17.0 `WindowCompat.enableEdgeToEdge()` after Capacitor’s activity initialization. Capacitor 8 recommends this for pre-Android 15 devices; Android 15+ already enforces edge-to-edge at target SDK 35+. The AndroidX helper applies transparent bars and the edge-to-edge window behavior instead of relying on a status-bar color override.
- Added `src/app/app/SystemBarAppearance.jsx`, mounted once from `AppLanguageContent.jsx`. On native Android only, it samples the current top and bottom rendered surfaces and calls the Capacitor 8 `SystemBars.setStyle` API with light or dark system-bar content according to each surface’s relative luminance. It re-evaluates on route changes, appearance changes and expanded-player opening/collapse. Because the player overlays without navigating, collapse samples the prior screen again and restores its icon styles. The helper does not set a solid status-bar color; it lets the web header/surface paint beneath the transparent bar.
- `globals.css` now resolves shared `--mobile-safe-top` and `--mobile-safe-bottom` from Capacitor’s injected CSS variables, with browser `env()` fallbacks. Bottom navigation clearance and bottom padding use the same inset source. The compact homepage header now owns its top inset in its blue background instead of leaving a separate page-colored strip above it. `MobileScreenHeader`, Namaz headers, DigiPaper reader, Islamic Library/category screens, and mobile auth/footer spacing now use the shared variables. Expanded-player and sheet padding already use the shared variables; they now receive Capacitor’s actual values. No separate padding was added at the app-container top.
- No dependency was added. Android themes remain unchanged. The existing Capacitor SystemBars plugin handles live icon style and CSS insets; the small MainActivity change enables the same transparent edge-to-edge window on older Android versions.

### Changed files

- `capacitor.config.ts` and `android/app/src/main/assets/capacitor.config.json` — explicit SystemBars startup and CSS inset configuration.
- `android/app/src/main/java/com/alansarweekly/app/MainActivity.java` — compatible edge-to-edge enablement for pre-Android 15 versions.
- `src/app/app/SystemBarAppearance.jsx` — centralized native status and navigation icon contrast.
- `src/app/app/AppLanguageContent.jsx` — mount the system-bar synchronizer once for all mobile routes.
- `src/app/globals.css` — shared inset fallbacks and safe-area ownership for compact home header and bottom navigation.
- `src/app/app/components/MobilePrimitives.jsx` — safe top inset for standard mobile headers.
- `src/app/app/features/prayer/NamazDashboardScreen.jsx` — dashboard, adjustment header and bottom action safe areas.
- `src/app/app/features/digipaper/DigiPaperReader.jsx`, `src/app/app/features/devotionals/DevotionalLibrary.jsx`, `src/app/app/library/category/[categoryId]/page.jsx`, `src/app/app/features/auth/MobileAuthUI.jsx` — use the shared inset variables.

### Verification

- Opened actual `/app`, `/app/namaz`, `/app/qibla`, `/app/quran`, `/app/quran?surah=2&ayah=1`, and `/app/profile` routes for English and Kannada, Light and Dark, at **320px, 360px and 390px** (**72 route combinations**). No horizontal overflow, console errors or page exceptions were observed.
- Chromium test fixtures injected 24px top and 20px bottom Capacitor-style CSS insets. The homepage’s top hit-test resolved to its blue header; compact/standard headers and the expanded player started at y=0 and had 32px top padding (24px inset plus the existing 8px content gap). The shared shell resolved the injected values without app-container top padding. System preference changed from Light to Dark live. The expanded player used the same top inset, its queue sheet had 36px bottom padding (16px plus 20px), and collapsing returned to the mini-player.
- Browser checks confirm the web-layer layout, surface colors, computed spacing, navigation transition and absence of browser exceptions. Chromium cannot verify Android’s native status/navigation icon color, edge-to-edge scrims, cutouts, three-button navigation, WebView-version-specific inset delivery or keyboard/IME animation.
- The browser verification does not execute `MainActivity` or native `SystemBars`. The installed AndroidX Core 1.17.0 source was checked to confirm `WindowCompat.enableEdgeToEdge(Window)` is available. No Gradle/Android build was run. No dependency, full app build, APK build/rebuild, deployment or production change was performed.

### Remaining physical-device verification and release requirement

- An APK rebuild is required for the updated `MainActivity` edge-to-edge setup and `SystemBars` startup configuration/viewport-fit hint to reach an installed package. The centralized web runtime call also needs the updated hosted `/app` code to be released before existing APKs can exercise it. Neither an APK rebuild nor deployment was performed.
- On Android 15+ with target SDK 36, verify actual icon colors over Home, Namaz, Qibla, Quran, Profile and expanded-player ambient backgrounds; switch Surahs/themes/routes while the player is open and confirm collapse restores the previous style. Test status under display cutouts, gesture and three-button navigation, bottom sheets, mini-player, short screens, keyboard open/close and background/resume. Repeat on an older Android/WebView version to verify Capacitor’s CSS-inset fallback and confirm no duplicate top padding.

## PERF-001 and BUG-004 — Homepage Navigation and Image Performance Audit — 20 December 2026

**Status:** Implemented and focused local verification complete. Home route children still remount, while public data snapshots and carousel selection now live above them. Internal Home returns reuse fresh data and show stale data during revalidation. The active-slide image path uses the existing Next optimizer; the third cover is now rendered from a small optimized variant. Production and Android measurements remain outstanding.

### Route and component lifecycle

- `/app` renders `AppHomeScreen` from `src/app/app/page.jsx` and `src/app/app/AppShell.jsx`. Its component is a route page child of the shared `/app` layout. Homepage shortcuts and bottom navigation use Next `Link`; the measured Home → Quran/Namaz/Articles/DigiPaper transitions stayed within the same browser `Window` and used client navigation. A retained reference to the old `.app-home` node remained available but reported `isConnected === false` after navigation. Returning mounted a new homepage subtree.
- The providers in `src/app/app/layout.jsx` and `AppLanguageContent.jsx` remain above route children: language and appearance, location, audio, and native push state (plus root authentication state) survive a client transition. There is no corresponding shared homepage-data provider. Component state inside `AppShell`, the home feature components, `useArticles`, `usePublicHijriDates` and `LatestDigiPaperCard` is destroyed with the page.
- The home `<main>` itself is the scrolling element (`.app-home { overflow-y: auto }` in `src/app/globals.css`), not the document. No app scroll snapshot is stored. In the focused route check, setting `.app-home.scrollTop` to **280px** and the carousels to slide 3 resulted in a new `.app-home` at **scrollTop 0** after return. The prior route matrix also showed Hadith, Articles and DigiPaper returning at slide 1. There is no loading boundary around an already-loaded home subtree; each section renders its initial loading state until its instance-local state is populated again.
- Profile has an additional measurement limit: the anonymous browser’s `/app/profile` visit triggered `MobileAccountGate` and `window.location.replace()` to `/app/login?returnTo=%2Fapp%2Fprofile`. No authenticated account fixture was provided, so an authenticated Profile → Home sequence and its account-specific data cannot be measured here. The other four requested route pairs were each repeated three times in one browser session.

### Section data and cache behaviour

| Section | Data source / trigger | Existing cache and remount behaviour |
| --- | --- | --- |
| Prayer timing/countdown | `PrayerAndQiblaCard.jsx` uses `watchEffectivePrayerTimes()` for local today and tomorrow. The measured Mangaluru route selected `/api/prayer/manual` for each date; regional and AlAdhan fallbacks remain in the existing source order. | Keep the validated device cache in `prayerTimingEngine.js`: version 2 localStorage entries are keyed by source, full location identity/coordinates/timezone, date, method and school; validated base timings are fresh for 24 hours, retained at most 45 days and bounded to 180 entries. A watcher emits an exact-date cached value immediately, applies offsets after reading the base value and revalidates online. The two manual requests are `no-store`; a cache hit does not suppress the current source refresh. This behavior is correct for location/date/settings separation and must be preserved. |
| Location and Hijri date | `HomeHijriLocationRow.jsx` → `usePublicHijriDates()` → `/api/calendar/hijri?cityId=…`. Fetches on mount, when visible and at the earlier of five minutes or the next returned rollover. | The hook stores cities only in component state and aborts on unmount. The route is `no-store`; no browser client snapshot survives route changes. On a failed refresh, the hook keeps the city rows but sets their dates to null, so the previous displayed date is not retained. Server-side estimated-calendar caches are separate from this home-client state. |
| Question of the Day | `HomeQuestionSearch.jsx` fetches `/api/question-of-day?lang=en|kn` on mount and language/retry changes. | Local state only, reset to loading on mount and cleared on an error. The endpoint advertises `public, max-age=60, stale-while-revalidate=300`, but the component explicitly uses `fetch(..., { cache: "no-store" })`; the browser therefore made a fresh request on each return instead of reusing that HTTP response. Language is in the query, but no stale localized result remains visible during the new fetch. |
| Hadith carousel | `HomeHadithSection` calls `useArticles("scope=hadees&lang=…", true)` → `/api/articles/mobile?scope=hadees&lang=…`. | `useArticles` keeps the successful result only in its component state, refreshes on window focus and every 60 seconds while visible, and aborts an in-flight request on unmount. The API is `no-store`. A failed refresh can retain prior data only while that same hook instance remains mounted. |
| Latest Articles | `HomeLatestArticlesSection` calls `useArticles("scope=home-featured&lang=…", true)` → `/api/articles/mobile?scope=home-featured&lang=…`. | Same instance-local state, focus/60-second refresh and abort behaviour as Hadith. It makes its own endpoint request and has no shared result cache with the Hadith query. The API is `no-store`. |
| DigiPaper | `LatestDigiPaperCard.jsx` fetches `/api/digipaper/latest` on mount and on `visibilitychange` to visible. | Instance-local state; the API is `no-store`. A failed refresh retains the previous issues only while mounted; return navigation destroys that snapshot before the next fetch. The API validates published/public status and cover responses before returning one issue per supported type. |
| Library / other home widgets | Quick-access routes and `HomeLibraryGrid.jsx` use static category metadata, SVGs and links. The Qibla mini diagram is local SVG/bearing math. | No devotional or Quran dataset is fetched or initialized on the homepage. The top app header logo is the only image using Next’s image optimizer; home editorial and DigiPaper covers are separate direct `<img>` loads. An authenticated role may add the bottom notification-count request via `AppNavigation`/`usePersonalContent`; that state is user-scoped in its hook and is outside the anonymous measurement. |

### Local actual-route measurements

- Method: local Next **development** server, Chromium at **390×844** with mobile/touch emulation, a new browser context for the cold visit, then normal HTTP caching enabled for the same-session route matrix. Each of Home → Quran → Home, Home → Namaz → Home, Home → Articles → Home and Home → DigiPaper → Home ran **three times**. Data reads were through the app’s actual local API routes and authorized read-only configured data. These results are local development measurements, not production or Android WebView results.
- Cold `/app`: document `DOMContentLoaded` at **112ms**; Question of the Day, Hijri label, Hadith and Latest Articles data were resolved at about **1.23s**. Prayer timing was still showing its initial loading text at that point, then displayed the correct cached/network timing. DigiPaper data and the selected covers were present by the later image observation. After deliberately selecting slide 3 in each carousel, all tested active images completed by about **3.88s** from navigation. The third publication cover decoded to **2250px natural width**.
- Warm route return: the route and new Home DOM returned in **16–35ms** after the route transition. The widget data resolved about **0.87–1.25s** after remount in these runs (the recorded end-to-end values also included a deliberate 2.5-second image observation wait). Prayer timing was already present on returns from its location/date-keyed localStorage cache while revalidation ran. Each return otherwise briefly entered the section’s local loading state.
- API behaviour on each of the 12 returns: each successful response was HTTP 200, and each home data endpoint ran again: Hijri (1,294 encoded bytes), Question of the Day (796), Hadith (5,471), Latest Articles (4,057), DigiPaper latest (1,359), plus 459 bytes for each requested prayer date. The APIs returned no-store except the Question of the Day route, whose request still explicitly bypassed HTTP cache. Next development mode also showed one aborted request followed by one successful request for each effect-driven section mount; these null-status attempts are consistent with development Strict Mode effect replay and should not be counted as successful data responses or assumed to occur in a production build.
- Across the observed homepage session, Chromium made 14 unique image requests totalling approximately **34.9 MB encoded**: nine Hadith/Article cover responses, three DigiPaper cover responses, the logo optimizer response and a shared ornament asset. No identical image URL generated a second network transfer after its first successful load in that browser context; normal in-session Chromium caching was effective even after the Home components remounted. This is a session total after carousel interaction, not a per-return transfer. It does not establish disk-cache behaviour in other browsers or Android WebView.
- The existing content order, data and actual image URLs were stable across route visits. The active carousel position was not: the full data-resolved return state showed Hadith 1/7, Article 1/7 and DigiPaper 1/3 after each remount. App scroll likewise reset to 0 from the tested 280px internal scroll position. No browser console errors or page exceptions occurred in the normal-cache matrix.
- A constrained cold local-development check used **150ms latency, 1.6Mbps download and 750Kbps upload** with normal cache enabled. At about **16s**, the Home shell was visible but Hijri, prayer, Question of the Day and both article widgets still showed loading; no section API response had arrived. Only the HTML, optimized logo, CSS and small Webpack/app-pages chunks had completed; app route chunks were still pending. This check is dominated by this local Next development server’s client-chunk loading, so it is a warning about the development setup under throttling, not a representative production latency claim.

### BUG-004 third-thumbnail findings

- The live homepage API selected the published `2026 Meelad Special` as the third DigiPaper slide. Its actual Firebase Storage URL remained stable across the measured responses. Through the actual homepage `<img>`, the browser received **HTTP 200**, `Content-Type: image/jpeg`, **7,828,025 encoded bytes**, `Cache-Control: private, max-age=0`, and a strong ETag. The object path ends in `cover.webp`, but the JPEG response decoded successfully in Chromium with `naturalWidth === 2250`; the filename/content-type mismatch is not a browser decode failure in this record.
- The image is served directly from Firebase Storage. `DigiPaperCover` uses a native `<img loading="lazy">`; `LatestDigiPaperCard` does not pass its active-slide argument as `eager`, even though `DigiPaperCover` supports that option. When the third slide is offscreen horizontally, the browser may defer starting the request. When selected, its large original cover then has to transfer and decode before it appears. The cover frame has stable 102px height and `object-contain`, so this delay does not shift layout. Its `onError` path draws the Newspaper fallback, but there is no explicit in-progress image placeholder. Chromium completed the response and decoded the third cover after selecting it; no network failure, decoding exception or carousel-slide defect reproduced.
- Therefore the evidence supports a **late lazy-loaded display**, aggravated by a 7.8MB source and no loading placeholder, as the most likely explanation for an intermittently absent thumbnail. It does not prove that all user reports share that cause. Other covers were also multi-megabyte direct JPEG responses (the selected weekly and Moilanjee covers transferred 5.90MB and 2.61MB). The public latest-issues API’s `HEAD`/MIME check confirms accessibility and image MIME only; it does not prove a browser GET or decode, which this test checked separately for the current third issue.

### Original recommended architecture and affected files

1. Add a bounded shared **public homepage snapshot cache** above route children in the existing `AppLanguageContent` shell, or extend an already-owned shared client cache if one is selected after implementation review. Cache only the successful public results and timestamps. Key article snapshots by scope plus language, Question of the Day by language, DigiPaper by its public latest query, and Hijri by validated city ID plus rollover freshness. On remount, render a matching snapshot immediately and refresh in the background; replace it only with a successful result. Keep existing visibility/focus refresh, cancellation and publication filters. Never key translated content only by route, and never place account-specific notification/profile responses in this public cache.
2. Leave the established prayer cache/source engine in place. Do not add a competing timing cache or cache adjusted values. Its existing exact location/date/timezone/method/school identity and authoritative source-order behavior already satisfy the requirement.
3. Save `.app-home.scrollTop` and each carousel’s stable active slug/index in app-scoped navigation state or session storage; restore after the matching route mounts and data items have resolved. Namespace carousel state by widget and language, and fall back safely when a published item disappears. Do not keep a hidden Home tree mounted.
4. For BUG-004, pass the active slide flag from `LatestDigiPaperCard` into `DigiPaperCover` and eagerly load **only the selected** slide, with an explicit stable loading surface. Add `decoding="async"` and retain the existing error fallback. Separately deliver correctly sized home thumbnails (for example, an opt-in Next image optimization path using the already configured Firebase remote pattern and correct `sizes`) while preserving complete source covers in the issue reader. Verify that generated variants preserve the natural cover aspect and that published/withdrawn visibility rules are not cached at the image/data layer.
5. Keep editorial APIs’ existing `no-store` policy initially; client-side stale-while-revalidate can preserve fast UI without broadening server/CDN staleness. A later conditional HTTP cache/Storage metadata change should require separate publication-withdrawal and deployment review.

Likely implementation files: `src/app/app/AppLanguageContent.jsx` (mount shared cache/navigation state), a focused new cache/provider module under `src/app/app/features/home/`, `src/app/app/AppShell.jsx` (scroll state boundary), `src/app/app/AppNavigation.jsx` (route return/scroll integration if needed), `src/app/app/features/articles/useArticles.js` (home query snapshot reuse without unintentionally changing library freshness), `HomeQuestionSearch.jsx`, `HomeHijriLocationRow.jsx`, `src/hooks/usePublicHijriDates.js`, `src/app/app/features/digipaper/LatestDigiPaperCard.jsx`, `src/app/app/features/PublicationCarousel.jsx`, `src/app/app/features/articles/ArticleUI.jsx` and `src/app/app/features/digipaper/DigiPaperCover.jsx`. No prayer API or `prayerTimingEngine.js` change is recommended. The existing API routes to retain as the authoritative refresh sources are `src/app/api/calendar/hijri/route.js`, `src/app/api/question-of-day/route.js`, `src/app/api/articles/mobile/route.js`, `src/app/api/digipaper/latest/route.js` and the relevant prayer routes.

### Risks and implementation verification

- Stale public cards can briefly outlive an unpublish/withdrawal unless each mount revalidates and the cached snapshot has a bounded age. Keep status/visibility checks server-side and retain a clear stale/error policy. Language, selected city, Hijri rollover and full prayer request identity must remain isolated in cache keys.
- Preserved carousel indices can point to removed/reordered content; restore by stable slug when present and otherwise choose the first valid slide. Restoring Home scroll before content height is available can clamp to zero; verify after layout settlement without causing a scroll jump. Do not make inactive slides eagerly fetch all images.
- Focused implementation verification should repeat all five route sequences in one session at least three times, include an authenticated isolated account for Profile, capture first paint plus section-ready and image-decoded timing, confirm no repeat JSON API requests are required for immediate content, check background refresh failure retention and language/location changes, test cache invalidation/unpublish cases, and inspect selected plus adjacent slides on constrained mobile bandwidth. Recheck 320px/390px layouts and Android WebView separately; this audit does not establish production or physical-device performance.

### Original investigation scope

- Read-only code, actual local route and authorized read-only data investigation. A local Next development server and temporary diagnostics under `/tmp` were used; no application source, dependency, production data/configuration, Git state, deployment, full build or APK was changed/run.

### Implementation record — 20 December 2026

#### Cache and freshness

- `HomeSnapshotProvider` is mounted inside the shared `AppLanguageContent` provider tree, above `AppHeader`, `AppNavigation` and changing route children. It owns public API snapshots only; account/profile/notification data remains in its existing user-scoped hooks.
- `homeSnapshotStore.js` bounds public snapshots to **24** least-recently-used entries and view state to **16** entries. Requests deduplicate by key, and per-key requests are serialized. A refresh sets `loading` without removing successful data; success replaces it and failure retains the previous value and timestamp. Different languages, article scopes and locations have different keys.
- Freshness follows the source contracts: Question of the Day **60 seconds**, keyed by language and the current local date; Hadith and Latest Articles **60 seconds**, keyed by full scope and language; latest public DigiPaper **60 seconds**; Hijri dates up to **5 minutes**, shortened to the returned next rollover and keyed by validated city ID. Focus, visible-tab and interval events refresh only when their snapshot is stale. The question-of-the-day key advances after local date changes. Existing public endpoints and publication-visibility filters remain authoritative.
- The snapshot cache is in-memory for the current app session, not persisted across a cold document reload. The home scroll position is also mirrored to `sessionStorage` per language so browser-history restoration still works if a document is recreated. Intentional Home/logo navigation writes zero and returns to the top. Carousel state is held above routes by stable article/issue slugs; it is reconciled after the matching slide list is available, with the first valid slide as fallback.
- Prayer timing code and its validated location/date/settings cache were not changed. The unchanged engine still performs its existing source revalidation.

#### Image delivery and loading

- `next.config.mjs` already allowed the Firebase Storage origin for Next Image. Homepage Article, Hadith and DigiPaper covers now use that optimizer for published Firebase URLs at quality 70 with card-specific responsive `sizes`; non-Firebase published article images keep the existing safe direct-image path. Full issue readers and source cover URLs are unchanged. No new optimizer endpoint, remote pattern, dependency or Firebase asset was added.
- The initial PERF-001 implementation loaded only the active slide. The later bounded-preparation correction below mounts the active slide plus at most one direction-aware adjacent cover per carousel; active is eager/high priority and adjacent is lazy/low priority. Other slides keep a stable neutral frame with no image request. Existing stable dimensions, image-above-text layout, natural publication-cover proportions and failure fallbacks remain.
- The current published DigiPaper variants returned HTTP 200 as WebP at 384px request width and quality 70: Weekly **50,808 bytes**, Moilanjee **30,990 bytes**, Special/Meelad **33,698 bytes**. Their original sources in the Stage audit were approximately **5.90 MB**, **2.61 MB** and **7.83 MB** respectively. Together, those covers went from about **16.34 MB** of direct originals to about **115.5 KB** of optimized variants (about **99.3% less encoded data**). The previously missing third cover decoded successfully at a rendered size of **163 × 229px**.
- Observed active Hadith/Article optimizer variants were approximately **17–22 KB** for the captured 384px variants; the 750px Hadith variant was about **17 KB**. Inactive slide variants were not intentionally requested. These are local development-server observations, not production CDN measurements. The local Next development optimizer returned `Cache-Control: public, max-age=0, must-revalidate`; production optimizer/cache headers still need release-environment verification.
- Optimizer requests were based only on actual images returned by the existing public Question/Article/DigiPaper content routes. No private account data or private Firebase paths were added to the homepage cache or exposed from a new proxy. The installed Next 15.3.6 optimizer uses a default minimum image cache TTL of 60 seconds in production; its development responses explicitly use `max-age=0`, so this dev session can re-request the same optimized URL after a route remount. Production browser-cache behavior must be confirmed after release.

#### Changed files

- `src/app/app/AppLanguageContent.jsx` — shared provider placement.
- `src/app/app/features/home/HomeSnapshotProvider.jsx`, `homeSnapshotStore.js` — bounded store, hooks, subscriptions and view-state storage.
- `src/app/app/features/home/HomeQuestionSearch.jsx`, `HomeHijriLocationRow.jsx`, `useHomeHijriDates.js` — date/language-aware Question and city/rollover-aware Hijri snapshots.
- `src/app/app/features/articles/useArticles.js`, `src/app/app/features/home/HomeEditorialSections.jsx` — cached home-only Hadith and article queries and active-image rendering.
- `src/app/app/features/digipaper/LatestDigiPaperCard.jsx`, `src/app/app/features/digipaper/DigiPaperCover.jsx`, `src/app/app/features/articles/ArticleUI.jsx` — cached public latest issue and optimized thumbnail/fallback handling.
- `src/app/app/features/PublicationCarousel.jsx` — stable slug selection restoration after slide identities/layout are available.
- `src/app/app/AppShell.jsx`, `src/app/app/AppNavigation.jsx` — home scroll persistence, route-unmount capture, restoration and explicit top-navigation reset.
- `tests/homeSnapshotStore.test.js` — focused store behavior tests.

`next.config.mjs`, public API routes, prayer calculation/cache files and Firebase assets were not modified.

#### Verification results

- Focused Node tests passed **4/4**: concurrent-request deduplication, retaining successful data through a failed refresh, fresh/expired behavior, independent language identities, and bounded snapshot/view maps. The expired-snapshot case confirmed stale content remains present while refresh is pending and is replaced on success.
- Actual local Next development routes were exercised in one mobile Chromium session: Home → Quran → Home, Home → Namaz → Home, Home → Articles → Home and Home → DigiPaper → Home, **three times each**, with ordinary browser caching. All 12 warm returns showed all section content without loading placeholders and made **zero homepage snapshot API requests** (Article listing requests from the destination route were excluded). App Home links intentionally returned to scroll position zero. A separate browser-history return preserved the Home scroller’s mid-scroll position (260px before leaving and 296px after return in Chromium); carousel selections restored to the same second content item in each widget. Most warm route-return/content-ready measurements were about **0.3–1.2 seconds**, with development route-compilation outliers up to about **5.7 seconds**; the original warm data resolution was about **0.87–1.25 seconds** after remount. Clean local cold readiness varied from **13.7 to 22.1 seconds**, with **8.3–13.2 seconds** spent in the local DigiPaper API. These are development-server results, not production comparisons.
- The 12 layout combinations passed: English/Kannada × Light/Dark × **320, 360 and 390px**. `documentElement.scrollWidth` matched viewport width in all cases. No browser console errors or page exceptions were recorded. Active Hadith, Article and all three DigiPaper covers loaded through stable `/_next/image` URLs; the selected Special third cover decoded at **384px** and **33,698 bytes**.
- Profile navigation could not be repeated with an authenticated fixture: the available browser is anonymous and the existing account gate redirects to login. Private/profile data therefore was not placed in or measured through the public cache.
- A focused local-development run was used. No production site/API/CDN or physical Android WebView was tested. A real production cache-header and stale-content publication-change check remains necessary. The application was not fully built and no APK was rebuilt.

#### Remaining limitations and verification

- The memory snapshot cache deliberately does not survive a cold app process/document start; normal browser image caching may still serve unchanged image URLs. Recheck startup and image cache headers in the production deployment.
- Because public articles/Hadith/DigiPaper snapshots can remain visible for up to 60 seconds, verify that publication withdrawal/update propagation meets the editorial service expectation. The server endpoints still apply their existing public/published rules on every refresh.
- Repeat the route and 320/360/390 matrix against a production-like build and Android WebView, including constrained mobile networking, device-density variants and image decode behavior. An authenticated isolated account is required for the Profile path. Do not infer production bandwidth or cache gains from the local Next development server.

## PERF-002 — Production homepage image loading investigation — 21 December 2026

**Status:** Implemented with focused local browser verification. Production investigation confirmed the PERF-001 optimized delivery and identified first-use waits for active-only slide images. The homepage now prepares only one direction-aware adjacent image per carousel; production deployment and physical Android verification remain outstanding.

### Deployment confirmation and method

- Tested the deployed `https://www.alansarweekly.com/app` route in Chromium with a 390 × 844 mobile viewport and device scale factor 2. The production document returned HTTP 200 through Vercel (`x-vercel-cache: HIT`, `x-vercel-id` present). Homepage Hadith, Articles and DigiPaper image URLs were `/_next/image?...&q=70` variants whose nested source was a published Firebase Storage URL. The delivered type was WebP. These are direct runtime signs that the PERF-001 image optimization change is deployed.
- The returned Home route showed populated Question of the Day, editorial content and image cards with no section loading placeholders; the three already viewed active image URLs caused no additional image requests on the measured Home → Quran → Home return. This is consistent with the deployed shared homepage snapshot/provider and normal browser image cache. It is one production route cycle, not a full five-route request-count audit; the separate JSON API request count was not captured for this probe.
- The cold observation used a fresh browser context with the normal HTTP cache enabled. A second fresh context used Chrome’s controlled cellular profile of 150 ms latency, 1.6 Mbps down and 750 Kbps up, also with ordinary caching enabled. It exercised the active slide, one forward slide change in each carousel, return to the prior slide, then Home → Quran → Home. This is a desktop Chromium mobile emulation, not production telemetry or an Android WebView. Browser console/page exceptions were absent.

### Measured source and optimizer responses

The public production APIs selected the following published items. Original assets were fetched directly from the exact Firebase URLs returned by those APIs. Optimized response byte counts below are the actual production browser responses, not estimates from local development.

| Section and sampled item | Firebase original response | Homepage optimizer response | Cold/warm observations |
| --- | --- | --- | --- |
| Hadith — “Caution... are you troubling your parents?” | 1,205,129 bytes, JPEG, 1600 × 900; `Cache-Control: private, max-age=0`, strong ETag, no `Age` header | WebP, `w=750`, `q=70`; 11,762-byte body (`Content-Length`; 11,929 encoded bytes in Chromium). Aspect ratio remains 16:9. | Selecting this previously unseen card took 4.39 s for its image request in the first browser run. A follow-up request for the exact same optimizer URL was a Vercel HIT (`Age: 370`), completed in 187 ms and returned the same 11,762-byte WebP. A later visit in the original browser context made no image request. |
| Latest Articles — “Part 14: Two sides of the poem” | 2,813,841 bytes, JPEG, 1600 × 900; `Cache-Control: private, max-age=0`, strong ETag, no `Age` header | WebP, `w=384`, `q=70`; 17,294-byte body (17,580 encoded bytes). Aspect ratio remains 16:9. | Initial image response: 3.50 s, `x-vercel-cache: MISS`, `Age: 0`. In the throttled context the same variant was a CDN HIT and completed in about 0.24 s. |
| DigiPaper — latest Weekly issue, “2026 September 14–27 Volume 36 Issue 04” | 5,899,178 bytes, JPEG, 3181 × 4226 despite a `.webp` object path; `Cache-Control: private, max-age=0`, strong ETag, no `Age` header | WebP, `w=384`, `q=70`; 50,808-byte body (51,023 encoded bytes), portrait aspect retained. | Initial response: 4.02 s, `x-vercel-cache: MISS`, `Age: 0`. On the throttled CDN-hit run it completed in about 0.47 s. Swiping to Moilanjee caused one new optimizer request (about 3.33 s in the first run; about 0.30 s on CDN HIT); returning to Weekly caused no request. |

Direct original Firebase GETs completed in 6.59–7.98 seconds in this unthrottled probe; these are source-fetch observations, not the browser’s optimized-image timings. Original Firebase responses were private/revalidation-only and supplied no CDN `Age` or cache-status header. Production optimizer variants returned `Content-Type: image/webp`, `Cache-Control: public, max-age=3600, must-revalidate`, `Vary: Accept`, and `x-vercel-cache` MISS or HIT. The sampled Next optimizer output reduced each original by about 99% or more. Vercel HITs were verified from response headers; Chromium did not report disk-cache reuse on the separate warm-context request because those responses came through the edge. Repeated display within the same browser context generated no second request for a variant already loaded.

### Root cause assessment

- **Confirmed for unseen carousel slides:** `PublicationCarousel` keeps slide shells in the carousel, but `HomeEditorialSections.jsx` and `LatestDigiPaperCard.jsx` pass `defer={!active}` to the image components. `ArticleCover` and `DigiPaperCover` render only a neutral surface while deferred, with no image request. Selecting an unseen slide mounts/enables its optimized image, which then waits for a request, possible optimizer work, transfer and decode. In the cold probe, a newly selected Hadith image remained unresolved at the 2.5-second observation point; the matching optimized request later completed at 4.39 seconds. An Article card similarly required a fresh variant and returned after 5.08 seconds in the first swipe observation. No failed response or image decode exception was seen.
- **Why the blank region is prominent:** the image frame reserves its final height and the image is kept transparent until `onLoad`; the neutral blue-grey treatment occupies that whole frame while the image is pending. This avoids layout shifts but reads as an empty card. The current logic has no lightweight progress indication or adjacent-slide preparation.
- **Original file size is no longer the user transfer size after optimization:** Hadith, Article and Weekly variants were about 11.8 KB, 17.3 KB and 50.8 KB. Most of the delay on the first sampled requests therefore came from the cold optimizer/source path and request/decode wait rather than delivering the multi-megabyte original to the handset. On Vercel edge HITs under the controlled network profile the same variants completed in roughly 0.24–0.47 seconds. This points to optimizer cache miss variance and active-only mounting as the measured bottleneck.
- **Carousel and navigation reuse:** an already loaded variant was not fetched again when its card was revisited or when returning Home in the same browser context. A never-before-loaded slide still incurred its first request. Production image URLs are stable for the sampled published records; source cover paths include Firebase media tokens, while sanitized optimizer variants are stable per source URL, requested width and format negotiation.
- **BUG-004 is not currently reproduced as a broken third image:** the Weekly/DigiPaper cover and the other sampled covers loaded and decoded from production optimizer responses. No production 404, network error, or decode error occurred. The prior audit’s third-slide direct-original delay was reduced by the deployed optimizer. User-visible blank time can still occur on a cold/uncached selected variant.

### Proposed smallest correction for approval

Add **bounded adjacent-slide preparation** to the existing carousel/image path: keep the active slide plus at most one neighboring image per carousel eligible for loading, and retain the immediately visited image as loaded while it remains in that small window. Keep the active image eager/high priority, use `loading="lazy"` for the one adjacent candidate, and continue to leave every other slide image-free. On a direction change, move the bounded window with the carousel; do not fetch all slide assets. Preserve current stable image dimensions and show a small neutral loading indicator in the image frame until decode completes. Existing browser and Vercel caches already reuse loaded variants, so no new storage, API cache, remote proxy, Firebase metadata, or prayer/cache change is indicated.

The likely touched files are `src/app/app/features/PublicationCarousel.jsx`, `src/app/app/features/home/HomeEditorialSections.jsx`, `src/app/app/features/articles/ArticleUI.jsx`, `src/app/app/features/digipaper/LatestDigiPaperCard.jsx`, and `src/app/app/features/digipaper/DigiPaperCover.jsx`. Keep data selection and the shared homepage snapshot/provider unchanged. A follow-up should measure first slide, forward/back swipe, and the first swipe after Home return with a fresh browser cache plus an existing edge HIT, and ensure only the active and one adjacent image per carousel are requested. The proposed change requires an application deployment to reach the hosted web app; it does not itself require Firebase or CDN configuration changes.

### Verification boundaries

- These are production browser measurements from one date and one desktop Chromium session per network profile. CDN cache entries can change, and timing is not a population benchmark. The cache-hit sample used the configured throttling profile but Vercel already had the exact image variants; cold-miss latency is not a reliable representation of every user’s first visit.
- No actual Android phone/WebView was used. Android cache persistence, WebView image scheduling, rendering/decode timing, device memory pressure and radio/network behavior remain to be checked on physical devices before attributing all reported slowness to this browser result.
- No application source, production configuration/data, Git state, deployment, dependencies or APK were changed. Only this PERF-002 documentation record was added.

### Implementation record — bounded carousel preparation

- `PublicationCarousel.jsx` now calculates one adjacent slide from the active item and last navigation direction. It defaults to the next slide, uses the previous slide at the end boundary, and reverses the prepared side when navigation moves backward. Each slide renderer receives an additional `prepared` flag while retaining the existing active boolean argument, so the legacy carousel interface remains compatible.
- The homepage Hadith, Latest Articles and DigiPaper renderers only enable an image in the active or adjacent slide. Each widget therefore mounts at most two image elements: active uses eager/high priority; the adjacent candidate uses lazy/low priority. All other slide images remain unmounted. Stable item-keyed cover components retain their successful-load state when a slide leaves and later re-enters the two-slide window; the browser’s normal image cache remains available as well.
- Smooth-dot navigation now keeps the requested direction while intermediate scroll positions settle. A scroll event cannot overwrite that direction until the requested destination is reached, preventing an old scroll position from reversing adjacent preparation during rapid navigation. Native swipe direction is derived from the active index change. Image load/error callbacks are guarded against a stale source URL replacing the current cover’s state. Each carousel has one adjacent candidate; in the measured rapid sequence the image requests did not overlap (maximum one concurrent optimizer request in that carousel interaction).
- Added `ImageLoadingSurface.jsx` and used it in `ArticleCover` and `DigiPaperCover`. The neutral surface now has a compact skeleton shape and motion-safe pulse; `motion-reduce:animate-none` removes animation for reduced-motion users. Existing frame sizes, aspect ratios, optimizer URLs, widths, quality 70 and original Firebase source URLs are unchanged. Existing book/newspaper fallbacks remain for genuine missing or failed images. Active and adjacent image decode is asynchronous; the adjacent image uses low fetch priority.

### Focused local verification

- Actual local `/app` routes were exercised in Chromium with normal HTTP caching. On initial settled Home, each carousel had exactly two mounted image elements. The active image was eager/high priority and the one adjacent image was lazy/low priority. Across the three widgets, six actual cover variants (active plus adjacent) were fetched, not every slide. Their combined encoded transfer was **149,290 bytes** (Hadith 26,862; Articles 40,030; DigiPaper 82,398). The observed `PerformanceResourceTiming` page total also contained a 34,020-byte optimized logo transfer.
- Forward dot navigation advanced each widget independently and issued one request for the newly prepared next neighbor per widget; backward navigation returned to the already prepared image with **zero** additional image requests. A rapid Hadith sequence ended on slide 6 with only slide 6 active and slide 7 adjacent (two images mounted); the adjacent side stayed forward after the smooth scroll completed. A real reverse touch swipe selected slide 5 and prepared slide 4. Already visited Hadith content reused with zero requests. Home → Quran → Home restored the carousel to its saved first item and issued zero new image requests in this normal-cache run.
- A 150 ms latency / 1.6 Mbps down / 750 Kbps up Chromium profile was applied to a previously unseen Article slide while normal browser caching remained enabled. Its local Next development optimizer response was **13,406 encoded bytes in 212 ms**. Returning to a previously loaded Article slide caused one local development revalidation request; local dev image responses use development cache behavior and this is not a production CDN cache result. The prior PERF-002 production HIT/MISS measurements remain the production comparison baseline; no deployment was performed for this implementation.
- English and Kannada in Light and Dark were checked at **320, 360 and 390 px**. All 12 cases had no horizontal overflow, no page/console errors, and exactly two mounted images per populated carousel. The reduced-motion check returned `animation-name: none` for the skeleton. Fixed carousel/image frames remained stable while the optimized images loaded; no visible layout jump was observed.
- The focused browser route compiled the changed source and completed the interaction checks. The installed ESLint CLI reported that these source files were ignored because no matching lint configuration was supplied, so this invocation did not provide a lint result. No full build or APK rebuild was run.
- After adding the stale-source callback guard, a final actual-route smoke check in Kannada Dark confirmed two mounted images per carousel, correct priority ordering, rapid independent slide changes, reduced-motion animation disabled, no horizontal overflow and no browser errors.

### Changed files

- `src/app/app/features/PublicationCarousel.jsx`
- `src/app/app/features/ImageLoadingSurface.jsx`
- `src/app/app/features/home/HomeEditorialSections.jsx`
- `src/app/app/features/articles/ArticleUI.jsx`
- `src/app/app/features/digipaper/LatestDigiPaperCard.jsx`
- `src/app/app/features/digipaper/DigiPaperCover.jsx`
- `docs/REMAINING_WORK.md`

### Remaining production and Android verification

- The code is not deployed. Confirm the active-plus-one-adjacent request bound, production Vercel MISS/HIT behavior, bytes and swipe timing after the approved web deployment. Do not treat local Next development timings or cache behavior as production measurements.
- No physical Android WebView was tested. Verify low-priority adjacent scheduling, cache reuse, decoding, motion settings, rapid swipes and memory/network behavior on representative Android devices. The existing Next optimizer and CDN remain responsible for source retrieval and edge cache misses; bounded preparation reduces the visible wait but cannot remove a cold upstream optimizer miss.

## BUG-005 — Homepage prayer interval progress across midnight — 21 December 2026

**Status:** Implemented and focused regression-tested. The homepage now provides yesterday’s effective timings to the same interval-progress resolver used by the Namaz dashboard. Midnight progress can continue from yesterday’s effective Isha through today’s Fajr.

### Confirmed root cause

- `PrayerAndQiblaCard.jsx` derives `date` in the selected location timezone and creates exact-date request keys for today and tomorrow. Its timing effect subscribes through `watchEffectivePrayerTimes()` only for those two dates. `getUpcomingPrayer()` receives today’s effective occurrence instants plus tomorrow’s effective Fajr instant, so after midnight it can correctly select today’s Fajr.
- The progress call is `prayerProgressBetween([todayData], upcoming, now)`. At midnight, the component’s today key changes. The previous `todayRecord` no longer qualifies as `todayData`, and the card has no yesterday subscription/record. Once the new day’s timings arrive, all five of today’s prayer instants are still in the future before Fajr. `prayerProgressBetween()` therefore returns no previous prayer and a zero fraction. The UI renders the dash and empty bar from that result.
- This is a missing previous-date input, not an incorrect countdown, timezone rollover or interval formula. At 23:59, today’s Isha is present and anchors the interval to tomorrow’s Fajr. After midnight, yesterday’s Isha would be the correct preceding occurrence, but it is not passed to the homepage resolver. No cached value is fabricated or substituted.

### Existing engine, cache and dashboard behavior

- `NamazDashboardScreen.jsx` already computes `yesterdayDate = shiftDate(date, -1)`, starts an exact-date `watchEffectivePrayerTimes()` watcher for yesterday, and passes `[yesterdayData, todayData]` to the same `prayerProgressBetween()` function. With yesterday’s record available, Isha remains the preceding occurrence from midnight until Fajr. If yesterday data is unavailable, the dashboard also gets the safe no-previous/zero-progress result.
- `watchEffectivePrayerTimes()` reads and emits only an exact location/date/method/school source cache entry, then uses the established source order for online refresh. Its emitted value includes effective `occurrenceEpochs` and `occurrenceDates`, so previous-prayer resolution respects the selected location timezone and stored prayer adjustments, including adjustments that cross local midnight. It does not substitute a date or manufacture an occurrence.
- The homepage’s existing today/tomorrow watchers already use the same location, selected method, Asr school and `adjustment.offsetsMinutes`. A yesterday watcher with the same arguments can reuse an exact yesterday cache record when present and preserve manual → regional → AlAdhan precedence. The prayer timing engine and its cache do not need a new calculation path.

### Boundary verification

A deterministic Asia/Kolkata fixture used effective source records for 10 and 11 April 2026 and the existing `getUpcomingPrayer()` and `prayerProgressBetween()` functions:

| Local point | Upcoming prayer | Homepage inputs `[today]` | Namaz inputs `[yesterday, today]` |
| --- | --- | --- | --- |
| 23:59, 10 April | 11 April Fajr | Previous Isha; progress 44.3% | Previous Isha; progress 44.3% |
| 00:00, 11 April | Fajr | No previous prayer; 0% | Previous Isha; progress 44.4% |
| 00:30, 11 April | Fajr | No previous prayer; 0% | Previous Isha; progress 50.0% |
| Exactly at 05:00 Fajr | Dhuhr | Previous Fajr; 0% | Previous Fajr; 0% |

The exact values depend on the fixture timings; they show the date-input discontinuity and correct reset when Fajr itself becomes the preceding prayer. `node tests/namaz-dashboard.test.mjs` passed **4/4**, including its check that previous-day Isha anchors progress before today’s Fajr and a check that an adjusted Isha crossing midnight retains its effective occurrence date. No live clock/device route was modified or used to simulate midnight.

### Implemented correction

`PrayerAndQiblaCard.jsx` now computes the previous local date with `shiftDate(date, -1)`, watches its exact `prayerRequestKey(location, yesterdayDate, method, school)`, and stores the emitted record with that key. It passes `[yesterdayData, todayData]` to the existing `prayerProgressBetween()` helper. The watcher uses the same selected location, timezone, calculation method, school and saved adjustment offsets as the existing today/tomorrow watchers. It is included in the existing watcher cancellation, refresh and offset-update lifecycle, so date rollover and location/calculation changes replace the watched records through the shared engine.

Upcoming prayer resolution is unchanged: it still uses today’s effective timings and tomorrow’s effective Fajr. No prayer calculation, progress formula, cache, source precedence, reminder, notification or dashboard implementation was changed. If yesterday’s exact timing record is unavailable, the helper continues to return no previous prayer and zero progress rather than inventing a time.

### Implementation verification

- `tests/namaz-dashboard.test.mjs`: **7/7 passed**. Added coverage for midnight continuity and progress increase after midnight, reset when Fajr begins, unavailable yesterday timing fallback, and adjusted Isha crossing midnight using its effective occurrence instant.
- `tests/prayer-timing-engine.test.mjs`: **15/15 passed**. Existing source precedence, cache identity, exact-date cache, offset and adjusted countdown behavior remain covered.
- `tests/prayer-adjustment-preferences.test.mjs`: **10/10 passed**, including offset-only watcher updates without another source request and conflict validation.
- Local Next development server returned HTTP 200 for `/app` and `/app/namaz`; `/app` compiled successfully. This confirms the changed client route bundles compile. No browser automation or Chromium is available in this environment, so actual rendered homepage/dashboard checks, the full English/Kannada × Light/Dark/System matrix, browser exceptions, and visual progress-bar checks were not performed.
- Deterministic helper coverage includes immediately before Fajr and exactly at Fajr. The implementation reuses effective records for location timezone and adjustments, including Isha whose effective occurrence date crosses midnight. Missing-yesterday behavior is covered directly.
- Native Android behavior and physical-device checks remain outstanding. No APK was rebuilt.

### Changed files

- `src/app/app/features/prayer/PrayerAndQiblaCard.jsx` — yesterday exact-date watcher/record and shared progress input.
- `tests/namaz-dashboard.test.mjs` — focused midnight, missing-data and adjusted-Isha regression cases.
- `docs/REMAINING_WORK.md` — this implementation and verification record.


---

## UX-001 — Search-first question submission — 21 December 2026

**Status:** Implemented. Public Q&A search and reading remain available. New submissions now require a signed-in account, a successful archive search for the same question, and an atomic account quota check.

### Workflow changes

- Removed the direct Ask a question link from the homepage Keli Nodi card. Its search field, Search action, and published Question of the Day remain in place.
- Kept a prominent submission link after a completed search returns no relevant answers. When results exist, the follow-up is a compact “Didn't find your answer?” link. Search failures remain errors with retry and never render as a no-results state.
- The mobile and website submission forms retain the original question. The shared form performs a published Q&A archive check before posting; failures stop the submission and show a localized retry message. A no-match result asks the user to confirm submission; matching published answers retain the existing duplicate suggestion list and a discreet Submit anyway action.
- The mobile form and new website `/qna/submit` route direct guests to sign-in. The complete draft is written to tab session storage before navigation and restored on return. Signed-in submissions retain the existing confirmation, anonymous-display option, contact delivery, and moderation handoff.
- Mobile submission and form surfaces use the shared semantic appearance tokens. No Keli Nodi visual redesign was included.

### Server enforcement

- `/api/qa-search` attaches a short-lived, HMAC-signed receipt to successful archive results, including successful no-match responses. The receipt binds to a normalized query and expires after 30 minutes. A failed search produces no receipt.
- `/api/qna/user-submission` now requires a valid active authenticated session and a receipt matching the submitted question. The receipt nonce is consumed in the same Firestore transaction as the submission and rate update. A reused receipt with a new request ID is rejected; an idempotent duplicate retry returns its existing result before counters are touched.
- The authenticated account limit is three successfully created submissions in a rolling 24-hour period. Successful timestamps and consumed receipt nonces share a hashed account document in the existing `submission_rate_limits` collection. The existing per-IP 20/hour guard remains. Validation failures, search-proof failures, quota rejections, transaction failures, and duplicate retries do not add successful timestamps.
- Existing anonymous submission documents and moderation history were not migrated or modified. New anonymous submissions are blocked because authentication is required; the existing anonymous display option remains available to an authenticated submitter.
- Search receipt signing reuses the existing `REGISTRATION_OTP_SECRET`; no new secret or other environment variable was introduced. If the existing secret is unavailable, search results still return, but no submission receipt is issued and submission remains blocked with a retry message.

No Firestore index, security-rule, or production configuration change is required by this implementation. Rate and submission writes use the existing Admin SDK transaction path; the signed search proof is stateless until consumed in the account rate document.

### Changed files

- `src/app/app/features/home/HomeQuestionSearch.jsx` — removed direct submission entry.
- `src/app/app/features/home/homeCopy.js` — removed the unused homepage submission label.
- `src/app/app/AppHome.jsx` — retained a prominent no-result action and made the results follow-up discreet.
- `src/components/AskQuestionBox.jsx` — sign-in gate, draft restoration, successful-search proof, duplicate suggestions, failure handling and mobile semantic surfaces.
- `src/app/app/qna/submit/QnaSubmitScreen.jsx` — shared appearance tokens for mobile submission context.
- `src/app/qna/submit/page.jsx` — website submission return route.
- `src/app/api/qa-search/route.js` — signs successful search receipts without changing search ranking or result selection.
- `src/app/api/qna/user-submission/route.js` — authentication, receipt validation, atomic rolling account limit and localized limit response.
- `src/lib/qnaSearchReceipt.js` — query-bound short-lived receipt creation and validation.
- `tests/qna-search-receipt.test.mjs` — receipt normalization, expiry and tampering tests.
- `tests/account-access.test.mjs`, `tests/backend-security.test.mjs`, and `tests/mobile-auth.browser.mjs` — updated isolated submission, limit/concurrency, sign-in draft, search failure and retry coverage.

### Verification and remaining checks

- `tests/qna-search-receipt.test.mjs`: **2/2 passed**.
- `tests/account-access.test.mjs` and `tests/backend-security.test.mjs` loaded successfully, but their Firebase-backed cases were skipped because loopback Auth and Firestore emulators were not available. The added end-to-end account quota, concurrent request, duplicate retry and localized-limit tests therefore remain unexecuted here.
- Focused ESLint checks on the changed API and utility JavaScript files reported no errors. The installed lint configuration ignored the JSX component files; Next development compilation is the syntax check for those changes.
- Local Next development routes `/app`, `/app/qna?query=prayer`, `/app/qna/submit?question=…` and `/qna/submit?question=…` returned HTTP 200 and compiled. No submission API was invoked against production data.
- Browser interaction tests were updated but not run: this environment has no configured Firebase emulator or browser runtime. The 320/360/390 px English/Kannada appearance matrix, Light/Dark/System checks, search-result interactions, and complete sign-in round trip still need isolated browser verification.
- The production deployment must retain the already-used `REGISTRATION_OTP_SECRET`. No production configuration was inspected or modified, and no deployment or APK rebuild was performed.

## UI-012 — Ocean Keli Nodi design — 21 December 2026

**Status:** Implemented; browser visual approval remains pending.

### Presentation changes

- Replaced the Keli Nodi outer surface with the approved Ocean gradient, `linear-gradient(125deg, #092D50, #104B80 52%, #197D86)`, a 20px radius and a restrained outer shadow. The same CSS is used in Light, Dark and System appearance because the component does not branch on theme.
- Added the English subtitle “Explore answers. Deepen your understanding.” and localized it in Kannada. The white heading retains its conversation icon. The search control is a white rounded field with a dark-blue Search button; its existing disabled state and search handler remain intact.
- Kept Question of the Day dynamic, fully wrapping and linked to the existing answer route. Its surface uses `#FFFFFF13`, the `#FFFFFF30` border, 13px radius, gold star/label `#F4DB9E`, white question and Read answer action. Loading, unavailable and error/retry states remain connected to the existing snapshot provider. A subtle backdrop brightness filter improves white-text contrast over the translucent surface without changing its specified fill or border.
- Added the specified glossy reflection as a CSS pseudo-element using `linear-gradient(115deg, transparent 44%, #FFFFFF12 49%, #FFFFFF20 50%, transparent 56%)`. It moves on a nine-second cycle with a resting period, sits behind the content and is disabled when reduced motion is requested.
- UX-001 search-first submission remains unchanged: no direct Ask a question link was added, and no search or submission backend was modified.

### Changed files

- `src/app/app/features/home/HomeQuestionSearch.jsx` — Ocean card structure and localized subtitle use; existing data, search and navigation handlers retained.
- `src/app/app/features/home/homeCopy.js` — English and Kannada subtitle copy.
- `src/app/globals.css` — scoped Ocean, glass and reduced-motion reflection styles.

### Verification and remaining checks

- Local Next.js development compilation succeeded for `/app` and the route returned HTTP 200. This is a route compilation check, not a full application build.
- Checked the required Ocean gradient/reflection declarations, full-wrap question classes, reduced-motion rule and retained search/Q&A handlers in source. A contrast calculation showed that the unfiltered white/glass combination at the teal endpoint can be below 4.5:1; the glass surface now darkens its backdrop slightly. Browser pixel-level contrast and reflection animation were not measurable in this environment.
- Chromium, Playwright and Puppeteer are unavailable here. The English/Kannada × Light/Dark/System matrix at 320/360/390px, search/loading/error interaction checks, reduced-motion browser emulation, horizontal overflow/layout-shift checks and visual screenshots could not be performed. No screenshots are attached; visual approval and these browser checks remain outstanding.
- No dependency, API/backend, production, Git, deployment or APK changes were made.

## UI-013 — Dynamic celestial prayer card — 21 December 2026

**Status:** Implemented; browser visual approval and device checks remain pending.

### Implementation

- The compact homepage prayer card resolves six symbolic states from the existing effective `occurrenceEpochs`: Fajr, Sunrise, Dhuhr, Asr, Maghrib and Isha. It selects the most recent effective event at or before the existing `now` value. The exact-date yesterday/today/tomorrow records already watched by `PrayerAndQiblaCard` supply the intervals, so location timezone, timing source and effective adjustments remain authoritative.
- Yesterday's events are considered through midnight, including an Isha adjustment that moves its effective instant across the date boundary. After yesterday's Isha and before today's Fajr, the sky remains Isha/night. If yesterday's timing is missing, today's known future Fajr still gives a night visual state; no prayer time is inferred or displayed from that fallback. Without today's effective record the card retains its existing theme header background until timing data arrives.
- Added the six supplied color families as local CSS gradients and restrained inline SVG sun, crescent and star shapes. A translucent navy scrim keeps white card text readable over the bright sunrise/day gradients. The card uses opacity transitions between pre-rendered gradient layers; it adds no network request, timer, canvas, asset or animation dependency.
- An `IntersectionObserver` and document visibility listener enable transitions only while the card is onscreen and the document is visible. The sky decoration is static between state changes, and `prefers-reduced-motion` disables the transitions. The selected gradient is independent of Light, Dark or System appearance.
- Existing prayer names, effective time, countdown, previous/next labels, progress markup, navigation and loading/unavailable copy remain. No Namaz dashboard, prayer engine, cache, adjustment, reminder or notification code was changed.

### Changed files

- `src/app/app/features/prayer/PrayerAndQiblaCard.jsx` — homepage compact card layering, effective-record state selection and visibility gating.
- `src/app/app/features/prayer/celestialPrayerSky.js` — pure resolver using effective event epochs only.
- `src/app/globals.css` — six gradient families, scrim, SVG visibility and reduced-motion-aware transitions.
- `tests/celestial-prayer-sky.test.mjs` — controlled intervals, midnight, adjusted Isha, unavailable yesterday and timezone-derived effective epochs.

### Verification and remaining checks

- `node tests/celestial-prayer-sky.test.mjs`: **4/4 passed**, covering all six states and exact transitions, adjusted Isha crossing midnight, missing-yesterday night fallback and distinct UTC/Los Angeles effective boundaries.
- `node tests/namaz-dashboard.test.mjs`: **7/7 passed**, including existing countdown/progress, exact midnight and adjusted-Isha continuity coverage.
- Local Next development compilation succeeded for `/app` and returned HTTP 200. This was a focused route check, not a full build.
- Source-level review confirms no additional timing request or JavaScript animation loop. Browser rendering, pixel-level contrast, reduced-motion emulation, offscreen/background suspend-resume behavior, and 320/360/390px English/Kannada Light/Dark/System screenshots could not be verified because Chromium and browser automation are unavailable here. No screenshots are attached. Physical Android appearance and lifecycle checks also remain outstanding.
- No full build, APK rebuild, deployment, dependency or Git operation was performed.

## Consolidated pre-deployment review — 21 December 2026

**Recommendation: NO-GO pending the gates below.** This review was read-only for application code; only this documentation and the PERF-002 implementation wording above were updated.

### Pending change review

- Git status contains 19 modified tracked files and six untracked files. They map to the five requested workstreams: carousel preparation/image surfaces (PERF-002); effective previous-day prayer data plus tests (BUG-005); receipt/auth/quota routes, shared submission form and website route (UX-001); Keli Nodi and copy (UI-012); celestial sky resolver, homepage prayer card and tests (UI-013). The untracked files are the new image loading surface, celestial resolver, website submission route, receipt utility and two focused test files.
- No unrelated application changes, temporary diagnostic files, `.env` files, Android source changes or conflict markers were found in the pending status. No credential value appeared in the reviewed application diff. The Vercel environment query below returned only a filtered presence result; the secret value was not requested or displayed.
- No cross-workstream behavior conflict was found in the combined files. The prayer card retains BUG-005's effective timing/progress input while UI-013 reads the same records for visuals. The shared global CSS additions are class-scoped. PERF-002's implementation record has been corrected to say active plus one adjacent image, rather than active-only.
- `git diff --check` reports trailing whitespace on added lines in `src/app/api/qna/user-submission/route.js`; the file has CRLF line endings, and the checker flags the carriage returns. No formatting change was made during this read-only review. Resolve the line-ending/diff-check issue before a merge or release gate that requires a clean `git diff --check`.

### UX-001 production readiness

- A read-only Vercel **production** environment listing confirmed that `REGISTRATION_OTP_SECRET` is configured by name. Its value was not retrieved or exposed. The implementation requires at least 32 characters; the configured value's length/validity was not checked. Before deployment, verify that requirement privately and retain the same secret so already-issued receipts remain verifiable during rollout. If the value is shorter than 32 characters or absent in a runtime deployment target, receipt creation returns null and the server rejects new submissions.
- Receipts contain a random nonce, SHA-256 hash of the normalized question and a 30-minute expiry, signed with HMAC-SHA256 using a purpose-prefixed payload. Verification checks signature with `timingSafeEqual`, expiry and normalized query equality. Search errors/empty invalid request responses do not issue a receipt; successful result and no-result searches do.
- Submission calls `authorizeRequest` before creating data and validates the receipt against the submitted question. Receipt nonce consumption, the hashed-UID rolling 24-hour success timestamps, request-id-keyed submission, existing IP guard, moderation history and notification write are in one Firestore transaction. The transaction serializes concurrent account quota updates. Existing request-ID retries return the already-created result before adding timestamps or consuming the receipt again; reusing the same receipt under a new request ID is rejected.
- Mobile and website use the shared `AskQuestionBox` and the same endpoint. The website `/qna/submit` route is present; both surfaces retain the draft through sign-in navigation and do the archive search before a new submission. Existing suggestions/“submit anyway” and submission confirmation remain in the shared form.
- No Firestore index, security rule, schema migration or new environment variable is required. The existing Admin SDK transaction writes direct document references. Production configuration work is limited to verifying the existing secret is valid in every active runtime target; no configuration mutation was performed.
- Review finding: the account three-per-24-hour response is localized, but the existing IP guard's 429 response is English-only. If “localized limit messages” includes that guard (especially for Kannada users), correct it before release; it was not changed during this review.
- The receipt unit tests passed **2/2**. `tests/account-access.test.mjs` (**11 tests**) and `tests/backend-security.test.mjs` (**8 tests**, including auth/search/quota/concurrency/replay) were loaded but all Firebase-backed cases skipped because loopback Auth and Firestore emulators were unavailable. These are a deployment blocker until run against isolated emulators. No production submission was made.

### Regression review

- Focused reruns passed: receipt **2/2**, celestial resolver **4/4**, and Namaz timing/progress **7/7**. Those cover receipt expiry/binding/tampering; all six celestial intervals, adjusted Isha and timezone-derived effective epochs; and BUG-005 continuity/countdown regressions.
- Static review confirms carousel eligibility remains bounded to the active image and one direction-aware adjacent image per widget, with eager/high-priority active and lazy/low-priority adjacent loading. The PERF-002 implementation record previously documents the local browser request-count, language/theme/width and reduced-motion checks; these expensive browser checks were not repeated. There is no browser runtime in this review environment, so carousel behavior was not independently replayed here.
- UI-012 retains the exact approved Ocean values and no direct Ask link; UI-013 uses effective location-zoned occurrence epochs. The existing test records cover BUG-005 and celestial boundaries. This review did not visually validate either UI design or run English/Kannada appearance matrices because Chromium/browser automation is unavailable.
- Focused ESLint reported no errors in files covered by the configuration; it ignored 12 JSX files because no matching lint configuration was supplied. Prior Next dev route checks are recorded in the individual stage entries; no full build was run.

### Native and deployment sequence

- The pending changes contain no Android or Capacitor configuration edits. `capacitor.config.ts` points the installed Capacitor app at the hosted `/app` URL, so these five web-source changes can reach that WebView after the hosted web deployment without an APK rebuild.
- Separately, UI-004 changed `capacitor.config.ts`, generated native Capacitor config and `MainActivity.java`; its own record explicitly says an APK rebuild is required to deliver those SystemBars/edge-to-edge startup changes to an installed package. This review cannot establish whether the client's current APK was rebuilt after UI-004. If native system-bar correction is part of this release acceptance, build and install a new APK after explicit authorization, then check it on physical Android. Hosted deployment alone does not update those embedded native settings.
- Recommended sequence: (1) confirm the production secret is at least 32 characters without displaying it and keep it stable; (2) resolve the CRLF diff-check finding; (3) run the UX-001 Auth/Firestore emulator tests with isolated fixtures; (4) complete the browser matrix/screenshots for UI-012/UI-013 and the language/theme/width regression set; (5) after approval, deploy the web application and perform production smoke checks without creating test submissions; (6) if UI-004 native behavior is in scope, obtain the separate APK rebuild authorization and perform physical-device verification.

### Physical-device acceptance checklist

- **PERF-002:** Cold and cached Home; swipe forward/back quickly in all three carousels; verify only active plus one adjacent image per carousel, reused covers, complete third DigiPaper cover, no horizontal scroll and no loading/layout jump.
- **BUG-005:** Before midnight, at/after midnight, immediately before/at Fajr, adjusted Isha crossing midnight, unavailable yesterday data, and location/timezone/calculation-setting changes; verify interval continuity and unchanged next prayer/countdown.
- **UX-001:** Anonymous archive search/read; strong, weak/no-match and search failure/retry; preserve draft through sign-in; successful signed-in submit; fourth-in-24-hours and concurrent limit; same-request retry and replay rejection; confirm pending moderation compatibility in isolated data.
- **UI-012:** English and Kannada at 320/360/390px in Light/Dark/System; exact Ocean gradient/glass, long untruncated question, search and answer navigation, loading/error states, reduced motion and no overflow.
- **UI-013:** All six local-time sky periods including midnight rollover and adjusted timings; check white text contrast, transitions only while visible/foregrounded, reduced motion and stable compact card layout.
- **Native UI-004:** On the release APK, verify status/navigation icon contrast and safe areas on Home, Namaz, Qibla, Quran, Profile, player and sheets; test gesture and three-button navigation, keyboard, background/resume, cutouts and supported Android versions.

## UI-013.1 — Brand-blue celestial refinement — 21 December 2026

**Status:** Implemented in CSS; visual preview remains unverified.

- Replaced the six homepage celestial sky gradients with the approved exact values. Every state now begins with Al Ansar brand blue `#104B80`; the listed secondary stops add the time-of-day atmosphere.
- Reduced the existing navy scrim from 48% to 40% so the revised blue-led gradients show more clearly. A calculation against the brightest supplied stop (`#B7A08D`) estimates **5.39:1** white-text contrast after the scrim. This calculation covers the gradient stop and scrim only; the overlapping SVG decoration and browser-composited pixels were not available for visual measurement.
- Existing celestial SVG elements, event resolver, opacity transitions, visibility/background gating, reduced-motion behavior, prayer layout, white text and green progress indicator are unchanged. The six gradients are independent of Light/Dark/System theme. No prayer logic or other screen was edited.
- `node tests/celestial-prayer-sky.test.mjs`: **4/4 passed**. The tests continue to cover six states, midnight, adjusted Isha, missing previous-day data and effective timezone boundaries.
- Chromium, Playwright and Puppeteer are unavailable, so visual screenshots, rendered contrast, mobile dimensions and live Light/Dark/System appearance were not checked in this refinement.
- The NO-GO items from the consolidated pre-deployment review remain open: verify production secret length without exposing its value; run Firebase-backed UX-001 tests with isolated emulators; address the English-only IP-limit response if Kannada localization applies to that guard; resolve the CRLF `git diff --check` finding; complete browser/physical-device checks; and rebuild/install an APK if UI-004 native SystemBars behavior is part of release acceptance. No blocker was cleared by this CSS change.

## UI-013.2 — Celestial artwork positioning correction — 21 December 2026

**Status:** Implemented in the compact homepage prayer card; visual matrix remains unverified.

- Moved the celestial SVG from the upper-right corner into a centered middle band between the prayer/countdown row and interval progress labels. Increased the sun and crescent artwork and spread night-state stars across the available width.
- The artwork remains above the sky contrast scrim and below the informational content. Its bounded middle band and narrower-screen sizing keep it clear of the top text row and bottom progress area while respecting the existing card height and layout. Existing state selection, six gradients, theme behavior, progress/countdown behavior, visibility gating and reduced-motion safeguards are unchanged.
- No prayer calculations or timing logic changed. No dependencies, deployment, Git state or APK actions were performed.
- Chromium, Playwright and Puppeteer are unavailable here. The requested six-state checks at 320/360/390px in English and Kannada, rendered overlap/contrast, and Light/Dark/System appearance could not be visually verified; no screenshots are attached. Physical-device verification remains outstanding.

## BUG-006 — Qibla compass jitter and responsiveness investigation — 21 December 2026

**Status:** Source investigation and correction recorded; no physical-device measurements available yet.

### Current sensor-to-render path and source parameters

- The Android app uses the installed `@capgo/capacitor-compass` **8.1.26** native implementation in `node_modules/@capgo/capacitor-compass/android/.../CapgoCompass.java`. `CapgoCompassPlugin.startListening` passes the screen's `minInterval: 100` ms and `minHeadingChange: 1` degree. The Java fallback defaults are 100 ms and 2 degrees. The source therefore caps heading notifications at 10 Hz, also requiring at least 1 degree of change in this app.
- Native input is `TYPE_MAGNETIC_FIELD` plus `TYPE_ACCELEROMETER`, both registered with `SensorManager.SENSOR_DELAY_NORMAL` on a handler attached to the Android main looper. This is a named Android rate hint, not a fixed measured rate. On either sensor callback, the plugin clones that sensor's vector, calculates a heading from the latest magnetic and gravity vectors, then applies the time/change gates. It posts accepted headings to the UI thread; the plugin wraps them in `JSObject` and calls `notifyListeners("headingChange", ...)` over Capacitor. As the sensor handler is already on the main looper, the additional `runOnUiThread` is ordinarily same-thread dispatch. Actual native and WebView event cadence, delivery jitter and bridge cost have not been instrumented.
- `QiblaCompassScreen.jsx` turns Android magnetic heading into true heading with `magvar`, normalizes it, and applies `smoothHeading(previous, next, 0.22)` before storing it. Each accepted heading calls `setReading`; each device-orientation tilt event also calls `setReading`. These React updates rerender the screen and rebuild the compass SVG React subtree (including its 72 tick elements), although animated transforms are applied directly to referenced SVG groups rather than through React state.
- The visual path queues the latest filtered heading and schedules `requestAnimationFrame`. Each frame uses shortest-angle delta and exponential interpolation `1 - exp(-elapsed / 32)` (32 ms time constant), capped elapsed at 64 ms. Thus there are two serial filters: the per-sample 0.22 heading EMA and the frame-based interpolation. Incoming samples replace the visual target while the RAF loop is active. Reduced motion bypasses interpolation and snaps to target.
- One heading value drives both the dial and cardinal labels (`-heading` group transform, inverse label transforms), and drives the Kaaba marker using `qiblaOrbitPoint(heading, bearing)`. They are updated in the same RAF callback, so their transform writes are synchronized. No CSS rotation transition competes with this animation. CSS transitions found on the compass concern color/opacity; reduced-motion also removes these. The SVG has 72 ticks and 4 labels; its SVG transforms should generally avoid layout, but no device profile establishes whether SVG paint or React work drops frames.
- Alignment uses the stored twice-smoothed reading, reliability/freshness/flatness gates, and existing confirmation controller. Confirm tolerance is 3°, release is 4°, stable duration is 500 ms; haptics are driven by that controller. These are recorded for preservation, not proposed for adjustment.

### Evidence-supported bottlenecks and unverified hypotheses

- **Source-evidenced cadence ceiling:** the configured 100 ms minimum interval limits native heading events to at most 10 Hz even if hardware provides more samples. A 1° deadband suppresses smaller changes. Both can appear as stepping during slow turns. `SENSOR_DELAY_NORMAL` may further constrain input, but its actual device rate is unknown.
- **Source-evidenced cumulative lag:** every event is first pulled 78% toward the previous heading by the 0.22 EMA, then the visual heading eases toward that already-lagging target with a 32 ms RAF time constant. This compounds responsiveness loss, especially during fast motion and sudden reversals. The magnitude in degrees/milliseconds must be measured on-device.
- **Source-evidenced render work:** heading and tilt samples each cause React state updates. On Android, tilt arrives through `deviceorientation` in addition to native heading events. Frequent rerenders reconstruct the 72-tick SVG subtree while imperative RAF writes are running. This is avoidable work in principle, but whether it causes frame misses is unmeasured.
- **Not established:** Capacitor bridge batching or event loss, exact sensor frequency, exact accepted heading frequency, bridge latency, JS callback timing, React commit duration, SVG paint cost, WebView frame rate and physical jitter cause. Source inspection alone cannot attribute the reported stepping to any of these individually.
- Boundary handling uses shortest-angle differences in native throttling, `smoothHeading`, visual interpolation and Qibla orbit calculation, so 359°/0° crossing is explicitly wrap-aware. Slow/fast turn and sudden-change feel, stationary noise, alignment entry/exit responsiveness and haptic timing require physical-device traces. No behavior was measured in this investigation.

### Recommended correction and trade-offs (not implemented)

- Instrument native sensor callback timestamps, accepted heading timestamps/values, JS listener entry, React commit markers and RAF frame intervals on a physical Android device first. Then decouple the sensor event rate from visual updates: keep the latest sensor target in refs and render at display cadence; avoid rerendering the SVG tree on each sensor/tilt sample. Evaluate a single low-latency visual filter rather than serial EMA plus RAF easing. Treat native sample cadence/deadband as tunable only after traces show they are the limiting stage.
- This should reduce avoidable state/render work and accumulated visual lag while keeping the RAF motion continuous. A smaller deadband or higher native rate can improve slow-turn granularity but raises bridge/event/CPU work and may reveal more stationary sensor noise. Less filtering reduces lag but can increase visible jitter. Preserve current reliability, freshness, flatness checks, alignment thresholds, confirmation duration and haptic behavior; assess alignment against sensor readings separately from visual interpolation.
- Changes to the native plugin's Java source require a plugin patch/fork or supported override and a native Android rebuild. JavaScript-only rendering changes still require an app build for physical-device acceptance. BUG-006 implementation and any APK rebuild need separate approval; this investigation did not rebuild.

### Physical-device measurement and acceptance plan

- Use a fixed 60 Hz Android device/build with screen refresh recorded, then repeat on a second device if available. Capture at least 30 seconds each of stationary/flat, slow continuous 90° turn, fast turn, abrupt reversal, and multiple 359°/0° crossings. Repeat with the same calibration/environment and note magnetic interference/accuracy changes.
- Timestamp native raw callbacks, post-throttle emissions, JS listener arrivals, visual RAF updates and React commits with monotonic clocks. Report distributions (median/p95 intervals and native-to-JS latency), event/frame counts, dropped/long frames, and heading-to-render angular error. Video at 60 fps can corroborate visible motion but cannot replace timestamp traces.
- Acceptance target: RAF updates track available display refresh (about 60 updates/s on 60 Hz) with no systematic frame stalls; sensor-to-render p95 latency under 50 ms where the hardware cadence permits; no obvious staircase during slow turns; responsive fast turns/reversals without prolonged lag; no new stationary oscillation beyond the measured sensor noise; continuous short-way motion through north; alignment still obeys the unchanged reliability gates, 3° confirm / 4° release / 500 ms stable policy, and haptics fire only at the existing confirmed transition. Record device-specific sensor limits separately rather than claiming 60 Hz sensor input.
- No physical sensor device, tracing session or screenshots were available in this investigation. All runtime frequency, bridge, frame-rate and perceptual claims remain unverified pending the plan above.

### BUG-006 temporary diagnostics — 21 December 2026

- Added development-only aggregated diagnostics in `src/app/app/features/qibla/qiblaDiagnostics.js`, connected to `QiblaCompassScreen.jsx`. Every five seconds it reports JavaScript native-plugin heading arrival rate and interval min/average/max; React component renders per second; observed RAF rate and interval min/average/max; estimated missed 60 Hz frames for intervals over 25 ms; and latest raw/filtered/displayed headings plus average/min/max shortest-angle display lag. It does not log each event or frame and is inactive in production builds.
- These measurements cover plugin-to-JavaScript arrival and later pipeline stages. They do not expose Android's raw accelerometer/magnetometer callback timestamps, so native sampling frequency cannot be measured by this instrumentation. The currently installed plugin has no callback trace or sample counter. Native sampling frequency requires adding aggregated native diagnostics to the Java plugin and building/installing an instrumented APK; that rebuild has not been authorized or performed.
- Existing installed APK can provide the JS-visible arrival, React render and RAF diagnostics only if it was built from this development-instrumented web bundle. The currently installed APK predates this instrumentation and cannot report these new aggregates. Native sample cadence still needs native instrumentation regardless.
- Physical-device procedure: install a development build containing this instrumentation only after separately approving any required APK build. Open Qibla and keep it foregrounded/flat; collect several 5-second summaries while stationary, during a slow continuous 90° turn, a fast turn, a sudden reversal, and repeated north-boundary crossings (358° through 2° in both directions). Record device/model, Android version, refresh rate and compass accuracy. Keep the phone and environment away from magnetic interference where practical; repeat stationary captures to establish noise. Compare heading interval min/average/max, JS Hz, render rate, RAF intervals/dropped-frame estimate and angular-lag summaries across scenarios. For genuine sensor Hz and native-to-JS latency, use an instrumented native build logging aggregated monotonic callback/emission counts and timestamps; correlate stages without per-frame logging. Record runtime measurements before changing any sensor/filter parameters.
- The instrumentation does not alter alignment input, reliability checks, thresholds, confirmation timing or haptics. No sampling rate, filter, appearance, dependency, deployment or APK was changed. Runtime results remain pending a physical-device session.

### BUG-006 native diagnostics and diagnostic APK — 21 December 2026

- Added native five-second summaries in the installed Capgo Compass plugin source. `BUG006_NATIVE` log entries report aggregate accelerometer and magnetometer callbacks, combined callback frequency and interval min/average/max, heading calculations, heading emissions and emission frequency/interval spread, plus suppressions at the configured interval and angular deadband gates. Each emitted heading event includes its native wall-clock timestamp for comparison at JavaScript arrival. No sampling or gate values changed.
- Extended the existing development-only JS diagnostics with sensor-reported heading, corrected raw heading, filtered heading, displayed heading, display angular lag and native-to-JS wall-clock latency. The Android sensor-reported value is the plugin's magnetic heading before app declination correction; it is not an independent measurement of physical device orientation. Native/JS latency uses same-device wall clocks and should be interpreted with possible clock adjustment/resolution error. JS metrics include heading arrival intervals, React renders, RAF intervals, estimated missed frames and angular lag.
- Added an Android `diagnostic` flavor with a flavor-only live-server Capacitor config and cleartext manifest allowance. Production `capacitor.config.ts` and the main manifest are unchanged. Host LAN address at build time was `192.168.1.3`; the diagnostic APK requests `http://192.168.1.3:3000/app/qibla`. Keep the phone and host on the same trusted Wi-Fi and verify the host address has not changed before testing.
- Built once with installed JDK 21: `env JAVA_HOME=/home/shafee-ee/.jdks/jbr-21.0.11 ./gradlew assembleDiagnosticDebug`. Build succeeded. APK: `android/app/build/outputs/apk/diagnostic/debug/app-diagnostic-debug.apk` (about 57 MB). `aapt` confirmed package `com.alansarweekly.app`, and inspection of packaged `assets/capacitor.config.json` confirmed the diagnostic live URL and settings.
- A separate application ID was not compatible with the existing local Google Services configuration: `google-services.json` has a client only for `com.alansarweekly.app`. The diagnostic flavor therefore shares the production package ID. Installing it over the installed app may require uninstalling the production-signed app first (debug signing can also prevent in-place update); it cannot be installed alongside it. No install was attempted. The host ADB daemon starts, but `adb devices -l` reports no attached device.
- Physical setup: start the web app with `npm run dev -- --hostname 0.0.0.0`; allow TCP port 3000 on the host firewall; connect the Android device by USB, enable Developer options → USB debugging, accept the RSA prompt, and confirm `adb devices -l` lists it. Keep phone and host on the same Wi-Fi; open `http://192.168.1.3:3000/app/qibla` from the phone browser first to confirm reachability. If the host LAN address changes, the built APK's embedded URL must be updated and rebuilt before testing. Install only after explicitly deciding how to handle the same-ID production app, e.g. authorize uninstalling it or use a separate Firebase-compatible diagnostic app registration/configuration.
- Exact capture command after installation and launch: `adb logcat -c && adb logcat -v time -s CapgoCompass:I chromium:I`. It captures native `BUG006_NATIVE` summaries and WebView `console.info` JS summaries. If the WebView console tag differs on the device, use `adb logcat -c && adb logcat -v time | rg 'BUG006_NATIVE|BUG-006 qibla diagnostics'`.
- Capture 15 seconds stationary/flat; one slow continuous 360° turn; one fast 180° turn; repeated direction reversals; several crossings through 359°/0°; then approach alignment, hold confirmed alignment for at least 2 seconds, and move out past release. Save the log with `adb logcat -d -v time -s CapgoCompass:I chromium:I > bug006-qibla-log.txt`. Note device/model, Android version, display refresh setting and accuracy. No measurements have been collected yet.
- Remaining blockers: ADB currently has no device; installation requires an explicit choice because the APK shares the production package ID; the diagnostic APK URL embeds the current LAN IP; and Firebase sign-in may need debug signing certificate registration if auth is exercised. No source behavior correction, production deployment, Firebase mutation or Git operation was performed. Wait for physical-device data before proposing or implementing compass corrections.

### BUG-006 correction and standard APK — 21 December 2026

**Status:** Implemented and built; physical-device validation pending. This stage supersedes the temporary diagnostic APK workflow above. Temporary diagnostic flavor/configuration and native/JS diagnostic code have been removed.

- Native plugin is now a reproducible in-repository Android library at `android/capgo-capacitor-compass`, with source and upstream license retained. `android/capacitor.settings.gradle` uses this module instead of the `node_modules` Android project, so npm reinstall does not erase the native tuning.
- Native accelerometer and magnetometer registration changed from `SENSOR_DELAY_NORMAL` to `SENSOR_DELAY_GAME`. App and native defaults now use a 20 ms minimum heading emission interval and 0.5° angular deadband (previous app settings: 100 ms and 1°; plugin defaults: 100 ms and 2°). Emission interval timing uses monotonic `SystemClock.elapsedRealtime()` to avoid wall-clock changes affecting throttling. Hardware cadence remains device-dependent.
- Visual heading now uses the normalized declination-corrected raw sensor heading directly; the existing `smoothHeading` EMA remains only on the reading used by guidance/alignment, preserving that alignment input behavior. The single RAF visual interpolation uses a 16 ms exponential time constant and shortest-angle delta. The dial and cardinal labels continue to transform together; the Kaaba marker remains calculated from the same displayed heading in the same RAF callback. The SVG component is memoized so heading/tilt state renders do not reconcile its 72 tick elements on each sensor event.
- Qibla bearing math, accuracy/freshness/flatness reliability checks, alignment entry 3°, release 4°, 500 ms confirmation, and haptic logic are unchanged. No compass styling/layout or language/theme behavior changed.
- `node tests/qibla-alignment.test.mjs`: **13/13 passed**, including wraparound, thresholds, dwell, reliability, haptics and lifecycle. Targeted ESLint was attempted but this repository's ESLint configuration ignores this JSX path (“no matching configuration supplied”). `git diff --check` passed.
- Standard APK built successfully using JDK 21 and existing SDK/Gradle: `env JAVA_HOME=/home/shafee-ee/.jdks/jbr-21.0.11 ./gradlew assembleDebug` (**BUILD SUCCESSFUL**, 339 tasks). APK: `android/app/build/outputs/apk/debug/app-debug.apk` (56 MB). `aapt` verified package ID `com.alansarweekly.app`; packaged Capacitor config is the standard production URL `https://www.alansarweekly.com/app` with `cleartext:false`; packaged plugin registry includes Capgo Compass, Local Notifications and Push Notifications. `apksigner` verified the APK and reported the Android Debug certificate (SHA-256 `a8cc684fb4809c522a45b2212af54540db4cb30ed905842296a9f492f88ad0de`). It can update an installed app only if that app has the same package ID and signing certificate; the physical device was not connected, so compatibility with its installed signature is unknown.
- Web changes to `QiblaCompassScreen.jsx` are not in the APK because the standard Capacitor config points to the production server. Deploying those web changes is required before physical testing exercises the optimized visual path; no deployment was performed. APK-native sampling changes are included in the built app. No automatic install was performed.
- Await physical-device checks for stationary stability, slow/fast turns, abrupt reversals, north-boundary crossing, alignment entry/exit and haptic behavior before making any further correction. ADB previously reported no attached device; APK installation and signature comparison remain unperformed.


## UI-015 — Brand consistency and extensible theme architecture — 21 December 2026

**Status:** Implemented; automated focused checks pass. Rendered visual acceptance is pending because browser tooling is unavailable in this environment.

### Palette and theme architecture

- The Al Ansar Blue light palette uses the logo’s dominant `#013783` for brand and header, `#0C5598` for interactive controls/focus, `#104B84` for hover, white foreground on solid brand controls, and `#EAF1FB` for brand tint/selection. Existing neutral surface and text tokens remain in place.
- Dark mode uses `#80B8E5` brand text/icons, `#83C5FF` interactive controls, `#123D5C` header, `#B1D9F7` hover, `#9DD2FF` focus, `#071A29` on-brand foreground and `#203E55` selected surface. Existing dark neutral tokens remain in place.
- Existing `AppearanceProvider` still owns Light/Dark/System. A separate persisted `alansar-app-colour-theme` preference owns the palette dimension; absent/invalid values resolve to `al-ansar-blue`. The existing appearance key and values are unchanged. The app startup script reads both preferences and sets root data attributes before hydration to avoid a preference flash. No palette selector is exposed while only one palette is registered.
- Palette choices/default are registered in `src/app/app/appearancePalettes.js`; each palette’s semantic light and dark token values are defined together in the marked palette section of `src/app/globals.css`. To add a future palette, add its ID to the registry, add its light and dark token blocks, and add a label only when a selector is approved. Components should keep consuming semantic tokens.

### Migration and intentional retention

- Migrated appropriate app-facing blues to brand, interactive, hover, focus, tint and selected tokens across the app shell/navigation, account and settings, authentication, Q&A, articles, DigiPaper, notifications, calendar, staff workflows, library, and prayer screens. Shared Q&A/profile components retain their public-site colors outside their explicit mobile-app branch. `src/app/globals.css` palette rules are scoped to `.app-container`; public website styling is not recoloured.
- The original `public/al-ansar-logo.png` remains unchanged. In the light header its image tile now uses the same `#013783` background; the tile preserves the logo’s original colors against the dark header as well. The launcher icon and public website logo assets were not changed.
- Intentional colors remain: all six celestial prayer gradients and artwork; decorative audio, Quran, article/category and publication palettes; Qibla compass/alignment colors; success/warning/error/disabled colors; progress green; and neutral/content-specific surfaces. Quran/audio/Qibla decorative values use separate protected tokens where needed so the primary palette migration cannot recolor them.

### Verification and limitations

- `node tests/mobile-appearance.test.mjs`: 3/3 passed (existing mode values, safe palette default, separate persisted keys).
- `node tests/qibla-alignment.test.mjs`: 13/13 passed. `node tests/celestial-prayer-sky.test.mjs`: 4/4 passed. These guard the requested Qibla and six-sky behavior; no Qibla runtime or appearance behavior was changed.
- `git diff --check`: passed. `node tests/mobile-articles.test.mjs`: 3/4 passed; the fourth test received HTTP 403 where it expected 200 from its backend-backed request. This is recorded as an environmental/test-service limitation, not a palette assertion failure.
- Calculated palette pair contrast: white on `#013783` 11.20:1; white on `#0C5598` 7.59:1; `#80B8E5` on dark header `#123D5C` 5.36:1; dark foreground `#071A29` on `#83C5FF` 9.59:1; `#80B8E5` on selected `#203E55` 5.26:1; focus `#9DD2FF` against dark header `#123D5C` 7.09:1. These are token-pair calculations, not browser-composited measurements.
- Browser screenshots and rendered checks for Light/Dark/System changes, live System preference switching, English/Kannada at 320/360/390 px, actual contrast, logo/header rendering, Android status-bar icons, public website visual isolation, and Qibla animation are unavailable: Chromium, Playwright and Puppeteer are not installed/available. No visual acceptance is claimed. Physical Android status-bar verification remains pending.
- No deployment, dependency install, production mutation, APK rebuild, installation or Git state change was performed.


## UI-013.3 — Prayer card layout and celestial artwork redesign — 21 December 2026

**Status:** Presentation redesign implemented. Logic regressions pass; rendered responsive previews remain unavailable.

- Reworked only the compact homepage prayer card and its celestial CSS/artwork. The information occupies a 55% left column over the semantic solid header token; the separate 45% illustration column blends its period-specific sky into that background with a feathered edge. The countdown is stacked below the scheduled prayer time. Previous/next labels and the full-width progress bar remain below both columns.
- Replaced the shared small sun treatment with six distinct responsive SVG scenes: Fajr twilight glow, fading stars and curved horizon with no risen sun; Sunrise half-emerged golden sun and curved horizon; high clear Dhuhr sun without stars/horizon; lower right Asr amber sun and horizon; Maghrib crescent, subtle stars and pink horizon; Isha luminous crescent and varied distributed stars. Radial SVG glow and clean vector geometry are used; no full-card scrim covers the artwork. The left information field keeps the theme header’s opaque brand color and white text.
- Added gentle glow breathing, evening/night star twinkle and crossfades between sky layers/scenes. Animation starts only while the card is visible and the document is active, and reduced-motion disables transitions and animations. Celestial positions are illustrative and do not derive from astronomical calculations.
- Existing effective-prayer state resolution, timing/adjustment and countdown code, progress calculations, English/Kannada strings, appearance provider and theme tokens were not changed. UI-013.2 artwork placement is superseded by this two-region composition.
- Focused checks: `tests/celestial-prayer-sky.test.mjs` 4/4; `tests/prayer-timing-engine.test.mjs` 15/15; `tests/prayer-adjustment-preferences.test.mjs` 10/10; `tests/namaz-dashboard.test.mjs` 7/7; `npm run build` completed successfully; `git diff --check` passed.
- Browser rendering tools are unavailable (Chromium, Playwright and Puppeteer). Thus the requested 320/360/390px English/Kannada screenshots, visual overlap/clipping/overflow checks, visual contrast acceptance, and six rendered previews could not be completed. The CSS grid allocates distinct non-overlapping columns and the SVG scales with its column, but this is source-level review rather than visual acceptance. No deployment, APK rebuild, dependency install or Git metadata operation was performed.


## UI-013.4 — Final minimalist prayer card design — 21 December 2026

**Status:** Implemented; focused regression checks and optimized build pass. Browser/device visual verification is still pending.

- Replaced UI-013.3’s atmospheric treatment with a single solid artwork panel above a neutral countdown/progress section. The panel uses the centralized `--mobile-header` palette token (Al Ansar Blue `#013783` in Light mode and the approved dark header value in Dark mode), keeping future palette support intact. Artwork uses only warm ivory `#FFF1D2`; primary panel copy is white. The lower section uses existing theme-aware surface, text, border, and progress tokens.
- Rebuilt all six static vector illustrations: Fajr has a thin curved horizon and three four-point stars; Sunrise has a large rising semicircle and thin horizon; Dhuhr has a high complete sun; Asr has a lower/right complete sun and curved horizon; Maghrib has a setting semicircle, flat horizon, and three tapered reflections; Isha has a clean crescent and three distributed four-point stars. No gradients, glows, scrims, rays, landscape blocks, or animation remain.
- Kept the left-aligned current upcoming-prayer label/name/scheduled time in the blue panel. The neutral section shows the localized “Time until next prayer” label, countdown, previous/next prayer labels, and full-width existing progress indicator. Prayer calculations, adjustments, state resolution and midnight progress code were not modified.
- Removed the obsolete atmospheric sky layers, animation/keyframes, offscreen observer state, and reduced-motion animation rules; the card is static now.
- Verification: `tests/celestial-prayer-sky.test.mjs` 4/4; `tests/prayer-timing-engine.test.mjs` 15/15; `tests/prayer-adjustment-preferences.test.mjs` 10/10; `tests/namaz-dashboard.test.mjs` 7/7; `npm run build` succeeded; `git diff --check` passed.
- Rendered previews and the requested English/Kannada checks at 320/360/390px are unavailable because Chromium, Playwright, and Puppeteer are not available in this environment. Visual acceptance for artwork scale, clipping, contrast and layout remains pending browser or physical-device review. No deployment, APK rebuild, dependency installation, or Git metadata operation was performed.
