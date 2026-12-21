import type { MapPreference } from './MapSettings';
import { useEffect, useRef, useState } from 'react';
import { AttributionControl, Map as Renderer, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { Crosshair, Check } from 'lucide-react';
import { fromMap, toMap, type Point } from '@underlocal/contracts/fynway';
import { useCopy } from './locale';
import { multiCity, selectedCity } from '../city';
import { cityStyle } from './cityStyle';
import { addMapCredits } from './mapCredits';
import { privateTileRequest, tileRequest } from './cityTiles';
setWorkerUrl(workerUrl);

export default function PointMap({
  value,
  localOnly = false,
  preference,
  choose,
  fail,
}: {
  localOnly?: boolean;
  value: Point | null;
  preference: MapPreference;
  choose: (p: Point) => void;
  fail: () => void;
}) {
  const { lang, t } = useCopy();
  const box = useRef<HTMLDivElement>(null);
  const m = useRef<Renderer | null>(null);
  const [ready, loaded] = useState(false);
  useEffect(() => {
    const el = box.current!;
    let map: Renderer;
    try {
      map = new Renderer({
        pixelRatio: matchMedia('(pointer:coarse), (max-width:820px)').matches
          ? Math.min(devicePixelRatio, 1.75)
          : undefined,
        container: el,
        style: cityStyle(lang, { ...preference, buildings: false }),
        transformRequest: localOnly ? privateTileRequest : tileRequest,
        center: value
          ? toMap(value)
          : multiCity
            ? toMap(selectedCity.viewport.center)
            : [28.657, 50.254],
        zoom: multiCity && !value ? selectedCity.viewport.zoom : 14,
        dragRotate: false,
        maxPitch: 0,
        attributionControl: false,
        renderWorldCopies: false,
        locale: { 'Map.Title': t.map },
      });
    } catch {
      fail();
      return;
    }
    m.current = map;
    map.touchZoomRotate.disableRotation();
    if (localOnly)
      map.addControl(new AttributionControl({ compact: false }), 'bottom-left');
    else addMapCredits(map);
    map.on('error', fail);
    map.once('load', () => loaded(true));
    map.on('click', (e) =>
      map.easeTo({
        center: e.lngLat,
        duration: matchMedia('(prefers-reduced-motion:reduce)').matches
          ? 0
          : 250,
      }),
    );
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(el);
    return () => {
      observer.disconnect();
      m.current = null;
      map.remove();
    };
  }, [lang, preference, localOnly]);
  return (
    <>
      <div className="pick-surface">
        <div ref={box} />
        <Crosshair />
      </div>
      <button
        className="primary"
        disabled={!ready}
        onClick={() => {
          const mid = m.current?.getCenter();
          if (mid) choose(fromMap([mid.lng, mid.lat]));
        }}
      >
        <Check />
        {t.setPoint}
      </button>
    </>
  );
}
