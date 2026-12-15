import { useEffect, useMemo, useState } from 'react';
import { getData } from '../../data/api';
import Icon from '../../components/Icon';
import { OPR_2026_08 as D } from './opr202608Data';
import '../../styles/web-report.css';

const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const normGov = (s) => String(s || '').trim().replace(/[إأآ]/g, 'ا').replace(/ة$/, 'ه').replace(/\s+/g, ' ');

/* ---------- خريطة سوريا التفاعلية بتدرج لوني للمحافظات ---------- */
function SyriaChoropleth({ basemap, data, title, unit = 'استجابة' }) {
  const [hovered, setHovered] = useState(null);

  const valueMap = useMemo(() => {
    const m = new Map();
    for (const item of data) m.set(normGov(item.name), item);
    return m;
  }, [data]);

  const max = useMemo(() => Math.max(...data.map((d) => d.value), 1), [data]);

  const geo = useMemo(() => {
    if (!basemap?.governorates?.length) return null;
    let minLon = 180; let maxLon = -180; let minLat = 90; let maxLat = -90;
    const scan = (g) => {
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      for (const poly of polys) {
        for (const [lon, lat] of poly[0]) {
          if (lon < minLon) minLon = lon;
          if (lon > maxLon) maxLon = lon;
          if (lat < minLat) minLat = lat;
          if (lat > maxLat) maxLat = lat;
        }
      }
    };
    basemap.country.forEach((f) => scan(f.g));
    const W = 760; const H = 500; const PAD = 22;
    const aspect = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
    const scale = Math.min((W - PAD * 2) / ((maxLon - minLon) * aspect), (H - PAD * 2) / (maxLat - minLat));
    const ox = PAD + (W - PAD * 2 - (maxLon - minLon) * aspect * scale) / 2;
    const oy = PAD + (H - PAD * 2 - (maxLat - minLat) * scale) / 2;
    const proj = (lon, lat) => [ox + (lon - minLon) * aspect * scale, oy + (maxLat - lat) * scale];
    const toPath = (g) => {
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      let d = '';
      for (const poly of polys) {
        poly[0].forEach(([lon, lat], i) => {
          const [x, y] = proj(lon, lat);
          d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
        });
        d += 'Z';
      }
      return d;
    };
    const centroid = (g) => {
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      let best = polys[0][0];
      for (const poly of polys) if (poly[0].length > best.length) best = poly[0];
      let sx = 0; let sy = 0;
      for (const [lon, lat] of best) { sx += lon; sy += lat; }
      return proj(sx / best.length, sy / best.length);
    };
    return {
      W, H,
      govs: basemap.governorates.map((f) => {
        const entry = valueMap.get(normGov(f.name));
        const val = entry?.value ?? 0;
        const [cx, cy] = centroid(f.g);
        return { code: f.code, name: f.name, d: toPath(f.g), cx, cy, val };
      }),
    };
  }, [basemap, valueMap]);

  const fillOf = (v) => {
    if (!v) return 'rgba(185, 167, 121, 0.14)';
    const t = Math.pow(v / max, 0.65);
    /* تدرج من الرمل الفاتح إلى الأخضر الداكن */
    const r = Math.round(216 - t * (216 - 2));
    const g = Math.round(202 - t * (202 - 68));
    const b = Math.round(166 - t * (166 - 58));
    return `rgb(${r}, ${g}, ${b})`;
  };

  if (!geo) return null;

  return (
    <figure className="wr-fig">
      <figcaption className="wr-fig__title">{title}</figcaption>
      <div className="wr-map">
        <svg viewBox={`0 0 ${geo.W} ${geo.H}`} className="wr-map__svg" role="img" aria-label={title}>
          {geo.govs.map((g) => {
            const darkText = g.val / max > 0.45;
            return (
              <g
                key={g.code}
                className={`wr-map__gov${hovered?.code === g.code ? ' is-hot' : ''}`}
                onMouseEnter={() => setHovered(g)}
                onMouseLeave={() => setHovered(null)}
              >
                <path d={g.d} fill={fillOf(g.val)} />
                <text x={g.cx} y={g.cy - 4} className={`wr-map__lbl${darkText ? ' is-inv' : ''}`}>{g.name}</text>
                {g.val > 0 && (
                  <text x={g.cx} y={g.cy + 11} className={`wr-map__val${darkText ? ' is-inv' : ''}`} dir="ltr">{fmt(g.val)}</text>
                )}
              </g>
            );
          })}
        </svg>
        <div className="wr-map__foot">
          <div className="wr-map__legend">
            <span>0</span>
            <i />
            <span dir="ltr">{fmt(max)}</span>
          </div>
          {hovered ? (
            <div className="wr-map__readout">
              <strong>{hovered.name}</strong>: <bdi dir="ltr">{fmt(hovered.val)}</bdi> {unit}
            </div>
          ) : (
            <div className="wr-map__readout is-hint">مرّر المؤشر فوق أي محافظة لعرض الرقم</div>
          )}
        </div>
      </div>
    </figure>
  );
}

