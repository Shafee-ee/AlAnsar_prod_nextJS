export function devotionalAdminSaveDestination({ created = false, published = false, succeeded = false, returnTo = null } = {}) {
  if (!succeeded) return null;
  if (published) {
    const params = new URLSearchParams();
    if (typeof returnTo === "string" && returnTo.startsWith("/admin/devotionals?")) {
      const returnParams = new URL(returnTo, "https://internal.invalid").searchParams;
      for (const key of ["categoryId", "topicId", "search"]) {
        const value = returnParams.get(key);
        if (value) params.set(key, value);
      }
    }
    params.set("status", "published");
    params.set("published", "1");
    return `/admin/devotionals?${params.toString()}`;
  }
  if (created) return "/admin/devotionals?status=draft&saved=1";
  return null;
}
