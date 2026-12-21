import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { processPhoto } from '../dist/photoProcessing.js';

test('media keeps two bounded WebP copies and rejects invalid input', async () => {
  const image = (width, height) =>
    sharp({ create: { width, height, channels: 3, background: '#16756a' } });
  const jpeg = await image(900, 1800).withMetadata().jpeg().toBuffer();
  const photo = await processPhoto(jpeg, 'image/jpeg');
  for (const [bytes, side] of [
    [photo.picture, 1440],
    [photo.preview, 320],
  ]) {
    const m = await sharp(bytes).metadata();
    assert.deepEqual(
      [m.format, m.width, m.height, m.exif, m.icc],
      ['webp', side / 2, side, undefined, undefined],
    );
  }
  await assert.rejects(processPhoto(jpeg, 'image/png'), { status: 415 });
  await assert.rejects(processPhoto(jpeg.subarray(0, 20), 'image/jpeg'), {
    status: 422,
  });
  await assert.rejects(
    processPhoto(Buffer.alloc(5 * 1024 * 1024 + 1), 'image/png'),
    { status: 413 },
  );
  const tooWide = await image(8193, 2).png().toBuffer();
  await assert.rejects(processPhoto(tooWide, 'image/png'), { status: 413 });
});
