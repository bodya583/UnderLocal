import { useEffect, useRef } from 'react';
import {
  Map as Renderer,
  Marker,
  LngLatBounds,
  AttributionControl,
  setWorkerUrl,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { type RouteResponse } from '@underlocal/contracts/fynway';
import { cityStyle } from './cityStyle';
import { privateTileRequest } from './cityTiles';
import type { MapPreference } from './MapSettings';
import { useCopy } from './locale';
setWorkerUrl(workerUrl);

export default function PathMap({
  path,
  preference,
  fail,
}: {
  path: RouteResponse;
  preference: MapPreference;
  fail: () => void;
}) {
  const { lang, t } = useCopy();
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const vertices = path.geometry.coordinates;
    const bounds = new LngLatBounds();
    for (const p of vertices) bounds.extend(p);
    let map: Renderer;
    try {
      map = new Renderer({
        container: el.current!,
        bounds,
        fitBoundsOptions: { padding: 44, maxZoom: 16 },
        maxZoom: 18,
        minZoom: 11,
        style: cityStyle(lang, { ...preference, buildings: false }),
        transformRequest: privateTileRequest,
        attributionControl: false,
        renderWorldCopies: false,
        dragRotate: false,
        touchPitch: false,
        maxPitch: 0,
        scrollZoom: false,
        pixelRatio: Math.min(devicePixelRatio, 1.6),
        locale: { 'Map.Title': t.map },
      });
    } catch {
      fail();
      return;
    }
    map.addControl(new AttributionControl({ compact: false }), 'bottom-left');
    map.touchZoomRotate.disableRotation();
    const timeout = setTimeout(fail, 9000);
    map.on('error', fail);
    map.once('load', () => {
      clearTimeout(timeout);
      map.addSource('walk', {
        type: 'geojson',
        data: { type: 'Feature', geometry: path.geometry, properties: {} },
      });
      const dark = preference.theme === 'night';
      for (const [i, color] of [
        dark ? '#101930' : '#fff',
        dark ? '#8cb3ff' : '#0a3cff',
      ].entries()) {
        map.addLayer({
          id: 'walk-' + i,
          type: 'line',
          source: 'walk',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': color, 'line-width': i === 0 ? 9 : 5 },
        });
      }
      for (const [i, position] of [
        vertices[0],
        vertices[vertices.length - 1],
      ].entries()) {
        const element = document.createElement('span');
        element.className = 'path-endpoint';
        element.textContent = i === 0 ? 'A' : 'B';
        element.setAttribute('aria-hidden', 'true');
        new Marker({ element }).setLngLat(position).addTo(map);
      }
    });
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(el.current!);
    return () => {
      clearTimeout(timeout);
      observer.disconnect();
      map.off('error', fail);
      map.remove();
    };
  }, [path, lang, t.map, preference, fail]);
  return (
    <div
      className="path-map"
      role="region"
      aria-label={
        lang === 'uk'
          ? 'Пішохідний шлях від A до B'
          : 'Walking route from A to B'
      }
      ref={el}
    />
  );
}
