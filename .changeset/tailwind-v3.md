---
'boring-bundler': minor
---

`tailwindcss()` now supports Tailwind v3: with `tailwindcss@3` installed, it uses Tailwind's own PostCSS plugin and `tailwind.config.*` from the cwd, no `@tailwindcss/postcss` needed (#43)

```sh
npm i -D tailwindcss@3
```
