import { test, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync, existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, type Server } from 'node:http';
import { connect, type AddressInfo, type Socket } from 'node:net';
import os from 'node:os';
import fs from 'node:fs';
import childProcess, { spawn } from 'node:child_process';
import readline from 'node:readline/promises';
import { once } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
import * as esbuild from 'esbuild';
import type { BuildResult, OnLoadArgs, OnLoadResult, PluginBuild } from 'esbuild';
import {
  build,
  copy,
  defineConfig,
  favicons,
  lan,
  loadConfig,
  sass,
  tailwindcss,
  watch,
  type BoringPlugin,
  type LightningcssOptions,
  type UserConfig,
} from '../src/index.ts';
import postcss from 'postcss';
import { getBuildOptions } from '../src/build.ts';
import { importPeer } from '../src/peer.ts';
import { getCssImports, knipConfig } from '../src/knip.ts';
import { SassString } from 'sass';
import { Features } from 'lightningcss';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
/** inside the repo, so the fixture resolves `tailwindcss` from node_modules */
const tmpRoot = join(root, 'tmp');

let dir: string;

function writeFiles(files: Record<string, string>) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

const read = (path: string) => readFileSync(join(dir, path), 'utf8');

const listenOn = (server: Server, port = 0) =>
  new Promise<number>((resolve) => server.listen(port, () => resolve((server.address() as AddressInfo).port)));

/** a port nothing listens on */
async function getClosedPort() {
  const server = createServer();
  const port = await listenOn(server);
  await new Promise((resolve) => server.close(resolve));
  return port;
}

before(() => {
  mkdirSync(tmpRoot, { recursive: true });
  dir = mkdtempSync(join(tmpRoot, 'fixture-'));
  writeFiles({
    '.browserslistrc': 'safari >= 13\n',
    'src/main.js': "import { shared } from './shared.js';\nshared('main');\nimport('./lazy.js');\n",
    'src/admin.js': "import { shared } from './shared.js';\nshared('admin');\n",
    'src/shared.js': 'export const shared = (name) => console.log(name);\n',
    'src/lazy.js': "console.log('lazy');\n",
    'src/style.scss': '@use "partial";\nbody { color: red; }\n',
    'src/_partial.scss': '.partial { display: flex; }\n',
    'src/plain.css': '.plain { inset: 0; }\n',
    'src/tw.css': '@import "tailwindcss";\n@source "../templates";\n',
    'templates/index.php': '<div class="grid-cols-7"></div>\n',
  });
  process.chdir(dir);
});

after(() => {
  process.chdir(root);
  rmSync(dir, { recursive: true, force: true });
});

test('loads a .mts config file, function form gets command and mode', async () => {
  writeFiles({
    'boring.config.mts': "export default ({ command, mode }) => ({ input: 'src/main.js', outDir: `${command}-${mode}` });\n",
  });
  assert.equal((await loadConfig('production')).outDir, 'build-production');
  assert.equal((await loadConfig('development')).outDir, 'serve-development');
  rmSync(join(dir, 'boring.config.mts'));
});

test('bundles the config: full TypeScript, TS helpers with their own import.meta, no temp file left', async () => {
  writeFiles({
    'config/helper.ts': 'export const getHelperDir = (): string => import.meta.dirname;\nexport const helperUrl = import.meta.url;\n',
    'enum.config.ts': [
      "import { getHelperDir, helperUrl } from './config/helper.ts';",
      "enum Dir { Out = 'out' }",
      "export default { input: 'src/main.js', outDir: [Dir.Out, getHelperDir(), helperUrl, import.meta.filename].join() };",
    ].join('\n'),
  });
  const helper = join(dir, 'config/helper.ts');
  assert.equal(
    (await loadConfig('production', 'enum.config.ts')).outDir,
    ['out', dirname(helper), `file://${helper}`, join(dir, 'enum.config.ts')].join(),
  );
  assert.deepEqual(readdirSync(join(root, 'node_modules/.cache/boring')), []);
  rmSync(join(dir, 'enum.config.ts'));
  rmSync(join(dir, 'config'), { recursive: true });
});

test('loads a .ts config in a package without "type": "module", without warnings', async () => {
  writeFiles({ 'cjs/package.json': '{}', 'cjs/boring.config.ts': "export default { input: 'src/main.js', outDir: 'cjs' };\n" });
  const warnings: Error[] = [];
  const onWarning = (warning: Error) => warnings.push(warning);
  process.on('warning', onWarning);
  try {
    assert.equal((await loadConfig('production', 'cjs/boring.config.ts')).outDir, 'cjs');
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(warnings, []);
  } finally {
    process.off('warning', onWarning);
    rmSync(join(dir, 'cjs'), { recursive: true });
  }
});

test('bundles the config into node_modules/.cache/boring, else (none, not writable) next to the config', async () => {
  const outside = mkdtempSync(join(os.tmpdir(), 'boring-config-'));
  const configs = [join(dir, 'boring.config.ts'), join(outside, 'boring.config.ts'), join(outside, 'readonly/boring.config.ts')];
  mkdirSync(join(outside, 'readonly/node_modules'), { recursive: true });
  chmodSync(join(outside, 'readonly/node_modules'), 0o555);
  const write = mock.method(fs, 'writeFileSync');
  syncBuiltinESMExports();
  try {
    for (const config of configs) {
      writeFileSync(config, "export default { input: 'src/main.js', outDir: 'out' };\n");
      assert.equal((await loadConfig('production', config)).outDir, 'out');
    }
    const bundles = write.mock.calls.map(({ arguments: [file] }) => String(file)).filter((file) => file.endsWith('.mjs'));
    assert.deepEqual(bundles.map(dirname), [join(root, 'node_modules/.cache/boring'), outside, join(outside, 'readonly')]);
    assert.deepEqual(bundles.filter((file) => existsSync(file)), []);
  } finally {
    write.mock.restore();
    syncBuiltinESMExports();
    chmodSync(join(outside, 'readonly/node_modules'), 0o755);
    rmSync(outside, { recursive: true });
    rmSync(configs[0]);
  }
});

test('rethrows config errors, removes the temp file', async () => {
  writeFiles({ 'broken.config.ts': "throw new Error('broken');\n" });
  await assert.rejects(loadConfig('production', 'broken.config.ts'), /^Error: broken$/);
  assert.deepEqual(readdirSync(join(root, 'node_modules/.cache/boring')), []);
  writeFiles({ 'syntax.config.ts': 'export default {\n' });
  await assert.rejects(loadConfig('production', 'syntax.config.ts'), /syntax\.config\.ts:2:0: ERROR: Expected identifier but found end of file/);
  rmSync(join(dir, 'broken.config.ts'));
  rmSync(join(dir, 'syntax.config.ts'));
});

test('loads .env files like Vite: mode and local ones win, set variables win over all', async () => {
  const keys = ['A', 'B', 'C', 'D', 'E'].map((key) => `BORING_TEST_${key}`);
  const files = {
    '.env': keys.map((key) => `${key}=env`).join('\n'),
    '.env.local': 'BORING_TEST_B=local\nBORING_TEST_C=local\nBORING_TEST_D=local\n',
    '.env.production': 'BORING_TEST_C=mode\nBORING_TEST_D=mode\n',
    '.env.production.local': 'BORING_TEST_D=mode-local\n',
    '.env.development': 'BORING_TEST_E=development\n',
  };
  writeFiles({
    ...files,
    'env.config.ts': `export default { input: 'src/main.js', outDir: [${keys.map((key) => `process.env.${key}`).join()}].join() };\n`,
  });
  process.env.BORING_TEST_A = 'set';
  try {
    assert.equal((await loadConfig('production', 'env.config.ts')).outDir, 'set,local,mode,mode-local,env');
  } finally {
    for (const key of keys) delete process.env[key];
    for (const file of [...Object.keys(files), 'env.config.ts']) rmSync(join(dir, file));
  }
});

test('loads a .ts config file', async () => {
  writeFiles({
    'boring.config.ts': "const outDir: string = 'out';\nexport default { input: 'src/main.js', outDir };\n",
  });
  assert.equal((await loadConfig('development')).outDir, 'out');
  rmSync(join(dir, 'boring.config.ts'));
});

