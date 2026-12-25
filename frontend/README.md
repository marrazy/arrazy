# arrazy.com frontend

Built with [Astro](https://astro.build). Pages are made into plain HTML files at build time,
and Nginx serves them. The live Spotify parts are small React components.

## Run it on your computer

```bash
npm install
npm run dev        # http://localhost:5173, reloads when you save
npm run build      # makes the final site in dist/
npm run check      # checks types and finds mistakes
```

By default the site talks to the live API. To use a backend running on your computer,
make a file called `.env` in this folder with:

```
PUBLIC_API_URL=http://127.0.0.1:8000/v1
```

## Where things live

| To change | Edit |
| --- | --- |
| Name, email, links, API address, time zone | `src/config.ts` |
| Home, Work, Projects, Writings, Playlist | The site dashboard at `/tools/site/` (see below). It saves to `src/data/*.json`, `src/content/writings/` and `backend/src/api/data/playlist.json` |
| Colours, fonts, spacing | `src/styles/global.css` |
| Sidebar menu | `NAV` in `src/config.ts` |
| Tools (behind the login) | `src/pages/tools/`, with the login in `src/layouts/Tools.astro` |

## Add a post

The easiest way is the site dashboard (`/tools/site/`, Writings). To do it by hand, make a new file in `src/content/writings/`. The file name becomes the address,
so `my-first-post.md` opens at `/writings/my-first-post/`.

```md
---
title: My first post
lede: One line that sums it up.
tag: Engineering
date: 2026-11-20
image: ./images/my-first-post.jpg
---

Write the post here in Markdown.
```

- Leave out `date` to show "Coming soon".
- Leave out `image` to show an empty frame. Put images in `src/content/writings/images/`.
- Posts are sorted newest first, and the № numbers update by themselves.

## Add photos to Life

Photos live in Cloudflare R2 (bucket `arrazy-photos`, served at https://img.arrazy.com), not in this repo.
Each folder in the bucket is a city: `jakarta/IMG_0808.jpg` shows under Jakarta, and `hong-kong/`
shows as "Hong Kong" with its own page at `/life/hong-kong/`. Photos are shown and numbered in file
name order (numbers compared as numbers), so name files `01-...`, `02-...` to control the order.
Cloudflare resizes and converts them on the fly, so upload the originals.

**1. Upload**

- **Cloudflare dashboard** (works from a phone too): R2 → `arrazy-photos` → open or create the city
  folder → Upload.
- **From your computer**, with the AWS CLI and an `r2` profile that has your R2 keys
  (`aws configure --profile r2`, region `auto`):

  ```bash
  aws s3 sync ./photos/sydney s3://arrazy-photos/sydney \
    --profile r2 --endpoint-url https://<account-id>.r2.cloudflarestorage.com
  ```

**2. Sync**

The site only knows about photos listed in `src/data/photos.json`. To update it:

- **GitHub** (website or app): Actions → **Sync photos** → Run workflow. It updates `photos.json`,
  commits it to `main`, and starts the Frontend deploy. If nothing changed, it stops there.
- **Locally**: `npm run photos`, then commit `src/data/photos.json` yourself. This needs
  `R2_ENDPOINT`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` (and optionally `R2_BUCKET`)
  in `frontend/.env`, which git and Docker both ignore.

Only new or changed photos are downloaded (to read their size), so syncing stays quick.
Deleting a photo from R2 removes it from the site on the next sync.

## Add a tool to /tools

`/tools` is only for people with an account. There is no sign-up page.

1. Make `src/pages/tools/<name>.astro` that wraps its content in `<Tools title="…" tool="<id>">`.
   The layout shows the login, and keeps the content hidden until you are logged in to an
   account that may use this tool.
2. List it, with the same id, in the `tools` array in `src/pages/tools/index.astro`.
3. Add the id and name to `TOOLS` in `backend/src/api/access.py`, so it shows up in the account manager.
4. Anyone can read the HTML of a static page, so keep private data and actions in the backend,
   on a router with `dependencies=[Depends(require_tool("<id>"))]` from `api/access.py`. Call them with
   `fetch(SITE.api + path, { credentials: "include" })` so the login cookie is sent.

### Accounts

Admins can use every tool and manage accounts at `/tools/accounts/`: make accounts, choose which
tools each person can use, set a new password, turn an account off, or delete it.
Everyone else only sees the tools an admin gave them.

Make yourself an admin once, on the server. If you already have an account it keeps its password:

```bash
cd ~/deploy && docker compose exec -w /app/src backend python -m api.create_user --admin you@example.com
```

You can still make a normal account there too (it asks for the password, at least 12 characters).
It can't use any tool until you give it one at `/tools/accounts/`:

```bash
cd ~/deploy && docker compose exec -w /app/src backend python -m api.create_user friend@example.com
```

Admins can only be made on the server, and the website can't turn off or delete an admin,
so you can't lock yourself out by mistake.

### Site dashboard

`/tools/site/` (admins only) edits the home page, work, projects, writings and playlist.
Each save is a commit on `main` made with your GitHub token, and the site rebuilds by itself in
about 2 minutes. Every change is in the git history, so you can undo anything there.

Set it up once:

1. On GitHub: Settings → Developer settings → Fine-grained tokens → Generate new token.
   Only this repository, with **Contents: Read and write**.
2. Add `GITHUB_TOKEN=<the token>` to `~/deploy/backend.env` on the server, then
   `cd ~/deploy && docker compose up -d backend`.

In text, write `[words](https://...)` for a link. On the home page, `{avatar}` shows your photo,
`{time}` the live clock, and a paragraph with only `{spotify}` shows the live music line.

To test the login locally, use `PUBLIC_API_URL=http://localhost:8000/v1`, not `127.0.0.1`.
The browser only sends the login cookie when both addresses use the same name.

## Add albums to Playlist

Use the site dashboard (`/tools/site/`, Playlist), or paste Spotify album links into `backend/src/api/data/playlist.json` yourself.

## Versions

The site has one version number, in `frontend/package.json` and `backend/pyproject.toml` (keep them
the same). Bump it in each pull request: the last number for a fix (1.1.0 → 1.1.1), the middle for a
new feature (1.1.0 → 1.2.0). When it changes on `main`, GitHub tags a release by itself (`.github/workflows/release.yml`).
