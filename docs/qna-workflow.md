# Q&A workflow

The workflow extends `qna_submissions`; it does not replace `qna_items`. Each submission keeps the exact submitted text in `question_original_exact` and the legacy `question_original` field. Corrected canonical question text and bilingual answer versions live on the submission until publication. Each publication creates a normal `qna_items` record with the established bilingual fields and a 768-value Vertex embedding; the new document ID remains the public Q&A ID.

## Account-based state transitions

| Question status | Allowed next action | Next question status | Answer status |
| --- | --- | --- | --- |
| `pending_review` | Admin approves | `approved` | — |
| `pending_review` | Admin rejects with reason | `rejected` | — |
| `approved` | Admin assigns or reassigns | `assigned` | — |
| `assigned` | Contributor saves draft | `assigned` | `draft` |
| `assigned` | Ustaad submits | `answer_submitted` | `submitted` |
| `assigned` | Assigned superadmin submits own answer | `published` after successful embedding | `published` |
| `answer_submitted` | Admin requests revision | `revision_requested` | `revision_requested` |
| `answer_submitted` | Admin rejects answer with reason | `rejected` | `rejected` |
| `answer_submitted` | Admin approves and publishes | `published` after successful embedding | `published` |
| `revision_requested` | Assigned contributor saves draft | `assigned` | `draft` |
| `revision_requested` | Assigned contributor resubmits | `answer_submitted` | `submitted` |
| answer-rejected `rejected` | Assigned contributor saves or resubmits | `assigned` / `answer_submitted` | `draft` / `submitted` |

Transitions are checked in `/api/workflow` after Firebase ID token verification. Direct client Firestore access to Q&A and notifications remains denied by the existing rules. Every mutation appends an entry under `qna_submissions/{id}/history`; notifications are stored in `notifications` and scoped to the recipient UID.

Question records preserve the submitted text in `question_original_exact`; moderation and answer work only change corrected fields. New submissions carry `workflowVersion: 2`. Authenticated submissions are linked to the verified UID; anonymous submissions have no UID and their name is not stored. An explicit `deliveryPreference` controls email delivery. Registered users receive in-app status notifications. Anonymous email notifications are sent only when email delivery is selected. Automatic phone/WhatsApp answer delivery is not integrated; anonymous phone-only submissions cannot currently receive automatic answer delivery.

Ustaads receive assigned question content without the submitter's email or phone fields. Admins and Superadmins can review contact details in the workflow API. Notification documents contain no contact fields, use stable event IDs to avoid duplicate event notifications, retain read history, and support individual and bulk read updates.

## Legacy workflow compatibility

Legacy submissions using `pending`, `answered_received`, `under_review`, and `ready_to_promote` remain available to the older admin page, email response webhook, and promotion route. Legacy status updates, email resend/translation writes, submission linking/deletion, and email-reply webhook writes now refuse account-based submissions. The webhook itself remains active for historical legacy submissions. Standalone Q&A publishing without a `submissionId` remains supported. Existing `qna_items` and their IDs are not migrated or rewritten by these guards.

New workflow submissions are protected by `workflowVersion: 2`; earlier account-workflow records are also recognized through their account status, assignee field, or paired `userId` and `answer_status` fields. This lets legacy actions continue for historical records without overwriting account workflow state.
