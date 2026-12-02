# AlAnsarWeekly remaining work

## Phase 1 · Hijri calendar management

### Confirmed requirements

- Advance daily and roll over automatically across all 12 Hijri months. A local authority's confirmed sighting on day 29 ends the month at the configured boundary. Otherwise the month completes day 30.
- Admins and superadmins can confirm a sighting. The normal workflow needs at most one confirmation per authority per month.
- The website and mobile app share one authoritative calendar. Cities may share a calendar when they follow the same authority. Preserve the approved homepage design.
- Future administrator notifications cover the day-28 reminder, the day-29 confirmation request, and successful confirmation.

### Progress

- Repository investigation complete. The mobile homepage currently uses sample dates, and the web calendar displays published artwork. The archive has a 31-day gap and is unsuitable as authoritative history.
- Stage 1.2 complete. The core resolver and fixture tests cover civil-date progression, configurable boundaries, regional isolation, sighting validation, provenance and reminder keys. The resolver has no persistence or delivery side effects.
- Later stages will verify and seed the launch anchor, add authenticated confirmation and correction workflows, connect web and mobile reads, and integrate with shared notifications. Notification delivery and scheduling are outside Stage 1.2.

### Proposed data schema

| Firestore path | Data |
| --- | --- |
| `hijri_calendars/{calendarId}` | Authority ID/name, IANA timezone, rollover policy, verified anchor with numeric Hijri year and month and Gregorian day-1 civil date, verification provenance, and revision. For a supplied rollover policy, include a reference to the approved boundary source. |
| `hijri_calendars/{calendarId}/sightings/{hijriYear-MM}` | One active confirmation per month. Store the numeric Hijri year and month, the civil date on which Hijri day 29 begins, confirmation timestamp, confirming administrator, and authority/reference. The adapter supplies the parent calendar ID and converts Firestore timestamps to epoch milliseconds for the resolver. An absent confirmation lets day 30 run. |
| `hijri_calendars/{calendarId}/history/{eventId}` | Append-only audit entries for confirmations, corrections, and calendar policy or anchor revisions, including actor, timestamp, reason, and old/new values. Write active state and history transactionally in the future admin API. |
| `hijri_city_calendars/{cityId}` | Stable city-to-calendar ID mapping. Multiple cities can point to one authority record. |

Keep these records separate from `calendar_issues` and Namaz timetables. Use fixture anchors until the authority verifies launch data. Store a revised anchor or policy with its audit history before applying corrections to production.

### Resolver behavior

A civil date names the local date on which that day's rollover starts. For evening rollover, an authority's daylight date label may need conversion to the prior evening's civil date. The engine computes day offsets using Gregorian date labels in the chosen timezone and skips elapsed months from the anchor. It needs no daily writes, scheduled jobs, or external Hijri calendar API. Its output includes the next rollover instant, the date's status, and the month-start source. Verified or sighting-based day 1 is confirmed. Later dates and automatic starts are derived.

Fixed local times use the earlier instance of a repeated clock time and shift a skipped clock time forward by the DST gap. A supplied policy receives a synchronous, trusted date-to-boundary function for variable times such as sunset. Missing or invalid boundaries raise an error. Whole skipped civil dates from historical timezone changes are outside the supported policy. The normal confirmation window runs from the start of Hijri day 29 through its ending boundary, inclusive. Late decisions require a future correction workflow.

The stable month ID is `calendarId:hijriYear-MM`. Reminder keys append `:day-28`, `:day-29`, or `:confirmed`. The resolver returns reminder dates and due flags for the current month plus confirmation timing when available. A confirmed new month carries the prior month's confirmation key so a confirmation at the boundary retains its identity. A future notification workflow should use these keys to deduplicate delivery and use the committed confirmation event to notify other administrators.

### Outstanding client clarifications

- Verify the production anchor with each authority. Confirm whether its Gregorian date describes the opening evening or the following daylight date.
- Confirm the authority mappings for Mangaluru, Bengaluru, Delhi, and Dubai and the timezone and rollover policy for each. For sunset, confirm the reference location and boundary source.
- Agree how to handle announcements that arrive after the configured boundary, who may correct an effective decision, and whether corrections also notify administrators.
