// The Summary tab: the summary as a calm markdown page, with action items you can tick.
import { duration, money } from "./format";
import { Icon } from "./icons";
import { Markdown } from "./Markdown";
import { PROCESSING, type Meeting } from "./types";

type Props = {
  meeting: Meeting;
  onToggleTask: (offset: number) => void;
  onCopy: (text: string, what: string) => void;
};

export function SummaryView({ meeting, onToggleTask, onCopy }: Props) {
  if (!meeting.summary_markdown) {
    const busy = PROCESSING.includes(meeting.status);
    return (
      <div className="nt-empty">
        <Icon name="summary" size={22} />
        <p>
          {meeting.status === "recording"
            ? "The summary is written when you stop recording."
            : busy
              ? "The summary will show here in a moment."
              : meeting.status === "failed"
                ? "There is no summary yet. Try again above."
                : "Record the meeting and a summary shows up here, with key points, decisions and action items."}
        </p>
      </div>
    );
  }
  const u = meeting.usage;
  return (
    <article className="nt-summary">
      <Markdown onToggleTask={onToggleTask}>{meeting.summary_markdown}</Markdown>
      <footer className="nt-summary-foot">
        <span title="What OpenAI charged for this meeting, estimated from the audio length and tokens used">
          Cost about {money(u.cost_usd)} · {duration(u.audio_seconds * 1000)} of audio · {(u.input_tokens + u.output_tokens).toLocaleString()} tokens
        </span>
        <button type="button" className="nt-chip-btn" onClick={() => onCopy(meeting.summary_markdown!, "Summary")}>
          <Icon name="copy" size={14} /> Copy
        </button>
      </footer>
    </article>
  );
}
