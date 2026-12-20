import { useMemo, useState } from 'react';

/*
  تبويب «حالة الآليات والجاهزية الفعلية» داخل كل مركز.
  يحفظ البيانات محلياً لكل مركز مع مؤشر جاهزية حي، جاهز للربط المباشر بجدول Supabase لاحقاً.
*/

const STORE_KEY = 'medsp.centers.fleet.v1';

const VEHICLES = [
  { key: 'ambulance', label: 'سيارات الإسعاف' },
  { key: 'fire', label: 'سيارات الإطفاء' },
  { key: 'tanker', label: 'صهاريج المياه' },
  { key: 'rescue', label: 'آليات الإنقاذ والمعدات الثقيلة' },
];

const SUPPLIES = [
  { key: 'fuel', label: 'الوقود' },
  { key: 'water', label: 'المياه' },
  { key: 'medical', label: 'معدات الإسعاف' },
  { key: 'fireGear', label: 'معدات الإطفاء والفوم' },
];

const SUPPLY_LEVELS = [
  { key: 'ok', label: 'متوفر', cls: 'high' },
  { key: 'low', label: 'منخفض', cls: 'medium' },
  { key: 'empty', label: 'نافد', cls: 'watch' },
];

function emptyRecord() {
  const vehicles = {};
  for (const v of VEHICLES) vehicles[v.key] = { ready: 0, maintenance: 0, down: 0 };
  const supplies = {};
  for (const s of SUPPLIES) supplies[s.key] = 'ok';
  return {
    vehicles,
    dutyCrew: 0,
    supplies,
    notes: '',
    updatedAt: '',
  };
}

function loadAll() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function saveCenter(centerName, rec) {
  const all = loadAll();
  all[centerName] = rec;
  localStorage.setItem(STORE_KEY, JSON.stringify(all));
}

function computeFleetReadiness(rec) {
  let ready = 0; let maint = 0; let down = 0;
  for (const v of VEHICLES) {
    const row = rec.vehicles?.[v.key] || {};
    ready += Number(row.ready) || 0;
    maint += Number(row.maintenance) || 0;
    down += Number(row.down) || 0;
  }
  const total = ready + maint + down;
  const pct = total > 0 ? Math.round((ready / total) * 100) : null;
  const lowSupplies = SUPPLIES.filter((s) => rec.supplies?.[s.key] === 'low').length;
  const emptySupplies = SUPPLIES.filter((s) => rec.supplies?.[s.key] === 'empty').length;

  let status = 'medium';
  let label = 'غير محدّث بعد';
  if (total > 0 || rec.dutyCrew > 0 || rec.updatedAt) {
    if (emptySupplies > 0 || (pct != null && pct < 50)) {
      status = 'watch';
      label = 'حرج — يحتاج دعم فوري';
    } else if (lowSupplies > 0 || (pct != null && pct < 80)) {
      status = 'medium';
      label = 'جاهزية جزئية';
    } else {
      status = 'high';
      label = 'جاهز بالكامل';
    }
  }
  return { ready, maint, down, total, pct, lowSupplies, emptySupplies, status, label };
}

