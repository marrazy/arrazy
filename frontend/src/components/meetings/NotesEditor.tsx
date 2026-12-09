// The notes box: plain markdown, made easy. A small toolbar for people who don't know markdown,
// lists that continue when you press Enter, Tab to indent, and a preview.
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { continueList, indent, toggleLinePrefix, wrap, type Edit } from "./editing";
import { Icon, type IconName } from "./icons";
import { Markdown } from "./Markdown";

type Props = {
  value: string;
  onChange: (value: string) => void;
  saveState: "idle" | "saving" | "saved" | "error";
  recording: boolean;
};

// Change the text through the browser's own typing, so Ctrl+Z still undoes it.
// Falls back to setting the value if the browser refuses.
function apply(area: HTMLTextAreaElement, edit: Edit, onChange: (v: string) => void) {
  const old = area.value;
  let pre = 0;
  while (pre < old.length && pre < edit.value.length && old[pre] === edit.value[pre]) pre++;
  let suf = 0;
  while (
    suf < old.length - pre && suf < edit.value.length - pre &&
    old[old.length - 1 - suf] === edit.value[edit.value.length - 1 - suf]
  ) suf++;
  const middle = edit.value.slice(pre, edit.value.length - suf);
  area.focus();
  area.setSelectionRange(pre, old.length - suf);
  const ok = document.execCommand(middle ? "insertText" : "delete", false, middle);
  if (!ok || area.value !== edit.value) onChange(edit.value);
  requestAnimationFrame(() => area.setSelectionRange(edit.start, edit.end));
}

const TOOLS: Array<{ icon: IconName; label: string; run: (v: string, s: number, e: number) => Edit }> = [
  { icon: "heading", label: "Heading", run: (v, s, e) => toggleLinePrefix(v, s, e, "## ") },
  { icon: "bold", label: "Bold", run: (v, s, e) => wrap(v, s, e, "**") },
  { icon: "list", label: "Bullet list", run: (v, s, e) => toggleLinePrefix(v, s, e, "- ") },
  { icon: "todo", label: "To-do list", run: (v, s, e) => toggleLinePrefix(v, s, e, "- [ ] ") },
];

export function NotesEditor({ value, onChange, saveState, recording }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);

  // Grow with the text, so the page scrolls instead of a small box
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, preview]);

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    const el = e.currentTarget;
    const { selectionStart: s, selectionEnd: end } = el;
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      const edit = continueList(el.value, s, end);
      if (edit) {
        e.preventDefault();
        apply(el, edit, onChange);
      }
    } else if (e.key === "Tab" && el.value.slice(el.value.lastIndexOf("\n", s - 1) + 1, s).match(/^\s*([-*+]|\d+[.)])\s/)) {
      // Tab only indents inside lists, so Tab still moves focus everywhere else
      e.preventDefault();
      apply(el, indent(el.value, s, end, e.shiftKey), onChange);
    } else if (e.key.toLowerCase() === "b" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      apply(el, wrap(el.value, s, end, "**"), onChange);
    }
  }

  const status = { idle: "", saving: "Saving…", saved: "Saved", error: "Not saved. Check your connection." }[saveState];

  return (
    <div className="nt-notes">
      <div className="nt-notes-bar">
        <div className="nt-toolbar" role="toolbar" aria-label="Formatting">
          {TOOLS.map((t) => (
            <button
              key={t.icon}
              type="button"
              className="nt-icon-btn"
              title={t.label}
              aria-label={t.label}
              disabled={preview}
              onMouseDown={(e) => e.preventDefault() /* keep the selection in the text */}
              onClick={() => {
                const el = area.current;
                if (el) apply(el, t.run(el.value, el.selectionStart, el.selectionEnd), onChange);
              }}
            >
              <Icon name={t.icon} />
            </button>
          ))}
        </div>
        <span className={`nt-save ${saveState}`} role="status">{status}</span>
        <button type="button" className="nt-chip-btn" onClick={() => setPreview((p) => !p)} aria-pressed={preview}>
          <Icon name={preview ? "pencil" : "eye"} size={14} />
          {preview ? "Edit" : "Preview"}
        </button>
      </div>
      {preview ? (
        value.trim() ? <Markdown>{value}</Markdown> : <p className="nt-empty-line">No notes yet.</p>
      ) : (
        <textarea
          ref={area}
          className="nt-notes-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={
            recording
              ? "Write anything you want the summary to know: names, numbers, what matters…"
              : "Write notes here. Type - and a space to start a list, or use the buttons above."
          }
          aria-label="Notes"
          spellCheck
        />
      )}
      <p className="nt-hint">Your notes are added to the summary as extra context.</p>
    </div>
  );
}
