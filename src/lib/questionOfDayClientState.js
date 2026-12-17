export const QUESTION_OF_DAY_INITIAL_STATE = Object.freeze({ status: "loading", question: null });

export function questionOfDaySuccess(data) {
  return { status: data?.question ? "available" : "unavailable", question: data?.question || null };
}

export function questionOfDayFailure() {
  return { status: "error", question: null };
}
