/** node globals (`process`) in config files without installing @types/node; TS 6 defaults `types` to [] */
/// <reference types="node" preserve="true" />
import type * as esbuild from 'esbuild';
import type http from 'node:http';
import type { AcceptedPlugin } from 'postcss';
import type { TransformOptions } from 'lightningcss';

export { build } from './build.ts';
export { watch } from './watch.ts';
export { defineConfig, loadConfig } from './config.ts';
export type { ConfigEnv, UserConfigExport } from './config.ts';
export { copy } from './plugins/copy.ts';
export type { CopyEntry, CopyOptions } from './plugins/copy.ts';
export { favicons } from './plugins/favicons.ts';
export type { FaviconsOptions } from './plugins/favicons.ts';
export { lan } from './plugins/lan.ts';
export type { LanOptions } from './plugins/lan.ts';
export { sass } from './plugins/sass.ts';
export type { SassOptions } from './plugins/sass.ts';
export { tailwindcss } from './plugins/tailwindcss.ts';

export type Mode = 'development' | 'production';

/** A server started in watch mode, besides the live reload server */
export type DevServer = {
  stop: () => void;
};

export type DevServerEnv = {
  url?: string;
  /** serve the live reload stream (pages it serves connect to `/__boring/reload`) */
  addReloadClient: (req: http.IncomingMessage, res: http.ServerResponse) => void;
};

/** Passed to `setup` besides esbuild's `build` */
export type SetupEnv = {
  /** the config's `hash`: plugins hash the names of the files they write, in dev builds too */
  hash: boolean;
};

/** An esbuild plugin (`setup` runs once per run), optionally with bundler hooks */
export type BoringPlugin = {
  name: string;
  setup?: (build: esbuild.PluginBuild, env: SetupEnv) => void | Promise<void>;
  /** postcss plugins, run before the config's `postcss` ones */
  postcss?: () => AcceptedPlugin[] | Promise<AcceptedPlugin[]>;
  /** compile stylesheets matching `filter` to CSS, before postcss and Lightning CSS */
  stylesheet?: {
    filter: RegExp;
    compile: (path: string, options: { sourcemap: boolean }) => Promise<CompiledStylesheet>;
  };
  /** a proxy for `url` */
  devServer?: (env: DevServerEnv) => Promise<DevServer>;
  /** with `hash`: files to list in `manifest.json`, name → file (listed as is), both relative to `outDir`. Called after every build */
  manifest?: () => Record<string, string> | Promise<Record<string, string>>;
  /** what the plugin uses outside of imports (e.g. `copy()` sources), for `knipConfig()`. `files`: globs from the cwd */
  uses?: () => PluginUses;
};

export type PluginUses = {
  packages?: string[];
  files?: string[];
};

export type CompiledStylesheet = {
  css: string;
  /** source map of `css`, if `sourcemap` is on */
  map?: string | object;
  /** imported files, rebuild on change */
  watchFiles: string[];
};

/** Like Vite's: falsy values are skipped, arrays flattened */
export type PluginOption = BoringPlugin | false | null | undefined | PluginOption[];

export type UserConfig = {
  /** entry files or glob patterns, e.g. `resources/js/*.{js,ts}` */
  input: string | string[];
  outDir: string;
  /** wipe `outDir` before building (default true, only inside the project) */
  emptyOutDir?: boolean;
  /** default `esm`, `iife` for classic scripts */
  format?: 'esm' | 'iife';
  /** shared + dynamic-import chunks, default: on for `esm` */
  splitting?: boolean;
  /** content hash in production entry file names, the URLs to load are in `manifest.json`. Default: `false` (you handle it) */
  hash?: boolean;
  /** globs whose changes reload the browser, e.g. `**\/*.php` */
  refresh?: string | string[];
  /** site URL: printed on start, proxied by `lan()` */
  url?: string;
  /** live reload server port (default: random free one). With `url`: reached at `<url host>:<reloadPort>` */
  reloadPort?: number;
  /** `tailwindcss()`, `lan()`, `copy()`, `favicons()`, esbuild plugins (e.g. project build steps) */
  plugins?: PluginOption[];
  /** extra esbuild options, merged last */
  esbuild?: esbuild.BuildOptions;
  /** postcss plugins, run after the bundler plugins' ones, before Lightning CSS */
  postcss?: AcceptedPlugin[];
  lightningcss?: LightningcssOptions;
};

/** Lightning CSS transform options the bundler doesn't set itself. `targets` default: from browserslist */
export type LightningcssOptions = Pick<
  TransformOptions<never>,
  'targets' | 'include' | 'exclude' | 'drafts' | 'nonStandard' | 'pseudoClasses' | 'errorRecovery'
>;
