import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import '../styles/insights.css';

/*
  خريطة المراكز والجاهزية بمستوى خرائط إدارة الأنقاض والأطلس الوطني:
  - خرائط أساس Esri قابلة للتبديل (فاتح / داكن / قمر صناعي) مع طبقة التضاريس
  - حدود المحافظات والمناطق والنواحي من maps/ops/admin.json
  - تظليل حراري (Choropleth) للمحافظات حسب كثافة المراكز مع النقر للفلترة والتقريب
  - أيقونات SVG متجهة حسب مستوى الجاهزية وبحجم يتناسب مع عدد العمليات
*/

const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const BOUNDS = L.latLngBounds([32.25, 35.55], [37.38, 42.45]);
const PAN = L.latLngBounds([31.2, 33.8], [38.4, 44.2]);
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';

const norm = (s) => String(s ?? '').replace(/[إأآ]/g, 'ا').replace(/ة\s*$/, 'ه').replace(/\s+/g, ' ').trim();
const safe = (v) => String(v ?? '').replace(/[<>&"]/g, '');

const STATUS_CFG = {
  high: {
    label: 'جاهزية عالية',
    color: '#2b8a85',
    glyph: '<path d="M12 4.6l6.2 2.5v4.8c0 4-2.6 6.4-6.2 7.5-3.6-1.1-6.2-3.5-6.2-7.5V7.1z" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.3 12.1l1.9 1.9 3.6-3.7" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  medium: {
    label: 'ضغط متوسط',
    color: '#b99345',
    glyph: '<circle cx="12" cy="12" r="5.8" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M12 8.7v3.6l2.4 1.4" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  watch: {
    label: 'يحتاج متابعة',
    color: '#c25562',
    glyph: '<path d="M12 5.4l7.2 12.6H4.8z" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 10v3.6" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="15.8" r="1" fill="#fff"/>',
  },
};

/* تدرّج الشدة (Choropleth) لكثافة المراكز — من روح هوية المنصة (أخضر غابي + قمح ذهبي) */
const GOV_RAMP = ['#e9f1ee', '#c2dad3', '#84b5ab', '#3e8177', '#02443a'];

function rampFill(val, maxVal) {
  if (!val || maxVal <= 0) return 'transparent';
  const r = val / maxVal;
  if (r >= 0.72) return GOV_RAMP[4];
  if (r >= 0.45) return GOV_RAMP[3];
  if (r >= 0.24) return GOV_RAMP[2];
  if (r >= 0.08) return GOV_RAMP[1];
  return GOV_RAMP[0];
}

function centerIcon(status, size) {
  const meta = STATUS_CFG[status] || STATUS_CFG.medium;
  const html = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" class="ratlas-pin-svg"><circle cx="12" cy="12" r="10.5" fill="${meta.color}" stroke="#ffffff" stroke-width="1.6"/>${meta.glyph}</svg>`;
  return L.divIcon({
    className: 'ratlas-ico',
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

const BASEMAPS = {
  light: {
    label: 'فاتح',
    url: `${ESRI}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`,
    reliefOpacity: 0.45,
  },
  dark: {
    label: 'داكن',
    url: `${ESRI}/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`,
    reliefOpacity: 0.22,
  },
  sat: {
    label: 'قمر صناعي',
    url: `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`,
    reliefOpacity: 0,
  },
};

/* تحميل الحدود الإدارية مرة واحدة وإعادة استخدامها بين العروض */
let adminCache = null;
let adminPromise = null;
function loadAdminGeo() {
  if (adminCache) return Promise.resolve(adminCache);
  if (!adminPromise) {
    adminPromise = fetch('maps/ops/admin.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { adminCache = d; return d; })
      .catch(() => null);
  }
  return adminPromise;
}

export default function CentersMap({
  centers,
  onOpen,
  single = false,
  selectedGov = '',
  onSelectGov,
}) {
  const boxRef = useRef(null);
  const mapRef = useRef(null);
  const baseLayerRef = useRef(null);
  const reliefLayerRef = useRef(null);
  const groupsRef = useRef({});
  const [admin, setAdmin] = useState(adminCache);
  const [basemapMode, setBasemapMode] = useState('light');
  const [zoom, setZoom] = useState(single ? 11 : 7);
  const [showPins, setShowPins] = useState(true);
  const [showLabels, setShowLabels] = useState(true);

  useEffect(() => {
    if (admin) return undefined;
    let alive = true;
    loadAdminGeo().then((d) => { if (alive && d) setAdmin(d); });
    return () => { alive = false; };
  }, [admin]);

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
      scrollWheelZoom: !single,
    });
    L.control.zoom({ position: 'topleft' }).addTo(m);
    if (!single) {
      L.control.attribution({ position: 'bottomleft', prefix: false }).addAttribution('خريطة الأساس: Esri').addTo(m);
    }

    const withGeo = (centers || []).filter((c) => c.lat && c.lon);
    if (single && withGeo.length === 1) {
      m.setView([withGeo[0].lat, withGeo[0].lon], 11);
    } else {
      m.fitBounds(BOUNDS, { padding: [12, 12] });
    }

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
    return () => {
      ro.disconnect();
      m.remove();
      mapRef.current = null;
    };
  }, [single]); // eslint-disable-line react-hooks/exhaustive-deps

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

  /* إحصاء المراكز حسب المحافظة للتظليل الحراري */
  const govStats = useMemo(() => {
    const map = new Map();
    let maxVal = 0;
    for (const c of centers || []) {
      const k = norm(c.gov);
      if (!k) continue;
      const cur = map.get(k) || { count: 0, ops: 0 };
      cur.count += 1;
      cur.ops += c.displayTotal ?? c.total ?? 0;
      map.set(k, cur);
      if (cur.count > maxVal) maxVal = cur.count;
    }
    return { map, maxVal };
  }, [centers]);

  /* رسم الطبقات الإدارية + التظليل الحراري + التسميات + أيقونات المراكز */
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
        interactive: !single,
        style: (f) => {
          const name = f.properties?.adm1_name1 || '';
          const st = govStats.map.get(norm(name));
          const isSel = selNorm && norm(name) === selNorm;
          const dimOther = selNorm && !isSel;
          const fillCol = single ? 'transparent' : rampFill(st?.count || 0, govStats.maxVal);
          const fadeForZoom = z >= 10.5 ? 0.14 : z >= 9 ? 0.30 : 0.56;
          return {
            color: isSel ? '#b9a779' : borderCol,
            weight: isSel ? 2.6 : 1.25,
            fillColor: fillCol,
            fillOpacity: single ? 0 : (dimOther ? 0.10 : (basemapMode === 'sat' ? fadeForZoom * 0.65 : fadeForZoom)),
          };
        },
        onEachFeature: single ? undefined : (f, layer) => {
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
              `<div class="ratlas-tip"><strong>${safe(name)}</strong><span>${fmt(st.count)} مركزاً · ${fmt(st.ops)} عملية</span></div>`,
              { sticky: true, direction: 'top', className: 'ratlas-tooltip' },
            );
          }
        },
      }).addTo(m);
    }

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

    if (!single && showLabels && admin?.governorates && z <= 10.5) {
      const lblGroup = L.layerGroup();
      for (const f of admin.governorates.features || []) {
        const name = f.properties?.adm1_name1;
        const c = f.properties?.c;
        if (!name || !Array.isArray(c) || c.length < 2) continue;
        const st = govStats.map.get(norm(name));
        const countTxt = st?.count ? `<small dir="ltr">${fmt(st.count)}</small>` : '';
        L.marker([c[0], c[1]], {
          pane: 'labels',
          interactive: false,
          icon: L.divIcon({
            className: `ratlas-lbl${isDarkBase ? ' is-dark' : ''}`,
            html: `<span>${safe(name)}</span>${countTxt}`,
            iconSize: [90, 28],
            iconAnchor: [45, 14],
          }),
        }).addTo(lblGroup);
      }
      G.labels = lblGroup.addTo(m);
    }

    if (showPins || single) {
      const pinGroup = L.layerGroup();
      const withGeo = (centers || []).filter((c) => c.lat && c.lon);
      const maxTotal = Math.max(1, ...withGeo.map((c) => c.displayTotal ?? c.total ?? 0));

      for (const c of withGeo) {
        const meta = STATUS_CFG[c.status] || STATUS_CFG.medium;
        const shownCount = c.displayTotal ?? c.total ?? 0;
        const size = single
          ? 28
          : Math.round(Math.max(18, Math.min(30, 18 + Math.sqrt(shownCount / maxTotal) * 12)));

        const marker = L.marker([c.lat, c.lon], {
          pane: 'pins',
          icon: centerIcon(c.status, size),
        }).addTo(pinGroup);

        const popup = document.createElement('div');
        popup.className = 'ratlas-pop';
        popup.innerHTML = `
          <header>
            <b>${safe(c.name)}</b>
            <small>${safe(c.dir)}${c.gov ? ` · ${safe(c.gov)}` : ''}</small>
          </header>
          <table>
            <tr><th>الحالة</th><td style="color:${meta.color}">${meta.label}</td></tr>
            <tr><th>العمليات</th><td>${fmt(shownCount)}</td></tr>
            <tr><th>متوسط الوصول</th><td>${c.avgEta != null ? `${c.avgEta} د` : '—'}</td></tr>
            <tr><th>متوسط الكادر</th><td>${c.avgStaff != null ? c.avgStaff : '—'}</td></tr>
            ${c.lastDate ? `<tr><th>آخر نشاط</th><td dir="ltr">${safe(c.lastDate)}</td></tr>` : ''}
          </table>
        `;
        if (!single && onOpen) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = 'فتح ملف المركز';
          btn.style.cssText = 'margin-top:8px;padding:6px 10px;border-radius:8px;border:1px solid #02443a;background:#02443a;color:#f5f2e8;cursor:pointer;font-size:0.78rem;font-weight:700;width:100%;font-family:inherit;';
          btn.onclick = () => onOpen(c.name);
          popup.appendChild(btn);
        }
        marker.bindPopup(popup);
      }
      G.pins = pinGroup.addTo(m);
    }

    groupsRef.current = G;
  }, [admin, centers, selectedGov, zoom, basemapMode, showPins, showLabels, govStats, onOpen, onSelectGov, single]);

  /* تحريك الكاميرا عند اختيار محافظة أو مركز مفرد */
  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;
    if (single) {
      const target = (centers || []).find((c) => c.lat && c.lon);
      if (target) m.setView([target.lat, target.lon], 11);
      return;
    }
    if (!admin?.governorates) return;
    if (!selectedGov) {
      m.fitBounds(BOUNDS, { padding: [12, 12] });
      return;
    }
    const targetNorm = norm(selectedGov);
    const feat = (admin.governorates.features || []).find((f) => norm(f.properties?.adm1_name1) === targetNorm);
    if (feat) {
      const b = L.geoJSON(feat).getBounds();
      if (b.isValid()) m.fitBounds(b, { padding: [36, 36], maxZoom: 10 });
    }
  }, [selectedGov, admin, single, centers]);

  if (single) {
    return (
      <div className="ratlas-stage" style={{ borderRadius: 'var(--radius-sm)' }}>
        <div className="centers__map-mini" ref={boxRef} style={{ border: 'none', borderRadius: 0 }} />
      </div>
    );
  }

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
            رموز المراكز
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
          <div className="ratlas-legend__title">توزّع المراكز حسب المحافظة</div>
          <div className="ratlas-ramp">
            {GOV_RAMP.map((col, idx) => (
              <span key={col} style={{ background: col }} title={`المستوى ${idx + 1}`} />
            ))}
          </div>
          <div className="ratlas-ramp-lbls">
            <span>أدنى</span>
            <span>أعلى ({fmt(govStats.maxVal)} مركزاً)</span>
          </div>
          <div className="ratlas-legend__items">
            {Object.entries(STATUS_CFG).map(([k, v]) => (
              <span key={k}>
                <i className="ins__dot" style={{ background: v.color }} />
                {v.label}
              </span>
            ))}
          </div>
          <small className="ratlas-legend__hint">انقر على أي محافظة للفلترة · قرّب لإظهار المناطق والنواحي</small>
        </div>
      </div>
    </div>
  );
}
