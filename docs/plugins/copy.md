# `copy(entries)`

Copies files into `outDir`: once on `boring build`, once when `boring dev` starts.

`boring dev` doesn't copy new or changed files: restart it to pick them up.

Copied files keep their names, also with [`hash`](../options.md#hash): fixed URLs (`robots.txt`, a service worker) and references between copied files (a library loading its plugins, CSS with `url()`) keep working. With `hash`, `manifest.json` lists each file by its path in `outDir`, with a content hash as query string: `"static/foo.js": "static/foo.js?v=<content hash>"`. Assets that need a hashed file name go through the bundle instead (imported from JS or CSS).

The following example copies a folder, a library from `node_modules` and a single file:

```js
copy([
  /** a folder: its contents */
  { src: 'resources/static', dest: 'static' },
  /** a glob: paths below its static part are kept, here `static/lazysizes/plugins/…` */
  { src: 'node_modules/lazysizes/**/*.js', dest: 'static/lazysizes' },
  /** a file */
  { src: 'resources/robots.txt', dest: '.' },
]);
```

## Options

An array of entries:

### `src`

Required, Type: `string`. Folder (copies its contents), file or glob. A `src` without matches stops the build.

### `dest`

Required, Type: `string`. Folder in `outDir`.
