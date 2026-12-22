import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FaviconOptions } from 'favilib';
import type { BoringPlugin } from '../index.ts';
import { importPeer } from '../peer.ts';
import { getHashedName } from '../hash.ts';

export type FaviconsOptions = {
  /** source image, e.g. an svg */
  src: string;
  name: string;
  /** default: `name` */
  shortName?: string;
  /** folder in `outDir` (default `favicons`) */
  dest?: string;
  /** copy `favicon.ico` to this folder (relative to cwd), e.g. the web root */
  copyIcoTo?: string;
  /** passed to favilib, `icons` merged per platform with the lean default set */
  favilib?: Partial<Omit<FaviconOptions, 'name' | 'short_name' | 'icons'>> & {
    icons?: Partial<NonNullable<FaviconOptions['icons']>>;
  };
};

/** what browsers and WordPress' site icon use, no startup images, Yandex or extra sizes */
const icons = {
  favicons: ['favicon.ico', 'favicon.svg'],
  android: ['android-chrome-192x192.png', 'android-chrome-512x512.png'],
  appleIcon: ['apple-touch-icon-180x180.png'],
  windows: ['mstile-310x310.png'],
  appleStartup: false,
  yandex: false,
} satisfies FaviconOptions['icons'];

/**
 * Favicons and a webmanifest via favilib, once per run, in parallel with the first build.
 * With `hash`: hashed names, listed in the manifest
 */
export function favicons(options: FaviconsOptions): BoringPlugin {
  /** path in `outDir` → written file */
  let written: Promise<Record<string, string>> = Promise.resolve({});
  return {
    name: 'boring:favicons',
    setup(build, { hash }) {
      const outDir = build.initialOptions.outdir ?? '.';
      const writing = writeFavicons(options, outDir, hash);
      /** also handles a rejection before onEnd, which would crash the process */
      written = writing.catch(() => ({}));
      /** report errors on the first build only */
      let isReported = false;
      build.onEnd(async () => {
        if (isReported) return;
        isReported = true;
        await writing;
      });
    },
    manifest: () => written,
  };
}

/**
 * Write the favicons, get path in `outDir` → written file
 * @param hashed images first: the text files (webmanifest, browserconfig.xml) reference them
 */
async function writeFavicons(
  { src, name, shortName, dest = 'favicons', copyIcoTo, favilib = {} }: FaviconsOptions,
  outDir: string,
  hashed: boolean,
) {
  const { default: generate } = await importPeer<typeof import('favilib')>('favilib', 'favicons()');
  const { images, files } = await generate(src, {
    name_localized: undefined,
    short_name_localized: undefined,
    manifestRelativePaths: true,
    ...favilib,
    icons: { ...icons, ...favilib.icons },
    name,
    short_name: shortName ?? name,
  });
  mkdirSync(join(outDir, dest), { recursive: true });
  /** favilib's name → written name */
  const names: Record<string, string> = {};
  const write = (file: string, contents: string | Buffer) => {
    names[file] = hashed ? getHashedName(file, contents) : file;
    writeFileSync(join(outDir, dest, names[file]), contents);
  };
  for (const image of images) write(image.name, image.contents);
  for (const file of files) {
    const contents = Object.entries(names).reduce((text, [from, to]) => text.replaceAll(`"${from}"`, `"${to}"`), file.contents);
    write(file.name, contents);
  }
  /** fixed name: browsers request `/favicon.ico` */
  const favicon = images.find((image) => image.name === 'favicon.ico');
  if (copyIcoTo && favicon) {
    mkdirSync(copyIcoTo, { recursive: true });
    writeFileSync(join(copyIcoTo, favicon.name), favicon.contents);
  }
  return Object.fromEntries(Object.entries(names).map(([file, written]) => [join(dest, file), join(dest, written)]));
}
