import { hijriDateLabel, hijriMonthLabel } from "@/lib/hijriDateLabel";

export const WEEKDAY_LABELS = {
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  kn: ["ಭಾನು", "ಸೋಮ", "ಮಂಗಳ", "ಬುಧ", "ಗುರು", "ಶುಕ್ರ", "ಶನಿ"],
};

const copy = {
  en: { unavailable: "Hijri date unavailable", historical: "Historical record", confirmed: "Confirmed month beginning", provisional: "Provisional date", estimated: "Estimated date", lengthProvisional: "Month length provisional", current: "Today" },
  kn: { unavailable: "ಹಿಜ್ರಿ ದಿನಾಂಕ ಲಭ್ಯವಿಲ್ಲ", historical: "ಹಿಂದಿನ ದಾಖಲೆ", confirmed: "ತಿಂಗಳ ಆರಂಭ ದೃಢೀಕರಿಸಲಾಗಿದೆ", provisional: "ತಾತ್ಕಾಲಿಕ ದಿನಾಂಕ", estimated: "ಅಂದಾಜು ದಿನಾಂಕ", lengthProvisional: "ತಿಂಗಳ ಅವಧಿ ತಾತ್ಕಾಲಿಕ", current: "ಇಂದು" },
};

function locale(language) { return language === "kn" ? "kn-IN" : "en-IN"; }

export function formatGregorianDate(date, language = "en", options = { dateStyle: "medium" }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return "—";
  return new Intl.DateTimeFormat(locale(language), { ...options, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

export function calendarTitle(data, mode, language = "en") {
  if (!data?.period) return "—";
  if (mode === "hijri") return hijriMonthLabel(data.period.hijriMonth, data.period.hijriYear, language);
  return new Intl.DateTimeFormat(locale(language), { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(data.period.gregorianYear, data.period.gregorianMonth - 1, 1)));
}

function statusKey(day) {
  if (!day?.hijri) return "unavailable";
  if (day.status?.provenance === "estimated") return "estimated";
  if (day.status?.temporalStatus === "historical") return "historical";
  if (day.status?.confirmation === "confirmed") return "confirmed";
  return "provisional";
}

export function calendarCellView(day, mode, language = "en") {
  if (!day) return null;
  const labels = copy[language] ?? copy.en;
  const dateParts = day.gregorianDate?.split("-") ?? [];
  const hijri = day.hijri;
  const status = statusKey(day);
  const primary = mode === "hijri" ? hijri?.day ?? "—" : Number(dateParts[2]) || "—";
  const secondary = mode === "hijri" ? formatGregorianDate(day.gregorianDate, language, { month: "short", day: "numeric" }) : hijri ? String(hijri.day) : labels.unavailable;
  const monthName = hijri ? hijriMonthLabel(hijri.month, hijri.year, language).replace(/\s+\d+$/, "") : labels.unavailable;
  const accessibleSecondary = hijri ? hijriDateLabel({ hijriDay: hijri.day, hijriMonth: hijri.month, hijriYear: hijri.year }, language) : secondary;
  const statusLabel = labels[status];
  const lengthLabel = day.month?.lengthStatus === "provisional" ? labels.lengthProvisional : null;
  return { primary: String(primary), secondary, monthName, status, statusLabel, lengthLabel, monthStartConfirmed: Boolean(hijri?.day === 1 && day.month?.startConfirmed), isToday: Boolean(day.isToday), highlighted: Boolean(day.isInSelectedHijriMonth), unavailable: !hijri, ariaLabel: [primary, accessibleSecondary, statusLabel, lengthLabel, day.isToday && labels.current].filter(Boolean).join(", ") };
}

export function calendarStatusItems(data, language = "en") {
  const labels = copy[language] ?? copy.en;
  const days = data?.days ?? [];
  const items = [...new Set(days.map(statusKey))].map((key) => ({ key, label: labels[key] }));
  if (days.some((day) => day.month?.lengthStatus === "provisional")) items.push({ key: "length-provisional", label: labels.lengthProvisional });
  return items;
}

export function statusCopy(language = "en") { return copy[language] ?? copy.en; }
