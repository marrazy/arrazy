// The four album covers on the home page. They must be in the playlist, which has their cover images.
import { useEffect, useState } from "react";
import { getJSON, type Album, type Playlist } from "../lib/api";

export default function HomeAlbums({ links }: { links: string[] }) {
  const [albums, setAlbums] = useState<Album[]>([]);

  useEffect(() => {
    getJSON<Playlist>("/spotify/playlist", 15000)
      .then((d) => setAlbums(d.artists.flatMap((a) => a.albums)))
      .catch(() => {}); // the empty tiles stay
  }, []);

  return (
    <div className="four">
      {links.map((link) => {
        const url = link.split("?")[0];
        const album = albums.find((a) => a.url === url);
        return (
          <a className="cover" key={link} href={url} target="_blank" rel="noopener" aria-label={`${album?.title ?? "Album"} on Spotify`}>
            {album?.image && <img src={album.image} alt="" />}
          </a>
        );
      })}
    </div>
  );
}
