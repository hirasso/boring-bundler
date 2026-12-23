import { globSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { AcceptedPlugin, Plugin } from 'postcss';
import type { BoringPlugin } from '../index.ts';
import { importPeer } from '../peer.ts';

/**
 * Get the major version of the project's `tailwindcss`, resolved from the cwd
 */
function getTailwindMajor(require: NodeJS.Require) {
  try {
    return Number(require('tailwindcss/package.json').version.split('.')[0]);
  } catch {
    return undefined;
  }
}

/**
 * Report the files matching v3's content globs as dependencies.
 * v3 reports only `dir-dependency` + `glob`, esbuild's `watchDirs` miss edits to existing files
 */
const watchContentFiles: Plugin = {
  postcssPlugin: 'boring:tailwindcss-v3-content',
  OnceExit(_root, { result }) {
    const globs = result.messages.filter(({ type, plugin, glob }) => type === 'dir-dependency' && plugin === 'tailwindcss' && glob);
    const plugin = 'boring:tailwindcss-v3-content';
    const parent = result.opts.from;
    /** new files in subfolders */
    const dirs = new Set<string>();
    for (const { dir, glob } of globs) {
      for (const file of globSync(glob, { cwd: dir })) {
        const path = join(dir, file);
        result.messages.push({ type: 'dependency', plugin, file: path, parent });
        dirs.add(dirname(path));
      }
    }
    for (const dir of dirs) result.messages.push({ type: 'dir-dependency', plugin, dir, parent });
  },
};

/**
 * Tailwind v4 via `@tailwindcss/postcss`, or v3 via its own postcss plugin (with `tailwind.config.*` from the cwd),
 * whichever the project has installed. Templates are watched: new classes rebuild the CSS
 */
export function tailwindcss(): BoringPlugin {
  return {
    name: 'boring:tailwindcss',
    async postcss(): Promise<AcceptedPlugin[]> {
      const require = createRequire(join(process.cwd(), 'package.json'));
      if (getTailwindMajor(require) === 3) return [require('tailwindcss')(), watchContentFiles];
      const packages = ['@tailwindcss/postcss', 'tailwindcss'];
      return [(await importPeer('@tailwindcss/postcss', 'tailwindcss()', packages)).default()];
    },
  };
}
