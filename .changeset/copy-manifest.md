---
'boring-bundler': minor
---

Breaking: `copy()` now takes an options object, hashes file names with `hash` and lists its files in `manifest.json` (#49)

- `copy([...])` → `copy({ entries: [...] })`
- New option `preserveFileNames`: keeps file names as they are, also with `hash` (manifest: `?v=<content hash>`), e.g. for `robots.txt`
- `copy()` and `favicons()` now hash their files in dev builds too, so dev and production use the same names
- Custom plugins: `setup` now gets `{ hash }` as its second argument. `manifest()` files are now listed as returned, also in dev builds (no `?v=` appended)

```ts
copy({ entries: [{ src: 'resources/static', dest: 'static' }] }),
copy({ entries: [{ src: 'resources/robots.txt', dest: '.' }], preserveFileNames: true }),
```
