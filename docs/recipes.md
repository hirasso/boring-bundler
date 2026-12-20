# Recipes

Copy-paste setups for common situations. Pick the one closest to yours, tweak it, and get back to the fun part. Missing a recipe? [Open an issue](https://github.com/hirasso/boring-bundler/issues).

## On the host

[Herd](https://herd.laravel.com), [MAMP](https://www.mamp.info), [Valet](https://laravel.com/docs/valet), … The site and the bundler run on the same machine.

```js
import { defineConfig, tailwindcss, lan } from 'boring-bundler';

export default defineConfig({
  input: ['src/js/*.ts', 'src/css/[!_]*.css'],
  outDir: 'public/build',
  refresh: 'templates/**/*.php',
  url: 'https://my-site.test',
  plugins: [
    tailwindcss(),
    /** the plain-http server for `url`. Herd: `http://localhost:60`, MAMP: its Apache port, e.g. `http://localhost:8888` */
    lan({ proxy: 'http://localhost:60' }),
  ],
});
```

## Inside a container

[DDEV](https://ddev.com) ([add-on](integrations/ddev.md)), [devcontainers](https://containers.dev), [Docker](https://www.docker.com), … The bundler runs inside the container, the browser on the host.

- The page connects to `<url protocol + host>:<reloadPort>`: use a fixed `reloadPort` and expose it (Docker Compose: `ports`, devcontainers: `forwardPorts`)
- The container sees neither the host's LAN IP nor its mapped port: pass in [`accessUrl`](plugins/lan.md#accessurl), e.g. `http://192.168.1.5:32771`

```js
import { defineConfig, sass, lan } from 'boring-bundler';

export default defineConfig({
  input: 'src/*.{ts,scss}',
  outDir: 'public/build',
  refresh: 'templates/**/*.php',
  url: 'https://my-site.test', // as the browser on the host sees it, e.g. process.env.DDEV_PRIMARY_URL
  reloadPort: 35729, // exposed by the container
  plugins: [sass(), lan({ accessUrl: process.env.LAN_URL })], // host LAN IP + mapped host port, passed in
});
```

## Loading bundles on the server

Without [`hash`](options.md#hash): fixed file names, version them yourself, e.g. WordPress:

```php
add_action('wp_enqueue_scripts', function () {
    $dir = get_theme_file_path('build');
    $uri = get_theme_file_uri('build');
    wp_enqueue_script_module('theme', "$uri/main.js", [], filemtime("$dir/main.js"));
    wp_enqueue_style('theme', "$uri/main.css", [], filemtime("$dir/main.css"));
});
```

With `hash`: the files from `manifest.json`. They're already versioned, so no `ver` (`null`):

```php
$manifest = wp_json_file_decode(get_theme_file_path('build/manifest.json'), ['associative' => true]);
wp_enqueue_script_module('theme', get_theme_file_uri('build/' . $manifest['main.js']), [], null);
```

Laravel (Blade):

```blade
@php($manifest = json_decode(file_get_contents(public_path('build/manifest.json')), true))
<link rel="stylesheet" href="{{ asset('build/' . $manifest['main.css']) }}">
<script type="module" src="{{ asset('build/' . $manifest['main.js']) }}"></script>
```

## Classic scripts

For pages that load the bundles without `type="module"`.

```js
import { defineConfig, sass } from 'boring-bundler';

export default defineConfig({
  input: ['src/js/*.js', 'src/css/[!_]*.scss'],
  outDir: 'public/build',
  format: 'iife', // load with <script>, no type="module"
  refresh: 'templates/**/*.php',
  plugins: [sass()],
});
```

## Path aliases

esbuild [reads `paths`](https://esbuild.github.io/content-types/#tsconfig-json) from `tsconfig.json` (or `jsconfig.json`), for JS and CSS imports:

```json
{
  "compilerOptions": {
    "paths": { "@/*": ["./src/*"] }
  }
}
```

```js
import { debounce } from '@/lib/utils';
```

## Config as a function

`defineConfig` also takes a function. `command`: `serve` (watch mode) or `build`, `mode`: `development` or `production`.

```js
import { defineConfig, favicons } from 'boring-bundler';

export default defineConfig(({ command }) => ({
  input: 'src/*.ts',
  outDir: 'public/build',
  esbuild: { drop: command === 'build' ? ['console'] : [] },
  plugins: [command === 'build' && favicons({ src: 'src/icon.svg', name: 'My Site' })],
}));
```

## Environment variables

`.env`, `.env.local`, `.env.[mode]` and `.env.[mode].local` in the cwd are loaded into `process.env` before the config, like in Vite. Later files win, variables already set win over all.

```sh
# .env.local
SITE_URL=https://my-site.test
```

```js
import { defineConfig } from 'boring-bundler';

export default defineConfig({
  input: 'src/*.ts',
  outDir: 'public/build',
  url: process.env.SITE_URL,
});
```
