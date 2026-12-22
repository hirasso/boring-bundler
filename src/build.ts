import * as esbuild from 'esbuild';
import browserslist from 'browserslist';
import { resolveToEsbuildTarget } from 'esbuild-plugin-browserslist';
import { existsSync, globSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { styleText } from 'node:util';
import { getContentHash } from './hash.ts';
import { isInside } from './paths.ts';
import { styles } from './styles.ts';
import type { BoringPlugin, Mode, PluginOption, UserConfig } from './index.ts';

/**
 * Get the plugins without falsy values and nested arrays
 */
export function getPlugins({ plugins = [] }: { plugins?: PluginOption[] }): BoringPlugin[] {
  return plugins.flatMap((plugin) => (Array.isArray(plugin) ? getPlugins({ plugins: plugin }) : plugin || []));
}

/**
 * Get the files matching `input`
 */
function getEntryPoints({ input }: UserConfig) {
  return [input].flat().flatMap((pattern) => globSync(pattern));
}

/**
 * Get the esbuild options for a config
 * @param internalPlugins appended after the user's plugins
 */
export function getBuildOptions(
  config: UserConfig,
  mode: Mode,
  internalPlugins: esbuild.Plugin[] = [],
): esbuild.BuildOptions {
  const isProduction = mode === 'production';
  const { format = 'esm', splitting = format === 'esm', hash = false, esbuild: extra = {} } = config;
  if (splitting && format !== 'esm') throw new Error('`splitting` needs `format: "esm"`');
  const plugins = getPlugins(config);
  const browsers = browserslist();

  const entryPoints = getEntryPoints(config);
  if (!entryPoints.length) throw new Error(`No entry files found for ${JSON.stringify(config.input)}`);

  const options = {
    entryPoints,
    absWorkingDir: process.cwd(),
    outdir: config.outDir,
    bundle: true,
    format,
    splitting,
    /** flat output, also for entries from different folders. Fixed names in dev: CSS injection matches them */
    entryNames: hash && isProduction ? '[name]-[hash]' : '[name]',
    chunkNames: '[name]-[hash]',
    target: resolveToEsbuildTarget(browsers, { printUnknownTargets: false }),
    minify: isProduction,
    sourcemap: !isProduction,
    /** esbuild has no default loaders for assets */
    loader: Object.fromEntries(
      ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg', '.ico', '.eot', '.ttf', '.otf', '.woff', '.woff2', '.mp4', '.webm'].map(
        (ext) => [ext, 'file'] as const,
      ),
    ),
    assetNames: '[name].[hash]',
    /** `development`/`production` export conditions. esbuild drops `module` once custom conditions are set */
    conditions: [mode, 'module'],
    define: {
      'process.env.NODE_ENV': JSON.stringify(mode),
      'import.meta.env.MODE': JSON.stringify(mode),
      'import.meta.env.DEV': String(!isProduction),
      'import.meta.env.PROD': String(isProduction),
    },
    plugins: [
      styles({ plugins, browsers, postcss: config.postcss, lightningcss: config.lightningcss }),
      /** esbuild rejects unknown keys like the bundler hooks */
      ...plugins.flatMap(({ name, setup }) => (setup ? [{ name, setup: (build: esbuild.PluginBuild) => setup(build, { hash }) }] : [])),
      /** before the reload plugin: the manifest must be up to date when browsers reload */
      ...(hash ? [manifestPlugin(config.outDir, entryPoints, plugins, isProduction)] : []),
      hintsPlugin(),
      ...internalPlugins,
    ],
    logLevel: 'info',
  } satisfies esbuild.BuildOptions;
  return {
    ...options,
    ...extra,
    loader: { ...options.loader, ...extra.loader },
    define: { ...options.define, ...extra.define },
    plugins: [...options.plugins, ...(extra.plugins ?? [])],
  };
}

/**
 * Hints for common migration errors, printed after esbuild's messages (`onEnd` runs after it logs).
 * Not `onResolve`: a JS resolver on every import slows down every build
 */
