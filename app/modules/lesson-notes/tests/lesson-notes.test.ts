import { describe, expect, it } from "vitest";
import { describeNoteDraft } from "~/modules/lesson-notes";
import { MAX_NOTE_LENGTH } from "~/lib/notes";

describe("describeNoteDraft", () => {
  it("counts characters against the note limit by default", () => {
    const status = describeNoteDraft("hello", "");
    expect(status.length).toBe(5);
    expect(status.counter).toBe(`5 / ${MAX_NOTE_LENGTH.toLocaleString("en")}`);
  });

  it("formats large numbers with thousands separators", () => {
    expect(describeNoteDraft("a".repeat(1500), "", 2000).counter).toBe(
      "1,500 / 2,000"
    );
  });

  it("is not unsaved, and cannot be saved, when the draft matches the saved note", () => {
    const status = describeNoteDraft("same", "same", 100);
    expect(status.unsaved).toBe(false);
    expect(status.canSave).toBe(false);
  });

  it("can be saved when the draft differs from the saved note", () => {
    const status = describeNoteDraft("new text", "old text", 100);
    expect(status.unsaved).toBe(true);
    expect(status.canSave).toBe(true);
  });

  it("cannot be saved when the draft is only whitespace", () => {
    const status = describeNoteDraft("   \n ", "", 100);
    expect(status.unsaved).toBe(false);
    expect(status.canSave).toBe(false);
  });

  it("cannot be saved when an edit leaves only whitespace", () => {
    const status = describeNoteDraft("   ", "old note", 100);
    expect(status.unsaved).toBe(true);
    expect(status.canSave).toBe(false);
  });

  it("allows a draft exactly at the limit", () => {
    const status = describeNoteDraft("a".repeat(10), "", 10);
    expect(status.overLimit).toBe(false);
    expect(status.nearLimit).toBe(true);
    expect(status.canSave).toBe(true);
  });

  it("refuses a draft one character over the limit", () => {
    const status = describeNoteDraft("a".repeat(11), "", 10);
    expect(status.overLimit).toBe(true);
    expect(status.nearLimit).toBe(false);
    expect(status.canSave).toBe(false);
  });

  it("warns from 90% of the limit, not before", () => {
    expect(describeNoteDraft("a".repeat(89), "", 100).nearLimit).toBe(false);
    expect(describeNoteDraft("a".repeat(90), "", 100).nearLimit).toBe(true);
  });
});

describe("describeNoteDraft whitespace", () => {
  it("treats surrounding whitespace as no change, because the server trims", () => {
    expect(describeNoteDraft("  saved \n", "saved", 100).unsaved).toBe(false);
  });
});

describe("describeNoteDraft against the server's trim", () => {
  it("does not refuse a draft that is only over the limit because of surrounding whitespace", () => {
    const status = describeNoteDraft(`  ${"a".repeat(10)}\n\n`, "", 10);
    expect(status.overLimit).toBe(false);
    expect(status.canSave).toBe(true);
    expect(status.counter).toBe("10 / 10");
  });

  it("flags a draft cleared to whitespace as empty, so the editor can say why Save is off", () => {
    expect(describeNoteDraft("  \n", "old note", 100).empty).toBe(true);
    expect(describeNoteDraft("text", "old note", 100).empty).toBe(false);
  });
});
