// One meeting: a big editable title, the details row, then Notes, Summary and Transcript tabs.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { relative } from "./format";
import { Icon, type IconName } from "./icons";
import { NotesEditor } from "./NotesEditor";
import { Progress } from "./Progress";
import { Properties } from "./Properties";
import { RecordControls } from "./RecordControls";
import { SummaryView } from "./SummaryView";
import { TranscriptView } from "./TranscriptView";
import { PROCESSING, type Meeting, type MeetingPatch } from "./types";
import { Menu, MenuItem } from "./ui";
import type { RecorderState, Source } from "./useRecorder";

type Tab = "summary" | "notes" | "transcript";

export type MeetingPageProps = {
  meeting: Meeting;
  folders: string[];
  saveState: "idle" | "saving" | "saved" | "error";
  onPatch: (patch: MeetingPatch, opts?: { debounce?: boolean }) => void;
  onDelete: () => void;
  onRetry: () => void;
  retrying: boolean;
  onCopy: (text: string, what: string) => void;
  onToggleTask: (offset: number) => void;
  // recording
  recorder: RecorderState;
  isRecordingHere: boolean;
  recordingElsewhere: boolean;
  source: Source;
  onSource: (s: Source) => void;
  tabAvailable: boolean;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
};

const TABS: Array<{ key: Tab; label: string; icon: IconName }> = [
  { key: "summary", label: "Summary", icon: "summary" },
  { key: "notes", label: "Notes", icon: "notes" },
  { key: "transcript", label: "Transcript", icon: "transcript" },
];

function Title({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      className="nt-title"
      rows={1}
      value={value}
      placeholder="Untitled meeting"
      aria-label="Meeting title"
      maxLength={200}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, " "))}
      onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
    />
  );
}

export function MeetingPage(p: MeetingPageProps) {
  const m = p.meeting;
  const [tab, setTab] = useState<Tab>(m.summary_markdown ? "summary" : "notes");

  // Open on Summary when there is one, and jump to it when processing finishes
  const lastStatus = useRef(m.status);
  useEffect(() => {
    if (lastStatus.current !== m.status && m.status === "done" && m.summary_markdown) setTab("summary");
    lastStatus.current = m.status;
  }, [m.status, m.summary_markdown]);

  const busy = PROCESSING.includes(m.status);
  const canRecord = m.status === "draft" || m.status === "recording";

  return (
    <article className="nt-page">
      <div className="nt-page-tools">
        <span className="nt-edited">{m.updated_at && `Edited ${relative(m.updated_at)}`}</span>
        <Menu label="More" className="nt-icon-btn" button={<Icon name="more" />}>
          {(close) => (
            <>
              <MenuItem icon="copy" disabled={!m.summary_markdown} onClick={() => (p.onCopy(m.summary_markdown ?? "", "Summary"), close())}>
                Copy summary
              </MenuItem>
              <MenuItem icon="retry" disabled={m.status !== "failed"} onClick={() => (p.onRetry(), close())}>
                Try processing again
              </MenuItem>
              <MenuItem icon="trash" danger disabled={p.isRecordingHere} onClick={() => (p.onDelete(), close())} hint="Removes the audio, transcript, summary and notes">
                Delete meeting
              </MenuItem>
            </>
          )}
        </Menu>
      </div>

      <header className="nt-head">
        <Title value={m.title} onChange={(title) => p.onPatch({ title }, { debounce: true })} />
        <Properties meeting={m} folders={p.folders} onPatch={(patch) => p.onPatch(patch)} recordingMs={p.isRecordingHere ? p.recorder.elapsedMs : null} />
      </header>

      <Progress meeting={m} onRetry={p.onRetry} retrying={p.retrying} />

      <div className="nt-tabrow">
        <div className="nt-tabs" role="tablist" aria-label="Meeting views">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`tab-${t.key}`}
              aria-selected={tab === t.key}
              aria-controls="nt-tabpanel"
              onClick={() => setTab(t.key)}
            >
              <Icon name={t.icon} size={15} />
              {t.label}
              {t.key === "summary" && busy && <span className="nt-tab-dot" aria-label="(working)" />}
            </button>
          ))}
        </div>
        {(canRecord || p.isRecordingHere) && (
          <div className="nt-actions">
            <RecordControls
              recorder={p.isRecordingHere ? p.recorder : { ...p.recorder, status: "idle" }}
              source={p.source}
              onSource={p.onSource}
              tabAvailable={p.tabAvailable}
              onStart={p.onStart}
              onPause={p.onPause}
              onResume={p.onResume}
              onStop={p.onStop}
              disabled={p.recordingElsewhere}
              label={p.recordingElsewhere ? "Another meeting is recording" : undefined}
            />
          </div>
        )}
      </div>

      <div className="nt-panel" role="tabpanel" id="nt-tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "notes" && (
          <NotesEditor
            value={m.notes}
            onChange={(notes) => p.onPatch({ notes }, { debounce: true })}
            saveState={p.saveState}
            recording={p.isRecordingHere}
          />
        )}
        {tab === "summary" && <SummaryView meeting={m} onToggleTask={p.onToggleTask} onCopy={p.onCopy} />}
        {tab === "transcript" && (
          <TranscriptView
            meeting={m}
            onCopy={p.onCopy}
            onRenameSpeaker={(id, name) => p.onPatch({ speaker_names: { [id]: name } })}
          />
        )}
      </div>
    </article>
  );
}
