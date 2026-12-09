// The three dialogs: the recording notice, settings, and "delete this meeting?".
import { useEffect, useState } from "react";
import { getTheme, setTheme, type ThemeChoice } from "../../lib/tools";
import { duration, money } from "./format";
import { Icon } from "./icons";
import type { MonthUsage, Settings, SummaryLanguage } from "./types";
import { Modal, Segmented } from "./ui";

export function ConsentDialog({ open, onCancel, onAccept }: { open: boolean; onCancel: () => void; onAccept: () => void }) {
  const [agreed, setAgreed] = useState(false);
  useEffect(() => setAgreed(false), [open]);
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title="Before you record"
      footer={
        <>
          <button type="button" className="nt-btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="nt-btn primary" disabled={!agreed} onClick={onAccept}>
            <Icon name="mic" /> Start recording
          </button>
        </>
      }
    >
      <p>
        <strong>Tell everyone in the meeting that you are recording, and check that they are okay with it.</strong> In
        many places it is against the law to record people without telling them.
      </p>
      <ul className="nt-dialog-list">
        <li>The audio is sent to OpenAI to write the transcript and summary. OpenAI does not use it to train models.</li>
        <li>Audio is deleted after 7 days, unless you turn on "Keep audio" for that meeting.</li>
        <li>The transcript, summary and notes stay until you delete the meeting.</li>
      </ul>
      <label className="nt-consent">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        I will tell people they are being recorded
      </label>
    </Modal>
  );
}

export function DeleteDialog({ open, title, onCancel, onConfirm }: { open: boolean; title: string; onCancel: () => void; onConfirm: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title="Delete this meeting?"
      footer={
        <>
          <button type="button" className="nt-btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="nt-btn danger" onClick={onConfirm}>
            <Icon name="trash" /> Delete for good
          </button>
        </>
      }
    >
      <p>
        <strong>{title || "Untitled meeting"}</strong> and its audio, transcript, summary and notes will be deleted. This
        can't be undone.
      </p>
    </Modal>
  );
}

const THEMES: Array<{ value: ThemeChoice; label: string }> = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const LANGS: Array<{ value: SummaryLanguage; label: string }> = [
  { value: "auto", label: "Same as meeting" },
  { value: "en", label: "English" },
  { value: "id", label: "Indonesian" },
];

export function SettingsDialog({
  open,
  onClose,
  settings,
  onSave,
  usage,
}: {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  onSave: (patch: Partial<Settings>) => void;
  usage: MonthUsage | null;
}) {
  const [theme, setThemeState] = useState<ThemeChoice>("system");
  useEffect(() => {
    if (open) setThemeState(getTheme());
  }, [open]);
  return (
    <Modal open={open} onClose={onClose} title="Settings">
      <div className="nt-setting">
        <div>
          <h3>Theme</h3>
          <p>How Meeting notes looks on this device.</p>
        </div>
        <Segmented label="Theme" value={theme} options={THEMES} onChange={(t) => (setTheme(t), setThemeState(t))} />
      </div>
      <div className="nt-setting">
        <div>
          <h3>Summary language</h3>
          <p>Meetings can mix English and Indonesian. Pick the language the summary is written in.</p>
        </div>
        <Segmented
          label="Summary language"
          value={settings.summary_language}
          options={LANGS}
          onChange={(summary_language) => onSave({ summary_language })}
        />
      </div>
      <div className="nt-setting">
        <div>
          <h3>This month</h3>
          <p>What processing your meetings cost, estimated from OpenAI's prices.</p>
        </div>
        {usage ? (
          <dl className="nt-usage">
            <div><dt>Meetings</dt><dd>{usage.meetings}</dd></div>
            <div><dt>Audio</dt><dd>{duration(usage.audio_seconds * 1000)}</dd></div>
            <div><dt>Cost</dt><dd>{money(usage.cost_usd)}</dd></div>
          </dl>
        ) : (
          <p className="nt-muted">Loading…</p>
        )}
      </div>
    </Modal>
  );
}
