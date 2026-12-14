# Talvo

Visual identity: a deep steel-blue field, the file repeated in echoes that collapse into quarantine, and the proportional savings ruler as the spine of the page; Archivo Narrow condensed display with Inter body and hashes in mono.

Company duplicate files found and space reclaimed without deleting
anything. Talvo is two pieces that work together:

- **`dupfind`** — a duplicate finder written in C11. It groups files by
  size, compares a head/middle/tail sample and confirms with a full SHA-256,
  in parallel. Hardlinks of the same file never count as waste, symlinks are
  not followed unless explicitly requested, and the default is a dry-run: nothing moves
  without `--apply`, and nothing is ever deleted.
- **The Talvo panel** — Vue 3 + Hono + `node:sqlite`. Authorizes folders on
  the server, scans on demand or on a daily/weekly schedule, reviews duplicate
  groups one line each (search, chips and details on demand: hash and paths
  only when a group is opened), keeps the chosen copy (newest, oldest or preferred
  folder) and moves the rest to a reversible quarantine after confirmation in a
  modal. Savings report and full scan history included.

![Talvo landing](docs/assets/landing-1440.png)
![Duplicate groups](docs/assets/grupos-1440.png)
![Duplicate groups on mobile](docs/assets/grupos-390.png)

## The engine

```sh
make                      # builds ./dupfind (cc, gcc or clang)
./dupfind /srv/company    # text report; summary on stderr
./dupfind --json /srv/company
./dupfind --min-size 1M --exclude '*.tmp' --threads 8 /srv/company
./dupfind --quarantine /srv/quarantine /srv/company        # dry-run plan
./dupfind --quarantine /srv/quarantine --apply /srv/company
make check                # SHA-256 vectors + fixture tests in t/
make install PREFIX=/usr/local
```

Options: `--json`, `-0` (NUL-separated), `--min-size N` (K/M/G suffixes),
`--exclude GLOB` (repeatable), `--threads N`, `--follow-symlinks` (with cycle
protection), `--include-empty`, `--lang en|pt|es` (or `LANG`). Exit codes are
stable: `0` scan complete, `2` usage error, `3` partial errors. Quarantine
keeps the newest copy in place, moves the others under
`DIR/<sha256-prefix>/` without overwriting, and appends every move to
`manifest.tsv`.

## The panel

```sh
npm ci
npm run build             # engine + web + server
TALVO_ALLOWED_ROOTS=/srv/company:/srv/archive npm start
```

Open http://localhost:4173, create an account and authorize a folder inside
one of the allowed roots — anything outside is refused. Configuration lives
in environment variables; see `.env.example` (SMTP for password reset, Pix /
Stripe / Mercado Pago for the Company plan, paid in 1–12 installments with
partial payments and signed webhooks).

Demo data (creates real duplicate files and an account through the API):

```sh
mkdir -p /tmp/talvo-demo
TALVO_ALLOWED_ROOTS=/tmp/talvo-demo npm start &
node scripts/seed-demo.mjs http://127.0.0.1:4173 /tmp/talvo-demo
```

## Tests

```sh
npm run check       # make check + typecheck + lint
npm test            # C fixtures + Vitest (engine, quarantine, billing)
npm run test:e2e    # Playwright, 1440/1366/768/390, full flow
npm run screenshots # capturas/ + docs/assets/
```

## Layout

`src/` C engine · `t/` fixture tests · `tests/` C unit tests · `server/`
Hono API · `web/` Vue panel · `test/` Vitest · `e2e/` Playwright ·
`docs/decisions.md` design notes.

MIT license. Interface and CLI in English, Português (pt-BR) and Español.
