import type {
  StyleSpecification,
  LayerSpecification,
  ExpressionSpecification,
} from 'maplibre-gl';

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

export function cityStyle(lang: 'uk' | 'en'): StyleSpecification {
  const layers: LayerSpecification[] = [
    {
      id: 'paper',
      type: 'background',
      paint: { 'background-color': '#f4f5f0' },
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
          '#c1e9d1',
          ['forest', 'wood'],
          '#acdfc5',
          [
            'grass',
            'grassland',
            'meadow',
            'cemetery',
            'allotments',
            'orchard',
            'scrub',
          ],
          '#d4ecd8',
          ['industrial', 'commercial', 'retail'],
          '#e7eaf1',
          'residential',
          '#edf0f4',
          '#eff1ee',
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
          '#f6e5e6',
          ['school', 'university'],
          '#f3ece1',
          '#e9ebf2',
        ],
        'fill-opacity': 0.7,
      },
    },
    {
      id: 'water',
      source,
      'source-layer': 'water_polygons',
      type: 'fill',
      paint: { 'fill-color': '#9bd4fb' },
    },
    {
      id: 'sea',
      source,
      'source-layer': 'ocean',
      type: 'fill',
      paint: { 'fill-color': '#9bd4fb' },
    },
    {
      id: 'rivers',
      source,
      'source-layer': 'water_lines',
      type: 'line',
      paint: { 'line-width': ramp(0.6, 2, 4, 9), 'line-color': '#9bd4fb' },
    },
    {
      id: 'foot-squares',
      source,
      'source-layer': 'street_polygons',
      type: 'fill',
      paint: { 'fill-color': '#fffaf4' },
    },
    {
      id: 'blocks',
      source,
      'source-layer': 'buildings',
      minzoom: 13,
      type: 'fill',
      paint: {
        'fill-color': '#d8dfe9',
        'fill-outline-color': '#cfd8e4',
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
        'line-color': '#b0bace',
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
              ? '#e9d7b4'
              : '#d8dfe8'
            : road.id === 'main'
              ? '#fff1c9'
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
    'text-color': '#425777',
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
      paint: { ...label, 'text-color': '#596981', 'text-halo-width': 1 },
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
        'text-color': '#176599',
        'text-halo-color': '#c4e9ff',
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
      paint: { ...label, 'text-color': '#526885' },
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
      paint: { ...label, 'text-color': '#18375a', 'text-halo-width': 2 },
    },
  );
  return {
    version: 8,
    sources: {
      [source]: {
        type: 'vector',
        tiles: [publicTiles],
        maxzoom: 14,
        attribution:
          '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a> · <a href="https://download.geofabrik.de/europe/ukraine/">Geofabrik</a>',
      },
    },
    layers,
  };
}
