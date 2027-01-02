import assert from "node:assert/strict";
import test from "node:test";
import {
  adjustQuranGoal, countCompletedGoalPages, createGoalPreview, createQuranJourney, continueGoalPage,
  correctQuranPageCompletion, dailyGoalProgress, endQuranGoal, markQuranPageCompleted,
  normalizeQuranJourney, startQuranGoal,
} from "../src/lib/quranReadingGoals.js";

const start = "2026-03-01";

function goal(kind = "30-days", days = 30) {
  return createGoalPreview({ kind, startDate: start, dueDate: kind === "ramadan" ? `2026-03-${String(days).padStart(2, "0")}` : undefined, planDays: days, pagesPerDay: 4, id: `cycle-${kind}-${days}` });
}

test("starting goals previews a daily target and Ramadan accepts explicit 29 or 30 day dates", () => {
  const thirty = goal("30-days", 30);
  assert.equal(thirty.initialDailyTarget, 21);
  const ramadan29 = createGoalPreview({ kind: "ramadan", startDate: start, dueDate: "2026-03-29", id: "ramadan-29" });
  const ramadan30 = createGoalPreview({ kind: "ramadan", startDate: start, dueDate: "2026-03-30", id: "ramadan-30" });
  assert.equal(ramadan29.planDays, 29);
  assert.equal(ramadan30.planDays, 30);
  assert.equal(createGoalPreview({ kind: "ramadan", startDate: start, dueDate: "2026-03-31" }), null);
  const journey = startQuranGoal(createQuranJourney(), ramadan29);
  assert.equal(journey.activeGoal.id, "ramadan-29");
});

test("out of sequence confirmations are distinct and do not double count", () => {
  let journey = startQuranGoal(createQuranJourney(), goal());
  journey = markQuranPageCompleted(journey, 90, "2026-03-02").journey;
  journey = markQuranPageCompleted(journey, 2, "2026-03-02").journey;
  const duplicate = markQuranPageCompleted(journey, 90, "2026-03-03");
  assert.equal(duplicate.changed, false);
  assert.equal(countCompletedGoalPages(journey), 2);
  assert.equal(continueGoalPage(journey, 90), 91);
  assert.equal(continueGoalPage(journey, 604), 604);
});

test("adjusting a deadline keeps confirmed pages and recalculates remaining daily target", () => {
  let journey = startQuranGoal(createQuranJourney(), goal());
  journey = markQuranPageCompleted(journey, 1, "2026-03-01").journey;
  journey = markQuranPageCompleted(journey, 2, "2026-03-01").journey;
  journey = adjustQuranGoal(journey, { dueDate: "2026-03-15" });
  assert.equal(countCompletedGoalPages(journey), 2);
  assert.equal(journey.activeGoal.planDays, 15);
  assert.equal(dailyGoalProgress(journey, "2026-03-06").target, 61);
});

test("missed days revise targets, with overdue goals using a neutral remaining-pages target", () => {
  let journey = startQuranGoal(createQuranJourney(), goal());
  assert.equal(dailyGoalProgress(journey, "2026-03-01").target, 21);
  assert.equal(dailyGoalProgress(journey, "2026-03-10").target, 29);
  const overdue = dailyGoalProgress(journey, "2026-04-01");
  assert.equal(overdue.overdue, true);
  assert.equal(overdue.target, 604);
});

test("corrections remove active marks and reopen the most recently completed cycle", () => {
  let journey = startQuranGoal(createQuranJourney(), goal());
  journey = markQuranPageCompleted(journey, 9, "2026-03-02").journey;
  journey = correctQuranPageCompletion(journey, 9);
  assert.equal(countCompletedGoalPages(journey), 0);

  journey = startQuranGoal(journey, goal());
  for (let page = 1; page <= 604; page += 1) journey = markQuranPageCompleted(journey, page, "2026-03-30").journey;
  assert.equal(journey.activeGoal, null);
  assert.equal(journey.completionHistory.length, 1);
  assert.equal(journey.completionHistory[0].pageCount, 604);
  journey = correctQuranPageCompletion(journey, 604);
  assert.equal(journey.activeGoal.id, "cycle-30-days-30");
  assert.equal(countCompletedGoalPages(journey), 603);
  assert.equal(journey.completionHistory.length, 0);
});

test("reload preserves active goal and confirmed pages through the existing local state value", () => {
  let journey = startQuranGoal(createQuranJourney(), goal("own-pace"));
  journey = markQuranPageCompleted(journey, 441, "2026-03-03").journey;
  const restored = normalizeQuranJourney(JSON.parse(JSON.stringify(journey)));
  assert.equal(restored.activeGoal.kind, "own-pace");
  assert.equal(restored.completedPages["441"].completedOn, "2026-03-03");
});

test("end and second-cycle start preserve history without carrying distinct pages forward", () => {
  let journey = startQuranGoal(createQuranJourney(), goal());
  journey = markQuranPageCompleted(journey, 7, "2026-03-02").journey;
  const ended = endQuranGoal(journey);
  assert.equal(ended.activeGoal, null);
  assert.equal(countCompletedGoalPages(ended), 1);
  const second = startQuranGoal(ended, goal("15-days", 15));
  assert.equal(second.activeGoal.id, "cycle-15-days-15");
  assert.equal(countCompletedGoalPages(second), 0);
});

test("a second goal after a completed cycle keeps history and starts with zero pages", () => {
  let journey = startQuranGoal(createQuranJourney(), goal("15-days", 15));
  for (let page = 1; page <= 604; page += 1) journey = markQuranPageCompleted(journey, page, "2026-03-15").journey;
  assert.equal(journey.completionHistory.length, 1);
  journey = startQuranGoal(journey, createGoalPreview({ kind: "own-pace", startDate: "2026-03-16", pagesPerDay: 2, id: "cycle-two" }));
  assert.equal(journey.completionHistory.length, 1);
  assert.equal(journey.activeGoal.id, "cycle-two");
  assert.equal(countCompletedGoalPages(journey), 0);
});

test("ordinary reading without a goal cannot confirm a page", () => {
  const result = markQuranPageCompleted(createQuranJourney(), 1, "2026-03-01");
  assert.equal(result.changed, false);
  assert.equal(result.journey.activeGoal, null);
});
