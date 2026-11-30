"use client";

import { useState } from "react";
import CalendarManage from "@/components/CalendarManage";
import NamazTimetableAdmin from "@/components/NamazTimetableAdmin";
import CalendarUpload from "@/components/CalendarUpload";

function HijriCalendar() {
  const [activeTab, setActiveTab] = useState("upload");

  return (
    <div>
      <div className="flex border-b border-gray-300 mb-6">
        <button
          type="button"
          onClick={() => setActiveTab("upload")}
          className={`px-5 py-3 font-medium ${
            activeTab === "upload"
              ? "text-blue-700 border-b-2 border-blue-700"
              : "text-gray-600 hover:text-gray-900"
          }`}
        >
          Upload Calendar
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("manage")}
          className={`px-5 py-3 font-medium ${
            activeTab === "manage"
              ? "text-blue-700 border-b-2 border-blue-700"
              : "text-gray-600 hover:text-gray-900"
          }`}
        >
          Manage Calendar
        </button>
      </div>

      {activeTab === "upload" && <CalendarUpload />}

      {activeTab === "manage" && <CalendarManage />}
    </div>
  );
}

export default function CalendarPage() {
  const [activeTab, setActiveTab] = useState("hijri");
  return (
    <div className="min-w-0">
      <div className="mb-6 flex border-b border-gray-300" aria-label="Calendar sections">
        {[["hijri", "Hijri Calendar"], ["namaz", "Namaz Timetables"]].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={id === activeTab} onClick={() => setActiveTab(id)}
            className={`px-5 py-3 font-medium ${id === activeTab ? "border-b-2 border-blue-700 text-blue-700" : "text-gray-600"}`}>
            {label}
          </button>
        ))}
      </div>
      {activeTab === "hijri" ? <HijriCalendar /> : <NamazTimetableAdmin />}
    </div>
  );
}
