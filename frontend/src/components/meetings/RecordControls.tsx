// The main button. Idle: "Start transcribing", with a menu to pick the sound source.
// Recording: the time, a sound meter, pause and stop.
import { clock } from "./format";
import { Icon, Spinner } from "./icons";
import { Menu, MenuItem } from "./ui";
import type { RecorderState, Source } from "./useRecorder";

type Props = {
  recorder: RecorderState;
  source: Source;
  onSource: (s: Source) => void;
  tabAvailable: boolean;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  disabled?: boolean;
  label?: string;
};

function Meter({ level }: { level: number }) {
  // Five bars, each a bit less sensitive than the last
  return (
    <span className="nt-meter" aria-hidden="true">
      {[0.9, 1.3, 1.6, 1.2, 0.8].map((gain, i) => (
        <i key={i} style={{ transform: `scaleY(${Math.min(1, 0.15 + level * gain)})` }} />
      ))}
    </span>
  );
}

export function RecordControls(p: Props) {
  const r = p.recorder;
  if (r.status === "idle" || r.status === "starting") {
    return (
      <div className="nt-split">
        <button type="button" className="nt-btn primary" onClick={p.onStart} disabled={p.disabled || r.status === "starting"}>
          {r.status === "starting" ? <Spinner /> : <Icon name="mic" />}
          {p.label ?? "Start transcribing"}
        </button>
        <Menu label="Choose what to record" className="nt-btn primary nt-split-arrow" button={<Icon name="chevron" />}>
          {(close) => (
            <>
              <MenuItem icon={p.source === "mic" ? "check" : "mic"} onClick={() => (p.onSource("mic"), close())} hint="For meetings in a room">
                Microphone
              </MenuItem>
              <MenuItem
                icon={p.source === "mic+tab" ? "check" : "tab"}
                disabled={!p.tabAvailable}
                onClick={() => (p.onSource("mic+tab"), close())}
                hint={p.tabAvailable ? "For online meetings. You pick the tab next." : "Needs Chrome or Edge on a computer"}
              >
                Microphone and a browser tab
              </MenuItem>
            </>
          )}
        </Menu>
      </div>
    );
  }
  const paused = r.status === "paused";
  const stopping = r.status === "stopping";
  return (
    <div className={`nt-recbar ${paused ? "paused" : ""}`} role="group" aria-label="Recording">
      <span className="nt-rec-dot" aria-hidden="true" />
      <span className="nt-rec-time" aria-live="off">{clock(r.elapsedMs)}</span>
      {paused ? <span className="nt-small nt-muted">Paused</span> : <Meter level={r.level} />}
      <button type="button" className="nt-icon-btn" onClick={paused ? p.onResume : p.onPause} disabled={stopping} aria-label={paused ? "Resume" : "Pause"} title={paused ? "Resume" : "Pause"}>
        <Icon name={paused ? "play" : "pause"} />
      </button>
      <button type="button" className="nt-btn stop" onClick={p.onStop} disabled={stopping}>
        {stopping ? <Spinner /> : <Icon name="stop" />} Stop
      </button>
    </div>
  );
}
