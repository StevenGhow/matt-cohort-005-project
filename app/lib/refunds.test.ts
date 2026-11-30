import { describe, it, expect } from "vitest";
import {
  checkRefundEligibility,
  REFUND_WATCH_LIMIT_SECONDS,
  type RefundFacts,
} from "./refunds";

// Local times, so the calendar-day rules read the way a learner sees them.
const purchasedAt = new Date(2026, 10, 1, 23, 0).toISOString();
const dayAfterPurchase = new Date(2026, 10, 2, 10, 0);

function facts(overrides: Partial<RefundFacts> = {}): RefundFacts {
  return {
    purchasedAt,
    amountPaid: 4900,
    secondsWatched: 0,
    completedLessonCount: 0,
    lessonCount: 10,
    hasClaimedTeamSeat: false,
    hasRequestedRefund: false,
    hasApprovedRefund: false,
    ...overrides,
  };
}

describe("checkRefundEligibility", () => {
  it("is eligible for a fresh Purchase and refunds the amount paid", () => {
    const result = checkRefundEligibility(facts(), dayAfterPurchase);
    expect(result).toEqual({
      eligible: true,
      amount: 4900,
      lastDayOfRefundWindow: "2026-11-15",
    });
  });

  it("refunds what was paid, not a different list price", () => {
    const result = checkRefundEligibility(
      facts({ amountPaid: 1999 }),
      dayAfterPurchase
    );
    expect(result).toMatchObject({ eligible: true, amount: 1999 });
  });

  describe("Refund window", () => {
    it("still counts the whole of the 14th day, even for a late-night Purchase", () => {
      const lastDayEvening = new Date(2026, 10, 15, 22, 0);
      expect(checkRefundEligibility(facts(), lastDayEvening).eligible).toBe(
        true
      );
    });

    it("closes the day after the 14th day", () => {
      const dayAfter = new Date(2026, 10, 16, 0, 5);
      expect(checkRefundEligibility(facts(), dayAfter)).toEqual({
        eligible: false,
        reason: "outside-refund-window",
      });
    });
  });

  it("blocks once 2 hours of video have been watched", () => {
    const result = checkRefundEligibility(
      facts({ secondsWatched: REFUND_WATCH_LIMIT_SECONDS }),
      dayAfterPurchase
    );
    expect(result).toEqual({ eligible: false, reason: "watched-too-much" });
  });

  it("allows just under 2 hours of video", () => {
    const result = checkRefundEligibility(
      facts({ secondsWatched: REFUND_WATCH_LIMIT_SECONDS - 1 }),
      dayAfterPurchase
    );
    expect(result.eligible).toBe(true);
  });

  it("blocks once half the lessons are completed, even with little video watched", () => {
    const result = checkRefundEligibility(
      facts({ completedLessonCount: 5, secondsWatched: 40 * 60 }),
      dayAfterPurchase
    );
    expect(result).toEqual({ eligible: false, reason: "completed-too-much" });
  });

  it("allows fewer than half the lessons completed", () => {
    const result = checkRefundEligibility(
      facts({ completedLessonCount: 4 }),
      dayAfterPurchase
    );
    expect(result.eligible).toBe(true);
  });

  it("does not apply the completion rule to a course with no lessons", () => {
    const result = checkRefundEligibility(
      facts({ lessonCount: 0 }),
      dayAfterPurchase
    );
    expect(result.eligible).toBe(true);
  });

  it("blocks a claimed team seat", () => {
    const result = checkRefundEligibility(
      facts({ hasClaimedTeamSeat: true }),
      dayAfterPurchase
    );
    expect(result).toEqual({ eligible: false, reason: "claimed-team-seat" });
  });

  it("blocks while a Requested Refund is still open", () => {
    const result = checkRefundEligibility(
      facts({ hasRequestedRefund: true }),
      dayAfterPurchase
    );
    expect(result).toEqual({ eligible: false, reason: "already-requested" });
  });

  it("blocks once a Refund has been Approved", () => {
    const result = checkRefundEligibility(
      facts({ hasApprovedRefund: true }),
      dayAfterPurchase
    );
    expect(result).toEqual({ eligible: false, reason: "already-refunded" });
  });
});