/* ---------- جدول مقارنة (آب مقارنة بتموز) ---------- */
function CompareTable({ rows }) {
  return (
    <div className="wr-table-wrap">
      <table className="wr-table">
        <thead>
          <tr>
            <th>المؤشر</th>
            <th>{D.prevMonth}</th>
            <th>{D.currMonth}</th>
            <th>ملاحظات</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.metric}>
              <td className="wr-table__m">{r.metric}</td>
              <td className="wr-table__n" dir="ltr">{r.prev}</td>
              <td className="wr-table__n is-curr" dir="ltr">{r.curr}</td>
              <td><span className={`wr-badge wr-badge--${r.tone}`}>{r.note}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- رسم Lollipop ---------- */
function LollipopChart({ title, items, note }) {
  const max = Math.max(...items.map((x) => x.value), 1);
  return (
    <figure className="wr-fig">
      <figcaption className="wr-fig__title">{title}</figcaption>
      <ul className="wr-lolli">
        {items.map((x, i) => (
          <li key={x.label}>
            <span className="wr-lolli__lbl">{x.label}</span>
            <span className="wr-lolli__track">
              <span className={`wr-lolli__stem${i > 4 ? ' is-gold' : ''}`} style={{ width: `${(x.value / max) * 100}%` }}>
                <i className="wr-lolli__dot" />
              </span>
            </span>
            <span className="wr-lolli__val" dir="ltr">
              <b>{fmt(x.value)}</b>
              {x.share != null && <small>{x.share}%</small>}
            </span>
          </li>
        ))}
      </ul>
      {note && <p className="wr-fig__note">{note}</p>}
    </figure>
  );
}

/* ---------- رسم شريطي أفقي ---------- */
function HorizontalBars({ title, items, tone = 'forest', extraCols = null }) {
  const max = Math.max(...items.map((x) => x.value), 1);
  return (
    <figure className="wr-fig">
      <figcaption className="wr-fig__title">{title}</figcaption>
      {extraCols && (
        <div className="wr-hbars__head">
          <span>{extraCols.name}</span>
          <span>{extraCols.bar}</span>
          <span>{extraCols.c1}</span>
          <span>{extraCols.c2}</span>
        </div>
      )}
      <ul className={`wr-hbars wr-hbars--${tone}${extraCols ? ' has-cols' : ''}`}>
        {items.map((x, i) => (
          <li key={x.label}>
            <span className="wr-hbars__lbl">{x.label}</span>
            <span className="wr-hbars__bar">
              <span
                className={`wr-hbars__fill${i >= Math.ceil(items.length * 0.6) ? ' is-sand' : i >= Math.ceil(items.length * 0.3) ? ' is-teal' : ''}`}
                style={{ width: `${Math.max(2, (x.value / max) * 100)}%` }}
              />
              <b className="wr-hbars__num" dir="ltr">{fmt(x.value)}</b>
            </span>
            {extraCols ? (
              <>
                <span className="wr-hbars__col" dir="ltr">{fmt(x.c1)}</span>
                <span className="wr-hbars__col is-accent" dir="ltr">{fmt(x.c2)}</span>
              </>
            ) : (
              x.share != null && <span className="wr-hbars__share" dir="ltr">{x.share}%</span>
            )}
          </li>
        ))}
      </ul>
    </figure>
  );
}

/* ---------- رسم أعمدة عمودية ---------- */
function ColumnChart({ title, items }) {
  const max = Math.max(...items.map((x) => x.value), 1);
  return (
    <figure className="wr-fig">
      <figcaption className="wr-fig__title">{title}</figcaption>
      <div className="wr-cols">
        {items.map((x, i) => (
          <div className="wr-cols__item" key={x.label}>
            <span className="wr-cols__val" dir="ltr">
              <b>{fmt(x.value)}</b>
              {x.share != null && <small>{x.share}%</small>}
            </span>
            <div className="wr-cols__track">
              <span
                className={`wr-cols__bar${i === 0 ? ' is-top' : i <= 2 ? ' is-mid' : ''}`}
                style={{ height: `${Math.max(4, (x.value / max) * 100)}%` }}
              />
            </div>
            <span className="wr-cols__lbl">{x.label}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}

/* ---------- رسم Dumbbell (الشكل 8: الحوادث مقابل الضحايا) ---------- */
function DumbbellChart({ title, items }) {
  const max = 90;
  return (
    <figure className="wr-fig">
      <figcaption className="wr-fig__title">{title}</figcaption>
      <div className="wr-db__legend">
        <span><i className="is-acc" /> عدد الحوادث</span>
        <span><i className="is-vic" /> الضحايا والمصابون</span>
        <span className="wr-db__ratio-h">النسبة (ضحية/حادث)</span>
      </div>
      <ul className="wr-db">
        {items.map((x) => {
          const lo = Math.min(x.accidents, x.victims);
          const hi = Math.max(x.accidents, x.victims);
          const worse = x.victims > x.accidents;
          return (
            <li key={x.area}>
              <span className="wr-db__lbl">{x.area}</span>
              <span className="wr-db__track">
                <span
                  className={`wr-db__line${worse ? ' is-gold' : ' is-red'}`}
                  style={{ insetInlineStart: `${(lo / max) * 100}%`, width: `${((hi - lo) / max) * 100}%` }}
                />
                <span className="wr-db__pt is-acc" style={{ insetInlineStart: `${(x.accidents / max) * 100}%` }} title={`الحوادث: ${x.accidents}`}>
                  <em dir="ltr">{x.accidents}</em>
                </span>
                <span className="wr-db__pt is-vic" style={{ insetInlineStart: `${(x.victims / max) * 100}%` }} title={`الضحايا: ${x.victims}`}>
                  <em dir="ltr">{x.victims}</em>
                </span>
              </span>
              <span className={`wr-db__ratio${Number(x.ratio) >= 1.5 ? ' is-high' : Number(x.ratio) < 0.8 ? ' is-low' : ''}`} dir="ltr">{x.ratio}</span>
            </li>
          );
        })}
      </ul>
      <p className="wr-fig__note">الخط الذهبي يدل على إصابات تفوق عدد الحوادث، والأحمر على العكس — أعلى نسبة في معرة النعمان (1.7) وأدناها في القطيفة (0.3).</p>
    </figure>
  );
}

/* ---------- رسم حلقي (Donut) ---------- */
const DONUT_COLORS = ['#02443a', '#428177', '#b9a779', '#0b3a34', '#958563', '#6e8f88', '#d4c59e'];
function DonutChart({ title, items, centerLabel, total }) {
  const sum = total ?? items.reduce((a, x) => a + x.value, 0);
  const r = 74; const c = 2 * Math.PI * r;
  let off = 0;
  const segs = items.map((x, i) => {
    const len = sum ? (x.value / sum) * c : 0;
    const seg = { ...x, len, off, color: DONUT_COLORS[i % DONUT_COLORS.length] };
    off += len;
    return seg;
  });
  return (
    <figure className="wr-fig">
      <figcaption className="wr-fig__title">{title}</figcaption>
      <div className="wr-donut">
        <svg viewBox="0 0 200 200" className="wr-donut__svg" role="img" aria-label={title}>
          <circle cx="100" cy="100" r={r} fill="none" stroke="var(--surface-track)" strokeWidth="26" />
          {segs.map((s) => (
            <circle
              key={s.label}
              cx="100" cy="100" r={r}
              fill="none"
              stroke={s.color}
              strokeWidth="26"
              strokeDasharray={`${Math.max(0, s.len - 2)} ${c}`}
              strokeDashoffset={-s.off}
              transform="rotate(-90 100 100)"
            />
          ))}
          <text x="100" y="96" className="wr-donut__num" dir="ltr">{fmt(sum)}</text>
          <text x="100" y="116" className="wr-donut__cap">{centerLabel}</text>
        </svg>
        <ul className="wr-donut__list">
          {segs.map((s) => (
            <li key={s.label}>
              <i style={{ background: s.color }} />
              <span className="wr-donut__name">{s.label}</span>
              <b dir="ltr">{fmt(s.value)}</b>
              <small dir="ltr">{s.share}%</small>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}

/* ---------- صورة ميدانية مع تكبير ---------- */
function FieldPhoto({ photo, onZoom }) {
  if (!photo) return null;
  return (
    <figure className="wr-photo">
      <button type="button" className="wr-photo__btn" onClick={() => onZoom(photo)} aria-label="تكبير الصورة">
        <img src={photo.src} alt={photo.caption} loading="lazy" />
      </button>
      <figcaption>{photo.caption}</figcaption>
    </figure>
  );
}

export default function OprWebReport({ onBack }) {
  const [basemap, setBasemap] = useState(null);
  const [copied, setCopied] = useState(false);
  const [progress, setProgress] = useState(0);
  const [activeId, setActiveId] = useState('overview-kpi');
  const [tocOpen, setTocOpen] = useState(false);
  const [zoomed, setZoomed] = useState(null);

  useEffect(() => {
    getData('basemap').then(setBasemap).catch(() => setBasemap(null));
  }, []);

  useEffect(() => {
    const prev = document.title;
    document.title = `${D.title} — ${D.month} | وزارة الطوارئ وإدارة الكوارث`;
    return () => { document.title = prev; };
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const el = document.documentElement;
      const max = el.scrollHeight - el.clientHeight;
      setProgress(max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const ids = D.toc.map((t) => t.id);
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean);
    if (!els.length || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.find((e) => e.isIntersecting);
        if (vis) setActiveId(vis.target.id);
      },
      { rootMargin: '-18% 0px -70% 0px' }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch { /* ignore */ }
  };

  const jump = (id) => {
    setTocOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="wr">
      <div className="wr-progress" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>

      {/* ===== الغلاف الرقمي ===== */}
      <header className="wr-hero">
        <div className="shell wr-hero__inner">
          <div className="wr-hero__top">
            <button type="button" className="wr-back" onClick={onBack}>
              → مكتبة التقارير
            </button>
            <div className="wr-hero__actions">
              <button type="button" className="wr-act" onClick={copyLink}>
                <Icon name={copied ? 'check' : 'link'} />
                <span>{copied ? 'تم نسخ الرابط' : 'نسخ رابط المشاركة'}</span>
              </button>
              <button type="button" className="wr-act wr-act--ghost" onClick={() => window.print()}>
                <Icon name="print" />
                <span>طباعة</span>
              </button>
            </div>
          </div>

          <div className="wr-hero__grid">
            <div className="wr-hero__copy">
              <div className="wr-hero__brand">
                <img src="/brand/emblem.svg" alt="" />
                <span>{D.eyebrow}</span>
              </div>
              <span className="wr-hero__badge">تقرير تفاعلي شهري · {D.month}</span>
              <h1>{D.title}</h1>
              <p className="wr-hero__sub">
                توثيق تحليلي شامل لعمليات الاستجابة الطارئة، تعزيز المرونة المجتمعية، المراكز الوطنية، وأبرز الحوادث والتوصيات التشغيلية خلال شهر {D.month}.
              </p>
            </div>

            <div className="wr-hero__stats">
              <div className="wr-hero__stat wr-hero__stat--main">
                <span>إجمالي الاستجابات الميدانية</span>
                <strong dir="ltr">{fmt(D.totalResponses)}</strong>
                <small>في 14 محافظة سورية</small>
              </div>
              <div className="wr-hero__stat">
                <span>عمليات الإطفاء</span>
                <strong dir="ltr">3,803</strong>
                <small>45% من الإجمالي</small>
              </div>
              <div className="wr-hero__stat">
                <span>عمليات الإسعاف</span>
                <strong dir="ltr">1,897</strong>
                <small>1,798 مستفيداً</small>
              </div>
              <div className="wr-hero__stat">
                <span>الأعمال الخدمية</span>
                <strong dir="ltr">1,652</strong>
                <small>في 447 موقعاً</small>
              </div>
              <div className="wr-hero__stat">
                <span>مستفيدو التوعية والتدريب</span>
                <strong dir="ltr">20,042</strong>
                <small>400 نشاط وتدريب</small>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ===== شريط فهرس الجوال ===== */}
      <div className="wr-mobtoc">
        <button type="button" className="wr-mobtoc__btn" onClick={() => setTocOpen((o) => !o)}>
          <span>فهرس التقرير</span>
          <span>{tocOpen ? '✕' : '☰'}</span>
        </button>
        {tocOpen && (
          <nav className="wr-mobtoc__list" aria-label="فهرس التقرير">
            {D.toc.map((t) => (
              <button type="button" key={t.id} className={`${t.group ? 'is-group' : ''}${activeId === t.id ? ' is-on' : ''}`} onClick={() => jump(t.id)}>
                {t.num && <b dir="ltr">{t.num}</b>} {t.label}
              </button>
            ))}
          </nav>
        )}
      </div>

      {/* ===== جسم التقرير + الفهرس الجانبي ===== */}
      <div className="shell wr-layout">
        <aside className="wr-toc" aria-label="فهرس التقرير">
          <div className="wr-toc__box">
            <div className="wr-toc__head">فهرس المحتويات</div>
            <nav>
              {D.toc.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  className={`wr-toc__item${t.group ? ' is-group' : ''}${activeId === t.id ? ' is-on' : ''}`}
                  onClick={() => jump(t.id)}
                >
                  {t.num && <span className="wr-toc__num" dir="ltr">{t.num}</span>}
                  <span>{t.label}</span>
                </button>
              ))}
            </nav>
          </div>
        </aside>

        <article className="wr-body">
          {/* مؤشر الاستجابات الرئيسية */}
          <section id="overview-kpi" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__kicker">نظرة سريعة</span>
              <h2>مؤشر الاستجابات الرئيسية خلال شهر {D.month}</h2>
            </div>
            <div className="wr-kpis">
              {D.keyIndex.map((k) => (
                <div className="wr-kpi" key={k.label}>
                  <div className="wr-kpi__top">
                    <Icon name={k.icon} className="wr-kpi__ic" />
                    <span className="wr-kpi__share" dir="ltr">{k.share}</span>
                  </div>
                  <strong className="wr-kpi__val" dir="ltr">{fmt(k.value)}</strong>
                  <span className="wr-kpi__lbl">{k.label}</span>
                  {k.delta ? (
                    <span className={`wr-kpi__delta wr-kpi__delta--${k.tone}`} dir="ltr">{k.delta} مقارنة بالشهر الماضي</span>
                  ) : (
                    <span className="wr-kpi__note">{k.note}</span>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* الملخص التنفيذي */}
          <section id="executive" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__kicker">القراءة الشاملة</span>
              <h2>الملخص التنفيذي</h2>
            </div>
            <p className="wr-lead">{D.executive.lead}</p>
            <HorizontalBars title="الشكل (1) عدد الاستجابات حسب النوع" items={D.executive.fig1} />
            <p>{D.executive.body1}</p>
            <SyriaChoropleth basemap={basemap} data={D.executive.fig2Govs} title="الشكل (2) عدد الاستجابات حسب المحافظات" />
            {D.executive.highlights.map((p, i) => <p key={i}>{p}</p>)}

            <h3 className="wr-subh">أبرز الحوادث خلال شهر {D.month}</h3>
            <div className="wr-incidents">
              {D.executive.majorIncidents.map((inc) => (
                <article className="wr-inc" key={inc.title}>
                  <span className="wr-inc__tag">{inc.tag}</span>
                  <h4>{inc.title}</h4>
                  <p>{inc.text}</p>
                </article>
              ))}
            </div>
          </section>

          {/* القسم 1: عمليات الاستجابة */}
          <div id="sec-1" className="wr-chapter">
            <span className="wr-chapter__num" dir="ltr">01</span>
            <h2>عمليات الاستجابة</h2>
          </div>

          {/* 1.1 الهجمات */}
          <section id="sec-1-1" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__num" dir="ltr">1.1</span>
              <h3>الاستجابة للهجمات والحوادث العسكرية</h3>
            </div>
            <p>{D.s1_1.intro}</p>
            <FieldPhoto photo={D.s1_1.photo} onZoom={setZoomed} />
            <CompareTable rows={D.s1_1.table} />
            <p>{D.s1_1.outro1}</p>
            <div className="wr-mini-grid">
              {D.s1_1.fig3.map((x) => (
                <div className="wr-mini" key={x.label}>
                  <strong dir="ltr">{fmt(x.value)}</strong>
                  <span>{x.label}</span>
                </div>
              ))}
            </div>
            <p>{D.s1_1.outro2}</p>
          </section>

          {/* 1.2 الإطفاء */}
          <section id="sec-1-2" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__num" dir="ltr">1.2</span>
              <h3>عمليات الإطفاء</h3>
            </div>
            <p>{D.s1_2.intro}</p>
            <CompareTable rows={D.s1_2.table} />
            <p>{D.s1_2.p1}</p>
            <FieldPhoto photo={D.s1_2.photo1} onZoom={setZoomed} />
            <p>{D.s1_2.p2}</p>
            <FieldPhoto photo={D.s1_2.photo2} onZoom={setZoomed} />
            <p>{D.s1_2.p3}</p>
            <LollipopChart title="الشكل (4) أسباب الحرائق المحددة" items={D.s1_2.fig4} />
            <p>{D.s1_2.p4}</p>
            <p>{D.s1_2.p5}</p>
            <figure className="wr-fig">
              <figcaption className="wr-fig__title">الشكل (5) توزع الحرائق حسب المحافظات</figcaption>
              <div className="wr-treemap">
                {D.s1_2.fig5Govs.map((g, i) => (
                  <div
                    key={g.name}
                    className={`wr-tm${i < 4 ? ' is-a' : i < 8 ? ' is-b' : ' is-c'}`}
                    style={{ flexGrow: Math.max(12, Math.round(g.value / 10)) }}
                  >
                    <strong>{g.name}</strong>
                    <b dir="ltr">{fmt(g.value)}</b>
                    <small dir="ltr">{g.share}%</small>
                  </div>
                ))}
              </div>
            </figure>
            <p>{D.s1_2.p6}</p>
          </section>

          {/* 1.3 الإنقاذ البارد */}
          <section id="sec-1-3" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__num" dir="ltr">1.3</span>
              <h3>عمليات الإنقاذ البارد</h3>
            </div>
            <p>{D.s1_3.intro1}</p>
            <p>{D.s1_3.intro2}</p>
            <CompareTable rows={D.s1_3.table} />
            <p>{D.s1_3.p1}</p>
            <FieldPhoto photo={D.s1_3.photo1} onZoom={setZoomed} />
            <p>{D.s1_3.p2}</p>
            <ColumnChart title="الشكل (6) عمليات الإنقاذ البارد حسب النوع" items={D.s1_3.fig6} />
            <p>{D.s1_3.p3}</p>
            <FieldPhoto photo={D.s1_3.photo2} onZoom={setZoomed} />
            <p>{D.s1_3.p4}</p>
          </section>

          {/* 1.4 حوادث المرور */}
          <section id="sec-1-4" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__num" dir="ltr">1.4</span>
              <h3>الاستجابة لحوادث المرور</h3>
            </div>
            <p>{D.s1_4.intro}</p>
            <FieldPhoto photo={D.s1_4.photo1} onZoom={setZoomed} />
            <p>{D.s1_4.p1}</p>
            <CompareTable rows={D.s1_4.table} />
            <p>{D.s1_4.p2}</p>
            <FieldPhoto photo={D.s1_4.photo2} onZoom={setZoomed} />

            <figure className="wr-fig">
              <figcaption className="wr-fig__title">الشكل (7) أعداد الوفيات والمصابين خلال حوادث السير</figcaption>
              <div className="wr-split">
                <div>
                  <h4 className="wr-split__h is-forest">المصابون (753)</h4>
                  <div className="wr-cols wr-cols--sm">
                    {D.s1_4.fig7.injured.map((x) => (
                      <div className="wr-cols__item" key={x.label}>
                        <span className="wr-cols__val" dir="ltr"><b>{fmt(x.value)}</b></span>
                        <div className="wr-cols__track">
                          <span className="wr-cols__bar is-top" style={{ height: `${(x.value / 502) * 100}%` }} />
                        </div>
                        <span className="wr-cols__lbl">{x.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h4 className="wr-split__h is-red">الوفيات (41)</h4>
                  <div className="wr-cols wr-cols--sm">
                    {D.s1_4.fig7.dead.map((x) => (
                      <div className="wr-cols__item" key={x.label}>
                        <span className="wr-cols__val" dir="ltr"><b>{fmt(x.value)}</b><small>{x.fatalityRate}</small></span>
                        <div className="wr-cols__track">
                          <span className="wr-cols__bar is-red" style={{ height: `${(x.value / 27) * 100}%` }} />
                        </div>
                        <span className="wr-cols__lbl">{x.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </figure>

            <DumbbellChart title="الشكل (8) أكثر المناطق التي شهدت حوادث وضحايا" items={D.s1_4.fig8} />
            <p>{D.s1_4.p3}</p>
            <p>{D.s1_4.p4}</p>
            <p>{D.s1_4.p5}</p>
          </section>

          {/* 1.5 حوادث الغرق */}
          <section id="sec-1-5" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__num" dir="ltr">1.5</span>
              <h3>الاستجابة لحوادث الغرق</h3>
            </div>
            <p>{D.s1_5.intro}</p>
            <CompareTable rows={D.s1_5.table} />
            <p>{D.s1_5.p1}</p>
            <FieldPhoto photo={D.s1_5.photo1} onZoom={setZoomed} />
            <DonutChart title="الشكل (9) توزع حالات الغرق حسب المكان" items={D.s1_5.fig9} centerLabel="حالة" total={64} />
            <p>{D.s1_5.p2}</p>
            <LollipopChart title="الشكل (10) أسباب الغرق" items={D.s1_5.fig10} note={D.s1_5.fig10Note} />
            <p>{D.s1_5.p3}</p>
            <FieldPhoto photo={D.s1_5.photo2} onZoom={setZoomed} />
          </section>

          {/* 1.6 الإسعاف */}
          <section id="sec-1-6" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__num" dir="ltr">1.6</span>
              <h3>عمليات الإسعاف</h3>
            </div>
            <p>{D.s1_6.intro1}</p>
            <p>{D.s1_6.intro2}</p>
            <CompareTable rows={D.s1_6.table} />
            <p>{D.s1_6.p1}</p>
            <figure className="wr-fig">
              <figcaption className="wr-fig__title">الشكل (11) مستفيدو الإسعاف (1,798 شخصاً)</figcaption>
              <div className="wr-trio">
                {D.s1_6.fig11.map((x) => (
                  <div className="wr-trio__card" key={x.label}>
                    <strong dir="ltr">{fmt(x.value)}</strong>
                    <span>{x.label}</span>
                    <small dir="ltr">{x.share}</small>
                  </div>
                ))}
              </div>
            </figure>
            <p>{D.s1_6.p2}</p>
            <HorizontalBars title="الشكل (12) أكثر 10 خدمات إسعافية تكراراً" items={D.s1_6.fig12} />
            <p>{D.s1_6.p3}</p>
          </section>

          {/* 1.7 وسم الأماكن الخطرة */}
          <section id="sec-1-7" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__num" dir="ltr">1.7</span>
              <h3>وسم الأماكن الخطرة</h3>
            </div>
            <p>{D.s1_7.intro}</p>
            <FieldPhoto photo={D.s1_7.photo} onZoom={setZoomed} />
            <CompareTable rows={D.s1_7.table} />
            <p>{D.s1_7.p1}</p>
            <SyriaChoropleth basemap={basemap} data={D.s1_7.fig13Govs} title="الشكل (13) التوزع الجغرافي لعمليات وسم الأماكن الخطرة" unit="عملية وسم" />
            <p>{D.s1_7.p2}</p>
          </section>

          {/* 1.8 الإجلاء */}
          <section id="sec-1-8" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__num" dir="ltr">1.8</span>
              <h3>عمليات الإجلاء</h3>
            </div>
            <p>{D.s1_8.text}</p>
            <FieldPhoto photo={D.s1_8.photo} onZoom={setZoomed} />
          </section>

          {/* القسم 2: تعزيز المرونة المجتمعية */}
          <div id="sec-2" className="wr-chapter">
            <span className="wr-chapter__num" dir="ltr">02</span>
            <h2>تعزيز المرونة المجتمعية</h2>
          </div>
          <p className="wr-lead">{D.s2_intro}</p>

          {/* 2.1 الأعمال الخدمية */}
          <section id="sec-2-1" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__num" dir="ltr">2.1</span>
              <h3>الأعمال الخدمية</h3>
            </div>
            <p>{D.s2_1.intro}</p>
            <CompareTable rows={D.s2_1.table} />
            <p>{D.s2_1.p1}</p>
            <SyriaChoropleth basemap={basemap} data={D.s2_1.fig14Govs} title="الشكل (14) توزع أعمال التعافي المبكر حسب المحافظات" unit="عمل خدمي" />
            <HorizontalBars title="الشكل (15) توزع أعمال التعافي حسب قطاع الاستجابة" items={D.s2_1.fig15} />
            <p>{D.s2_1.p2}</p>
            <FieldPhoto photo={D.s2_1.photo1} onZoom={setZoomed} />
            <p>{D.s2_1.p3}</p>
            <FieldPhoto photo={D.s2_1.photo2} onZoom={setZoomed} />
            <p>{D.s2_1.p4}</p>
            <figure className="wr-fig">
              <figcaption className="wr-fig__title">الشكل (16) كمية الأنقاض المرحّلة الإجمالية حسب المحافظة</figcaption>
              <div className="wr-bubbles">
                {D.s2_1.fig16.map((b, i) => {
                  const sz = Math.round(78 + Math.sqrt(b.value / 700239) * 86);
                  return (
                    <div className="wr-bubble-item" key={b.label}>
                      <div className={`wr-bubble wr-bubble--${i}`} style={{ width: sz, height: sz }}>
                        <strong dir="ltr">{fmt(b.value)}</strong>
                        <small>م³ · {b.share}%</small>
                      </div>
                      <span>{b.label}</span>
                    </div>
                  );
                })}
              </div>
            </figure>
            <p>{D.s2_1.p5}</p>
            <FieldPhoto photo={D.s2_1.photo3} onZoom={setZoomed} />
          </section>

          {/* 2.2 التدريب والتوعية */}
          <section id="sec-2-2" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__num" dir="ltr">2.2</span>
              <h3>التدريب العملياتي والتوعية</h3>
            </div>
            <p>{D.s2_2.intro}</p>
            <div className="wr-mini-grid wr-mini-grid--5">
              {D.s2_2.fig17.map((x) => (
                <div className="wr-mini" key={x.label}>
                  <strong dir="ltr">{fmt(x.value)}</strong>
                  <span>{x.label}</span>
                </div>
              ))}
            </div>
            <p>{D.s2_2.p1}</p>
            <p>{D.s2_2.p2}</p>
            <HorizontalBars
              title="الشكل (18) عدد التدريبات والمستفيدون منها حسب المديرية"
              items={D.s2_2.fig18.map((x) => ({ label: x.name, value: x.trainees, c1: x.courses, c2: x.perCourse }))}
              extraCols={{ name: 'المديرية', bar: 'عدد المتدربين', c1: 'الدورات', c2: 'متدرب/دورة' }}
            />

            <h4 className="wr-subh">حملات التوعية المجتمعية (326 حملة · 17,837 مستفيداً)</h4>
            <p>{D.s2_2.awarenessIntro}</p>
            <div className="wr-table-wrap">
              <table className="wr-table">
                <thead>
                  <tr>
                    <th>موضوع الحملة</th>
                    <th>عدد الحملات</th>
                    <th>عدد المستفيدين</th>
                  </tr>
                </thead>
                <tbody>
                  {D.s2_2.awarenessTable.map((r) => (
                    <tr key={r.topic}>
                      <td className="wr-table__m">{r.topic}</td>
                      <td className="wr-table__n" dir="ltr">{fmt(r.campaigns)}</td>
                      <td className="wr-table__n is-curr" dir="ltr">{fmt(r.beneficiaries)}</td>
                    </tr>
                  ))}
                  <tr className="wr-table__tot">
                    <td>المجموع</td>
                    <td className="wr-table__n" dir="ltr">326</td>
                    <td className="wr-table__n" dir="ltr">17,837</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p>{D.s2_2.awarenessOutro}</p>
          </section>

          {/* 2.3 الإغاثة الطارئة */}
          <section id="sec-2-3" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__num" dir="ltr">2.3</span>
              <h3>إدارة الإغاثة الطارئة</h3>
            </div>
            <p>{D.s2_3.intro}</p>
            <ColumnChart title="الشكل (19) توزع أعمال الإغاثة الطارئة حسب المحافظة" items={D.s2_3.fig19} />
            <p>{D.s2_3.p1}</p>
            <FieldPhoto photo={D.s2_3.photo} onZoom={setZoomed} />
            <HorizontalBars title="الشكل (20) توزع أعمال الإغاثة الطارئة حسب القطاع الإنساني" items={D.s2_3.fig20} />
            <HorizontalBars
              title="الشكل (21) عدد الاستجابات والأسر المستفيدة حسب مقدمي الخدمة"
              items={D.s2_3.fig21.map((x) => ({ label: x.name, value: x.families, c1: x.activities, c2: x.perActivity }))}
              extraCols={{ name: 'مقدّم الخدمة', bar: 'عدد الأسر المستفيدة', c1: 'الأنشطة', c2: 'أسرة/نشاط' }}
            />
            <p>{D.s2_3.p2}</p>
          </section>

          {/* 2.4 التطوع */}
          <section id="sec-2-4" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__num" dir="ltr">2.4</span>
              <h3>إدارة التطوع</h3>
            </div>
            <p>{D.s2_4.text}</p>
            <FieldPhoto photo={D.s2_4.photo} onZoom={setZoomed} />
          </section>

          {/* 2.5 الحماية المدنية */}
          <section id="sec-2-5" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__num" dir="ltr">2.5</span>
              <h3>إدارة الحماية المدنية</h3>
            </div>
            <p>{D.s2_5.text}</p>
            <div className="wr-mini-grid">
              {D.s2_5.stats.map((x) => (
                <div className="wr-mini" key={x.label}>
                  <strong dir="ltr">{fmt(x.value)}</strong>
                  <span>جهاز إطفاء · {x.label}</span>
                </div>
              ))}
            </div>
          </section>

          {/* 2.6 المواد الخطرة */}
          <section id="sec-2-6" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__num" dir="ltr">2.6</span>
              <h3>إدارة الاستجابة للمواد الخطرة</h3>
            </div>
            <p>{D.s2_6.text}</p>
          </section>

          {/* 2.7 مخلفات الحرب */}
          <section id="sec-2-7" className="wr-sec">
            <div className="wr-sec__head">
              <span className="wr-sec__num" dir="ltr">2.7</span>
              <h3>إدارة مخلفات الحرب والإزالة</h3>
            </div>
            <p>{D.s2_7.intro}</p>
            <CompareTable rows={D.s2_7.table} />
            <DonutChart title="الشكل (22) توزع أعمال المسح والإزالة حسب النوع" items={D.s2_7.fig22} centerLabel="استجابة" total={534} />
            <ColumnChart title="الشكل (23) توزع عمليات المسح والإزالة حسب المحافظة" items={D.s2_7.fig23} />
            <p>{D.s2_7.p1}</p>
          </section>

          {/* القسم 3: المراكز الوطنية */}
          <div id="sec-3" className="wr-chapter">
            <span className="wr-chapter__num" dir="ltr">03</span>
            <h2>المراكز الوطنية وخدمة المتعاملين</h2>
          </div>

          <section className="wr-sec">
            <div className="wr-cards2">
              <article className="wr-card">
                <span className="wr-sec__num" dir="ltr">3.1</span>
                <h3>المركز الوطني للأرصاد الجوية</h3>
                <p>{D.s3.weather}</p>
              </article>
              <article className="wr-card">
                <span className="wr-sec__num" dir="ltr">3.2</span>
                <h3>المركز الوطني للزلازل</h3>
                <p>{D.s3.seismic}</p>
              </article>
            </div>

            <div className="wr-service">
              <h3>خدمات المتعاملين والمساءلة المجتمعية</h3>
              <p>{D.s3.serviceText}</p>
              <div className="wr-mini-grid">
                {D.s3.serviceStats.map((x) => (
                  <div className="wr-mini" key={x.label}>
                    <strong dir="ltr">{fmt(x.value)}</strong>
                    <span>{x.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* الخلاصة والتوصيات */}
          <section id="sec-conclusion" className="wr-sec wr-sec--end">
            <div className="wr-sec__head">
              <span className="wr-sec__kicker">الختام</span>
              <h2>الخلاصة والتوصيات التشغيلية</h2>
            </div>
            <p className="wr-lead">{D.conclusion.summary}</p>
            <ol className="wr-recs">
              {D.conclusion.recommendations.map((r, i) => (
                <li key={i}>
                  <span className="wr-recs__n" dir="ltr">{String(i + 1).padStart(2, '0')}</span>
                  <p>{r}</p>
                </li>
              ))}
            </ol>
            <div className="wr-motto">
              <img src="/brand/emblem.svg" alt="" />
              <p>{D.conclusion.motto}</p>
            </div>
          </section>
        </article>
      </div>

      {/* Lightbox لتكبير الصور */}
      {zoomed && (
        <div className="wr-lightbox" role="dialog" aria-modal="true" onClick={() => setZoomed(null)}>
          <figure onClick={(e) => e.stopPropagation()}>
            <button type="button" className="wr-lightbox__x" onClick={() => setZoomed(null)} aria-label="إغلاق">✕</button>
            <img src={zoomed.src} alt={zoomed.caption} />
            <figcaption>{zoomed.caption}</figcaption>
          </figure>
        </div>
      )}
    </div>
  );
}
