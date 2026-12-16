import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getData } from '../../data/api';
import Icon from '../../components/Icon';
import { OPR_2026_11 as D } from './opr202611Data';
import '../../styles/web-report.css';

const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const normGov = (s) => String(s || '').trim().replace(/[إأآ]/g, 'ا').replace(/ة$/, 'ه').replace(/\s+/g, ' ');

/* ---------- عدّاد متحرك ناعم عند الظهور ---------- */
function AnimNum({ value, duration = 700 }) {
  const [shown, setShown] = useState(value);
  const ref = useRef(null);
  const doneRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || doneRef.current) return undefined;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      doneRef.current = true;
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || doneRef.current) return;
        doneRef.current = true;
        io.disconnect();
        const start = performance.now();
        const step = (now) => {
          const t = Math.max(0, Math.min(1, (now - start) / duration));
          const eased = 1 - Math.pow(1 - t, 3);
          setShown(Math.round(value * eased));
          if (t < 1) requestAnimationFrame(step);
        };
        setShown(0);
        requestAnimationFrame(step);
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [value, duration]);

  return <bdi ref={ref} dir="ltr">{fmt(shown)}</bdi>;
}

/* ---------- ظهور ناعم للأقسام أثناء التمرير ---------- */
function Reveal({ children, className = '' }) {
  const ref = useRef(null);
  const [vis, setVis] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVis(true);
          io.disconnect();
        }
      },
      { threshold: 0.06, rootMargin: '0px 0px -30px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className={`wr-reveal${vis ? ' is-in' : ''}${className ? ` ${className}` : ''}`}>
      {children}
    </div>
  );
}

/* ---------- رأس القسم مع رابط مباشر قابل للنسخ ---------- */
function SectionHead({ id, num, title, hasVideo = false, onCopySection }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    onCopySection(id);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <header className="wr-sechead wr-sechead--smart">
      <div className="wr-sechead__main">
        {num && <span className="wr-sechead__num" dir="ltr">{num}</span>}
        <h2>{title}</h2>
        {hasVideo && (
          <span className="wr-pill-video" title="يحتوي هذا القسم على فيديو توثيقي">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
            فيديو
          </span>
        )}
      </div>
      <button
        type="button"
        className={`wr-sechead__link${copied ? ' is-copied' : ''}`}
        onClick={handleCopy}
        title="نسخ رابط هذا القسم"
        aria-label={`نسخ رابط قسم ${title}`}
      >
        {copied ? 'تم النسخ' : '#'}
      </button>
    </header>
  );
}

