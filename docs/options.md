# Options

Set in `boring.config.ts`, see [Quick start](../README.md#quick-start).

## Config

### `input`

Required, Type: `string | string[]`. Entry files or glob patterns.

### `outDir`

Required, Type: `string`. Output folder, flat: file names = entry names (no hashes unless [`hash`](#hash), no subfolders).

### `emptyOutDir`

Optional, Type: `boolean`, Default: `true`. Wipe `outDir` first. Never the project root, anything outside it or a folder containing entry files.

### `format`

Optional, Type: `'esm' | 'iife'`, Default: `'esm'`. `esm` bundles must be loaded with `<script type="module">`, `iife` for classic scripts.

### `splitting`

Optional, Type: `boolean`, Default: on for `esm`. Shared + dynamic-import chunks (`[name]-[hash].js`).

### `hash`

Optional, Type: `boolean`, Default: `false`. Content hash in entry file names, for cache busting (chunks and assets are always hashed):

| value | entry file | your server loads |
| --- | --- | --- |
| `false` | `main.js` | `main.js` + your own version string, e.g. `?v={{filemtime}}` |
| `true` | `main-<hash>.js` | the URL from `manifest.json`: `"main.js": "main-<hash>.js"` |

Entries keep fixed names in dev builds (CSS injection needs them), their manifest has `"main.js": "main.js?v=<content hash>"`. A CSS bundle imported by a JS entry is listed as `<entry>.css`. [`copy()`](plugins/copy.md) and [`favicons()`](plugins/favicons.md) hash their files too, in dev builds as well, and list them by their path in `outDir`: `"static/foo.js": "static/foo-<hash>.js"`. Read `outDir/manifest.json` on the server, e.g.:

```php
$manifest = json_decode(file_get_contents(__DIR__ . '/build/manifest.json'), true);
$src = '/build/' . $manifest['main.js'];
```

### `refresh`

Optional, Type: `string | string[]`. Globs that reload the browser on change, e.g. `'**/*.php'` (`node_modules`, `vendor`, `outDir` ignored).

### `url`

Optional, Type: `string`. Site URL: printed on start, proxied by [`lan()`](plugins/lan.md).

### `reloadPort`

Optional, Type: `number`, Default: random free port. Live reload server port. With `url`, the page connects to `<url protocol + host>:<reloadPort>`.

### `plugins`

Optional, Type: `PluginOption[]`. [Bundled plugins](../README.md#plugins) and [esbuild plugins](https://esbuild.github.io/plugins/). Falsy values are skipped, arrays flattened: `[command === 'build' && favicons(…)]` ([recipe](recipes.md#config-as-a-function)).

### `esbuild`

Optional, Type: `esbuild.BuildOptions`. Extra [esbuild options](https://esbuild.github.io/api/#build), merged last (`loader` and `define` are merged).

### `postcss`

Optional, Type: `AcceptedPlugin[]`. [PostCSS](https://postcss.org) plugins. They run after the bundler plugins' ones (e.g. tailwindcss), but before Lightning CSS, which is always last. Without any postcss plugins, postcss is skipped.

### `lightningcss`

Optional, Type: `object`. [Lightning CSS transform options](https://lightningcss.dev/transpilation.html): `targets` (default: from `.browserslistrc`), `include`, `exclude`, `drafts`, `nonStandard`, `pseudoClasses`, `errorRecovery`. E.g. `{ exclude: Features.LogicalProperties }` (`import { Features } from 'lightningcss'`).

## Modes and live reload

Bundled code gets `process.env.NODE_ENV` and `import.meta.env.MODE`, `.DEV`, `.PROD`, like in [Vite](https://vite.dev/guide/env-and-mode). Packages resolve via the `development` or `production` [export condition](https://nodejs.org/api/packages.html#community-conditions-definitions), depending on the mode.

Live reload needs at least one JS bundle on the page: dev builds prepend the client to every JS file.
