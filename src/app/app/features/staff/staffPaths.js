import { USTAAD_QUEUES } from "../../../../lib/qnaWorkflow.js";

export const staffPaths = {
  home: "/app/staff",
  moon: "/app/staff/moon-sighting",
  qa: "/app/staff/qa",
  assignments: "/app/staff/assignments",
  accounts: "/app/staff/accounts",
};

export function isStaffPath(path) {
  return Object.values(staffPaths).includes(path) || /^\/app\/staff\/(?:qa|assignments)\/(?:[A-Za-z0-9._~-]|%[\dA-Fa-f]{2})+$/.test(path)
    && !/%(?:2f|5c|00|25)/i.test(path);
}

export function assignmentFilters(params) {
  const bucket = params.get("bucket");
  const page = Number(params.get("page"));
  return {
    bucket: USTAAD_QUEUES.includes(bucket) ? bucket : "",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

export function assignmentHref({ bucket, page = 1 } = {}, id) {
  const params = new URLSearchParams();
  if (USTAAD_QUEUES.includes(bucket)) params.set("bucket", bucket);
  if (page > 1) params.set("page", page);
  const path = id ? `${staffPaths.assignments}/${encodeURIComponent(id)}` : staffPaths.assignments;
  return params.size ? `${path}?${params}` : path;
}
