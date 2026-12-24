export const ROLE = Object.freeze({
  USER: "user",
  USTAAD: "ustaad",
  ADMIN: "admin",
  SUPERADMIN: "superadmin",
});

export const SUPPORTED_ROLES = Object.freeze(Object.values(ROLE));

export function isAdminRole(role) {
  return role === ROLE.ADMIN || role === ROLE.SUPERADMIN;
}

export function isDevotionalEditorRole(role) {
  return role === ROLE.USTAAD || isAdminRole(role);
}
