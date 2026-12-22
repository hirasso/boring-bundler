# Custom plugins

Plain [esbuild plugins](https://esbuild.github.io/plugins/). `setup` runs once per run, so one-off steps go there; `onStart`/`onEnd` run on every rebuild. Its second argument is `{ hash }`, the config's [`hash`](../options.md#hash): plugins that write files hash their names then, in dev builds too, and list them via [`manifest()`](#manifest).

```js
import { writeFileSync } from 'node:fs';

/** @type {import('esbuild').Plugin} */
const buildInfo = {
  name: 'build-info',
  setup() {
    writeFileSync('assets/dist/build.txt', new Date().toISOString());
  },
};

export default defineConfig({ /* … */ plugins: [buildInfo] });
```

## Bundler hooks

Besides `setup`:

### `postcss()`

Returns postcss plugins, run before the config's [`postcss`](../options.md#postcss) ones and Lightning CSS.

### `stylesheet`

`{ filter, compile(path, { sourcemap }) }`: compiles matching files to `{ css, map?, watchFiles }`, like [`sass()`](sass.md).

### `devServer({ url, addReloadClient })`

Starts a server in watch mode, e.g. a proxy like [`lan()`](lan.md). Returns `{ stop() }`. Pages it serves get live reload from `/__boring/reload`: route that to `addReloadClient(req, res)`.

### `manifest()`

With [`hash`](../options.md#hash): returns files to list in `manifest.json`, `{ name: file }`, both relative to `outDir`, e.g. `{ 'img/logo.svg': 'img/logo-<hash>.svg' }`. Listed as returned, also in dev builds: files with fixed names need their own `?v=<content hash>`. Called after every build, may be async.

### `uses()`

Returns what the plugin uses outside of imports, for [`knipConfig()`](../integrations/knip.md), both optional:

- `packages`: marked as used, e.g. `['lazysizes']` for a `copy()` from `node_modules/lazysizes`
- `files`: globs from the cwd, added to `entry` so Knip doesn't report them as unused, e.g. `['resources/static/**']` for a `copy()` from `resources/static`

```js
uses: () => ({ packages: ['lazysizes'], files: ['resources/static/**'] }),
```
