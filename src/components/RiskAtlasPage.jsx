import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getData } from '../data/api';
import Figure from './Figure';
import BarChart from './BarChart';
import Icon from './Icon';
import '../styles/insights.css';

/*
  قسم «المخاطر والوقاية» (#/risk-atlas):
  خريطة تفاعلية بمستوى خرائط إدارة الأنقاض (Esri + تضاريس + حدود المحافظات والمناطق والنواحي
  + تظليل حراري حسب شدة المخاطر + أيقونات SVG متجهة لكل نوع خطر + مفتاح ومبدّل خريطة أساس).
*/

const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const AR_SHORT_MONTHS = ['ك2', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'ت1', 'ت2', 'ك1'];
const BOUNDS = L.latLngBounds([32.25, 35.55], [37.38, 42.45]);
const PAN = L.latLngBounds([31.2, 33.8], [38.4, 44.2]);
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';

const norm = (s) => String(s ?? '').replace(/[إأآ]/g, 'ا').replace(/ة\s*$/, 'ه').replace(/\s+/g, ' ').trim();

function shortMonth(ym) {
  const [y, m] = String(ym || '').split('-');
  const i = Number(m) - 1;
  return i >= 0 && i <= 11 ? `${AR_SHORT_MONTHS[i]} ${String(y).slice(2)}` : ym;
}

const CATS = [
  { key: 'all', label: 'الكل', color: '#b9a779', idx: null },
  { key: 'traffic', label: 'حوادث السير', color: '#c25562', idx: 5 },
  { key: 'drowning', label: 'الغرق', color: '#2b8a85', idx: 6 },
  { key: 'cropFire', label: 'حرائق المحاصيل', color: '#d47c2f', idx: 7 },
  { key: 'hazard', label: 'وسم أماكن خطرة', color: '#9c8347', idx: 8 },
  { key: 'preventive', label: 'احترازي', color: '#3b7a6f', idx: 9 },
];

const CAT_MAP = Object.fromEntries(CATS.map((c) => [c.key, c]));

/* أيقونات متجهة على نمط RubbleMapView */
const GLYPH = {
  traffic: '<path d="M7.6 8.2c.3-.9 1-1.4 1.9-1.4h5c.9 0 1.6.5 1.9 1.4l1 2.8h.6c.6 0 1 .4 1 1v3.6h-1.4v1.2a1 1 0 01-2 0v-1.2H8.4v1.2a1 1 0 01-2 0v-1.2H5V12c0-.6.4-1 1-1h.6z" fill="#fff"/><circle cx="8.5" cy="13.2" r="1" fill="#c25562"/><circle cx="15.5" cy="13.2" r="1" fill="#c25562"/>',
  drowning: '<circle cx="12" cy="7.8" r="2.1" fill="#fff"/><path d="M5 13.5c1.2 0 1.2-1 2.4-1s1.2 1 2.4 1 1.2-1 2.4-1 1.2 1 2.4 1 1.2-1 2.4-1 1.2 1 2 1M5 17c1.2 0 1.2-1 2.4-1s1.2 1 2.4 1 1.2-1 2.4-1 1.2 1 2.4 1 1.2-1 2.4-1 1.2 1 2 1" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>',
  cropFire: '<path d="M12.3 4.8c.6 2.5 4.2 4.3 4.2 8.2a4.5 4.5 0 01-9 0c0-2 .9-3.3 2.1-4.3 0 1.4.7 2.5 1.7 3-.3-2.7.4-4.8 1-6.9z" fill="#fff"/>',
  hazard: '<path d="M12 5.2l7.5 13h-15z" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 10v3.8" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="16" r="1" fill="#fff"/>',
  preventive: '<path d="M12 4.2l6.5 2.6v5c0 4.2-2.7 6.8-6.5 8-3.8-1.2-6.5-3.8-6.5-8v-5z" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.4 12.2l1.8 1.9 3.6-3.8" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
};