export default function CenterFleetPanel({ centerName, canEdit = false }) {
  const [record, setRecord] = useState(() => {
    const saved = loadAll()[centerName];
    return saved ? { ...emptyRecord(), ...saved } : emptyRecord();
  });
  const [savedMsg, setSavedMsg] = useState('');

  const stats = useMemo(() => computeFleetReadiness(record), [record]);

  const setVehicle = (vKey, field, raw) => {
    const val = Math.max(0, Math.min(999, Number(raw) || 0));
    setRecord((prev) => ({
      ...prev,
      vehicles: {
        ...prev.vehicles,
        [vKey]: { ...(prev.vehicles?.[vKey] || {}), [field]: val },
      },
    }));
    setSavedMsg('');
  };

  const setSupply = (sKey, val) => {
    setRecord((prev) => ({
      ...prev,
      supplies: { ...prev.supplies, [sKey]: val },
    }));
    setSavedMsg('');
  };

  const handleSave = (e) => {
    e.preventDefault();
    const next = { ...record, updatedAt: new Date().toISOString() };
    saveCenter(centerName, next);
    setRecord(next);
    setSavedMsg('تم حفظ حالة الآليات والجاهزية بنجاح.');
  };

  const handleReset = () => {
    const next = emptyRecord();
    saveCenter(centerName, next);
    setRecord(next);
    setSavedMsg('تم مسح القيم المحفوظة لهذا المركز.');
  };

  const fmtUpdated = record.updatedAt
    ? new Date(record.updatedAt).toLocaleString('ar-SY', { dateStyle: 'medium', timeStyle: 'short' })
    : 'لم يُحدّث بعد';

  return (
    <form className="fleet" onSubmit={handleSave}>
      <div className="centers__note">
        <span>
          <strong>ملاحظة التخزين:</strong> تُحفظ تحديثات الجاهزية حالياً في المتصفح المحلي لكل مركز (جاهز للربط المباشر بقاعدة بيانات Supabase عند اعتماد الجدول الرسمي).
          {!canEdit && ' — العرض الحالي للقراءة فقط (التعديل متاح للمدراء والمشرفين).'}
        </span>
      </div>

      <div className="centers__kpis">
        <div className="centers__kpi">
          <span className="centers__kpi-label">حالة الجاهزية الفعلية</span>
          <strong className="centers__kpi-value" style={{ fontSize: '1.15rem' }}>
            <span className={`readiness-badge readiness-badge--${stats.status}`}>{stats.label}</span>
          </strong>
          <span className="centers__kpi-sub">آخر تحديث: {fmtUpdated}</span>
        </div>
        <div className="centers__kpi">
          <span className="centers__kpi-label">نسبة جاهزية الآليات</span>
          <strong className="centers__kpi-value" dir="ltr">
            {stats.pct != null ? `${stats.pct}%` : '—'}
          </strong>
          <span className="centers__kpi-sub">
            {stats.ready} شغّالة من أصل {stats.total} آلية
          </span>
        </div>
        <div className="centers__kpi">
          <span className="centers__kpi-label">صيانة / معطّلة</span>
          <strong className="centers__kpi-value" dir="ltr">
            {stats.maint} / {stats.down}
          </strong>
          <span className="centers__kpi-sub">آليات خارج الخدمة مؤقتاً أو كلياً</span>
        </div>
        <div className="centers__kpi">
          <span className="centers__kpi-label">عدد المناوبين اليوم</span>
          <strong className="centers__kpi-value" dir="ltr">{record.dutyCrew || 0}</strong>
          <span className="centers__kpi-sub">الكادر المتاح للاستجابة</span>
        </div>
      </div>

      <div className="centers__card">
        <div className="centers__card-head">
          <h3>حالة الآليات</h3>
          <span>أدخل عدد الآليات حسب الحالة</span>
        </div>
        <div className="centers__table-wrap">
          <table className="centers__table fleet__table">
            <thead>
              <tr>
                <th>نوع الآلية</th>
                <th>شغّالة / جاهزة</th>
                <th>قيد الصيانة</th>
                <th>معطّلة</th>
                <th>الإجمالي</th>
              </tr>
            </thead>
            <tbody>
              {VEHICLES.map((v) => {
                const row = record.vehicles?.[v.key] || { ready: 0, maintenance: 0, down: 0 };
                const rowTotal = (Number(row.ready) || 0) + (Number(row.maintenance) || 0) + (Number(row.down) || 0);
                return (
                  <tr key={v.key} style={{ cursor: 'default' }}>
                    <td><strong>{v.label}</strong></td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        max="999"
                        className="centers__input fleet__num"
                        value={row.ready}
                        disabled={!canEdit}
                        onChange={(e) => setVehicle(v.key, 'ready', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        max="999"
                        className="centers__input fleet__num"
                        value={row.maintenance}
                        disabled={!canEdit}
                        onChange={(e) => setVehicle(v.key, 'maintenance', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        max="999"
                        className="centers__input fleet__num"
                        value={row.down}
                        disabled={!canEdit}
                        onChange={(e) => setVehicle(v.key, 'down', e.target.value)}
                      />
                    </td>
                    <td dir="ltr"><strong>{rowTotal}</strong></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="centers__grid">
        <div className="centers__card">
          <div className="centers__card-head">
            <h3>حالة الوقود والمياه والتجهيزات</h3>
            <span>اختر مستوى التوفر</span>
          </div>
          <div className="fleet__supplies">
            {SUPPLIES.map((s) => (
              <div className="fleet__supply-row" key={s.key}>
                <span className="fleet__supply-label">{s.label}</span>
                <div className="fleet__levels">
                  {SUPPLY_LEVELS.map((lv) => {
                    const active = record.supplies?.[s.key] === lv.key;
                    return (
                      <button
                        key={lv.key}
                        type="button"
                        disabled={!canEdit}
                        className={`fleet__level fleet__level--${lv.cls}${active ? ' is-on' : ''}`}
                        onClick={() => setSupply(s.key, lv.key)}
                      >
                        {lv.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="centers__card">
          <div className="centers__card-head">
            <h3>المناوبون والملاحظات الميدانية</h3>
            <span>تحديث سريع</span>
          </div>
          <div className="centers__field">
            <label htmlFor="fleet-crew">عدد المناوبين اليوم</label>
            <input
              id="fleet-crew"
              type="number"
              min="0"
              max="999"
              className="centers__input"
              value={record.dutyCrew}
              disabled={!canEdit}
              onChange={(e) => {
                setRecord((prev) => ({ ...prev, dutyCrew: Math.max(0, Math.min(999, Number(e.target.value) || 0)) }));
                setSavedMsg('');
              }}
            />
          </div>
          <div className="centers__field">
            <label htmlFor="fleet-notes">ملاحظات الأعطال أو الاحتياجات العاجلة</label>
            <textarea
              id="fleet-notes"
              rows={3}
              className="centers__input fleet__textarea"
              placeholder="مثال: سيارة الإطفاء رقم 2 تحتاج قطعة غيار مضخة..."
              value={record.notes}
              disabled={!canEdit}
              onChange={(e) => {
                setRecord((prev) => ({ ...prev, notes: e.target.value }));
                setSavedMsg('');
              }}
            />
          </div>
        </div>
      </div>

      {canEdit && (
        <div className="fleet__actions">
          <button type="submit" className="fleet__save">حفظ حالة الجاهزية</button>
          <button type="button" className="centers__reset" onClick={handleReset}>إعادة تعيين</button>
          {savedMsg && <span className="fleet__saved">{savedMsg}</span>}
        </div>
      )}
    </form>
  );
}
