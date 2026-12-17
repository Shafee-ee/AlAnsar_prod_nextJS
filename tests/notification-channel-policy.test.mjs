import assert from "node:assert/strict";
import test from "node:test";
import { resolveNotificationChannels } from "../src/lib/notificationProcessor.js";

test("mixed channels retain in-app delivery when FCM is suppressed", () => {
  const result = resolveNotificationChannels(["in-app", "fcm"], ["in-app"], ["fcm"]);
  assert.deepEqual(result, { channels: ["in-app"], unsupportedChannels: [], disallowedChannels: [] });
});

test("mixed channels retain both deliveries when FCM is enabled", () => {
  const result = resolveNotificationChannels(["in-app", "fcm"], ["in-app", "fcm"]);
  assert.deepEqual(result, { channels: ["in-app", "fcm"], unsupportedChannels: [], disallowedChannels: [] });
});

test("suppression does not authorize unknown or unrelated channels", () => {
  const result = resolveNotificationChannels(["in-app", "fcm", "email", "unknown"], ["in-app"], ["fcm"]);
  assert.deepEqual(result, {
    channels: ["in-app"],
    unsupportedChannels: ["unknown"],
    disallowedChannels: ["email", "unknown"],
  });
});
