// The left side: search, the big "New meeting note" button, and every meeting grouped by date.
import { useEffect, useMemo, useRef } from "react";
import { group, time } from "./format";
import { Icon, Spinner } from "./icons";
import { PROCESSING, type MeetingListItem } from "./types";

type Props = {
  meetings: MeetingListItem[] | null; // null while loading
  selectedId: string | null;
  query: string;
  onQuery: (q: string) => void;
  onSelect: (id: string) => void;
  onNew: () => void;
  creating: boolean;
  onSettings: () => void;
  onHide: () => void;
  email: string;
  onLogout: () => void;
};

function StatusMark({ status }: { status: MeetingListItem["status"] }) {
  if (status === "recording") return <span className="nt-rec-dot" title="Recording" />;
  if (PROCESSING.includes(status)) return <span title="Working on it"><Spinner size={12} /></span>;
  if (status === "failed") return <span className="nt-fail-mark" title="Needs attention"><Icon name="alert" size={13} /></span>;
  return null;
}

export function Sidebar(p: Props) {
  const search = useRef<HTMLInputElement>(null);
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

  // Ctrl+K (Cmd+K on a Mac) jumps to search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const groups = useMemo(() => {
    const q = p.query.trim().toLowerCase();
    const shown = (p.meetings ?? []).filter(
      (m) => !q || (m.title || "Untitled meeting").toLowerCase().includes(q) || (m.folder ?? "").toLowerCase().includes(q),
    );
    const out: Array<{ name: string; items: MeetingListItem[] }> = [];
    for (const m of shown) {
      const name = group(m.created_at);
      const last = out.at(-1);
      if (last?.name === name) last.items.push(m);
      else out.push({ name, items: [m] });
    }
    return out;
  }, [p.meetings, p.query]);

  return (
    <nav className="nt-side" aria-label="Meetings">
      <div className="nt-side-top">
        <a className="nt-brand" href="/tools/" title="All tools">
          <span className="nt-brand-mark" aria-hidden="true"><Icon name="mic" size={14} /></span>
          Meeting notes
        </a>
        <button type="button" className="nt-icon-btn" onClick={p.onHide} aria-label="Hide sidebar" title="Hide sidebar">
          <Icon name="sidebar" />
        </button>
      </div>

      <label className="nt-search">
        <Icon name="search" />
        <input
          ref={search}
          type="search"
          placeholder="Search meetings"
          value={p.query}
          onChange={(e) => p.onQuery(e.target.value)}
          aria-label="Search meetings"
        />
        <kbd>{isMac ? "⌘K" : "Ctrl K"}</kbd>
      </label>

      <button type="button" className="nt-new" onClick={p.onNew} disabled={p.creating}>
        {p.creating ? <Spinner /> : <Icon name="plus" />}
        New meeting note
      </button>

      <div className="nt-side-list">
        {p.meetings === null ? (
          <div className="nt-side-skel" aria-label="Loading meetings">
            <span /><span /><span />
          </div>
        ) : groups.length === 0 ? (
          <p className="nt-side-empty">{p.query ? "No meetings match your search." : "No meetings yet."}</p>
        ) : (
          groups.map((g) => (
            <section key={g.name}>
              <h3 className="nt-side-label">{g.name}</h3>
              <ul>
                {g.items.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      className="nt-side-item"
                      aria-current={m.id === p.selectedId ? "page" : undefined}
                      onClick={() => p.onSelect(m.id)}
                    >
                      <span className="nt-side-title">{m.title || "Untitled meeting"}</span>
                      <StatusMark status={m.status} />
                      <span className="nt-side-time">{time(m.created_at)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      <div className="nt-side-foot">
        <button type="button" className="nt-side-link" onClick={p.onSettings}>
          <Icon name="settings" /> Settings
        </button>
        <div className="nt-account">
          <span className="nt-avatar" aria-hidden="true">{p.email.slice(0, 1).toUpperCase()}</span>
          <span className="nt-email" title={p.email}>{p.email}</span>
          <button type="button" className="nt-icon-btn" onClick={p.onLogout} aria-label="Log out" title="Log out">
            <Icon name="logout" />
          </button>
        </div>
      </div>
    </nav>
  );
}
