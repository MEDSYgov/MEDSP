import { useMemo, useState } from 'react';

/*
  مقارنة مركزين أو مديريتين جنباً إلى جنب (Side-by-Side).
  مبنية فوق نفس البيانات المحمّلة في centers.json دون أي طلبات إضافية.
*/

const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const AR_SHORT_MONTHS = ['ك2', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'ت1', 'ت2', 'ك1'];

function shortMonth(ym) {
  const [y, m] = String(ym || '').split('-');
  const idx = Number(m) - 1;
  if (idx < 0 || idx > 11) return ym;
  return `${AR_SHORT_MONTHS[idx]} ${String(y).slice(2)}`;
}

function formatDuration(mins) {
  if (!mins) return '—';
  if (mins < 60) return `${Math.round(mins)} د`;
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return m ? `${h} س ${m} د` : `${h} س`;
}

function aggregateDirectorate(dirName, centers, monthsLen) {
  const group = centers.filter((c) => c.dir === dirName);
  const monthly = new Array(monthsLen).fill(0);
  let total = 0;
  let etaSum = 0; let etaCnt = 0;
  let durSum = 0; let durCnt = 0;
  let staffSum = 0; let staffCnt = 0;
  let cyl4 = 0; let cyl6 = 0; let cyl12 = 0; let foam = 0;
  let injured = 0; let killed = 0;
  let lastMonth = 0; let prevMonth = 0;
  let high = 0; let medium = 0; let watch = 0;
  const byType = [];

  for (const c of group) {
    total += c.total || 0;
    lastMonth += c.lastMonth || 0;
    prevMonth += c.prevMonth || 0;
    if (c.avgEta != null && c.etaCnt > 0) { etaSum += c.avgEta * c.etaCnt; etaCnt += c.etaCnt; }
    if (c.avgDur != null) { durSum += c.avgDur; durCnt += 1; }
    if (c.avgStaff != null) { staffSum += c.avgStaff; staffCnt += 1; }
    cyl4 += c.cyl4 || 0;
    cyl6 += c.cyl6 || 0;
    cyl12 += c.cyl12 || 0;
    foam += c.foam || 0;
    injured += c.injured || 0;
    killed += c.killed || 0;
    if (c.status === 'high') high += 1;
    else if (c.status === 'medium') medium += 1;
    else watch += 1;
    (c.monthly || []).forEach((v, i) => { if (i < monthsLen) monthly[i] += v || 0; });
    (c.byType || []).forEach((v, i) => { byType[i] = (byType[i] || 0) + (v || 0); });
  }

  return {
    name: dirName,
    sub: `${fmt(group.length)} مركزاً (${high} عالية · ${medium} متوسطة · ${watch} متابعة)`,
    centerCount: group.length,
    total,
    monthly,
    byType,
    lastMonth,
    prevMonth,
    avgEta: etaCnt ? +(etaSum / etaCnt).toFixed(1) : null,
    avgDur: durCnt ? +(durSum / durCnt).toFixed(1) : null,
    avgStaff: staffCnt ? +(staffSum / staffCnt).toFixed(1) : null,
    cyl4, cyl6, cyl12, foam,
    injured, killed,
  };
}

function CompareRow({ label, aVal, bVal, aNum, bNum, lowerBetter = false, format = (v) => v }) {
  const aValid = Number.isFinite(aNum) && aNum > 0;
  const bValid = Number.isFinite(bNum) && bNum > 0;
  const max = Math.max(aValid ? aNum : 0, bValid ? bNum : 0, 1);

  let aWin = false; let bWin = false;
  if (aValid && bValid && aNum !== bNum) {
    if (lowerBetter) {
      aWin = aNum < bNum;
      bWin = bNum < aNum;
    } else {
      aWin = aNum > bNum;
      bWin = bNum > aNum;
    }
  }

  return (
    <div className="cmp-row">
      <div className={`cmp-side cmp-side--a${aWin ? ' is-win' : ''}`}>
        <div className="cmp-side__val" dir="ltr">{aVal ?? format(aNum)}</div>
        <div className="cmp-side__track">
          <div className="cmp-side__fill cmp-side__fill--a" style={{ width: `${aValid ? Math.max(3, (aNum / max) * 100) : 0}%` }} />
        </div>
      </div>
      <div className="cmp-row__label">{label}</div>
      <div className={`cmp-side cmp-side--b${bWin ? ' is-win' : ''}`}>
        <div className="cmp-side__track">
          <div className="cmp-side__fill cmp-side__fill--b" style={{ width: `${bValid ? Math.max(3, (bNum / max) * 100) : 0}%` }} />
        </div>
        <div className="cmp-side__val" dir="ltr">{bVal ?? format(bNum)}</div>
      </div>
    </div>
  );
}

