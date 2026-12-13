export type NoteDraftStatus = {
  length: number;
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
  const length = draft.length;
  const overLimit = length > maxLength;
  // The server trims before it saves, so trailing whitespace is not a change.
  const unsaved = draft.trim() !== savedBody;
  return {
    length,
    overLimit,
    nearLimit: !overLimit && length >= maxLength * NEAR_LIMIT_RATIO,
    unsaved,
    canSave: unsaved && !overLimit && draft.trim().length > 0,
    counter: `${length.toLocaleString("en")} / ${maxLength.toLocaleString("en")}`,
  };
}
