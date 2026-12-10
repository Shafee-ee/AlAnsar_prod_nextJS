const key = "alansar-mobile-session";

export function hadMobileSession() {
  try {
    return sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function rememberMobileSession(active) {
  try {
    if (active) sessionStorage.setItem(key, "1");
    else sessionStorage.removeItem(key);
  } catch {
    // A browser that blocks storage can still use the Firebase session.
  }
}
