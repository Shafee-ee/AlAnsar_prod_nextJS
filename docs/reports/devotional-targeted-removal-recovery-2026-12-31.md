# Approved Ramadan removal recovery — 31 December 2026

Executed after explicit user approval. Only the five listed content IDs were targeted. Each record was rechecked as `unpublished` and present in active release 239 immediately before its operation. Targeted unpublish recovery left each record's lifecycle status, content revision and editorial history intact while activating a replacement release without that content ID.

| Content ID | Resulting status | Present in release 244 |
| --- | --- | --- |
| `dv_6eb88951-6855-442c-b294-6ba1e2e9f782` | unpublished | no |
| `dv_6f125e8f-78d1-4986-9078-0d147db36f37` | unpublished | no |
| `dv_786ea5aa-277e-4f14-a83f-5da8a45969e0` | unpublished | no |
| `dv_7b3d0235-a621-411c-9b68-b6ea97b57cbb` | unpublished | no |
| `dv_cb38426f-0771-4194-bf14-ae2ce6af9222` | unpublished | no |

Recovery was sequential. After every activation, verification confirmed that the new active release contained exactly the prior release item set minus that one target, and every remaining release item document was unchanged.

| Measurement | Before: release 239 | After: release 244 | Change |
| --- | ---: | ---: | ---: |
| Release items | 467 | 462 | -5 |
| Ramadan items | 23 | 18 | -5 |
| Adkar items | 154 | 154 | 0 |
| Dua items | 108 | 108 | 0 |
| Prayer items | 125 | 125 | 0 |
| Swalath items | 24 | 24 | 0 |
| Moulid items | 4 | 4 | 0 |
| Qasida-Baith items | 8 | 8 | 0 |
| Rathib-Mala items | 2 | 2 | 0 |
| Jalsa items | 1 | 1 | 0 |
| Hajj-Umrah items | 17 | 17 | 0 |
| Zakat items | 1 | 1 | 0 |

Final `readPublishedDevotionalSnapshot()` validation resolved to release 244 and returned 462 entries, including 18 Ramadan entries; all five target IDs were absent. No new drafts or topic documents were targeted or written. Operation audit actor was recorded as `approved-production-recovery` (role `admin`) to identify this approved service recovery without attributing it to a human account. No code was committed, pushed or deployed.
