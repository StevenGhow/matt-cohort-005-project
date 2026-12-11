import { describe, it, expect, beforeEach } from "vitest";
import { createTestDb, seedBaseData } from "~/test/setup";
import * as schema from "~/db/schema";
import { UserRole } from "~/db/schema";
import { MAX_NOTE_LENGTH } from "./saved";
import {
  getNote,
  isBookmarked,
  listBookmarks,
  listNotes,
  saveNote,
  toggleBookmark,
} from "./saved.server";

type TestDb = ReturnType<typeof createTestDb>;

const NOW = new Date(2026, 9, 6, 12, 0, 0);
const LATER = new Date(2026, 9, 7, 9, 30, 0);
const LATEST = new Date(2026, 9, 8, 18, 0, 0);

let db: TestDb;
let base: ReturnType<typeof seedBaseData>;
let student: number;
let lessonIds: number[];

beforeEach(() => {
  db = createTestDb();
  base = seedBaseData(db);
  student = base.user.id;

  const module = db
    .insert(schema.modules)
    .values({ courseId: base.course.id, title: "Basics", position: 1 })
    .returning()
    .get();

  lessonIds = [1, 2, 3].map(
    (position) =>
      db
        .insert(schema.lessons)
        .values({ moduleId: module.id, title: `Lesson ${position}`, position })
        .returning()
        .get().id
  );
});

function addStudent(name: string) {
  return db
    .insert(schema.users)
    .values({
      name,
      email: `${name.toLowerCase()}@example.com`,
      role: UserRole.Student,
    })
    .returning()
    .get().id;
}

describe("bookmarking a Lesson", () => {
  it("bookmarks a Lesson that has no Bookmark", () => {
    expect(toggleBookmark(db, student, lessonIds[0], NOW)).toEqual({
      bookmarked: true,
    });
    expect(isBookmarked(db, student, lessonIds[0])).toBe(true);
  });

  it("removes the Bookmark when toggled again", () => {
    toggleBookmark(db, student, lessonIds[0], NOW);

    expect(toggleBookmark(db, student, lessonIds[0], LATER)).toEqual({
      bookmarked: false,
    });
    expect(isBookmarked(db, student, lessonIds[0])).toBe(false);
  });

  it("never leaves two Bookmarks on the same Lesson", () => {
    toggleBookmark(db, student, lessonIds[0], NOW);
    toggleBookmark(db, student, lessonIds[0], NOW);
    toggleBookmark(db, student, lessonIds[0], NOW);

    expect(listBookmarks(db, student)).toHaveLength(1);
  });

  it("refuses a second Bookmark row at the database", () => {
    toggleBookmark(db, student, lessonIds[0], NOW);

    expect(() =>
      db
        .insert(schema.bookmarks)
        .values({ userId: student, lessonId: lessonIds[0] })
        .run()
    ).toThrow(/UNIQUE/);
  });
});

describe("saving a Note", () => {
  it("creates the Note on a Lesson that has none, trimmed", () => {
    const result = saveNote(db, student, lessonIds[0], "  Revisit #2 *later*  ", NOW);

    expect(result).toEqual({
      ok: true,
      note: { body: "Revisit #2 *later*", updatedAt: NOW.toISOString() },
    });
    expect(getNote(db, student, lessonIds[0])).toEqual({
      body: "Revisit #2 *later*",
      updatedAt: NOW.toISOString(),
    });
  });

  it("replaces the body and moves the last edited time on when saved again", () => {
    saveNote(db, student, lessonIds[0], "First thought", NOW);
    saveNote(db, student, lessonIds[0], "Second thought", LATER);

    expect(getNote(db, student, lessonIds[0])).toEqual({
      body: "Second thought",
      updatedAt: LATER.toISOString(),
    });
    expect(listNotes(db, student)).toHaveLength(1);
  });

  it("accepts a Note of exactly the cap", () => {
    const body = "a".repeat(MAX_NOTE_LENGTH);

    expect(saveNote(db, student, lessonIds[0], body, NOW).ok).toBe(true);
    expect(getNote(db, student, lessonIds[0])?.body).toBe(body);
  });

  it("refuses a Note over the cap and keeps what was there", () => {
    saveNote(db, student, lessonIds[0], "Kept", NOW);

    const result = saveNote(
      db,
      student,
      lessonIds[0],
      "a".repeat(MAX_NOTE_LENGTH + 1),
      LATER
    );

    expect(result).toEqual({
      ok: false,
      error: "A note must be 2,000 characters or fewer.",
    });
    expect(getNote(db, student, lessonIds[0])?.body).toBe("Kept");
  });

  it("clears the Note when saved empty", () => {
    saveNote(db, student, lessonIds[0], "Something", NOW);

    expect(saveNote(db, student, lessonIds[0], "   ", LATER)).toEqual({
      ok: true,
      note: null,
    });
    expect(getNote(db, student, lessonIds[0])).toBeUndefined();
  });
});

describe("the Saved lists", () => {
  it("lists only the Student's own Bookmarks, newest first, with Lesson and Course", () => {
    const other = addStudent("Other");
    toggleBookmark(db, student, lessonIds[0], NOW);
    toggleBookmark(db, student, lessonIds[2], LATEST);
    toggleBookmark(db, student, lessonIds[1], LATER);
    toggleBookmark(db, other, lessonIds[0], LATEST);

    expect(listBookmarks(db, student)).toEqual([
      expect.objectContaining({
        lessonId: lessonIds[2],
        lessonTitle: "Lesson 3",
        courseTitle: "Test Course",
        courseSlug: "test-course",
      }),
      expect.objectContaining({ lessonId: lessonIds[1] }),
      expect.objectContaining({ lessonId: lessonIds[0] }),
    ]);
  });

  it("lists only the Student's own Notes, last edited first, with Lesson and Course", () => {
    const other = addStudent("Other");
    saveNote(db, student, lessonIds[0], "Oldest, then edited", NOW);
    saveNote(db, student, lessonIds[1], "Middle", LATER);
    saveNote(db, student, lessonIds[0], "Edited last", LATEST);
    saveNote(db, other, lessonIds[2], "Not mine", LATEST);

    expect(listNotes(db, student)).toEqual([
      expect.objectContaining({
        lessonId: lessonIds[0],
        body: "Edited last",
        lessonTitle: "Lesson 1",
        courseTitle: "Test Course",
        courseSlug: "test-course",
      }),
      expect.objectContaining({ lessonId: lessonIds[1], body: "Middle" }),
    ]);
  });
});
