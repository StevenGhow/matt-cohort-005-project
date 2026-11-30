import { describe, it, expect, beforeEach, vi } from "vitest";
import * as schema from "~/db/schema";
import { createTestDb, seedBaseData } from "~/test/setup";

let testDb: ReturnType<typeof createTestDb>;

vi.mock("~/db", () => ({
  get db() {
    return testDb;
  },
}));

const { getLatestPurchase, getRefundEligibility } = await import(
  "./refunds.server"
);

let base: ReturnType<typeof seedBaseData>;
const now = new Date(2026, 10, 2, 10, 0);

function buy(amountPaid: number, createdAt = new Date(2026, 10, 1, 9, 0)) {
  return testDb
    .insert(schema.purchases)
    .values({
      userId: base.user.id,
      courseId: base.course.id,
      amountPaid,
      createdAt: createdAt.toISOString(),
    })
    .returning()
    .get();
}

function refund(purchaseId: number, status: schema.RefundStatus) {
  testDb
    .insert(schema.refunds)
    .values({ purchaseId, status, reason: "Not what I expected." })
    .run();
}

beforeEach(() => {
  testDb = createTestDb();
  base = seedBaseData(testDb);
});

describe("getRefundEligibility", () => {
  it("refunds the amount paid, not the course's current price", () => {
    testDb
      .update(schema.courses)
      .set({ price: 9900 })
      .run();
    const purchase = buy(4900);

    expect(getRefundEligibility(base.user.id, purchase, now)).toMatchObject({
      eligible: true,
      amount: 4900,
    });
  });

  it("lets a learner ask again after a Declined Refund", () => {
    const purchase = buy(4900);
    refund(purchase.id, schema.RefundStatus.Declined);

    expect(getRefundEligibility(base.user.id, purchase, now).eligible).toBe(
      true
    );
  });

  it("blocks a Purchase that has an Approved Refund", () => {
    const purchase = buy(4900);
    refund(purchase.id, schema.RefundStatus.Approved);

    expect(getRefundEligibility(base.user.id, purchase, now)).toEqual({
      eligible: false,
      reason: "already-refunded",
    });
  });

  it("blocks a Purchase with a Refund still Requested", () => {
    const purchase = buy(4900);
    refund(purchase.id, schema.RefundStatus.Requested);

    expect(getRefundEligibility(base.user.id, purchase, now)).toEqual({
      eligible: false,
      reason: "already-requested",
    });
  });

  it("blocks once half the lessons are completed", () => {
    const module = testDb
      .insert(schema.modules)
      .values({ courseId: base.course.id, title: "Intro", position: 1 })
      .returning()
      .get();
    const lessonIds = [1, 2].map(
      (position) =>
        testDb
          .insert(schema.lessons)
          .values({ moduleId: module.id, title: `L${position}`, position })
          .returning()
          .get().id
    );
    testDb
      .insert(schema.lessonProgress)
      .values({
        userId: base.user.id,
        lessonId: lessonIds[0],
        status: schema.LessonProgressStatus.Completed,
      })
      .run();
    const purchase = buy(4900);

    expect(getRefundEligibility(base.user.id, purchase, now)).toEqual({
      eligible: false,
      reason: "completed-too-much",
    });
  });
});

describe("getLatestPurchase", () => {
  it("picks the most recent Purchase of the course", () => {
    buy(4900, new Date(2026, 9, 1));
    const latest = buy(2900, new Date(2026, 10, 1));

    expect(getLatestPurchase(base.user.id, base.course.id)?.id).toBe(
      latest.id
    );
  });
});
