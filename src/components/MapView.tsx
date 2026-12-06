import { useEffect, useRef, useState } from 'react';
import { Map as MLMap, NavigationControl, AttributionControl, setWorkerUrl, type GeoJSONSource, type StyleSpecification, type MapMouseEvent } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre v6 memuat worker sebagai file terpisah; Vite perlu tahu supaya ikut di-bundle.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

setWorkerUrl(workerUrl);
import { loadProv, loadKab, loadKec, featureOf, bboxOf, EMPTY_FC, INDONESIA_BBOX, type Bbox } from '../lib/geo';
import { levelOf, provOf, parentOf, type WilayahIndex } from '../lib/wilayah';
import { HEAT_COLORS } from '../lib/hype';

interface Props {
  idx: WilayahIndex;
  selected: string; // '' = Indonesia
  onSelect: (kode: string) => void;
  dark: boolean;
  heat: Map<string, number>; // kode → kelas panas 0..5
}

const SOURCE_BY_LEVEL = ['', 'prov', 'kab', 'kec'] as const;

/** Pasang kelas panas sebagai feature-state; dipanggil setiap data/kelas berubah. */
function applyHeat(m: MLMap, heat: Map<string, number>) {
  for (const s of ['prov', 'kab', 'kec']) {
    try {
      m.removeFeatureState({ source: s });
    } catch {
      /* sumber belum siap */
    }
  }
  for (const [kode, cls] of heat) {
    if (!cls) continue;
    const source = SOURCE_BY_LEVEL[levelOf(kode)];
    try {
      m.setFeatureState({ source, id: kode }, { heat: cls });
    } catch {
      /* fitur belum dimuat */
    }
  }
}

const heatExpr = ['coalesce', ['feature-state', 'heat'], 0];
const FILL_COLOR = ['match', heatExpr, 1, HEAT_COLORS[1], 2, HEAT_COLORS[2], 3, HEAT_COLORS[3], 4, HEAT_COLORS[4], 5, HEAT_COLORS[5], '#ff5a36'];
const FILL_OPACITY = ['case', ['>', heatExpr, 0], 0.62, 0.05];

const STYLE_URL = (dark: boolean) => `https://tiles.openfreemap.org/styles/${dark ? 'dark' : 'positron'}`;
const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#c9d6df' } }],
};

const C = {
  accent: '#ff5a36',
  line: '#5b6573',
  lineDark: '#9aa6b5',
  sel: '#ff5a36',
};

async function loadStyle(dark: boolean): Promise<{ style: StyleSpecification | string; glyphs: boolean }> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    const r = await fetch(STYLE_URL(dark), { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) throw new Error(String(r.status));
    return { style: (await r.json()) as StyleSpecification, glyphs: true };
  } catch {
    return { style: FALLBACK_STYLE, glyphs: false };
  }
}

/** Kode yang sedang "dibuka": daerah yang anak-anaknya ditampilkan. */
function openOf(selected: string): { prov: string; kab: string } {
  if (!selected) return { prov: '', kab: '' };
  const lvl = levelOf(selected);
  if (lvl === 1) return { prov: selected, kab: '' };
  if (lvl === 2) return { prov: provOf(selected), kab: selected };
  return { prov: provOf(selected), kab: parentOf(selected) };
}

