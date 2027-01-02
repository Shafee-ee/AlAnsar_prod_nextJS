# AlAnsar Quran reader integration

Work in the existing AlAnsar repository on the current branch. Read project guidance, the Quran audit and the current handover. Inspect git status and preserve existing work. Record the scope in docs/REMAINING_WORK.md before editing code. Implement locally and stop at manual review.

## Scope

Use the attached AlAnsar-MushafKit.zip. Extract it outside tracked source first. Review the two pictures in review/. They show design intent only. The sample page uses manually arranged Arabic and sample line breaks. Never transcribe it, ship the review images, or use an image as the Quran page. Use the six supplied components and CSS in components/ as the artwork source. The svg/ folder holds standalone masters. The components already contain the vectors. Do not render the masters a second time, fetch assets remotely, or redesign the ornamentation.

Trace /app/quran/read and QuranMushafReader.jsx first. Apply the presentation only here. Leave the original /app/quran reader, landing page and devotional readers unchanged. Do not bring back the continuous reader or triangle. No new dependencies, backend or dataset changes.

## Layout

1. Place the components in a dedicated local folder alongside the Mushaf reader. Import Palette.css once, scoped to this reader. Map its five variables to the actual theme selectors. Use existing theme preferences. Provide sepia styling without adding new settings. Preserve the app's Quran font and user size controls. Adapt CSS sizing and selectors as needed, keeping the artwork intact.
2. Inside the existing scroll area wrap one canonical page in MushafBorder. Supply medallion={<PageMedallion page={pageNumber} />} with the one-based Medina number. Keep the frame at least as tall as the available reading area and let it grow with content. Avoid double padding. Keep the separate Previous/Next controls reachable above native safe areas. Preserve the existing accessible page status and go-to control. Avoid duplicate announcements. Decorative layers must not intercept touch or selection.
3. Place QuranPageHeader once per page with surahLabel and juzLabel from the first Ayah on that page. Use complete Arabic labels, Surah on the left and Juz on the right. Preserve additional context for multi-Surah or multi-Juz pages. Check long names and Arabic numeral ordering. No duplicate generic header.
4. Use SurahFrame with name={fullArabicSurahLabel} at each actual Surah start only, including mid-page starts. Wrap the existing separate opening text in BismillahOrnament only where quranSurahOpening already provides it. Al-Fatihah retains its numbered first Ayah, with no added opening. At-Tawbah has no opening Bismillah. Preserve all in-verse text.
5. Replace the visual Ayah ending only with AyahRosette number={ayahNumber}, using the local Surah verse number. Preserve the existing interactive wrapper, stable ID, accessible localized name, focus, bookmarks, audio and highlight handlers. No nested buttons. Keep the ending with its final word using presentation markup, without changing source text, Arabic joining, copy/share output or search. Avoid duplicate numerals. Keep the paragraph inline RTL and justified except its final line. Never insert forced line breaks or elongation characters to imitate the mockup. Ensure diacritics and numbers remain readable. Shrink ornaments first if space is tight.
6. Preserve all 604 page boundaries, 6,236 Ayahs, 114 Surahs, Juz starts, RTL horizontal swipe and vertical overflow, deep links, resume via existing Ayah IDs, saved preferences, offline assets and Tanzil attribution. Do not reset local state.

## Verify and report

Run the existing Quran suites, add focused behavioral coverage for the new ending and heading conditions, run npm run build and git diff --check. Inspect page 1, page 2, page 299, page 604, At-Tawbah 9:1, Al-Baqarah 2:286 and Al-Mulk 67:1. Confirm a deep link is consumed once, page edges do not wrap, and returning restores position. Check short and long pages, multi-Surah openings, no orphan rosettes, large fonts, light and dark at 320/360/390px and sepia where available. Check that the inline SVG sizes survive app CSS. Confirm that returning to the previous reader is unaffected.

Use the existing local preview workflow. Give the actual port and working review links. Report what ran, what could not be verified, changed files and remaining phone checks. Update handover and backlog with local status only. No emulator, APK, branch, commit, push, deployment, migration or production writes. Stop for Shafee's phone review.
