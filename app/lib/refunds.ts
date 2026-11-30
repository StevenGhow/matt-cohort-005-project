// Refund eligibility — see GLOSSARY.md. These rules decide whether one
// Purchase can have a Refund right now, and for how much.
//
// Pure on purpose: the course page and the refund action both feed it the
// same facts, so they cannot disagree.

export const REFUND_WINDOW_DAYS = 14;
export const REFUND_WATCH_LIMIT_SECONDS = 2 * 60 * 60;
export const REFUND_COMPLETION_LIMIT = 0.5;

export type RefundFacts = {
  purchasedAt: string;
  amountPaid: number;
  secondsWatched: number;
  completedLessonCount: number;
  lessonCount: number;
  hasClaimedTeamSeat: boolean;
  hasRequestedRefund: boolean;
  hasApprovedRefund: boolean;
};

export type RefundIneligibleReason =
  | "already-requested"
  | "already-refunded"
  | "claimed-team-seat"
  | "outside-refund-window"
  | "watched-too-much"
  | "completed-too-much";

export type RefundEligibility =
  | { eligible: true; amount: number; lastDayOfRefundWindow: string }
  | { eligible: false; reason: RefundIneligibleReason };

// The Refund window is counted in whole calendar days, not hours — someone
// who buys at 23:00 still gets the whole of their fourteenth day.
function calendarDay(when: Date): string {
  const year = when.getFullYear();
  const month = String(when.getMonth() + 1).padStart(2, "0");
  const day = String(when.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function lastDayOfRefundWindow(purchasedAt: string): string {
  const end = new Date(purchasedAt);
  end.setDate(end.getDate() + REFUND_WINDOW_DAYS);
  return calendarDay(end);
}

export function checkRefundEligibility(
  facts: RefundFacts,
  now: Date
): RefundEligibility {
  if (facts.hasApprovedRefund) {
    return { eligible: false, reason: "already-refunded" };
  }

  // A Declined Refund does not block a new one; only one still waiting does.
  if (facts.hasRequestedRefund) {
    return { eligible: false, reason: "already-requested" };
  }

  if (facts.hasClaimedTeamSeat) {
    return { eligible: false, reason: "claimed-team-seat" };
  }

  const today = calendarDay(now);
  const lastDay = lastDayOfRefundWindow(facts.purchasedAt);
  const purchasedDay = calendarDay(new Date(facts.purchasedAt));

  if (today < purchasedDay || today > lastDay) {
    return { eligible: false, reason: "outside-refund-window" };
  }

  if (facts.secondsWatched >= REFUND_WATCH_LIMIT_SECONDS) {
    return { eligible: false, reason: "watched-too-much" };
  }

  if (
    facts.lessonCount > 0 &&
    facts.completedLessonCount / facts.lessonCount >= REFUND_COMPLETION_LIMIT
  ) {
    return { eligible: false, reason: "completed-too-much" };
  }

  // Always what the learner actually paid — never the course's current price.
  return {
    eligible: true,
    amount: facts.amountPaid,
    lastDayOfRefundWindow: lastDay,
  };
}
