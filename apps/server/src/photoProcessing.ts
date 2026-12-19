import { Fault } from './db.ts';
const maxPixels = 16_000_000;
const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const jpeg = Buffer.from([255, 216, 255]);
export function photoType(type: string | undefined) {
  return type === 'image/png' || type === 'image/jpeg';
}
export async function processPhoto(input: Buffer, type: string) {
  if (!Buffer.isBuffer(input) || !photoType(type))
    throw new Fault(415, 'UNSUPPORTED_MEDIA');
  if (input.length > 5 * 1024 * 1024) throw new Fault(413, 'TOO_LARGE');
  const format = type === 'image/png' ? 'png' : 'jpeg';
  const signature = format === 'png' ? png : jpeg;
  if (!input.subarray(0, signature.length).equals(signature))
    throw new Fault(415, 'UNSUPPORTED_MEDIA');
  const { default: sharp } = await import('sharp');
  try {
    const image = sharp(input, {
      limitInputPixels: maxPixels,
      failOn: 'warning',
      unlimited: false,
    });
    const meta = await image.metadata();
    if (meta.format !== format || (meta.pages ?? 1) > 1)
      throw new Fault(415, 'UNSUPPORTED_MEDIA');
    if (
      !meta.width ||
      !meta.height ||
      Math.max(meta.width, meta.height) > 8192 ||
      meta.width * meta.height > maxPixels
    )
      throw new Fault(413, 'TOO_LARGE');
    const { data, info } = await image
      .autoOrient()
      .resize(1440, 1440, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .timeout({ seconds: 8 })
      .toBuffer({ resolveWithObject: true });
    const preview = await sharp(data)
      .resize(320, 320, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 76 })
      .toBuffer();
    return { picture: data, preview, width: info.width, height: info.height };
  } catch (e) {
    if (e instanceof Fault) throw e;
    if (e instanceof Error && /pixel limit/i.test(e.message))
      throw new Fault(413, 'TOO_LARGE');
    throw new Fault(422, 'VALIDATION', [{ path: 'file', code: 'FORMAT' }]);
  }
}