test('defineConfig returns the config, loadConfig without a config file throws', async () => {
  const config = { input: 'src/main.js', outDir: 'x' };
  assert.equal(defineConfig(config), config);
  await assert.rejects(loadConfig('production'), /No config file found \(boring\.config\.ts, /);
  await assert.rejects(loadConfig('production', 'missing.ts'), /No config file found \(missing\.ts\)/);
  await assert.rejects(loadConfig('production', 'boring.config.mjs'), /Config file must be \.ts or \.mts: boring\.config\.mjs/);
});

test('getBuildOptions: no entries, extra esbuild plugins go last', () => {
  assert.throws(() => getBuildOptions({ input: 'nope/*.js', outDir: 'x' }, 'production'), /No entry files found for "nope\/\*\.js"/);
  const extra = { name: 'extra', setup() {} };
  const options = getBuildOptions({ input: 'src/main.js', outDir: 'x', esbuild: { plugins: [extra] } }, 'production');
  assert.equal(options.plugins?.at(-1), extra);
});

test('resolves development/production export conditions from the mode, keeps module', async () => {
  writeFiles({
    'node_modules/conditional/package.json': JSON.stringify({
      name: 'conditional',
      exports: { '.': { development: './dev.js', production: './prod.js', module: './module.js', default: './default.js' } },
    }),
    'node_modules/conditional/dev.js': "export default 'from-dev';\n",
    'node_modules/conditional/prod.js': "export default 'from-prod';\n",
    'node_modules/conditional/module.js': "export default 'from-module';\n",
    'node_modules/conditional/default.js': "export default 'from-default';\n",
    'node_modules/module-only/package.json': JSON.stringify({
      name: 'module-only',
      exports: { '.': { module: './module.js', default: './default.js' } },
    }),
    'node_modules/module-only/module.js': "export default 'module-only-module';\n",
    'node_modules/module-only/default.js': "export default 'module-only-default';\n",
    'src/conditions.js': "import a from 'conditional';\nimport b from 'module-only';\nconsole.log(a, b);\n",
  });
  for (const [mode, expected] of [['development', 'from-dev'], ['production', 'from-prod']] as const) {
    const options = getBuildOptions({ input: 'src/conditions.js', outDir: 'x' }, mode);
    const { outputFiles } = await esbuild.build({ ...options, plugins: [], write: false, logLevel: 'silent' });
    const js = outputFiles.find((file) => file.path.endsWith('.js'))?.text ?? '';
    assert.ok(js.includes(expected), mode);
    assert.ok(js.includes('module-only-module'), mode);
  }
  rmSync(join(dir, 'node_modules'), { recursive: true });
  rmSync(join(dir, 'src/conditions.js'));
});

test('getBuildOptions: plugins skip falsy values, flatten arrays', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((name) => ({ name, setup() {} }));
  const options = getBuildOptions({ input: 'src/main.js', outDir: 'x', plugins: [a, false, [b, null, [c]], undefined] }, 'production');
  assert.deepEqual(options.plugins?.slice(1, 4).map((plugin) => plugin.name), ['a', 'b', 'c']);
});

test('import.meta.env.MODE, DEV and PROD', async () => {
  writeFiles({ 'src/env.js': 'console.log(import.meta.env.MODE, import.meta.env.DEV, import.meta.env.PROD);\n' });
  await build({ input: 'src/env.js', outDir: 'dist/env', esbuild: { logLevel: 'silent' } });
  assert.match(read('dist/env/env.js'), /console\.log\("production",!1,!0\)/);
});

test('hints: browserslist for target errors, extensions for unresolved imports, unless silent', async (t) => {
  const error = t.mock.method(console, 'error', () => {});
  const getHints = () => error.mock.calls.map((call) => String(call.arguments[0]));
  writeFiles({
    'src/hints.js': "import './hints/sub';\nimport './hints/partial';\nimport '../src/hints/sub';\nimport './hints/none';\nimport './missing/x';\nconst { a = 1 } = {};\nconsole.log(a);\n",
    'src/hints/sub.scss': '',
    'src/hints/_partial.scss': '',
    'src/hints/unrelated.scss': '',
  });
  const config = { input: 'src/hints.js', outDir: 'dist/hints' };
  await assert.rejects(build({ ...config, esbuild: { logLevel: 'silent' } }));
  assert.deepEqual(getHints(), []);
  /** esbuild prints its errors to stderr directly */
  await assert.rejects(build({ ...config, esbuild: { logLevel: 'error' } }));
  assert.equal(getHints().length, 4);
  assert.match(getHints()[0]!, /comes from browserslist .*: "safari13"/);
  assert.match(getHints()[1]!, /add the extension: "\.\/hints\/sub\.scss" \("\.\/hints\/sub" in src\/hints\.js\)/);
  assert.match(getHints()[2]!, /add the extension: "\.\/hints\/_partial\.scss"/);
  assert.match(getHints()[3]!, /add the extension: "\.\.\/src\/hints\/sub\.scss"/);

  /** errors without a location, e.g. from plugins */
  error.mock.resetCalls();
  const plugin = getBuildOptions({ input: 'src/main.js', outDir: 'x' }, 'production').plugins!.find(({ name }) => name === 'boring:hints')!;
  let onEnd: (result: { errors: Partial<esbuild.Message>[] }) => void = () => {};
  await plugin.setup({ initialOptions: {}, onEnd: (callback: typeof onEnd) => (onEnd = callback) } as unknown as PluginBuild);
  onEnd({ errors: [{ text: 'Could not resolve "./hints/sub"', location: null }] });
  assert.deepEqual(getHints(), []);
});

test('emptyOutDir: never the project root, outside of it or a folder with entry files', async () => {
  const warn = mock.method(console, 'warn', () => {});
  const outside = `../${basename(dir)}-outside`;
  try {
    writeFiles({
      'keep.txt': 'x',
      [`${outside}/keep.txt`]: 'x',
      'assets/keep.txt': 'x',
      'assets/src/main.js': 'console.log(1);\n',
      '..dots/keep.txt': 'x',
    });
    for (const [input, outDir] of [
      ['src/lazy.js', '.'],
      ['src/lazy.js', outside],
      ['assets/src/main.js', 'assets'],
    ]) {
      await build({ input, outDir, esbuild: { logLevel: 'silent' } });
      assert.ok(existsSync(join(dir, outDir, 'keep.txt')), outDir);
    }
    assert.equal(warn.mock.callCount(), 3);
    assert.match(String(warn.mock.calls[2]?.arguments[0]), /contains entry files/);

    /** a folder name starting with `..` is still inside */
    await build({ input: 'src/lazy.js', outDir: '..dots', esbuild: { logLevel: 'silent' } });
    assert.ok(!existsSync(join(dir, '..dots/keep.txt')));
    assert.equal(warn.mock.callCount(), 3);
  } finally {
    warn.mock.restore();
    rmSync(join(dir, outside), { recursive: true, force: true });
  }
});

/**
 * Run the styles plugin's setup with a fake build: get its css onLoad callback
 */
async function getCssLoader(plugins: BoringPlugin[]) {
  const loaders: ((args: OnLoadArgs) => Promise<OnLoadResult>)[] = [];
  const [styles] = getBuildOptions({ input: 'src/main.js', outDir: 'x', plugins }, 'production').plugins ?? [];
  await styles!.setup({ initialOptions: {}, onLoad: (_options: unknown, callback: never) => loaders.push(callback) } as unknown as PluginBuild);
  return (path: string) => loaders[0]!({ path: join(dir, path) } as OnLoadArgs);
}

test('styles: reloads files changed while loading (max 3 times), reports plugin errors', async (t) => {
  /** a clock ahead of the fixture's mtimes, moved only by touch(): independent of real timing and fs clock */
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 60_000 });
  const touch = () => {
    /** Linux coarse fs clock: mtime a few ms behind Date.now() */
    const mtime = new Date(Date.now() - 5);
    utimesSync(join(dir, 'src/plain.css'), mtime, mtime);
    t.mock.timers.tick(1000);
  };
  let behavior: 'touch-once' | 'touch-always' | 'throw-string' | 'throw-remote' = 'touch-once';
  let runs = 0;
  const load = await getCssLoader([
    {
      name: 'test',
      postcss: () => [
        {
          postcssPlugin: 'test',
          Once(_root, { result }) {
            runs++;
            if (behavior === 'throw-string') throw 'plain string';
            if (behavior === 'throw-remote') throw Object.assign(new Error('remote'), { span: { url: new URL('https://example.test/a.scss') } });
            if (behavior === 'touch-always' || runs === 1) touch();
            result.messages.push({ type: 'dependency', plugin: 'test', file: join(tmpRoot, 'missing.css'), parent: '' });
          },
        },
      ],
    },
  ]);

  /** a missing watch file isn't stale */
  assert.ok((await load('src/plain.css')).contents);
  assert.equal(runs, 2);

  behavior = 'touch-always';
  runs = 0;
  assert.ok((await load('src/plain.css')).contents);
  assert.equal(runs, 3);

  behavior = 'throw-string';
  assert.deepEqual(await load('src/plain.css'), { errors: [{ text: 'plain string' }], watchFiles: [] });

  behavior = 'throw-remote';
  assert.deepEqual(await load('src/plain.css'), { errors: [{ text: 'remote' }], watchFiles: [] });
});

