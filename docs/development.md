# Development

```sh
pnpm test       # node:test, fixture in tmp/. Requires 100% coverage, always (lines, branches, functions; browser-only code: `node:coverage disable`)
pnpm typecheck
pnpm lint       # oxlint + ESLint Stylistic (--fix: lint:fix), on commit via lefthook (once: pnpm exec lefthook install)
pnpm lint:docs  # local links + #anchors in markdown, via lychee (once: brew install lychee); CI also checks external URLs
pnpm fallow     # dead code, duplication, complexity (https://fallow.tools)
pnpm demo       # watch mode on demo/, to see the CLI output (demo/README.md)
```

After changes, run `pnpm exec lefthook run pre-commit --all-files` (lint, typecheck, docs, fallow, test). Before relying on a new test, prove it fails without the change (e.g. revert the fix temporarily).

## Project structure

| Path | Purpose |
| --- | --- |
| `src/` | Bundler source (`cli.ts` entry, `index.ts` public API) |
| `src/plugins/` | Bundled plugins (`copy()`, `favicons()`, `lan()`, `sass()`, `tailwindcss()`) |
| `test/` | node:test suites (`docs.test.ts` keeps the `AGENTS.md` index in sync) |
| `demo/` | Playground for `pnpm demo` |
| `integrations/ddev/` | DDEV add-on |
| `docs/` | User docs (shipped, except `art/` and this file) |
| `AGENTS.md` | Doc index for agents in consumer projects (shipped) |
| `.changeset/` | Pending changesets |

## Issues, PRs, commits (agents)

Keep issues and PRDs as GitHub issues; use `gh` (`gh issue list`, `gh issue view`, `gh issue create`). Close them via `Fixes #<n>` in the commit message when pushed to `main`; never run `gh issue close`. Triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`; close `wontfix` issues only on request.

Before the first edit, run `git status --porcelain`. Dirty with changes this session didn't make: stop and hand me `git worktree add ../boring-bundler.worktrees/<slug> -b <slug>`. In the main checkout, never switch branches; commit only explicitly staged own files (no `git add -A`, `git commit -a`).

The repo is public. Never mention private things in issues, PRs, commits, changesets or docs: client/project names (→ "WordPress site A"), private skills or scripts, internal hosts, local paths.

## Docs

Write `README.md` and `docs/` for users: what they do and get. Per feature, answer what it is, what it's for, when (not) to use it, how to use it. Link to the docs of the tools it builds on instead of explaining them. Introduce every code block with a full sentence saying what it shows, use real, working examples with a file name.

A change to options, plugins, hooks or recipes updates, in the same commit:

- `docs/**/*.md` (`README.md` for the quick start and plugin list)
- the index in `AGENTS.md` (lists every doc, option, hook and recipe; `test/docs.test.ts` fails if one is missing)
- a changeset (below)

## Changesets

Every user-facing change gets one: `pnpm changeset`, or a file in `.changeset/`. Releases run via CI (version PR, then publish on merge).

- Write from the user's view and describe changed behavior as a change: "`emptyOutDir` now skips …", not "`emptyOutDir` skips …" or "Fix `emptyOutDir`"
- New features: `minor`, "New option `x` …", "New plugin `x()` …"
- Breaking changes (while on 0.x): `minor`, prefixed with "Breaking:", plus how to migrate (`old` → `new`)
- Fixes and small changes: `patch`
- Reference the related issue at the end of the summary line, if there is one: "… (#38)". `CHANGELOG.md` ships with the package, so consumers can check `grep '(#38)' node_modules/boring-bundler/CHANGELOG.md`
- Short, no trailing period. Details (e.g. migration steps) as a sub-list
- New behavior (options, plugins, hooks) gets a fenced `ts` example below the summary line, e.g.:

  ````md
  ---
  'boring-bundler': minor
  ---

  New option `hash`: a content hash in production entry file names (`main-….js`), for cache busting. Read the URLs to load from `outDir/manifest.json` on your server

  ```ts
  export default defineConfig({
    hash: true,
  });
  ```
  ````
- Dependency updates: added to Renovate PRs automatically (`.github/workflows/renovate-sync.yml`)
