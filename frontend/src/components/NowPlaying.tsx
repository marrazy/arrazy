// "Currently listening to <song> by <artist>" on the home page, with the small Spotify cards.
// Loads from api.arrazy.com and refreshes every minute. Falls back to sample data if the API fails.
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { getJSON, type NowPlaying as Song } from "../lib/api";
import { sampleNowPlaying } from "../data/sample";

type Kind = "song" | "artist";

const Bars = () => <span className="eq" aria-hidden="true"><i /><i /><i /></span>;

function ago(since: number, now: number) {
  const s = Math.max(0, Math.round((now - since) / 1000));
  return s < 60 ? `${s}s ago` : `${Math.round(s / 60)}m ago`;
}

export default function NowPlaying() {
  const [song, setSong] = useState<Song | null>(null);
  const [fetchedAt, setFetchedAt] = useState(0);
  const [now, setNow] = useState(0);
  const [card, setCard] = useState<{ kind: Kind; left: number; top: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const byMouse = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Load now, then every minute
  useEffect(() => {
    let alive = true;
    async function load() {
      const next = await getJSON<Song>("/spotify/now-playing").catch(() => null);
      if (!alive) return;
      if (next?.title) {
        setSong(next);
        setFetchedAt(Date.now());
      } else {
        setSong((s) => s ?? sampleNowPlaying);
      }
    }
    load();
    const every = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(every); clearTimeout(closeTimer.current); };
  }, []);

  // While a card is open: tick the "Fetched Xs ago" text, and close on Escape or a click outside
  useEffect(() => {
    if (!card) return;
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const onDown = (e: Event) => !box.current?.contains(e.target as Node) && setCard(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setCard(null);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      clearInterval(tick);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [card]);

  if (!song) return <p className="muted" role="status"><em>Checking what's playing…</em></p>;

  function open(kind: Kind, el: HTMLElement, toggle: boolean) {
    clearTimeout(closeTimer.current);
    if (card?.kind === kind) return toggle ? setCard(null) : undefined;
    const room = box.current!.clientWidth;
    const left = Math.max(0, Math.min(el.offsetLeft, room - Math.min(340, room)));
    setCard({ kind, left, top: el.offsetTop + el.offsetHeight + 12 });
  }
  // A short wait before closing, so the mouse can cross the gap into the card
  const closeSoon = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setCard(null), 220);
  };

  // A mouse opens the card on hover. A tap or the keyboard opens and closes it on click.
  // A plain function, not a component, so the buttons aren't rebuilt (and re-hovered) on every render.
  const pick = (kind: Kind, text: string | null) => (
    <button
      className="pick"
      type="button"
      aria-expanded={card?.kind === kind}
      onClick={(e: MouseEvent<HTMLElement>) => open(kind, e.currentTarget, !byMouse.current || e.detail === 0)}
      onPointerEnter={(e) => {
        byMouse.current = e.pointerType === "mouse";
        if (byMouse.current) open(kind, e.currentTarget, false);
      }}
      onPointerLeave={closeSoon}
    >
      {text}
    </button>
  );

  const isSong = card?.kind === "song";
  const [label, image, name, url] = isSong
    ? [song.playing ? "Now playing" : "Last played", song.album_art, song.title, song.url]
    : ["Artist", song.artist_image, song.artist, song.artist_url];

  return (
    <div className="now" ref={box}>
      <p className="muted">
        {song.playing && <Bars />}
        <em>{song.playing ? "Currently listening to" : "Was listening to"} {pick("song", song.title)} by {pick("artist", song.artist)}</em>
      </p>
      {card && (
        <div
          className="np-card"
          role="dialog"
          aria-label={label}
          style={{ left: card.left, top: card.top }}
          onPointerEnter={() => clearTimeout(closeTimer.current)}
          onPointerLeave={closeSoon}
        >
          <p className="np-title">{isSong && song.playing && <Bars />}{label}</p>
          <div className="np-row">
            <div className={isSong ? "np-img" : "np-img round"}>{image && <img src={image} alt="" />}</div>
            <div>
              <p className="np-title">{name}</p>
              {isSong && <p className="muted">{song.artist}</p>}
              {url && <a className="np-link" href={url} target="_blank" rel="noopener">Open in Spotify ↗</a>}
            </div>
          </div>
          <p className="np-foot">via Spotify · {fetchedAt ? `Fetched ${ago(fetchedAt, now)}` : "sample data"}</p>
        </div>
      )}
    </div>
  );
}
