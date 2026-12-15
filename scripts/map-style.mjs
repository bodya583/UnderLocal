// Operator opt-in only. This step makes one request for style metadata.
import { writeFileSync } from 'node:fs';
if (process.argv[2] !== '--eligible')
  throw Error('Check https://openfreemap.org/tos/ first.');
const response = await fetch('https://tiles.openfreemap.org/styles/positron', {
  redirect: 'error',
});
if (!response.ok) throw Error('Style unavailable');
const style = await response.json();
const permitted = (s) =>
  typeof s === 'string' &&
  new URL(s).origin === 'https://tiles.openfreemap.org';
if (style.version !== 8 || !permitted(style.glyphs) || !permitted(style.sprite))
  throw Error('Review style assets');
for (const source of Object.values(style.sources)) {
  if (source.type !== 'vector' || !permitted(source.url))
    throw Error('Review vector source');
  source.attribution =
    '<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>';
}
style.layers = style.layers.filter(
  (layer) =>
    layer['source-layer'] !== 'poi' &&
    !/poi|shop|business|restaurant/i.test(layer.id),
);
for (const layer of style.layers)
  if (layer['source-layer'] === 'water' && layer.type === 'fill')
    layer.paint = { ...layer.paint, 'fill-color': '#8ac7f8' };
writeFileSync('apps/client/public/positron.json', JSON.stringify(style), {
  flag: 'wx',
});
console.log(
  'Review the local style and attribution before enabling VITE_OPENFREEMAP=1',
);
