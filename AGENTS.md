# boring-bundler

esbuild-based bundler for sites whose HTML comes from a server (WordPress, Laravel, …): fixed-name bundles, live reload with CSS injection, LAN proxy. CLI `boring`, config `boring.config.ts`.

Read the matching doc before writing config. Don't guess options: if it's not documented, it doesn't exist.

## Options

- [README.md](README.md): Quick start (install, config, CLI), Plugins (list)
- [docs/options.md](docs/options.md)
  - Config: `input`, `outDir`, `emptyOutDir`, `format`, `splitting`, `hash`, `refresh`, `url`, `reloadPort`, `plugins`, `esbuild`, `postcss`, `lightningcss`
  - Modes and live reload: `NODE_ENV`, `import.meta.env`, export conditions

## Recipes

- [docs/recipes.md](docs/recipes.md)
  - On the host: Herd, MAMP, Valet
  - Inside a container: DDEV, devcontainers, Docker (`reloadPort`, exposed ports, `accessUrl`)
  - Loading bundles on the server: WordPress enqueue, Laravel Blade, `filemtime` vs `manifest.json`
  - Keeping old assets on the server: version skew, stale HTML (page caches, open tabs) vs deleted builds, wp-sync-deploy `keepSuperseded`, rsync protect filter
  - Classic scripts: `format: 'iife'`, no `type="module"`
  - Path aliases: `tsconfig.json` `paths` (`@/…`)
  - Config as a function: `command` / `mode`
  - Environment variables: `.env*` loading

## Integrations

- [docs/integrations/ddev.md](docs/integrations/ddev.md): DDEV add-on in `integrations/ddev`, `ddev boring`, `post-start` build hook
- [docs/integrations/knip.md](docs/integrations/knip.md): unused dependencies/files, `knipConfig()` from `boring-bundler/knip`

## Plugins

- [docs/plugins/tailwindcss.md](docs/plugins/tailwindcss.md): Tailwind CSS v4 (`@tailwindcss/postcss`) or v3 (`tailwind.config.*`)
- [docs/plugins/sass.md](docs/plugins/sass.md): Sass/SCSS, options
- [docs/plugins/lan.md](docs/plugins/lan.md): access from phones/LAN, options `proxy`, `port`, `accessUrl`
- [docs/plugins/copy.md](docs/plugins/copy.md): copy static files, entries (`src`, `dest`)
- [docs/plugins/favicons.md](docs/plugins/favicons.md): options `src`, `name`, `shortName`, `dest`, `copyIcoTo`, `favilib`
- [docs/plugins/custom-plugins.md](docs/plugins/custom-plugins.md): esbuild plugins, bundler hooks `postcss()`, `stylesheet`, `devServer()`, `manifest()`, `uses()`

## Types

`dist/index.d.ts`

## Development

Working on boring-bundler itself: [docs/development.md](docs/development.md) (repo only, not in the npm package).
