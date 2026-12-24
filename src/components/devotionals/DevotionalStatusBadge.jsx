const STATUS_LABELS = Object.freeze({
  draft: "Draft",
  current: "Published",
  unapproved_changes: "Published · changes pending",
  approved_awaiting_release: "Publication pending",
  removal_pending: "Removal pending",
  unpublished: "Draft",
  archived: "Archived",
});

const STATUS_STYLES = Object.freeze({
  draft: "bg-slate-100 text-slate-700",
  current: "bg-green-100 text-green-800",
  unapproved_changes: "bg-amber-100 text-amber-900",
  approved_awaiting_release: "bg-blue-100 text-blue-800",
  removal_pending: "bg-amber-100 text-amber-900",
  unpublished: "bg-orange-100 text-orange-900",
  archived: "bg-gray-200 text-gray-700",
});

export default function DevotionalStatusBadge({ state }) {
  const label = STATUS_LABELS[state] || "Status unavailable";
  const style = STATUS_STYLES[state] || "bg-gray-100 text-gray-700";

  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{label}</span>;
}
