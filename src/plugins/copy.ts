import { copyFileSync, globSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import type { BoringPlugin } from '../index.ts';
import { getBase } from '../paths.ts';
import { getContentHash } from '../hash.ts';

export type CopyEntry = {
  /** file, folder (copies its contents) or glob, e.g. `node_modules/lazysizes/**\/*.js` */
  src: string;
  /** folder in `outDir` */
  dest: string;
};

/** Get the package in a path like `node_modules/@scope/pkg/dist/*.js` */
const getPackage = (src: string) => src.match(/(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/*?[\]{}]+)/)?.[1];

/** Get a glob for `src`: a folder's contents, else `src` itself */
const getGlob = (src: string) => (getBase(src) === src ? `${src}/**` : src);

/**
 * Copy files to `outDir`, once per run. Paths below the glob's base are kept.
 * With `hash`: listed in the manifest with `?v=<content hash>`, names unchanged (other files may reference them)
 */
export function copy(entries: CopyEntry[]): BoringPlugin {
  /** path in `outDir` → path with `?v=` */
  let copied: Record<string, string> = {};
  return {
    name: 'boring:copy',
    uses: () => ({
      packages: [...new Set(entries.flatMap(({ src }) => getPackage(src) ?? []))],
      files: entries.flatMap(({ src }) => (getPackage(src) ? [] : getGlob(src))),
    }),
    setup(build) {
      const outDir = build.initialOptions.outdir ?? '.';
      copied = {};
      for (const { src, dest } of entries) {
        const base = getBase(src);
        const files = globSync(getGlob(src));
        if (!files.length) throw new Error(`copy(): nothing found for ${src}`);
        for (const file of files.filter((file) => statSync(file).isFile())) {
          const path = join(dest, relative(base, file));
          const contents = readFileSync(file);
          mkdirSync(dirname(join(outDir, path)), { recursive: true });
          copyFileSync(file, join(outDir, path));
          copied[path] = `${path}?v=${getContentHash(contents)}`;
        }
      }
    },
    manifest: () => copied,
  };
}
