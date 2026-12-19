export type NoteDraftStatus = {
  length: number;
  empty: boolean;
  overLimit: boolean;
  nearLimit: boolean;
  unsaved: boolean;
  canSave: boolean;
  counter: string;
};

// Warn once 90% of the limit is used, so the learner sees it coming before
// the server refuses the note.
const NEAR_LIMIT_RATIO = 0.9;

export function describeDraft(
  draft: string,
  savedBody: string,
  maxLength: number
): NoteDraftStatus {
  // The server trims before it checks and saves, so the editor measures the
  // same text: surrounding whitespace neither counts nor is a change.
  const body = draft.trim();
  const length = body.length;
  const empty = length === 0;
  const overLimit = length > maxLength;
  const unsaved = body !== savedBody;
  return {
    length,
    empty,
    overLimit,
    nearLimit: !overLimit && length >= maxLength * NEAR_LIMIT_RATIO,
    unsaved,
    canSave: unsaved && !overLimit && !empty,
    counter: `${length.toLocaleString("en")} / ${maxLength.toLocaleString("en")}`,
  };
}
