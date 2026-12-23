# `favicons(options)`

Favicons and a webmanifest via [favilib](https://github.com/withpwa/favilib), once on `boring build`, once when `boring dev` starts: `favicon.ico`, `favicon.svg`, `apple-touch-icon-180x180.png`, `android-chrome-192x192.png`, `android-chrome-512x512.png`, `mstile-310x310.png`, `manifest.webmanifest` and `browserconfig.xml`. More via [`favilib.icons`](#favilib). `boring dev` doesn't pick up changes to `src`: restart it.

With [`hash`](../options.md#hash): file names get a content hash, `manifest.json` lists every file (`"favicons/favicon.svg": "favicons/favicon-<hash>.svg"`). The copy in [`copyIcoTo`](#copyicoto) keeps its name.

Needs `favilib`. The first build offers to install it, or install it yourself (required for CI):

```sh
npm i -D favilib
```

```js
favicons({
  src: process.env.APP_ICON,
  name: process.env.APP_NAME,
  shortName: process.env.APP_NAME_SHORT,
  copyIcoTo: 'web',
});
```

## Options

### `src`

Required, Type: `string`. Source image, e.g. an svg.

### `name`

Required, Type: `string`. App name in the webmanifest.

### `shortName`

Optional, Type: `string`, Default: `name`. Short app name in the webmanifest.

### `dest`

Optional, Type: `string`, Default: `favicons`. Folder in `outDir`.

### `copyIcoTo`

Optional, Type: `string`. Copy `favicon.ico` to this folder, e.g. the web root (browsers request `/favicon.ico`). Relative to the working directory, not `outDir`.

### `favilib`

Optional, Type: `object`. More [favilib](https://github.com/withpwa/favilib) options (`themes`, `background`, `icons`, …). `icons` is merged per platform with the default set, e.g. favilib's full set of a platform:

```js
favicons({
  src: 'src/icon.svg',
  name: 'My Site',
  favilib: { icons: { appleIcon: true, appleStartup: true } },
});
```
