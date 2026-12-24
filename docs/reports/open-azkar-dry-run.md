# Open Azkar dataset dry-run report

Generated locally from the pinned upstream files at commit `e88933583a2348c4d60e766de682a1d30193f785`. The dry run reads the checked-in source bundle only. It makes no Firebase writes and requests no Gemini translations.

| Source file | Shape and count | Audit notes |
| --- | ---: | --- |
| `1_athkar.json` | 133 Arabic group keys; 290 records | Stable IDs, Arabic text and positive repetition counts on all records. No item references are supplied. Original Arabic topic groupings are retained. |
| `2_quraan_ad3yah.json` | 35 records | Arabic and unique IDs; all 35 have a nonempty source reference. |
| `3_sunnah_ad3yah.json` | 55 records | Arabic and unique IDs; all 55 lack a nonempty source reference. |
| `4_ruqiya.json` | 12 records | Arabic and unique IDs; 5 have references and 7 do not. |
| `6_allah_names.json` | 82 records | Arabic/name content and unique IDs. Excluded from this import until a scholar confirms category and content treatment. |

The first four files contain 392 import candidates. All 392 have nonempty Arabic text and unique source identifiers. 352 lack a source reference. Repetition count is absent on 102 records (the Quranic duas, Sunnah duas and ruqyah files do not expose the same `counter` field as adhkar). The 290 adhkar records retain their source repetition counts unchanged. The source grouping total is 136: the 133 adhkar groups plus the three explicit supplication/ruqyah groupings.

## Licensing and reliability

The upstream repository is public and its checked-in `LICENSE` declares CC0 1.0. The GitHub repository metadata reports an unclassified `other` license (`NOASSERTION`), so this report records the repository's CC0 declaration while retaining the metadata discrepancy for review. Individual source/reference material may have separate rights or attribution requirements. No records are published automatically. Scholar review is required for missing references and uncertain source classifications.

Sources: [repository](https://github.com/ModatherAli/open-azkar), [pinned adhkar JSON](https://github.com/ModatherAli/open-azkar/blob/e88933583a2348c4d60e766de682a1d30193f785/json/1_athkar.json), [pinned repository license](https://github.com/ModatherAli/open-azkar/blob/e88933583a2348c4d60e766de682a1d30193f785/LICENSE).

## Import behaviour

The authenticated website import processes at most ten records per request. It uses the existing Gemini model to create English and Kannada topic labels and entry headings, then saves both languages permanently with Firebase topic documents and draft revisions. Arabic source text and available references are passed through unchanged. Existing source-record registry documents make retries idempotent; re-import skips existing records and never replaces corrected titles/topic labels or recreates a missing/deleted entry. Imported rows remain drafts with source metadata, repetition counts, source grouping, and scholar-review flags.

The report endpoint is read-only. Importing is a separate explicit action in the collapsed advanced dataset section. No production import was run for this report.
