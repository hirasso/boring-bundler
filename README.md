# boring-bundler

[![Latest Version on npm](https://img.shields.io/npm/v/boring-bundler.svg)](https://www.npmjs.com/package/boring-bundler)
[![Test Status](https://img.shields.io/github/actions/workflow/status/hirasso/boring-bundler/tests.yml?label=tests)](https://github.com/hirasso/boring-bundler/actions/workflows/tests.yml)
[![Test Coverage](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/hirasso/boring-bundler/actions/workflows/tests.yml)

> [!WARNING]
> boring-bundler is still in `0.x`. Breaking changes are released as minor version bumps (e.g. `0.11.0` → `0.12.0`), so check the [changelog](CHANGELOG.md) before updating.

"No BS" bundler for sites whose HTML comes from a server. Fixed-name bundles, live reload with CSS injection, LAN proxy for phone access.

<img width="2642" height="1848" alt="boring dev in the terminal" src="docs/art/screenshot.jpg" />

## Features

- Familiar API leaning on [Vite](https://vite.dev)
- Live reload with CSS injection
- No "is the dev server running?" dance (unlike Vite)
- No difference between dev and prod builds, except optimizations (and entry names with [`hash`](docs/options.md#hash))
- `http`/`https`-agnostic ("just works")
- Fixed-name bundles (`main.ts` produces `main.js`, without hash in the filename). Append a version query string yourself for cache busting, e.g. `main.js?v={{filemtime}}`, or opt into [`hash`](docs/options.md#hash)
- Bundled first-party [plugins](#plugins): compile [Tailwind CSS](https://tailwindcss.com) and [Sass](https://sass-lang.com), access your site via LAN, generate favicons, copy static files
- Automatic CSS and JS transpilation with [Lightning CSS](https://lightningcss.dev) and [esbuild](https://esbuild.github.io) (sensible defaults, customizable via [`.browserslistrc`](https://github.com/browserslist/browserslist#config-file))

## Quick start

```sh
npm i -D boring-bundler
```

With pnpm, add `--allow-build=esbuild`.

Put a `boring.config.ts` in your cwd (no `"type": "module"` needed, can import local `.ts` files):

```js
import { defineConfig, tailwindcss } from 'boring-bundler';

export default defineConfig({
  input: ['src/js/*.ts', 'src/css/[!_]*.css'],
  outDir: 'public/build',
  plugins: [tailwindcss()],
});
```

Run it:

```sh
boring dev       # watch mode with live reload; auto-builds for production on exit (Ctrl+C). Default command
boring build     # build once, minified
boring dev --config path/to/boring.config.ts
```

## Docs

- [Options](docs/options.md)
- [Recipes](docs/recipes.md): Herd, MAMP, Valet, DDEV, Docker, WordPress/Laravel, classic scripts, path aliases, env variables

## Plugins

- [`tailwindcss()`](docs/plugins/tailwindcss.md): Tailwind CSS v4 or v3
- [`sass(options)`](docs/plugins/sass.md): Sass (`.scss`, `.sass`)
- [`lan(options)`](docs/plugins/lan.md): access the site from phones and other devices on the LAN
- [`copy(entries)`](docs/plugins/copy.md): copy static files into `outDir`
- [`favicons(options)`](docs/plugins/favicons.md): favicons and a webmanifest
- [Custom plugins](docs/plugins/custom-plugins.md): esbuild plugins and bundler hooks

`tailwindcss()`, `sass()` and `favicons()` need extra packages. The first build offers to install them (in an interactive terminal, not in CI).

## Integrations

- [DDEV](docs/integrations/ddev.md): add-on for live reload and `lan()` inside the container, `ddev boring`
- [Knip](docs/integrations/knip.md): find unused dependencies and files, with entries from `boring.config.ts`

## Agents

The package ships an [AGENTS.md](AGENTS.md) and its docs. Point your agent to it, e.g. from your project's `AGENTS.md`:

```md
Build: boring-bundler, docs in `node_modules/boring-bundler/AGENTS.md`
```

## Development

See [docs/development.md](docs/development.md).
