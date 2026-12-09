// Small building blocks shared by the Meeting notes screens: menus, dialogs and toasts.
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Icon } from "./icons";

// Close something when you click outside it or press Escape
export function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref, open, close]);
}

// A button that opens a small menu under it
export function Menu({
  label,
  button,
  className = "",
  align = "end",
  children,
}: {
  label: string;
  button: ReactNode;
  className?: string;
  align?: "start" | "end";
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useDismiss(box, open, close);
  return (
    <div className="nt-menu-wrap" ref={box}>
      <button
        type="button"
        className={className}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {button}
      </button>
      {open && (
        <div className={`nt-menu ${align}`} role="menu">
          {children(close)}
        </div>
      )}
    </div>
  );
}

export function MenuItem({
  icon,
  children,
  onClick,
  danger,
  disabled,
  hint,
}: {
  icon?: Parameters<typeof Icon>[0]["name"];
  children: ReactNode;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <button type="button" role="menuitem" className={`nt-menu-item ${danger ? "danger" : ""}`} onClick={onClick} disabled={disabled}>
      {icon && <Icon name={icon} />}
      <span className="nt-menu-text">
        {children}
        {hint && <small>{hint}</small>}
      </span>
    </button>
  );
}

// A dialog in the middle of the screen (a sheet from the bottom on phones)
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="nt-dialog"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose() /* a click on the dimmed backdrop */}
      aria-labelledby="nt-dialog-title"
    >
      {open && (
        <div className="nt-dialog-box">
          <header className="nt-dialog-head">
            <h2 id="nt-dialog-title">{title}</h2>
            <button type="button" className="nt-icon-btn" onClick={onClose} aria-label="Close">
              <Icon name="close" />
            </button>
          </header>
          <div className="nt-dialog-body">{children}</div>
          {footer && <footer className="nt-dialog-foot">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className="nt-switch" onClick={() => onChange(!checked)}>
      <span />
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="nt-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function useToast() {
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((message: string) => {
    setText(message);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setText(null), 2400);
  }, []);
  const node = text ? <div className="nt-toast" role="status">{text}</div> : null;
  return { show, node };
}
