import { copyFileSync, globSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import type { BoringPlugin } from '../index.ts';
import { getBase } from '../paths.ts';
import { getContentHash, getHashedName } from '../hash.ts';

export type CopyEntry = {
  /** file, folder (copies its contents) or glob, e.g. `node_modules/lazysizes/**\/*.js` */
  src: string;
  /** folder in `outDir` */
  dest: string;
};

export type CopyOptions = {
  entries: CopyEntry[];
  /** keep the file names as they are, also with `hash`, e.g. for `robots.txt` (manifest: `?v=<content hash>`) */
  preserveFileNames?: boolean;
};

/** Get the package in a path like `node_modules/@scope/pkg/dist/*.js` */
const getPackage = (src: string) => src.match(/(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/*?[\]{}]+)/)?.[1];

/** Get a glob for `src`: a folder's contents, else `src` itself */
const getGlob = (src: string) => (getBase(src) === src ? `${src}/**` : src);

/**
 * Copy `file` to `path` in `outDir`, hashed name if `hashed`. Get its manifest file
 */
function copyFile(file: string, path: string, outDir: string, hashed: boolean) {
  const contents = readFileSync(file);
  const written = hashed ? getHashedName(path, contents) : path;
  mkdirSync(dirname(join(outDir, written)), { recursive: true });
  copyFileSync(file, join(outDir, written));
  return hashed ? written : `${path}?v=${getContentHash(contents)}`;
}

/**
 * Copy files to `outDir`, once per run. Paths below the glob's base are kept.
 * With `hash`: hashed names unless `preserveFileNames`, listed in the manifest
 */
export function copy({ entries, preserveFileNames = false }: CopyOptions): BoringPlugin {
  /** path in `outDir` → manifest file */
  let copied: Record<string, string> = {};
  return {
    name: 'boring:copy',
    uses: () => ({
      packages: [...new Set(entries.flatMap(({ src }) => getPackage(src) ?? []))],
      files: entries.flatMap(({ src }) => (getPackage(src) ? [] : getGlob(src))),
    }),
    setup(build, { hash }) {
      const outDir = build.initialOptions.outdir ?? '.';
      copied = {};
      for (const { src, dest } of entries) {
        const base = getBase(src);
        const files = globSync(getGlob(src));
        if (!files.length) throw new Error(`copy(): nothing found for ${src}`);
        for (const file of files.filter((file) => statSync(file).isFile())) {
          const path = join(dest, relative(base, file));
          copied[path] = copyFile(file, path, outDir, hash && !preserveFileNames);
        }
      }
    },
    manifest: () => copied,
  };
}