function hintsPlugin(): esbuild.Plugin {
  return {
    name: 'boring:hints',
    setup(build) {
      build.onEnd(({ errors }) => {
        if (build.initialOptions.logLevel === 'silent') return;
        const hints = [getTargetsHint(errors), ...errors.map(getExtensionHint)].filter(Boolean);
        for (const hint of new Set(hints)) console.error(`${styleText('yellow', 'Hint:')} ${hint}\n`);
      });
    },
  };
}

/** esbuild's "configured target environment" errors don't say the targets come from browserslist */
function getTargetsHint(errors: esbuild.Message[]) {
  const targets = new Set(errors.flatMap(({ text }) => text.match(/configured target environment \((.+?)\)/)?.[1] ?? []));
  if (!targets.size) return;
  return `the target environment comes from browserslist (\`.browserslistrc\` or "browserslist" in package.json, check with \`npx browserslist\`). Raise the oldest versions in it: ${[...targets].join(', ')}`;
}

/** `import './scss/foo'`: esbuild only tries `.tsx .ts .jsx .js .css .json`, Vite/webpack setups often more */
function getExtensionHint({ text, location }: esbuild.Message) {
  const path = text.match(/^Could not resolve "(\.{1,2}\/[^"]+)"$/)?.[1];
  if (!path || !location) return;
  const dir = resolve(dirname(location.file), dirname(path));
  const name = basename(path);
  const files = existsSync(dir) ? readdirSync(dir).filter((file) => [`${name}.`, `_${name}.`].some((prefix) => file.startsWith(prefix))) : [];
  if (!files.length) return;
  return `add the extension: ${files.map((file) => `"${dirname(path)}/${file}"`).join(' or ')} ("${path}" in ${location.file})`;
}

/**
 * Write `manifest.json` to `outDir`: entry name (`main.js`, `main.css`) → file, then the plugins' files as they return them.
 * `?v=<content hash>` for entries with fixed names (dev builds)
 */
function manifestPlugin(outDir: string, entryFiles: string[], plugins: BoringPlugin[], isProduction: boolean): esbuild.Plugin {
  /** dynamic-import chunks have an `entryPoint` too */
  const entryPoints = new Set(entryFiles.map((file) => resolve(file)));
  return {
    name: 'boring:manifest',
    setup(build) {
      build.initialOptions.metafile = true;
      /** entry `file` relative to `outDir` */
      const getFile = (file: string) =>
        isProduction ? file : `${file}?v=${getContentHash(readFileSync(join(outDir, file)))}`;

      build.onEnd(async (result) => {
        if (!result.metafile) return;
        const pluginFiles = await Promise.all(plugins.map(async (plugin) => (await plugin.manifest?.()) ?? {}));
        const manifest: Record<string, string> = {};
        for (const [output, { entryPoint, cssBundle }] of Object.entries(result.metafile.outputs)) {
          if (!entryPoint || !entryPoints.has(resolve(entryPoint))) continue;
          const name = basename(entryPoint, extname(entryPoint));
          manifest[`${name}${extname(output)}`] = getFile(basename(output));
          if (cssBundle) manifest[`${name}.css`] = getFile(basename(cssBundle));
        }
        Object.assign(manifest, ...pluginFiles);
        writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
      });
    },
  };
}

/**
 * Wipe `outDir` if `emptyOutDir` allows it (never the project root, anything outside it or a folder with entry files)
 */
export function emptyOutDir(config: UserConfig) {
  if (config.emptyOutDir === false) return;
  const outDir = resolve(config.outDir);
  const skip = (reason: string) =>
    console.warn(`Not emptying ${config.outDir}: ${reason}. Set \`emptyOutDir: false\` to silence this`);

  if (outDir === process.cwd() || !isInside(outDir, process.cwd())) return skip('outside of the project');
  if (getEntryPoints(config).some((file) => isInside(file, outDir))) return skip('it contains entry files');
  rmSync(outDir, { recursive: true, force: true });
}

/**
 * Build once, minified
 */
export async function build(config: UserConfig) {
  emptyOutDir(config);
  return esbuild.build(getBuildOptions(config, 'production'));
}
