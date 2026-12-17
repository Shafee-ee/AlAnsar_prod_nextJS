# SC-002 devotional administration

Use `/admin/devotionals`. The workflow is draft-first: saving or importing never makes content public.

1. **Add** — Choose **Add entry**, select one of the eleven categories, enter English and Kannada headings, paste the Arabic text exactly, set a positive display order, optionally add a source reference, then choose **Save draft**.
2. **Edit** — Use the English heading in the list. Save changes as a new revision. If another administrator changed the entry, reload the current revision before saving.
3. **Import** — Choose **Bulk upload**, download the official workbook template, complete the six required columns, then choose **Validate and preview**. Correct invalid rows, leave blocked exact duplicates unchecked, and explicitly acknowledge any intentional potential duplicate before choosing **Confirm import as drafts**.
4. **Review** — Filter by category/status or search English/Kannada headings. Open an entry, review the Arabic preview and revision history, then choose **Approve for publication** only after the saved revision is final.
5. **Publish** — In **Library publication**, choose **Publish library update** and confirm. This creates one validated release for the whole library. Approved entries become public only after activation; synchronization then picks up the new release.
6. **Corrections** — Edit the published entry and save the correction. Approve the corrected revision, then publish a new library update. Existing readers keep their last valid release until synchronization succeeds. Unpublish, archive and restore are confirmed separately.
7. **Recovery** — **Advanced release history and recovery** contains resume/retry, rollback and rebase operations. Use rollback only when authorized; it requires a reason and is restricted to Superadmins. Do not use recovery controls for ordinary corrections.
8. **Comments** — **Editorial comment moderation** on the Devotionals administration page lists visible comments from Q&A, Articles and DigiPaper. Remove only comments that violate moderation policy. Quran and devotional readers do not expose comments.

No production release should be activated without the normal approval. Keep the Scheduler and native push settings unchanged during SC-002 work.
