# Final devotional removal recovery — 31 December 2026

## Preflight and approved targets

Active release 244 (`release_77d7d8ad-0c7e-4a52-9e3e-b4c1021bf67d`) had 462 items. Reconciliation against all 504 Firestore devotional records found exactly four pending-removal IDs, all `unpublished` and still in release 244:

- `dv_4141f1c4-e203-4fe6-92cd-17f7f3194f0b` (prayer)
- `dv_4e2bfc6b-a972-4df8-9fea-75041aba40f2` (prayer)
- `dv_bfead231-cc4b-4fbc-b47c-ae6c77387117` (dua)
- `dv_d418b516-e44d-4e9e-847e-6456b6d9395f` (adkar)

Only these four IDs were recovered. Each targeted release was activated sequentially and checked against the preceding release item map. Each next item set was exactly the prior set minus its target, and all remaining item documents were unchanged. The target documents remained unpublished with their revisions and history intact. Draft IDs/revisions and topic document values were unchanged.

## Before and after

| Measurement | Before: release 244 | After: release 248 | Change |
| --- | ---: | ---: | ---: |
| Release items | 462 | 458 | -4 |
| Ramadan items | 18 | 18 | 0 |
| Prayer items | 125 | 123 | -2 |
| Dua items | 108 | 107 | -1 |
| Adkar items | 154 | 153 | -1 |
| All other category counts | 57 | 57 | 0 |
| Pending removals | 4 | 0 | -4 |
| Orphan release item IDs | 0 | 0 | 0 |

Final active release: `release_a5604cb5-57a3-49cb-b1c9-98f50b44340c`, release number 248. `readPublishedDevotionalSnapshot()` validated 458 entries, including 18 Ramadan entries. All four target IDs are absent. The separate unapproved Adkar revision mismatch (`dv_e32fd8e1-4dd6-4a32-9d49-606ba285de95`) is still published at its pre-existing approved revision and was not changed.

## TARGET_ENTRY_STALE investigation

The failed historical release documents retain `targetedChange.action: "unpublish"` and the expected content revision, plus only `failureCode` and `failureMessage`. They do not retain the activation transaction's actual status or content revision. Therefore the exact historical expected-versus-actual values cannot be reconstructed from Firestore.

| Content ID | Expected status | Expected revision in failed release | Current status | Current revision |
| --- | --- | --- | --- | --- |
| `dv_4141f1c4-e203-4fe6-92cd-17f7f3194f0b` | unpublished | `rev_54fe9a90-0262-4645-a862-a610f3f1f464` | unpublished | `rev_54fe9a90-0262-4645-a862-a610f3f1f464` |
| `dv_4e2bfc6b-a972-4df8-9fea-75041aba40f2` | unpublished | `rev_361bab90-87ca-4d39-aeb5-414db2f71abb` | unpublished | `rev_361bab90-87ca-4d39-aeb5-414db2f71abb` |
| `dv_bfead231-cc4b-4fbc-b47c-ae6c77387117` | unpublished | `rev_218179f3-2cd7-4ab0-b083-72a8d3407849` | unpublished | `rev_218179f3-2cd7-4ab0-b083-72a8d3407849` |
| `dv_d418b516-e44d-4e9e-847e-6456b6d9395f` | unpublished | `rev_23615368-fb99-4e9e-847e-6456b6d9395f` | unpublished | `rev_a85f5a9e-1cbf-4ad8-9912-260b019075d2` |

The lifecycle audit events show the accepted status transition was `published` → `unpublished` at each expected revision. For the first three IDs, current status and revision still equal those expected values; the historical activation read was not persisted. For `dv_d418…`, the current revision differs, but its audit records place the edit creating `rev_a85…` after both failed releases. That later edit does not establish what the activation transaction read during the earlier failures.

The local activation guard throws `TARGET_ENTRY_STALE` when actual status differs from the action's expected target status or actual `contentRevision` differs from the operation's expected revision. Historical release records omit which comparison failed. Local code now stores expected and actual status/revision values in `failureDetails` on future stale failures, exposing them through the admin error response.

Removal retry now reads the server's current pending status and content revision, verifies the ID is still in the active release, then pins expected status and revision in the lifecycle transaction. Activation independently checks the same state and revision. This keeps the concurrency and revision guards intact while allowing a retry after saved edits made during a pending removal.

## Verification

Focused suites passed: publication, editor integration, admin API, mobile devotional management and rich-text suites. `npm run build` passed with 156 static pages; `git diff --check` passed. Firestore-emulator-backed lifecycle test bodies were skipped because no emulator was configured; no emulator was started. Production snapshot verification was read-only. No commit, push, deployment or APK rebuild occurred.
