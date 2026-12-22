# `copy(options)`

Copies files into `outDir`: once on `boring build`, once when `boring dev` starts.

`boring dev` doesn't copy new or changed files: restart it to pick them up.

With [`hash`](../options.md#hash), each copied file gets a content hash added to its file name. `manifest.json` lists each file by its path in `outDir`: `"static/foo.js": "static/foo-<hash>.js"`.

```js
copy({
  entries: [
    /** a folder: its contents */
    { src: 'resources/static', dest: 'static' },
    /** a glob: paths below its static part are kept, here `static/lazysizes/plugins/…` */
    { src: 'node_modules/lazysizes/**/*.js', dest: 'static/lazysizes' },
  ],
});
```

Files that need their file names, also with `hash`, go into a separate `copy()` with `preserveFileNames`:

```js
copy({
  entries: [{ src: 'resources/robots.txt', dest: '.' }],
  preserveFileNames: true,
});
```

## Options

### `entries`

Required, Type: `{ src: string, dest: string }[]`.

- `src`: folder (copies its contents), file or glob. A `src` without matches stops the build
- `dest`: folder in `outDir`

### `preserveFileNames`

Optional, Type: `boolean`, Default: `false`. Keep the file names as they are, also with `hash`, for files requested by a fixed URL (`robots.txt`, a service worker) or by other copied files (a library loading its plugins, CSS with `url()`). `manifest.json` lists them with a content hash as query string: `"robots.txt": "robots.txt?v=<content hash>"`.
