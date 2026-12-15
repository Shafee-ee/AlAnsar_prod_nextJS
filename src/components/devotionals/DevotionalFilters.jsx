const STATUS_OPTIONS = [
  ["", "All statuses"],
  ["draft", "Draft"],
  ["published", "Published"],
  ["unpublished", "Unpublished"],
  ["archived", "Archived"],
];

export default function DevotionalFilters({ categories, categoryId, status, search, onCategoryChange, onStatusChange, onSearchChange }) {
  return (
    <div className="grid gap-4 rounded-xl bg-white p-4 shadow-sm md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)]">
      <label className="text-sm font-medium text-gray-700">
        Category
        <select className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3" value={categoryId} onChange={(event) => onCategoryChange(event.target.value)}>
          <option value="">All categories</option>
          {categories.map((category) => <option key={category.id} value={category.id}>{category.labelEn} · {category.labelKn}</option>)}
        </select>
      </label>
      <label className="text-sm font-medium text-gray-700">
        Publication status
        <select className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3" value={status} onChange={(event) => onStatusChange(event.target.value)}>
          {STATUS_OPTIONS.map(([value, label]) => <option key={value || "all"} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="text-sm font-medium text-gray-700">
        Search English or Kannada heading
        <input className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3" type="search" value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Search the selected scope" />
      </label>
    </div>
  );
}
