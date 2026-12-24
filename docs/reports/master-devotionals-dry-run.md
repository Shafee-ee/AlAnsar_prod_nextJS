# Master devotional dataset read-only dry-run report

Source: `AlAnsar_Master_Devotionals_v1.json` (schema `alansar-curation-v1`). This local report only reads the supplied file; it does not access Firebase, call Gemini, or write any records. The authenticated admin dry-run endpoint adds the current production registry/topic checks when an authorized admin explicitly requests that report. No cleanup/import action was invoked for this report.

## Dataset validation

- Validation: **passed**
- Regular entries: **321**; all have status `draft` and review status `unreviewed`.
- Bilingual topics: **24**; every topic has at least one of the 321 records.
- Category IDs match the existing 11 category IDs; only seven categories have records.
- Stable record IDs: 321; duplicate IDs: 0.
- Exact Arabic text duplicate groups: 0.
- Source references present: 317; missing: 4. Missing references remain blank and are not fabricated.
- Structured work candidates: **3**, held separate and excluded from regular-entry import.
- Dataset SHA-256: `dde0a6dbf0bd1075313b014c947e522c0c9c1e8f3fc856ebdc17c0edefe07fb8`.

### Entries by existing category

| Category ID | Draft entries |
| --- | ---: |
| adkar | 107 |
| dua | 89 |
| swalath | 5 |
| aurad | 0 |
| prayer | 96 |
| moulid | 0 |
| qasida-baith | 0 |
| rathib-mala | 0 |
| jalsa | 1 |
| hajj-umrah | 17 |
| ramadan | 6 |

### Bilingual topic mapping and entry counts

| Category ID | Topic ID | English | Kannada | Entries |
| --- | --- | --- | --- | ---: |
| adkar | daily-life | Daily life | ದೈನಂದಿನ ಜೀವನ | 31 |
| adkar | morning-evening | Morning & evening | ಬೆಳಿಗ್ಗೆ ಮತ್ತು ಸಂಜೆ | 21 |
| adkar | mosque | Mosque | ಮಸೀದಿ | 11 |
| adkar | nature | Nature & weather | ಪ್ರಕೃತಿ ಮತ್ತು ಹವಾಮಾನ | 9 |
| adkar | protection | Protection | ರಕ್ಷಣೆ | 15 |
| adkar | sleep | Sleep & waking | ನಿದ್ರೆ ಮತ್ತು ಎಚ್ಚರ | 12 |
| adkar | travel | Travelling | ಪ್ರಯಾಣ | 8 |
| dua | family | Family & children | ಕುಟುಂಬ ಮತ್ತು ಮಕ್ಕಳು | 19 |
| dua | forgiveness | Forgiveness | ಕ್ಷಮೆಯಾಚನೆ | 12 |
| dua | general | General supplications | ಸಾಮಾನ್ಯ ದುವಾಗಳು | 14 |
| dua | hardship | Hardship & relief | ಕಷ್ಟ ಮತ್ತು ಪರಿಹಾರ | 14 |
| dua | health | Health & illness | ಆರೋಗ್ಯ ಮತ್ತು ಅನಾರೋಗ್ಯ | 6 |
| dua | quranic | Quranic duas | ಕುರ್‌ಆನಿನ ದುವಾಗಳು | 24 |
| swalath | salawat | Salawat from Hadith | ಹದೀಸ್‌ನ ಸ್ವಲಾತ್ | 3 |
| swalath | traditional-salawat | Traditional Swalath | ಪಾರಂಪರಿಕ ಸ್ವಲಾತ್ | 2 |
| prayer | after-salah | After Salah | ನಮಾಝ್ ನಂತರ | 16 |
| prayer | during-salah | During Salah | ನಮಾಝ್‌ನಲ್ಲಿ | 41 |
| prayer | eid | Eid | ಈದ್ | 4 |
| prayer | funeral | Funeral & grave visitation | ಜನಾಝಾ ಮತ್ತು ಕಬರ್ ಭೇಟಿ | 21 |
| prayer | night-prayer | Witr, Qunoot & Tahajjud | ವಿತ್ರ್, ಕುನೂತ್ ಮತ್ತು ತಹಜ್ಜುದ್ | 8 |
| prayer | preparation | Wudu & Adhan | ವುದೂ ಮತ್ತು ಅಝಾನ್ | 6 |
| jalsa | gatherings | Gatherings & Nikah | ಸಭೆಗಳು ಮತ್ತು ನಿಕಾಹ್ | 1 |
| hajj-umrah | pilgrimage | Hajj & Umrah supplications | ಹಜ್ ಮತ್ತು ಉಮ್ರಾ ದುವಾಗಳು | 17 |
| ramadan | fasting | Fasting & Ramadan | ಉಪವಾಸ ಮತ್ತು ರಮಝಾನ್ | 6 |

## Import and cleanup safety

- Import uses the source English/Kannada headings, Arabic text and references directly; no Gemini/translation API is used. Every new entry is created as an editable unreviewed draft and import never publishes.
- Source registry IDs are stable hashes of `master-v1` plus `recordId`; registry hits, including deletion tombstones, are skipped. Batches are bounded and retryable.
- Topic records are created only after a related draft is safely stored. Release topic metadata is filtered against published entries, so draft-only topics cannot create empty public chips.
- The admin dry-run compares existing master registries, topic ID/label/category conflicts, and Open Azkar registry entries. Cleanup eligibility requires draft status, matching imported revision and fingerprint, and matching Open Azkar metadata. Modified, published, missing, deleted or unverifiable entries are reported and preserved.
- Cleanup requires an explicit superadmin action and a pre-deletion Firestore backup of every eligible entry, its revisions, registry record, related audit records and candidate unused topic documents. Cleanup requests are digest-bound and resumable.
- Production Open Azkar registry/topic/entry counts are **not measured by this local report**. They are available only through the read-only authenticated dry-run endpoint. Do not approve cleanup/import from this local dataset-only report.

## Pending approval and acceptance

- Review the authenticated production dry-run’s cleanup candidates, blocked records and topic conflicts before approving any production action.
- Confirm whether all reported eligible Open Azkar drafts and unused imported topics should be removed; backup is retained before deletion.
- Then explicitly approve the master dataset import dry-run. Import action remains a separate explicit request and does not publish records.
- Verify counts and duplicate prevention from the resulting report; inspect sample Arabic, bilingual headings, references, topic assignments and the three separated structured works.
