import { useEffect, useRef } from 'react';
import {
  Map as Renderer,
  Marker,
  AttributionControl,
  LngLatBounds,
  setWorkerUrl,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { toMap, type Trail } from '@underlocal/contracts/fynway';
import { cityStyle } from './cityStyle';
import { tileRequest } from './cityTiles';
import type { MapPreference } from './MapSettings';
import { useCopy } from './locale';
import { localText } from './Record';
import './trails.css';
setWorkerUrl(workerUrl);
const remote = import.meta.env.VITE_OPENFREEMAP === '1';
export default function TrailMap({
  trail,
  preference,
  select,
  fail,
}: {
  trail: Trail;
  preference: MapPreference;
  select: (id: string) => void;
  fail: () => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const { lang, t } = useCopy();
  const callbacks = useRef({ select, fail });
  callbacks.current = { select, fail };
  useEffect(() => {
    let map: Renderer;
    const bounds = new LngLatBounds();
    for (const s of trail.stops) if (s) bounds.extend(toMap(s.point));
    const failMap = () => callbacks.current.fail();
    try {
      map = new Renderer({
        container: el.current!,
        bounds,
        fitBoundsOptions: { padding: 48, maxZoom: 15 },
        pixelRatio: Math.min(devicePixelRatio, 1.5),
        renderWorldCopies: false,
        attributionControl: false,
        style: remote
          ? '/positron.json'
          : cityStyle(lang, { ...preference, buildings: false }),
        transformRequest: remote ? undefined : tileRequest,
        scrollZoom: false,
        dragRotate: false,
        touchPitch: false,
        maxPitch: 0,
        locale: { 'Map.Title': t.map },
      });
    } catch {
      failMap();
      return;
    }
    map.addControl(new AttributionControl({ compact: false }), 'bottom-left');
    map.touchZoomRotate.disableRotation();
    const timeout = setTimeout(failMap, 10000);
    map.once('load', () => clearTimeout(timeout));
    map.on('error', failMap);
    const markers: Marker[] = [];
    const pairs = trail.stops.flatMap((s, i) => {
      if (!s) return [];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = String(i + 1);
      btn.setAttribute(
        'aria-label',
        (lang === 'uk' ? 'Зупинка ' : 'Stop ') +
          (i + 1) +
          ' · ' +
          localText(s.name, lang),
      );
      btn.onclick = () => callbacks.current.select(s.id);
      return [{ point: toMap(s.point), btn }];
    });
    // At low zoom, neighbours share a label with separate numbered buttons.
    function pins() {
      for (const m of markers) m.remove();
      markers.length = 0;
      const groups: { x: number; y: number; el: HTMLDivElement }[] = [];
      for (const p of pairs) {
        const xy = map.project(p.point);
        const near = groups.find(
          (g) => Math.abs(g.x - xy.x) < 42 && Math.abs(g.y - xy.y) < 42,
        );
        if (near) {
          near.el.append(p.btn);
          continue;
        }
        const wrap = document.createElement('div');
        wrap.className = 'trail-pin';
        wrap.append(p.btn);
        groups.push({ x: xy.x, y: xy.y, el: wrap });
        markers.push(
          new Marker({ element: wrap }).setLngLat(p.point).addTo(map),
        );
      }
    }
    pins();
    map.on('zoomend', pins);
    const resize = new ResizeObserver(() => map.resize());
    resize.observe(el.current!);
    return () => {
      clearTimeout(timeout);
      resize.disconnect();
      map.off('error', failMap);
      map.off('zoomend', pins);
      for (const m of markers) m.remove();
      map.remove();
    };
  }, [trail, lang, preference, t.map]);
  return (
    <div className="trail-map" aria-label={t.map} role="region" ref={el} />
  );
}