/* تدرّج الشدة (Choropleth) للمحافظات — متناسق مع ألوان المنصة */
const RAMP = {
  all: ['#efe9d6', '#d8cbb0', '#c7a473', '#9d4c49', '#6d222d'],
  traffic: ['#f4e4e6', '#e4b7be', '#d47f89', '#a63846', '#6d222d'],
  drowning: ['#e3f2f1', '#b4dcdb', '#6cb3af', '#2b8a85', '#124e4b'],
  cropFire: ['#f8ebdc', '#eecba3', '#e29e5a', '#c96c1f', '#84400c'],
  hazard: ['#f5f0e1', '#e0d3b1', '#c4ae7c', '#957b42', '#5b4821'],
  preventive: ['#e4f1ee', '#b7d7d0', '#79afa5', '#3b7a6f', '#02443a'],
};

function rampFill(val, maxVal, catKey) {
  const cols = RAMP[catKey] || RAMP.all;
  if (!val || maxVal <= 0) return 'transparent';
  const r = val / maxVal;
  if (r >= 0.72) return cols[4];
  if (r >= 0.45) return cols[3];
  if (r >= 0.24) return cols[2];
  if (r >= 0.08) return cols[1];
  return cols[0];
}

function spotCount(s, cat) {
  if (cat === 'all') return s[5] + s[6] + s[7] + s[8] + s[9];
  const meta = CAT_MAP[cat];
  return meta && meta.idx != null ? (s[meta.idx] || 0) : 0;
}

function dominantType(s, cat) {
  if (cat !== 'all') return cat;
  if (s[6] > 0 && s[6] * 3 >= s[5]) return 'drowning';
  if (s[7] > 0 && s[7] * 2 >= s[5]) return 'cropFire';
  if (s[8] > 0 && s[5] === 0) return 'hazard';
  if (s[9] > 0 && s[5] === 0) return 'preventive';
  return 'traffic';
}

