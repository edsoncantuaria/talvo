# Talvo

Company duplicate files found and space reclaimed without deleting anything.
Two pieces work together:

- **`dupfind`**: a duplicate finder in C11. It groups files by size, compares a
  head/middle/tail sample and confirms with a full SHA-256, in parallel.
  Hardlinks of the same file never count as waste, symlinks are not followed
  unless requested, and the default is a dry run: nothing moves without
  `--apply`, and nothing is ever deleted.
- **The panel**: Vue 3 + Hono + `node:sqlite`. It authorizes folders inside
  roots released on the server, scans on demand or on a daily/weekly schedule,
  lists duplicate groups in a master-detail review, applies a keep rule (newest,
  oldest or preferred folder) and moves the extra copies to a reversible
  quarantine after a confirmation dialog. Savings report, scan history, CSV
  and JSON exports, and a company plan paid by Pix, Stripe or Mercado Pago.

![Landing](docs/assets/landing-1440.png)
![Review](docs/assets/grupos-1440.png)

## What it does

| Area | Behavior |
| --- | --- |
| Folders | Only paths whose real path sits inside `TALVO_ALLOWED_ROOTS`. Anything else is refused with the reason. |
| Scan | On demand, or scheduled (daily, or weekly on a chosen day) at a chosen time. Reschedule or cancel at any time. |
| Review | Groups sorted by recoverable space. Search, extension, size and status filters. Changing the keep rule updates the review without a new scan. |
| Quarantine | Extra copies move to a separate folder after a confirmation dialog. Each move is recorded and restorable to the original path. |
| Savings | Recoverable, in quarantine, found and history. Group list and report export as CSV. |
| Account | Company name and logo, password recovery by SMTP, account backup in JSON without passwords, sessions or payment keys. |
| Plan | Pix copy-and-paste, Stripe Checkout and Mercado Pago preference, 1–12 installments, partial payments, signed idempotent webhooks, cancel a pending charge without touching what was paid. |
| Languages | Portuguese (Brazil), English, Spanish, chosen by flag. |

## Limits

- Nothing is deleted. Quarantine is the only action.
- Restore fails, without overwriting, when another file took the original path.
- Quarantine uses `rename` and falls back to copy + unlink across filesystems; keep it on the same volume as the roots for instant moves.
- Pix, Stripe and Mercado Pago run only with real credentials set in the environment. Without them the charge fails with a visible message; there is no fake approval.
- A charge cancelled locally is not cancelled at the provider. If the provider later confirms it, the webhook still records the payment: received money is never discarded.
- Trademark (INPI) and domain checks for the name were not done here.

## Screens

| | |
| --- | --- |
| ![Folders](docs/assets/pastas-1440.png) | ![Quarantine](docs/assets/quarentena-1440.png) |
| ![Savings](docs/assets/economia-1440.png) | ![Plan](docs/assets/plano-1440.png) |
| ![Guided empty state](docs/assets/onboarding-1440.png) | ![Collapsed navigation](docs/assets/sistema-recolhido-1440.png) |
| ![Review on mobile](docs/assets/grupos-390.png) | ![Landing on mobile](docs/assets/landing-inicial-390.png) |

## Run

```sh
npm ci
npm run build                 # engine + web + server
TALVO_ALLOWED_ROOTS=/srv/company:/srv/archive npm start
```

Open http://localhost:4173, create an account, authorize a folder inside an
allowed root and scan. The engine can also run alone:

```sh
make                          # builds ./dupfind (cc, gcc or clang)
./dupfind --json /srv/company
./dupfind --min-size 1M --exclude '*.tmp' --threads 8 /srv/company
./dupfind --quarantine /srv/quarantine /srv/company           # dry run
./dupfind --quarantine /srv/quarantine --apply /srv/company   # moves, writes manifest.tsv
```

Options: `--json`, `-0`, `--min-size N` (K/M/G), `--exclude GLOB` (repeatable),
`--threads N`, `--follow-symlinks` (with cycle protection), `--include-empty`,
`--lang en|pt|es`. Exit codes: `0` complete, `2` usage, `3` partial errors.

Demo data (real duplicate files plus an account, never part of the default
setup):

```sh
mkdir -p /tmp/talvo-demo
TALVO_ALLOWED_ROOTS=/tmp/talvo-demo npm start &
node scripts/seed-demo.mjs http://127.0.0.1:4173 /tmp/talvo-demo
```

## Environment

See `.env.example`. Required for a useful install: `TALVO_ALLOWED_ROOTS`,
`TALVO_QUARANTINE_DIR`, `TALVO_DB`, `APP_URL`. Optional: `SMTP_*` (password
recovery), `PIX_KEY`/`PIX_CITY`, `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET`,
`MERCADOPAGO_ACCESS_TOKEN`/`MERCADOPAGO_WEBHOOK_SECRET`. Secrets are never
returned by the API, logged or exported.

## Production

- Run `node dist/main.js` behind a TLS reverse proxy. With `APP_URL=https://…`
  or `X-Forwarded-Proto: https` the session cookie is `Secure`.
- Keep `data/` (SQLite, WAL) and the quarantine directory on persistent storage
  and back them up; the in-app JSON backup covers configuration and history,
  not file contents.
- Point provider webhooks to `/api/webhooks/stripe` and `/api/webhooks/mercadopago`.
- Scheduled scans run in-process, checked every minute.

## Validation

```sh
npm run check       # engine build + typecheck + lint
npm test            # C fixtures + Vitest (engine, API, isolation, exports, billing, icons)
npm run test:e2e    # Playwright: full journey with created data, axe, mobile, reduced motion
npm run screenshots # capturas-depois/ and docs/assets/
```

The e2e journey covers: sign-up, guided first folder (outside-root refusal keeps
typed data), real scan by the C engine, keep-rule change, quarantine with
dialog, restore, rescan, schedule/reschedule/cancel, company logo upload,
CSV and backup downloads, partial Pix payment and charge cancellation, sign-out
and sign-in again, other-company isolation and anonymous 401.

## Layout

`src/` C engine · `t/`, `tests/` engine tests · `server/` Hono API · `web/`
Vue panel · `test/` Vitest · `e2e/` Playwright · `docs/decisions.md` decisions.

## Credits

IBM Plex Sans and Mono (SIL OFL 1.1), Lucide icons (ISC) and flag-icons (MIT)
are bundled locally; licenses sit next to the files in `web/src/assets/`. No
photographs are used. MIT license for the code. Interface and CLI in
English, Português (pt-BR) and Español.
