import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getData } from '../data/api';
import Figure from './Figure';
import BarChart from './BarChart';
import Donut from './Donut';
import Icon from './Icon';
import CenterCompare from './CenterCompare';
import CenterFleetPanel from './CenterFleetPanel';
import '../styles/centers.css';

function triggerPrint() {
  document.documentElement.dataset.printing = '1';
  window.dispatchEvent(new Event('beforeprint'));
  const cleanup = () => {
    delete document.documentElement.dataset.printing;
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => window.print());
  });
}

/*
  قسم «المراكز والجاهزية»:
  ملف تشغيلي لكل مركز مبني تلقائياً من سجلات العمليات المعتمدة:
  حجم العمليات، زمن الوصول، المدة، الكادر، المؤازرة، استهلاك الإطفاء، والقرى المخدومة.
*/

const fmt = (n) => Number(n || 0).toLocaleString('en-US');

const STATUS_META = {
  high: { label: 'جاهزية عالية', color: '#4f9489' },
  medium: { label: 'ضغط متوسط', color: '#c4ae7c' },
  watch: { label: 'يحتاج متابعة', color: '#c25562' },
};

const AR_SHORT_MONTHS = ['ك2', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'ت1', 'ت2', 'ك1'];

function shortMonth(ym) {
  const [y, m] = String(ym || '').split('-');
  const idx = Number(m) - 1;
  if (idx < 0 || idx > 11) return ym;
  return `${AR_SHORT_MONTHS[idx]} ${String(y).slice(2)}`;
}

