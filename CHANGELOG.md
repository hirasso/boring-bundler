# boring-bundler

## 0.13.0

### Minor Changes

- d8bbb9f: `tailwindcss()` now supports Tailwind v3: with `tailwindcss@3` installed, it uses Tailwind's own PostCSS plugin and `tailwind.config.*` from the cwd, no `@tailwindcss/postcss` needed (#43)
  
  ```sh
  npm i -D tailwindcss@3
  ```

## 0.12.0

### Minor Changes

- 178cdd9: `copy()` now lists its files in `manifest.json` with `hash`: `"static/foo.js": "static/foo.js?v=<content hash>"`, file names stay as they are (#49)
  
  - `favicons()` now hashes its files in dev builds too, so dev and production use the same names
  - Custom plugins: `setup` now gets `{ hash }` as its second argument. `manifest()` files are now listed as returned, also in dev builds (no `?v=` appended)

### Patch Changes

- c678d06: New recipe "Keeping old assets on the server": keep superseded build files on the server for a while, so stale HTML from page caches or open tabs doesn't 404 (#47)

## 0.11.0

### Minor Changes

- e261ac0: Breaking: the type `CopyTarget` is now `CopyEntry`
  
  - `import type { CopyTarget } from 'boring-bundler'` → `import type { CopyEntry } from 'boring-bundler'`
- 447073f: Breaking: `getBuildOptions()`, `getPlugins()` and `configFiles` are no longer exported. They were undocumented internals
- e78cb4e: Breaking: `knipConfig()` now adds local `copy()` sources to `entry`, so Knip no longer reports them as unused files. For that, the plugin hook `dependencies` is now `uses()`, which also returns `files` (#45)
  
  - `dependencies: ['lazysizes']` → `uses: () => ({ packages: ['lazysizes'] })`
  
  ```ts
  const plugin: BoringPlugin = {
    name: 'my-plugin',
    uses: () => ({ packages: ['lazysizes'], files: ['resources/static/**'] }),
  };
  ```

## 0.10.0

### Minor Changes

- 1047f83: New export `boring-bundler/knip`: `knipConfig()` turns `boring.config.ts` into a [Knip](https://knip.dev) config, to find unused dependencies and files (#41)
  
  - New plugin hook `dependencies`: packages a plugin uses outside of imports (`copy()` sets it for `node_modules` sources), marked as used by `knipConfig()`
  
  ```ts
  // knip.ts
  import { knipConfig } from 'boring-bundler/knip';
  
  export default knipConfig({ ignore: ['tmp/**'] });
  ```

## 0.9.0

### Minor Changes

- 36b61bd: Breaking: `favicons()` now generates a lean set instead of favilib's ~70 files: `favicon.ico`, `favicon.svg`, `apple-touch-icon-180x180.png`, `android-chrome-192x192.png`, `android-chrome-512x512.png`, `mstile-310x310.png`, the webmanifest and `browserconfig.xml` (#35)
  
  - No more Apple startup images, Yandex icons and extra sizes. Need one back? Opt in per platform:
  
  ```ts
  favicons({
    src: 'src/icon.svg',
    name: 'My Site',
    favilib: { icons: { appleIcon: true, appleStartup: true } },
  });
  ```

### Patch Changes

- c6ee28d: `boring.config.ts` is now bundled with esbuild before loading: no `"type": "module"` needed (no more `MODULE_TYPELESS_PACKAGE_JSON` warning), full TypeScript (enums, …), and it can import local `.ts` helpers (#38)
- 1bd91d3: CSS errors and warnings now point to the line in the source file (`.css`, Sass partial) instead of the JS import or the compiled CSS
- f508374: `boring` now warns when the installed DDEV add-on is older than boring-bundler and prints the command to reinstall it (#36)
- fe8b1b8: Installing the DDEV add-on now warns about live reload or `lan()` ports (`35729`, `3000`, old `5173`) already exposed in the project's own `.ddev` files (#37)
- dcc5f28: Unresolved extensionless imports like `import './scss/foo'` now come with a hint which file to import (`./scss/foo.scss`) (#39)
- dcc5f28: esbuild errors about the target environment (e.g. destructuring for Safari 14) now come with a hint that the targets come from browserslist (#40)

## 0.8.0

### Minor Changes

- 012e14c: New DDEV add-on: exposes the live reload and `lan()` ports and adds `ddev boring`, which runs boring-bundler in the web container with the host's LAN URL
  
  ```sh
  ddev add-on get node_modules/boring-bundler/integrations/ddev
  ```
  
  ```ts
  export default defineConfig({
    url: process.env.DDEV_PRIMARY_URL,
    reloadPort: 35729,
    plugins: [lan({ accessUrl: process.env.LAN_URL })],
  });
  ```

### Patch Changes

- 6c7744a: New recipes: loading bundles on the server (WordPress, Laravel), path aliases

## 0.7.0

### Minor Changes

- 70d9560: `favicons()` now follows `hash`: production builds add a content hash to its file names (references in the webmanifest follow), `manifest.json` lists them (`"favicons/favicon.svg": "favicons/favicon-<hash>.svg"`). `favicon.ico` in `copyIcoTo` keeps its name. New bundler hook `manifest()` for custom plugins
  
  ```ts
  export default defineConfig({
    hash: true,
    plugins: [favicons({ src: 'icon.svg', name: 'Site' })],
  });
  ```
- 4bc8cc5: `tailwindcss()`, `sass()` and `favicons()` now offer to install their missing packages on the first build, in an interactive terminal (not in CI)
- e31bdb8: Breaking: the option `cacheBusting` is now `hash: boolean` (default: `false`). Query strings are brittle with some CDNs (e.g. KeyCDN), so `'query'` was dropped
  
  - `cacheBusting: 'filename'` → `hash: true`
  - `cacheBusting: 'query'` → `hash: true`, or `false` plus your own version string
  
  ```ts
  export default defineConfig({
    hash: true,
  });
  ```
- cbf7279: Breaking: `favicons()` option `ico` is now `copyIcoTo`
  
  - Migrate: `favicons({ ico: 'web' })` → `favicons({ copyIcoTo: 'web' })`

### Patch Changes

- f0e3e94: The package now ships an `AGENTS.md` and its docs, so agents can read them from `node_modules/boring-bundler/`. `docs/examples.md` is now `docs/recipes.md`

## 0.6.0

### Minor Changes

- 1124e69: The package is now called `boring-bundler` again. CLI, config file, plugins and the `BoringPlugin` type stay the same

### Patch Changes

- 21ab886: `lan()` now prints a warning instead of the (unreachable) detected LAN URL and QR code when running inside a container without `accessUrl`

## 0.5.0

### Minor Changes

- 1100dc5: The package is now called `boring-build` (formerly `boring-bundler`). CLI, config file and plugins stay the same. The `BundlerPlugin` type is now called `BoringPlugin`

## 0.4.0

### Minor Changes

- 26d5d3f: New option `cacheBusting: 'query' | 'filename'` writes `outDir/manifest.json` (entry name → file to load). `'query'` appends a content hash (`main.js?v=…`), `'filename'` hashes entry file names in production builds, for CDNs that ignore query strings
- 3e1c072: Packages now resolve via the `development` or `production` export condition, depending on the mode
- d1d1f73: Breaking: CSS is now transpiled with Lightning CSS instead of `postcss-preset-env` (faster, same `.browserslistrc`). postcss only runs if there are postcss plugins
  
  - `css.presetEnv` → `lightningcss` (Lightning CSS transform options)
  - `css.postcss` → `postcss`

### Patch Changes

- a989868: `emptyOutDir` now skips an `outDir` that contains entry files
- c9f558a: `watch` now deletes outputs a rebuild no longer writes, e.g. chunks with an old hash

## 0.3.2

### Patch Changes

- 1b35e22: Update dependencies
  
  - `postcss-preset-env`: ^11.6.2 → ^11.6.3

## 0.3.1

### Patch Changes

- c33ecd2: Update dependencies
  
  - `postcss`: ^8.5.32 → ^8.5.34

## 0.3.0

### Minor Changes

- b6882fa: The package is now called `boring-bundler` (formerly `@hirasso/esbuild-bundler`). CLI `bundler` is now `boring`, config `bundler.config.{ts,mts}` is now `boring.config.{ts,mts}`

### Patch Changes

- 63bcf49: Update dependencies
  
  - `browserslist`: ^4.29.5 → ^4.29.6
- a1146fd: Update dependencies
  
  - `@types/node`: ^24.19.4 → ^24.19.5

## 0.2.0

### Minor Changes

- 6acafe9: New `css` option: `css.presetEnv` (postcss-preset-env options) and `css.postcss` (postcss plugins, before postcss-preset-env)
- 57fd3f7: The JS target is now no longer capped at `es2020`: syntax is lowered only as far as the project's browserslist requires
- a952805: esbuild's default `resolveExtensions` are now used. `.ico`, `.otf`, `.mp4` and `.webm` now load as files
- b8acf2e: Breaking: `lanAccess()` is now `lan()`. Options: `proxyTarget` → `proxy`; `lanIp` and `publicPort` → one `accessUrl` (e.g. `http://192.168.1.5:32771`, default: detected LAN IP + `port`)
- d8a8c42: Breaking: Sass is now a plugin, `sass(options)`, taking sass' compile options (e.g. `quietDeps`, `silenceDeprecations`). Add `plugins: [sass()]` to keep compiling `.scss` files; without it they stop the build with a hint. Also compiles `.sass` files. New bundler hook `stylesheet` for other stylesheet languages

### Patch Changes

- 15939b5: CSS source maps now follow esbuild's `sourcemap` option instead of the mode: `esbuild: { sourcemap: true }` in production now maps CSS to the original `.scss`/`.css` sources

## 0.1.4

### Patch Changes

- adb958a: Breaking: the config is now closer to Vite. `tailwind()` → `tailwindcss()`, `entries` → `input`. Also new: `({ command, mode })` in the config function, falsy and nested `plugins` (`[isProduction && favicons(…)]`), `import.meta.env.MODE`/`DEV`/`PROD` in bundled code, `.env.local`, `.env.[mode]` and `.env.[mode].local` next to `.env`

## 0.1.3

### Patch Changes

- 371d68c: Watch output now shows `⚡ Watching <url>` and `🤳 LAN Access <url>` as aligned columns, no blank line between

## 0.1.2

### Patch Changes

- 3efe461: `lanAccess()` now derives `X-Forwarded-Proto` from the site URL instead of always sending `https`
- 6addfa3: `lanAccess()` now drops the redundant `local` URL from the watch output (the site URL already works on the host) and shows the LAN URL unindented as `🤳 LAN access: <url>`; site and LAN URL are now both cyan
- 8326051: Faster: `refresh` now watches only the glob bases and never descends into `node_modules`, `vendor`, `.git` or `outDir` (Linux/DDEV start 12s → 2s); `favicons()` now generates in parallel with the first build
- 9443700: Config files now must be `.ts` or `.mts` (default: `bundler.config.ts` or `bundler.config.mts`, also for `--config`). TypeScript syntax Node can't strip (enums, namespaces) now gets an explanatory error
- 86c58a4: Watch output is now tidier: spaced-out LAN block and QR code, own log lines (time, changed files, duration, css injected/reload) instead of esbuild's `[watch]` lines, "Production build" label on exit (replaces the `^C` echo)

## 0.1.1

### Patch Changes

- 2af2dbb: `bundler` (dev mode): Ctrl+C now runs the production build again instead of exiting 1. The build now runs in a fresh process, since Ctrl+C also kills esbuild's service
- 96f565f: `watch()`: on Linux, styles changed while loading are now reloaded again (file times lag the system clock there)
- 54e4db1: `lanAccess()` no longer forwards connection headers (`Connection`, `Keep-Alive`, …) between browser and site. `watch()`: a failed start now stops the servers already running

## 0.1.0

### Minor Changes

- 9a580b7: Initial release
