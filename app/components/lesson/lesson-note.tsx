import { useState } from "react";
import { useFetcher } from "react-router";
import { Check, Lock, NotebookPen } from "lucide-react";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Textarea } from "~/components/ui/textarea";
import { cn, formatRelativeTime } from "~/lib/utils";
import {
  describeNoteDraft,
  type NoteDraftStatus,
} from "~/modules/lesson-notes";

export function LessonNote({
  note,
}: {
  note: { body: string; updatedAt: string } | null;
}) {
  const fetcher = useFetcher<{ ok: boolean; error?: string }>();
  const savedBody = note?.body ?? "";
  const [draft, setDraft] = useState(savedBody);
  const status = describeNoteDraft(draft, savedBody);
  const isSaving = fetcher.state !== "idle";
  const error = fetcher.data?.error;

  return (
    <Card className="mb-8 gap-4">
      <LessonNoteHeader />

      <fetcher.Form method="post" className="flex flex-col gap-4">
        <input type="hidden" name="intent" value="save-note" />
        <CardContent>
          <Textarea
            name="body"
            aria-label="Your notes"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Key ideas, questions to revisit, code to try..."
            aria-invalid={status.overLimit || undefined}
            className="min-h-36 resize-y leading-relaxed"
          />
        </CardContent>

        <CardFooter className="justify-between gap-3">
          <NoteStatus
            error={error}
            status={status}
            updatedAt={note?.updatedAt}
          />
          <div className="flex items-center gap-3">
            <CharacterCounter status={status} />
            <Button
              type="submit"
              size="sm"
              disabled={isSaving || !status.canSave}
            >
              {isSaving ? "Saving..." : "Save note"}
            </Button>
          </div>
        </CardFooter>
      </fetcher.Form>
    </Card>
  );
}

function NoteStatus({
  error,
  status,
  updatedAt,
}: {
  error: string | undefined;
  status: NoteDraftStatus;
  updatedAt: string | undefined;
}) {
  if (error) {
    return (
      <span role="alert" className="text-sm text-destructive">
        {error}
      </span>
    );
  }
  if (status.overLimit) {
    return (
      <span className="text-sm text-destructive">
        Shorten your note to save it.
      </span>
    );
  }
  if (status.unsaved && status.empty) {
    return (
      <span className="text-xs text-muted-foreground">
        Write something to save your note.
      </span>
    );
  }
  if (status.unsaved) {
    return (
      <span className="text-xs text-muted-foreground">Unsaved changes</span>
    );
  }
  if (updatedAt) {
    return (
      <span
        suppressHydrationWarning
        className="flex items-center gap-1 text-xs text-muted-foreground"
      >
        <Check className="size-3.5" />
        Saved {formatRelativeTime(updatedAt)}
      </span>
    );
  }
  return <span />;
}

function LessonNoteHeader() {
  return (
    <CardHeader>
      <CardTitle className="flex items-center gap-2">
        <NotebookPen className="size-4 text-muted-foreground" />
        Your notes
      </CardTitle>
      <CardDescription className="flex items-center gap-1.5">
        <Lock className="size-3" />
        Private to you. Jot down anything worth remembering from this lesson.
      </CardDescription>
    </CardHeader>
  );
}

function CharacterCounter({ status }: { status: NoteDraftStatus }) {
  return (
    <span
      className={cn(
        "text-xs tabular-nums text-muted-foreground",
        status.nearLimit && "text-amber-600 dark:text-amber-500",
        status.overLimit && "text-destructive"
      )}
    >
      {status.counter}
    </span>
  );
}