export default function CenterCompare({ centers, months, periodOptions }) {
  const [mode, setMode] = useState('center');
  const [period, setPeriod] = useState('all');

  const centerNames = useMemo(() => (
    [...centers].sort((a, b) => b.total - a.total).map((c) => c.name)
  ), [centers]);

  const dirNames = useMemo(() => (
    [...new Set(centers.map((c) => c.dir))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ar'))
  ), [centers]);

  const [aKey, setAKey] = useState(() => centerNames[0] || '');
  const [bKey, setBKey] = useState(() => centerNames[1] || centerNames[0] || '');

  const switchMode = (next) => {
    setMode(next);
    if (next === 'dir') {
      setAKey(dirNames[0] || '');
      setBKey(dirNames[1] || dirNames[0] || '');
    } else {
      setAKey(centerNames[0] || '');
      setBKey(centerNames[1] || centerNames[0] || '');
    }
  };

  const options = mode === 'dir' ? dirNames : centerNames;
  const effA = options.includes(aKey) ? aKey : (options[0] || '');
  const effB = options.includes(bKey) ? bKey : (options[1] || options[0] || '');

  const itemA = useMemo(() => {
    if (!effA) return null;
    if (mode === 'dir') return aggregateDirectorate(effA, centers, months.length);
    const c = centers.find((x) => x.name === effA);
    return c ? { ...c, sub: `${c.dir} · ${c.gov}` } : null;
  }, [mode, effA, centers, months.length]);

  const itemB = useMemo(() => {
    if (!effB) return null;
    if (mode === 'dir') return aggregateDirectorate(effB, centers, months.length);
    const c = centers.find((x) => x.name === effB);
    return c ? { ...c, sub: `${c.dir} · ${c.gov}` } : null;
  }, [mode, effB, centers, months.length]);

  const periodCount = useMemo(() => {
    const opt = periodOptions.find((p) => p.key === period);
    return opt && opt.months > 0 ? opt.months : months.length;
  }, [period, periodOptions, months.length]);

  const countWindow = (arr) => (arr || []).slice(-periodCount).reduce((s, v) => s + (v || 0), 0);

  if (!itemA || !itemB) {
    return <div className="pending"><p>لا توجد بيانات كافية للمقارنة.</p></div>;
  }

  const totalA = countWindow(itemA.monthly);
  const totalB = countWindow(itemB.monthly);
  const cylA = (itemA.cyl4 || 0) + (itemA.cyl6 || 0) + (itemA.cyl12 || 0);
  const cylB = (itemB.cyl4 || 0) + (itemB.cyl6 || 0) + (itemB.cyl12 || 0);

  const chartMonths = months.slice(-Math.min(12, periodCount));
  const chartStart = Math.max(0, months.length - chartMonths.length);
  const seriesA = chartMonths.map((_, i) => itemA.monthly?.[chartStart + i] || 0);
  const seriesB = chartMonths.map((_, i) => itemB.monthly?.[chartStart + i] || 0);
  const peak = Math.max(1, ...seriesA, ...seriesB);
  const periodLabel = periodOptions.find((p) => p.key === period)?.label || 'كل الفترة';

  return (
    <div className="cmp">
      <div className="cmp__controls">
        <div className="centers__tabs" role="tablist" aria-label="نوع المقارنة">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'center'}
            className={`centers__tab${mode === 'center' ? ' is-on' : ''}`}
            onClick={() => switchMode('center')}
          >
            مقارنة مركزين
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'dir'}
            className={`centers__tab${mode === 'dir' ? ' is-on' : ''}`}
            onClick={() => switchMode('dir')}
          >
            مقارنة مديريتين
          </button>
        </div>

        <div className="cmp__pickers">
          <div className="centers__field">
            <label htmlFor="cmp-a">{mode === 'dir' ? 'المديرية الأولى' : 'المركز الأول'}</label>
            <select id="cmp-a" className="centers__select" value={effA} onChange={(e) => setAKey(e.target.value)}>
              {options.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="centers__field">
            <label htmlFor="cmp-b">{mode === 'dir' ? 'المديرية الثانية' : 'المركز الثاني'}</label>
            <select id="cmp-b" className="centers__select" value={effB} onChange={(e) => setBKey(e.target.value)}>
              {options.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="centers__field">
            <label htmlFor="cmp-period">الفترة الزمنية</label>
            <select id="cmp-period" className="centers__select" value={period} onChange={(e) => setPeriod(e.target.value)}>
              {periodOptions.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="cmp__heads">
        <div className="cmp__head-card cmp__head-card--a">
          <span className="cmp__dot cmp__dot--a" />
          <div>
            <strong>{itemA.name}</strong>
            <small>{itemA.sub}</small>
          </div>
        </div>
        <div className="cmp__vs">مقابل</div>
        <div className="cmp__head-card cmp__head-card--b">
          <span className="cmp__dot cmp__dot--b" />
          <div>
            <strong>{itemB.name}</strong>
            <small>{itemB.sub}</small>
          </div>
        </div>
      </div>

      <div className="centers__card">
        <div className="centers__card-head">
          <h2>المؤشرات المقارنة ({periodLabel})</h2>
          <span>القيمة الأفضل مُبرزة بالخط العريض</span>
        </div>
        <div className="cmp__rows">
          <CompareRow
            label="إجمالي العمليات"
            aNum={totalA}
            bNum={totalB}
            aVal={fmt(totalA)}
            bVal={fmt(totalB)}
          />
          <CompareRow
            label="عمليات آخر شهر"
            aNum={itemA.lastMonth}
            bNum={itemB.lastMonth}
            aVal={fmt(itemA.lastMonth)}
            bVal={fmt(itemB.lastMonth)}
          />
          <CompareRow
            label="متوسط زمن الوصول (الأسرع أفضل)"
            aNum={itemA.avgEta ?? NaN}
            bNum={itemB.avgEta ?? NaN}
            aVal={itemA.avgEta != null ? `${itemA.avgEta} د` : '—'}
            bVal={itemB.avgEta != null ? `${itemB.avgEta} د` : '—'}
            lowerBetter
          />
          <CompareRow
            label="متوسط مدة المهمة"
            aNum={itemA.avgDur ?? NaN}
            bNum={itemB.avgDur ?? NaN}
            aVal={formatDuration(itemA.avgDur)}
            bVal={formatDuration(itemB.avgDur)}
            lowerBetter
          />
          <CompareRow
            label="متوسط الكادر المشارك"
            aNum={itemA.avgStaff ?? NaN}
            bNum={itemB.avgStaff ?? NaN}
            aVal={itemA.avgStaff != null ? String(itemA.avgStaff) : '—'}
            bVal={itemB.avgStaff != null ? String(itemB.avgStaff) : '—'}
          />
          <CompareRow
            label="اسطوانات الإطفاء المستخدمة"
            aNum={cylA}
            bNum={cylB}
            aVal={fmt(cylA)}
            bVal={fmt(cylB)}
          />
          <CompareRow
            label="كمية الفوم المستخدمة"
            aNum={itemA.foam}
            bNum={itemB.foam}
            aVal={fmt(itemA.foam)}
            bVal={fmt(itemB.foam)}
          />
          <CompareRow
            label="المصابون"
            aNum={itemA.injured}
            bNum={itemB.injured}
            aVal={fmt(itemA.injured)}
            bVal={fmt(itemB.injured)}
            lowerBetter
          />
          <CompareRow
            label="الشهداء"
            aNum={itemA.killed}
            bNum={itemB.killed}
            aVal={fmt(itemA.killed)}
            bVal={fmt(itemB.killed)}
            lowerBetter
          />
        </div>
      </div>

      <div className="centers__card">
        <div className="centers__card-head">
          <h2>مقارنة النشاط الشهري ({chartMonths.length} شهراً)</h2>
          <div className="cmp__legend">
            <span><i className="cmp__dot cmp__dot--a" /> {itemA.name}</span>
            <span><i className="cmp__dot cmp__dot--b" /> {itemB.name}</span>
          </div>
        </div>
        <div className="cmp__chart">
          {chartMonths.map((ym, i) => (
            <div className="cmp__chart-col" key={ym}>
              <div className="cmp__chart-bars">
                <div
                  className="cmp__bar cmp__bar--a"
                  style={{ height: `${Math.max(2, (seriesA[i] / peak) * 100)}%` }}
                  title={`${itemA.name} (${shortMonth(ym)}): ${fmt(seriesA[i])}`}
                />
                <div
                  className="cmp__bar cmp__bar--b"
                  style={{ height: `${Math.max(2, (seriesB[i] / peak) * 100)}%` }}
                  title={`${itemB.name} (${shortMonth(ym)}): ${fmt(seriesB[i])}`}
                />
              </div>
              <span className="centers__mbar-lbl">{shortMonth(ym)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
