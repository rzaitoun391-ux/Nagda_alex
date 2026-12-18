'use strict';

/* ============================================================================
 * NAGDA (نجدة) — data.js
 * البيانات الثابتة، الـ 47 منطقة بالإسكندرية، العنوان الذكي، وفحص الرقم القومي
 * ============================================================================ */

/* ==================== 1) أدوات أساسية ومساعدة ==================== */
function $(id) { return document.getElementById(id); }

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function jsArg(s) {
  return String(s == null ? '' : s)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r?\n/g, ' ');
}

function uid(p) {
  return (p || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

function tm() {
  try {
    return new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return new Date().toTimeString().slice(0, 5);
  }
}

function fmtSec(s) {
  s = Math.max(0, Math.floor(Number(s) || 0));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

function arToEnDigits(s) {
  return String(s || '').replace(/[٠-٩]/g, function (d) {
    return '٠١٢٣٤٥٦٧٨٩'.indexOf(d);
  });
}

function cleanPhone(p) {
  return arToEnDigits(p).replace(/[^\d+]/g, '');
}

function normPhoneKey(p) {
  var d = cleanPhone(p).replace(/^\+?20/, '').replace(/[^\d]/g, '');
  if (d.length === 10 && d[0] === '1') d = '0' + d;
  return d;
}

function isValidLatLng(lat, lng) {
  if (lat === null || lat === undefined || lng === null || lng === undefined) return false;
  var sl = String(lat).trim();
  var sg = String(lng).trim();
  if (!sl || !sg) return false;
  var la = Number(sl);
  var ln = Number(sg);
  return isFinite(la) && isFinite(ln) && la >= -90 && la <= 90 && ln >= -180 && ln <= 180;
}

/* حساب المسافة الجيوديسية بالكيلومتر باستخدام معادلة هافرسين (Haversine) */
function haversineKm(a, b, c, d) {
  if (!isValidLatLng(a, b) || !isValidLatLng(c, d)) return 0;
  var R = 6371;
  var r = Math.PI / 180;
  var dLat = (c - a) * r;
  var dLon = (d - b) * r;
  var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(a * r) * Math.cos(c * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}

/* تشفير محلي لرمز PIN الإدارة وولي الأمر */
function hashStr(s) {
  var str = 'nagda_salt_2026:' + String(s || '');
  var h1 = 0xdeadbeef ^ str.length;
  var h2 = 0x41c6ce57 ^ str.length;
  for (var i = 0; i < str.length; i++) {
    var ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return 'h' + (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

function isOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

var _toastT = null;
function toast(msg) {
  var el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(_toastT);
  _toastT = setTimeout(function () { el.classList.add('hidden'); }, 3200);
}

function copyTxt(t) {
  try {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(t).then(function () { toast('تم النسخ ✓'); });
    } else {
      var ta = document.createElement('textarea');
      ta.value = t;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      toast('تم النسخ ✓');
    }
  } catch (e) {
    toast('انسخي يدوياً');
  }
}

function fetchWithTimeout(url, opts, ms) {
  var ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  var t = ac ? setTimeout(function () { try { ac.abort(); } catch (e) {} }, ms || 10000) : null;
  var cfg = Object.assign({}, opts || {});
  if (ac) cfg.signal = ac.signal;
  return fetch(url, cfg).then(
    function (r) { if (t) clearTimeout(t); return r; },
    function (e) { if (t) clearTimeout(t); throw e; }
  );
}

function compressImgFile(file, maxW, q, cb) {
  var rd = new FileReader();
  rd.onload = function (ev) {
    var img = new Image();
    img.onload = function () {
      var w = img.width;
      var h = img.height;
      var mw = maxW || 720;
      if (w > mw) {
        h = Math.round(h * (mw / w));
        w = mw;
      }
      var c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      try { cb(c.toDataURL('image/jpeg', q || 0.72)); } catch (e) { cb(ev.target.result); }
    };
    img.onerror = function () { cb(''); };
    img.src = ev.target.result;
  };
  rd.onerror = function () { cb(''); };
  rd.readAsDataURL(file);
}

function logoSvg(sz) {
  sz = sz || 40;
  return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">' +
    '<rect width="120" height="120" rx="26" fill="#081120" stroke="#00e5ff" stroke-width="3"/>' +
    '<path d="M60 15 L91 28 C91 59 85 81 60 102 C35 81 29 59 29 28 Z" fill="#0f1d36" stroke="#ff6d00" stroke-width="4.5"/>' +
    '<path d="M24 72 C22 57 34 39 45 43 C53 46 57 54 62 59 C68 65 75 68 83 62 C91 56 97 40 93 31" fill="none" stroke="#ff9800" stroke-width="7.5" stroke-linecap="round"/>' +
    '<circle cx="60" cy="56" r="9" fill="#ffb300"/><circle cx="60" cy="56" r="4" fill="#fffde7"/></svg>';
}

/* ==================== 2) البيانات الثابتة ==================== */
var SERVICES = [
  { id: 'plumb', ic: '🚰', nm: 'سباكة طوارئ', base: 120 },
  { id: 'elec',  ic: '⚡', nm: 'كهرباء طوارئ', base: 130 },
  { id: 'lock',  ic: '🔑', nm: 'فتح أقفال',    base: 150 },
  { id: 'ac',    ic: '❄️', nm: 'تكييف وتبريد', base: 160 },
  { id: 'road',  ic: '🚗', nm: 'طوارئ طرق',    base: 200 }
];

var BLDG_TYPES = [
  'عمارة سكنية', 'برج سكني', 'فيلا', 'كومبوند',
  'محل تجاري', 'مكتب / شركة', 'مستشفى / عيادة', 'مدرسة / جامعة', 'أخرى'
];

var EMERGENCY_NUMS = [
  { n: '122', ic: '🚓', nm: 'شرطة النجدة' }, { n: '123', ic: '🚑', nm: 'الإسعاف' },
  { n: '180', ic: '🚒', nm: 'المطافئ' },     { n: '121', ic: '⚡', nm: 'الكهرباء' },
  { n: '129', ic: '🔥', nm: 'طوارئ الغاز' }, { n: '125', ic: '💧', nm: 'المياه' },
  { n: '128', ic: '🚦', nm: 'المرور' },      { n: '105', ic: '🏥', nm: 'الصحة' }
];

var EGY_GOVS = {
  '01': 'القاهرة', '02': 'الإسكندرية', '03': 'بورسعيد', '04': 'السويس',
  '11': 'دمياط', '12': 'الدقهلية', '13': 'الشرقية', '14': 'القليوبية',
  '15': 'كفر الشيخ', '16': 'الغربية', '17': 'المنوفية', '18': 'البحيرة',
  '19': 'الإسماعيلية', '21': 'الجيزة', '22': 'بني سويف', '23': 'الفيوم',
  '24': 'المنيا', '25': 'أسيوط', '26': 'سوهاج', '27': 'قنا',
  '28': 'أسوان', '29': 'الأقصر', '31': 'البحر الأحمر', '33': 'مطروح',
  '88': 'خارج الجمهورية'
};

var STATUS_AR = {
  awaiting_guardian: 'بانتظار موافقة ولي الأمر',
  pending_accept: 'بانتظار قبول الفني',
  accepted: 'قبل الفني (ينتظر التحرك)',
  moving: 'الفني في الطريق',
  done: 'مكتمل ✓',
  cancelled: 'ملغي',
  unassigned: 'بانتظار تعيين فني'
};

var STATUS_CLS = {
  awaiting_guardian: 'warn', pending_accept: 'warn', accepted: 'pri',
  moving: 'ok', done: 'ok', cancelled: 'red', unassigned: 'red'
};

/* الـ 47 منطقة بمحافظة الإسكندرية (WGS 84) */
var ALEX_AREAS = [
  { nm: 'سموحة', lat: 31.2156, lng: 29.9553 }, { nm: 'سيدي جابر', lat: 31.2194, lng: 29.9428 },
  { nm: 'محطة الرمل', lat: 31.2015, lng: 29.9010 }, { nm: 'بحري', lat: 31.2102, lng: 29.8828 },
  { nm: 'قايتباي والأنفوشي', lat: 31.2140, lng: 29.8856 }, { nm: 'المنشية', lat: 31.1984, lng: 29.8920 },
  { nm: 'العطارين', lat: 31.1966, lng: 29.9068 }, { nm: 'محرم بك', lat: 31.1917, lng: 29.9118 },
  { nm: 'كرموز', lat: 31.1862, lng: 29.8955 }, { nm: 'غيط العنب', lat: 31.1815, lng: 29.9045 },
  { nm: 'كوم الدكة', lat: 31.1972, lng: 29.9142 }, { nm: 'الأزاريطة', lat: 31.2061, lng: 29.9148 },
  { nm: 'الشاطبي', lat: 31.2108, lng: 29.9138 }, { nm: 'كامب شيزار', lat: 31.2142, lng: 29.9255 },
  { nm: 'الإبراهيمية', lat: 31.2151, lng: 29.9274 }, { nm: 'سبورتنج', lat: 31.2178, lng: 29.9322 },
  { nm: 'كليوباترا', lat: 31.2185, lng: 29.9366 }, { nm: 'مصطفى كامل', lat: 31.2280, lng: 29.9510 },
  { nm: 'رشدي', lat: 31.2330, lng: 29.9558 }, { nm: 'كفر عبده', lat: 31.2249, lng: 29.9546 },
  { nm: 'سابا باشا', lat: 31.2370, lng: 29.9560 }, { nm: 'ستانلي', lat: 31.2343, lng: 29.9465 },
  { nm: 'جليم', lat: 31.2419, lng: 29.9613 }, { nm: 'سان ستيفانو', lat: 31.2467, lng: 29.9699 },
  { nm: 'لوران', lat: 31.2478, lng: 29.9765 }, { nm: 'ثروت', lat: 31.2496, lng: 29.9800 },
  { nm: 'جناكليس', lat: 31.2428, lng: 29.9687 }, { nm: 'فلمنج', lat: 31.2356, lng: 29.9572 },
  { nm: 'باكوس', lat: 31.2338, lng: 29.9702 }, { nm: 'بولكلي', lat: 31.2330, lng: 29.9576 },
  { nm: 'فيكتوريا', lat: 31.2508, lng: 29.9862 }, { nm: 'السيوف', lat: 31.2430, lng: 29.9985 },
  { nm: 'سيدي بشر', lat: 31.2625, lng: 29.9905 }, { nm: 'ميامي', lat: 31.2677, lng: 29.9954 },
  { nm: 'العصافرة', lat: 31.2750, lng: 30.0050 }, { nm: 'المندرة', lat: 31.2810, lng: 30.0135 },
  { nm: 'المنتزه', lat: 31.2882, lng: 30.0190 }, { nm: 'المعمورة', lat: 31.2925, lng: 30.0320 },
  { nm: 'أبو قير', lat: 31.3208, lng: 30.0642 }, { nm: 'الورديان والقباري', lat: 31.1745, lng: 29.8690 },
  { nm: 'المكس', lat: 31.1532, lng: 29.8400 }, { nm: 'الدخيلة', lat: 31.1408, lng: 29.8190 },
  { nm: 'العجمي والبيطاش', lat: 31.1195, lng: 29.7860 }, { nm: 'الهانوفيل', lat: 31.1060, lng: 29.7660 },
  { nm: 'أبو يوسف', lat: 31.0890, lng: 29.7400 }, { nm: 'العامرية', lat: 31.0110, lng: 29.7880 },
  { nm: 'برج العرب الجديدة', lat: 30.8920, lng: 29.5750 }
];

/* ==================== 3) العنوان الذكي حسب نوع المبنى ==================== */
function bldgFieldSpec(bt) {
  var map = {
    'عمارة سكنية':    { nm: 'اسم العمارة',            no: 'رقم العمارة', tw: 'المدخل / البلوك',  fl: 'الدور', ft: 'رقم الشقة',   lm: 'علامة مميزة', showFt: true },
    'برج سكني':       { nm: 'اسم البرج',              no: 'رقم العقار',  tw: 'رقم / حرف البرج', fl: 'الدور', ft: 'رقم الشقة',   lm: 'علامة مميزة', showFt: true },
    'فيلا':           { nm: 'اسم الفيلا',             no: 'رقم الفيلا',  tw: 'القطعة / البوابة', fl: 'الدور', ft: '',            lm: 'علامة مميزة', showFt: false },
    'كومبوند':        { nm: 'اسم الكومبوند',          no: 'رقم المبنى',  tw: 'المجموعة / البوابة', fl: 'الدور', ft: 'رقم الوحدة', lm: 'علامة مميزة', showFt: true },
    'محل تجاري':      { nm: 'اسم المحل',              no: 'رقم المحل',   tw: 'المول / الممر',    fl: 'الدور', ft: '',            lm: 'علامة مميزة', showFt: false },
    'مكتب / شركة':    { nm: 'اسم الشركة',             no: 'رقم العقار',  tw: 'البرج / المبنى',   fl: 'الدور', ft: 'رقم المكتب',  lm: 'علامة مميزة', showFt: true },
    'مستشفى / عيادة': { nm: 'اسم المستشفى / العيادة', no: 'رقم العقار',  tw: 'الجناح / القسم',   fl: 'الدور', ft: 'رقم العيادة', lm: 'علامة مميزة', showFt: true },
    'مدرسة / جامعة':  { nm: 'اسم المدرسة / الجامعة',  no: 'رقم البوابة', tw: 'الكلية / المبنى',  fl: 'الدور', ft: 'رقم القاعة',  lm: 'علامة مميزة', showFt: true }
  };
  return map[bt] || { nm: 'اسم المبنى', no: 'رقم المبنى', tw: 'البرج / البلوك', fl: 'الدور', ft: 'رقم الشقة', lm: 'علامة مميزة', showFt: true };
}

function renderDynamicBldgFields(prefix, bt, d, onInp) {
  var sp = bldgFieldSpec(bt);
  var ev = onInp ? (' oninput="' + onInp + '"') : '';
  return '<div class="g2">' +
      '<label class="xs">' + esc(sp.nm) + '<input id="' + prefix + 'BNm" class="inp" value="' + esc((d && d.bldgNm) || '') + '"' + ev + '></label>' +
      '<label class="xs">' + esc(sp.tw) + '<input id="' + prefix + 'Tw" class="inp" value="' + esc((d && d.tower) || '') + '"' + ev + '></label>' +
    '</div><div class="g2">' +
      '<label class="xs">الشارع<input id="' + prefix + 'St" class="inp" value="' + esc((d && d.street) || '') + '"' + ev + '></label>' +
      '<label class="xs">' + esc(sp.no) + '<input id="' + prefix + 'No" class="inp" value="' + esc((d && d.bldgNo) || '') + '"' + ev + '></label>' +
    '</div><div class="' + (sp.showFt ? 'g3' : 'g2') + '">' +
      '<label class="xs">' + esc(sp.fl) + '<input id="' + prefix + 'Fl" class="inp" value="' + esc((d && d.floor) || '') + '"' + ev + '></label>' +
      (sp.showFt
        ? '<label class="xs">' + esc(sp.ft) + '<input id="' + prefix + 'Ft" class="inp" value="' + esc((d && d.flat) || '') + '"' + ev + '></label>'
        : '<input id="' + prefix + 'Ft" type="hidden" value="">') +
      '<label class="xs">' + esc(sp.lm) + '<input id="' + prefix + 'Lm" class="inp" value="' + esc((d && d.landmark) || '') + '"' + ev + '></label>' +
    '</div>';
}

function readBldgFieldsFromDom(prefix) {
  return {
    bldgNm:   ($(prefix + 'BNm') && $(prefix + 'BNm').value.trim()) || '',
    tower:    ($(prefix + 'Tw')  && $(prefix + 'Tw').value.trim())  || '',
    street:   ($(prefix + 'St')  && $(prefix + 'St').value.trim())  || '',
    bldgNo:   ($(prefix + 'No')  && $(prefix + 'No').value.trim())  || '',
    floor:    ($(prefix + 'Fl')  && $(prefix + 'Fl').value.trim())  || '',
    flat:     ($(prefix + 'Ft')  && $(prefix + 'Ft').value.trim())  || '',
    landmark: ($(prefix + 'Lm')  && $(prefix + 'Lm').value.trim())  || ''
  };
}

function nearestAlexArea(lat, lng) {
  var best = ALEX_AREAS[0];
  var bd = 1e9;
  ALEX_AREAS.forEach(function (a) {
    var d = haversineKm(lat, lng, a.lat, a.lng);
    if (d < bd) { bd = d; best = a; }
  });
  return best;
}

function formatShortAddr(a) {
  if (!a) return 'الإسكندرية';
  var p = [];
  var sp = bldgFieldSpec(a.bldgType);
  if (a.bldgType) p.push(a.bldgType);
  if (a.area) p.push(a.area);
  if (a.street) p.push('ش ' + a.street);
  if (a.bldgNm) p.push('(' + a.bldgNm + ')');
  if (a.tower) p.push('برج ' + a.tower);
  if (a.bldgNo) p.push('رقم ' + a.bldgNo);
  if (a.floor) p.push('دور ' + a.floor);
  if (a.flat && sp.showFt) p.push('شقة ' + a.flat);
  if (a.landmark) p.push('بجوار ' + a.landmark);
  return p.length ? p.join(' • ') : 'الإسكندرية';
}

/* ==================== 4) الفئات العمرية والرقم القومي المصري ==================== */
function calcAge(dobStr) {
  if (!dobStr) return -1;
  var d = new Date(dobStr + 'T00:00:00');
  if (isNaN(d.getTime())) return -1;
  var n = new Date();
  var a = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
  return a;
}

function ageGroupOf(age) {
  return age < 18 ? 'minor_u18' : (age < 21 ? 'youth_18_20' : 'adult_21');
}

function ageGroupLabel(g) {
  if (g === 'minor_u18') return { txt: 'أقل من 18 (قاصر محمي)', cls: 'red' };
  if (g === 'youth_18_20') return { txt: '18–20 (شاب مقيّد)', cls: 'warn' };
  return { txt: 'بالغ 21+', cls: 'ok' };
}

function isValidFullName4(nm) {
  return String(nm || '').trim().split(/\s+/).filter(Boolean).length >= 4;
}

function decodeEgyNid(raw) {
  var s = arToEnDigits(raw).replace(/\D/g, '');
  if (!/^[23]\d{13}$/.test(s)) {
    return { ok: false, msg: 'الرقم القومي يجب أن يكون 14 رقماً ويبدأ بـ 2 أو 3' };
  }
  var cen = s[0] === '2' ? 1900 : 2000;
  var yy = cen + Number(s.slice(1, 3));
  var mm = Number(s.slice(3, 5));
  var dd = Number(s.slice(5, 7));
  var d = new Date(yy, mm - 1, dd);
  if (d.getFullYear() !== yy || d.getMonth() !== mm - 1 || d.getDate() !== dd || d > new Date()) {
    return { ok: false, msg: 'تاريخ الميلاد داخل الرقم القومي غير صحيح' };
  }
  var gov = EGY_GOVS[s.slice(7, 9)];
  if (!gov) {
    return { ok: false, msg: 'كود المحافظة في الرقم القومي غير صحيح' };
  }
  var dob = yy + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
  return { ok: true, nid: s, dob: dob, age: calcAge(dob), gov: gov };
}
