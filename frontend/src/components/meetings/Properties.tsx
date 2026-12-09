// The row of details under the title: date, length, people, folder and how long the audio is kept.
import { useState, type ReactNode } from "react";
import { daysLeft, duration, shortDate, when } from "./format";
import { Icon, type IconName } from "./icons";
import type { Meeting, MeetingPatch } from "./types";
import { Menu, MenuItem, Toggle } from "./ui";

type Props = {
  meeting: Meeting;
  folders: string[];
  onPatch: (patch: MeetingPatch) => void;
  recordingMs: number | null; // while recording, the length so far
};

function Prop({ icon, label, children }: { icon: IconName; label: string; children: ReactNode }) {
  return (
    <div className="nt-prop">
      <div className="nt-prop-label"><Icon name={icon} size={14} />{label}</div>
      <div className="nt-prop-value">{children}</div>
    </div>
  );
}

function Attendees({ names, onChange }: { names: string[]; onChange: (names: string[]) => void }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const add = () => {
    const parts = draft.split(",").map((n) => n.trim()).filter((n) => n && !names.includes(n));
    if (parts.length) onChange([...names, ...parts]);
    setDraft("");
  };
  return (
    <div className="nt-chips">
      {names.map((n) => (
        <span key={n} className="nt-chip">
          {n}
          <button type="button" onClick={() => onChange(names.filter((x) => x !== n))} aria-label={`Remove ${n}`}>
            <Icon name="close" size={12} />
          </button>
        </span>
      ))}
      {adding ? (
        <input
          className="nt-chip-input"
          autoFocus
          value={draft}
          placeholder="Name, then Enter"
          aria-label="Add a person"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            } else if (e.key === "Escape") {
              setDraft("");
              setAdding(false);
            }
          }}
          onBlur={() => {
            add();
            setAdding(false);
          }}
        />
      ) : (
        <button type="button" className={names.length ? "nt-add-chip" : "nt-empty-value"} onClick={() => setAdding(true)}>
          {names.length ? <Icon name="plus" size={13} /> : "Add people"}
        </button>
      )}
    </div>
  );
}

function Folder({ value, folders, onChange }: { value: string | null; folders: string[]; onChange: (f: string | null) => void }) {
  const [draft, setDraft] = useState("");
  return (
    <Menu
      label="Change folder"
      align="start"
      className={value ? "nt-value-btn" : "nt-empty-value"}
      button={value ?? "No folder"}
    >
      {(close) => (
        <>
          {folders.map((f) => (
            <MenuItem key={f} icon={f === value ? "check" : "folder"} onClick={() => (onChange(f), close())}>
              {f}
            </MenuItem>
          ))}
          {value && <MenuItem icon="close" onClick={() => (onChange(null), close())}>No folder</MenuItem>}
          <form
            className="nt-menu-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim()) onChange(draft.trim().slice(0, 60));
              setDraft("");
              close();
            }}
          >
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="New folder" aria-label="New folder name" maxLength={60} />
          </form>
        </>
      )}
    </Menu>
  );
}

function Audio({ meeting, onPatch }: { meeting: Meeting; onPatch: Props["onPatch"] }) {
  if (meeting.status === "draft" || meeting.status === "recording") return <span className="nt-muted">Not recorded yet</span>;
  if (!meeting.has_audio) return <span className="nt-muted">{meeting.duration_ms ? "Deleted" : "No audio"}</span>;
  const note = meeting.keep_audio
    ? "Kept"
    : meeting.audio_expires_at
      ? `Deleted ${shortDate(meeting.audio_expires_at)} (${daysLeft(meeting.audio_expires_at)} days)`
      : "Deleted soon";
  return (
    <span className="nt-audio-prop" title="Audio is deleted 7 days after the meeting unless you keep it. The transcript and summary stay.">
      <Toggle checked={meeting.keep_audio} onChange={(keep) => onPatch({ keep_audio: keep })} label="Keep the audio" />
      <span>{note}</span>
    </span>
  );
}

export function Properties({ meeting, folders, onPatch, recordingMs }: Props) {
  const length = recordingMs !== null ? duration(recordingMs) : duration(meeting.duration_ms);
  return (
    <div className="nt-props">
      <Prop icon="calendar" label="Date">{when(meeting.created_at)}</Prop>
      <Prop icon="clock" label="Length">{length}</Prop>
      <Prop icon="people" label="People">
        <Attendees names={meeting.attendees} onChange={(attendees) => onPatch({ attendees })} />
      </Prop>
      <Prop icon="folder" label="Folder">
        <Folder value={meeting.folder} folders={folders} onChange={(folder) => onPatch({ folder })} />
      </Prop>
      <Prop icon="mic" label="Keep audio">
        <Audio meeting={meeting} onPatch={onPatch} />
      </Prop>
    </div>
  );
}