function pinIcon(typeKey, size) {
  const meta = CAT_MAP[typeKey] || CAT_MAP.traffic;
  const html = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" class="ratlas-pin-svg"><circle cx="12" cy="12" r="10.5" fill="${meta.color}" stroke="#ffffff" stroke-width="1.6"/>${GLYPH[typeKey] || GLYPH.traffic}</svg>`;
  return L.divIcon({
    className: 'ratlas-ico',
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function triggerPrint() {
  document.documentElement.dataset.printing = '1';
  window.dispatchEvent(new Event('beforeprint'));
  const cleanup = () => {
    delete document.documentElement.dataset.printing;
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
}

const BASEMAPS = {
  light: {
    label: 'فاتح',
    url: `${ESRI}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`,
    reliefOpacity: 0.45,
    maxZoom: 16,
  },
  dark: {
    label: 'داكن',
    url: `${ESRI}/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`,
    reliefOpacity: 0.22,
    maxZoom: 16,
  },
  sat: {
    label: 'قمر صناعي',
    url: `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`,
    reliefOpacity: 0,
    maxZoom: 18,
  },
};

/* ===== خريطة الأطلس التفاعلية بمستوى RubbleMapView ===== */
function RiskMap({ spots, byGov, cat, selectedGov, onSelectGov, admin }) {
  const boxRef = useRef(null);
  const mapRef = useRef(null);
  const baseLayerRef = useRef(null);
  const reliefLayerRef = useRef(null);
  const groupsRef = useRef({});
  const [basemapMode, setBasemapMode] = useState('light');
  const [zoom, setZoom] = useState(7);
  const [showPins, setShowPins] = useState(true);
  const [showLabels, setShowLabels] = useState(true);

  /* إنشاء الخريطة مرة واحدة */
  useEffect(() => {
    const el = boxRef.current;
    if (!el || mapRef.current) return undefined;
    const m = L.map(el, {
      minZoom: 6,
      maxZoom: 15,
      zoomSnap: 0.25,
      maxBounds: PAN,
      maxBoundsViscosity: 0.8,
      attributionControl: false,
      zoomControl: false,
    });
    L.control.zoom({ position: 'topleft' }).addTo(m);
    L.control.attribution({ position: 'bottomleft', prefix: false }).addAttribution('خريطة الأساس: Esri').addTo(m);
    m.fitBounds(BOUNDS);

    m.createPane('relief').style.zIndex = 210;
    m.getPane('relief').classList.add('ratlas-relief');
    for (const [name, z] of [['admin', 400], ['sub', 415], ['pins', 440], ['labels', 465]]) {
      m.createPane(name).style.zIndex = z;
    }
    m.getPane('labels').style.pointerEvents = 'none';

    baseLayerRef.current = L.tileLayer(BASEMAPS.light.url, { maxNativeZoom: 16, zIndex: 1 }).addTo(m);
    reliefLayerRef.current = L.tileLayer(`${ESRI}/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}`, {
      pane: 'relief',
      maxNativeZoom: 13,
      opacity: BASEMAPS.light.reliefOpacity,
    }).addTo(m);

    m.on('zoomend', () => setZoom(m.getZoom()));
    setZoom(m.getZoom());
    mapRef.current = m;

    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el);
    return () => { ro.disconnect(); m.remove(); mapRef.current = null; };
  }, []);

  /* تبديل خريطة الأساس */
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !baseLayerRef.current) return;
    const cfg = BASEMAPS[basemapMode];
    baseLayerRef.current.setUrl(cfg.url);
    if (reliefLayerRef.current) {
      reliefLayerRef.current.setOpacity(cfg.reliefOpacity);
    }
  }, [basemapMode]);

  /* قيم كل محافظة للفئة الحالية */
  const govStats = useMemo(() => {
    const map = new Map();
    let maxVal = 0;
    for (const g of byGov || []) {
      const val = cat === 'all' ? (g.traffic + g.drowning + g.cropFire + g.hazard + g.preventive) : (g[cat] || 0);
      map.set(norm(g.gov), { ...g, val });
      if (val > maxVal) maxVal = val;
    }
    return { map, maxVal };
  }, [byGov, cat]);

  /* رسم الطبقات الإدارية + التظليل الحراري + التسميات + أيقونات المواقع */
  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;
    Object.values(groupsRef.current).forEach((g) => g.remove());
    const G = {};
    const z = zoom;
    const selNorm = selectedGov ? norm(selectedGov) : '';
    const isDarkBase = basemapMode === 'dark' || basemapMode === 'sat';
    const borderCol = isDarkBase ? 'rgba(235,232,215,0.65)' : '#02443a';

    if (admin?.governorates) {
      G.gov = L.geoJSON(admin.governorates, {
        pane: 'admin',
        style: (f) => {
          const name = f.properties?.adm1_name1 || '';
          const st = govStats.map.get(norm(name));
          const isSel = selNorm && norm(name) === selNorm;
          const dimOther = selNorm && !isSel;
          const fillCol = rampFill(st?.val || 0, govStats.maxVal, cat);
          const fadeForZoom = z >= 10.5 ? 0.16 : z >= 9 ? 0.34 : 0.62;
          return {
            color: isSel ? '#b9a779' : borderCol,
            weight: isSel ? 2.6 : 1.25,
            fillColor: fillCol,
            fillOpacity: dimOther ? 0.12 : (basemapMode === 'sat' ? fadeForZoom * 0.65 : fadeForZoom),
          };
        },
        onEachFeature: (f, layer) => {
          const name = f.properties?.adm1_name1 || '';
          const st = govStats.map.get(norm(name));
          layer.on({
            mouseover: () => layer.setStyle({ weight: 2.6, color: '#b9a779' }),
            mouseout: () => G.gov.resetStyle(layer),
            click: () => {
              if (!onSelectGov) return;
              onSelectGov(norm(name) === selNorm ? '' : name);
            },
          });
          if (st) {
            layer.bindTooltip(
              `<div class="ratlas-tip"><strong>${name}</strong><span>${fmt(st.val)} حالة (${CAT_MAP[cat]?.label})</span></div>`,
              { sticky: true, direction: 'top', className: 'ratlas-tooltip' },
            );
          }
        },
      }).addTo(m);
    }

    /* حدود المناطق عند التكبير >= 8.25 */
    if (admin?.districts && z >= 8.25) {
      G.dis = L.geoJSON(admin.districts, {
        pane: 'sub',
        interactive: false,
        style: {
          color: isDarkBase ? 'rgba(235,232,215,0.32)' : 'rgba(2,68,58,0.36)',
          weight: 0.7,
          dashArray: '3 3',
          fillOpacity: 0,
        },
      }).addTo(m);
    }

    /* حدود النواحي عند التكبير >= 10 */
    if (admin?.subdistricts && z >= 10) {
      G.sub = L.geoJSON(admin.subdistricts, {
        pane: 'sub',
        interactive: false,
        style: {
          color: isDarkBase ? 'rgba(185,167,121,0.28)' : 'rgba(2,68,58,0.24)',
          weight: 0.55,
          fillOpacity: 0,
        },
      }).addTo(m);
    }

    /* تسميات المحافظات */
    if (showLabels && admin?.governorates && z <= 10.5) {
      const lblGroup = L.layerGroup();
      for (const f of admin.governorates.features || []) {
        const name = f.properties?.adm1_name1;
        const c = f.properties?.c;
        if (!name || !Array.isArray(c) || c.length < 2) continue;
        const st = govStats.map.get(norm(name));
        const countTxt = st?.val ? `<small dir="ltr">${fmt(st.val)}</small>` : '';
        L.marker([c[0], c[1]], {
          pane: 'labels',
          interactive: false,
          icon: L.divIcon({
            className: `ratlas-lbl${isDarkBase ? ' is-dark' : ''}`,
            html: `<span>${name}</span>${countTxt}`,
            iconSize: [90, 28],
            iconAnchor: [45, 14],
          }),
        }).addTo(lblGroup);
      }
      G.labels = lblGroup.addTo(m);
    }

    /* أيقونات المواقع الخطرة المتجهة */
    if (showPins) {
      const pinGroup = L.layerGroup();
      const maxShown = z >= 9.5 ? 280 : z >= 8 ? 160 : 85;
      const withGeo = spots.filter((s) => s[1] && s[2] && spotCount(s, cat) > 0).slice(0, maxShown);
      const maxVal = Math.max(1, ...withGeo.map((s) => spotCount(s, cat)));
      const safe = (v) => String(v || '').replace(/[<>&"]/g, '');

      for (const s of withGeo) {
        const val = spotCount(s, cat);
        const typeKey = dominantType(s, cat);
        const size = Math.round(Math.max(16, Math.min(28, 16 + Math.sqrt(val / maxVal) * 12)));
        const marker = L.marker([s[1], s[2]], {
          pane: 'pins',
          icon: pinIcon(typeKey, size),
        }).addTo(pinGroup);

        marker.bindPopup(`
          <div class="ratlas-pop">
            <header>
              <b>${safe(s[0])}</b>
              <small>${safe(s[3])} · ${safe(s[4])}</small>
            </header>
            <table>
              <tr><th>حوادث السير</th><td>${fmt(s[5])}</td></tr>
              <tr><th>حالات الغرق</th><td>${fmt(s[6])}</td></tr>
              <tr><th>حرائق المحاصيل</th><td>${fmt(s[7])}</td></tr>
              <tr><th>وسم أماكن خطرة</th><td>${fmt(s[8])}</td></tr>
              <tr><th>عمليات احترازية</th><td>${fmt(s[9])}</td></tr>
              <tr><th>المصابون / الشهداء</th><td>${fmt(s[10])} / ${fmt(s[11])}</td></tr>
              ${s[12] ? `<tr><th>آخر تسجيل</th><td dir="ltr">${safe(s[12])}</td></tr>` : ''}
            </table>
          </div>
        `);
      }
      G.pins = pinGroup.addTo(m);
    }

    groupsRef.current = G;
  }, [admin, spots, cat, selectedGov, zoom, basemapMode, showPins, showLabels, govStats, onSelectGov]);

  /* تحريك الكاميرا عند اختيار محافظة من الفلتر أو الخريطة */
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !admin?.governorates) return;
    if (!selectedGov) {
      m.fitBounds(BOUNDS, { padding: [12, 12] });
      return;
    }
    const targetNorm = norm(selectedGov);
    const feat = (admin.governorates.features || []).find((f) => norm(f.properties?.adm1_name1) === targetNorm);
    if (feat) {
      const layer = L.geoJSON(feat);
      const b = layer.getBounds();
      if (b.isValid()) m.fitBounds(b, { padding: [36, 36], maxZoom: 10 });
    }
  }, [selectedGov, admin]);

  const rampColors = RAMP[cat] || RAMP.all;

  return (
    <div className="ratlas-wrap">
      <div className="ratlas-headbar">
        <div className="ratlas-switch" role="group" aria-label="خريطة الأساس">
          {Object.entries(BASEMAPS).map(([k, v]) => (
            <button
              key={k}
              type="button"
              className={`ratlas-switch__btn${basemapMode === k ? ' is-on' : ''}`}
              onClick={() => setBasemapMode(k)}
            >
              {v.label}
            </button>
          ))}
        </div>

        <div className="ratlas-toggles">
          <button
            type="button"
            className={`ratlas-toggle${showPins ? ' is-on' : ''}`}
            onClick={() => setShowPins((v) => !v)}
          >
            رموز المواقع
          </button>
          <button
            type="button"
            className={`ratlas-toggle${showLabels ? ' is-on' : ''}`}
            onClick={() => setShowLabels((v) => !v)}
          >
            أسماء المحافظات
          </button>
          <button
            type="button"
            className="ratlas-toggle"
            onClick={() => {
              if (onSelectGov) onSelectGov('');
              mapRef.current?.fitBounds(BOUNDS, { padding: [12, 12] });
            }}
          >
            إعادة ضبط العرض
          </button>
        </div>
      </div>

      <div className={`ratlas-stage${basemapMode === 'dark' || basemapMode === 'sat' ? ' is-dark' : ''}`}>
        <div className="ratlas-canvas" ref={boxRef} />

        <div className="ratlas-legend">
          <div className="ratlas-legend__title">شدة المخاطر ({CAT_MAP[cat]?.label})</div>
          <div className="ratlas-ramp">
            {rampColors.map((col, idx) => (
              <span key={col} style={{ background: col }} title={`المستوى ${idx + 1}`} />
            ))}
          </div>
          <div className="ratlas-ramp-lbls">
            <span>أدنى</span>
            <span>أعلى ({fmt(govStats.maxVal)})</span>
          </div>
          <div className="ratlas-legend__items">
            {CATS.filter((c) => c.key !== 'all').map((c) => (
              <span key={c.key}>
                <i className="ins__dot" style={{ background: c.color }} />
                {c.label}
              </span>
            ))}
          </div>
          <small className="ratlas-legend__hint">انقر على أي محافظة للفلترة · قرّب لإظهار المناطق والنواحي</small>
        </div>
      </div>
    </div>
  );
}

