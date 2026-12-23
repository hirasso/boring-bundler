---
'boring-bundler': minor
---

`copy()` now lists its files in `manifest.json` with `hash`: `"static/foo.js": "static/foo.js?v=<content hash>"`, file names stay as they are (#49)

- `favicons()` now hashes its files in dev builds too, so dev and production use the same names
- Custom plugins: `setup` now gets `{ hash }` as its second argument. `manifest()` files are now listed as returned, also in dev builds (no `?v=` appended)
