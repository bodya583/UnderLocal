import type { MapPreference } from './MapSettings';
import type {
  StyleSpecification,
  LayerSpecification,
  ExpressionSpecification,
} from 'maplibre-gl';

import { mapSources } from './mapSources';
import { publicTiles } from './cityTiles';
// Shortbread v1. Only Fynway results are interactive. Text uses the app's local fonts.
const source = 'streets-osm';
const kind = (...values: string[]): ExpressionSpecification => [
  'in',
  ['get', 'kind'],
  ['literal', values],
];
const ramp = (
  a: number,
  b: number,
  c: number,
  d: number,
): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['zoom'],
  10,
  a,
  13,
  b,
  16,
  c,
  19,
  d,
];

export function cityStyle(
  lang: 'uk' | 'en',
  preference: MapPreference,
): StyleSpecification {
  const layers: LayerSpecification[] = [
    {
      id: 'paper',
      type: 'background',
      paint: { 'background-color': '#f4f4f2' },
    },
    {
      id: 'land',
      source,
      'source-layer': 'land',
      type: 'fill',
      paint: {
        'fill-color': [
          'match',
          ['get', 'kind'],
          ['park', 'garden', 'recreation_ground', 'playground', 'pitch'],
          '#dae4df',
          ['forest', 'wood'],
          '#d1ddd7',
          [
            'grass',
            'grassland',
            'meadow',
            'cemetery',
            'allotments',
            'orchard',
            'scrub',
          ],
          '#e1e8e3',
          ['industrial', 'commercial', 'retail'],
          '#e9eaea',
          'residential',
          '#eeefef',
          '#eff0f0',
        ],
      },
    },
    {
      id: 'sites',
      source,
      'source-layer': 'sites',
      type: 'fill',
      paint: {
        'fill-color': [
          'match',
          ['get', 'kind'],
          'hospital',
          '#edeaeb',
          ['school', 'university'],
          '#eeece9',
          '#e9ebec',
        ],
        'fill-opacity': 0.7,
      },
    },
    {
      id: 'water',
      source,
      'source-layer': 'water_polygons',
      type: 'fill',
      paint: { 'fill-color': '#c1d1d8' },
    },
    {
      id: 'sea',
      source,
      'source-layer': 'ocean',
      type: 'fill',
      paint: { 'fill-color': '#c1d1d8' },
    },
    {
      id: 'rivers',
      source,
      'source-layer': 'water_lines',
      type: 'line',
      paint: { 'line-width': ramp(0.6, 2, 4, 9), 'line-color': '#c1d1d8' },
    },
    {
      id: 'foot-squares',
      source,
      'source-layer': 'street_polygons',
      type: 'fill',
      paint: { 'fill-color': '#f9f8f6' },
    },
    {
      id: 'blocks',
      source,
      'source-layer': 'buildings',
      minzoom: 13,
      type: 'fill',
      paint: {
        'fill-color': '#dfe1e2',
        'fill-outline-color': '#d5d7d9',
        'fill-opacity': ramp(0, 0.5, 0.95, 1),
      },
    },
    {
      id: 'rail',
      source,
      'source-layer': 'streets',
      type: 'line',
      filter: kind('rail', 'light_rail', 'tram'),
      paint: {
        'line-color': '#b5b8bc',
        'line-width': ramp(0.6, 1.4, 2.6, 5),
        'line-dasharray': [4, 1.5],
      },
    },
    {
      id: 'paths',
      source,
      'source-layer': 'streets',
      minzoom: 14,
      type: 'line',
      filter: kind('footway', 'path', 'steps', 'cycleway', 'track'),
      paint: {
        'line-color': '#fff',
        'line-width': ramp(0, 0.7, 2, 4),
        'line-dasharray': [2, 1.5],
      },
    },
  ];
  const roads = [
    {
      id: 'local',
      filter: kind(
        'residential',
        'living_street',
        'unclassified',
        'service',
        'pedestrian',
        'road',
      ),
      width: [0.2, 2.8, 8, 25] as const,
    },
    {
      id: 'through',
      filter: kind('tertiary', 'tertiary_link', 'secondary', 'secondary_link'),
      width: [0.8, 4.6, 12, 38] as const,
    },
    {
      id: 'main',
      filter: kind(
        'primary',
        'primary_link',
        'trunk',
        'trunk_link',
        'motorway',
        'motorway_link',
      ),
      width: [1.5, 6, 15, 44] as const,
    },
  ];
  for (const edge of [true, false])
    for (const road of roads) {
      const [a, b, c, d] = road.width;
      layers.push({
        id: road.id + (edge ? '-edge' : ''),
        type: 'line',
        source,
        'source-layer': 'streets',
        filter: road.filter,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-width': edge
            ? ramp(a + 0.8, b + 1.6, c + 2, d + 3)
            : ramp(a, b, c, d),
          'line-color': edge
            ? road.id === 'main'
              ? '#d6d4d0'
              : '#dbdddf'
            : road.id === 'main'
              ? '#f9f8f5'
              : '#ffffff',
        },
      });
    }
  const name: ExpressionSpecification =
    lang === 'uk'
      ? ['get', 'name']
      : ['coalesce', ['get', 'name_en'], ['get', 'name']];
  const font = ['Golos Text Variable', 'Arial', 'sans-serif'];
  const label = {
    'text-color': '#46515c',
    'text-halo-color': '#ffffff',
    'text-halo-width': 1.6,
  };
  layers.push(
    {
      id: 'houses',
      type: 'symbol',
      source,
      'source-layer': 'addresses',
      minzoom: 16.4,
      layout: {
        'text-field': ['get', 'housenumber'],
        'text-font': font,
        'text-size': 11,
      },
      paint: { ...label, 'text-color': '#59636d', 'text-halo-width': 1 },
    },
    {
      id: 'street-names',
      type: 'symbol',
      source,
      'source-layer': 'street_labels',
      minzoom: 11,
      filter: ['has', 'name'],
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 340,
        'text-font': font,
        'text-field': name,
        'text-size': ramp(10, 12, 14, 16),
        'text-padding': 5,
        'text-max-angle': 28,
      },
      paint: label,
    },
    {
      id: 'water-names',
      type: 'symbol',
      source,
      'source-layer': 'water_lines_labels',
      minzoom: 11,
      filter: kind('river', 'canal'),
      layout: {
        'symbol-placement': 'line',
        'text-font': font,
        'text-field': name,
        'text-letter-spacing': 0.12,
        'text-size': 13,
      },
      paint: {
        ...label,
        'text-color': '#445861',
        'text-halo-color': '#eef3f5',
      },
    },
    {
      id: 'districts',
      type: 'symbol',
      source,
      'source-layer': 'place_labels',
      minzoom: 11,
      maxzoom: 15,
      filter: kind('suburb', 'quarter', 'neighbourhood', 'village'),
      layout: {
        'text-field': name,
        'text-font': font,
        'text-size': 14,
        'text-letter-spacing': 0.08,
        'text-max-width': 11,
        'text-padding': 10,
      },
      paint: { ...label, 'text-color': '#56616b' },
    },
    {
      id: 'cities',
      type: 'symbol',
      source,
      'source-layer': 'place_labels',
      maxzoom: 12.5,
      filter: kind('city', 'town'),
      layout: {
        'text-field': name,
        'text-font': font,
        'text-size': ramp(12, 20, 22, 22),
        'text-padding': 6,
      },
      paint: { ...label, 'text-color': '#283039', 'text-halo-width': 2 },
    },
  );
  return themed(
    {
      version: 8,
      sources: {
        [source]: {
          type: 'vector',
          tiles: [publicTiles],
          maxzoom: 14,
          attribution: mapSources
            .map(({ url, name }) => '<a href="' + url + '">' + name + '</a>')
            .join(' · '),
        },
      },
      layers,
    },
    preference,
  );
}