export default function RiskAtlasPage() {
  const [state, setState] = useState({ status: 'loading' });
  const [admin, setAdmin] = useState(null);
  const [cat, setCat] = useState('all');
  const [gov, setGov] = useState('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(40);

  useEffect(() => {
    let cancelled = false;
    getData('risk-atlas')
      .then((data) => { if (!cancelled) setState({ status: 'ready', data }); })
      .catch(() => { if (!cancelled) setState({ status: 'error' }); });
    fetch('maps/ops/admin.json')
      .then((r) => r.json())
      .then((j) => { if (!cancelled) setAdmin(j); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const govOptions = useMemo(() => {
    if (state.status !== 'ready') return [];
    return [...new Set((state.data.byGov || []).map((g) => g.gov))].sort((a, b) => a.localeCompare(b, 'ar'));
  }, [state]);

  const filteredSpots = useMemo(() => {
    if (state.status !== 'ready') return [];
    const q = search.trim().toLowerCase();
    const govNorm = gov ? norm(gov) : '';
    return (state.data.spots || [])
      .filter((s) => {
        if (govNorm && norm(s[3]) !== govNorm) return false;
        if (spotCount(s, cat) <= 0) return false;
        if (q && !`${s[0]} ${s[3]} ${s[4]}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => spotCount(b, cat) - spotCount(a, cat));
  }, [state, gov, cat, search]);

  const monthlySeries = useMemo(() => {
    if (state.status !== 'ready') return [];
    const months = state.data.months || [];
    const m = state.data.monthly || {};
    const start = Math.max(0, months.length - 12);
    return months.slice(start).map((ym, i) => {
      const idx = start + i;
      const val = cat === 'all'
        ? (m.traffic?.[idx] || 0) + (m.drowning?.[idx] || 0) + (m.cropFire?.[idx] || 0) + (m.hazard?.[idx] || 0) + (m.preventive?.[idx] || 0)
        : (m[cat]?.[idx] || 0);
      return { ym, label: shortMonth(ym), value: val };
    });
  }, [state, cat]);

  if (state.status === 'loading') return <div className="pending"><p>جارٍ تحميل أطلس المخاطر والوقاية…</p></div>;
  if (state.status === 'error') {
    return (
      <div className="pending">
        <h3>تعذّر تحميل بيانات المخاطر والوقاية</h3>
        <p>تأكد من توليد ملف risk-atlas.json عبر سكربت البناء ثم حاول مجدداً.</p>
      </div>
    );
  }

  const d = state.data;
  const totals = d.totals || {};
  const peakM = Math.max(1, ...monthlySeries.map((x) => x.value));
  const govBars = (d.byGov || [])
    .map((g) => ({
      key: g.gov,
      label: g.gov,
      value: cat === 'all' ? (g.traffic + g.drowning + g.cropFire + g.hazard + g.preventive) : (g[cat] || 0),
    }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value);

  return (
    <div className="ins">
      <div className="ins__print-head">
        <strong>تقرير المخاطر والوقاية</strong>
        <span>{CAT_MAP[cat]?.label}{gov ? ` · محافظة ${gov}` : ''} · {fmt(filteredSpots.length)} نقطة خطرة</span>
      </div>

      <div className="ins__toolbar">
        <div className="ins__tabs" role="tablist" aria-label="فئات المخاطر">
          {CATS.map((c) => {
            const cnt = c.key === 'all'
              ? (totals.traffic || 0) + (totals.drowning || 0) + (totals.cropFire || 0) + (totals.hazard || 0) + (totals.preventive || 0)
              : (totals[c.key] || 0);
            return (
              <button
                key={c.key}
                type="button"
                role="tab"
                aria-selected={cat === c.key}
                className={`ins__tab${cat === c.key ? ' is-on' : ''}`}
                onClick={() => { setCat(c.key); setLimit(40); }}
              >
                <span className="ins__dot" style={{ background: c.color }} />
                <span>{c.label}</span>
                <span className="ins__tab-cnt" dir="ltr">{fmt(cnt)}</span>
              </button>
            );
          })}
        </div>

        <button type="button" className="print-btn" onClick={triggerPrint}>
          <Icon name="print" />
          <span>طباعة التقرير (PDF)</span>
        </button>
      </div>

      <div className="ins__filters">
        <div className="ins__field">
          <label htmlFor="ra-search">بحث عن نقطة أو بلدة</label>
          <input
            id="ra-search"
            type="search"
            className="ins__input"
            placeholder="اسم منطقة أو مدينة أو قرية…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setLimit(40); }}
          />
        </div>
        <div className="ins__field">
          <label htmlFor="ra-gov">المحافظة</label>
          <select id="ra-gov" className="ins__select" value={gov} onChange={(e) => { setGov(e.target.value); setLimit(40); }}>
            <option value="">كل المحافظات</option>
            {govOptions.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
      </div>

      <div className="ins__kpis">
        <div className="ins__kpi">
          <span className="ins__kpi-label">حوادث السير</span>
          <strong className="ins__kpi-value"><Figure value={totals.traffic || 0} /></strong>
          <span className="ins__kpi-sub">نقاط خطرة متكررة</span>
        </div>
        <div className="ins__kpi">
          <span className="ins__kpi-label">حالات الغرق</span>
          <strong className="ins__kpi-value"><Figure value={totals.drowning || 0} /></strong>
          <span className="ins__kpi-sub">مسطحات مائية وأنهار</span>
        </div>
        <div className="ins__kpi">
          <span className="ins__kpi-label">حرائق المحاصيل والأعشاب</span>
          <strong className="ins__kpi-value"><Figure value={totals.cropFire || 0} /></strong>
          <span className="ins__kpi-sub">زراعية وحراجية</span>
        </div>
        <div className="ins__kpi">
          <span className="ins__kpi-label">وسم أماكن خطرة</span>
          <strong className="ins__kpi-value"><Figure value={totals.hazard || 0} /></strong>
          <span className="ins__kpi-sub">تدخلات وقائية ميدانية</span>
        </div>
        <div className="ins__kpi">
          <span className="ins__kpi-label">العمليات الاحترازية</span>
          <strong className="ins__kpi-value"><Figure value={totals.preventive || 0} /></strong>
          <span className="ins__kpi-sub">من عمود «احترازي»</span>
        </div>
        <div className="ins__kpi">
          <span className="ins__kpi-label">المصابون / الشهداء</span>
          <strong className="ins__kpi-value" dir="ltr">{fmt(totals.injured)} / {fmt(totals.killed)}</strong>
          <span className="ins__kpi-sub">ضمن فئات المخاطر</span>
        </div>
      </div>

      <div className="ins__card ratlas-card">
        <div className="ins__card-head">
          <h2>الخريطة التفاعلية للنقاط الخطرة والوقاية</h2>
          <span>{gov ? `محدد: محافظة ${gov}` : 'عرض وطني — اضغط على المحافظة للتقريب'}</span>
        </div>
        <RiskMap
          spots={filteredSpots}
          byGov={d.byGov || []}
          cat={cat}
          selectedGov={gov}
          onSelectGov={(g) => { setGov(g); setLimit(40); }}
          admin={admin}
        />
      </div>

      <div className="ins__grid">
        <div className="ins__card">
          <div className="ins__card-head">
            <h3>توزّع المخاطر حسب المحافظة</h3>
            <span>{CAT_MAP[cat]?.label}</span>
          </div>
          {govBars.length > 0
            ? <BarChart data={govBars} tone="forest" max={10} onSelect={(k) => setGov((p) => (p === k ? '' : (k || '')))} selected={gov || null} highlighting={Boolean(gov)} />
            : <p className="donut__empty">لا توجد بيانات.</p>}
        </div>

        <div className="ins__card">
          <div className="ins__card-head">
            <h3>الاتجاه الشهري (آخر 12 شهراً)</h3>
            <span>{CAT_MAP[cat]?.label}</span>
          </div>
          <div className="ins__trend">
            {monthlySeries.map((m) => (
              <div className="ins__tcol" key={m.ym} title={`${m.label}: ${fmt(m.value)}`}>
                <div
                  className="ins__tbar"
                  style={{
                    height: `${Math.max(2, (m.value / peakM) * 100)}%`,
                    background: CAT_MAP[cat]?.color || '#b9a779',
                  }}
                />
                <span className="ins__tlbl">{m.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="ins__grid ins__grid--3">
        <div className="ins__card">
          <div className="ins__card-head"><h3>أبرز أسباب حوادث السير</h3></div>
          {(d.trafficCauses || []).length > 0
            ? <BarChart data={d.trafficCauses} tone="gold" max={6} />
            : <p className="donut__empty">لا توجد بيانات أسباب.</p>}
        </div>
        <div className="ins__card">
          <div className="ins__card-head"><h3>أبرز أسباب الغرق</h3></div>
          {(d.drowningCauses || []).length > 0
            ? <BarChart data={d.drowningCauses} tone="forest" max={6} />
            : <p className="donut__empty">لا توجد بيانات أسباب.</p>}
        </div>
        <div className="ins__card">
          <div className="ins__card-head"><h3>أنواع المحاصيل / الحرائق</h3></div>
          {(d.cropTypes || []).length > 0
            ? <BarChart data={d.cropTypes} tone="gold" max={6} />
            : <p className="donut__empty">لا توجد بيانات محاصيل.</p>}
        </div>
      </div>

      <div className="ins__card">
        <div className="ins__card-head">
          <h2>جدول أخطر النقاط المتكررة</h2>
          <span>{fmt(filteredSpots.length)} موقعاً</span>
        </div>
        <div className="ins__table-wrap">
          <table className="ins__table">
            <thead>
              <tr>
                <th>الموقع / البلدة</th>
                <th>المحافظة</th>
                <th>حوادث سير</th>
                <th>غرق</th>
                <th>حرائق محاصيل</th>
                <th>وسم خطرة</th>
                <th>احترازي</th>
                <th>مصابون / شهداء</th>
                <th>آخر تسجيل</th>
              </tr>
            </thead>
            <tbody>
              {filteredSpots.slice(0, limit).map((s, i) => (
                <tr key={`${s[0]}-${s[3]}-${i}`}>
                  <td><strong>{s[0]}</strong></td>
                  <td>{s[3]}</td>
                  <td dir="ltr">{fmt(s[5])}</td>
                  <td dir="ltr">{fmt(s[6])}</td>
                  <td dir="ltr">{fmt(s[7])}</td>
                  <td dir="ltr">{fmt(s[8])}</td>
                  <td dir="ltr">{fmt(s[9])}</td>
                  <td dir="ltr">{fmt(s[10])} / {fmt(s[11])}</td>
                  <td dir="ltr">{s[12] || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filteredSpots.length > limit && (
          <button type="button" className="centers__more" onClick={() => setLimit((n) => n + 50)}>
            عرض المزيد ({fmt(filteredSpots.length - limit)} متبقٍ)
          </button>
        )}
      </div>
    </div>
  );
}
