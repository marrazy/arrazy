// The Transcript tab: what was said, with times. Speaker names show only when the meeting has
// speakers (they come later, see the README), and you can rename a speaker by clicking the name.
import { useRef, useState } from "react";
import { clock } from "./format";
import { Icon } from "./icons";
import type { Meeting, Segment, Speaker } from "./types";

type Props = {
  meeting: Meeting;
  onRenameSpeaker: (id: number, name: string | null) => void;
  onCopy: (text: string, what: string) => void;
};

// Next to each other, segments by the same speaker read as one block
function blocks(segments: Segment[]) {
  const out: Array<{ speaker: number | null; items: Segment[] }> = [];
  for (const s of segments) {
    const last = out.at(-1);
    if (last && last.speaker !== null && last.speaker === s.speaker_id) last.items.push(s);
    else out.push({ speaker: s.speaker_id, items: [s] });
  }
  return out;
}

const speakerName = (s: Speaker | undefined) => s?.display_name || s?.label || "";

function SpeakerName({ speaker, onRename }: { speaker: Speaker; onRename: Props["onRenameSpeaker"] }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  if (editing) {
    const save = () => {
      onRename(speaker.id, draft.trim() || null);
      setEditing(false);
    };
    return (
      <input
        className="nt-speaker-input"
        autoFocus
        value={draft}
        placeholder={speaker.label}
        aria-label={`Name for ${speaker.label}`}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") setEditing(false);
        }}
      />
    );
  }
  return (
    <button
      type="button"
      className={`nt-speaker s${(speaker.id - 1) % 6}`}
      title="Rename this speaker"
      onClick={() => (setDraft(speaker.display_name ?? ""), setEditing(true))}
    >
      {speakerName(speaker)}
    </button>
  );
}

export function TranscriptView({ meeting, onRenameSpeaker, onCopy }: Props) {
  const audio = useRef<HTMLAudioElement>(null);
  const speakers = new Map(meeting.speakers.map((s) => [s.id, s]));

  if (!meeting.segments.length) {
    return (
      <div className="nt-empty">
        <Icon name="transcript" size={22} />
        <p>{meeting.status === "recording" ? "The transcript is written when you stop recording." : "No transcript yet."}</p>
      </div>
    );
  }

  const seek = (ms: number) => {
    const a = audio.current;
    if (!a) return;
    a.currentTime = ms / 1000;
    void a.play();
  };

  const asText = meeting.segments
    .map((s) => `[${clock(s.start_ms)}] ${s.speaker_id ? `${speakerName(speakers.get(s.speaker_id))}: ` : ""}${s.text}`)
    .join("\n");

  return (
    <div className="nt-transcript">
      <div className="nt-transcript-bar">
        {meeting.audio_url ? (
          <audio ref={audio} controls preload="metadata" src={meeting.audio_url} className="nt-audio" />
        ) : (
          <span className="nt-muted nt-small">
            {meeting.has_audio ? "Audio playback comes in a later phase." : "The audio was deleted, so times can't be played."}
          </span>
        )}
        <button type="button" className="nt-chip-btn" onClick={() => onCopy(asText, "Transcript")}>
          <Icon name="copy" size={14} /> Copy
        </button>
      </div>
      {blocks(meeting.segments).map((b) => {
        const speaker = b.speaker !== null ? speakers.get(b.speaker) : undefined;
        return (
          <section key={b.items[0].id} className="nt-block">
            {speaker && <SpeakerName speaker={speaker} onRename={onRenameSpeaker} />}
            {b.items.map((s) => (
              <p key={s.id} className="nt-line">
                <button
                  type="button"
                  className="nt-time"
                  onClick={() => seek(s.start_ms)}
                  disabled={!meeting.audio_url}
                  aria-label={`Play from ${clock(s.start_ms)}`}
                >
                  {clock(s.start_ms)}
                </button>
                <span>{s.text}</span>
              </p>
            ))}
          </section>
        );
      })}
    </div>
  );
}