export default function MapView({ idx, selected, onSelect, dark, heat }: Props) {
  const heatRef = useRef(heat);
  heatRef.current = heat;
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  // Inisialisasi peta sekali.
  useEffect(() => {
    let cancelled = false;
    let map: MLMap | null = null;
    (async () => {
      const { style, glyphs } = await loadStyle(dark);
      if (cancelled || !box.current) return;
      map = new MLMap({
        container: box.current,
        style,
        bounds: INDONESIA_BBOX,
        fitBoundsOptions: { padding: 12 },
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        maxZoom: 15,
      });
      map.touchZoomRotate.disableRotation();
      map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
      map.addControl(
        new AttributionControl({ compact: true, customAttribution: 'Batas wilayah: cahyadsn/wilayah_boundaries (MIT)' }),
        'bottom-right',
      );
      mapRef.current = map;

      map.on('load', async () => {
        const m = map!;
        const lineColor = dark ? C.lineDark : C.line;
        m.addSource('prov', { type: 'geojson', data: EMPTY_FC as never, promoteId: 'kode' });
        m.addSource('kab', { type: 'geojson', data: EMPTY_FC as never, promoteId: 'kode' });
        m.addSource('kec', { type: 'geojson', data: EMPTY_FC as never, promoteId: 'kode' });
        m.addSource('labels', { type: 'geojson', data: EMPTY_FC as never });

        for (const id of ['prov', 'kab', 'kec'] as const) {
          m.addLayer({
            id: `${id}-fill`,
            type: 'fill',
            source: id,
            paint: { 'fill-color': FILL_COLOR as never, 'fill-opacity': FILL_OPACITY as never },
          });
          m.addLayer({
            id: `${id}-line`,
            type: 'line',
            source: id,
            paint: {
              'line-color': lineColor,
              'line-width': id === 'prov' ? 1.2 : id === 'kab' ? 1 : 0.7,
              'line-opacity': 0.8,
            },
          });
          m.addLayer({
            id: `${id}-sel`,
            type: 'line',
            source: id,
            filter: ['==', ['get', 'kode'], ''],
            paint: { 'line-color': C.sel, 'line-width': 2.6 },
          });
        }
        if (glyphs) {
          m.addLayer({
            id: 'labels',
            type: 'symbol',
            source: 'labels',
            layout: {
              'text-field': ['get', 'nama'],
              'text-font': ['Noto Sans Regular'],
              'text-size': 11,
              'text-max-width': 8,
            },
            paint: {
              'text-color': dark ? '#e6e9ee' : '#1d232b',
              'text-halo-color': dark ? '#0f1115' : '#ffffff',
              'text-halo-width': 1.4,
            },
          });
        }

        try {
          await (m.getSource('prov') as GeoJSONSource).setData((await loadProv()) as never);
          applyHeat(m, heatRef.current);
        } catch (e) {
          setError(String(e));
        }

        // Tap: pilih wilayah paling detail yang kelihatan di titik itu.
        m.on('click', (ev: MapMouseEvent) => {
          const order = ['kec-fill', 'kab-fill', 'prov-fill'].filter((l) => m.getLayoutProperty(l, 'visibility') !== 'none');
          const hits = m.queryRenderedFeatures(ev.point, { layers: order });
          if (!hits.length) return;
          hits.sort((a, b) => order.indexOf(a.layer.id) - order.indexOf(b.layer.id));
          const kode = String(hits[0].properties?.kode ?? '');
          if (kode && kode !== selectedRef.current) onSelectRef.current(kode);
        });
        m.on('mousemove', (ev) => {
          const layers = ['kec-fill', 'kab-fill', 'prov-fill'].filter((l) => m.getLayoutProperty(l, 'visibility') !== 'none');
          m.getCanvas().style.cursor = m.queryRenderedFeatures(ev.point, { layers }).length ? 'pointer' : '';
        });
        if (!cancelled) setReady(true);
      });
    })();
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
    };
    // Tema peta ditentukan saat mulai; ganti tema = muat ulang peta.
  }, [dark]);

  // Sinkronkan lapisan & kamera dengan wilayah terpilih.
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    let stale = false;
    const { prov, kab } = openOf(selected);

    (async () => {
      try {
        const [kabFc, kecFc] = await Promise.all([
          prov ? loadKab(prov) : Promise.resolve(EMPTY_FC),
          kab ? loadKec(prov) : Promise.resolve(EMPTY_FC),
        ]);
        if (stale) return;
        await Promise.all([
          (m.getSource('kab') as GeoJSONSource).setData(kabFc as never),
          (m.getSource('kec') as GeoJSONSource).setData(kecFc as never),
        ]);
        if (stale) return;
        applyHeat(m, heatRef.current);

        const vis = (layer: string, on: boolean) => m.setLayoutProperty(layer, 'visibility', on ? 'visible' : 'none');
        // Provinsi: selalu tampil; provinsi yang dibuka tidak bisa diisi (supaya tap kena kab di dalamnya).
        m.setFilter('prov-fill', prov ? ['!=', ['get', 'kode'], prov] : null);
        // Saat sebuah provinsi dibuka, provinsi lain dibuat pudar.
        m.setPaintProperty('prov-fill', 'fill-opacity', (prov ? ['case', ['>', heatExpr, 0], 0.18, 0.02] : FILL_OPACITY) as never);
        for (const l of ['kab-fill', 'kab-line', 'kab-sel']) vis(l, !!prov);
        m.setFilter('kab-fill', kab ? ['!=', ['get', 'kode'], kab] : null);
        for (const l of ['kec-fill', 'kec-line', 'kec-sel']) vis(l, !!kab);
        m.setFilter('kec-fill', kab ? ['==', ['slice', ['get', 'kode'], 0, kab.length + 1], kab + '.'] : null);
        m.setFilter('kec-line', kab ? ['==', ['slice', ['get', 'kode'], 0, kab.length + 1], kab + '.'] : null);

        m.setFilter('prov-sel', ['==', ['get', 'kode'], prov]);
        m.setFilter('kab-sel', ['==', ['get', 'kode'], kab]);
        m.setFilter('kec-sel', ['==', ['get', 'kode'], levelOf(selected || '0') === 3 ? selected : '']);

        // Label: nama anak-anak dari wilayah yang dibuka.
        const parent = kab || prov;
        const kids = parent ? idx.children.get(parent) ?? [] : idx.children.get('') ?? [];
        const labels = {
          type: 'FeatureCollection',
          features: kids
            .filter((w) => w.lat != null && w.lng != null)
            .map((w) => ({
              type: 'Feature',
              properties: { nama: w.level === 2 ? w.nama.replace(/^Kabupaten\s+/, '') : w.nama },
              geometry: { type: 'Point', coordinates: [w.lng, w.lat] },
            })),
        };
        (m.getSource('labels') as GeoJSONSource | undefined)?.setData(labels as never);

        // Kamera
        let bbox: Bbox = INDONESIA_BBOX;
        const focus = selected ? await featureOf(selected) : undefined;
        if (stale) return;
        if (focus) bbox = bboxOf(focus);
        const pad = Math.min(48, Math.round(Math.min(m.getContainer().clientWidth, m.getContainer().clientHeight) * 0.08));
        m.fitBounds(bbox, { padding: { top: pad + 40, bottom: pad + 120, left: pad, right: pad }, duration: 700, maxZoom: 13 });
        setError(null);
      } catch (e) {
        if (!stale) setError(String(e));
      }
    })();
    return () => {
      stale = true;
    };
  }, [selected, ready, idx]);

  // Kelas panas berubah (data baru / filter kategori) → perbarui warna.
  useEffect(() => {
    const m = mapRef.current;
    if (ready && m) applyHeat(m, heat);
  }, [heat, ready]);

  return (
    <div className="map-wrap">
      <div ref={box} className="map" aria-label="Peta wilayah Indonesia" />
      {!ready && <div className="map-overlay">Memuat peta…</div>}
      {error && (
        <div className="map-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