// Use the same tile data in all three palettes. Shortbread's local buildings
// contain footprints only, so the extrusion is illustrative, not a height claim.
export function themed(
  style: StyleSpecification,
  { theme, labels, buildings }: MapPreference,
): StyleSpecification {
  const night = theme === 'night';
  const colors: Record<string, string> = night
    ? {
        paper: '#111b2e',
        land: '#192537',
        sites: '#243347',
        water: '#0c4366',
        sea: '#0c4366',
        rivers: '#0c4366',
        'foot-squares': '#2e3c50',
        blocks: '#32425a',
        rail: '#64748b',
        paths: '#43536a',
        local: '#35465f',
        through: '#4a5d74',
        main: '#697890',
      }
    : {
        paper: '#f7f4e9',
        land: '#f1ece1',
        sites: '#f2e1db',
        water: '#90ceef',
        sea: '#90ceef',
        rivers: '#90ceef',
        blocks: '#dfd4c5',
        main: '#ffda88',
        through: '#fff9e8',
        'main-edge': '#e5bf70',
      };
  const layers = style.layers;
  for (const layer of layers) {
    if (layer.type === 'symbol') {
      if (!labels) layer.layout = { ...layer.layout, visibility: 'none' };
      if (night)
        layer.paint = {
          ...layer.paint,
          'text-color': '#ecf2fe',
          'text-halo-color': '#142137',
        };
      continue;
    }
    if (theme === 'paper') continue;
    const name = layer.id;
    if (layer.type === 'background')
      layer.paint = { 'background-color': colors.paper };
    if (layer.type === 'fill') {
      const color = colors[name];
      if (name === 'land')
        layer.paint = {
          'fill-color': [
            'case',
            kind(
              'park',
              'garden',
              'grass',
              'recreation_ground',
              'pitch',
              'forest',
              'wood',
              'meadow',
              'scrub',
              'playground',
            ),
            night ? '#1e403d' : '#c5e3b0',
            colors.land,
          ],
        };
      else if (color)
        layer.paint = {
          ...layer.paint,
          'fill-color': color,
          'fill-outline-color': color,
        };
    }
    if (layer.type === 'line' && (colors[name] || night))
      layer.paint = { ...layer.paint, 'line-color': colors[name] ?? '#101b2b' };
  }
  if (buildings) {
    const firstLabel = layers.findIndex((l) => l.type === 'symbol');
    layers.splice(firstLabel, 0, {
      id: 'fynway-3d',
      source,
      'source-layer': 'buildings',
      minzoom: 13,
      type: 'fill-extrusion',
      paint: {
        'fill-extrusion-color': night
          ? '#546889'
          : theme === 'color'
            ? '#e6d5c0'
            : '#e6ebf1',
        'fill-extrusion-height': [
          'interpolate',
          ['linear'],
          ['zoom'],
          13,
          0,
          14.5,
          12,
          16,
          15,
        ],
        'fill-extrusion-opacity': 0.96,
        'fill-extrusion-vertical-gradient': true,
      },
    });
  }
  return style;
}
