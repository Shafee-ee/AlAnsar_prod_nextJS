# Quran source and attribution

The bundled Arabic text is the unmodified Tanzil Quran Text (Uthmani, Version 1.1).

- Source: Tanzil Project — https://tanzil.net/download/
- Updates: https://tanzil.net/updates/
- License: Creative Commons Attribution 3.0, verbatim copies only
- Tanzil license: https://tanzil.net/docs/Text_License
- Text SHA-256: `ac0724796cbbda0f4801470fbbd11d0f3c5802067bae0493466d0128b0c667af`
- Metadata JavaScript SHA-256: `9e9930c592aaa34b5c7a79ff4e99ffdc782263a266090bfe2c49e4ed4bac4ca4`
- Metadata XML SHA-256: `8867c1d88191472adec9db694b3cd9f135b1a2ef580574d32cf888dcb22c5c7a`

The complete Tanzil copyright and terms block is retained in
`source/tanzil-quran-uthmani-v1.1.txt` and the Tanzil metadata notices are
retained in both metadata source files. The generated `quran.json` is a
read-only navigation/search index whose displayed Arabic strings are copied
from the preserved source lines without normalization or rewriting.

Canonical 604-page Medina Mushaf pagination is taken from the `pages` table in
`source/tanzil-quran-data.xml` (Tanzil Quran Metadata v1.0). The offline page
start index in `src/lib/quranMushafPageStarts.js` is a direct ordered copy of
that table and is verified against it by `tests/quran-mushaf-pages.test.mjs`.
Page metadata copyright and CC BY 3.0 terms are retained in the XML and JS
metadata sources; using this navigation index does not change the Quran text.

The local Arabic font is Noto Naskh Arabic from the Noto Project, licensed
under the SIL Open Font License 1.1. Its license is retained in
`../fonts/NotoNaskhArabic-OFL.txt`.
