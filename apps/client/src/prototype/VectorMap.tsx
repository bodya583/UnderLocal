import type { MapPreference } from './MapSettings';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Map as Renderer,
  setWorkerUrl,
  type GeoJSONSource,
  AttributionControl,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  Plus,
  Minus,
  Maximize,
  LocateFixed,
  Crosshair,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  toMap,
  fromMap,
  type PlaceSummary,
  type Point,
} from '@underlocal/contracts/fynway';
import { story } from './guide';
import { Photo, Tool } from './art';
import { addMapCredits } from './mapCredits';
import { tileRequest } from './cityTiles';
import { cityStyle } from './cityStyle';
import { useCopy } from './locale';
import './vector.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
setWorkerUrl(workerUrl);

const openFreeMap = import.meta.env.VITE_OPENFREEMAP === '1';
const city: [number, number] = [28.65, 50.26];
let centeredOn: Point | null = null;
let camera = { center: city, zoom: 13.35 };
let autoFrame = true;
let flatZoom: number | null = null;
let lastRadius: number | null = null;
// Leave space above the pins for their labels and the floating toolbar.
function cityView(el: HTMLElement) {
  const h = el.clientHeight;
  const inset = el.closest('.mapbox')?.querySelector('.reel') ? 155 : 0;
  const usable = Math.max(64, h - 218 - inset);
  const zoom = Math.min(
    13.55,
    Math.log2(
      (usable * 360 * Math.cos((city[1] * Math.PI) / 180)) / (512 * 0.02),
    ),
  );
  const shift =
    ((inset ? 0 : 36) * 360 * Math.cos((city[1] * Math.PI) / 180)) /
    (512 * 2 ** zoom);
  return { center: [city[0], city[1] + shift] as [number, number], zoom };
}

