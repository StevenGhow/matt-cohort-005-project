import { MAX_NOTE_LENGTH } from "~/lib/notes";
import { describeDraft, type NoteDraftStatus } from "./lib/draft";

export type { NoteDraftStatus };

/**
 * What the note editor shows about the text in it: the character counter,
 * whether it differs from the saved note, and whether Save should be enabled.
 */
export function describeNoteDraft(
  draft: string,
  savedBody: string,
  maxLength: number = MAX_NOTE_LENGTH
): NoteDraftStatus {
  return describeDraft(draft, savedBody, maxLength);
}
