import { useEffect, useMemo, useState } from 'react';
import { getData } from '../data/api';
import Figure from './Figure';
import BarChart from './BarChart';
import Icon from './Icon';
import '../styles/insights.css';

/*
  قسم «مقارنة المحافظات والأداء الوطني» (#/benchmarks):
  لوحة قيادية جاهزة للاجتماعات الوزارية للمقارنة بين المحافظات والمديريات
  عام مقابل عام (YoY) وشهر مقابل شهر (MoM) مع مؤشرات الأنقاض.
*/

const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const AR_MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];

function monthLabel(ym) {
  const [y, m] = String(ym || '').split('-');
  const i = Number(m) - 1;
  return i >= 0 && i <= 11 ? `${AR_MONTHS[i]} ${y}` : ym;
}

function deltaBadge(cur, prev) {
  if (!prev && !cur) return { text: '—', cls: 'flat', pct: 0 };
  if (!prev && cur > 0) return { text: 'جديد ↑', cls: 'up', pct: 100 };
  const pct = Math.round(((cur - prev) / prev) * 100);
  if (pct > 2) return { text: `+${pct}% ↑`, cls: 'up', pct };
  if (pct < -2) return { text: `${pct}% ↓`, cls: 'down', pct };
  return { text: `${pct}%`, cls: 'flat', pct };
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

export default function BenchmarksPage() {
  const [state, setState] = useState({ status: 'loading' });
  const [level, setLevel] = useState('gov');
  const [compareMode, setCompareMode] = useState('mom');
  const [govFilter, setGovFilter] = useState('');
  const [sortBy, setSortBy] = useState('cur');
  const [idxA, setIdxA] = useState(null);
  const [idxB, setIdxB] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getData('benchmarks')
      .then((data) => { if (!cancelled) setState({ status: 'ready', data }); })
      .catch(() => { if (!cancelled) setState({ status: 'error' }); });
    return () => { cancelled = true; };
  }, []);

  const periods = useMemo(() => {
    if (state.status !== 'ready') return [];
    return compareMode === 'yoy' ? (state.data.years || []) : (state.data.months || []);
  }, [state, compareMode]);

  const effB = idxB != null && idxB < periods.length ? idxB : Math.max(0, periods.length - 1);
  const effA = idxA != null && idxA < periods.length ? idxA : Math.max(0, effB - 1);

  const rows = useMemo(() => {
    if (state.status !== 'ready') return [];
    const base = level === 'gov'
      ? (state.data.govs || [])
      : (state.data.dirs || []).filter((d) => !govFilter || d.gov === govFilter);

    const seriesKey = compareMode === 'yoy' ? 'byYear' : 'byMonth';
    const mapped = base.map((item) => {
      const cur = item[seriesKey]?.[effB] || 0;
      const prev = item[seriesKey]?.[effA] || 0;
      const delta = deltaBadge(cur, prev);
      const rubEst = item.rubbleEstimated || 0;
      const rubTr = item.rubbleTransferred || 0;
      const rubPct = rubEst > 0 ? Math.min(100, Math.round((rubTr / rubEst) * 100)) : 0;
      return { ...item, cur, prev, delta, rubEst, rubTr, rubPct };
    });

    mapped.sort((a, b) => {
      if (sortBy === 'delta') return b.delta.pct - a.delta.pct;
      if (sortBy === 'etaFast') return (a.avgEta ?? 999) - (b.avgEta ?? 999);
      if (sortBy === 'etaSlow') return (b.avgEta ?? -1) - (a.avgEta ?? -1);
      if (sortBy === 'casualties') return (b.injured + b.killed) - (a.injured + a.killed);
      if (sortBy === 'rubble') return b.rubTr - a.rubTr;
      return b.cur - a.cur;
    });
    return mapped;
  }, [state, level, govFilter, compareMode, effA, effB, sortBy]);

  const kpis = useMemo(() => {
    let curTotal = 0; let prevTotal = 0;
    let etaSum = 0; let etaCnt = 0;
    let injured = 0; let killed = 0;
    let rubEst = 0; let rubTr = 0;
    for (const r of rows) {
      curTotal += r.cur;
      prevTotal += r.prev;
      if (r.avgEta != null && r.etaCnt > 0) { etaSum += r.avgEta * r.etaCnt; etaCnt += r.etaCnt; }
      injured += r.injured || 0;
      killed += r.killed || 0;
      rubEst += r.rubEst || 0;
      rubTr += r.rubTr || 0;
    }
    return {
      curTotal,
      prevTotal,
      delta: deltaBadge(curTotal, prevTotal),
      avgEta: etaCnt ? (etaSum / etaCnt).toFixed(1) : null,
      injured,
      killed,
      rubEst,
      rubTr,
      rubPct: rubEst > 0 ? Math.min(100, Math.round((rubTr / rubEst) * 100)) : 0,
    };
  }, [rows]);

  if (state.status === 'loading') return <div className="pending"><p>جارٍ تحميل مؤشرات الأداء الوطني…</p></div>;
  if (state.status === 'error') {
    return (
      <div className="pending">
        <h3>تعذّر تحميل مؤشرات الأداء الوطني</h3>
        <p>تأكد من توليد ملف benchmarks.json عبر سكربت البناء ثم حاول مجدداً.</p>
      </div>
    );
  }

  const labelOf = (p) => (compareMode === 'yoy' ? p : monthLabel(p));
  const govNames = (state.data.govs || []).map((g) => g.name).sort((a, b) => a.localeCompare(b, 'ar'));
  const volumeBars = rows.slice(0, 12).map((r) => ({ label: r.name, value: r.cur }));
  const etaBars = [...rows].filter((r) => r.avgEta != null).sort((a, b) => a.avgEta - b.avgEta).slice(0, 12).map((r) => ({ label: r.name, value: r.avgEta }));
  const rubbleBars = [...rows].filter((r) => r.rubTr > 0).sort((a, b) => b.rubTr - a.rubTr).slice(0, 10).map((r) => ({ label: r.name, value: r.rubTr }));

  return (
    <div className="ins">
      <div className="ins__print-head">
        <strong>تقرير مقارنة المحافظات والأداء الوطني</strong>
        <span>{labelOf(periods[effB])} مقابل {labelOf(periods[effA])}</span>
      </div>

      <div className="ins__toolbar">
        <div className="ins__tabs" role="tablist" aria-label="مستوى المقارنة">
          <button
            type="button"
            role="tab"
            aria-selected={level === 'gov'}
            className={`ins__tab${level === 'gov' ? ' is-on' : ''}`}
            onClick={() => setLevel('gov')}
          >
            المحافظات
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={level === 'dir'}
            className={`ins__tab${level === 'dir' ? ' is-on' : ''}`}
            onClick={() => setLevel('dir')}
          >
            المديريات
          </button>
        </div>

        <div className="ins__tabs" role="tablist" aria-label="نمط المقارنة الزمنية">
          <button
            type="button"
            role="tab"
            aria-selected={compareMode === 'mom'}
            className={`ins__tab${compareMode === 'mom' ? ' is-on' : ''}`}
            onClick={() => { setCompareMode('mom'); setIdxA(null); setIdxB(null); }}
          >
            شهر مقابل شهر
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={compareMode === 'yoy'}
            className={`ins__tab${compareMode === 'yoy' ? ' is-on' : ''}`}
            onClick={() => { setCompareMode('yoy'); setIdxA(null); setIdxB(null); }}
          >
            عام مقابل عام
          </button>
        </div>

        <button type="button" className="print-btn" onClick={triggerPrint}>
          <Icon name="print" />
          <span>طباعة ملخص الاجتماع (PDF)</span>
        </button>
      </div>

      <div className="ins__filters">
        <div className="ins__field">
          <label htmlFor="bm-b">الفترة الحالية</label>
          <select id="bm-b" className="ins__select" value={effB} onChange={(e) => setIdxB(Number(e.target.value))}>
            {periods.map((p, i) => <option key={p} value={i}>{labelOf(p)}</option>)}
          </select>
        </div>
        <div className="ins__field">
          <label htmlFor="bm-a">مقارنة مع</label>
          <select id="bm-a" className="ins__select" value={effA} onChange={(e) => setIdxA(Number(e.target.value))}>
            {periods.map((p, i) => <option key={p} value={i}>{labelOf(p)}</option>)}
          </select>
        </div>
        {level === 'dir' && (
          <div className="ins__field">
            <label htmlFor="bm-gov">المحافظة</label>
            <select id="bm-gov" className="ins__select" value={govFilter} onChange={(e) => setGovFilter(e.target.value)}>
              <option value="">كل المحافظات</option>
              {govNames.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
        )}
        <div className="ins__field">
          <label htmlFor="bm-sort">ترتيب حسب</label>
          <select id="bm-sort" className="ins__select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="cur">الأكثر عمليات (الفترة الحالية)</option>
            <option value="delta">أعلى نمو %</option>
            <option value="etaFast">الأسرع استجابة</option>
            <option value="etaSlow">الأبطأ استجابة</option>
            <option value="casualties">الأكثر مصابين/شهداء</option>
            {level === 'gov' && <option value="rubble">الأكثر أنقاضاً مرحّلة</option>}
          </select>
        </div>
      </div>

      <div className="ins__kpis">
        <div className="ins__kpi">
          <span className="ins__kpi-label">عمليات {labelOf(periods[effB])}</span>
          <strong className="ins__kpi-value"><Figure value={kpis.curTotal} /></strong>
          <span className="ins__kpi-sub">
            مقابل {fmt(kpis.prevTotal)} ({kpis.delta.text})
          </span>
        </div>
        <div className="ins__kpi">
          <span className="ins__kpi-label">متوسط زمن الوصول الوطني</span>
          <strong className="ins__kpi-value" dir="ltr">{kpis.avgEta != null ? `${kpis.avgEta} د` : '—'}</strong>
          <span className="ins__kpi-sub">لكل {level === 'gov' ? 'المحافظات' : 'المديريات'} الظاهرة</span>
        </div>
        <div className="ins__kpi">
          <span className="ins__kpi-label">إجمالي المصابين / الشهداء</span>
          <strong className="ins__kpi-value" dir="ltr">{fmt(kpis.injured)} / {fmt(kpis.killed)}</strong>
          <span className="ins__kpi-sub">إجمالي الفترة المسجّلة</span>
        </div>
        {level === 'gov' && (
          <>
            <div className="ins__kpi">
              <span className="ins__kpi-label">الأنقاض المقدّرة</span>
              <strong className="ins__kpi-value" dir="ltr">{fmt(kpis.rubEst)} م³</strong>
              <span className="ins__kpi-sub">من مسوحات التقييم</span>
            </div>
            <div className="ins__kpi">
              <span className="ins__kpi-label">الأنقاض المرحّلة</span>
              <strong className="ins__kpi-value" dir="ltr">{fmt(kpis.rubTr)} م³</strong>
              <span className="ins__kpi-sub">نسبة الترحيل من المقدّر: {kpis.rubPct}%</span>
            </div>
          </>
        )}
      </div>

      <div className={`ins__grid${level === 'gov' && rubbleBars.length > 0 ? ' ins__grid--3' : ''}`}>
        <div className="ins__card">
          <div className="ins__card-head">
            <h3>كثافة العمليات ({labelOf(periods[effB])})</h3>
          </div>
          {volumeBars.length > 0 ? <BarChart data={volumeBars} tone="forest" max={12} /> : <p className="donut__empty">لا توجد بيانات.</p>}
        </div>

        <div className="ins__card">
          <div className="ins__card-head">
            <h3>متوسط زمن الوصول (دقيقة)</h3>
            <span>الأقصر = أسرع</span>
          </div>
          {etaBars.length > 0 ? <BarChart data={etaBars} tone="gold" max={12} /> : <p className="donut__empty">لا توجد بيانات.</p>}
        </div>

        {level === 'gov' && rubbleBars.length > 0 && (
          <div className="ins__card">
            <div className="ins__card-head">
              <h3>الأنقاض المرحّلة (م³)</h3>
            </div>
            <BarChart data={rubbleBars} tone="forest" max={10} />
          </div>
        )}
      </div>

      <div className="ins__card">
        <div className="ins__card-head">
          <h2>المصفوفة التنفيذية ({level === 'gov' ? 'المحافظات' : 'المديريات'})</h2>
          <span>{fmt(rows.length)} صفاً</span>
        </div>
        <div className="ins__table-wrap">
          <table className="ins__table">
            <thead>
              <tr>
                <th>{level === 'gov' ? 'المحافظة' : 'المديرية'}</th>
                {level === 'dir' && <th>المحافظة</th>}
                <th>{labelOf(periods[effB])}</th>
                <th>{labelOf(periods[effA])}</th>
                <th>التغيّر</th>
                <th>زمن الوصول</th>
                <th>الإصابات / الشهداء</th>
                {level === 'gov' && <th>أنقاض مقدّرة (م³)</th>}
                {level === 'gov' && <th>أنقاض مرحّلة (م³)</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={level === 'gov' ? r.name : `${r.gov}-${r.name}`}>
                  <td><strong>{r.name}</strong></td>
                  {level === 'dir' && <td>{r.gov}</td>}
                  <td dir="ltr"><strong>{fmt(r.cur)}</strong></td>
                  <td dir="ltr">{fmt(r.prev)}</td>
                  <td>
                    <span className={`ins__delta ins__delta--${r.delta.cls}`} dir="ltr">{r.delta.text}</span>
                  </td>
                  <td dir="ltr">{r.avgEta != null ? `${r.avgEta} د` : '—'}</td>
                  <td dir="ltr">{fmt(r.injured)} / {fmt(r.killed)}</td>
                  {level === 'gov' && <td dir="ltr">{r.rubEst > 0 ? fmt(r.rubEst) : '—'}</td>}
                  {level === 'gov' && (
                    <td dir="ltr">
                      {r.rubTr > 0 ? (
                        <>
                          {fmt(r.rubTr)}
                          {r.rubEst > 0 && (
                            <div className="ins__progress" title={`${r.rubPct}%`}>
                              <i style={{ width: `${r.rubPct}%` }} />
                            </div>
                          )}
                        </>
                      ) : '—'}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