/* ---------- سلايدر صور تفاعلي متعدد الصور مع دعم السحب والمصغرات والتكبير ---------- */
function PhotoSlider({ slides, onZoom, title }) {
  const [idx, setIdx] = useState(0);
  const touchStartX = useRef(null);

  if (!slides?.length) return null;
  const multi = slides.length > 1;
  const cur = slides[idx] || slides[0];

  const prev = () => setIdx((i) => (i - 1 + slides.length) % slides.length);
  const next = () => setIdx((i) => (i + 1) % slides.length);

  const onTouchStart = (e) => { touchStartX.current = e.touches[0].clientX; };
  const onTouchEnd = (e) => {
    if (touchStartX.current == null || !multi) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) > 40) {
      if (dx > 0) prev();
      else next();
    }
  };

  return (
    <figure className="wr-slider" aria-label={title || 'معرض الصور الميدانية'}>
      <div
        className="wr-slider__stage"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <img
          key={cur.src}
          src={cur.src}
          alt={cur.caption}
          loading="lazy"
          className="wr-slider__img"
          onClick={() => onZoom({ slides, index: idx })}
        />

        {cur.tag && <span className="wr-slider__tag">{cur.tag}</span>}

        {multi && (
          <span className="wr-slider__counter" dir="ltr">
            {idx + 1} / {slides.length}
          </span>
        )}

        <button
          type="button"
          className="wr-slider__zoom"
          onClick={() => onZoom({ slides, index: idx })}
          aria-label="تكبير الصورة"
          title="عرض بملء الشاشة"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
          </svg>
        </button>

        {multi && (
          <>
            <button type="button" className="wr-slider__nav wr-slider__nav--prev" onClick={prev} aria-label="الصورة السابقة">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="m9 18 6-6-6-6" /></svg>
            </button>
            <button type="button" className="wr-slider__nav wr-slider__nav--next" onClick={next} aria-label="الصورة التالية">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="m15 18-6-6 6-6" /></svg>
            </button>
          </>
        )}
      </div>

      <figcaption className="wr-slider__bar">
        <p className="wr-slider__cap">{cur.caption}</p>
        {multi && (
          <div className="wr-slider__thumbs" role="tablist" aria-label="اختيار صورة">
            {slides.map((s, i) => (
              <button
                key={s.src}
                type="button"
                role="tab"
                aria-selected={i === idx}
                className={`wr-slider__thumb${i === idx ? ' is-on' : ''}`}
                onClick={() => setIdx(i)}
                aria-label={`صورة ${i + 1}`}
              >
                <img src={s.src} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        )}
      </figcaption>
    </figure>
  );
}

/* ---------- بطاقة فيديو يوتيوب سينمائية (تحميل فوري عبر الواجهة) ---------- */
function YouTubeShowcase({ video }) {
  const [playing, setPlaying] = useState(false);
  if (!video?.youtubeId) return null;
  const thumb = `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`;
  const watchUrl = `https://www.youtube.com/watch?v=${video.youtubeId}`;
  const embedUrl = `https://www.youtube-nocookie.com/embed/${video.youtubeId}?autoplay=1&rel=0`;

  return (
    <div className="wr-video">
      <div className="wr-video__head">
        <div className="wr-video__meta">
          <span className="wr-video__tag">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
            {video.tag}
          </span>
          <h3>{video.title}</h3>
          {video.subtitle && <p>{video.subtitle}</p>}
        </div>
        <a className="wr-video__ext" href={watchUrl} target="_blank" rel="noopener noreferrer">
          فتح في يوتيوب ↗
        </a>
      </div>

      <div className="wr-video__frame">
        {playing ? (
          <iframe
            src={embedUrl}
            title={video.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            className="wr-video__poster"
            onClick={() => setPlaying(true)}
            aria-label={`تشغيل الفيديو: ${video.title}`}
          >
            <img src={thumb} alt={video.title} loading="lazy" />
            <span className="wr-video__scrim" />
            <span className="wr-video__play">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
            </span>
            <span className="wr-video__hint">اضغط لتشغيل التوثيق المرئي</span>
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- خريطة سوريا التفاعلية ---------- */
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

/* ---------- جدول مقارنة (تشرين الثاني مقارنة بتشرين الأول) ---------- */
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
            <span className="wr-hbars__track">
              <span className={`wr-hbars__fill${i === 0 ? ' is-top' : ''}`} style={{ width: `${Math.max(2, (x.value / max) * 100)}%` }} />
            </span>
            <span className="wr-hbars__val" dir="ltr">{fmt(x.value)}</span>
            {x.share != null && <span className="wr-hbars__share" dir="ltr">{x.share}%</span>}
            {x.cum != null && <span className="wr-hbars__share" dir="ltr">{x.cum}%</span>}
            {x.activities != null && <span className="wr-hbars__share" dir="ltr">{x.activities}</span>}
          </li>
        ))}
      </ul>
    </figure>
  );
}

/* ---------- رسم دائري Donut ---------- */
function DonutChart({ title, total, unit, items }) {
  const colors = ['#02443a', '#428177', '#b9a779', '#958563', '#6d222d'];
  const sum = items.reduce((s, x) => s + x.value, 0) || 1;
  const R = 64;
  const C = 2 * Math.PI * R;
  const slices = items.reduce((acc, x, i) => {
    const start = acc.length ? acc[acc.length - 1].end : 0;
    acc.push({ ...x, start, end: start + x.value, color: colors[i % colors.length] });
    return acc;
  }, []);

  return (
    <figure className="wr-fig wr-fig--donut">
      <figcaption className="wr-fig__title">{title}</figcaption>
      <div className="wr-donut">
        <svg viewBox="0 0 180 180" className="wr-donut__svg" role="img" aria-label={title}>
          <circle cx="90" cy="90" r={R} fill="none" stroke="var(--rule)" strokeWidth="20" />
          {slices.map((x) => {
            const len = (x.value / sum) * C;
            const dash = `${len} ${C - len}`;
            const rot = (x.start / sum) * 360 - 90;
            return (
              <circle
                key={x.label}
                cx="90"
                cy="90"
                r={R}
                fill="none"
                stroke={x.color}
                strokeWidth="20"
                strokeDasharray={dash}
                transform={`rotate(${rot} 90 90)`}
              />
            );
          })}
          <text x="90" y="86" textAnchor="middle" className="wr-donut__total" dir="ltr">{fmt(total)}</text>
          <text x="90" y="106" textAnchor="middle" className="wr-donut__unit">{unit}</text>
        </svg>
        <ul className="wr-donut__legend">
          {items.map((x, i) => (
            <li key={x.label}>
              <i style={{ background: colors[i % colors.length] }} />
              <span>{x.label}</span>
              <b dir="ltr">{fmt(x.value)}</b>
              {x.share != null && <small dir="ltr">{x.share}%</small>}
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}

/* ---------- رسم عمودي بسيط ---------- */
function ColumnChart({ title, items, unit = '' }) {
  const max = Math.max(...items.map((x) => x.value), 1);
  return (
    <figure className="wr-fig">
      <figcaption className="wr-fig__title">{title}</figcaption>
      <div className="wr-cols">
        {items.map((x, i) => (
          <div key={x.label} className="wr-cols__col">
            <span className="wr-cols__val" dir="ltr">{fmt(x.value)}</span>
            <div className="wr-cols__track">
              <div
                className={`wr-cols__bar${i < 2 ? ' is-top' : ''}`}
                style={{ height: `${Math.max(4, (x.value / max) * 100)}%` }}
              />
            </div>
            <span className="wr-cols__lbl">{x.label}</span>
          </div>
        ))}
      </div>
      {unit && <p className="wr-fig__note">{unit}</p>}
    </figure>
  );
}

/* ---------- مؤشر الإنجاز لمشروع نهر قويق والسيحة ---------- */
function ProgressMeters({ title, items }) {
  return (
    <figure className="wr-fig">
      <figcaption className="wr-fig__title">{title}</figcaption>
      <div className="wr-meters">
        {items.map((m) => (
          <div key={m.label} className="wr-meter">
            <div className="wr-meter__top">
              <strong>{m.label}</strong>
              <span className="wr-meter__pct" dir="ltr">{m.pct}%</span>
            </div>
            <div className="wr-meter__track">
              <div className="wr-meter__fill" style={{ width: `${m.pct}%` }} />
            </div>
            <div className="wr-meter__foot">
              <span dir="ltr">المنفّذ: <b>{fmt(m.done)}</b> من أصل {fmt(m.target)}</span>
              {m.note && <small>{m.note}</small>}
            </div>
          </div>
        ))}
      </div>
    </figure>
  );
}

/* ---------- مخطط مقارنة الحوادث مقابل الضحايا ---------- */
function TrafficDumbbell({ title, items }) {
  const max = Math.max(...items.flatMap((x) => [x.accidents, x.victims]), 1);
  return (
    <figure className="wr-fig">
      <figcaption className="wr-fig__title">{title}</figcaption>
      <div className="wr-dumb-legend">
        <span><i className="is-a" /> عدد الحوادث</span>
        <span><i className="is-v" /> الضحايا (إصابات ووفيات)</span>
      </div>
      <ul className="wr-dumb">
        {items.map((x) => {
          const pA = (x.accidents / max) * 100;
          const pV = (x.victims / max) * 100;
          const left = Math.min(pA, pV);
          const width = Math.abs(pV - pA);
          return (
            <li key={x.area}>
              <span className="wr-dumb__lbl">{x.area}</span>
              <span className="wr-dumb__track">
                <span className="wr-dumb__line" style={{ right: `${left}%`, width: `${width}%` }} />
                <span className="wr-dumb__dot is-a" style={{ right: `${pA}%` }} title={`الحوادث: ${x.accidents}`} />
                <span className="wr-dumb__dot is-v" style={{ right: `${pV}%` }} title={`الضحايا: ${x.victims}`} />
              </span>
              <span className="wr-dumb__nums" dir="ltr">
                <b className="is-a">{x.accidents}</b> / <b className="is-v">{x.victims}</b>
              </span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

/* ---------- رسم مزدوج لمخلفات الحرب ---------- */
function PairedBarChart({ title, items }) {
  const max = Math.max(...items.flatMap((x) => [x.ops, x.sessions]), 1);
  return (
    <figure className="wr-fig">
      <figcaption className="wr-fig__title">{title}</figcaption>
      <div className="wr-dumb-legend">
        <span><i className="is-a" /> المسح والإزالة</span>
        <span><i className="is-v" /> جلسات التوعية</span>
      </div>
      <ul className="wr-paired">
        {items.map((x) => (
          <li key={x.label}>
            <span className="wr-paired__lbl">{x.label}</span>
            <div className="wr-paired__bars">
              <div className="wr-paired__row">
                <span className="wr-paired__fill is-a" style={{ width: `${Math.max(2, (x.ops / max) * 100)}%` }} />
                <b dir="ltr">{x.ops}</b>
              </div>
              {x.sessions > 0 && (
                <div className="wr-paired__row">
                  <span className="wr-paired__fill is-v" style={{ width: `${Math.max(2, (x.sessions / max) * 100)}%` }} />
                  <b dir="ltr">{x.sessions}</b>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/* ---------- عارض الصور بملء الشاشة مع تقليب السلايدر ---------- */
function Lightbox({ state, onClose, onChange }) {
  useEffect(() => {
    if (!state) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' && state.slides.length > 1) {
        onChange((state.index - 1 + state.slides.length) % state.slides.length);
      } else if (e.key === 'ArrowLeft' && state.slides.length > 1) {
        onChange((state.index + 1) % state.slides.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, onClose, onChange]);

  if (!state) return null;
  const { slides, index } = state;
  const cur = slides[index] || slides[0];
  const multi = slides.length > 1;

  return (
    <div className="wr-lightbox" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="wr-lightbox__inner" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="wr-lightbox__close" onClick={onClose} aria-label="إغلاق">×</button>
        {multi && (
          <>
            <button
              type="button"
              className="wr-lightbox__nav wr-lightbox__nav--prev"
              onClick={() => onChange((index - 1 + slides.length) % slides.length)}
              aria-label="الصورة السابقة"
            >›</button>
            <button
              type="button"
              className="wr-lightbox__nav wr-lightbox__nav--next"
              onClick={() => onChange((index + 1) % slides.length)}
              aria-label="الصورة التالية"
            >‹</button>
          </>
        )}
        <img src={cur.src} alt={cur.caption} />
        <div className="wr-lightbox__foot">
          <p>{cur.caption}</p>
          {multi && <span dir="ltr">{index + 1} / {slides.length}</span>}
        </div>
      </div>
    </div>
  );
}

/* ---------- نافذة القفز الذكي والبحث السريع في فصول التقرير ---------- */
function QuickJumpModal({ onClose, toc, activeId, onJump }) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    const id = setTimeout(() => inputRef.current?.focus(), 40);
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(id); window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  const q = query.trim();
  const filtered = toc.filter((t) => !q || t.label.includes(q) || t.num.includes(q) || t.keywords?.includes(q));

  return (
    <div className="wr-jump-backdrop" role="dialog" aria-modal="true" aria-label="التنقل الذكي في التقرير" onClick={onClose}>
      <div className="wr-jump" onClick={(e) => e.stopPropagation()}>
        <div className="wr-jump__head">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
          </svg>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن فصل أو موضوع (مثلاً: التنين البحري، سقوبين، قويق، الزلازل)…"
          />
          <button type="button" className="wr-jump__esc" onClick={onClose}>ESC</button>
        </div>
        <div className="wr-jump__list">
          {filtered.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`wr-jump__item${t.group ? ' is-group' : ''}${activeId === t.id ? ' is-on' : ''}`}
              onClick={() => { onJump(t.id); onClose(); }}
            >
              <span className="wr-jump__num" dir="ltr">{t.num || '•'}</span>
              <span className="wr-jump__lbl">{t.label}</span>
              {(t.id === 'executive' || t.id === 'sec-1-2') && <span className="wr-jump__vbadge">فيديو</span>}
            </button>
          ))}
          {filtered.length === 0 && <p className="wr-jump__empty">لا توجد أقسام مطابقة لبحثك.</p>}
        </div>
      </div>
    </div>
  );
}

/* ==================== الصفحة الرئيسية لتقرير تشرين الثاني 2026 ==================== */
export default function OprNov2026Report({ onBack }) {
  const [basemap, setBasemap] = useState(null);
  const [activeId, setActiveId] = useState('overview-kpi');
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const [lightbox, setLightbox] = useState(null);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navItems = useMemo(() => D.toc.filter((t) => !t.group), []);
  const activeIdx = useMemo(() => Math.max(0, navItems.findIndex((t) => t.id === activeId)), [navItems, activeId]);
  const activeItem = navItems[activeIdx] || navItems[0];

  useEffect(() => {
    let alive = true;
    getData('basemap').then((b) => { if (alive) setBasemap(b); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  /* اختصار لوحة المفاتيح Ctrl+K للقفز الذكي */
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setJumpOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* شريط تقدم القراءة + Scroll-Spy ذكي */
  useEffect(() => {
    const ids = D.toc.map((t) => t.id);
    const onScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      setProgress(Math.min(100, Math.max(0, Math.round((window.scrollY / maxScroll) * 100))));

      const offset = 150;
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= offset) current = id;
      }
      setActiveId(current);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const jumpTo = useCallback((id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setDrawerOpen(false);
  }, []);

  const copyLink = useCallback(async (sectionId = null) => {
    const base = `${window.location.origin}${window.location.pathname}#/reports/${D.id}`;
    const url = sectionId ? `${base}?s=${sectionId}` : base;
    try {
      await navigator.clipboard.writeText(url);
      if (!sectionId) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      }
    } catch {
      window.prompt('انسخ رابط التقرير:', url);
    }
  }, []);

  /* فتح القسم مباشرة عند وجود معامل ?s= في الرابط */
  useEffect(() => {
    const m = window.location.hash.match(/[?&]s=([^&]+)/);
    if (m?.[1]) {
      setTimeout(() => jumpTo(decodeURIComponent(m[1])), 260);
    }
  }, [jumpTo]);

  return (
    <div className="wr wr--v2">
      {/* شريط تقدّم القراءة الذكي */}
      <div className="wr-progress" aria-hidden="true">
        <div className="wr-progress__bar" style={{ width: `${progress}%` }} />
      </div>

      {/* شريط علوي ثابت للتنقل والمشاركة */}
      <div className="wr-topbar">
        <div className="wr-topbar__inner">
          <button type="button" className="wr-btn wr-btn--ghost" onClick={onBack}>
            <Icon name="arrowLeft" size={16} />
            <span>مكتبة التقارير</span>
          </button>
          <div className="wr-topbar__title">
            <span>{D.title}</span>
            <b>{D.month}</b>
          </div>
          <div className="wr-topbar__actions">
            <button type="button" className="wr-btn wr-btn--jump" onClick={() => setJumpOpen(true)} title="بحث وقفز سريع (Ctrl+K)">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
              </svg>
              <span>تنقّل سريع</span>
              <kbd dir="ltr">Ctrl K</kbd>
            </button>
            <button type="button" className="wr-btn wr-btn--share" onClick={() => copyLink()}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
                <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
              </svg>
              <span>{copied ? 'تم نسخ الرابط' : 'مشاركة'}</span>
            </button>
            <button type="button" className="wr-btn wr-btn--print" onClick={() => window.print()}>
              <Icon name="print" size={16} />
              <span>طباعة PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* غلاف سينمائي مطوّر */}
      <header className="wr-hero wr-hero--v2">
        <div className="wr-hero__bg" style={{ backgroundImage: `url(${D.coverPhoto})` }} aria-hidden="true" />
        <div className="wr-hero__scrim" aria-hidden="true" />
        <div className="wr-hero__inner">
          <div className="wr-hero__brand">
            <img src="/emblem-white.svg" alt="" className="wr-hero__emblem" />
            <div>
              <p className="wr-hero__eyebrow">{D.eyebrow}</p>
              <span className="wr-hero__badge">تقرير شهري تفاعلي · 27 صورة ميدانية · توثيق مرئي</span>
            </div>
          </div>
          <h1 className="wr-hero__title">
            {D.title}
            <span>{D.month}</span>
          </h1>
          <p className="wr-hero__lead">{D.executive.lead}</p>
          <div className="wr-hero__stats">
            <div>
              <strong dir="ltr"><AnimNum value={D.totalResponses} /></strong>
              <span>إجمالي عمليات الاستجابة</span>
            </div>
            <div>
              <strong dir="ltr"><AnimNum value={D.totalRescued} /></strong>
              <span>شخص تم إنقاذهم ومساعدتهم</span>
            </div>
            <div>
              <strong dir="ltr"><AnimNum value={D.totalRecovered} /></strong>
              <span>جثمان تم انتشالهم ونقلهم</span>
            </div>
            <div>
              <strong dir="ltr">14</strong>
              <span>محافظة سورية مغطّاة</span>
            </div>
          </div>
          <div className="wr-hero__cta">
            <button type="button" className="wr-cta-primary" onClick={() => jumpTo('overview-kpi')}>
              ابدأ استعراض التقرير ↓
            </button>
            <button type="button" className="wr-cta-secondary" onClick={() => jumpTo('video-waterspout')}>
              ▶ مشاهدة المناورة الميدانية الكبرى
            </button>
          </div>
        </div>
      </header>

      {/* الهيكل الرئيسي: متصفح ذكي جانبي + محتوى التقرير */}
      <div className="wr-body">
        <aside className="wr-toc wr-toc--v2" aria-label="فهرس التقرير الذكي">
          <div className="wr-toc__head">
            <span className="wr-toc__title">مُتصفّح التقرير</span>
            <span className="wr-toc__pct" dir="ltr">{progress}%</span>
          </div>
          <div className="wr-toc__meter" aria-hidden="true">
            <i style={{ width: `${progress}%` }} />
          </div>
          <nav>
            {D.toc.map((t) => {
              const hasVid = t.id === 'executive' || t.id === 'sec-1-2';
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`wr-toc__item${t.group ? ' is-group' : ''}${activeId === t.id ? ' is-on' : ''}`}
                  onClick={() => jumpTo(t.id)}
                >
                  {t.num && <b dir="ltr">{t.num}</b>}
                  <span className="wr-toc__lbl">{t.label}</span>
                  {hasVid && <em className="wr-toc__vdot" title="يحتوي فيديو">▶</em>}
                </button>
              );
            })}
          </nav>
        </aside>

        <main className="wr-main">
          {/* مؤشر الاستجابات الرئيسية */}
          <Reveal>
            <section id="overview-kpi" className="wr-sec">
              <SectionHead id="overview-kpi" title={`مؤشر الاستجابات الرئيسية خلال شهر ${D.month}`} onCopySection={copyLink} />
              <div className="wr-kpi-grid">
                {D.keyIndex.map((k) => (
                  <article key={k.label} className={`wr-kpi wr-kpi--${k.tone}`}>
                    <div className="wr-kpi__top">
                      <strong className="wr-kpi__num" dir="ltr"><AnimNum value={k.value} /></strong>
                      <span className={`wr-kpi__delta is-${k.tone}`} dir="ltr">{k.delta}</span>
                    </div>
                    <h3 className="wr-kpi__label">{k.label}</h3>
                    <div className="wr-kpi__foot">
                      <span>نسبتها من الإجمالي</span>
                      <b dir="ltr">{k.share}</b>
                    </div>
                    {k.sub && <p className="wr-kpi__sub">{k.sub}</p>}
                  </article>
                ))}
              </div>
            </section>
          </Reveal>

          {/* الملخص التنفيذي + المناورة الميدانية الكبرى (فيديو + سلايدر) */}
          <Reveal>
            <section id="executive" className="wr-sec">
              <SectionHead id="executive" title="الملخص التنفيذي وأبرز الحوادث" hasVideo onCopySection={copyLink} />
              <p className="wr-prose wr-prose--lead">{D.executive.lead}</p>
              <p className="wr-prose">{D.executive.p2}</p>

              <LollipopChart
                title="الشكل (1) أعداد الاستجابات حسب النوع"
                items={D.executive.byType}
              />

              <SyriaChoropleth
                basemap={basemap}
                data={D.executive.byGov}
                title="الشكل (2) التوزع الجغرافي لأعداد الاستجابات حسب المحافظات"
              />
              <p className="wr-prose">{D.executive.govNote}</p>

              <div className="wr-cross-grid">
                {D.executive.crossPills.map((c) => (
                  <div key={c.label} className="wr-cross">
                    <strong dir="ltr">{c.value}</strong>
                    <span>{c.label}</span>
                    <small>{c.sub}</small>
                  </div>
                ))}
              </div>

              {/* إبراز المناورة الميدانية الكبرى: الشاهقة البحرية (التنين البحري) */}
              <div id="video-waterspout" className="wr-spotlight">
                <span className="wr-spotlight__kicker">الحدث الميداني الأبرز خلال الشهر</span>
                <h3 className="wr-spotlight__title">المناورة الميدانية لمحاكاة الاستجابة لظاهرة الشاهقة البحرية (التنين البحري)</h3>
                <p className="wr-prose">{D.executive.drillText}</p>
                <YouTubeShowcase video={D.videos.waterspout} />
                <PhotoSlider slides={D.executive.drillSlides} onZoom={setLightbox} title="صور المناورة الميدانية للشاهقة البحرية" />
              </div>

              <h3 className="wr-subhead">أبرز الحوادث الميدانية خلال شهر {D.month}</h3>
              <div className="wr-highlights">
                {D.executive.highlights.map((h) => (
                  <article key={h.tag} className={`wr-hi wr-hi--${h.tone}`}>
                    <span className="wr-hi__tag">{h.tag}</span>
                    <p>{h.text}</p>
                  </article>
                ))}
              </div>
            </section>
          </Reveal>

          {/* القسم 1: عمليات الاستجابة */}
          <div id="sec-1" className="wr-chapter">
            <span className="wr-chapter__num" dir="ltr">01</span>
            <div>
              <h2>عمليات الاستجابة</h2>
              <p>الاستجابة للهجمات والحوادث الأمنية، الإطفاء، الإنقاذ البارد، حوادث المرور والغرق، الإسعاف، وسم الأماكن الخطرة وقوافل العودة.</p>
            </div>
          </div>

          {/* 1.1 */}
          <Reveal>
            <section id="sec-1-1" className="wr-sec">
              <SectionHead id="sec-1-1" num="1.1" title="الاستجابة للهجمات والحوادث الأمنية" onCopySection={copyLink} />
              <p className="wr-prose">{D.sec11.intro}</p>
              <CompareTable rows={D.sec11.compare} />
              <p className="wr-prose">{D.sec11.analysis}</p>
              <HorizontalBars title="الشكل (3) توزع الاستجابات حسب نوع الانفجار والحادث" items={D.sec11.types} tone="red" />
              <PhotoSlider slides={D.sec11.slides} onZoom={setLightbox} />
            </section>
          </Reveal>

          {/* 1.2 عمليات الإطفاء + فيديو حريق معمل الإسفنج في سقوبين */}
          <Reveal>
            <section id="sec-1-2" className="wr-sec">
              <SectionHead id="sec-1-2" num="1.2" title="عمليات الإطفاء" hasVideo onCopySection={copyLink} />
              <p className="wr-prose">{D.sec12.intro}</p>
              <CompareTable rows={D.sec12.compare} />
              <p className="wr-prose">{D.sec12.analysis}</p>

              <YouTubeShowcase video={D.videos.saqoubinFire} />
              <PhotoSlider slides={D.sec12.slides} onZoom={setLightbox} title="صور عمليات الإطفاء" />

              <HorizontalBars title="الشكل (4) أسباب الحرائق (المعروفة السبب: 549 حريقاً)" items={D.sec12.causes} tone="gold" />
              <p className="wr-prose">{D.sec12.causesNote}</p>

              <HorizontalBars title="الشكل (5) توزع الحرائق حسب المحافظات" items={D.sec12.byGov} tone="forest" />
              <p className="wr-prose">{D.sec12.burnedNote}</p>
            </section>
          </Reveal>

          {/* 1.3 الإنقاذ البارد */}
          <Reveal>
            <section id="sec-1-3" className="wr-sec">
              <SectionHead id="sec-1-3" num="1.3" title="عمليات الإنقاذ البارد" onCopySection={copyLink} />
              <p className="wr-prose">{D.sec13.intro}</p>
              <CompareTable rows={D.sec13.compare} />
              <HorizontalBars title="الشكل (6) توزع عمليات الإنقاذ البارد حسب النوع" items={D.sec13.types} tone="forest" />
              <p className="wr-prose">{D.sec13.stories}</p>
              <ColumnChart title="توزع عمليات الإنقاذ البارد حسب المحافظات" items={D.sec13.byGov} />
            </section>
          </Reveal>

          {/* 1.4 حوادث المرور */}
          <Reveal>
            <section id="sec-1-4" className="wr-sec">
              <SectionHead id="sec-1-4" num="1.4" title="الاستجابة لحوادث المرور" onCopySection={copyLink} />
              <p className="wr-prose">{D.sec14.intro}</p>
              <CompareTable rows={D.sec14.compare} />

              <div className="wr-two-col">
                <DonutChart title="توزع المصابين في حوادث السير" total={660} unit="مصاب" items={D.sec14.injured} />
                <DonutChart title="توزع الوفيات في حوادث السير" total={27} unit="وفاة" items={D.sec14.deaths} />
              </div>

              <TrafficDumbbell title="الشكل (8) أكثر المناطق التي شهدت حوادث سير وضحايا" items={D.sec14.topAreas} />
              <PhotoSlider slides={D.sec14.slides} onZoom={setLightbox} title="صور الاستجابة لحوادث السير" />
            </section>
          </Reveal>

          {/* 1.5 حوادث الغرق */}
          <Reveal>
            <section id="sec-1-5" className="wr-sec">
              <SectionHead id="sec-1-5" num="1.5" title="الاستجابة لحوادث الغرق" onCopySection={copyLink} />
              <p className="wr-prose">{D.sec15.intro}</p>
              <CompareTable rows={D.sec15.compare} />
              <div className="wr-two-col">
                <DonutChart title="الشكل (9) توزع حالات الغرق حسب المكان" total={15} unit="حالة" items={D.sec15.locations} />
                <HorizontalBars title="الشكل (10) أسباب الغرق" items={D.sec15.causes} tone="gold" />
              </div>
              <PhotoSlider slides={D.sec15.slides} onZoom={setLightbox} />
            </section>
          </Reveal>

          {/* 1.6 عمليات الإسعاف */}
          <Reveal>
            <section id="sec-1-6" className="wr-sec">
              <SectionHead id="sec-1-6" num="1.6" title="عمليات الإسعاف" onCopySection={copyLink} />
              <p className="wr-prose">{D.sec16.intro}</p>
              <CompareTable rows={D.sec16.compare} />
              <DonutChart title="الشكل (11) مستفيدو الإسعاف حسب الفئة" total={1708} unit="مستفيد" items={D.sec16.beneficiaries} />
              <HorizontalBars
                title="الشكل (12) أنماط عمليات الإسعاف الأكثر شيوعاً (مع النسبة التراكمية)"
                items={D.sec16.patterns}
                tone="forest"
                extraCols={{ name: 'نمط الخدمة', bar: '', c1: 'العدد', c2: 'التراكمي' }}
              />
              <PhotoSlider slides={D.sec16.slides} onZoom={setLightbox} />
            </section>
          </Reveal>

          {/* 1.7 وسم الأماكن الخطرة */}
          <Reveal>
            <section id="sec-1-7" className="wr-sec">
              <SectionHead id="sec-1-7" num="1.7" title="وسم الأماكن الخطرة" onCopySection={copyLink} />
              <p className="wr-prose">{D.sec17.intro}</p>
              <CompareTable rows={D.sec17.compare} />
              <SyriaChoropleth
                basemap={basemap}
                data={D.sec17.byGov}
                title="الشكل (13) التوزع الجغرافي لعمليات وسم الأماكن الخطرة"
                unit="عملية وسم"
              />
            </section>
          </Reveal>

          {/* 1.8 الإجلاء وقوافل العودة */}
          <Reveal>
            <section id="sec-1-8" className="wr-sec">
              <SectionHead id="sec-1-8" num="1.8" title="عمليات الإجلاء وقوافل العودة" onCopySection={copyLink} />
              <p className="wr-prose">{D.sec18.intro}</p>
              <PhotoSlider slides={D.sec18.slides} onZoom={setLightbox} />
            </section>
          </Reveal>

          {/* القسم 2: تعزيز المرونة المجتمعية */}
          <div id="sec-2" className="wr-chapter">
            <span className="wr-chapter__num" dir="ltr">02</span>
            <div>
              <h2>تعزيز المرونة المجتمعية</h2>
              <p>الأعمال الخدمية، مشاريع الأنقاض ونهر قويق، التدريب والتوعية، الإغاثة الطارئة، التطوع، الحماية المدنية، المواد الخطرة، وإزالة مخلفات الحرب.</p>
            </div>
          </div>

          {/* 2.1 الأعمال الخدمية والأنقاض وقويق */}
          <Reveal>
            <section id="sec-2-1" className="wr-sec">
              <SectionHead id="sec-2-1" num="2.1" title="الأعمال الخدمية ومشاريع الأنقاض ونهر قويق" onCopySection={copyLink} />
              <p className="wr-prose">{D.sec21.intro}</p>
              <CompareTable rows={D.sec21.compare} />
              <ColumnChart title="الشكل (14) توزع الأعمال الخدمية وتعزيز المرونة المجتمعية حسب المحافظات" items={D.sec21.byGov} />
              <HorizontalBars title="الشكل (15) توزع الأعمال الخدمية بحسب قطاع الاستجابة" items={D.sec21.sectors} tone="forest" />
              <PhotoSlider slides={D.sec21.stormSlides} onZoom={setLightbox} title="صور الاستجابة للمنخفضات المطرية" />

              <h3 className="wr-subhead">مشروع إزالة الأنقاض «سبل» وإعادة التدوير</h3>
              <p className="wr-prose">{D.sec21.rubbleNote}</p>
              <HorizontalBars
                title={`الشكل (16) كمية الأنقاض المرحّلة ضمن مشروع إزالة الأنقاض — الإجمالي ${fmt(D.sec21.rubbleTotal)} م³`}
                items={D.sec21.rubbleByGov}
                tone="gold"
              />

              <h3 className="wr-subhead">مشروع الاستجابة لفيضان نهر قويق والسيحة</h3>
              <ProgressMeters title="الشكل (17) مؤشرات التقدم في مشروع السيحة (المنفّذ مقابل المخطط)" items={D.sec21.sihaProgress} />
              <PhotoSlider slides={D.sec21.rubbleSlides} onZoom={setLightbox} title="صور مشاريع الأنقاض ونهر قويق والسيحة" />
            </section>
          </Reveal>

          {/* 2.2 التدريب والتوعية */}
          <Reveal>
            <section id="sec-2-2" className="wr-sec">
              <SectionHead id="sec-2-2" num="2.2" title="التدريب العملياتي والتوعية" onCopySection={copyLink} />
              <p className="wr-prose">{D.sec22.intro}</p>
              <HorizontalBars title="الشكل (18) الدورات والتدريبات المنفذة (50 تدريباً · 1,267 مستفيداً)" items={D.sec22.trainings} tone="forest" />
              <PhotoSlider slides={D.sec22.slides} onZoom={setLightbox} />

              <h3 className="wr-subhead">توزع حملات التوعية المجتمعية حسب الموضوع (324 حملة · 16,659 مستفيداً)</h3>
              <div className="wr-table-wrap">
                <table className="wr-table">
                  <thead>
                    <tr>
                      <th>موضوع الحملة</th>
                      <th>عدد الحملات</th>
                      <th>عدد المستفيدين</th>
                      <th>متوسط المستفيدين للحملة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {D.sec22.campaigns.map((c) => (
                      <tr key={c.topic}>
                        <td className="wr-table__m">{c.topic}</td>
                        <td className="wr-table__n" dir="ltr">{fmt(c.sessions)}</td>
                        <td className="wr-table__n is-curr" dir="ltr">{fmt(c.people)}</td>
                        <td className="wr-table__n" dir="ltr">{fmt(c.avg)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </Reveal>

          {/* 2.3 الإغاثة الطارئة */}
          <Reveal>
            <section id="sec-2-3" className="wr-sec">
              <SectionHead id="sec-2-3" num="2.3" title="إدارة الإغاثة الطارئة" onCopySection={copyLink} />
              <p className="wr-prose">{D.sec23.intro}</p>
              <div className="wr-two-col">
                <HorizontalBars title="الشكل (19) توزع أعمال الإغاثة الطارئة حسب المحافظة" items={D.sec23.byGov} tone="forest" />
                <HorizontalBars title="الشكل (20) توزع أعمال الإغاثة حسب القطاع الإنساني" items={D.sec23.sectors} tone="gold" />
              </div>
              <PhotoSlider slides={D.sec23.slides} onZoom={setLightbox} />
              <HorizontalBars
                title="الشكل (21) أعداد الأسر المستفيدة والأنشطة حسب مقدمي الخدمة"
                items={D.sec23.providers}
                tone="forest"
                extraCols={{ name: 'مقدّم الخدمة', bar: '', c1: 'الأسر', c2: 'الأنشطة' }}
              />
            </section>
          </Reveal>

          {/* 2.4 التطوع */}
          <Reveal>
            <section id="sec-2-4" className="wr-sec">
              <SectionHead id="sec-2-4" num="2.4" title="إدارة التطوع" onCopySection={copyLink} />
              <p className="wr-prose">{D.sec24.intro}</p>
              <div className="wr-two-col">
                <HorizontalBars title="الشكل (22) المستفيدون من تدريبات المتطوعين (116)" items={D.sec24.trainings} tone="forest" />
                <HorizontalBars title="الشكل (23) المشاركون في الفعاليات المجتمعية (1,301)" items={D.sec24.activities} tone="gold" />
              </div>
            </section>
          </Reveal>

          {/* 2.5 الحماية المدنية */}
          <Reveal>
            <section id="sec-2-5" className="wr-sec">
              <SectionHead id="sec-2-5" num="2.5" title="إدارة الحماية المدنية" onCopySection={copyLink} />
              <p className="wr-prose">{D.sec25.intro}</p>
              <PhotoSlider slides={D.sec25.slides} onZoom={setLightbox} title="صور جولات الكشف الميداني للحماية المدنية" />
            </section>
          </Reveal>

          {/* 2.6 المواد الخطرة */}
          <Reveal>
            <section id="sec-2-6" className="wr-sec">
              <SectionHead id="sec-2-6" num="2.6" title="إدارة الاستجابة للمواد الخطرة" onCopySection={copyLink} />
              <p className="wr-prose">{D.sec26.intro}</p>
            </section>
          </Reveal>

          {/* 2.7 مخلفات الحرب والإزالة */}
          <Reveal>
            <section id="sec-2-7" className="wr-sec">
              <SectionHead id="sec-2-7" num="2.7" title="إدارة مخلفات الحرب والإزالة" onCopySection={copyLink} />
              <p className="wr-prose">{D.sec27.intro}</p>
              <CompareTable rows={D.sec27.compare} />
              <DonutChart title="الشكل (24) توزع أعمال المسح والإزالة حسب النوع" total={1170} unit="عملية" items={D.sec27.byKind} />
              <PairedBarChart title="الشكل (25) توزع عمليات المسح والإزالة وجلسات التوعية حسب المحافظة" items={D.sec27.byGov} />
              <PhotoSlider slides={D.sec27.slides} onZoom={setLightbox} title="صور إزالة مخلفات الحرب ومسح طريق دمشق – تدمر – دير الزور" />
            </section>
          </Reveal>

          {/* القسم 3: المراكز الوطنية والمساءلة */}
          <div id="sec-3" className="wr-chapter">
            <span className="wr-chapter__num" dir="ltr">03</span>
            <div>
              <h2>المراكز الوطنية وخدمات المتعاملين</h2>
              <p>المركز الوطني للأرصاد الجوية، المركز الوطني للزلازل، وخدمات المتعاملين والمساءلة المجتمعية.</p>
            </div>
          </div>

          <Reveal>
            <section id="sec-3-1" className="wr-sec">
              <SectionHead id="sec-3-1" num="3.1" title="المركز الوطني للأرصاد الجوية والمركز الوطني للزلازل" onCopySection={copyLink} />
              <h3 className="wr-subhead">المركز الوطني للأرصاد الجوية</h3>
              <ul className="wr-bullets">
                {D.sec3.meteo.map((m) => <li key={m}>{m}</li>)}
              </ul>

              <h3 className="wr-subhead">المركز الوطني للزلازل (100 هزة مسجلة)</h3>
              <p className="wr-prose">{D.sec3.quakeIntro}</p>
              <HorizontalBars title="الشكل (26) توزع الهزات المسجلة حسب الشدة (درجة ريختر)" items={D.sec3.quakeBands} tone="forest" />
              <p className="wr-prose">{D.sec3.quakeTech}</p>
              <PhotoSlider slides={D.sec3.quakeSlides} onZoom={setLightbox} title="خريطة الزلازل ومحطة الرصد الجديدة في طرطوس" />
            </section>
          </Reveal>

          <Reveal>
            <section id="sec-3-3" className="wr-sec">
              <SectionHead id="sec-3-3" num="3.3" title="خدمات المتعاملين والمساءلة المجتمعية" onCopySection={copyLink} />
              <p className="wr-prose">{D.sec3.accountability.intro}</p>
              <div className="wr-status-row">
                {D.sec3.accountability.statuses.map((s) => (
                  <div key={s.label} className={`wr-stat-pill is-${s.tone}`}>
                    <strong dir="ltr">{s.value}</strong>
                    <span>{s.label}</span>
                  </div>
                ))}
              </div>
              <HorizontalBars title="الشكل (29) توزع الشكاوى والمقترحات حسب التصنيف (%)" items={D.sec3.accountability.categories} tone="gold" />
            </section>
          </Reveal>

          {/* الخلاصة والتوصيات التشغيلية */}
          <Reveal>
            <section id="sec-conclusion" className="wr-sec wr-sec--end">
              <SectionHead id="sec-conclusion" title="الخلاصة والتوصيات التشغيلية" onCopySection={copyLink} />
              <p className="wr-prose">{D.conclusion.intro}</p>

              <div className="wr-daily-band">
                <div><strong dir="ltr">{D.conclusion.dailyAvg}</strong><span>المتوسط اليومي للاستجابات</span></div>
                <div><strong dir="ltr">{D.conclusion.dailyPeak}</strong><span>أعلى حصيلة في يوم واحد</span></div>
                <div><strong dir="ltr">{D.conclusion.dailyMin}</strong><span>أدنى حصيلة يومية (العطل الرسمية)</span></div>
              </div>

              <h3 className="wr-subhead">أكثر 15 مركز طوارئ نشاطاً خلال شهر {D.month}</h3>
              <div className="wr-table-wrap">
                <table className="wr-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>مركز الطوارئ</th>
                      <th>المحافظة</th>
                      <th>العمليات المنفذة</th>
                      <th>المستفيدون / المساعدة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {D.conclusion.topCenters.map((c) => (
                      <tr key={c.rank}>
                        <td className="wr-table__n" dir="ltr">{c.rank}</td>
                        <td className="wr-table__m">{c.name}</td>
                        <td>{c.gov}</td>
                        <td className="wr-table__n is-curr" dir="ltr">{fmt(c.ops)}</td>
                        <td className="wr-table__n" dir="ltr">{fmt(c.people)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3 className="wr-subhead">أبرز النتائج التشغيلية</h3>
              <ul className="wr-bullets">
                {D.conclusion.findings.map((f) => <li key={f}>{f}</li>)}
              </ul>

              <h3 className="wr-subhead">التوصيات التشغيلية</h3>
              <ol className="wr-recs">
                {D.conclusion.recommendations.map((r, i) => (
                  <li key={r}>
                    <span className="wr-recs__n" dir="ltr">{String(i + 1).padStart(2, '0')}</span>
                    <p>{r}</p>
                  </li>
                ))}
              </ol>

              <footer className="wr-motto">
                <strong>معاً نحو جاهزية أعلى، واستجابة أسرع، ومجتمعات أكثر أماناً</strong>
                <span>{D.eyebrow} — {D.month}</span>
              </footer>
            </section>
          </Reveal>
        </main>
      </div>

      {/* شريط التنقل الذكي العائم (Smart Floating Navigator Dock) */}
      <div className="wr-dock" role="region" aria-label="التنقل الذكي السريع">
        <button
          type="button"
          className="wr-dock__btn"
          disabled={activeIdx <= 0}
          onClick={() => activeIdx > 0 && jumpTo(navItems[activeIdx - 1].id)}
          title="القسم السابق"
          aria-label="القسم السابق"
        >↑</button>

        <button
          type="button"
          className="wr-dock__current"
          onClick={() => setDrawerOpen((v) => !v)}
          title="فتح فهرس الفصول"
        >
          <span className="wr-dock__dot" />
          <span className="wr-dock__lbl">{activeItem?.num ? `${activeItem.num} · ` : ''}{activeItem?.label}</span>
          <span className="wr-dock__pct" dir="ltr">{progress}%</span>
        </button>

        <button
          type="button"
          className="wr-dock__btn"
          disabled={activeIdx >= navItems.length - 1}
          onClick={() => activeIdx < navItems.length - 1 && jumpTo(navItems[activeIdx + 1].id)}
          title="القسم التالي"
          aria-label="القسم التالي"
        >↓</button>

        <button
          type="button"
          className="wr-dock__btn wr-dock__btn--search"
          onClick={() => setJumpOpen(true)}
          title="بحث وقفز سريع"
          aria-label="بحث وقفز سريع"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
          </svg>
        </button>
      </div>

      {/* درج الفهرس السفلي للجوال والأجهزة اللوحية */}
      {drawerOpen && (
        <div className="wr-drawer-backdrop" onClick={() => setDrawerOpen(false)}>
          <div className="wr-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="wr-drawer__head">
              <strong>فهرس التقرير ({progress}%)</strong>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="إغلاق">×</button>
            </div>
            <div className="wr-drawer__list">
              {D.toc.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`wr-drawer__item${t.group ? ' is-group' : ''}${activeId === t.id ? ' is-on' : ''}`}
                  onClick={() => jumpTo(t.id)}
                >
                  {t.num && <b dir="ltr">{t.num}</b>}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {jumpOpen && (
        <QuickJumpModal
          onClose={() => setJumpOpen(false)}
          toc={D.toc}
          activeId={activeId}
          onJump={jumpTo}
        />
      )}

      <Lightbox
        state={lightbox}
        onClose={() => setLightbox(null)}
        onChange={(nextIdx) => setLightbox((prev) => (prev ? { ...prev, index: nextIdx } : null))}
      />
    </div>
  );
}
