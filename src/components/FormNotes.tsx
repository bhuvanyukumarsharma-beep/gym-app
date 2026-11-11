import { useEffect, useRef, useState } from 'react';
import { repo } from '@/data/repo';
import { useFormNote } from '@/data/hooks';

/** Your own form cues for one exercise, e.g. "elbows at 45 degrees, feel it in the chest". Saves as you type. */
export function FormNotes({ exerciseId }: { exerciseId: string }) {
  const saved = useFormNote(exerciseId);
  const [draft, setDraft] = useState<string | null>(null); // null = not edited, show the saved note
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef<string | null>(null);
  latest.current = draft;

  const flush = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (latest.current !== null) void repo.setFormNote(exerciseId, latest.current);
  };

  // Save anything still pending when the box goes away (sheet closed, screen changed).
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <label className="block">
      <span className="mb-1.5 block text-[15px] font-semibold">My form notes</span>
      <textarea
        value={draft ?? saved}
        onChange={(e) => {
          setDraft(e.target.value);
          latest.current = e.target.value;
          clearTimeout(timer.current);
          timer.current = setTimeout(flush, 500);
        }}
        onBlur={flush}
        rows={3}
        placeholder="Seat at hole 4, elbows at 45°, feel it in the chest"
        className="w-full resize-y rounded-xl border border-line bg-surface px-3 py-2.5 text-[15px] outline-none focus:border-ink"
      />
    </label>
  );
}
