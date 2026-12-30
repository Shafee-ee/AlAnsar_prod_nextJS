export function shouldRequestNativePushPermission(permission) {
  return permission === "prompt" || permission === "prompt-with-rationale";
}

export function nativePushAction(permission, enabled, canOpenSettings = false) {
  if (permission === "unavailable") return "unavailable";
  if (permission === "denied") return canOpenSettings ? "settings" : "denied";
  if (permission === "granted") return enabled ? "disable" : "enable";
  return "allow";
}
