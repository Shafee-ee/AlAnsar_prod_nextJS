import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { nativePushAction, shouldRequestNativePushPermission } from "../src/app/app/features/notifications/nativePushPermission.js";

test("permission requests happen only for prompt states, including prompt-with-rationale", () => {
  assert.equal(shouldRequestNativePushPermission("prompt"), true);
  assert.equal(shouldRequestNativePushPermission("prompt-with-rationale"), true);
  assert.equal(shouldRequestNativePushPermission("granted"), false);
  assert.equal(shouldRequestNativePushPermission("denied"), false);
  assert.equal(shouldRequestNativePushPermission("unavailable"), false);
});

test("notification settings actions match native permission state and saved device preference", () => {
  assert.equal(nativePushAction("prompt", true), "allow");
  assert.equal(nativePushAction("prompt-with-rationale", false), "allow");
  assert.equal(nativePushAction("denied", true), "denied");
  assert.equal(nativePushAction("denied", true, true), "settings");
  assert.equal(nativePushAction("granted", true), "disable");
  assert.equal(nativePushAction("granted", false), "enable");
  assert.equal(nativePushAction("unavailable", false), "unavailable");
});

test("startup retains the existing prompt request and app resume refreshes status", async () => {
  const provider = await readFile(new URL("../src/app/app/features/notifications/NativePushProvider.jsx", import.meta.url), "utf8");
  const check = provider.slice(provider.indexOf("async function check()"), provider.indexOf("const onError"));
  assert.match(check, /PushNotifications\.checkPermissions\(\)/);
  assert.match(check, /status === "prompt" && stored\.enabled !== false/);
  assert.match(check, /PushNotifications\.requestPermissions\(\)/);
  assert.match(provider, /shouldRequestNativePushPermission\(status\)/);
  assert.match(provider, /isActive[\s\S]*?void check\(\)\.then/);
  assert.match(provider, /androidSettingsAvailable:[\s\S]*?Capacitor\.isPluginAvailable\("NotificationSettings"\)/);
});

test("mobile permission actions have English and Kannada copy and native Android settings bridge", async () => {
  const preferences = await readFile(new URL("../src/app/app/features/notifications/MobileNotificationPreferences.jsx", import.meta.url), "utf8");
  const nativePlugin = await readFile(new URL("../android/app/src/main/java/com/alansarweekly/app/NotificationSettingsPlugin.java", import.meta.url), "utf8");
  assert.match(preferences, /allow: "Allow notifications"/);
  assert.match(preferences, /allow: "ಅಧಿಸೂಚನೆಗಳಿಗೆ ಅನುಮತಿ ನೀಡಿ"/);
  assert.match(preferences, /nativePushAction\(push\.permission, push\.enabled, push\.androidSettingsAvailable\)/);
  assert.match(preferences, /action === "settings" \? push\.openSettings/);
  assert.match(preferences, /denied: "Notifications are blocked\.[\s\S]*?Apps → AlAnsar Weekly → Notifications/);
  assert.match(nativePlugin, /Settings\.ACTION_APPLICATION_DETAILS_SETTINGS/);
  assert.match(nativePlugin, /Uri\.fromParts\("package", getContext\(\)\.getPackageName\(\), null\)/);
});
