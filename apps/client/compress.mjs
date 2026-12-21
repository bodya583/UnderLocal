// Compress only immutable build assets. City tiles need byte ranges on the original file.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const assets = new URL('./dist/assets/', import.meta.url);
for (const name of readdirSync(assets)) {
  if (!/\.(js|css)$/.test(name)) continue;
  const bytes = readFileSync(new URL(name, assets));
  if (bytes.length < 1024) continue;
  writeFileSync(new URL(name + '.gz', assets), gzipSync(bytes));
  writeFileSync(
    new URL(name + '.br', assets),
    brotliCompressSync(bytes, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 6 },
    }),
  );
}
