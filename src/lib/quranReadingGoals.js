export const QURAN_GOAL_PAGE_COUNT = 604;
export const QURAN_GOAL_STORAGE_FIELD = "quranJourney";

export function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function validDateKey(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function addLocalDays(dateKey, days) {
  if (!validDateKey(dateKey) || !Number.isInteger(days)) return null;
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(year, month - 1, day + days, 12);
  return localDateKey(date);
}

export function inclusiveGoalDays(startDate, endDate) {
  if (!validDateKey(startDate) || !validDateKey(endDate) || endDate < startDate) return 0;
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  return Math.floor((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000) + 1;
}

export function createQuranJourney() {
  return { version: 1, activeGoal: null, completedPages: {}, completionHistory: [], recentCompletionId: null };
}

function validPageRecords(records) {
  if (!records || typeof records !== "object" || Array.isArray(records)) return {};
  return Object.fromEntries(Object.entries(records).filter(([key, value]) => {
    const pageNumber = Number(key);
    return Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= QURAN_GOAL_PAGE_COUNT
      && value?.pageNumber === pageNumber && validDateKey(value.completedOn);
  }));
}

function validGoal(goal) {
  if (!goal || typeof goal !== "object" || typeof goal.id !== "string" || typeof goal.kind !== "string"
    || !validDateKey(goal.startedOn) || !validDateKey(goal.dueDate)) return null;
  const planDays = inclusiveGoalDays(goal.startedOn, goal.dueDate);
  if (planDays < 1 || planDays > 3660) return null;
  const pagesPerDay = goal.kind === "own-pace" ? Number(goal.pagesPerDay) : null;
  if (goal.kind === "own-pace" && (!Number.isInteger(pagesPerDay) || pagesPerDay < 1 || pagesPerDay > 604)) return null;
  return { id: goal.id, kind: goal.kind, startedOn: goal.startedOn, dueDate: goal.dueDate, planDays, ...(pagesPerDay ? { pagesPerDay } : {}) };
}

export function normalizeQuranJourney(value) {
  const empty = createQuranJourney();
  if (!value || value.version !== 1) return empty;
  const history = Array.isArray(value.completionHistory) ? value.completionHistory.filter((item) => item
    && typeof item.id === "string" && validDateKey(item.startedOn) && validDateKey(item.completedOn)
    && item.pageCount === QURAN_GOAL_PAGE_COUNT).map((item) => ({
      id: item.id, kind: String(item.kind || "own-pace"), startedOn: item.startedOn, dueDate: validDateKey(item.dueDate) ? item.dueDate : item.completedOn,
      completedOn: item.completedOn, pageCount: QURAN_GOAL_PAGE_COUNT,
      goal: validGoal(item.goal) || null, completedPages: validPageRecords(item.completedPages),
    })) : [];
  return {
    version: 1,
    activeGoal: validGoal(value.activeGoal),
    completedPages: validPageRecords(value.completedPages),
    completionHistory: history,
    recentCompletionId: history.some((item) => item.id === value.recentCompletionId) ? value.recentCompletionId : null,
  };
}

function makeGoalId(kind, startDate) {
  return `quran-${kind}-${startDate}-${globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2, 10)}`;
}

export function createGoalPreview({ kind, startDate, dueDate, planDays, pagesPerDay, id }) {
  if (!validDateKey(startDate) || !["ramadan", "15-days", "30-days", "60-days", "90-days", "own-pace"].includes(kind)) return null;
  const ownPace = kind === "own-pace";
  let finalDate = dueDate;
  if (!ownPace && !finalDate && Number.isInteger(planDays)) finalDate = addLocalDays(startDate, planDays - 1);
  const days = ownPace ? 0 : inclusiveGoalDays(startDate, finalDate);
  if ((!ownPace && days < 1) || (kind === "ramadan" && ![29, 30].includes(days))
    || (kind !== "ramadan" && kind !== "own-pace" && ![15, 30, 60, 90].includes(days))) return null;
  const daily = ownPace ? Number(pagesPerDay) : Math.ceil(QURAN_GOAL_PAGE_COUNT / days);
  if (!Number.isInteger(daily) || daily < 1 || daily > QURAN_GOAL_PAGE_COUNT) return null;
  return {
    id: id || makeGoalId(kind, startDate), kind, startedOn: startDate,
    dueDate: ownPace ? startDate : finalDate, planDays: ownPace ? 0 : days,
    ...(ownPace ? { pagesPerDay: daily } : {}),
    initialDailyTarget: daily,
  };
}

export function startQuranGoal(journey, goalPreview) {
  const current = normalizeQuranJourney(journey);
  const goal = validGoal(goalPreview);
  if (!goal) return current;
  return { ...current, activeGoal: goal, completedPages: {}, recentCompletionId: null };
}

export function adjustQuranGoal(journey, { dueDate, pagesPerDay } = {}) {
  const current = normalizeQuranJourney(journey);
  if (!current.activeGoal) return current;
  if (current.activeGoal.kind === "own-pace") {
    if (!Number.isInteger(pagesPerDay) || pagesPerDay < 1 || pagesPerDay > 604) return current;
    return { ...current, activeGoal: { ...current.activeGoal, pagesPerDay } };
  }
  const planDays = inclusiveGoalDays(current.activeGoal.startedOn, dueDate);
  if (planDays < 1 || !validDateKey(dueDate)) return current;
  return { ...current, activeGoal: { ...current.activeGoal, dueDate, planDays } };
}

export function countCompletedGoalPages(journey) {
  return Object.keys(normalizeQuranJourney(journey).completedPages).length;
}

export function dailyGoalProgress(journey, today = localDateKey()) {
  const current = normalizeQuranJourney(journey);
  const goal = current.activeGoal;
  if (!goal) return { target: 0, completed: 0, remaining: 0, daysLeft: 0, overdue: false };
  const completed = Object.values(current.completedPages).filter((page) => page.completedOn === today).length;
  const remaining = Math.max(0, QURAN_GOAL_PAGE_COUNT - Object.keys(current.completedPages).length);
  if (goal.kind === "own-pace") return { target: Math.min(remaining, goal.pagesPerDay), completed, remaining, daysLeft: null, overdue: false };
  const daysLeft = inclusiveGoalDays(today, goal.dueDate);
  const overdue = daysLeft <= 0 && today > goal.dueDate;
  const target = remaining === 0 ? 0 : overdue ? remaining : Math.ceil(remaining / Math.max(1, daysLeft));
  return { target, completed, remaining, daysLeft: Math.max(0, daysLeft), overdue };
}

export function continueGoalPage(journey, currentPage = 1) {
  const state = normalizeQuranJourney(journey);
  if (!state.activeGoal) return 0;
  const start = Number.isInteger(currentPage) && currentPage >= 1 && currentPage <= 604 ? currentPage : 1;
  for (let offset = 0; offset < QURAN_GOAL_PAGE_COUNT; offset += 1) {
    const page = ((start - 1 + offset) % QURAN_GOAL_PAGE_COUNT) + 1;
    if (!state.completedPages[String(page)]) return page;
  }
  return 0;
}

export function markQuranPageCompleted(journey, pageNumber, completedOn = localDateKey()) {
  const current = normalizeQuranJourney(journey);
  if (!current.activeGoal || !Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > QURAN_GOAL_PAGE_COUNT || !validDateKey(completedOn)) return { journey: current, completed: false, changed: false };
  const key = String(pageNumber);
  if (current.completedPages[key]) return { journey: current, completed: false, changed: false };
  const completedPages = { ...current.completedPages, [key]: { pageNumber, completedOn } };
  if (Object.keys(completedPages).length < QURAN_GOAL_PAGE_COUNT) return { journey: { ...current, completedPages }, completed: false, changed: true };
  const historyRecord = {
    id: current.activeGoal.id, kind: current.activeGoal.kind, startedOn: current.activeGoal.startedOn,
    dueDate: current.activeGoal.dueDate, completedOn, pageCount: QURAN_GOAL_PAGE_COUNT,
    goal: current.activeGoal, completedPages,
  };
  return {
    journey: { ...current, activeGoal: null, completedPages: {}, completionHistory: [...current.completionHistory.filter((item) => item.id !== historyRecord.id), historyRecord], recentCompletionId: historyRecord.id },
    completed: true, changed: true,
  };
}

export function correctQuranPageCompletion(journey, pageNumber, historyId = null) {
  const current = normalizeQuranJourney(journey);
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > QURAN_GOAL_PAGE_COUNT) return current;
  const activeKey = String(pageNumber);
  if (current.activeGoal && current.completedPages[activeKey]) {
    const completedPages = { ...current.completedPages };
    delete completedPages[activeKey];
    return { ...current, completedPages };
  }
  if (current.activeGoal) return current;
  const id = historyId || current.recentCompletionId;
  const record = current.completionHistory.find((item) => item.id === id && item.completedPages[activeKey]);
  if (!record?.goal) return current;
  const completedPages = { ...record.completedPages };
  delete completedPages[activeKey];
  return {
    ...current,
    activeGoal: record.goal,
    completedPages,
    completionHistory: current.completionHistory.filter((item) => item.id !== record.id),
    recentCompletionId: null,
  };
}

export function endQuranGoal(journey) {
  const current = normalizeQuranJourney(journey);
  return { ...current, activeGoal: null, recentCompletionId: null };
}
