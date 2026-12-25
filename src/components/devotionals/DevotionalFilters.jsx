export default function DevotionalFilters({ categories, topics = [], categoryId, topicId = "", search, onCategoryChange, onTopicChange, onSearchChange }) {
  return (
    <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(16rem,1.35fr)]">
      <label className="text-sm font-medium text-gray-700">
        Category
        <select className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3" value={categoryId} onChange={(event) => onCategoryChange(event.target.value)}>
          <option value="">All categories</option>
          {categories.map((category) => <option key={category.id} value={category.id}>{category.labelEn} · {category.labelKn}</option>)}
        </select>
      </label>
      <label className="text-sm font-medium text-gray-700">
        Topic
        <select className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3" value={topicId} onChange={(event) => onTopicChange(event.target.value)}>
          <option value="">All topics</option>
          {topics.map((topic) => <option key={topic.topicId} value={topic.topicId}>{topic.labelEn} · {topic.labelKn}</option>)}
        </select>
      </label>
      <label className="text-sm font-medium text-gray-700">
        Search
        <input className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3" type="search" value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Search English or Kannada headings" />
      </label>
    </div>
  );
}
