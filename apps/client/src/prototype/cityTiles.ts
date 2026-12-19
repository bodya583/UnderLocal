import { addProtocol } from 'maplibre-gl';
import pack from './zhytomyr.bin?url';
import entries from './zhytomyr.json';

// Each range is one independently compressed Shortbread tile from the Geofabrik
// download. Keep normal HTTP caching and avoid downloading the whole city on load.
const ranges: Record<string, number[]> = entries;
const prefix = 'https://vector.openstreetmap.org/shortbread_v1/';
const protocol = 'fynway-city://';
export const publicTiles = prefix + '{z}/{x}/{y}.mvt';
export function tileRequest(url: string) {
  if (url.startsWith(prefix) && url.endsWith('.mvt')) {
    const key = url.slice(prefix.length, -4);
    if (Object.hasOwn(ranges, key)) return { url: protocol + key };
  }
  return { url };
}

// Routing never asks a third-party tile server for the start area.
const privateProtocol = 'fynway-local://';
export function privateTileRequest(url: string) {
  return {
    url: url.startsWith(prefix)
      ? privateProtocol + url.slice(prefix.length, -4)
      : url,
  };
}
addProtocol('fynway-local', ({ url }, { signal }) =>
  loadTile(url.slice(privateProtocol.length), signal, false),
);
addProtocol('fynway-city', ({ url }, { signal }) =>
  loadTile(url.slice(protocol.length), signal, true),
);
async function loadTile(
  key: string,
  signal: AbortSignal,
  allowExternal: boolean,
) {
  if (!Object.hasOwn(ranges, key)) throw Error('Unknown city tile');
  const [offset, size] = ranges[key];
  const end = offset + size - 1;
  try {
    const response = await fetch(pack, {
      headers: { Range: `bytes=${offset}-${end}` },
      signal,
    });
    if (!response.ok) throw Error('City data unavailable');
    const bytes = await response.blob();
    const tile = response.status === 206 ? bytes : bytes.slice(offset, end + 1);
    if (tile.size !== size) throw Error('Incomplete city tile');
    const stream = tile.stream().pipeThrough(new DecompressionStream('gzip'));
    const data = await new Response(stream).arrayBuffer();
    return { data };
  } catch (error) {
    if (!allowExternal || signal.aborted) throw error;
    // Fall back only for a visible tile if the local asset is unavailable.
    const result = await fetch(prefix + key + '.mvt', { signal });
    if (!result.ok) throw Error('City tile unavailable');
    return { data: await result.arrayBuffer() };
  }
}
