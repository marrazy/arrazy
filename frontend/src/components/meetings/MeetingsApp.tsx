// Meeting notes at arrazy.com/tools/meetings: the whole tool. It keeps the list, the open meeting
// and the recorder, and passes them down to the sidebar and the meeting page.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { logout, onLogin } from "../../lib/tools";
import type { MeetingsApi } from "./api";
import { ConsentDialog, DeleteDialog, SettingsDialog } from "./dialogs";
import { toggleTask } from "./editing";
import { createFakeApi } from "./fake";
import { Icon, Spinner } from "./icons";
import { MeetingPage } from "./MeetingPage";
import { RecordControls } from "./RecordControls";
import { Sidebar } from "./Sidebar";
import { PROCESSING, type Meeting, type MeetingListItem, type MeetingPatch, type MonthUsage, type Settings } from "./types";
import { useToast } from "./ui";
import { canCaptureTab, useRecorder, type Source } from "./useRecorder";

const SAVE_DELAY = 700; // ms of no typing before notes and titles are saved
const POLL_EVERY = 2000; // ms between checks while a meeting is processing

const idFromUrl = () => new URLSearchParams(location.search).get("m");

function setUrl(id: string | null, replace = false) {
  const url = new URL(location.href);
  if (id) url.searchParams.set("m", id);
  else url.searchParams.delete("m");
  history[replace ? "replaceState" : "pushState"](null, "", url);
}

const listItem = (m: Meeting): MeetingListItem => ({
  id: m.id, title: m.title, created_at: m.created_at, status: m.status, folder: m.folder, duration_ms: m.duration_ms,
});

// Apply a change locally before the server answers, so typing never waits on the network
function merge(m: Meeting, patch: MeetingPatch): Meeting {
  const { speaker_names, ...fields } = patch;
  const next = { ...m, ...fields };
  if (speaker_names) {
    next.speakers = m.speakers.map((s) => (s.id in speaker_names ? { ...s, display_name: speaker_names[s.id] } : s));
  }
  return next;
}

