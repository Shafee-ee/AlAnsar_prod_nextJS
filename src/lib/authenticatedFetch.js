import { auth } from "./firebaseClient.js";

export const SESSION_CHECK_EVENT = "alansar:session-check";
export const SESSION_ERROR_CODES = new Set([
  "auth/user-disabled", "auth/user-token-expired", "auth/invalid-user-token", "auth/user-not-found",
]);

export async function authenticatedFetch(path, options = {}, user = auth.currentUser) {
  if (!user || auth.currentUser !== user) throw new Error("Sign in to continue.");

  const headers = new Headers(options.headers);
  try {
    headers.set("Authorization", `Bearer ${await user.getIdToken()}`);
    if (auth.currentUser !== user) throw new Error("Sign in to continue.");
    const response = await fetch(path, { ...options, headers, cache: "no-store" });
    if (auth.currentUser === user && (response.status === 401 || response.status === 403)) {
      window.dispatchEvent(new CustomEvent(SESSION_CHECK_EVENT, { detail: user }));
    }
    return response;
  } catch (error) {
    if (SESSION_ERROR_CODES.has(error.code) && auth.currentUser === user) {
      window.dispatchEvent(new CustomEvent(SESSION_CHECK_EVENT, { detail: user }));
    }
    throw error;
  }
}
