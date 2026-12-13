# Decisions

- **C11 + POSIX, no external crypto dependency.** SHA-256 is implemented in
  `src/sha256.c` and covered by known-answer tests, so the binary builds
  anywhere with `cc` and pthreads.
- **Three-stage grouping.** Size first (unique sizes are never opened), then
  a head/middle/tail sample, then full SHA-256 only for sample collisions.
- **Hardlinks are aliases, not waste.** Same device+inode collapses to one
  entry; the other paths are listed but never counted or moved.
- **Dry-run by default.** The CLI never deletes; `--quarantine` prints a plan
  and only `--apply` moves files, keeping the newest copy and writing
  `manifest.tsv`. The panel mirrors this with a confirmation modal and
  per-file restore.
- **Authorized roots.** The panel refuses folders outside
  `TALVO_ALLOWED_ROOTS`, resolving symlinks before checking, and invokes the
  binary with `execFile` and an argument array (no shell).
- **Panel stack.** Vue 3 + Hono + `node:sqlite`, one process, scheduled scans
  checked every minute in-process.
