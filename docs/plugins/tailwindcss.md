# `tailwindcss()`

[Tailwind CSS](https://tailwindcss.com) v4 or v3, then [Lightning CSS](https://lightningcss.dev) for transpilation. The plugin uses the major version installed in your project. Use v3 for projects not yet [upgraded to v4](https://tailwindcss.com/docs/upgrade-guide), e.g. with a JavaScript config, `safelist` or plugins using `addVariant`.

The following config compiles every non-partial stylesheet in `resources/css/` with Tailwind:

```js
import { defineConfig, tailwindcss } from 'boring-bundler';

export default defineConfig({
  input: ['resources/js/*.ts', 'resources/css/[!_]*.css'],
  outDir: 'assets/dist',
  plugins: [tailwindcss()],
});
```

No options. Templates are watched: a new class in a template rebuilds the CSS.

## v4

Uses [`@tailwindcss/postcss`](https://github.com/tailwindlabs/tailwindcss/blob/main/packages/%40tailwindcss-postcss/README.md). Needs `tailwindcss` and `@tailwindcss/postcss`. Without `tailwindcss` installed, the first build offers to install both. The following command installs them yourself (required for CI):

```sh
npm i -D tailwindcss @tailwindcss/postcss
```

## v3

Uses Tailwind's own PostCSS plugin. Needs only `tailwindcss` 3.4 or later. The following command installs it:

```sh
npm i -D tailwindcss@3
```

Tailwind reads `tailwind.config.{js,cjs,mjs,ts}` from the directory you run `boring` in (where `boring.config.ts` lives). `@apply` works in every stylesheet, also in ones imported from JavaScript, without `@tailwind` directives.