export default function MeetingsApp(props: { api?: MeetingsApi }) {
  // Made once, so the same backend (and in phase 1 the same fake data) is used for the whole visit
  const [api] = useState(() => props.api ?? createFakeApi());
  const [email, setEmail] = useState("");
  const [meetings, setMeetings] = useState<MeetingListItem[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState(false); // phone: sidebar open over the page
  const [sideHidden, setSideHidden] = useState(() => localStorage.getItem("meetings-side") === "hidden");
  const [settings, setSettings] = useState<Settings>({ summary_language: "auto", consent_seen: false });
  const [usage, setUsage] = useState<MonthUsage | null>(null);
  const [dialog, setDialog] = useState<null | "consent" | "settings" | "delete">(null);
  const [creating, setCreating] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [source, setSourceState] = useState<Source>(() => (localStorage.getItem("meetings-source") === "mic+tab" && canCaptureTab() ? "mic+tab" : "mic"));
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const recorder = useRecorder();
  const { show: showToast, node: toastNode } = useToast();
  const tabAvailable = useMemo(canCaptureTab, []);

  // ---------- loading ----------

  const refreshList = useCallback(async () => {
    try {
      setMeetings(await api.list());
    } catch {
      setLoadError("Could not load your meetings. Check your connection and reload the page.");
    }
  }, [api]);

  const open = useCallback(
    async (id: string | null, opts: { push?: boolean } = {}) => {
      setDrawer(false);
      setSelectedId(id);
      if (opts.push !== false) setUrl(id);
      if (!id) return setMeeting(null);
      setMeeting((m) => (m?.id === id ? m : null));
      try {
        setMeeting(await api.get(id));
      } catch {
        setMeeting(null);
        setSelectedId(null);
        setUrl(null, true);
        showToast("That meeting doesn't exist any more.");
      }
    },
    [api, showToast],
  );

  useEffect(() => {
    onLogin((user) => {
      setEmail(user.email);
      void refreshList();
      void api.getSettings().then(setSettings).catch(() => {});
      void open(idFromUrl(), { push: false });
    });
    const onPop = () => void open(idFromUrl(), { push: false });
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // While a meeting is being processed, check on it until it is done or failed
  const status = meeting?.status;
  useEffect(() => {
    if (!meeting || !status || !PROCESSING.includes(status)) return;
    const id = meeting.id;
    const timer = window.setInterval(async () => {
      const fresh = await api.get(id).catch(() => null);
      if (!fresh) return;
      setMeeting((m) => (m?.id === id ? { ...fresh, notes: m.notes, title: m.title } : m));
      setMeetings((list) => list?.map((x) => (x.id === id ? listItem(fresh) : x)) ?? list);
    }, POLL_EVERY);
    return () => window.clearInterval(timer);
  }, [api, meeting?.id, status]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- saving ----------

  const pending = useRef<{ id: string; patch: MeetingPatch } | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);

  const flush = useCallback(async () => {
    window.clearTimeout(saveTimer.current);
    const job = pending.current;
    if (!job) return;
    pending.current = null;
    setSaveState("saving");
    // New changes can arrive while this save is on its way, so read them fresh after the await
    const waiting = () => pending.current;
    try {
      const saved = await api.update(job.id, job.patch);
      setSaveState(waiting() ? "saving" : "saved");
      setMeeting((m) => (m?.id === saved.id ? { ...m, updated_at: saved.updated_at, audio_expires_at: saved.audio_expires_at } : m));
    } catch {
      setSaveState("error");
      // put it back so the next change tries again (unless the user moved on to another meeting)
      const newer = waiting();
      pending.current = newer && newer.id !== job.id ? newer : { id: job.id, patch: { ...job.patch, ...newer?.patch } };
    }
  }, [api]);

  const patch = useCallback(
    (change: MeetingPatch, opts: { debounce?: boolean } = {}) => {
      if (!meeting) return;
      const id = meeting.id;
      setMeeting((m) => (m && m.id === id ? merge(m, change) : m));
      if ("title" in change || "folder" in change) {
        setMeetings((list) => list?.map((x) => (x.id === id ? { ...x, ...("title" in change ? { title: change.title! } : {}), ...("folder" in change ? { folder: change.folder ?? null } : {}) } : x)) ?? list);
      }
      if (pending.current && pending.current.id !== id) void flush();
      const before = pending.current?.patch ?? {};
      const speaker_names = change.speaker_names ? { ...before.speaker_names, ...change.speaker_names } : before.speaker_names;
      pending.current = { id, patch: { ...before, ...change, ...(speaker_names ? { speaker_names } : {}) } };
      window.clearTimeout(saveTimer.current);
      if (opts.debounce) {
        setSaveState("saving");
        saveTimer.current = window.setTimeout(() => void flush(), SAVE_DELAY);
      } else {
        void flush();
      }
    },
    [meeting, flush],
  );

  // Save what is waiting before switching meeting or leaving the page
  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [flush]);

  // ---------- actions ----------

  const newMeeting = useCallback(async (): Promise<Meeting | null> => {
    setCreating(true);
    try {
      await flush();
      const m = await api.create();
      setMeetings((list) => [listItem(m), ...(list ?? [])]);
      setMeeting(m);
      setSelectedId(m.id);
      setUrl(m.id);
      setDrawer(false);
      return m;
    } catch {
      showToast("Could not make a new meeting. Try again.");
      return null;
    } finally {
      setCreating(false);
    }
  }, [api, flush, showToast]);

  const beginRecording = useCallback(async () => {
    const target = meeting && meeting.status === "draft" ? meeting : await newMeeting();
    if (!target) return;
    const ok = await recorder.start(target.id, source);
    if (!ok) return;
    setRecordingId(target.id);
    const m = await api.startRecording(target.id);
    setMeeting((cur) => (cur?.id === m.id ? { ...cur, status: m.status } : cur));
    setMeetings((list) => list?.map((x) => (x.id === m.id ? { ...x, status: m.status } : x)) ?? list);
  }, [api, meeting, newMeeting, recorder, source]);

  const start = useCallback(() => {
    if (!settings.consent_seen) return setDialog("consent");
    void beginRecording();
  }, [settings.consent_seen, beginRecording]);

  const acceptConsent = useCallback(async () => {
    setDialog(null);
    setSettings((s) => ({ ...s, consent_seen: true }));
    void api.saveSettings({ consent_seen: true }).catch(() => {});
    await beginRecording();
  }, [api, beginRecording]);

  const stop = useCallback(async () => {
    const id = recordingId;
    const ms = await recorder.stop();
    setRecordingId(null);
    if (!id) return;
    await flush();
    const m = await api.finishRecording(id, ms);
    setMeeting((cur) => (cur?.id === id ? { ...m, notes: cur.notes, title: cur.title } : cur));
    setMeetings((list) => list?.map((x) => (x.id === id ? listItem(m) : x)) ?? list);
  }, [api, flush, recorder, recordingId]);

  const retry = useCallback(async () => {
    if (!meeting) return;
    setRetrying(true);
    try {
      const m = await api.retry(meeting.id);
      setMeeting(m);
      setMeetings((list) => list?.map((x) => (x.id === m.id ? listItem(m) : x)) ?? list);
    } catch {
      showToast("Could not start again. Try in a moment.");
    } finally {
      setRetrying(false);
    }
  }, [api, meeting, showToast]);

  const remove = useCallback(async () => {
    if (!meeting) return;
    setDialog(null);
    const id = meeting.id;
    pending.current = pending.current?.id === id ? null : pending.current;
    try {
      await api.remove(id);
      setMeetings((list) => list?.filter((x) => x.id !== id) ?? list);
      await open(null);
      showToast("Meeting deleted");
    } catch {
      showToast("Could not delete the meeting. Try again.");
    }
  }, [api, meeting, open, showToast]);

  const copy = useCallback(
    async (text: string, what: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(`${what} copied`);
      } catch {
        showToast("Your browser blocked copying.");
      }
    },
    [showToast],
  );

  const openSettings = useCallback(() => {
    setDialog("settings");
    setDrawer(false);
    setUsage(null);
    void api.monthUsage().then(setUsage).catch(() => {});
  }, [api]);

  const saveSettings = useCallback(
    (change: Partial<Settings>) => {
      setSettings((s) => ({ ...s, ...change }));
      void api.saveSettings(change).catch(() => showToast("Could not save the setting."));
    },
    [api, showToast],
  );

  const hideSide = (hidden: boolean) => {
    setSideHidden(hidden);
    localStorage.setItem("meetings-side", hidden ? "hidden" : "shown");
  };

  const setSource = (s: Source) => {
    setSourceState(s);
    localStorage.setItem("meetings-source", s);
  };

  const folders = useMemo(
    () => [...new Set((meetings ?? []).map((m) => m.folder).filter((f): f is string => Boolean(f)))].sort(),
    [meetings],
  );

  const recorderProps = {
    recorder: recorder.state,
    source,
    onSource: setSource,
    tabAvailable,
    onStart: start,
    onPause: recorder.pause,
    onResume: recorder.resume,
    onStop: () => void stop(),
  };

  // ---------- layout ----------

  return (
    <div className={`nt-app ${sideHidden ? "side-hidden" : ""} ${drawer ? "drawer-open" : ""}`}>
      <div className="nt-side-wrap">
        <Sidebar
          meetings={meetings}
          selectedId={selectedId}
          query={query}
          onQuery={setQuery}
          onSelect={(id) => void flush().then(() => open(id))}
          onNew={() => void newMeeting()}
          creating={creating}
          onSettings={openSettings}
          onHide={() => (drawer ? setDrawer(false) : hideSide(true))}
          email={email}
          onLogout={() => void logout()}
        />
      </div>
      <button type="button" className="nt-scrim" aria-label="Close the menu" tabIndex={-1} onClick={() => setDrawer(false)} />

      <div className="nt-main">
        <div className="nt-topbar">
          <button type="button" className="nt-icon-btn nt-show-drawer" onClick={() => setDrawer(true)} aria-label="Open the menu">
            <Icon name="menu" />
          </button>
          {sideHidden && (
            <button type="button" className="nt-icon-btn nt-show-side" onClick={() => hideSide(false)} aria-label="Show sidebar" title="Show sidebar">
              <Icon name="sidebar" />
            </button>
          )}
          <nav className="nt-crumbs" aria-label="Breadcrumb">
            <button type="button" onClick={() => void flush().then(() => open(null))}>Meeting notes</button>
            {meeting?.folder && (<><span aria-hidden="true">/</span><span>{meeting.folder}</span></>)}
            {meeting && (<><span aria-hidden="true">/</span><span className="nt-crumb-now">{meeting.title || "Untitled meeting"}</span></>)}
          </nav>
          {recordingId && recordingId !== selectedId && (
            <button type="button" className="nt-rec-pill" onClick={() => void open(recordingId)}>
              <span className="nt-rec-dot" /> Recording · back to it
            </button>
          )}
        </div>

        {loadError ? (
          <div className="nt-empty"><Icon name="alert" size={22} /><p>{loadError}</p></div>
        ) : selectedId && !meeting ? (
          <div className="nt-empty" aria-busy="true"><Spinner size={18} /></div>
        ) : meeting ? (
          <MeetingPage
            key={meeting.id}
            meeting={meeting}
            folders={folders}
            saveState={saveState}
            onPatch={patch}
            onDelete={() => setDialog("delete")}
            onRetry={() => void retry()}
            retrying={retrying}
            onCopy={(t, w) => void copy(t, w)}
            onToggleTask={(offset) => meeting.summary_markdown && patch({ summary_markdown: toggleTask(meeting.summary_markdown, offset) })}
            isRecordingHere={recordingId === meeting.id}
            recordingElsewhere={recordingId !== null && recordingId !== meeting.id}
            {...recorderProps}
          />
        ) : (
          <section className="nt-home">
            <span className="nt-home-mark" aria-hidden="true"><Icon name="mic" size={26} /></span>
            <h1>Meeting notes</h1>
            <p>Record a meeting and get a transcript and a clear summary, with decisions and action items. Works in English, Indonesian, or both mixed.</p>
            <div className="nt-home-actions">
              <RecordControls
                {...recorderProps}
                recorder={recorder.state.status === "starting" ? recorder.state : { ...recorder.state, status: "idle" }}
                disabled={recorder.active || creating}
                label={recordingId ? "Another meeting is recording" : undefined}
              />
              <button type="button" className="nt-btn" onClick={() => void newMeeting()} disabled={creating}>
                <Icon name="plus" /> New meeting note
              </button>
            </div>
            <ol className="nt-how">
              <li><strong>Record</strong> in the room, or capture an online meeting's tab in Chrome or Edge.</li>
              <li><strong>Write notes</strong> while you listen, if you like. They help the summary.</li>
              <li><strong>Read the summary</strong> a minute or two after you stop.</li>
            </ol>
          </section>
        )}
      </div>

      <ConsentDialog open={dialog === "consent"} onCancel={() => setDialog(null)} onAccept={() => void acceptConsent()} />
      <SettingsDialog open={dialog === "settings"} onClose={() => setDialog(null)} settings={settings} onSave={saveSettings} usage={usage} />
      <DeleteDialog open={dialog === "delete"} title={meeting?.title ?? ""} onCancel={() => setDialog(null)} onConfirm={() => void remove()} />
      {toastNode}
    </div>
  );
}
