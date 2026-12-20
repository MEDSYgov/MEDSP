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
  خريطة وملف للنقاط الخطرة المتكررة: حوادث السير، الغرق، حرائق المحاصيل،
  وربطها بعمليات وسم الأماكن الخطرة والعمليات الاحترازية (احترازي).
*/

const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const AR_SHORT_MONTHS = ['ك2', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'ت1', 'ت2', 'ك1'];

function shortMonth(ym) {
  const [y, m] = String(ym || '').split('-');
  const i = Number(m) - 1;
  return i >= 0 && i <= 11 ? `${AR_SHORT_MONTHS[i]} ${String(y).slice(2)}` : ym;
}

const CATS = [
  { key: 'all', label: 'الكل', color: '#b9a779', idx: null },
  { key: 'traffic', label: 'حوادث السير', color: '#c25562', idx: 5 },
  { key: 'drowning', label: 'الغرق', color: '#4f9489', idx: 6 },
  { key: 'cropFire', label: 'حرائق المحاصيل', color: '#d48b45', idx: 7 },
  { key: 'hazard', label: 'وسم أماكن خطرة', color: '#c4ae7c', idx: 8 },
  { key: 'preventive', label: 'احترازي', color: '#8fc0b5', idx: 9 },
];

const CAT_MAP = Object.fromEntries(CATS.map((c) => [c.key, c]));

function spotCount(s, cat) {
  if (cat === 'all') return s[5] + s[6] + s[7] + s[8] + s[9];
  const meta = CAT_MAP[cat];
  return meta && meta.idx != null ? (s[meta.idx] || 0) : 0;
}

function dominantColor(s, cat) {
  if (cat !== 'all') return CAT_MAP[cat]?.color || '#b9a779';
  if (s[6] > 0 && s[6] * 3 >= s[5]) return '#4f9489';
  if (s[7] > 0 && s[7] * 2 >= s[5]) return '#d48b45';
  if (s[8] > 0 && s[5] === 0) return '#c4ae7c';
  if (s[9] > 0 && s[5] === 0) return '#8fc0b5';
  return '#c25562';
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

function RiskMap({ spots, cat, basemap }) {
  const ref = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }

    const map = L.map(el, { zoomControl: true, attributionControl: false }).setView([35.0, 38.6], 7);
    mapRef.current = map;

    if (basemap && (basemap.type === 'FeatureCollection' || basemap.features)) {
      L.geoJSON(basemap, {
        style: { color: 'rgba(185,167,121,0.42)', weight: 1.1, fillColor: 'rgba(2,68,58,0.42)', fillOpacity: 0.72 },
      }).addTo(map);
    }

    const withGeo = spots.filter((s) => s[1] && s[2] && spotCount(s, cat) > 0).slice(0, 300);
    const maxVal = Math.max(1, ...withGeo.map((s) => spotCount(s, cat)));
    const group = L.layerGroup().addTo(map);

    withGeo.forEach((s) => {
      const val = spotCount(s, cat);
      const radius = Math.max(4, Math.min(18, 4 + Math.sqrt(val / maxVal) * 14));
      const color = dominantColor(s, cat);
      const marker = L.circleMarker([s[1], s[2]], {
        radius, color: '#ffffff', weight: 1, fillColor: color, fillOpacity: 0.84,
      }).addTo(group);

      const safe = (v) => String(v || '').replace(/[<>&"]/g, '');
      marker.bindPopup(`
        <div style="direction:rtl;text-align:right;min-width:170px;font-size:12px;line-height:1.6;">
          <strong style="display:block;font-size:13px;margin-bottom:3px;">${safe(s[0])}</strong>
          <div style="opacity:.75;margin-bottom:6px;">${safe(s[3])} · ${safe(s[4])}</div>
          حوادث سير: <b>${fmt(s[5])}</b><br/>
          غرق: <b>${fmt(s[6])}</b><br/>
          حرائق محاصيل: <b>${fmt(s[7])}</b><br/>
          وسم أماكن خطرة: <b>${fmt(s[8])}</b><br/>
          احترازي: <b>${fmt(s[9])}</b><br/>
          المصابون / الشهداء: <b>${fmt(s[10])} / ${fmt(s[11])}</b>
        </div>
      `);
    });

    if (withGeo.length > 0) {
      map.fitBounds(L.latLngBounds(withGeo.map((s) => [s[1], s[2]])), { padding: [26, 26], maxZoom: 10 });
    }

    return () => { map.remove(); mapRef.current = null; };
  }, [spots, cat, basemap]);

  return <div className="ins__map" ref={ref} />;
}

export default function RiskAtlasPage({ basemap }) {
  const [state, setState] = useState({ status: 'loading' });
  const [cat, setCat] = useState('all');
  const [gov, setGov] = useState('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(40);

  useEffect(() => {
    let cancelled = false;
    getData('risk-atlas')
      .then((data) => { if (!cancelled) setState({ status: 'ready', data }); })
      .catch(() => { if (!cancelled) setState({ status: 'error' }); });
    return () => { cancelled = true; };
  }, []);

  const govOptions = useMemo(() => {
    if (state.status !== 'ready') return [];
    return [...new Set((state.data.byGov || []).map((g) => g.gov))].sort((a, b) => a.localeCompare(b, 'ar'));
  }, [state]);

  const filteredSpots = useMemo(() => {
    if (state.status !== 'ready') return [];
    const q = search.trim().toLowerCase();
    return (state.data.spots || [])
      .filter((s) => {
        if (gov && s[3] !== gov) return false;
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

      <div className="ins__card">
        <div className="ins__card-head">
          <h2>خريطة النقاط الخطرة المتكررة</h2>
          <span>أعلى {Math.min(300, filteredSpots.length)} موقعاً جغرافياً</span>
        </div>
        <div className="ins__legend">
          {CATS.filter((c) => c.key !== 'all').map((c) => (
            <span key={c.key}><i className="ins__dot" style={{ background: c.color }} /> {c.label}</span>
          ))}
        </div>
        <RiskMap spots={filteredSpots} cat={cat} basemap={basemap} />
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