test('builds iife bundles and styles', async () => {
  await build({
    input: ['src/main.js', 'src/style.scss', 'src/plain.css'],
    outDir: 'dist/iife',
    format: 'iife',
    plugins: [sass()],
    esbuild: { logLevel: 'silent' },
  });
  assert.match(read('dist/iife/main.js'), /^"use strict";\(\(\)=>\{/);
  assert.doesNotMatch(read('dist/iife/main.js'), /EventSource/);
  assert.match(read('dist/iife/style.css'), /\.partial\{display:flex\}/);
  assert.match(read('dist/iife/plain.css'), /top:0/);
});

test('CSS source maps follow `sourcemap`, also in production', async () => {
  writeFiles({ 'src/mapped.scss': '@use "partial";\n@use "virtual";\n' });
  const virtual = {
    canonicalize: (url: string) => (url === 'virtual' ? new URL('virtual:x') : null),
    load: () => ({ contents: '.v { color: red; }', syntax: 'scss' as const }),
  };
  await build({
    input: ['src/mapped.scss', 'src/plain.css'],
    outDir: 'dist/maps',
    plugins: [sass({ importers: [virtual] })],
    esbuild: { sourcemap: true, logLevel: 'silent' },
  });
  const getSources = (file: string) => JSON.parse(read(`dist/maps/${file}.map`)).sources.sort();
  assert.deepEqual(getSources('mapped.css'), ['../../src/_partial.scss', '../../src/mapped.scss', 'data:;charset=utf-8,.v%20%7B%20color:%20red;%20%7D']);
  assert.deepEqual(getSources('plain.css'), ['../../src/plain.css']);
});

test('sass(): options, loadPaths added to node_modules, .sass files', async () => {
  writeFiles({
    'src/options.scss': '@use "lib";\n@use "pkg/mixin";\n.a { color: lib.$color; border-color: brand(); }\n',
    'src/lib/_lib.scss': '$color: blue;\n',
    'node_modules/pkg/_mixin.scss': '.pkg { display: block; }\n',
    'src/indented.sass': '.b\n  color: red\n',
  });
  await build({
    input: ['src/options.scss', 'src/indented.sass'],
    outDir: 'dist/sass',
    plugins: [sass({ loadPaths: ['src/lib'], functions: { 'brand()': () => new SassString('green', { quotes: false }) } })],
    esbuild: { logLevel: 'silent' },
  });
  assert.match(read('dist/sass/options.css'), /\.pkg\{display:block\}\.a\{color:#00f;border-color:green\}/);
  assert.match(read('dist/sass/indented.css'), /\.b\{color:red\}/);
});

test('lightningcss options, postcss plugins before Lightning CSS, its warnings', async () => {
  writeFiles({ 'src/warn.css': '.a:hovr { color: red; }\n' });
  const { warnings } = await build({
    input: ['src/plain.css', 'src/warn.css'],
    outDir: 'dist/css-options',
    lightningcss: { exclude: Features.LogicalProperties },
    /** for Safari 13, Lightning CSS expands `inset` and (if enabled) `inset-block` */
    postcss: [{ postcssPlugin: 'add', Rule: (rule) => void rule.append({ prop: 'inset', value: '1px' }, { prop: 'inset-block', value: '2px' }) }],
    esbuild: { logLevel: 'silent' },
  });
  const css = read('dist/css-options/plain.css');
  assert.match(css, /left:1px/);
  assert.match(css, /inset-block:2px/);
  assert.doesNotMatch(css, /top:2px/);
  assert.deepEqual(
    warnings.map(({ text, location }) => [text, location?.file, location?.line]),
    [["'hovr' is not recognized as a valid pseudo-class. Did you mean '::hovr' (pseudo-element) or is this a typo?", 'src/warn.css', 1]],
  );
});

test('style errors and warnings point to the source, with or without source maps', async () => {
  writeFiles({
    'src/ie.css': '.a { color: red; }\n.b {\n  *zoom: 1;\n}\n',
    'src/ie.js': "import './ie.css';\nimport './ie.scss';\n",
    'src/ie.scss': '@use "ie-partial";\n.c { color: red; }\n',
    'src/_ie-partial.scss': '.d { color: red; }\n.e {\n  *zoom: 1;\n}\n',
    'src/virtual.scss': '@use "vzoom";\n',
    'src/warn.scss': '$c: red;\n\n.a:hovr { color: $c; }\n',
    'src/undefined.scss': '.a {\n  color: $nope;\n}\n',
    'src/virtual-undefined.scss': '@use "vundefined";\n',
    'src/unclosed.css': '.a {\n  color: red;\n',
  });
  const virtual = {
    canonicalize: (url: string) => (['vzoom', 'vundefined'].includes(url) ? new URL(`virtual:${url}`) : null),
    load: (url: URL) => ({ contents: url.pathname === 'vundefined' ? '.v { color: $nope; }' : '.v { *zoom: 1; }', syntax: 'scss' as const }),
  };
  const getMessages = async (input: string, sourcemap: boolean, config: Partial<UserConfig> = {}) => {
    const { errors, warnings } = await build({
      input,
      outDir: 'dist/errors',
      plugins: [sass({ importers: [virtual] })],
      ...config,
      esbuild: { sourcemap, logLevel: 'silent' },
    }).catch((error: { errors: esbuild.Message[] }) => ({ errors: error.errors, warnings: [] }));
    return [...errors, ...warnings]
      .map(({ text, location, notes }) => [
        text,
        location && `${location.file}:${location.line}:${location.column} ${location.lineText}`,
        ...notes.map((note) => note.text).filter((note) => !note.startsWith('The plugin')),
      ])
      .sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  };

  for (const sourcemap of [false, true]) {
    assert.deepEqual(await getMessages('src/ie.js', sourcemap), [
      ['Unexpected token Semicolon', 'src/_ie-partial.scss:3:2   *zoom: 1;'],
      ['Unexpected token Semicolon', 'src/ie.css:3:10   *zoom: 1;'],
    ]);
    assert.deepEqual(await getMessages('src/warn.scss', sourcemap), [
      [
        "'hovr' is not recognized as a valid pseudo-class. Did you mean '::hovr' (pseudo-element) or is this a typo?",
        'src/warn.scss:3:0 .a:hovr { color: $c; }',
      ],
    ]);
  }
  assert.deepEqual(await getMessages('src/virtual.scss', false), [['Unexpected token Semicolon', 'data:;charset=utf-8,.v%20%7B%20*zoom:%201;%20%7D:1:5 .v { *zoom: 1; }']]);

  assert.deepEqual(await getMessages('src/undefined.scss', false), [
    ['Undefined variable.', 'src/undefined.scss:2:9   color: $nope;', 'src/undefined.scss 2:10  root stylesheet'],
  ]);
  assert.deepEqual((await getMessages('src/virtual-undefined.scss', false))[0]?.[1], 'virtual:vundefined:1:12 .v { color: $nope; }');
  assert.deepEqual(await getMessages('src/unclosed.css', false, { postcss: [{ postcssPlugin: 'noop' }] }), [
    ['Unclosed block', 'src/unclosed.css:1:0 .a {'],
  ]);
  assert.deepEqual(
    await getMessages('src/plain.css', false, { postcss: [{ postcssPlugin: 'throws', Once: () => { throw new postcss.CssSyntaxError('no position'); } }] }),
    [['throws: <css input>: no position', null]],
  );
  /** Lightning CSS errors without a position */
  assert.deepEqual(
    await getMessages('src/plain.css', false, { lightningcss: { cssModules: { pattern: '[foo]' } } as LightningcssOptions }),
    [['Error parsing CSS modules pattern: unknown placeholder "[foo]" at index 0', null]],
  );
});

test('*.module.css and *.module.scss are CSS Modules', async () => {
  writeFiles({
    'src/modules.js': "import a from './a.module.css';\nimport b from './b.module.scss';\nconsole.log(a.box, b.item);\n",
    /** no warning for `:global` */
    'src/a.module.css': '.box { color: red; }\n:global(.page) .box { color: blue; }\n',
    'src/b.module.scss': '.item { color: blue; }\n',
  });
  const { warnings } = await build({
    input: 'src/modules.js',
    outDir: 'dist/modules',
    plugins: [sass()],
    /** minify shortens the class names */
    esbuild: { minify: false, logLevel: 'silent' },
  });
  assert.match(read('dist/modules/modules.css'), /\.a_box \{/);
  assert.match(read('dist/modules/modules.css'), /\.b_module_item \{/);
  assert.match(read('dist/modules/modules.js'), /"a_box"/);
  assert.match(read('dist/modules/modules.css'), /^\.page \.a_box \{/m);
  assert.deepEqual(warnings, []);
});

test('Sass files without sass(): hint', async () => {
  await assert.rejects(build({ input: 'src/style.scss', outDir: 'dist/no-sass', esbuild: { logLevel: 'silent' } }), {
    message: /Sass files need the sass\(\) plugin/,
  });
});

test('splitting needs esm', async () => {
  await assert.rejects(build({ input: 'src/main.js', outDir: 'dist/x', format: 'iife', splitting: true }), /format: "esm"/);
});

test('defaults to esm + splitting, chunks named [name]-[hash]', async () => {
  await build({ input: 'src/{main,admin}.js', outDir: 'dist/esm', esbuild: { logLevel: 'silent' } });
  assert.match(read('dist/esm/main.js'), /^import/);
  const files = readdirSync(join(dir, 'dist/esm'));
  assert.ok(files.includes('main.js') && files.includes('admin.js'));
  assert.ok(files.some((file) => /^lazy-[A-Z0-9]+\.js$/.test(file)), files.join());
  assert.ok(files.some((file) => /^chunk-[A-Z0-9]+\.js$/.test(file)), files.join());
});

test('tailwindcss() scans @source templates', async () => {
  await build({ input: 'src/tw.css', outDir: 'dist/tw', plugins: [tailwindcss()], esbuild: { logLevel: 'silent' } });
  assert.match(read('dist/tw/tw.css'), /\.grid-cols-7/);
});

test('tailwindcss() without tailwindcss in the project falls back to @tailwindcss/postcss', async () => {
  const outside = mkdtempSync(join(os.tmpdir(), 'boring-tw-'));
  process.chdir(outside);
  try {
    const [plugin] = await tailwindcss().postcss!();
    assert.equal((plugin as { postcssPlugin?: string }).postcssPlugin, '@tailwindcss/postcss');
  } finally {
    process.chdir(dir);
    rmSync(outside, { recursive: true });
  }
});

/**
 * Run `callback` in `tw3/`, a package with Tailwind v3
 */
async function inTailwind3(callback: () => Promise<void>) {
  writeFiles({
    'tw3/tailwind.config.ts': "export default { content: ['./templates/**/*.php'], future: { hoverOnlyWhenSupported: true } };\n",
    'tw3/src/app.css': '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n',
    'tw3/src/second.css': '.button { @apply flex hover:underline; }\n',
    'tw3/templates/nested/index.php': '<div class="grid-cols-7 hover:underline"></div>\n',
  });
  mkdirSync(join(dir, 'tw3/node_modules'), { recursive: true });
  symlinkSync(join(root, 'node_modules/tailwindcss-v3'), join(dir, 'tw3/node_modules/tailwindcss'));
  process.chdir(join(dir, 'tw3'));
  try {
    await callback();
  } finally {
    process.chdir(dir);
    rmSync(join(dir, 'tw3'), { recursive: true });
  }
}

test('tailwindcss() with v3: tailwind.config.*, @apply in a separate stylesheet, output through Lightning CSS', async () => {
  await inTailwind3(async () => {
    await build({ input: 'src/*.css', outDir: 'dist', plugins: [tailwindcss()], esbuild: { logLevel: 'silent' } });
    const app = read('tw3/dist/app.css');
    assert.match(app, /box-sizing:border-box/);
    assert.match(app, /--tw-ring-color/);
    assert.match(app, /\.grid-cols-7/);
    assert.match(app, /@media ?\(hover:hover\) ?and \(pointer:fine\)/);
    const second = read('tw3/dist/second.css');
    assert.match(second, /\.button\{display:flex\}/);
    assert.match(second, /@media ?\(hover:hover\) ?and \(pointer:fine\)\{\.button:hover\{/);
  });
});

test('watch: tailwindcss() with v3 rebuilds on template edits', async () => {
  await inTailwind3(async () => {
    const watcher = await watch({ input: 'src/app.css', outDir: 'dist', plugins: [tailwindcss()], esbuild: { logLevel: 'silent' } });
    try {
      const sse = await listen(watcher.reloadUrl!);
      /** esbuild polls for changes */
      await new Promise((resolve) => setTimeout(resolve, 300));
      writeFiles({ 'tw3/templates/nested/index.php': '<div class="grid-cols-9"></div>\n' });
      await sse.waitFor(/^css /);
      assert.match(read('tw3/dist/app.css'), /\.grid-cols-9/);
      sse.close();
    } finally {
      await watcher.stop();
    }
  });
});

test('flat output for entries from different folders', async () => {
  writeFiles({ 'resources/js/front.js': 'console.log(1);\n', 'resources/css/front.css': '.a { color: red; }\n' });
  await build({ input: 'resources/{js,css}/*', outDir: 'dist/flat', esbuild: { logLevel: 'silent' } });
  assert.deepEqual(readdirSync(join(dir, 'dist/flat')).sort(), ['front.css', 'front.js']);
});

test('hash: dev builds keep fixed names, the manifest adds content hashes, also for CSS bundles', async () => {
  const buildDev = (config: UserConfig) => esbuild.build(getBuildOptions(config, 'development'));
  writeFiles({ 'src/styled.js': "import './plain.css';\nconsole.log('styled');\n" });
  await buildDev({
    input: ['src/{main,styled}.js', 'src/style.scss'],
    outDir: 'dist/query',
    hash: true,
    plugins: [sass()],
    esbuild: { logLevel: 'silent' },
  });
  const manifest = JSON.parse(read('dist/query/manifest.json'));
  assert.deepEqual(Object.keys(manifest).sort(), ['main.js', 'style.css', 'styled.css', 'styled.js']);
  for (const [name, file] of Object.entries(manifest)) assert.match(String(file), new RegExp(`^${name}\\?v=[0-9a-f]{8}$`));

  writeFiles({ 'src/styled.js': "import './plain.css';\nconsole.log('changed');\n" });
  await buildDev({ input: 'src/styled.js', outDir: 'dist/query', hash: true, esbuild: { logLevel: 'silent' } });
  const changed = JSON.parse(read('dist/query/manifest.json'));
  assert.notEqual(changed['styled.js'], manifest['styled.js']);
  assert.equal(changed['styled.css'], manifest['styled.css']);
});

test('hash: production builds hash entry names, no manifest after failed builds', async () => {
  const config = { input: 'src/{main,styled}.js', outDir: 'dist/hashed', hash: true, esbuild: { logLevel: 'silent' } } as const;
  await build(config);
  const manifest = JSON.parse(read('dist/hashed/manifest.json'));
  assert.match(manifest['main.js'], /^main-[A-Z0-9]{8}\.js$/);
  assert.match(manifest['styled.css'], /^styled-[A-Z0-9]{8}\.css$/);
  for (const file of Object.values<string>(manifest)) assert.ok(existsSync(join(dir, 'dist/hashed', file)), file);

  assert.equal(getBuildOptions(config, 'development').entryNames, '[name]');

  writeFiles({ 'src/syntax-error.js': 'const = 1;\n' });
  await assert.rejects(build({ ...config, input: 'src/syntax-error.js', outDir: 'dist/failed' }));
  assert.ok(!existsSync(join(dir, 'dist/failed/manifest.json')));
});

test('emptyOutDir', async () => {
  writeFiles({ 'dist/keep/foreign.txt': 'x' });
  await build({ input: 'src/main.js', outDir: 'dist/keep', emptyOutDir: false, esbuild: { logLevel: 'silent' } });
  assert.ok(existsSync(join(dir, 'dist/keep/foreign.txt')));
  await build({ input: 'src/main.js', outDir: 'dist/keep', esbuild: { logLevel: 'silent' } });
  assert.ok(!existsSync(join(dir, 'dist/keep/foreign.txt')));
});

/**
 * Collect server-sent events from the reload server
 */
async function listen(url: string) {
  const events: string[] = [];
  const controller = new AbortController();
  const response = await fetch(url, { signal: controller.signal });
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return;
        for (const block of decoder.decode(value).split('\n\n')) {
          const [, event, data] = block.match(/event: (\w+)\ndata: (.*)/) ?? [];
          if (event) events.push(`${event} ${data}`);
        }
      }
    } catch {
      /** aborted */
    }
  })();
  const waitFor = async (pattern: RegExp) => {
    for (let i = 0; i < 100; i++) {
      const index = events.findIndex((event) => pattern.test(event));
      if (index !== -1) return events.splice(0, index + 1).at(-1);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`No event matching ${pattern}, got: ${events.join(', ')}`);
  };
  return { waitFor, close: () => controller.abort() };
}

test('watch: css injection, reload, refresh, one reload client with splitting, stale chunks removed', async () => {
  const watcher = await watch({
    input: ['src/{main,admin}.js', 'src/style.scss', 'src/tw.css'],
    outDir: 'dist/dev',
    plugins: [sass(), tailwindcss()],
    refresh: '**/*.php',
    esbuild: { logLevel: 'silent' },
  });
  try {
    assert.ok(watcher.reloadUrl);
    const chunk = readdirSync(join(dir, 'dist/dev')).find((file) => file.startsWith('chunk-'));
    assert.ok(chunk);
    for (const file of ['main.js', chunk]) assert.match(read(`dist/dev/${file}`), /__boringLiveReload/);

    const sse = await listen(watcher.reloadUrl);
    /** esbuild polls for changes */
    await new Promise((resolve) => setTimeout(resolve, 300));

    writeFiles({ 'src/_partial.scss': '.partial { display: grid; }\n' });
    /** Tailwind also scans the partial (finds `grid`): tw.css may get its own event first */
    await sse.waitFor(/^css \[.*"style\.css"/);

    writeFiles({ 'src/shared.js': 'export const shared = (name) => console.info(name);\n' });
    assert.equal(await sse.waitFor(/^reload/), 'reload ');
    const chunks = readdirSync(join(dir, 'dist/dev')).filter((file) => file.startsWith('chunk-'));
    assert.ok(!chunks.includes(chunk), chunks.join());
    assert.equal(chunks.filter((file) => file.endsWith('.js')).length, 1, chunks.join());

    writeFiles({ 'templates/index.php': '<div class="grid-cols-9"></div>\n' });
    assert.equal(await sse.waitFor(/^reload/), 'reload ');
    assert.match(read('dist/dev/tw.css'), /\.grid-cols-9/);
    sse.close();
  } finally {
    await watcher.stop();
  }
});

test('watch: fixing a broken sass partial rebuilds', async () => {
  writeFiles({ 'src/broken.scss': '@use "broken-partial";\n', 'src/_broken-partial.scss': '.broken { color: }\n' });
  const watcher = await watch({
    input: 'src/broken.scss',
    outDir: 'dist/broken',
    plugins: [sass()],
    esbuild: { logLevel: 'silent' },
  });
  try {
    const sse = await listen(watcher.reloadUrl);
    await new Promise((resolve) => setTimeout(resolve, 300));
    writeFiles({ 'src/_broken-partial.scss': '.broken { color: red; }\n' });
    await sse.waitFor(/^css \["broken\.css"\]/);
    sse.close();
  } finally {
    await watcher.stop();
  }
});

test('watch: reloadPort with url, refresh despite build errors, stop ends reload streams', async () => {
  writeFiles({ 'src/refresh.js': 'console.log(1);\n', 'src/theme.json': '{}' });
  const reloadPort = await getClosedPort();
  const log = mock.method(console, 'log', () => {});
  const watcher = await watch({
    input: 'src/refresh.js',
    outDir: 'dist/refresh',
    url: 'https://example.test',
    reloadPort,
    refresh: ['*.php', 'src/theme.json', 'missing/**'],
    esbuild: { logLevel: 'silent' },
  });
  log.mock.restore();
  let sse;
  try {
    assert.equal(watcher.reloadUrl, `https://example.test:${reloadPort}`);
    sse = await listen(`http://localhost:${reloadPort}`);
    writeFiles({ 'src/refresh.js': 'console.log(;\n' });
    await new Promise((resolve) => setTimeout(resolve, 300));
    writeFiles({ 'page.php': '<?php' });
    assert.equal(await sse.waitFor(/^reload/), 'reload ');
    writeFiles({ 'src/theme.json': '{ "a": 1 }' });
    assert.equal(await sse.waitFor(/^reload/), 'reload ');
  } finally {
    await watcher.stop();
    sse?.close();
  }
});

test('watch: own log lines at the default log level', async () => {
  writeFiles({ 'src/log.js': 'console.log(1);\n', 'src/log.css': '.log { color: red; }\n', 'log/page.html': '' });
  const log = mock.method(console, 'log', () => {});
  const waitForLog = async (pattern: RegExp) => {
    for (let i = 0; i < 100; i++) {
      if (log.mock.calls.some((call) => pattern.test(String(call.arguments[0])))) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`No log line matching ${pattern}`);
  };
  const watcher = await watch({ input: ['src/log.js', 'src/log.css'], outDir: 'dist/log', refresh: 'log/*.html' });
  try {
    await waitForLog(/built in/);
    /** esbuild polls for changes */
    await new Promise((resolve) => setTimeout(resolve, 300));
    writeFiles({ 'src/log.css': '.log { color: blue; }\n' });
    await waitForLog(/log\.css .*css injected/);
    writeFiles({ 'src/log.js': 'console.log(2);\n' });
    await waitForLog(/log\.js .*\(reload\)/);
    writeFiles({ 'src/log.js': 'console.log(2 );\n' });
    await waitForLog(/no changes/);
    writeFiles({ 'log/page.html': '<p>' });
    await waitForLog(/page\.html .*\(reload\)/);
  } finally {
    await watcher.stop();
    log.mock.restore();
  }
});

test('watch: a failing start stops the servers already running', async () => {
  const reloadPort = await getClosedPort();
  let isStopped = false;
  const started = { name: 'started', devServer: async () => ({ stop: () => (isStopped = true) }) };
  await assert.rejects(
    watch({ input: 'src/lazy.js', outDir: 'dist/fail', reloadPort, plugins: [started, lan()] }),
    /needs `url`/,
  );
  assert.ok(isStopped);
  const server = createServer();
  assert.equal(await listenOn(server, reloadPort), reloadPort, 'reload server closed');
  server.close();
});

test('copy(): folders, files and globs below their base, real files from symlinked packages (pnpm)', async () => {
  writeFiles({
    'static/logo.svg': '<svg/>',
    'static/sub/a.txt': 'a',
    'vendor-lib/lib.js': '1',
    'vendor-lib/plugins/p/p.js': '2',
    'vendor-lib/README.md': 'x',
  });
  rmSync(join(dir, 'node_modules/linked-lib'), { force: true });
  symlinkSync(join(dir, 'vendor-lib'), join(dir, 'node_modules/linked-lib'));
  await build({
    input: 'src/main.js',
    outDir: 'dist/copy',
    plugins: [
      copy([
        { src: 'static', dest: 'static' },
        { src: 'vendor-lib/**/*.js', dest: 'static/lib' },
        { src: 'static/logo.svg', dest: '.' },
        { src: 'node_modules/linked-lib/**/*.js', dest: 'linked' },
      ]),
    ],
    esbuild: { logLevel: 'silent' },
  });
  for (const file of ['static/logo.svg', 'static/sub/a.txt', 'static/lib/lib.js', 'static/lib/plugins/p/p.js', 'logo.svg']) {
    assert.ok(existsSync(join(dir, 'dist/copy', file)), file);
  }
  for (const file of ['linked/lib.js', 'linked/plugins/p/p.js']) {
    assert.ok(!lstatSync(join(dir, 'dist/copy', file)).isSymbolicLink(), file);
  }
  assert.ok(!existsSync(join(dir, 'dist/copy/static/lib/README.md')));
  await assert.rejects(
    build({ input: 'src/main.js', outDir: 'dist/copy', plugins: [copy([{ src: 'nope/*', dest: '.' }])], esbuild: { logLevel: 'silent' } }),
    /nothing found for nope/,
  );
});

test('favicons(): icons, manifest, favicon.ico in another folder', async () => {
  writeFiles({
    'icon.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="red"/></svg>',
  });
  await build({
    input: 'src/main.js',
    outDir: 'dist/fav',
    plugins: [favicons({ src: 'icon.svg', name: 'Test Site', shortName: 'TS', copyIcoTo: 'public' })],
    esbuild: { logLevel: 'silent' },
  });
  assert.deepEqual(readdirSync(join(dir, 'dist/fav/favicons')).sort(), [
    'android-chrome-192x192.png',
    'android-chrome-512x512.png',
    'apple-touch-icon-180x180.png',
    'browserconfig.xml',
    'favicon.ico',
    'favicon.svg',
    'manifest.webmanifest',
    'mstile-310x310.png',
  ]);
  assert.ok(existsSync(join(dir, 'public/favicon.ico')));
  assert.equal(JSON.parse(read('dist/fav/favicons/manifest.webmanifest')).short_name, 'TS');
  await assert.rejects(
    build({
      input: 'src/main.js',
      outDir: 'dist/fav',
      plugins: [favicons({ src: 'missing.svg', name: 'Test Site' })],
      hash: true,
      esbuild: { logLevel: 'silent' },
    }),
    /missing\.svg/,
  );
});

test('hash: copy() lists its files with ?v=, favicons() hashes them, also in dev builds', async () => {
  writeFiles({
    'static/logo.svg': '<svg/>',
    'static/sub/a.txt': 'a',
    'robots.txt': 'User-agent: *',
    'icon.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="blue"/></svg>',
  });
  const plugins = [
    copy([
      { src: 'static', dest: 'static' },
      { src: 'robots.txt', dest: '.' },
    ]),
    favicons({ src: 'icon.svg', name: 'Site', copyIcoTo: 'public-hash' }),
  ];
  const config = { input: 'src/main.js', outDir: 'dist/hash-plugins', hash: true, plugins, esbuild: { logLevel: 'silent' } } as const;
  await build(config);
  const manifest: Record<string, string> = JSON.parse(read('dist/hash-plugins/manifest.json'));
  assert.match(manifest['favicons/favicon.ico']!, /^favicons\/favicon-[0-9a-f]{8}\.ico$/);
  for (const file of Object.values(manifest)) assert.ok(existsSync(join(dir, 'dist/hash-plugins', file.split('?')[0]!)), file);
  assert.match(manifest['static/logo.svg']!, /^static\/logo\.svg\?v=[0-9a-f]{8}$/);
  assert.match(manifest['static/sub/a.txt']!, /^static\/sub\/a\.txt\?v=[0-9a-f]{8}$/);
  assert.match(manifest['robots.txt']!, /^robots\.txt\?v=[0-9a-f]{8}$/);
  assert.ok(existsSync(join(dir, 'public-hash/favicon.ico')), 'fixed name in `copyIcoTo`');

  const webmanifest = JSON.parse(read(`dist/hash-plugins/${manifest['favicons/manifest.webmanifest']}`));
  assert.equal(webmanifest.name, 'Site');
  assert.equal(`favicons/${webmanifest.icons[0].src}`, manifest['favicons/android-chrome-192x192.png']);

  await esbuild.build(getBuildOptions(config, 'development'));
  const dev: Record<string, string> = JSON.parse(read('dist/hash-plugins/manifest.json'));
  const { 'main.js': main, ...devPluginFiles } = dev;
  const { 'main.js': _, ...pluginFiles } = manifest;
  assert.match(main!, /^main\.js\?v=[0-9a-f]{8}$/);
  assert.deepEqual(devPluginFiles, pluginFiles, 'plugin files: same names as in production');
});

test('copy() and favicons() write to the cwd without outdir', async () => {
  writeFiles({
    'static/logo.svg': '<svg/>',
    'icon.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64"/></svg>',
  });
  const onEnd: Parameters<PluginBuild['onEnd']>[0][] = [];
  const fakeBuild = { initialOptions: {}, onEnd: (callback) => onEnd.push(callback) } as Partial<PluginBuild> as PluginBuild;
  await copy([{ src: 'static/logo.svg', dest: 'copied' }]).setup!(fakeBuild, { hash: false });
  assert.ok(existsSync(join(dir, 'copied/logo.svg')));
  await favicons({ src: 'icon.svg', name: 'Site', dest: 'fav-cwd', favilib: { icons: { yandex: true } } }).setup!(fakeBuild, { hash: false });
  const result = {} as BuildResult;
  await onEnd[0]!(result);
  assert.equal(JSON.parse(read('fav-cwd/manifest.webmanifest')).short_name, 'Site');
  assert.ok(existsSync(join(dir, 'fav-cwd/yandex-browser-50x50.png')), '`icons` merged with the default set');
  assert.ok(!existsSync(join(dir, 'fav-cwd/apple-touch-icon-57x57.png')));
  /** rebuilds don't wait */
  await onEnd[0]!(result);
});

test('knipConfig(): entries from the config and local copy() sources, copy() packages as used, user overrides on top', async () => {
  writeFiles({
    'static/logo.svg': '<svg/>',
    'boring.config.ts': [
      `import { copy } from ${JSON.stringify(join(root, 'src/index.ts'))};`,
      'export default {',
      "  input: ['src/*.js', 'src/style.scss'],",
      "  outDir: 'dist/knip',",
      '  plugins: [',
      "    copy([{ src: 'node_modules/lazysizes/**/*.js', dest: 'vendor' }, { src: 'static', dest: 'static' }]),",
      "    [false, copy([{ src: './node_modules/@scope/pkg', dest: 'pkg' }, { src: 'node_modules/lazysizes/plugins', dest: 'p' }])],",
      "    copy([{ src: 'static/logo.svg', dest: '.' }, { src: 'img/**/*.png', dest: 'img' }, { src: 'static', dest: 'again' }]),",
      "    { name: 'other' },",
      '  ],',
      '};',
    ].join('\n'),
  });
  try {
    const css = (text: string) => text;
    const config = await knipConfig({ entry: 'tools/*.ts', ignoreDependencies: [/^@types\//], compilers: { html: css }, ignore: ['tmp/**'] })();
    assert.deepEqual(config.entry, ['boring.config.ts', 'src/*.js', 'src/style.scss', 'static/**', 'static/logo.svg', 'img/**/*.png', 'tools/*.ts']);
    assert.deepEqual(config.ignoreDependencies, ['lazysizes', '@scope/pkg', /^@types\//]);
    assert.deepEqual(Object.keys(config.compilers!), ['css', 'html']);
    assert.deepEqual(config.ignore, ['tmp/**']);
    assert.deepEqual((await knipConfig({ compilers: undefined })()).compilers, undefined);
    /** the config's `copy()` is a bundled copy, not covered */
    const entries = [{ src: './node_modules/@scope/pkg/*.js', dest: '.' }, { src: 'node_modules/a', dest: '.' }, { src: 'static', dest: '.' }];
    assert.deepEqual(copy(entries).uses!(), { packages: ['@scope/pkg', 'a'], files: ['static/**'] });
  } finally {
    rmSync(join(dir, 'boring.config.ts'));
  }
});

test('knipConfig(): CSS imports as JS imports, without comments and URLs', () => {
  const css = [
    '@import "swiper/css";',
    "@import url('./base.css') layer(base);",
    '@import url(theme.css);',
    '@plugin "@tailwindcss/typography";',
    '@reference "../app.css";',
    '/* @import "commented"; */',
    '@import "https://fonts.example.com/x.css";',
    '@import url(//cdn.example.com/y.css);',
    '.a { background: url("img.png"); }',
  ].join('\n');
  assert.equal(
    getCssImports(css),
    ["import 'swiper/css';", "import './base.css';", "import 'theme.css';", "import '@tailwindcss/typography';", "import '../app.css';"].join('\n'),
  );
});

test('missing peer: install hint from lockfiles, else npm', async () => {
  const message = (install: string) => ({ message: `The thing() plugin requires not-installed-pkg (https://www.npmjs.com/package/not-installed-pkg). Install: ${install} not-installed-pkg` });
  await assert.rejects(importPeer('not-installed-pkg', 'thing()'), message('npm install -D'));
  for (const [lockfile, install] of [['yarn.lock', 'yarn add -D'], ['bun.lockb', 'bun add -d']] as const) {
    writeFiles({ [lockfile]: '' });
    await assert.rejects(importPeer('not-installed-pkg', 'thing()'), message(install));
    rmSync(join(dir, lockfile));
  }
});

test('missing peer: pnpm allows build scripts, other import errors pass through', async () => {
  writeFiles({ 'package.json': '{ "packageManager": "pnpm@12.0.0" }' });
  await assert.rejects(importPeer('not-installed-pkg', 'x', ['sass', 'favilib', 'not-installed-pkg']), {
    message: "The x plugin requires sass (https://www.npmjs.com/package/sass) and favilib (https://www.npmjs.com/package/favilib) and not-installed-pkg (https://www.npmjs.com/package/not-installed-pkg). Install: pnpm add -D sass favilib not-installed-pkg --allow-build='!@parcel/watcher' --allow-build=sharp",
  });
  rmSync(join(dir, 'package.json'));
  await assert.rejects(importPeer('data:text/javascript,throw new Error("boom")', 'x'), /boom/);
});

test('missing peer in a terminal: install on yes (one prompt for parallel imports), hint on no or in CI', async () => {
  const name = 'boring-test-peer';
  const packageDir = join(root, 'node_modules', name);
  const tty = { stdin: process.stdin.isTTY, stdout: process.stdout.isTTY, ci: process.env.CI };
  Object.assign(process.stdin, { isTTY: true });
  Object.assign(process.stdout, { isTTY: true });
  delete process.env.CI;
  const answers = ['no', ' Y '];
  const question = mock.fn(async () => answers.shift()!);
  mock.method(readline, 'createInterface', () => ({ question, close: () => {} }));
  const execSync = mock.method(childProcess, 'execSync', () => {
    mkdirSync(packageDir, { recursive: true });
    writeFileSync(join(packageDir, 'package.json'), `{ "name": "${name}", "type": "module", "exports": "./index.js" }`);
    writeFileSync(join(packageDir, 'index.js'), 'export default 42;');
  });
  syncBuiltinESMExports();
  try {
    await assert.rejects(importPeer(name, 'thing()'), /The thing\(\) plugin requires boring-test-peer \(https:\/\/www\.npmjs\.com\/package\/boring-test-peer\)\. Install: npm install -D/);
    const [first, second] = await Promise.all([importPeer(name, 'thing()'), importPeer(name, 'thing()')]);
    assert.equal(first.default, 42);
    assert.equal(second, first);
    assert.equal(question.mock.callCount(), 2);
    assert.deepEqual(execSync.mock.calls[0]?.arguments, [`npm install -D ${name}`, { stdio: 'inherit' }]);

    process.env.CI = 'true';
    await assert.rejects(importPeer('not-installed-pkg', 'thing()'), /Install: npm install -D/);
    assert.equal(question.mock.callCount(), 2);
  } finally {
    Object.assign(process.stdin, { isTTY: tty.stdin });
    Object.assign(process.stdout, { isTTY: tty.stdout });
    if (tty.ci === undefined) delete process.env.CI;
    else process.env.CI = tty.ci;
    mock.restoreAll();
    syncBuiltinESMExports();
    rmSync(packageDir, { recursive: true, force: true });
  }
});

test('lan(): needs a valid url, next free port, detected LAN IP, 502 if the target is down', async () => {
  const plugin = lan({ proxy: `http://localhost:${await getClosedPort()}`, port: 3200 });
  const devServer = (url?: string) => plugin.devServer!({ url, addReloadClient: () => {} });
  await assert.rejects(devServer(), /needs `url`/);
  await assert.rejects(devServer('not a url'), /Invalid url: not a url/);

  const blockers = Array.from({ length: 20 }, () => createServer());
  await listenOn(blockers[0]!, 3200);
  const log = mock.method(console, 'log', () => {});
  const warn = mock.method(console, 'warn', () => {});
  try {
    const proxy = await devServer('https://example.test');
    assert.match(String(warn.mock.calls[0]?.arguments[0]), /Port 3200 is taken, using 3201/);
    const response = await fetch('http://localhost:3201');
    assert.equal(response.status, 502);
    assert.match(await response.text(), /not reachable/);
    proxy.stop();

    /** no LAN IP detected: placeholder, no QR code */
    mock.method(os, 'networkInterfaces', () => ({}));
    syncBuiltinESMExports();
    const offline = await devServer('https://example.test');
    assert.ok(log.mock.calls.some((call) => String(call.arguments[0]).includes('<lan-ip>')));
    offline.stop();

    for (const [i, blocker] of blockers.entries()) if (i) await listenOn(blocker, 3200 + i);
    await assert.rejects(devServer('https://example.test'), /No free port in 3200–3219/);
    await assert.rejects(lan({ port: 70000 }).devServer!({ url: 'https://example.test', addReloadClient: () => {} }), RangeError);
  } finally {
    mock.restoreAll();
    syncBuiltinESMExports();
    for (const blocker of blockers) blocker.close();
  }
});

test('lan(): inside a container without accessUrl, warns instead of printing the LAN URL', async () => {
  const log = mock.method(console, 'log', () => {});
  const warn = mock.method(console, 'warn', () => {});
  const start = async (accessUrl?: string) => {
    log.mock.resetCalls();
    warn.mock.resetCalls();
    const proxy = await lan({ port: 3400, accessUrl }).devServer!({ url: 'https://example.test', addReloadClient: () => {} });
    proxy.stop();
    const output = (calls: typeof log.mock.calls) => calls.map((call) => String(call.arguments[0])).join('\n');
    return { logged: output(log.mock.calls), warned: output(warn.mock.calls) };
  };
  /** mocked once: re-mocking a mock makes restoreAll() restore the earlier mock, leaking it into later tests */
  let files: Record<string, string> = {};
  const fakeFiles = (fake: Record<string, string>) => (files = fake);
  mock.method(fs, 'existsSync', (path: string) => path in files);
  mock.method(fs, 'readFileSync', (path: string) => {
    if (!(path in files)) throw new Error(`ENOENT: ${path}`);
    return files[path];
  });
  syncBuiltinESMExports();
  try {
    const containers: Record<string, string>[] = [{ '/.dockerenv': '' }, { '/run/.containerenv': '' }, { '/proc/self/cgroup': '12:pids:/docker/abc' }];
    for (const container of containers) {
      fakeFiles(container);
      const { logged, warned } = await start();
      assert.match(warned, /running inside a container.*mapped to 3400/);
      assert.equal(logged, '');
      assert.match((await start('http://192.168.1.5:32771')).logged, /192\.168\.1\.5:32771/);
    }
    /** cgroup v2 (DDEV) on its own: not detected */
    fakeFiles({ '/proc/self/cgroup': '0::/' });
    assert.equal((await start()).warned, '');
    fakeFiles({});
    const { logged, warned } = await start();
    assert.equal(warned, '');
    assert.match(logged, /LAN Access/);
  } finally {
    mock.restoreAll();
    syncBuiltinESMExports();
  }
});

test('lan(): x-forwarded-proto follows the site URL', async () => {
  const upstream = createServer((req, res) => res.end(String(req.headers['x-forwarded-proto'])));
  await new Promise((resolve) => upstream.listen(0, () => resolve(undefined)));
  const site = `http://localhost:${(upstream.address() as AddressInfo).port}`;
  mock.method(console, 'log', () => {});
  try {
    const proxy = await lan({ proxy: site, port: 3300 }).devServer!({ url: 'http://example.test', addReloadClient: () => {} });
    assert.equal(await (await fetch('http://localhost:3300')).text(), 'http');
    proxy.stop();
  } finally {
    mock.restoreAll();
    upstream.close();
  }
});

test("missing peer: install hint for the project's package manager", async () => {
  writeFiles({ 'package.json': '{ "packageManager": "pnpm@12.0.0" }' });
  await assert.rejects(importPeer('not-installed-pkg', 'thing()'), {
    message: 'The thing() plugin requires not-installed-pkg (https://www.npmjs.com/package/not-installed-pkg). Install: pnpm add -D not-installed-pkg',
  });
  rmSync(join(dir, 'package.json'));
});

test('lan(): proxies the site, rewrites site URLs, serves the reload stream', async () => {
  /** fake site behind the proxy */
  const upstream = createServer((req, res) => {
    if (req.url === '/redirect') {
      res.writeHead(302, { location: 'https://example.test/target' });
      return res.end();
    }
    if (req.url === '/api') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ url: 'https://example.test/x', host: req.headers.host }));
    }
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': "default-src 'self'",
      'set-cookie': 'session=1; Secure; HttpOnly',
    });
    res.end(
      '<a href="https://example.test/page">x</a><script src="https://example.test:35729/keep"></script>' +
      '<script>const url = "https:\\/\\/example.test\\/escaped";</script>' +
      `<i>${String(req.headers['x-forwarded-proto'])}</i>`,
    );
  });
  await new Promise((resolve) => upstream.listen(0, () => resolve(undefined)));
  const upstreamPort = (upstream.address() as AddressInfo).port;

  const watcher = await watch({
    input: 'src/main.js',
    outDir: 'dist/lan',
    url: 'https://example.test',
    esbuild: { logLevel: 'silent' },
    plugins: [lan({ proxy: `http://localhost:${upstreamPort}`, port: 3100, accessUrl: 'http://10.0.0.2:32771' })],
  });
  try {
    const proxy = 'http://localhost:3100';
    const html = await fetch(proxy);
    const body = await html.text();
    assert.match(body, /href="http:\/\/localhost:3100\/page"/);
    assert.match(body, /https:\/\/example\.test:35729\/keep/, 'URLs with a port stay');
    assert.match(body, /<i>https<\/i>/);
    assert.match(body, /"http:\\\/\\\/localhost:3100\\\/escaped"/, 'JSON-escaped URLs');
    assert.equal(html.headers.get('content-security-policy'), null);
    assert.doesNotMatch(html.headers.get('set-cookie') ?? '', /secure/i);

    const json = await (await fetch(`${proxy}/api`)).json();
    assert.deepEqual(json, { url: 'http://localhost:3100/x', host: 'example.test' });

    /** HTTP/1.0 without a Host header: URLs point to localhost:<port> */
    const raw = await new Promise<string>((resolve) => {
      let response = '';
      const socket: Socket = connect(3100, 'localhost', () => socket.write('GET /api HTTP/1.0\r\n\r\n'));
      socket.on('data', (chunk) => (response += chunk)).on('end', () => resolve(response));
    });
    assert.match(raw, /"url":"http:\/\/localhost:3100\/x"/);
    assert.doesNotMatch(raw, /keep-alive/i, "the site's connection headers aren't forwarded");

    const redirect = await fetch(`${proxy}/redirect`, { redirect: 'manual' });
    assert.equal(redirect.headers.get('location'), 'http://localhost:3100/target');

    /** the client connects same-origin when proxied */
    assert.match(read('dist/lan/main.js'), /"example\.test","\/__boring\/reload"/);
    const sse = await listen(`${proxy}/__boring/reload`);
    await new Promise((resolve) => setTimeout(resolve, 300));
    writeFiles({ 'src/shared.js': 'export const shared = (name) => console.warn(name);\n' });
    assert.equal(await sse.waitFor(/^reload/), 'reload ');
    sse.close();
  } finally {
    await watcher.stop();
    upstream.close();
  }
});

/**
 * Run the CLI in the fixture
 */
function cli(args: string[], env: NodeJS.ProcessEnv = {}) {
  /** detached: own process group, so tests can send Ctrl+C like a terminal does */
  return spawn(process.execPath, [join(root, 'src/cli.ts'), ...args], { cwd: dir, env: { ...process.env, ...env }, detached: true });
}

async function getCliResult(...args: string[]) {
  return getCliResultWithEnv({}, ...args);
}

async function getCliResultWithEnv(env: NodeJS.ProcessEnv, ...args: string[]) {
  const child = cli(args, env);
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  const [code] = await once(child, 'exit');
  return { code, output };
}

test('cli: help, usage errors, build', async () => {
  const help = await getCliResult('-h');
  assert.equal(help.code, 0);
  assert.match(help.output, /^Usage: boring/);
  for (const args of [['--nope'], ['nope']]) {
    const { code, output } = await getCliResult(...args);
    assert.equal(code, 1);
    assert.match(output, /Usage: boring/);
  }
  assert.deepEqual(await getCliResult('build', '-c', 'missing.ts'), { code: 1, output: 'No config file found (missing.ts)\n' });

  writeFiles({ 'throws.config.ts': "export default () => { throw 'plain string'; };\n" });
  assert.deepEqual(await getCliResult('build', '-c', 'throws.config.ts'), { code: 1, output: 'plain string\n' });

  writeFiles({ 'cli.config.ts': "export default { input: 'src/lazy.js', outDir: 'dist/cli', esbuild: { logLevel: 'silent' } };\n" });
  assert.equal((await getCliResult('build', '-c', 'cli.config.ts')).code, 0);
  assert.ok(existsSync(join(dir, 'dist/cli/lazy.js')));
});

test('cli: warns about an outdated DDEV add-on', async () => {
  writeFiles({ 'cli.config.ts': "export default { input: 'src/lazy.js', outDir: 'dist/cli', esbuild: { logLevel: 'silent' } };\n" });
  const addonDir = join(root, 'integrations/ddev');
  const ddevDir = join(dir, '.ddev');
  const command = 'commands/host/boring';
  const install = () => {
    for (const file of ['config.boring.yaml', 'docker-compose.boring-lan.yaml', command]) {
      mkdirSync(dirname(join(ddevDir, file)), { recursive: true });
      writeFileSync(join(ddevDir, file), readFileSync(join(addonDir, file)));
    }
  };
  const getWarning = async (env: NodeJS.ProcessEnv = { DDEV_APPROOT: dir }) => {
    const { code, output } = await getCliResultWithEnv(env, 'build', '-c', 'cli.config.ts');
    assert.equal(code, 0);
    return output;
  };
  const warning = /The DDEV add-on is outdated, reinstall it on the host:\n  ddev add-on get node_modules\/boring-bundler\/integrations\/ddev && ddev restart/;

  try {
    install();
    /** add-on files without the add-on installed, or outside DDEV */
    writeFileSync(join(ddevDir, command), 'old');
    assert.equal(await getWarning(), '');
    mkdirSync(join(ddevDir, 'addon-metadata/boring-bundler'), { recursive: true });
    assert.equal(await getWarning({ DDEV_APPROOT: '' }), '');

    install();
    assert.equal(await getWarning(), '');

    writeFileSync(join(ddevDir, command), '#!/usr/bin/env bash\n#ddev-generated\nold\n');
    assert.match(await getWarning(), warning);

    /** customized by the user */
    writeFileSync(join(ddevDir, command), '#!/usr/bin/env bash\nmine\n');
    assert.equal(await getWarning(), '');

    rmSync(join(ddevDir, command));
    assert.match(await getWarning(), warning);
  } finally {
    rmSync(ddevDir, { recursive: true, force: true });
  }
});

test('DDEV add-on: install warns about ports exposed outside the add-on', () => {
  const installYaml = readFileSync(join(root, 'integrations/ddev/install.yaml'), 'utf8');
  const action = /^pre_install_actions:\n {2}- \|\n((?: {4}.*\n)+)/m.exec(installYaml)?.[1]?.replaceAll(/^ {4}/gm, '');
  assert.ok(action);
  assert.match(action, /#ddev-warning-exit-code: 2\n/);
  const ddevDir = join(dir, '.ddev');
  /** like DDEV: cwd .ddev, `set -eu -o pipefail` */
  const run = () => childProcess.spawnSync('bash', ['-c', `set -eu -o pipefail\n${action}`], { cwd: ddevDir, encoding: 'utf8' });

  try {
    mkdirSync(ddevDir, { recursive: true });
    writeFileSync(join(ddevDir, 'config.yaml'), 'name: test\nrouter_http_port: "80"\n');
    writeFileSync(join(ddevDir, 'config.boring.yaml'), readFileSync(join(root, 'integrations/ddev/config.boring.yaml')));
    const clean = run();
    assert.deepEqual([clean.status, clean.stdout], [0, '']);

    writeFileSync(join(ddevDir, 'config.yaml'), 'name: test\nweb_extra_exposed_ports:\n  - container_port: 5173\n');
    writeFileSync(join(ddevDir, 'docker-compose.lan.yaml'), "services:\n  web:\n    ports:\n      - '0.0.0.0::3000'\n");
    writeFileSync(join(ddevDir, 'docker-compose.other.yaml'), "#ddev-generated\nports: ['3000']\n");
    const { status, stdout } = run();
    assert.equal(status, 2);
    assert.equal(
      stdout,
      "The add-on exposes the live reload and lan() ports itself, remove these from .ddev:\n  config.yaml:3:  - container_port: 5173\n  docker-compose.lan.yaml:4:      - '0.0.0.0::3000'\n",
    );
  } finally {
    rmSync(ddevDir, { recursive: true, force: true });
  }
});

test('cli: dev builds for production on exit, exits 1 if that fails', async () => {
  const config =
    "export default ({ mode }) => {\n  if (mode === 'production' && process.env.BORING_TEST_FAIL === 'throw') throw new Error('fail');\n" +
    "  if (mode === 'production' && process.env.BORING_TEST_FAIL === 'kill') process.kill(process.pid, 'SIGKILL');\n" +
    "  return { input: 'src/lazy.js', outDir: 'dist/cli-dev', esbuild: { logLevel: 'silent' } };\n};\n";
  /** default config file for the passing run, to cover both ways of finding the config */
  writeFiles({ 'boring.config.ts': config, 'dev.config.ts': config });
  for (const [fail, args, expected] of [['', [], 0], ['throw', ['-c', 'dev.config.ts'], 1], ['kill', ['-c', 'dev.config.ts'], 1]] as const) {
    rmSync(join(dir, 'dist/cli-dev'), { recursive: true, force: true });
    const child = cli([...args], { BORING_TEST_FAIL: fail });
    for (let i = 0; !existsSync(join(dir, 'dist/cli-dev/lazy.js')); i++) {
      assert.ok(i < 100, 'no dev build');
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    /** signal handlers are registered right after the first build */
    await new Promise((resolve) => setTimeout(resolve, 300));
    /** Ctrl+C: the whole process group, esbuild's service included */
    process.kill(-child.pid!, 'SIGINT');
    const [code] = await once(child, 'exit');
    assert.equal(code, expected);
    if (!fail) assert.doesNotMatch(read('dist/cli-dev/lazy.js'), /__boringLiveReload/);
  }
  rmSync(join(dir, 'boring.config.ts'));
});
