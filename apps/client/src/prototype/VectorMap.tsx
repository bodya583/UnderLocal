import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Map as Renderer,
  setWorkerUrl,
  type GeoJSONSource,
  AttributionControl,
  ScaleControl,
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
let lastRadius: number | null = null;
// Leave space above the pins for their price tags and the floating toolbar.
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
export function mapCenter() {
  return fromMap(camera.center);
}
function circle(o: Point, r: number) {
  const rad = Math.PI / 180,
    lat = o.lat * rad,
    d = r / 6371000;
  return Array.from({ length: 97 }, (_, i) => {
    const angle = ((i % 96) * Math.PI) / 48;
    const y = Math.asin(
      Math.sin(lat) * Math.cos(d) +
        Math.cos(lat) * Math.sin(d) * Math.cos(angle),
    );
    return [
      o.lng +
        Math.atan2(
          Math.sin(angle) * Math.sin(d) * Math.cos(lat),
          Math.cos(d) - Math.sin(lat) * Math.sin(y),
        ) /
          rad,
      y / rad,
    ];
  });
}
type Props = {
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
      key={lang + attempt}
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
  const [ready, setReady] = useState(0);
  const [tiles, problem] = useState(false);
  const [picking, pick] = useState(false);
  const [scale, measure] = useState(0);
  useEffect(() => {
    const el = canvas.current!;
    let renderer: Renderer;
    try {
      renderer = new Renderer({
        container: el,
        transformRequest: openFreeMap ? undefined : tileRequest,
        style: openFreeMap ? '/positron.json' : cityStyle(lang),
        ...(autoFrame ? cityView(el) : camera),
        bearing: 0,
        renderWorldCopies: false,
        hash: false,
        dragRotate: false,
        pitchWithRotate: false,
        maxPitch: 0,
        minZoom: 5,
        maxZoom: 19,
        attributionControl: false,
        locale: {
          'Map.Title': t.map,
          'ScaleControl.Meters': t.m,
          'ScaleControl.Kilometers': t.km,
        },
      });
    } catch {
      props.fail();
      return;
    }
    renderer.addControl(
      new AttributionControl({ compact: false }),
      'bottom-left',
    );
    renderer.addControl(new ScaleControl({ maxWidth: 92 }), 'bottom-left');
    renderer.getCanvas().setAttribute('aria-description', t.mapControls);
    map.current = renderer;
    renderer.on('movestart', (e) => {
      if (e.originalEvent) autoFrame = false;
    });
    renderer.touchZoomRotate.disableRotation();
    function move() {
      const mid = renderer.getCenter();
      camera = { center: [mid.lng, mid.lat], zoom: renderer.getZoom() };
      pins.current
        ?.querySelectorAll<HTMLElement>('[data-lat]')
        .forEach((node) => {
          const xy = renderer.project([
            Number(node.dataset.lng),
            Number(node.dataset.lat),
          ]);
          node.style.transform = 'translate(' + xy.x + 'px,' + xy.y + 'px)';
        });
    }
    const stop = () => renderer.stop();
    window.addEventListener('popstate', stop);
    el.addEventListener('pointerdown', stop);
    renderer.on('move', move);
    renderer.on('moveend', () => measure((v) => v + 1));
    renderer.on('style.load', () => setReady((v) => v + 1));
    renderer.on('error', (e) => {
      if ('tile' in e || ('sourceId' in e && e.sourceId === 'streets-osm'))
        problem(true);
      else props.fail();
    });
    renderer.on('webglcontextlost', props.fail);
    renderer.on('resize', move);
    const observer = new ResizeObserver(() => {
      renderer.resize();
      if (autoFrame && el.clientWidth && el.clientHeight)
        renderer.jumpTo(cityView(el));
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
  useLayoutEffect(() => {
    const renderer = map.current;
    if (!renderer || !ready || (centeredOn === origin && lastRadius === radius))
      return;
    centeredOn = origin;
    lastRadius = radius;
    autoFrame = !origin;
    if (origin && !radius) renderer.jumpTo({ center: toMap(origin) });
    else if (origin && radius) {
      const elem = renderer.getContainer();
      const size = Math.max(
        180,
        Math.min(elem.clientHeight, elem.clientWidth) - 86,
      );
      const meters = 40030174 * Math.cos((origin.lat * Math.PI) / 180);
      renderer.jumpTo({
        center: toMap(origin),
        zoom: Math.min(
          16,
          Math.max(5, Math.log2((meters * size) / (1024 * radius))),
        ),
      });
    } else if (!origin) renderer.jumpTo(cityView(renderer.getContainer()));
  }, [ready, origin, radius]);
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
    const area = {
      type: 'FeatureCollection' as const,
      features:
        origin && radius
          ? [
              {
                type: 'Feature' as const,
                properties: {},
                geometry: {
                  type: 'Polygon' as const,
                  coordinates: [circle(origin, radius)],
                },
              },
            ]
          : [],
    };
    const ring = m.getSource<GeoJSONSource>('radius');
    if (ring) void ring.setData(area);
    else {
      m.addSource('radius', { type: 'geojson', data: area });
      m.addLayer({
        id: 'area',
        type: 'fill',
        source: 'radius',
        paint: { 'fill-color': '#0038fd', 'fill-opacity': 0.085 },
      });
      m.addLayer({
        id: 'edge',
        type: 'line',
        source: 'radius',
        paint: {
          'line-color': '#0038fd',
          'line-width': 2,
          'line-dasharray': [3, 3],
        },
      });
    }
  }, [ready, places, origin, radius]);
  useEffect(() => {
    const m = map.current;
    const place = places.find((p) => p.id === props.focusPlace);
    if (!m || !ready || !place) return;
    autoFrame = false;
    m.easeTo({
      center: toMap(place.point),
      offset: [0, -22],
      duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 360,
    });
  }, [ready, props.focusPlace, places]);
  useLayoutEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const panel = canvas.current?.closest('.layout')?.querySelector('.catalog');
    const left = props.drawer ? (panel?.clientWidth ?? 0) : 0;
    if (left !== m.getPadding().left) m.setPadding({ left });
  }, [props.drawer, ready, scale]);
  const groups: { x: number; y: number; rows: PlaceSummary[] }[] = [];
  const m = map.current;
  if (m && ready)
    for (const p of places) {
      const { x, y } = m.project(toMap(p.point));
      const existing = groups.find(
        (g) => Math.abs(x - g.x) < 134 && Math.abs(y - g.y) < 58,
      );
      if (existing) existing.rows.push(p);
      else groups.push({ x, y, rows: [p] });
    }
  useLayoutEffect(() => {
    if (ready) map.current?.fire('move');
  }, [ready, scale, places, origin, props.focusPlace]);
  function fit() {
    if (!m) return;
    const points = places.map((p) => toMap(p.point));
    if (!points.length) {
      autoFrame = true;
      m.jumpTo(cityView(m.getContainer()));
      return;
    }
    autoFrame = false;
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    m.fitBounds(
      [
        [Math.min(...xs), Math.min(...ys)],
        [Math.max(...xs), Math.max(...ys)],
      ],
      {
        padding: Math.max(
          16,
          Math.min(
            101,
            m.getContainer().clientHeight * 0.25,
            m.getContainer().clientWidth * 0.3,
          ),
        ),
        offset: [0, 22],
        maxZoom: 16,
        duration: matchMedia('(prefers-reduced-motion:reduce)').matches
          ? 0
          : 320,
      },
    );
  }
  return (
    <section className="map vector" aria-label={t.map}>
      <div className="renderer" ref={canvas} />
      <div ref={pins} className="pins">
        {groups.map(({ rows }, index) => {
          const p =
              rows.find((item) => item.id === props.focusPlace) ?? rows[0],
            multiple = rows.length > 1;
          const displayName =
            p.name.lang === lang
              ? p.name.original
              : (p.name.translation ?? p.name.original);

          const text = multiple
            ? count(rows.length)
            : p.averageBillMinor === null
              ? displayName
              : price(p.averageBillMinor);
          return (
            <div
              key={rows[0].id}
              data-lat={p.point.lat}
              data-lng={p.point.lng}
              className={
                'marker' +
                (origin && p.distanceMeters === 0 ? ' at-origin' : '') +
                (rows.some((r) => r.id === props.active) ? ' hot' : '')
              }
            >
              <button
                data-return={'pin-' + rows[0].id}
                data-places={rows.map((p) => p.id).join(',')}
                aria-label={
                  (multiple ? t.nearbyGroup : displayName) + ' · ' + text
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
                    .slice(0, 3)
                    .map((item) => (
                      <Photo key={item.id} tile={story(item, lang).tile} />
                    ))}
                  <strong>{multiple ? rows.length : text}</strong>
                </span>
              </button>
              {props.active === p.id &&
                (multiple || p.averageBillMinor !== null) && (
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
        aria-label={t.location}
      >
        <LocateFixed />
        <span>{origin ? t.chosen : t.location}</span>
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
