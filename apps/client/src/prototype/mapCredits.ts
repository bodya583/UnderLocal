import { multiCity } from '../city';
import { AttributionControl, type Map as Renderer } from 'maplibre-gl';

// Show local source attribution on first use. Its links remain in Settings.
let presented = false;
export function addMapCredits(map: Renderer) {
  if (presented) return;
  const credits = new AttributionControl({ compact: false });
  map.addControl(credits, 'bottom-left');
  if (multiCity) return;
  let timer: number | undefined;
  function cleanup() {
    clearTimeout(timer);
    map.off('click', dismiss);
    map.off('dragstart', dismiss);
    map.off('zoomstart', zoom);
  }
  function dismiss() {
    // Keep the attribution available while a keyboard user is reading a link.
    const control = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
    if (control?.matches(':focus-within')) return;
    presented = true;
    cleanup();
    if (map.hasControl(credits)) map.removeControl(credits);
  }
  function zoom(e: { originalEvent?: unknown }) {
    if (e.originalEvent) dismiss();
  }
  map.once('load', () => {
    timer = window.setTimeout(dismiss, 5000);
    map.on('click', dismiss);
    map.on('dragstart', dismiss);
    map.on('zoomstart', zoom);
  });
  map.once('remove', cleanup);
}