function daysBetween(aIso, bIso) {
  if (!aIso || !bIso) return 999;
  const a = new Date(`${aIso}T00:00:00Z`).getTime();
  const b = new Date(`${bIso}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.max(0, Math.round((b - a) / 86400000));
}

function evalStatus(c, maxDate) {
  const idleDays = daysBetween(c.lastDate, maxDate);
  if (idleDays > 60) return 'watch';
  if (c.avgEta != null && c.avgEta > 25) return 'watch';
  if (idleDays > 30) return 'medium';
  if (c.avgEta != null && c.avgEta > 15) return 'medium';
  return 'high';
}

function formatDuration(mins) {
  if (!mins) return '—';
  if (mins < 60) return `${Math.round(mins)} د`;
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return m ? `${h} س ${m} د` : `${h} س`;
}

function trendInfo(lastM, prevM) {
  if (!prevM && !lastM) return { text: '—', cls: 'flat' };
  if (!prevM && lastM > 0) return { text: 'جديد ↑', cls: 'up' };
  const pct = Math.round(((lastM - prevM) / prevM) * 100);
  if (pct > 5) return { text: `+${pct}% ↑`, cls: 'up' };
  if (pct < -5) return { text: `${pct}% ↓`, cls: 'down' };
  return { text: 'مستقر', cls: 'flat' };
}

function ReadinessBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.medium;
  return (
    <span className={`readiness-badge readiness-badge--${status}`}>
      {meta.label}
    </span>
  );
}

/* ===== خريطة المراكز (Leaflet) ===== */
function CentersMap({ centers, basemap, onOpen, single = false }) {
  const boxRef = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const withGeo = centers.filter((c) => c.lat && c.lon);
    const map = L.map(el, {
      zoomControl: true,
      attributionControl: false,
      scrollWheelZoom: !single,
    }).setView([35.0, 38.6], 7);
    mapRef.current = map;

    if (basemap && (basemap.type === 'FeatureCollection' || basemap.features)) {
      L.geoJSON(basemap, {
        style: {
          color: 'rgba(185,167,121,0.45)',
          weight: 1.2,
          fillColor: 'rgba(2,68,58,0.45)',
          fillOpacity: 0.75,
        },
      }).addTo(map);
    }

    const maxTotal = Math.max(1, ...withGeo.map((c) => c.displayTotal ?? c.total));
    const layer = L.layerGroup().addTo(map);

    withGeo.forEach((c) => {
      const meta = STATUS_META[c.status] || STATUS_META.medium;
      const shownCount = c.displayTotal ?? c.total;
      const radius = single ? 10 : Math.max(5, Math.min(18, 5 + Math.sqrt(shownCount / maxTotal) * 14));
      const marker = L.circleMarker([c.lat, c.lon], {
        radius,
        color: '#ffffff',
        weight: single ? 2 : 1.1,
        fillColor: meta.color,
        fillOpacity: 0.88,
      }).addTo(layer);

      const safeName = String(c.name).replace(/[<>&"]/g, '');
      const safeDir = String(c.dir).replace(/[<>&"]/g, '');
      const popup = document.createElement('div');
      popup.style.cssText = 'direction:rtl;text-align:right;font-family:inherit;min-width:170px;';
      popup.innerHTML = `
        <strong style="display:block;margin-bottom:4px;font-size:13px;">${safeName}</strong>
        <div style="font-size:12px;opacity:.8;margin-bottom:6px;">${safeDir}</div>
        <div style="font-size:12px;line-height:1.6;">
          العمليات: <b>${fmt(shownCount)}</b><br/>
          متوسط الوصول: <b>${c.avgEta != null ? `${c.avgEta} د` : '—'}</b><br/>
          الحالة: <b>${meta.label}</b>
        </div>
      `;
      if (!single && onOpen) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'فتح ملف المركز';
        btn.style.cssText = 'margin-top:8px;padding:4px 10px;border-radius:6px;border:1px solid #4f9489;background:#02443a;color:#fff;cursor:pointer;font-size:12px;width:100%;';
        btn.onclick = () => onOpen(c.name);
        popup.appendChild(btn);
      }
      marker.bindPopup(popup);
    });

    if (single && withGeo.length === 1) {
      map.setView([withGeo[0].lat, withGeo[0].lon], 10);
    } else if (withGeo.length > 0) {
      const bounds = L.latLngBounds(withGeo.map((c) => [c.lat, c.lon]));
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 10 });
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [centers, basemap, onOpen, single]);

  return (
    <div className={single ? 'centers__map-mini' : 'centers__map-box'} ref={boxRef} />
  );
}

const PERIOD_OPTIONS = [
  { key: 'all', label: 'كل الفترة', months: 0 },
  { key: '1', label: 'آخر شهر', months: 1 },
  { key: '3', label: 'آخر 3 أشهر', months: 3 },
  { key: '6', label: 'آخر 6 أشهر', months: 6 },
  { key: '12', label: 'آخر 12 شهراً', months: 12 },
];

function countInPeriod(monthly, periodKey) {
  const arr = monthly || [];
  if (!arr.length) return 0;
  const opt = PERIOD_OPTIONS.find((p) => p.key === periodKey);
  const slice = opt && opt.months > 0 ? arr.slice(-opt.months) : arr;
  return slice.reduce((s, v) => s + (v || 0), 0);
}

/* ===== صفحة ملف مركز واحد ===== */
function CenterProfile({ center, types, months, basemap, onBack, initialOp = '', initialPeriod = 'all', canEdit = false }) {
  const [subTab, setSubTab] = useState('summary');
  const [period, setPeriod] = useState(initialPeriod);
  const [opFilter, setOpFilter] = useState(initialOp);
  const [townQuery, setTownQuery] = useState('');

  const opBreakdown = useMemo(() => (
    types
      .map((label, i) => ({ key: label, label, value: center.byType?.[i] || 0 }))
      .filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value)
  ), [center, types]);

  const townData = useMemo(() => {
    const q = townQuery.trim().toLowerCase();
    return (center.towns || [])
      .filter(([label]) => !q || String(label).toLowerCase().includes(q))
      .map(([label, value]) => ({ label, value }));
  }, [center, townQuery]);

  const periodMonthsCount = useMemo(() => {
    const opt = PERIOD_OPTIONS.find((p) => p.key === period);
    return opt && opt.months > 0 ? opt.months : Math.min(12, months.length);
  }, [period, months.length]);

  const recentMonths = useMemo(() => {
    const start = Math.max(0, months.length - periodMonthsCount);
    return months.slice(start).map((ym, idx) => ({
      ym,
      label: shortMonth(ym),
      value: center.monthly?.[start + idx] || 0,
    }));
  }, [months, center, periodMonthsCount]);

  const shownOpsTotal = useMemo(() => {
    if (opFilter) {
      const idx = types.indexOf(opFilter);
      return idx >= 0 ? (center.byType?.[idx] || 0) : 0;
    }
    return countInPeriod(center.monthly, period);
  }, [center, types, opFilter, period]);

  const peakMonth = Math.max(1, ...recentMonths.map((m) => m.value));
  const trend = trendInfo(center.lastMonth, center.prevMonth);
  const totalCylinders = (center.cyl4 || 0) + (center.cyl6 || 0) + (center.cyl12 || 0);
  const hasProfileFilters = period !== 'all' || Boolean(opFilter) || Boolean(townQuery.trim());
  const periodLabel = PERIOD_OPTIONS.find((p) => p.key === period)?.label || 'كل الفترة';

  const printDate = new Date().toLocaleDateString('ar-SY', { dateStyle: 'medium' });

  return (
    <div className="centers">
      <div className="centers__print-head">
        <strong>بطاقة تقييم مركز — {center.name}</strong>
        <span>{center.dir} · محافظة {center.gov} · {periodLabel}{opFilter ? ` · ${opFilter}` : ''} · {printDate}</span>
      </div>

      <div className="center-profile__head">
        <div className="center-profile__title">
          <h2>{center.name}</h2>
          <div className="center-profile__meta">
            <ReadinessBadge status={center.status} />
            <span>{center.dir}</span>
            <span>·</span>
            <span>محافظة {center.gov}</span>
            {center.lastDate && (
              <>
                <span>·</span>
                <span dir="ltr">آخر عملية: {center.lastDate}</span>
              </>
            )}
          </div>
        </div>
        <div className="center-profile__actions">
          <button type="button" className="print-btn" onClick={triggerPrint}>
            <Icon name="print" />
            <span>طباعة بطاقة المركز (PDF)</span>
          </button>
          <button type="button" className="center-profile__back" onClick={onBack}>
            ← العودة إلى كل المراكز
          </button>
        </div>
      </div>

      <div className="centers__toolbar">
        <div className="centers__tabs" role="tablist" aria-label="أقسام ملف المركز">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'summary'}
            className={`centers__tab${subTab === 'summary' ? ' is-on' : ''}`}
            onClick={() => setSubTab('summary')}
          >
            ملخص الأداء والعمليات
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'fleet'}
            className={`centers__tab${subTab === 'fleet' ? ' is-on' : ''}`}
            onClick={() => setSubTab('fleet')}
          >
            حالة الآليات والجاهزية الفعلية
          </button>
        </div>
      </div>

      {subTab === 'fleet' ? (
        <CenterFleetPanel centerName={center.name} canEdit={canEdit} />
      ) : (
        <>

      <div className="centers__profile-filters">
        <div className="centers__field">
          <label htmlFor="cp-period">الفترة الزمنية</label>
          <select
            id="cp-period"
            className="centers__select"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            {PERIOD_OPTIONS.map((p) => (
              <option key={p.key} value={p.key}>{p.label}</option>
            ))}
          </select>
        </div>
        <div className="centers__field">
          <label htmlFor="cp-op">نوع العملية</label>
          <select
            id="cp-op"
            className="centers__select"
            value={opFilter}
            onChange={(e) => setOpFilter(e.target.value)}
          >
            <option value="">كل الأنواع</option>
            {opBreakdown.map((o) => (
              <option key={o.key} value={o.key}>{o.label} ({fmt(o.value)})</option>
            ))}
          </select>
        </div>
        <div className="centers__field">
          <label htmlFor="cp-town">بحث في المناطق المخدومة</label>
          <input
            id="cp-town"
            type="search"
            className="centers__input"
            placeholder="اسم مدينة أو قرية…"
            value={townQuery}
            onChange={(e) => setTownQuery(e.target.value)}
          />
        </div>
        {hasProfileFilters && (
          <button
            type="button"
            className="centers__reset"
            onClick={() => { setPeriod('all'); setOpFilter(''); setTownQuery(''); }}
          >
            إعادة تعيين
          </button>
        )}
      </div>

      <div className="centers__kpis">
        <div className="centers__kpi">
          <span className="centers__kpi-label">
            {opFilter ? `عمليات: ${opFilter}` : `إجمالي العمليات (${periodLabel})`}
          </span>
          <strong className="centers__kpi-value"><Figure value={shownOpsTotal} /></strong>
          <span className="centers__kpi-sub">
            {opFilter ? `من أصل ${fmt(center.total)} عملية` : `آخر شهر: ${fmt(center.lastMonth)} (${trend.text})`}
          </span>
        </div>
        <div className="centers__kpi">
          <span className="centers__kpi-label">متوسط زمن الوصول</span>
          <strong className="centers__kpi-value" dir="ltr">
            {center.avgEta != null ? `${center.avgEta} د` : '—'}
          </strong>
          <span className="centers__kpi-sub">من {fmt(center.etaCnt)} بلاغاً محدداً</span>
        </div>
        <div className="centers__kpi">
          <span className="centers__kpi-label">متوسط زمن المهمة</span>
          <strong className="centers__kpi-value">{formatDuration(center.avgDur)}</strong>
          <span className="centers__kpi-sub">مدة التنفيذ والاستجابة</span>
        </div>
        <div className="centers__kpi">
          <span className="centers__kpi-label">متوسط الكادر المشارك</span>
          <strong className="centers__kpi-value" dir="ltr">
            {center.avgStaff != null ? center.avgStaff : '—'}
          </strong>
          <span className="centers__kpi-sub">أقصى مشاركة: {fmt(center.maxStaff)}</span>
        </div>
        {(center.assistGiven > 0 || center.assistReceived > 0) && (
          <div className="centers__kpi">
            <span className="centers__kpi-label">المؤازرة</span>
            <strong className="centers__kpi-value" dir="ltr">
              {fmt(center.assistGiven)} / {fmt(center.assistReceived)}
            </strong>
            <span className="centers__kpi-sub">ساند / استعان</span>
          </div>
        )}
        <div className="centers__kpi">
          <span className="centers__kpi-label">المصابون والشهداء</span>
          <strong className="centers__kpi-value" dir="ltr">
            {fmt(center.injured)} / {fmt(center.killed)}
          </strong>
          <span className="centers__kpi-sub">ضمن عمليات المركز</span>
        </div>
      </div>

      <div className="centers__grid">
        <div className="centers__card">
          <div className="centers__card-head">
            <h3>توزيع العمليات حسب النوع</h3>
            <span>{opFilter ? `محدد: ${opFilter}` : 'اضغط للفلترة'}</span>
          </div>
          {opBreakdown.length > 0
            ? (
              <BarChart
                data={opBreakdown}
                tone="forest"
                showShare
                selected={opFilter || null}
                highlighting={Boolean(opFilter)}
                onSelect={(k) => setOpFilter((prev) => (prev === k ? '' : (k || '')))}
              />
            )
            : <p className="donut__empty">لا توجد بيانات.</p>}
        </div>

        <div className="centers__card">
          <div className="centers__card-head">
            <h3>النشاط ({periodLabel})</h3>
            <span>{recentMonths.length} شهراً</span>
          </div>
          <div className="centers__monthly">
            {recentMonths.map((m) => (
              <div className="centers__mbar" key={m.ym} title={`${m.label}: ${fmt(m.value)} عملية`}>
                <div
                  className="centers__mbar-fill"
                  style={{ height: `${Math.max(2, (m.value / peakMonth) * 100)}%` }}
                />
                <span className="centers__mbar-lbl">{m.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="centers__grid">
        <div className="centers__card">
          <div className="centers__card-head">
            <h3>أكثر المناطق المخدومة</h3>
            <span>{townQuery.trim() ? `نتائج: ${townData.length}` : `أعلى ${townData.length} تجمعات`}</span>
          </div>
          {townData.length > 0
            ? <BarChart data={townData} tone="gold" max={8} />
            : <p className="donut__empty">لا توجد مناطق مطابقة للبحث.</p>}
        </div>

        <div className="centers__card">
          <div className="centers__card-head">
            <h3>المستهلكات والتجهيزات المستخدمة</h3>
            <span>من تقارير الإطفاء</span>
          </div>
          <div className="centers__supplies">
            <div className="centers__supply">
              <span>إجمالي الاسطوانات</span>
              <strong dir="ltr">{fmt(totalCylinders)}</strong>
            </div>
            <div className="centers__supply">
              <span>اسطوانات 4 كغ</span>
              <strong dir="ltr">{fmt(center.cyl4)}</strong>
            </div>
            <div className="centers__supply">
              <span>اسطوانات 6 كغ</span>
              <strong dir="ltr">{fmt(center.cyl6)}</strong>
            </div>
            <div className="centers__supply">
              <span>اسطوانات 12 كغ</span>
              <strong dir="ltr">{fmt(center.cyl12)}</strong>
            </div>
            <div className="centers__supply">
              <span>كمية الفوم</span>
              <strong dir="ltr">{fmt(center.foam)}</strong>
            </div>
          </div>
          {center.lat && center.lon && (
            <CentersMap centers={[center]} basemap={basemap} single />
          )}
        </div>
      </div>
        </>
      )}
    </div>
  );
}

/* ===== الصفحة الرئيسية لقسم المراكز والجاهزية ===== */
export default function CentersPage({ basemap, canEdit = false }) {
  const [state, setState] = useState({ status: 'loading' });
  const [tab, setTab] = useState('overview');
  const [selectedName, setSelectedName] = useState(null);
  const [search, setSearch] = useState('');
  const [gov, setGov] = useState('');
  const [dir, setDir] = useState('');
  const [opType, setOpType] = useState('');
  const [period, setPeriod] = useState('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('total');
  const [limit, setLimit] = useState(40);

  useEffect(() => {
    let cancelled = false;
    getData('centers')
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', data });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' });
      });
    return () => { cancelled = true; };
  }, []);

  const types = useMemo(() => (state.status === 'ready' ? (state.data.types || []) : []), [state]);

  const enriched = useMemo(() => {
    if (state.status !== 'ready') return { list: [], maxDate: '' };
    const raw = state.data.centers || [];
    let maxDate = '';
    for (const c of raw) {
      if (c.lastDate && c.lastDate > maxDate) maxDate = c.lastDate;
    }
    const opIdx = opType ? types.indexOf(opType) : -1;
    return {
      maxDate,
      list: raw.map((c) => {
        const displayTotal = opIdx >= 0 ? (c.byType?.[opIdx] || 0) : countInPeriod(c.monthly, period);
        return {
          ...c,
          status: evalStatus(c, maxDate),
          displayTotal,
        };
      }),
    };
  }, [state, opType, period, types]);

  const govOptions = useMemo(() => (
    [...new Set(enriched.list.map((c) => c.gov))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ar'))
  ), [enriched.list]);

  const dirOptions = useMemo(() => (
    [...new Set(enriched.list.filter((c) => !gov || c.gov === gov).map((c) => c.dir))]
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'ar'))
  ), [enriched.list, gov]);

  const statusCounts = useMemo(() => {
    let high = 0; let medium = 0; let watch = 0;
    for (const c of enriched.list) {
      if (gov && c.gov !== gov) continue;
      if (dir && c.dir !== dir) continue;
      if (opType && c.displayTotal <= 0) continue;
      if (c.status === 'high') high += 1;
      else if (c.status === 'medium') medium += 1;
      else watch += 1;
    }
    return { all: high + medium + watch, high, medium, watch };
  }, [enriched.list, gov, dir, opType]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out = enriched.list.filter((c) => {
      if (gov && c.gov !== gov) return false;
      if (dir && c.dir !== dir) return false;
      if (statusFilter && c.status !== statusFilter) return false;
      if ((opType || period !== 'all') && c.displayTotal <= 0) return false;
      if (q) {
        const hitName = c.name.toLowerCase().includes(q);
        const hitDir = c.dir.toLowerCase().includes(q);
        const hitGov = c.gov.toLowerCase().includes(q);
        const hitTown = (c.towns || []).some(([t]) => String(t).toLowerCase().includes(q));
        if (!hitName && !hitDir && !hitGov && !hitTown) return false;
      }
      return true;
    });

    const sorted = [...out];
    sorted.sort((a, b) => {
      if (sortBy === 'etaFast') return (a.avgEta ?? 999) - (b.avgEta ?? 999);
      if (sortBy === 'etaSlow') return (b.avgEta ?? -1) - (a.avgEta ?? -1);
      if (sortBy === 'staff') return (b.avgStaff ?? 0) - (a.avgStaff ?? 0);
      if (sortBy === 'lastMonth') return (b.lastMonth ?? 0) - (a.lastMonth ?? 0);
      if (sortBy === 'assist') return (b.assistGiven + b.assistReceived) - (a.assistGiven + a.assistReceived);
      return b.displayTotal - a.displayTotal;
    });
    return sorted;
  }, [enriched.list, gov, dir, statusFilter, opType, period, search, sortBy]);

  const summary = useMemo(() => {
    let totalOps = 0;
    let etaSum = 0; let etaCnt = 0;
    let staffSum = 0; let staffCnt = 0;
    let cylinders = 0;
    let foam = 0;
    let high = 0; let medium = 0; let watch = 0;
    const byGov = new Map();

    for (const c of filtered) {
      totalOps += c.displayTotal;
      if (c.avgEta != null && c.etaCnt > 0) {
        etaSum += c.avgEta * c.etaCnt;
        etaCnt += c.etaCnt;
      }
      if (c.avgStaff != null) {
        staffSum += c.avgStaff;
        staffCnt += 1;
      }
      cylinders += (c.cyl4 || 0) + (c.cyl6 || 0) + (c.cyl12 || 0);
      foam += c.foam || 0;
      if (c.status === 'high') high += 1;
      else if (c.status === 'medium') medium += 1;
      else watch += 1;
      byGov.set(c.gov, (byGov.get(c.gov) || 0) + 1);
    }

    return {
      totalCenters: filtered.length,
      totalOps,
      avgEta: etaCnt ? (etaSum / etaCnt).toFixed(1) : null,
      avgStaff: staffCnt ? (staffSum / staffCnt).toFixed(1) : null,
      cylinders,
      foam,
      high,
      medium,
      watch,
      statusDonut: [
        { key: 'high', label: 'جاهزية عالية', value: high },
        { key: 'medium', label: 'ضغط متوسط', value: medium },
        { key: 'watch', label: 'يحتاج متابعة', value: watch },
      ],
      govBars: [...byGov.entries()]
        .map(([label, value]) => ({ key: label, label, value }))
        .sort((a, b) => b.value - a.value),
      topCenters: [...filtered]
        .sort((a, b) => b.displayTotal - a.displayTotal)
        .slice(0, 10)
        .map((c) => ({ key: c.name, label: c.name, value: c.displayTotal })),
    };
  }, [filtered]);

  if (state.status === 'loading') {
    return <div className="pending"><p>جارٍ تحميل بيانات المراكز…</p></div>;
  }
  if (state.status === 'error') {
    return (
      <div className="pending">
        <h3>تعذّر تحميل بيانات المراكز</h3>
        <p>تأكد من توليد ملف centers.json عبر سكربت البناء ثم حاول مجدداً.</p>
      </div>
    );
  }

  const selectedCenter = selectedName ? enriched.list.find((c) => c.name === selectedName) : null;
  if (selectedCenter) {
    return (
      <CenterProfile
        center={selectedCenter}
        types={types}
        months={state.data.months || []}
        basemap={basemap}
        initialOp={opType}
        initialPeriod={period}
        canEdit={canEdit}
        onBack={() => setSelectedName(null)}
      />
    );
  }

  const hasFilters = Boolean(search || gov || dir || opType || period !== 'all' || statusFilter || sortBy !== 'total');
  const geoCount = filtered.filter((c) => c.lat && c.lon).length;
  const periodLabel = PERIOD_OPTIONS.find((p) => p.key === period)?.label || 'كل الفترة';
  const activeFilterSummary = [
    gov && `محافظة ${gov}`,
    dir && dir,
    opType && opType,
    period !== 'all' && periodLabel,
    statusFilter && STATUS_META[statusFilter]?.label,
  ].filter(Boolean).join(' · ') || 'كل المراكز والفترات';
  const printDate = new Date().toLocaleDateString('ar-SY', { dateStyle: 'medium' });

  return (
    <div className="centers">
      <div className="centers__print-head">
        <strong>تقرير المراكز والجاهزية</strong>
        <span>{activeFilterSummary} · {fmt(filtered.length)} مركزاً · {printDate}</span>
      </div>

      <div className="centers__note">
        <span>
          <strong>مؤشر الجاهزية:</strong> محسوب تلقائياً من سجلات العمليات الفعلية (النشاط خلال آخر 30 يوماً ومتوسط زمن الوصول للموقع)،
          كما يمكنك تحديث <strong>حالة الآليات والجاهزية الفعلية</strong> من داخل ملف كل مركز.
        </span>
      </div>

      <div className="centers__toolbar">
        <div className="centers__tabs" role="tablist" aria-label="عرض المراكز">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'overview'}
            className={`centers__tab${tab === 'overview' ? ' is-on' : ''}`}
            onClick={() => setTab('overview')}
          >
            <span>نظرة عامة وجدول المراكز</span>
            <span className="centers__tab-count" dir="ltr">{fmt(filtered.length)}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'map'}
            className={`centers__tab${tab === 'map' ? ' is-on' : ''}`}
            onClick={() => setTab('map')}
          >
            <span>خريطة المراكز</span>
            <span className="centers__tab-count" dir="ltr">{fmt(geoCount)}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'compare'}
            className={`centers__tab${tab === 'compare' ? ' is-on' : ''}`}
            onClick={() => setTab('compare')}
          >
            <span>مقارنة مركزين / مديريتين</span>
          </button>
        </div>

        <div className="centers__toolbar-actions">
          <button type="button" className="print-btn" onClick={triggerPrint}>
            <Icon name="print" />
            <span>طباعة التقرير (PDF)</span>
          </button>
        </div>
      </div>

      {tab === 'compare' ? (
        <CenterCompare centers={enriched.list} months={state.data.months || []} periodOptions={PERIOD_OPTIONS} />
      ) : (
        <>
        <div className="centers__chips" aria-label="تصفية سريعة حسب الجاهزية">
          <button
            type="button"
            className={`centers__chip${!statusFilter ? ' is-on' : ''}`}
            onClick={() => { setStatusFilter(''); setLimit(40); }}
          >
            <span>الكل</span>
            <span dir="ltr">{fmt(statusCounts.all)}</span>
          </button>
          <button
            type="button"
            className={`centers__chip${statusFilter === 'high' ? ' is-on' : ''}`}
            onClick={() => { setStatusFilter((v) => (v === 'high' ? '' : 'high')); setLimit(40); }}
          >
            <span className="centers__chip-dot centers__chip-dot--high" />
            <span>جاهزية عالية</span>
            <span dir="ltr">{fmt(statusCounts.high)}</span>
          </button>
          <button
            type="button"
            className={`centers__chip${statusFilter === 'medium' ? ' is-on' : ''}`}
            onClick={() => { setStatusFilter((v) => (v === 'medium' ? '' : 'medium')); setLimit(40); }}
          >
            <span className="centers__chip-dot centers__chip-dot--medium" />
            <span>ضغط متوسط</span>
            <span dir="ltr">{fmt(statusCounts.medium)}</span>
          </button>
          <button
            type="button"
            className={`centers__chip${statusFilter === 'watch' ? ' is-on' : ''}`}
            onClick={() => { setStatusFilter((v) => (v === 'watch' ? '' : 'watch')); setLimit(40); }}
          >
            <span className="centers__chip-dot centers__chip-dot--watch" />
            <span>يحتاج متابعة</span>
            <span dir="ltr">{fmt(statusCounts.watch)}</span>
          </button>
        </div>

      <div className="centers__filters">
        <div className="centers__field">
          <label htmlFor="c-search">بحث عن مركز أو بلدة</label>
          <input
            id="c-search"
            type="search"
            className="centers__input"
            placeholder="مثال: النبك، بور سعيد، إدلب…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setLimit(40); }}
          />
        </div>
        <div className="centers__field">
          <label htmlFor="c-gov">المحافظة</label>
          <select
            id="c-gov"
            className="centers__select"
            value={gov}
            onChange={(e) => { setGov(e.target.value); setDir(''); setLimit(40); }}
          >
            <option value="">كل المحافظات</option>
            {govOptions.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        <div className="centers__field">
          <label htmlFor="c-dir">المديرية</label>
          <select
            id="c-dir"
            className="centers__select"
            value={dir}
            onChange={(e) => { setDir(e.target.value); setLimit(40); }}
          >
            <option value="">كل المديريات</option>
            {dirOptions.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div className="centers__field">
          <label htmlFor="c-op">نوع العملية</label>
          <select
            id="c-op"
            className="centers__select"
            value={opType}
            onChange={(e) => { setOpType(e.target.value); setLimit(40); }}
          >
            <option value="">كل الأنواع</option>
            {types.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div className="centers__field">
          <label htmlFor="c-period">الفترة الزمنية</label>
          <select
            id="c-period"
            className="centers__select"
            value={period}
            onChange={(e) => { setPeriod(e.target.value); setLimit(40); }}
            disabled={Boolean(opType)}
            title={opType ? 'أزل فلتر نوع العملية لتغيير الفترة' : undefined}
          >
            {PERIOD_OPTIONS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
        </div>
        <div className="centers__field">
          <label htmlFor="c-sort">ترتيب حسب</label>
          <select
            id="c-sort"
            className="centers__select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="total">الأكثر عمليات</option>
            <option value="lastMonth">الأكثر نشاطاً هذا الشهر</option>
            <option value="etaFast">الأسرع استجابة</option>
            <option value="etaSlow">الأبطأ استجابة</option>
            <option value="staff">الأكبر كادراً</option>
            <option value="assist">الأكثر مؤازرة</option>
          </select>
        </div>
        {hasFilters && (
          <button
            type="button"
            className="centers__reset"
            onClick={() => {
              setSearch(''); setGov(''); setDir(''); setOpType(''); setPeriod('all'); setStatusFilter(''); setSortBy('total'); setLimit(40);
            }}
          >
            إعادة تعيين
          </button>
        )}
      </div>

      <div className="centers__kpis">
        <div className="centers__kpi">
          <span className="centers__kpi-label">عدد المراكز</span>
          <strong className="centers__kpi-value"><Figure value={summary.totalCenters} /></strong>
          <span className="centers__kpi-sub">جاهزية عالية: {fmt(summary.high)}</span>
        </div>
        <div className="centers__kpi">
          <span className="centers__kpi-label">
            {opType ? `عمليات: ${opType}` : `إجمالي العمليات (${periodLabel})`}
          </span>
          <strong className="centers__kpi-value"><Figure value={summary.totalOps} /></strong>
          <span className="centers__kpi-sub">{state.data.period || 'الفترة المتاحة'}</span>
        </div>
        <div className="centers__kpi">
          <span className="centers__kpi-label">متوسط زمن الوصول</span>
          <strong className="centers__kpi-value" dir="ltr">
            {summary.avgEta != null ? `${summary.avgEta} د` : '—'}
          </strong>
          <span className="centers__kpi-sub">تحتاج متابعة: {fmt(summary.watch)}</span>
        </div>
        <div className="centers__kpi">
          <span className="centers__kpi-label">متوسط الكادر / مهمة</span>
          <strong className="centers__kpi-value" dir="ltr">
            {summary.avgStaff != null ? summary.avgStaff : '—'}
          </strong>
          <span className="centers__kpi-sub">حسب المراكز الظاهرة</span>
        </div>
        <div className="centers__kpi">
          <span className="centers__kpi-label">اسطوانات الإطفاء</span>
          <strong className="centers__kpi-value"><Figure value={summary.cylinders} /></strong>
          <span className="centers__kpi-sub">4 / 6 / 12 كغ مستخدمة</span>
        </div>
        <div className="centers__kpi">
          <span className="centers__kpi-label">كمية الفوم المستخدمة</span>
          <strong className="centers__kpi-value"><Figure value={summary.foam} /></strong>
          <span className="centers__kpi-sub">ضمن عمليات الإطفاء</span>
        </div>
      </div>

      {tab === 'map' ? (
        <div className="centers__card">
          <div className="centers__card-head">
            <h2>التوزّع الجغرافي للمراكز</h2>
            <span>انقر على أي مركز لفتح ملفه التفصيلي</span>
          </div>
          <div className="centers__legend">
            <ReadinessBadge status="high" />
            <ReadinessBadge status="medium" />
            <ReadinessBadge status="watch" />
            <span>· حجم الدائرة يتناسب مع عدد العمليات</span>
          </div>
          <CentersMap centers={filtered} basemap={basemap} onOpen={setSelectedName} />
        </div>
      ) : (
        <>
          <div className="centers__grid centers__grid--3">
            <div className="centers__card">
              <div className="centers__card-head">
                <h2>أكثر 10 مراكز تنفيذاً للعمليات</h2>
                <span>انقر لفتح الملف</span>
              </div>
              {summary.topCenters.length > 0
                ? (
                  <BarChart
                    data={summary.topCenters}
                    tone="forest"
                    max={10}
                    onSelect={(k) => { if (k) setSelectedName(k); }}
                  />
                )
                : <p className="donut__empty">لا توجد مراكز مطابقة.</p>}
            </div>

            <div className="centers__card">
              <div className="centers__card-head">
                <h2>توزّع حالات الجاهزية</h2>
                <span>اضغط للفلترة</span>
              </div>
              <Donut
                data={summary.statusDonut}
                tone="forest"
                selected={statusFilter || null}
                highlighting={Boolean(statusFilter)}
                onSelect={(k) => setStatusFilter((prev) => (prev === k ? '' : (k || '')))}
              />
            </div>

            <div className="centers__card">
              <div className="centers__card-head">
                <h2>عدد المراكز حسب المحافظة</h2>
                <span>اضغط للفلترة</span>
              </div>
              <BarChart
                data={summary.govBars}
                tone="gold"
                max={10}
                selected={gov || null}
                highlighting={Boolean(gov)}
                onSelect={(k) => { setGov((prev) => (prev === k ? '' : (k || ''))); setDir(''); }}
              />
            </div>
          </div>

          <div className="centers__card">
            <div className="centers__card-head">
              <h2>دليل المراكز</h2>
              <span>{fmt(filtered.length)} مركزاً</span>
            </div>
            {filtered.length === 0 ? (
              <div className="pending">
                <h3>لا توجد مراكز مطابقة</h3>
                <p>جرّب تعديل كلمات البحث أو إزالة الفلاتر.</p>
              </div>
            ) : (
              <>
                <div className="centers__table-wrap">
                  <table className="centers__table">
                    <thead>
                      <tr>
                        <th>المركز</th>
                        <th>الجاهزية</th>
                        <th>إجمالي العمليات</th>
                        <th>آخر شهر</th>
                        <th>متوسط الوصول</th>
                        <th>متوسط المدة</th>
                        <th>الكادر</th>
                        <th>آخر عملية</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.slice(0, limit).map((c) => {
                        const tr = trendInfo(c.lastMonth, c.prevMonth);
                        return (
                          <tr key={c.name} onClick={() => setSelectedName(c.name)}>
                            <td className="centers__name-cell">
                              <strong>{c.name}</strong>
                              <small>{c.dir} · {c.gov}</small>
                            </td>
                            <td><ReadinessBadge status={c.status} /></td>
                            <td dir="ltr"><strong>{fmt(c.displayTotal)}</strong></td>
                            <td>
                              <span dir="ltr">{fmt(c.lastMonth)}</span>{' '}
                              <span className={`centers__trend centers__trend--${tr.cls}`}>{tr.text}</span>
                            </td>
                            <td dir="ltr">{c.avgEta != null ? `${c.avgEta} د` : '—'}</td>
                            <td>{formatDuration(c.avgDur)}</td>
                            <td dir="ltr">{c.avgStaff != null ? c.avgStaff : '—'}</td>
                            <td dir="ltr">{c.lastDate || '—'}</td>
                            <td>
                              <button
                                type="button"
                                className="centers__open-btn"
                                onClick={(e) => { e.stopPropagation(); setSelectedName(c.name); }}
                              >
                                التفاصيل
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {filtered.length > limit && (
                  <button type="button" className="centers__more" onClick={() => setLimit((n) => n + 60)}>
                    عرض المزيد ({fmt(filtered.length - limit)} متبقٍ)
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}
        </>
      )}
    </div>
  );
}
