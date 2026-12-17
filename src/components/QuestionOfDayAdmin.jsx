"use client";

import { useEffect, useState } from "react";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { useAuth } from "@/components/AuthProvider";

export default function QuestionOfDayAdmin() {
  const { user } = useAuth();
  const [date, setDate] = useState(() =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
      new Date(),
    ),
  );
  const [search, setSearch] = useState("");
  const [data, setData] = useState(null);
  const [selectedId, setSelectedId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setError("");
    try {
      const query = new URLSearchParams({ date, pageSize: "25" });
      if (search.trim()) query.set("search", search.trim());
      const response = await authenticatedFetch(
        `/api/admin/question-of-day?${query}`,
        {},
        user,
      );
      if (!response.ok)
        throw new Error("Unable to load Question of the Day controls.");
      const result = await response.json();
      setData(result);
      setSelectedId(result.current?.id || "");
    } catch (reason) {
      setError(reason.message);
    }
  }

  useEffect(() => {
    if (user) void load();
  }, [user, date]);

  async function save(mode) {
    setMessage("");
    setError("");
    try {
      const response = await authenticatedFetch(
        "/api/admin/question-of-day",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ date, mode, qnaId: selectedId }),
        },
        user,
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          result.error || "Unable to update Question of the Day.",
        );
      setMessage(
        mode === "manual"
          ? "Question of the Day selection saved."
          : "Automatic selection restored.",
      );
      await load();
    } catch (reason) {
      setError(reason.message);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-xl font-bold text-[#1D3F9A]">Question of the Day</h2>
      <p className="mt-1 text-sm text-slate-600">
        Selections use the Asia/Kolkata calendar date and published Q&A only.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Date
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3"
          />
        </label>
        <label className="text-sm font-semibold">
          Find published Q&A
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && load()}
            className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3"
          />
        </label>
      </div>
      {data?.current && (
        <p className="mt-4 rounded-lg bg-blue-50 p-3 text-sm">
          Current: {data.current.questionEn || data.current.questionKn} ·{" "}
          {data.current.mode}
        </p>
      )}
      <select
        value={selectedId}
        onChange={(event) => setSelectedId(event.target.value)}
        className="mt-4 block min-h-11 w-full rounded-lg border border-slate-300 px-3"
        aria-label="Published Q&A selection"
      >
        <option value="">Choose a published Q&A</option>
        {data?.candidates?.map((candidate) => (
          <option key={candidate.id} value={candidate.id}>
            {candidate.questionEn || candidate.questionKn}
          </option>
        ))}
      </select>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => save("manual")}
          disabled={!selectedId}
          className="rounded-lg bg-[#1D3F9A] px-4 py-2 font-semibold text-white disabled:opacity-50"
        >
          Set selection
        </button>
        <button
          type="button"
          onClick={() => save("automatic")}
          className="rounded-lg border border-slate-400 px-4 py-2 font-semibold"
        >
          Return to automatic
        </button>
      </div>
      {message && (
        <p role="status" className="mt-3 text-sm text-green-700">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
