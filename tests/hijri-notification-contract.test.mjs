import assert from "node:assert/strict";
import { test } from "node:test";
import { hijriPublicAnnouncementEvent } from "../src/lib/hijriNotificationEvents.js";
import { notificationAudience } from "../src/lib/notificationRecipients.js";
import { notificationDeliveryAllowed } from "../src/lib/notificationPreferences.js";
import { notificationMessage } from "../src/lib/notificationMessage.js";

const calendar = { id: "authority-coastal", revision: 7, timeZone: "Asia/Kolkata" };
const current = { month: { id: "authority-coastal:1448-09" }, hijriYear: 1448, civilDate: "2024-03-11" };

test("public moon announcements are authoritative, scoped and safe", () => {
  const event = hijriPublicAnnouncementEvent(calendar, current, 1000, 1000, "admin-confirming");
  assert.deepEqual(notificationAudience(event), { kind: "public-calendar", calendarId: calendar.id });
  assert.equal(notificationMessage(event).destination, "/app/calendar");
  assert.ok(notificationMessage(event).content.en.body);
  assert.ok(notificationMessage(event).content.kn.body);
  assert.deepEqual(event.channels, ["fcm", "in-app"]);
  assert.doesNotMatch(JSON.stringify(event), /estimated|question|answer|internal|https?:/i);
  assert.equal(notificationAudience({ ...event, payload: { ...event.payload, calendarId: "other-authority" } }), null);
});

test("public preferences allow anonymous devices and honor an opted-out account", () => {
  assert.equal(notificationDeliveryAllowed(null, "hijri.sighting.announcement"), true);
  assert.equal(notificationDeliveryAllowed({ role: "user", notificationPreferences: { moonSightings: false } }, "hijri.sighting.announcement"), false);
  assert.equal(notificationDeliveryAllowed({ role: "user", notificationPreferences: { moonSightings: true } }, "hijri.sighting.announcement"), true);
});