// Allow space for the search, right rail and the bottom reel. This also
// handles portrait screens, where a height-only zoom cuts off both suburbs.
function overview(m: Renderer, places: PlaceSummary[], origin: Point | null) {
  const el = m.getContainer();
  const w = el.clientWidth - (m.getPadding().left ?? 0);
  const h = el.clientHeight;
  if (!w || !h || !places.length) return cityView(el);
  const points = places.map((p) => toMap(p.point));
  if (
    origin &&
    Math.abs(origin.lat - city[1]) < 0.06 &&
    Math.abs(origin.lng - city[0]) < 0.08
  )
    points.push(toMap(origin));
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.max(...ys),
    bottom = Math.min(...ys);
  if (left === right && top === bottom)
    return { center: [left, top] as [number, number], zoom: 15.8 };
  const reel = el.closest('.mapbox')?.querySelector<HTMLElement>('.reel');
  const frame = m.cameraForBounds(
    [
      [left, bottom],
      [right, top],
    ],
    {
      padding: {
        left: Math.min(32, w * 0.1),
        right: Math.min(100, w * 0.26),
        top: Math.min(169, h * 0.32),
        bottom: Math.min((reel?.offsetHeight || 48) + 12, h * 0.31),
      },
      maxZoom: 13.55,
    },
  );
  return frame ?? cityView(el);
}
export function mapCenter() {
  return fromMap(camera.center);
}
type Props = {
  preference: MapPreference;
  places: PlaceSummary[];
  active?: string;
  focusPlace?: string;
  drawer: boolean;
  origin: Point | null;
  radius: number | null;
  choose: (rows: PlaceSummary[]) => void;
  highlight: (id: string) => void;
  point: () => void;
  fail: () => void;
  useCenter: (value: Point) => void;
};
export default function VectorMap(props: Props) {
  const { lang } = useCopy();
  const [attempt, retry] = useState(0);
  return (
    <CityMap
      key={lang + attempt + props.preference.theme + props.preference.labels}
      {...props}
      retry={() => retry((v) => v + 1)}
    />
  );
}
function CityMap(props: Props & { retry: () => void }) {
  const { t, price, count, lang } = useCopy();
  const canvas = useRef<HTMLDivElement>(null);
  const pins = useRef<HTMLDivElement>(null);
  const map = useRef<Renderer | null>(null);
  const projected = useRef<{ node: HTMLElement; point: [number, number] }[]>(
    [],
  );
  const [ready, setReady] = useState(0);
  const [tiles, problem] = useState(false);
  const [picking, pick] = useState(false);
  const [layout, resized] = useState(0);
  const [scale, measure] = useState(0);
  useEffect(() => {
    const el = canvas.current!;
    let renderer: Renderer;
    try {
      renderer = new Renderer({
        container: el,
        pixelRatio: matchMedia('(pointer:coarse), (max-width:820px)').matches
          ? Math.min(devicePixelRatio, 1.75)
          : undefined,
        transformRequest: openFreeMap ? undefined : tileRequest,
        style: openFreeMap
          ? '/positron.json'
          : cityStyle(lang, { ...props.preference, buildings: true }),
        ...(autoFrame ? cityView(el) : camera),
        bearing: 0,
        renderWorldCopies: false,
        hash: false,
        dragRotate: false,
        pitchWithRotate: false,
        maxPitch: 55,
        touchPitch: false,
        minZoom: 5,
        maxZoom: 19,
        attributionControl: false,
        locale: {
          'Map.Title': t.map,
        },
      });
    } catch {
      props.fail();
      return;
    }
    if (openFreeMap)
      renderer.addControl(
        new AttributionControl({ compact: false }),
        'bottom-left',
      );
    else addMapCredits(renderer);
    renderer.getCanvas().setAttribute('aria-description', t.mapControls);
    map.current = renderer;
    renderer.on('movestart', (e) => {
      if (e.originalEvent) autoFrame = false;
    });
    renderer.touchZoomRotate.disableRotation();
    function move() {
      const mid = renderer.getCenter();
      camera = { center: [mid.lng, mid.lat], zoom: renderer.getZoom() };
      for (const { node, point } of projected.current) {
        const xy = renderer.project(point);
        node.style.transform = 'translate3d(' + xy.x + 'px,' + xy.y + 'px,0)';
      }
    }
    const stop = () => renderer.stop();
    window.addEventListener('popstate', stop);
    el.addEventListener('pointerdown', stop);
    renderer.on('move', move);
    renderer.on('moveend', () => measure((v) => v + 1));
    renderer.on('style.load', () => {
      if (openFreeMap) {
        const layers = renderer.getStyle().layers;
        for (const l of layers) {
          if (l.type === 'symbol' && !props.preference.labels)
            renderer.setLayoutProperty(l.id, 'visibility', 'none');
          if (props.preference.theme === 'night') {
            if (l.type === 'background')
              renderer.setPaintProperty(l.id, 'background-color', '#111b2e');
            if (l.type === 'fill')
              renderer.setPaintProperty(
                l.id,
                'fill-color',
                l['source-layer'] === 'water' ? '#0c4366' : '#203047',
              );
            if (l.type === 'line')
              renderer.setPaintProperty(l.id, 'line-color', '#4a5d74');
            if (l.type === 'symbol' && l.layout?.['text-field']) {
              renderer.setPaintProperty(l.id, 'text-color', '#ecf2fe');
              renderer.setPaintProperty(l.id, 'text-halo-color', '#142137');
            }
          }
          if (
            props.preference.theme === 'color' &&
            l.type === 'fill' &&
            l['source-layer'] === 'park'
          )
            renderer.setPaintProperty(l.id, 'fill-color', '#c5e3b0');
        }
        const building = layers.find(
          (l) => l.type === 'fill' && l['source-layer'] === 'building',
        );
        if (building && 'source' in building)
          renderer.addLayer(
            {
              id: 'fynway-3d',
              type: 'fill-extrusion',
              source: building.source,
              'source-layer': 'building',
              minzoom: 13,
              paint: {
                'fill-extrusion-color':
                  props.preference.theme === 'night' ? '#546889' : '#e6ebf1',
                'fill-extrusion-height': [
                  'coalesce',
                  ['get', 'render_height'],
                  12,
                ],
              },
            },
            layers.find((l) => l.type === 'symbol')?.id,
          );
      }
      setReady((v) => v + 1);
    });
    renderer.on('error', (e) => {
      if ('tile' in e || ('sourceId' in e && e.sourceId === 'streets-osm'))
        problem(true);
      else props.fail();
    });
    renderer.on('webglcontextlost', props.fail);
    renderer.on('resize', move);
    const observer = new ResizeObserver(() => {
      renderer.resize();
      resized((v) => v + 1);
      measure((v) => v + 1);
    });
    observer.observe(el);
    const timer = setTimeout(() => {
      if (!renderer.isStyleLoaded() && !renderer.getSource('places'))
        props.fail();
    }, 12000);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      map.current = null;
      window.removeEventListener('popstate', stop);
      el.removeEventListener('pointerdown', stop);
      renderer.remove();
    };
  }, []);
  const { places, origin, radius } = props;
  const previousResults = useRef(places);
  const previousFocus = useRef(props.focusPlace);
  useLayoutEffect(() => {
    const renderer = map.current;
    if (!renderer || !ready) return;
    const panel = canvas.current?.closest('.layout')?.querySelector('.catalog');
    const left = props.drawer ? (panel?.clientWidth ?? 0) : 0;
    if (left !== renderer.getPadding().left) renderer.setPadding({ left });
    const leavingFocus = !!previousFocus.current && !props.focusPlace;
    const changed =
      previousResults.current !== places ||
      centeredOn !== origin ||
      lastRadius !== radius;
    previousResults.current = places;
    previousFocus.current = props.focusPlace;
    centeredOn = origin;
    lastRadius = radius;
    if (leavingFocus || (changed && !props.preference.buildings))
      autoFrame = true;
    if (!autoFrame || props.focusPlace || !places.length) return;
    if (origin && radius) {
      const el = renderer.getContainer();
      const size = Math.max(
        180,
        Math.min(el.clientHeight, el.clientWidth - left) - 86,
      );
      const meters = 40030174 * Math.cos((origin.lat * Math.PI) / 180);
      renderer.jumpTo({
        center: toMap(origin),
        zoom: Math.min(
          16,
          Math.max(5, Math.log2((meters * size) / (1024 * radius))),
        ),
      });
    } else {
      const frame = overview(renderer, places, origin);
      if (
        leavingFocus &&
        !matchMedia('(prefers-reduced-motion:reduce)').matches
      )
        renderer.easeTo({ ...frame, duration: 330 });
      else renderer.jumpTo(frame);
    }
  }, [
    ready,
    places,
    origin,
    radius,
    props.focusPlace,
    props.drawer,
    layout,
    props.preference.buildings,
  ]);
  useLayoutEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const enabled = props.preference.buildings;
    if (m.getLayer('fynway-3d'))
      m.setLayoutProperty(
        'fynway-3d',
        'visibility',
        enabled ? 'visible' : 'none',
      );
    if (enabled || m.getPitch()) {
      const z = m.getZoom();
      if (enabled && flatZoom === null) flatZoom = z;
      autoFrame = false;
      m.easeTo({
        pitch: enabled ? 49 : 0,
        zoom: enabled
          ? Math.max(z, 14.8)
          : Math.abs(z - 14.8) < 0.001
            ? (flatZoom ?? z)
            : z,
        duration: matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 0
          : 380,
      });
    }
    if (!enabled) flatZoom = null;
  }, [ready, props.preference.buildings]);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const features = places.map((p) => ({
      type: 'Feature' as const,
      id: p.id,
      properties: { id: p.id },
      geometry: { type: 'Point' as const, coordinates: toMap(p.point) },
    }));
    const source = m.getSource<GeoJSONSource>('places');
    const collection = { type: 'FeatureCollection' as const, features };
    if (source) void source.setData(collection);
    else m.addSource('places', { type: 'geojson', data: collection });
  }, [ready, places]);
  useEffect(() => {
    const m = map.current;
    const place = places.find((p) => p.id === props.focusPlace);
    if (!m || !ready || !place) return;
    autoFrame = false;
    m.easeTo({
      center: toMap(place.point),
      zoom: Math.max(m.getZoom(), 16),
      offset: [-12, -16],
      duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 380,
    });
  }, [ready, props.focusPlace, places]);
  const groups: { x: number; y: number; rows: PlaceSummary[] }[] = [];
  const m = map.current;
  const compact = !!m && m.getZoom() < 13 && places.length > 1;
  const gapX = compact ? 44 : 178;
  const gapY = compact ? 43 : 58;
  if (m && ready)
    for (const p of places) {
      const { x, y } = m.project(toMap(p.point));
      const existing = groups.find(
        (g) => Math.abs(x - g.x) < gapX && Math.abs(y - g.y) < gapY,
      );
      if (existing) existing.rows.push(p);
      else groups.push({ x, y, rows: [p] });
    }
  useLayoutEffect(() => {
    if (!ready || !pins.current) return;
    projected.current = Array.from(
      pins.current.querySelectorAll<HTMLElement>('[data-lat]'),
      (node) => ({
        node,
        point: [Number(node.dataset.lng), Number(node.dataset.lat)],
      }),
    );
    map.current?.fire('move');
  }, [ready, scale, places, origin, props.focusPlace]);
  function fit() {
    if (!m) return;
    autoFrame = true;
    m.easeTo({
      ...overview(m, places, null),
      duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 320,
    });
  }
  return (
    <section
      className="map vector"
      data-theme={props.preference.theme}
      data-buildings={props.preference.buildings}
      aria-label={t.map}
    >
      <div className="renderer" ref={canvas} />
      <div ref={pins} className="pins">
        {groups.map(({ rows: group }, index) => {
          // Two tenants may have exactly the same coordinates. Even at the
          // closest zoom the selected tile must lead straight to its own page.
          const focus = compact
            ? undefined
            : group.find((item) => item.id === props.focusPlace);
          const rows = focus ? [focus] : group;
          const p = rows[0],
            multiple = rows.length > 1;
          const mini = compact;
          const displayName = story(p, lang).title;
          const bill =
            p.averageBillMinor === null
              ? t.pinBillUnknown
              : price(p.averageBillMinor);
          return (
            <div
              key={rows[0].id}
              data-lat={p.point.lat}
              data-lng={p.point.lng}
              className={
                'marker' +
                (mini ? ' mini' : '') +
                (focus ? ' focused' : '') +
                (origin && p.distanceMeters === 0 ? ' at-origin' : '') +
                (rows.some((r) => r.id === props.active) ? ' hot' : '')
              }
            >
              <button
                data-return={'pin-' + rows[0].id}
                data-places={rows.map((p) => p.id).join(',')}
                aria-label={
                  multiple
                    ? t.nearbyGroup + ' · ' + count(rows.length)
                    : displayName + ' · ' + bill
                }
                onMouseEnter={() => props.highlight(p.id)}
                onMouseLeave={() => props.highlight('')}
                onFocus={() => props.highlight(p.id)}
                onBlur={() => props.highlight('')}
                onClick={() => props.choose(rows)}
                style={{ animationDelay: Math.min(index, 6) * 35 + 'ms' }}
              >
                <span className="pin-tag">
                  {[p, ...rows.filter((item) => item !== p)]
                    .slice(0, mini ? 1 : 3)
                    .map((item) => (
                      <Photo key={item.id} tile={story(item, lang).tile} />
                    ))}
                  {multiple ? (
                    <strong>{rows.length}</strong>
                  ) : mini ? null : (
                    <span className="pin-info">
                      <strong>{displayName}</strong>
                      <small>{bill}</small>
                    </span>
                  )}
                </span>
              </button>
              {props.active === p.id && multiple && !mini && (
                <b>{displayName}</b>
              )}
            </div>
          );
        })}
        {origin && (
          <span
            role="img"
            aria-label={t.chosen}
            className="origin-dot"
            data-lat={origin.lat}
            data-lng={origin.lng}
          />
        )}
      </div>
      <button
        className={'map-point' + (origin ? ' is-set' : '')}
        onClick={props.point}
        aria-label={t.locationRow}
      >
        <LocateFixed />
        <span>{origin ? t.chosen : t.locationRow}</span>
      </button>
      <div className="zoom">
        <Tool
          label={t.zoomIn}
          onClick={() => {
            autoFrame = false;
            m?.zoomIn();
          }}
        >
          <Plus />
        </Tool>
        <Tool
          label={t.zoomOut}
          onClick={() => {
            autoFrame = false;
            m?.zoomOut();
          }}
        >
          <Minus />
        </Tool>
        <Tool label={t.center} onClick={fit}>
          <Maximize />
        </Tool>
        <Tool label={t.crosshair} onClick={() => pick(!picking)}>
          <Crosshair />
        </Tool>
      </div>
      {picking && (
        <>
          <Crosshair className="target" />
          <button
            className="primary confirm-center"
            onClick={() => {
              pick(false);
              props.useCenter(mapCenter());
            }}
          >
            {t.crosshair}
          </button>
        </>
      )}
      {tiles && (
        <span className="credit map-retry" role="status">
          {t.offlineMap}
          <button onClick={props.retry} aria-label={t.retry}>
            <RefreshCw />
          </button>
          <button aria-label={t.close} onClick={() => problem(false)}>
            <X />
          </button>
        </span>
      )}
    </section>
  );
}
