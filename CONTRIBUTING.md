# Contributing

Build the engine with `make` and run `make check` before sending changes.
For the panel: `npm ci`, `npm run check`, `npm test`, `npm run test:e2e`.
New behavior needs a test: C fixtures live in `t/run.sh`, panel tests in
`test/` and `e2e/`. Keep files under 500 lines and update the three READMEs
when user-facing behavior changes.
