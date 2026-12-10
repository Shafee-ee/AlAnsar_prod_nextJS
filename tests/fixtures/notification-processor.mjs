export function reminderFixture(calendarId, now) {
  return {
    schemaVersion: 1, type: "hijri.sighting.reminder",
    subject: { kind: "hijri-month", id: `${calendarId}:1448-12` },
    audience: { roles: ["admin", "superadmin"], excludeUids: [] },
    actorUid: null, recordedAt: now, scheduledAt: now, expiresAt: now + 600_000,
    status: "pending", payload: { calendarId, hijriYear: 1448, hijriMonth: 12, trigger: "day-29-morning" },
  };
}
