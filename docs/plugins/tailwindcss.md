# `tailwindcss()`

[Tailwind CSS](https://tailwindcss.com) v4 via [`@tailwindcss/postcss`](https://github.com/tailwindlabs/tailwindcss/blob/main/packages/%40tailwindcss-postcss/README.md), then [Lightning CSS](https://lightningcss.dev) for transpilation. Tailwind `@source` paths are automatically watched: new classes rebuild the CSS, also in new files.

Needs `tailwindcss` and `@tailwindcss/postcss`. The first build offers to install them, or install them yourself (required for CI):

```sh
npm i -D tailwindcss @tailwindcss/postcss
```

```js
import { defineConfig, tailwindcss } from 'boring-bundler';

export default defineConfig({
  input: ['resources/js/*.ts', 'resources/css/[!_]*.css'],
  outDir: 'assets/dist',
  plugins: [tailwindcss()],
});
```

No options.
