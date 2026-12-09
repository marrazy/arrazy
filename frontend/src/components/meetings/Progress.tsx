// Shows where a meeting is in processing, and a "Try again" button when it failed.
import { Icon, Spinner } from "./icons";
import type { Meeting } from "./types";

const STEPS = [
  { key: "uploading", label: "Saving audio" },
  { key: "transcribing", label: "Writing the transcript" },
  { key: "summarizing", label: "Writing the summary" },
] as const;

export function Progress({ meeting, onRetry, retrying }: { meeting: Meeting; onRetry: () => void; retrying: boolean }) {
  if (meeting.status === "failed") {
    return (
      <div className="nt-banner fail" role="alert">
        <Icon name="alert" />
        <div className="nt-banner-text">
          <strong>This meeting could not be processed.</strong>
          <span>{meeting.error ?? "Something went wrong."}</span>
        </div>
        <button type="button" className="nt-btn" onClick={onRetry} disabled={retrying}>
          {retrying ? <Spinner /> : <Icon name="retry" />} Try again
        </button>
      </div>
    );
  }
  const current = STEPS.findIndex((s) => s.key === meeting.status);
  if (current === -1) return null;
  return (
    <div className="nt-banner" role="status">
      <ol className="nt-steps">
        {STEPS.map((s, i) => (
          <li key={s.key} className={i < current ? "done" : i === current ? "now" : ""}>
            {i < current ? <Icon name="check" size={14} /> : i === current ? <Spinner /> : <span className="nt-step-dot" />}
            {s.label}
          </li>
        ))}
      </ol>
      <span className="nt-banner-note">You can leave this page. It keeps going.</span>
    </div>
  );
}
