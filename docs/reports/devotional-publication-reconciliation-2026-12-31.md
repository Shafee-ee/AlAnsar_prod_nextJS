# Devotional publication reconciliation — 31 December 2026

Read-only audit of production project `alansarweekly-a8d84`. Queried the `devotionals` collection, the current release pointer and all item documents in the pointed active release, targeted release records, and audit events. No writes or repairs were performed.

## Current snapshot

- Active release: **239**, `release_40be127b-a54c-4d81-b0ff-926fd0379dd8`.
- Active release item documents and stored `contentCount`: **467**.
- Firestore devotional records: **504**.
- Active release items whose content ID has no devotional record: **0**.
- Records whose status is `archived` or `unpublished` while the same content ID remains in the active release: **9** across all categories.
- Of those nine, five are in Ramadan: Ramalan-01, Ramalan-02, Ramalan-03, and two distinct Ramalan-15 records. Ramalan-05 is absent from release 239, consistent with the reported successful retry.
- One additional active item has a published entry whose current `contentRevision` (`rev_cda7788a-56f6-405f-ab05-be7416cb9c2c`) differs from its `publishedRevision` and the item's `approvedRevision` (`rev_9cace2d7-01a1-47da-90db-e6c81b58aaea`): `dv_e32fd8e1-4dd6-4a32-9d49-606ba285de95` (Adkar). This is an editorial revision mismatch, not a removal mismatch.

| Category ID | Firestore records | Active release items |
| --- | ---: | ---: |
| adkar | 158 | 154 |
| dua | 113 | 108 |
| qasida-baith | 8 | 8 |
| prayer | 125 | 125 |
| swalath | 27 | 24 |
| ramadan | 42 | 23 |
| hajj-umrah | 17 | 17 |
| rathib-mala | 2 | 2 |
| moulid | 5 | 4 |
| jalsa | 2 | 1 |
| zakat | 1 | 1 |
| aurad (legacy Firestore category) | 4 | 0 |
| **Total** | **504** | **467** |

## Pending removals by content ID

The item IDs below are the reconciliation key. Headings are included only as a human aid; duplicate headings refer to different records.

| Content ID | Category | Current heading | Status | Failed targeted release(s) |
| --- | --- | --- | --- | --- |
| `dv_4141f1c4-e203-4fe6-92cd-17f7f3194f0b` | prayer | Dhikr to be recited during I'tidal | unpublished | #90 `TARGET_ENTRY_STALE` |
| `dv_4e2bfc6b-a972-4df8-9fea-75041aba40f2` | prayer | Dhikr to be recited during I'tidal | unpublished | #91 `TARGET_ENTRY_STALE` |
| `dv_6eb88951-6855-442c-b294-6ba1e2e9f782` | ramadan | Ramalan-15 | unpublished | #168 `TARGET_ENTRY_STALE` |
| `dv_6f125e8f-78d1-4986-9078-0d147db36f37` | ramadan | Ramalan-15 | unpublished | #169 `TARGET_ENTRY_STALE` |
| `dv_786ea5aa-277e-4f14-a83f-5da8a45969e0` | ramadan | Ramalan-01 | unpublished | #211 `TARGET_ENTRY_STALE` |
| `dv_7b3d0235-a621-411c-9b68-b6ea97b57cbb` | ramadan | Ramalan-02 | unpublished | #209 `RELEASE_STALE`; #213 `TARGET_ENTRY_STALE` |
| `dv_bfead231-cc4b-4fbc-b47c-ae6c77387117` | dua | Test – Arabic Only | unpublished | #210 `TARGET_ENTRY_STALE` |
| `dv_cb38426f-0771-4194-bf14-ae2ce6af9222` | ramadan | Ramalan-03 | unpublished | #212 `TARGET_ENTRY_STALE` |
| `dv_d418b516-e44d-4e9e-847e-6456b6d9395f` | adkar | Dua After Someone Sneezes (Yarhamukallah) | unpublished | #126 and #127 `TARGET_ENTRY_STALE` |

For each pending ID, a `devotional_unpublished` audit event records the lifecycle transition, while the linked targeted release records failed. The recorded failure message for `TARGET_ENTRY_STALE` is “The devotional entry changed during publication. Reload it and retry.” For Ramalan-02, release #209 also failed with `RELEASE_STALE` (“Approved content changed during release generation”). These records show that lifecycle and release activation were separate stages: the lifecycle event was committed while the replacement release did not become active.

## Recovery recommendation

Retry targeted removal by content ID for the nine pending records after reviewing the current entries. For already-unpublished records, the retry should leave lifecycle and editorial content untouched and build/activate a release that omits only that ID. Preserve the Adkar revision mismatch for editorial review; this report does not recommend publishing it. The release should retain all unrelated active IDs. Execute no repair until explicitly approved.
