/*
  شاشات العرض: كتالوج الشرائح وإعداداتها الافتراضية.
  ملف مشترك بين الخادم (server/screenHandler.js) ولوحة الإدارة (src/admin/ScreenPanel.jsx).
  لا يعتمد على أي مكتبة، فيعمل في Node وفي المتصفح.

  مبدأ الأمان: صفحة الشاشات عامة، لذلك يرسل الخادم أرقاماً مجمّعة فقط،
  ولا يرسل إلا الشرائح المفعّلة. لا سجلات تفصيلية ولا أسماء أشخاص.
*/

export const SLIDES = [
  { id: 'ops-total', group: 'العمليات', title: 'إجمالي العمليات', hint: 'إجمالي العمليات منذ تأسيس الوزارة، ومعه عدد عمليات الشهر الأخير.' },
  { id: 'ops-breakdown', group: 'العمليات', title: 'العمليات حسب النوع', hint: 'توزيع العمليات منذ تأسيس الوزارة على التصنيفات (يمكن إخفاء تصنيفات بعينها من الأسفل).' },
  { id: 'ops-govs', group: 'العمليات', title: 'العمليات حسب المحافظة', hint: 'المحافظات مرتبة حسب عدد العمليات منذ تأسيس الوزارة.' },
  { id: 'ops-impact', group: 'العمليات', title: 'الأثر الإنساني', hint: 'المستفيدون والإصابات والوفيات منذ تأسيس الوزارة.' },
  { id: 'ops-trend', group: 'العمليات', title: 'تطور العمليات شهرياً', hint: 'عدد العمليات في آخر 12 شهراً.' },
  { id: 'rubble-removed', group: 'إدارة الأنقاض', title: 'إجمالي الأنقاض المُزالة', hint: 'الكمية الكلية للأنقاض المُزالة (م³): الأعمال الخدمية لفرق الدفاع المدني مضافاً إليها المنفّذ في مشروع الترحيل.' },
  { id: 'rubble-progress', group: 'إدارة الأنقاض', title: 'إنجاز ترحيل الأنقاض', hint: 'الكمية المخطط لها والمنفّذة ونسبة الإنجاز، من التقرير المرحلي.' },
  { id: 'rubble-govs', group: 'إدارة الأنقاض', title: 'الترحيل حسب المحافظة', hint: 'المخطط له والمنفّذ في كل محافظة.' },
  { id: 'rubble-assessment', group: 'إدارة الأنقاض', title: 'كميات الأنقاض في سوريا', hint: 'عدد المواقع المقيّمة وإجمالي الكميات وأعلى المحافظات.' },
  { id: 'photo-traffic', group: 'صور من الميدان', title: 'حوادث السير (بالصورة)', hint: 'شريحة سينمائية: صورة من عمليات الاستجابة لحوادث السير، وعليها الأرقام التراكمية منذ تأسيس الوزارة.' },
  { id: 'photo-fire', group: 'صور من الميدان', title: 'الإطفاء (بالصورة)', hint: 'شريحة سينمائية: صورة من عمليات الإطفاء، وعليها الأرقام التراكمية منذ تأسيس الوزارة.' },
  { id: 'photo-ambulance', group: 'صور من الميدان', title: 'الإسعاف (بالصورة)', hint: 'شريحة سينمائية: صورة من عمليات الإسعاف، وعليها الأرقام التراكمية منذ تأسيس الوزارة.' },
  { id: 'photo-drowning', group: 'صور من الميدان', title: 'انتشال الغرقى (بالصورة)', hint: 'شريحة سينمائية: صورة من عمليات الغوص والانتشال، وعليها الأرقام التراكمية منذ تأسيس الوزارة.' },
  { id: 'national-day', group: 'مناسبات', title: 'اليوم الوطني', hint: 'شريحة احتفالية بشعار اليوم الوطني وشعاره النصّي، على هوية الشاشات.' },
  { id: 'message', group: 'رسالة', title: 'رسالة أو إعلان', hint: 'نص حر تكتبه أنت: خبر، إنجاز، أو مناسبة.' },
];

/* تصنيفات العمليات: التسمية في البيانات ← الاسم المعروض (كما في src/data/categories.js) */
export const OPS = [
  { op: 'عملية أطفاء', name: 'الإطفاء' },
  { op: 'إسعاف', name: 'الإسعاف' },
  { op: 'أعمال خدمية', name: 'الأعمال الخدمية' },
  { op: 'حادث سير', name: 'حوادث السير' },
  { op: 'انقاذ بارد', name: 'الإنقاذ البارد' },
  { op: 'انقاذ حيوان', name: 'إنقاذ الحيوان' },
  { op: 'إنتشال غريق', name: 'انتشال الغرقى' },
  { op: 'وسم أماكن خطرة', name: 'وسم الأماكن الخطرة' },
  { op: 'هجمات', name: 'الهجمات' },
  { op: 'إخلاء مدنيين', name: 'إخلاء المدنيين' },
];

