import test from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import sharp from 'sharp';
import { destinationUrl } from '@underlocal/contracts/fynway';
import { menuSvg } from '../dist/menuSvg.js';

test('menu QR decodes to the stable place path and ordering stays bound to the reviewed action', async () => {
  const id = '10000000-0000-4000-8000-000000000013';
  const sample = {
    placeId: id,
    action: 'pickup',
    provider: 'Sample',
    url: 'https://pickup.test/branch-13',
  };
  const origin = 'https://menu.test';
  process.env.FYNWAY_MODE = 'demo';
  process.env.FYNWAY_MENU_LINKS = '1';
  process.env.FYNWAY_MENU_ORIGIN = origin;
  process.env.FYNWAY_ORDER_DESTINATIONS = JSON.stringify([sample]);
  delete process.env.FYNWAY_SPRINT_HOST;
  const { publishedAccess, configuredOrigin, verifySelection } =
    await import('../dist/menuLinks.js');
  const { placeId, ...target } = sample;
  const pending = { ...target, reviewedUrl: null },
    accepted = { ...target, reviewedUrl: target.url };
  const { url, orders } = publishedAccess(id, [accepted]);
  assert.equal(url, origin + '/places/' + id + '/menu');
  assert.deepEqual(orders, [target]);
  assert.deepEqual(publishedAccess(id, [pending]).orders, []);
  assert.deepEqual(
    publishedAccess(id, verifySelection(id, [accepted], true)).orders,
    [],
  );
  assert.throws(
    () => verifySelection(id, [{ ...accepted, action: 'delivery' }], false),
    { status: 422 },
  );
  assert.throws(
    () =>
      verifySelection(
        id,
        [{ ...accepted, url: 'https://pickup.test/other' }],
        false,
      ),
    { status: 422 },
  );
  assert.equal(configuredOrigin({}, true), undefined);
  for (const v of [
    'http://order.test/x',
    'https://u@order.test/x',
    'https://order.test/x?key=a',
    'https://order.test/x#cart',
    'https://order.test//other',
    'https://order.test/%2F',
    'https://127.0.0.1/order',
    'javascript:void(0)',
  ])
    assert.equal(destinationUrl.safeParse(v).success, false);
  const svg = menuSvg(url, 'Кава & <тест>', 'uk');
  assert.ok(!svg.includes('<тест>'));
  const { data, info } = await sharp(Buffer.from(svg))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(
    jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data,
    url,
  );
});
