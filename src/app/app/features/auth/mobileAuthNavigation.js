import { isStaffPath } from "../staff/staffPaths.js";

export const mobileAccountPaths = Object.freeze({
  profile: "/app/profile", submitted: "/app/submitted", saved: "/app/saved",
  security: "/app/account-security", deleteAccount: "/app/delete-account",
  notifications: "/app/notifications", notificationPreferences: "/app/notification-preferences",
  devotionalManagement: "/app/devotionals/manage",
});
export const mobileProfilePath = mobileAccountPaths.profile;

const accountPaths = new Set(Object.values(mobileAccountPaths));

const base = "https://mobile.invalid";
const publicPaths = new Set([
  "/app", "/app/articles", "/app/calendar", "/app/digipaper", "/app/qibla", "/app/qna", "/app/qna/submit",
]);


export function mobileReturnTo(value) {
  if (typeof value !== "string" || value.length > 2048 || !value.startsWith("/app")
    || /[\\\s\u0000-\u001f\u007f]/.test(value)) return mobileProfilePath;

  const url = new URL(value, base);
  if (url.origin !== base || url.pathname !== value.split(/[?#]/, 1)[0]) return mobileProfilePath;
  if (url.pathname === mobileProfilePath) {
    const section = url.searchParams.get("section");
    return section === "submitted" || section === "saved" ? mobileAccountPaths[section] : mobileProfilePath;
  }

  if (isStaffPath(url.pathname)) return url.pathname + url.search;

  if (url.pathname === mobileAccountPaths.notifications && url.searchParams.get("filter") === "unread") {
    return url.pathname + "?filter=unread";
  }
  if (accountPaths.has(url.pathname)) return url.pathname;

  const isReader = /^\/app\/(articles|digipaper|submitted)\/(?:[A-Za-z0-9._~-]|%[\dA-Fa-f]{2})+$/.test(url.pathname)
    && !/%(?:2f|5c|00|25)/i.test(url.pathname);
  return publicPaths.has(url.pathname) || isReader
    ? url.pathname + url.search + url.hash
    : mobileProfilePath;
}

export function mobileAuthHref(mode, destination) {
  return `/app/${mode}?${new URLSearchParams({ returnTo: mobileReturnTo(destination) })}`;
}