/*
  شرائح الصور: صورة من الميدان خلفيةً، وعليها أرقام تصنيف واحد.
  لإضافة شريحة جديدة: صورة في public/screen/ + سطر هنا + سطر في SLIDES أعلاه.
  focus = موضع الصورة (object-position) حتى لا يُقصّ موضوعها.
*/
export const PHOTO_SLIDES = {
  'photo-fire': {
    op: 'عملية أطفاء', photo: 'screen/fire.jpg', focus: '50% 58%',
    kicker: 'الاستجابة للحرائق', noun: 'عملية إطفاء', caption: 'نفّذتها فرق الدفاع المدني منذ تأسيس الوزارة',
  },
  'photo-ambulance': {
    op: 'إسعاف', photo: 'screen/ambulance.jpg', focus: '50% 45%',
    kicker: 'الإسعاف والنقل الطبي', noun: 'عملية إسعاف', caption: 'نفّذتها فرق الدفاع المدني منذ تأسيس الوزارة',
  },
  'photo-drowning': {
    op: 'إنتشال غريق', photo: 'screen/drowning.jpg', focus: '35% 45%',
    kicker: 'الغوص والإنقاذ المائي', noun: 'عملية انتشال', caption: 'نفّذتها فرق الغوص منذ تأسيس الوزارة',
  },
  'photo-traffic': {
    op: 'حادث سير', photo: 'screen/traffic.jpg', focus: '50% 62%',
    kicker: 'الاستجابة لحوادث السير', noun: 'حادث سير', caption: 'استجابت لها فرق الدفاع المدني منذ تأسيس الوزارة',
  },
};

/* فترة البيانات المعروضة على الشاشات (تاريخ العملية، شاملة الطرفين) — null يعني آخر تاريخ في البيانات تلقائياً */
export const DATE_RANGE = { from: '2025-04-01', to: null };

export const GOVS = ['دمشق', 'ريف دمشق', 'حلب', 'حمص', 'حماة', 'اللاذقية', 'طرطوس', 'إدلب', 'درعا', 'السويداء', 'القنيطرة', 'دير الزور', 'الرقة', 'الحسكة'];

export const SLIDE_IDS = SLIDES.map((s) => s.id);

export const DEFAULT_CONFIG = {
  /* مدة كل شريحة بالثواني */
  interval: 15,
  /* ترتيب الشرائح وحالتها */
  slides: SLIDES.map((s) => ({ id: s.id, on: s.id !== 'message' && s.id !== 'national-day' })),
  /* تصنيفات العمليات المخفية (بالتسمية كما في البيانات) */
  hiddenOps: ['هجمات'],
  /* المحافظات المخفية من شرائح المحافظات */
  hiddenGovs: [],
  message: { title: '', text: '' },
  /* إيقاف كل الشاشات مؤقتاً (تعرض الشعار فقط) */
  paused: false,
};

/* دمج إعدادات محفوظة مع الافتراضي: شرائح جديدة تُضاف، والمحذوفة من الكتالوج تُهمل */
export function normalizeConfig(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const seen = new Set();
  const slides = [];
  for (const s of Array.isArray(c.slides) ? c.slides : []) {
    if (s && SLIDE_IDS.includes(s.id) && !seen.has(s.id)) { seen.add(s.id); slides.push({ id: s.id, on: !!s.on }); }
  }
  for (const d of DEFAULT_CONFIG.slides) if (!seen.has(d.id)) slides.push({ ...d });
  const n = Number(c.interval);
  const strs = (a, def) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string') : def);
  return {
    interval: Number.isFinite(n) ? Math.min(120, Math.max(5, Math.round(n))) : DEFAULT_CONFIG.interval,
    slides,
    hiddenOps: strs(c.hiddenOps, DEFAULT_CONFIG.hiddenOps),
    hiddenGovs: strs(c.hiddenGovs, DEFAULT_CONFIG.hiddenGovs),
    message: {
      title: String(c.message?.title ?? '').slice(0, 120),
      text: String(c.message?.text ?? '').slice(0, 600),
    },
    paused: !!c.paused,
  };
}
