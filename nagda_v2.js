'use strict';

// ============================================================================
// NAGDA V2 (نجدة) — nagda_v2.js
// نظام الحسابات (إيميل + باسورد + Google/FB/Microsoft + تغيير الرقم)
// نظام حماية القُصّر (< 18 سنة) + 6 ميزات الذكاء المكاني والجيوماتكس
// ============================================================================

(function () {

// 1) تهيئة حالة V2 وحالات الزيارة الجديدة
function ensureV2State() {
  if (!S.authMode) S.authMode = 'register';
  if (!S.fbAuthCfg) S.fbAuthCfg = { apiKey: '', authDomain: '', projectId: '' };
  if (!Array.isArray(S.minorAlerts)) S.minorAlerts = [];
  if (!Array.isArray(S.visitNotifs)) S.visitNotifs = [];
  if (!S.gisCfg) S.gisCfg = { layer: 'demand', season: 'auto', svc: 'all' };
  if (!S.geminiCfg) S.geminiCfg = { enabled: true, apiKey: '', model: 'gemini-3.5-flash-lite', proxyUrl: '' };
  if (!S.geminiCfg.model) S.geminiCfg.model = 'gemini-3.5-flash-lite';
  if (typeof STATUS_AR === 'object') {
    STATUS_AR.awaiting_guardian = 'بانتظار موافقة ولي الأمر';
    STATUS_AR.arrived = 'وصل الفني للموقع';
    STATUS_AR.in_progress = 'جاري تنفيذ الخدمة';
  }
  if (typeof STATUS_CLS === 'object') {
    STATUS_CLS.awaiting_guardian = 'warn';
    STATUS_CLS.arrived = 'ok';
    STATUS_CLS.in_progress = 'pri';
  }
}

var _origLoadV2 = window.loadAll;
window.loadAll = function () {
  if (_origLoadV2) _origLoadV2();
  ensureV2State();
};
ensureV2State();

// متغيرات داخلية للجلسة والخرائط المخصصة لـ V2
var _v2SocialDraft = { provider: '', email: '', name: '' };
var _v2TriageImg = '';
var _v2TriageRes = null;
var _v2VoiceRec = null;
var _v2VoiceListening = false;
var _v2GisMaps = {};

var _origDestroyAllMaps = window.destroyAllMaps;
window.destroyAllMaps = function () {
  if (_origDestroyAllMaps) _origDestroyAllMaps();
  Object.keys(_v2GisMaps).forEach(function (id) {
    try { if (_v2GisMaps[id]) _v2GisMaps[id].remove(); } catch (e) {}
    delete _v2GisMaps[id];
  });
};

// أدوات مساعدة مستقلة لضمان عدم وجود أي تعارض
var V2_LANGS = {
  ar: { dir: 'rtl', nm: 'العربية' },
  en: { dir: 'ltr', nm: 'English' },
  fr: { dir: 'ltr', nm: 'Français' },
  de: { dir: 'ltr', nm: 'Deutsch' },
  es: { dir: 'ltr', nm: 'Español' },
  it: { dir: 'ltr', nm: 'Italiano' },
  tr: { dir: 'ltr', nm: 'Türkçe' },
  ru: { dir: 'ltr', nm: 'Русский' }
};

function normEmail(e) {
  return String(e || '').trim().toLowerCase();
}
function isValidEmail(e) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normEmail(e));
}
function provLabel(p) {
  return ({ google: 'Google', facebook: 'Facebook', microsoft: 'Microsoft', password: 'بريد إلكتروني' })[p] || 'بريد إلكتروني';
}
function isMinorAcc(acc) {
  if (!acc) return false;
  if (acc.dob) return calcAge(acc.dob) < 18;
  return Number(acc.age || 21) < 18 || acc.ageGroup === 'minor_u18';
}
function isAdultGuardian(acc) {
  if (!acc) return false;
  if (acc.dob) return calcAge(acc.dob) >= 18;
  return Number(acc.age || 21) >= 18;
}
function v2PayLbl(p) {
  return ({ cash: 'كاش عند الزيارة', vodafone: 'فودافون كاش', instapay: 'إنستاباي', paymob: 'دفع إلكتروني' })[p] || 'كاش عند الزيارة';
}
function v2PayBox(o) {
  if (!o || !o.pay || o.pay === 'cash' || !S.payCfg) return '';
  if (o.pay === 'vodafone' && S.payCfg.vodafone) return '<div class="box-pri xs btw"><span>💳 فودافون كاش: <strong class="mono">' + esc(S.payCfg.vodafone) + '</strong></span><button class="btn btn-soft btn-sm" onclick="copyTxt(\'' + jsArg(S.payCfg.vodafone) + '\')">نسخ</button></div>';
  if (o.pay === 'instapay' && S.payCfg.instapay) return '<div class="box-pri xs btw"><span>💳 إنستاباي: <strong class="mono">' + esc(S.payCfg.instapay) + '</strong></span><button class="btn btn-soft btn-sm" onclick="copyTxt(\'' + jsArg(S.payCfg.instapay) + '\')">نسخ</button></div>';
  if (o.pay === 'paymob' && /^https?:\/\//i.test(S.payCfg.paymob || '')) return '<a class="btn btn-pri btn-sm w100" target="_blank" rel="noopener" href="' + esc(S.payCfg.paymob) + '">💳 افتح رابط الدفع الإلكتروني</a>';
  return '';
}
function v2AddVisitNotif(order, stageAr, detail) {
  S.visitNotifs.unshift({
    id: uid('vn'),
    orderId: order.id,
    childId: order.clId,
    childNm: order.clNm,
    guardianEmail: order.guardianEmail || '',
    guardianPh: order.guardianPh || '',
    techNm: order.techNm || '',
    stage: stageAr,
    detail: detail || '',
    t: tm()
  });
  if (S.visitNotifs.length > 80) S.visitNotifs.length = 80;
}

// 2) محرك التوجيه المكاني حسب زمن الوصول (Alexandria Corridor ETA + OSRM Live)
function getAlexTrafficInfo() {
  var hr = new Date().getHours();
  if ((hr >= 8 && hr <= 10) || (hr >= 14 && hr <= 17) || (hr >= 19 && hr <= 22)) {
    return { factor: 1.55, speedKmh: 19, lbl: 'ذروة مزدحم', cls: 'warn' };
  }
  if ((hr >= 11 && hr <= 13) || hr === 18 || hr === 23) {
    return { factor: 1.25, speedKmh: 27, lbl: 'حركة متوسطة', cls: 'pri' };
  }
  return { factor: 1.0, speedKmh: 38, lbl: 'طريق سالك', cls: 'ok' };
}

function inferAlexCorridor(lat1, lng1, lat2, lng2) {
  var avgLat = (lat1 + lat2) / 2;
  var avgLng = (lng1 + lng2) / 2;
  if (avgLng < 29.86) return 'طريق العجمي / الإسكندرية الصحراوي';
  if (avgLat > 31.242) return 'طريق الكورنيش / جمال عبد الناصر';
  if (avgLat < 31.208) return 'محور المحمودية';
  return 'طريق الحرية (أبو قير)';
}

function calcAlexEta(lat1, lng1, lat2, lng2) {
  var straightKm = haversineKm(lat1 || 31.2156, lng1 || 29.9553, lat2 || 31.2156, lng2 || 29.9553);
  var roadKm = Math.max(0.4, +(straightKm * 1.28).toFixed(1));
  var tr = getAlexTrafficInfo();
  var rawMin = (roadKm / tr.speedKmh) * 60;
  var etaMin = Math.max(4, Math.round(rawMin + 2));
  return {
    straightKm: +straightKm.toFixed(1),
    roadKm: roadKm,
    etaMin: etaMin,
    trafficLbl: tr.lbl,
    trafficCls: tr.cls,
    corridor: inferAlexCorridor(lat1, lng1, lat2, lng2)
  };
}

function fetchOsrmRoute(lat1, lng1, lat2, lng2, cb) {
  if (isOffline()) { cb(null); return; }
  var url = 'https://router.project-osrm.org/route/v1/driving/' +
    lng1 + ',' + lat1 + ';' + lng2 + ',' + lat2 + '?overview=full&geometries=geojson';
  fetchWithTimeout(url, { method: 'GET' }, 5500)
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      if (!j || !j.routes || !j.routes[0]) { cb(null); return; }
      var rt = j.routes[0];
      var tr = getAlexTrafficInfo();
      var km = +(rt.distance / 1000).toFixed(1);
      var mins = Math.max(3, Math.round((rt.duration / 60) * tr.factor));
      var pts = (rt.geometry && rt.geometry.coordinates)
        ? rt.geometry.coordinates.map(function (c) { return [c[1], c[0]]; })
        : [];
      cb({ roadKm: km, etaMin: mins, pts: pts, trafficLbl: tr.lbl });
    })
    .catch(function () { cb(null); });
}

window.findBestTech = function (svcId, lat, lng, excludeIds) {
  excludeIds = excludeIds || [];
  var cands = (window.activeTechsForOrder ? activeTechsForOrder(svcId, excludeIds) : S.techs.filter(function (t) {
    return t.verified === 'approved' && t.available !== false && !t.autoSuspended && t.svc === svcId && excludeIds.indexOf(t.id) < 0;
  }));
  if (!cands.length) return null;
  cands.sort(function (a, b) {
    var ea = calcAlexEta(lat, lng, a.lat, a.lng).etaMin;
    var eb = calcAlexEta(lat, lng, b.lat, b.lng).etaMin;
    if (ea !== eb) return ea - eb;
    return (techRatingFull(b.id).avg || 0) - (techRatingFull(a.id).avg || 0);
  });
  return cands[0];
};

// 3) نظام تصنيف خطورة الحالة تلقائياً (قواعد محلية فورية + Gemini AI)
function classifySeverityLocal(text) {
  var q = String(text || '').toLowerCase();
  var svc = 'plumb';
  if (/كهرب|قاطع|فيش|ماس|شرر|صعق|سلك|نور|لوحة|elec|spark|shock/.test(q)) svc = 'elec';
  else if (/تكييف|فريون|تبريد|سخن|كمبروسر|مكيف|\bac\b|cool/.test(q)) svc = 'ac';
  else if (/قفل|كالون|مفتاح|باب مقفول|قفل الباب|lock|key/.test(q)) svc = 'lock';
  else if (/سيار|عربي|ونش|كاوتش|بطاري|عطل في الطريق|طريق|كورنيش|road|car|tire/.test(q)) svc = 'road';
  else if (/سباك|ماسور|تسريب|ميه|مياه|حوض|صرف|بلاعة|سخان|حنفي|plumb|leak|water/.test(q)) svc = 'plumb';

  var detectedArea = '';
  if (typeof ALEX_AREAS !== 'undefined') {
    for (var i = 0; i < ALEX_AREAS.length; i++) {
      var aNm = ALEX_AREAS[i].nm;
      var shortNm = aNm.split('(')[0].trim();
      if (shortNm.length >= 3 && q.indexOf(shortNm.toLowerCase()) >= 0) {
        detectedArea = aNm;
        break;
      }
    }
  }

  // مستوى 1: خطر مباشر
  if (/غاز|ريحه غاز|ريحة غاز|تسريب غاز|انبوبة|أنبوبة|gas/.test(q)) {
    return {
      level: 'critical', label: '🔴 خطر مباشر — تسرب غاز', badgeCls: 'red', svc: svc, area: detectedArea,
      steps: ['لا تُشعلي ناراً ولا تلمسي أي مفاتيح كهرباء أو جرس.', 'افتحي النوافذ فوراً وأغلقي محبس الغاز الرئيسي إن أمكن.', 'غادري المكان فوراً واتصلي بطوارئ الغاز 129.'],
      hotlines: [{ nm: '🔥 طوارئ الغاز', n: '129' }, { nm: '🚒 المطافئ', n: '180' }, { nm: '🚑 الإسعاف', n: '123' }]
    };
  }
  if (/حريق|نار|دخان|مولع|بيولع|اشتعال|انفجار|fire|smoke/.test(q)) {
    return {
      level: 'critical', label: '🔴 خطر مباشر — حريق / دخان', badgeCls: 'red', svc: svc, area: detectedArea,
      steps: ['أخلي المكان فوراً مع إغلاق الباب خلفك لتقليل انتشار النار.', 'لا تستخدمي المصعد وانخفضي قريباً من الأرض إذا وجد دخان.', 'اتصلي بالمطافئ 180 والإسعاف 123 فوراً.'],
      hotlines: [{ nm: '🚒 المطافئ', n: '180' }, { nm: '🚑 الإسعاف', n: '123' }, { nm: '🚓 النجدة', n: '122' }]
    };
  }
  if (/شرر|شرار|ماس كهرب|صعق|اتكهرب|كهرباء في الميه|سلك عريان|دخان من اللوحة|spark|electrocution/.test(q)) {
    return {
      level: 'critical', label: '🔴 خطر مباشر — خطر كهربائي', badgeCls: 'red', svc: 'elec', area: detectedArea,
      steps: ['لا تلمسي أي أسلاك أو أجهزة أو مياه قريبة من الكهرباء.', 'افصلي القاطع العمومي من لوحة الشقة إذا كان الوصول إليه آمناً وجافاً.', 'اتصلي بطوارئ الكهرباء 121 أو المطافئ 180 لو فيه دخان.'],
      hotlines: [{ nm: '⚡ طوارئ الكهرباء', n: '121' }, { nm: '🚒 المطافئ', n: '180' }, { nm: '🚑 الإسعاف', n: '123' }]
    };
  }

  // مستوى 2: فني عاجل
  if (/ضربت|انفجرت|غرقت|فيضان|غرقان|مقطوع|مقفول على|طفل محبوس|عاجل|طوارئ|فورا|فوراً|عطلت على الطريق|مقطوعه|urgent|flood|burst/.test(q)) {
    return {
      level: 'urgent', label: '🟠 يحتاج فني عاجل', badgeCls: 'warn', svc: svc, area: detectedArea,
      steps: ['تم تصنيف الحالة كـ طوارئ عاجلة — سيتم ترشيح أسرع فني وصولاً (ETA).', svc === 'plumb' ? 'أغلقي محبس المياه الرئيسي مؤقتاً لحين وصول الفني.' : 'احفظي مسافة آمنة من مكان العطل لحين وصول الفني.'],
      hotlines: []
    };
  }

  // مستوى 3: صيانة عادية
  return {
    level: 'routine', label: '🟢 صيانة عادية', badgeCls: 'ok', svc: svc, area: detectedArea,
    steps: ['الحالة مستقرة ولا تمثل خطراً فورياً.', 'يمكنك طلب الفني المناسب بالتوجيه السريع حسب زمن الوصول.'],
    hotlines: []
  };
}

function v2CallGeminiTriage(text, imgDataUrl, cb) {
  var cfg = S.geminiCfg || {};
  if (!cfg.enabled || isOffline() || (!cfg.apiKey && !cfg.proxyUrl)) { cb(null); return; }
  var prompt = 'صنّف هذه المشكلة المنزلية/الطرقية في سطرين بالعربية المصرية: (1) درجة الخطورة: خطر مباشر أو فني عاجل أو صيانة عادية، (2) أهم خطوة أمان سريعة ونوع الفني المناسب. المشكلة: ' + (text || 'تحليل الصورة المرفقة');
  var parts = [{ text: prompt }];
  if (imgDataUrl && imgDataUrl.indexOf('base64,') > 0) {
    var mime = (imgDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/) || [null, 'image/jpeg'])[1];
    parts.push({ inlineData: { mimeType: mime, data: imgDataUrl.split('base64,')[1] } });
  }
  var model = cfg.model || 'gemini-3.5-flash-lite';
  var url = cfg.proxyUrl
    ? cfg.proxyUrl.trim()
    : ('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(cfg.apiKey.trim()));
  fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts: parts }], generationConfig: { temperature: 0.2, maxOutputTokens: 220 } })
  }, 14000)
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      var txt = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts &&
        j.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join('').trim();
      cb(txt || null);
    })
    .catch(function () { cb(null); });
}

window.v2OpenTriageModal = function (prefill) {
  _v2TriageImg = '';
  _v2TriageRes = prefill ? classifySeverityLocal(prefill) : null;
  modal('<div class="stk"><div class="btw"><strong>🧠 تصنيف خطورة الحالة تلقائياً</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="xs mut">اشرحي المشكلة (أو ارفعي صورة العطل) وهنحدد فوراً: هل هي خطر مباشر، أم فني عاجل، أم صيانة عادية.</div>' +
    '<textarea id="trTxt" class="inp" rows="3" placeholder="مثال: فيه ريحة غاز قوية في المطبخ / الماسورة ضربت وغرقت الحمام / التكييف مش بيسقع...">' + esc(prefill || '') + '</textarea>' +
    '<div class="row"><button type="button" class="btn btn-soft btn-sm" onclick="$(\'trImgInp\').click()">📷 إرفاق صورة العطل</button><span id="trImgSt" class="xs mut">اختياري</span><input id="trImgInp" type="file" accept="image/*" class="hidden" onchange="v2OnTriageImg(this)"></div>' +
    '<button type="button" class="btn btn-pri w100" onclick="v2RunTriage()">🔍 تحليل وتصنيف الخطورة الآن</button>' +
    '<div id="trOut" class="stk"></div></div>');
  if (prefill) setTimeout(function () { window.v2RunTriage(); }, 30);
};

window.v2OnTriageImg = function (inp) {
  var f = inp.files && inp.files[0]; if (!f) return;
  compressImgFile(f, 640, 0.72, function (d) {
    _v2TriageImg = d || '';
    if ($('trImgSt')) $('trImgSt').textContent = _v2TriageImg ? '✅ تم إرفاق الصورة' : 'فشل';
  });
  inp.value = '';
};

function renderTriageResultHtml(res, aiNote, rawTxt) {
  var boxCls = res.level === 'critical' ? 'box-red' : (res.level === 'urgent' ? 'box-warn' : 'box-ok');
  var sv = SERVICES.find(function (x) { return x.id === res.svc; }) || SERVICES[0];
  var h = '<div class="' + boxCls + ' stk"><div class="btw"><strong>' + esc(res.label) + '</strong><span class="pill ' + res.badgeCls + '">' + esc(sv.ic + ' ' + sv.nm) + '</span></div>' +
    '<ul style="margin:0;padding-inline-start:18px" class="xs">' + res.steps.map(function (st) { return '<li>' + esc(st) + '</li>'; }).join('') + '</ul>' +
    (aiNote ? '<div class="box-pri xs">✨ <strong>تحليل Gemini AI:</strong><br>' + esc(aiNote) + '</div>' : '');
  if (res.level === 'critical') {
    h += '<div class="g2">' + res.hotlines.map(function (hl) { return '<a class="btn btn-red btn-sm" href="tel:' + hl.n + '">' + hl.nm + ' (' + hl.n + ')</a>'; }).join('') + '</div>';
    if (isMinorAcc(S.customer)) {
      h += '<div class="xs b">🛡️ لأن الحساب لقاصر: تم تخطّي انتظار موافقة ولي الأمر فوراً وإرسال تنبيه طارئ له بالموقع!</div>';
    }
  } else {
    h += '<button type="button" class="btn btn-org w100" onclick="closeModal();S.orderDraft.triageLevel=\'' + res.level + '\';S.orderDraft.prefillNote=\'' + jsArg(rawTxt || '') + '\';openOrderModal(\'' + res.svc + '\')">⚡ اطلب ' + esc(sv.nm) + ' بالأولوية المحددة</button>';
  }
  h += '</div>';
  return h;
}

window.v2RunTriage = function () {
  var tx = ($('trTxt') && $('trTxt').value.trim()) || '';
  if (!tx && !_v2TriageImg) { toast('اكتبي وصف المشكلة أو أرفقي صورة أولاً'); return; }
  var res = classifySeverityLocal(tx);
  _v2TriageRes = res;
  if (res.level === 'critical' && isMinorAcc(S.customer)) {
    v2LogMinorCriticalAlert(res.label + ' — ' + (tx || 'بلاغ خطر'));
  }
  if ($('trOut')) $('trOut').innerHTML = renderTriageResultHtml(res, '', tx);
  if (S.geminiCfg && S.geminiCfg.enabled && (S.geminiCfg.apiKey || S.geminiCfg.proxyUrl) && !isOffline()) {
    if ($('trOut')) $('trOut').innerHTML += '<div id="trAiWait" class="xs mut ctr">✨ جاري تأكيد التحليل عبر Gemini AI...</div>';
    v2CallGeminiTriage(tx, _v2TriageImg, function (aiTxt) {
      var w = $('trAiWait'); if (w) w.remove();
      if (aiTxt && $('trOut')) {
        if (/خطر مباشر|129|180|121/.test(aiTxt) && res.level !== 'critical') {
          res.level = 'critical';
          res.label = '🔴 خطر مباشر (تأكيد Gemini AI)';
          res.badgeCls = 'red';
          res.hotlines = [{ nm: '🚒 المطافئ', n: '180' }, { nm: '🔥 الغاز', n: '129' }, { nm: '⚡ الكهرباء', n: '121' }, { nm: '🚓 النجدة', n: '122' }];
        }
        $('trOut').innerHTML = renderTriageResultHtml(res, aiTxt, tx);
      }
    });
  }
};

// 4) المساعد الصوتي باللهجة المصرية
window.v2OpenVoiceModal = function () {
  _v2VoiceListening = false;
  modal('<div class="stk ctr"><div class="btw w100"><strong>🎤 المساعد الصوتي (اللهجة المصرية)</strong><button class="btn btn-soft btn-sm" onclick="v2StopVoice();closeModal()">✕</button></div>' +
    '<div class="xs mut">اضغطي على الميكروفون واتكلمي بالمصري عادي، والبرنامج هيفهم التخصص ودرجة الخطورة والمنطقة تلقائياً.</div>' +
    '<button id="v2MicBig" type="button" class="btn btn-org" style="width:86px;height:86px;border-radius:50%;font-size:34px" onclick="v2StartVoice()">🎤</button>' +
    '<div id="v2MicSt" class="xs b" style="color:var(--cyan-ink)">جاهز للاستماع (ar-EG)</div>' +
    '<textarea id="v2VoiceTxt" class="inp" rows="2" placeholder="الكلام اللي هتقوليه هيظهر هنا تلقائياً..."></textarea>' +
    '<div class="xs mut w100" style="text-align:start">أمثلة سريعة للتجربة باللهجة المصرية:</div>' +
    '<div class="row wrap">' +
      '<button type="button" class="chip" onclick="v2ApplyVoiceSample(\'عندي ريحة غاز قوية في المطبخ في سموحة\')">ريحة غاز في المطبخ</button>' +
      '<button type="button" class="chip" onclick="v2ApplyVoiceSample(\'الماسورة ضربت وغرقت الشقة عاوز سباك فوراً\')">ماسورة ضربت</button>' +
      '<button type="button" class="chip" onclick="v2ApplyVoiceSample(\'التكييف مش بيسقع خالص في ميامي\')">التكييف مش بيسقع</button>' +
      '<button type="button" class="chip" onclick="v2ApplyVoiceSample(\'العربية عطلت على الكورنيش عاوز ونش\')">العربية عطلت</button>' +
    '</div>' +
    '<div id="v2VoiceOut" class="w100 stk"></div></div>');
};

window.v2StopVoice = function () {
  _v2VoiceListening = false;
  try { if (_v2VoiceRec) _v2VoiceRec.stop(); } catch (e) {}
  _v2VoiceRec = null;
};

window.v2ApplyVoiceSample = function (txt) {
  if ($('v2VoiceTxt')) $('v2VoiceTxt').value = txt;
  v2ProcessVoiceTranscript(txt);
};

window.v2StartVoice = function () {
  if (_v2VoiceListening) { v2StopVoice(); return; }
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    toast('المتصفح لا يدعم الميكروفون — اكتبي أو جرّبي الأمثلة بالأسفل');
    return;
  }
  _v2VoiceRec = new SR();
  _v2VoiceRec.lang = 'ar-EG';
  _v2VoiceRec.interimResults = true;
  _v2VoiceListening = true;
  if ($('v2MicBig')) $('v2MicBig').classList.add('voice-pulse');
  if ($('v2MicSt')) $('v2MicSt').textContent = '🔴 جاري الاستماع باللهجة المصرية... اتكلمي الآن';
  _v2VoiceRec.onresult = function (e) {
    var tx = '';
    for (var i = 0; i < e.results.length; i++) tx += e.results[i][0].transcript;
    if ($('v2VoiceTxt')) $('v2VoiceTxt').value = tx;
    if (e.results[e.results.length - 1].isFinal) {
      v2StopVoice();
      if ($('v2MicBig')) $('v2MicBig').classList.remove('voice-pulse');
      if ($('v2MicSt')) $('v2MicSt').textContent = '✅ تم فهم طلبك بنجاح';
      v2ProcessVoiceTranscript(tx);
    }
  };
  _v2VoiceRec.onerror = function () {
    v2StopVoice();
    if ($('v2MicBig')) $('v2MicBig').classList.remove('voice-pulse');
    if ($('v2MicSt')) $('v2MicSt').textContent = 'تعذر الوصول للميكروفون — اكتبي أو جربي الأمثلة';
  };
  _v2VoiceRec.onend = function () {
    _v2VoiceListening = false;
    if ($('v2MicBig')) $('v2MicBig').classList.remove('voice-pulse');
  };
  _v2VoiceRec.start();
};

function v2ProcessVoiceTranscript(txt) {
  var res = classifySeverityLocal(txt);
  if (res.area) {
    var foundA = ALEX_AREAS.find(function (a) { return a.nm === res.area; });
    if (foundA) { S.gps.area = foundA.nm; S.gps.lat = foundA.lat; S.gps.lng = foundA.lng; saveAll(); }
  }
  if (res.level === 'critical' && isMinorAcc(S.customer)) {
    v2LogMinorCriticalAlert('بلاغ صوتي خطير: ' + txt);
  }
  if ($('v2VoiceOut')) {
    $('v2VoiceOut').innerHTML = (res.area ? '<div class="box-pri xs">📍 تم التقاط المنطقة تلقائياً: <strong>' + esc(res.area) + '</strong></div>' : '') +
      renderTriageResultHtml(res, '', txt);
  }
}

// 5) الهوية الرقمية الموثقة للفني (QR Code + كود التحقق للزيارة)
function ensureTechCode(t) {
  if (!t.techCode) {
    var num = String(Math.abs(hashStr(t.id + (t.nid || '')))).replace(/\D/g, '').slice(0, 4) || '1024';
    t.techCode = 'NGD-T-' + num;
  }
  return t.techCode;
}

function buildFallbackQrSvg(str, sz) {
  sz = sz || 156;
  var n = 21, cell = Math.floor(sz / n), h = 2166136261;
  for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24); }
  var rects = '';
  for (var r = 0; r < n; r++) {
    for (var c = 0; c < n; c++) {
      var finder = (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
      var on = false;
      if (finder) {
        var rr = r >= n - 7 ? r - (n - 7) : r;
        var cc = c >= n - 7 ? c - (n - 7) : c;
        on = (rr === 0 || rr === 6 || cc === 0 || cc === 6 || (rr >= 2 && rr <= 4 && cc >= 2 && cc <= 4));
      } else {
        on = (((h ^ (r * 73 + c * 137 + r * c * 19)) >>> 0) % 3) === 0;
      }
      if (on) rects += '<rect x="' + (c * cell) + '" y="' + (r * cell) + '" width="' + cell + '" height="' + cell + '" fill="#070f1d"/>';
    }
  }
  return '<svg width="' + (n * cell) + '" height="' + (n * cell) + '" viewBox="0 0 ' + (n * cell) + ' ' + (n * cell) + '" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#fff"/>' + rects + '</svg>';
}

window.v2OpenTechQr = function (techId, orderId) {
  var t = S.techs.find(function (x) { return x.id === techId; }); if (!t) { toast('بيانات الفني غير متوفرة'); return; }
  var o = orderId ? S.orders.find(function (x) { return x.id === orderId; }) : null;
  var code = ensureTechCode(t);
  var sv = SERVICES.find(function (x) { return x.id === t.svc; }) || { ic: '🔧', nm: t.svc };
  var rt = techRatingFull(t.id);
  var selfie = t.docs && t.docs.selfie;
  var qrPayload = 'NAGDA-ID|' + code + '|' + t.nm + '|' + sv.nm + '|' + (t.verified === 'approved' ? 'VERIFIED' : 'PENDING') + (o ? ('|ORD:' + o.id + '|OTP:' + (o.visitOtp || o.pin)) : '');

  modal('<div class="stk"><div class="btw"><strong>🪪 الهوية الرقمية الموثوقة للفني</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="qr-card stk ctr">' +
      '<div class="row" style="justify-content:center">' +
        (selfie ? '<img src="' + selfie + '" style="width:62px;height:62px;border-radius:50%;object-fit:cover;border:2px solid #00e5ff">' : '<div style="width:62px;height:62px;border-radius:50%;background:#132645;border:2px solid #00e5ff;display:flex;align-items:center;justify-content:center;font-size:28px">👷</div>') +
        '<div style="text-align:start"><div class="b lg">' + esc(t.nm) + '</div><div class="xs" style="color:#9fb0c7">' + sv.ic + ' ' + esc(sv.nm) + ' • ' + esc(t.area) + '</div>' +
        '<span class="pill ' + (t.verified === 'approved' ? 'ok' : 'warn') + '">' + (t.verified === 'approved' ? '✅ موثّق بالرقم القومي من نجدة' : '⏳ قيد المراجعة') + '</span></div>' +
      '</div>' +
      '<div id="v2QrMount" class="qr-box"></div>' +
      '<div class="mono b" style="color:#00e5ff;letter-spacing:2px">' + esc(code) + '</div>' +
      '<div class="xs" style="color:#b6c7dc">⭐ التقييم: ' + (rt.cnt ? rt.avg + ' (' + rt.cnt + ' رأي)' : 'جديد') + ' • المحافظة: ' + esc(t.nidGov || 'الإسكندرية') + '</div>' +
      (o ? '<div class="box-ok xs" style="color:#fff">🔐 كود تحقق الزيارة النشط للطلب #' + esc(o.id) + ': <strong class="mono lg">' + esc(o.visitOtp || o.pin) + '</strong></div>' : '') +
    '</div>' +
    '<div class="row"><input id="v2VerifyInp" class="inp mono" placeholder="تحقق يدوي: أدخلي كود الفني (NGD-T-...)"><button class="btn btn-cyan btn-sm" onclick="v2VerifyTechCode()">تحقق</button></div></div>');

  setTimeout(function () {
    var mount = $('v2QrMount');
    if (!mount) return;
    mount.innerHTML = '';
    if (typeof window.QRCode === 'function') {
      try {
        new window.QRCode(mount, { text: qrPayload, width: 156, height: 156, colorDark: '#070f1d', colorLight: '#ffffff' });
        return;
      } catch (e) {}
    }
    mount.innerHTML = buildFallbackQrSvg(qrPayload, 156);
  }, 40);
};

window.v2VerifyTechCode = function () {
  var v = (($('v2VerifyInp') && $('v2VerifyInp').value) || '').trim().toUpperCase();
  if (!v) { toast('أدخلي كود الهوية أولاً'); return; }
  var t = S.techs.find(function (x) { return ensureTechCode(x).toUpperCase() === v; });
  if (!t) { toast('⛔ الكود غير مسجّل في قاعدة فنيي نجدة!'); return; }
  toast(t.verified === 'approved' ? ('✅ فني موثّق ومعتمد: ' + t.nm) : ('⚠️ الفني مسجّل لكن غير معتمد بعد: ' + t.nm));
};

// 6) نظام حماية القُصّر (< 18 سنة) — طلب آمن + خطر فوري + إشراف ولي الأمر
function v2LogMinorCriticalAlert(reason) {
  var c = S.customer || {};
  var ad = formatShortAddr(S.gps);
  var item = {
    id: uid('ma'),
    childId: c.id || '',
    childNm: c.nm || 'قاصر',
    guardianEmail: c.guardianEmail || '',
    guardianPh: c.guardianPh || '',
    reason: reason,
    ad: ad,
    lat: S.gps.lat,
    lng: S.gps.lng,
    t: tm()
  };
  S.minorAlerts.unshift(item);
  S.securityAlerts.unshift({ id: item.id, cl: item.childNm, ph: c.ph || '', msg: '🚨 خطر فوري لقاصر (تم تخطي انتظار ولي الأمر): ' + reason + ' — ' + ad, lat: S.gps.lat, lng: S.gps.lng, t: tm() });
  saveAll();
}

window.v2OpenMinorSafeModal = function () {
  var c = S.customer;
  modal('<div class="stk"><div class="btw"><strong>🛡️ طلب آمن للقاصر (Safe Request)</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="box-red stk"><strong class="sm">🚨 1. هل هناك خطر فوري الآن؟ (حريق / تسرب غاز / خطر كهربائي)</strong>' +
      '<div class="xs">في حالات الخطر المباشر <strong>لا ننتظر موافقة ولي الأمر</strong> — يتم الاتصال بالجهات المختصة فوراً وإرسال موقعك لولي الأمر تلقائياً!</div>' +
      '<div class="g3">' +
        '<button type="button" class="btn btn-red btn-sm" onclick="v2TriggerMinorDanger(\'حريق / دخان\',\'180\')">🚒 حريق 180</button>' +
        '<button type="button" class="btn btn-red btn-sm" onclick="v2TriggerMinorDanger(\'تسرب غاز\',\'129\')">🔥 غاز 129</button>' +
        '<button type="button" class="btn btn-red btn-sm" onclick="v2TriggerMinorDanger(\'خطر كهربائي\',\'121\')">⚡ كهرباء 121</button>' +
      '</div></div>' +
    '<div class="box-pri stk"><strong class="sm">🔧 2. حالة صيانة عادية (سباكة، تكييف، أقفال...)</strong>' +
      '<div class="xs">لحمايتك وحماية الفني، يُشترط: (أ) موافقة ولي الأمر، (ب) تأكيد حضور شخص بالغ مسؤول، (ج) إخفاء تفاصيل شقتك حتى الموافقة، (د) كود تأكيد زيارة OTP يصل لولي الأمر مع إشعارات الوصول والبدء والانتهاء.</div>' +
      '<div class="xs">👨‍👩‍👧 ولي الأمر المسجّل: <strong>' + esc((c && c.guardianNm) || 'غير محدد') + '</strong> (<span class="mono">' + esc((c && (c.guardianEmail || c.guardianPh)) || '—') + '</span>)</div>' +
      '<div class="sv-grid">' + SERVICES.map(function (s) {
        return '<button type="button" class="sv-card" onclick="closeModal();openOrderModal(\'' + s.id + '\')"><div class="sv-ic">' + s.ic + '</div><div class="b xs">' + esc(s.nm) + '</div></button>';
      }).join('') + '</div></div></div>');
};

window.v2TriggerMinorDanger = function (kind, num) {
  v2LogMinorCriticalAlert(kind);
  modal('<div class="stk ctr"><strong class="lg" style="color:var(--red)">🚨 استغاثة فورية: ' + esc(kind) + '</strong>' +
    '<div class="box-red xs w100">تم تخطي انتظار موافقة ولي الأمر لسلامتك، وإرسال إشعار طارئ فوري لولي أمرك بموقعك:<br>📍 ' + esc(formatShortAddr(S.gps)) + '</div>' +
    '<a class="btn btn-red w100" href="tel:' + num + '">📞 اتصال فوري الآن (' + num + ')</a>' +
    '<div class="g2 w100"><a class="btn btn-soft btn-sm" href="tel:123">🚑 الإسعاف 123</a><a class="btn btn-soft btn-sm" href="tel:122">🚓 النجدة 122</a></div>' +
    '<button class="btn btn-ok w100" onclick="closeModal()">إغلاق</button></div>');
  render();
};

function canGuardianManageOrder(guardianAcc, o) {
  if (!guardianAcc || !o || !o.isMinorOrder) return false;
  var gEm = normEmail(guardianAcc.email);
  var gPh = normPhoneKey(guardianAcc.ph);
  if (gEm && o.guardianEmail && normEmail(o.guardianEmail) === gEm) return true;
  if (gPh && o.guardianPh && normPhoneKey(o.guardianPh) === gPh) return true;
  if (S.guardianLinks.some(function (l) { return l.childId === o.clId && l.guardianId === guardianAcc.id; })) return true;
  return false;
}

window.v2ApproveMinorOrder = function (oid) {
  var chk = $('admAdult_' + oid);
  if (chk && !chk.checked) {
    toast('⛔ يلزم الإقرار بحضور شخص بالغ مسؤول أثناء الزيارة أولاً');
    return;
  }
  var o = S.orders.find(function (x) { return x.id === oid; }); if (!o) return;
  o.guardianApproved = true;
  o.adultPresentConfirmed = true;
  o.visitOtp = o.visitOtp || String(Math.floor(1000 + Math.random() * 9000));
  var chosen = o.techId ? S.techs.find(function (t) { return t.id === o.techId; }) : findBestTech(o.svcId, o.lat, o.lng, []);
  if (chosen) {
    o.techId = chosen.id; o.techNm = chosen.nm; o.techPh = chosen.ph;
    o.techLat = chosen.lat; o.techLng = chosen.lng;
    o.st = 'pending_accept';
    o.acceptDeadline = Date.now() + Number(S.slaCfg.acceptSec || 300) * 1000;
  } else {
    o.st = 'unassigned';
  }
  o.messages.push({ id: uid('m'), from: 'sys', name: 'نجدة', tx: '✅ تمت موافقة ولي الأمر وتأكيد حضور شخص بالغ — كود الزيارة مفعّل', t: tm() });
  v2AddVisitNotif(o, '✅ موافقة ولي الأمر', 'تمت الموافقة وإصدار كود تأكيد الزيارة: ' + o.visitOtp);
  saveAll(); syncOrderFirebase(o); render();
  modal('<div class="stk ctr"><strong>✅ تمت الموافقة على طلب القاصر #' + esc(o.id) + '</strong>' +
    '<div class="xs">كود تأكيد الزيارة (OTP) — يُستخدم عند وصول الفني لبدء الخدمة بأمان:</div>' +
    '<div class="code-box w100">' + esc(o.visitOtp) + '</div>' +
    '<div class="xs mut">ستصلك إشعارات تلقائية فور وصول الفني، وبدء الخدمة، وانتهائها.</div>' +
    '<button class="btn btn-pri w100" onclick="closeModal()">تمام</button></div>');
};

window.v2RejectMinorOrder = function (oid) {
  var o = S.orders.find(function (x) { return x.id === oid; }); if (!o) return;
  o.st = 'cancelled';
  o.messages.push({ id: uid('m'), from: 'sys', name: 'نجدة', tx: '⛔ تم رفض الطلب من ولي الأمر لحماية القاصر', t: tm() });
  v2AddVisitNotif(o, '⛔ رفض الطلب', 'قام ولي الأمر بإلغاء الطلب');
  saveAll(); syncOrderFirebase(o); render(); toast('تم رفض وإلغاء الطلب');
};

// 7) نظام الحسابات الجديد (تسجيل جديد إلزامي + دخول + ربط Google/FB/MS + تغيير الهاتف)
window.v2SetAuthMode = function (mode) {
  S.authMode = mode;
  _v2SocialDraft = { provider: '', email: '', name: '' };
  render();
};

window.v2SocialAuth = function (provider, mode) {
  var pNm = provLabel(provider);
  var role = S.obRole || 'client';
  var hasFbAuth = !!(S.fbAuthCfg && S.fbAuthCfg.apiKey && S.fbAuthCfg.authDomain);
  var existingList = (role === 'tech' ? S.techs : S.accounts).filter(function (a) { return a.provider === provider && a.email; });

  modal('<div class="stk"><div class="btw"><strong>🔗 الربط بحساب ' + esc(pNm) + '</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="box-pri xs">' + (hasFbAuth ? ('✅ متصل بإعدادات Firebase Auth (' + esc(S.fbAuthCfg.authDomain) + ')') : ('⚡ الوضع الهجين مفعّل للعرض والتشغيل الفوري (وجاهز لربط Firebase Auth من لوحة الإدارة).')) + '</div>' +
    (mode === 'login' && existingList.length
      ? '<div class="xs b">حساباتك المربوطة بـ ' + esc(pNm) + ':</div>' + existingList.map(function (a) {
          return '<button type="button" class="role-card" onclick="$(\'socEm\').value=\'' + jsArg(a.email) + '\';v2CompleteSocialHybrid(\'' + provider + '\',\'login\')"><div class="sv-ic">👤</div><div><div class="b sm">' + esc(a.nm) + '</div><div class="xs mut mono">' + esc(a.email) + '</div></div></button>';
        }).join('')
      : '') +
    '<label class="xs">البريد الإلكتروني في ' + esc(pNm) + '<input id="socEm" class="inp mono" type="email" placeholder="name@' + (provider === 'google' ? 'gmail.com' : (provider === 'microsoft' ? 'outlook.com' : 'email.com')) + '"></label>' +
    (mode === 'register' ? '<label class="xs">الاسم (سيُملأ تلقائياً في الاستمارة)<input id="socNm" class="inp" placeholder="الاسم الكامل الرباعي"></label>' : '') +
    '<button type="button" class="btn btn-pri w100" onclick="v2CompleteSocialHybrid(\'' + provider + '\',\'' + mode + '\')">متابعة بحساب ' + esc(pNm) + '</button></div>');
};

window.v2CompleteSocialHybrid = function (provider, mode) {
  var em = normEmail(($('socEm') && $('socEm').value) || '');
  var nm = (($('socNm') && $('socNm').value) || '').trim();
  if (!isValidEmail(em)) { toast('أدخلي بريد إلكتروني صحيح'); return; }
  var role = S.obRole || 'client';

  if (mode === 'login') {
    var list = role === 'tech' ? S.techs : S.accounts;
    var found = list.find(function (a) { return normEmail(a.email) === em; });
    if (!found) {
      toast('⛔ لا يوجد حساب مسجّل بهذا الإيميل — اختاري "تسجيل جديد" أولاً');
      return;
    }
    if (found.provider && found.provider !== 'password' && found.provider !== provider) {
      toast('⚠️ هذا الحساب مربوط بـ ' + provLabel(found.provider) + ' وليس ' + provLabel(provider));
      return;
    }
    closeModal();
    if (role === 'tech') {
      S.activeTechId = found.id; S.role = 'tech'; S.onboardDone = true;
    } else {
      S.customer = found; S.role = 'client'; S.onboardDone = true; S.tab = 'home';
    }
    saveAll(); render(); toast('✅ أهلاً بعودتك عبر ' + provLabel(provider) + '!');
    return;
  }

  _v2SocialDraft = { provider: provider, email: em, name: nm };
  closeModal();
  if ($('obEmail')) { $('obEmail').value = em; $('obEmail').readOnly = true; }
  if (nm && $('obNm') && !$('obNm').value.trim()) $('obNm').value = nm;
  if ($('v2SocStatus')) {
    $('v2SocStatus').innerHTML = '<div class="box-ok xs btw"><span>✅ مربوط بـ <strong>' + esc(provLabel(provider)) + '</strong> (<span class="mono">' + esc(em) + '</span>) — كمّلي باقي بياناتك الإلزامية لفتح الحساب</span><button type="button" class="btn btn-soft btn-sm" onclick="v2ClearSocialDraft()">تغيير</button></div>';
  }
  toast('✅ تم الربط بـ ' + provLabel(provider) + ' — أكملي باقي البيانات الإلزامية');
};

window.v2ClearSocialDraft = function () {
  _v2SocialDraft = { provider: '', email: '', name: '' };
  if ($('obEmail')) { $('obEmail').readOnly = false; $('obEmail').value = ''; }
  if ($('v2SocStatus')) $('v2SocStatus').innerHTML = '';
};

window.v2OnDobChange = function () {
  var dob = ($('obDob') && $('obDob').value) || '';
  var box = $('obMinorBox');
  if (!box) return;
  if (!dob) { box.classList.add('hidden'); return; }
  var age = calcAge(dob);
  if (age < 18) {
    box.classList.remove('hidden');
  } else {
    box.classList.add('hidden');
  }
};

function v2ValidateAndHighlight(checks) {
  var allInps = document.querySelectorAll('.inp-err');
  for (var i = 0; i < allInps.length; i++) allInps[i].classList.remove('inp-err');
  var missing = [];
  var firstEl = null;
  checks.forEach(function (c) {
    if (!c.ok) {
      missing.push(c.msg);
      var el = c.id ? $(c.id) : null;
      if (el) {
        el.classList.add('inp-err');
        if (!firstEl) firstEl = el;
      }
    }
  });
  var errBox = $('obErrBox');
  if (missing.length) {
    if (errBox) {
      errBox.classList.remove('hidden');
      errBox.innerHTML = '<strong>⛔ لن يتم فتح الحساب قبل استكمال البيانات الناقصة:</strong><ul style="margin:4px 0 0;padding-inline-start:18px">' +
        missing.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>';
    }
    if (firstEl) try { firstEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    toast('⛔ يوجد ' + missing.length + ' حقول ناقصة أو غير صحيحة');
    return false;
  }
  if (errBox) errBox.classList.add('hidden');
  return true;
}

window.v2RegClient = function () {
  var nm = (($('obNm') && $('obNm').value) || '').trim();
  var em = normEmail(($('obEmail') && $('obEmail').value) || _v2SocialDraft.email);
  var pw = (($('obPass') && $('obPass').value) || '');
  var pw2 = (($('obPass2') && $('obPass2').value) || '');
  var ph = normPhoneKey(($('obPh') && $('obPh').value) || '');
  var dob = ($('obDob') && $('obDob').value) || '';
  var stVal = $('obSt') ? $('obSt').value.trim() : 'ok';
  var isSoc = !!_v2SocialDraft.provider;
  var age = dob ? calcAge(dob) : 0;
  var minor = !!(dob && age < 18);
  var gNm = (($('obGuardNm') && $('obGuardNm').value) || '').trim();
  var gEm = normEmail(($('obGuardEm') && $('obGuardEm').value) || '');
  var gPh = normPhoneKey(($('obGuardPh') && $('obGuardPh').value) || '');

  var dup = S.accounts.some(function (a) { return normEmail(a.email) === em; });
  var checks = [
    { id: 'obNm', ok: isValidFullName4(nm), msg: 'الاسم الكامل الرباعي (4 أسماء على الأقل)' },
    { id: 'obEmail', ok: isValidEmail(em) && !dup, msg: dup ? 'هذا البريد الإلكتروني مسجّل بالفعل — استخدمي تسجيل الدخول' : 'بريد إلكتروني صحيح' },
    { id: 'obPass', ok: isSoc ? true : pw.length >= 6, msg: 'كلمة المرور (6 أحرف أو أرقام على الأقل)' },
    { id: 'obPass2', ok: isSoc ? true : (pw && pw === pw2), msg: 'تأكيد كلمة المرور متطابق' },
    { id: 'obPh', ok: ph.length >= 10, msg: 'رقم هاتف صحيح (11 رقم)' },
    { id: 'obDob', ok: !!dob && age >= 6 && age <= 105, msg: 'تاريخ الميلاد الصحيح' },
    { id: 'obSt', ok: !!stVal, msg: 'اسم الشارع ضمن بيانات العنوان' }
  ];
  if (minor) {
    checks.push({ id: 'obGuardNm', ok: gNm.split(/\s+/).length >= 2, msg: 'اسم ولي الأمر المسؤول (مطلوب لمن هم أقل من 18 سنة)' });
    checks.push({ id: 'obGuardPh', ok: gPh.length >= 10 || isValidEmail(gEm), msg: 'رقم هاتف أو إيميل ولي الأمر المسؤول' });
  }
  if (!v2ValidateAndHighlight(checks)) return;

  var bf = readBldgFieldsFromDom('ob');
  var acc = {
    id: uid('cl'),
    nm: nm,
    email: em,
    passHash: pw ? hashStr(pw) : '',
    provider: _v2SocialDraft.provider || 'password',
    ph: ph,
    dob: dob,
    age: age,
    ageGroup: ageGroupOf(age),
    isMinor: minor,
    guardianNm: minor ? gNm : '',
    guardianEmail: minor ? gEm : '',
    guardianPh: minor ? gPh : '',
    emergencyPh: minor ? gPh : ''
  };
  S.accounts.push(acc);
  S.customer = acc;
  if (minor) {
    var gAcc = S.accounts.find(function (a) { return isAdultGuardian(a) && ((gEm && normEmail(a.email) === gEm) || (gPh && normPhoneKey(a.ph) === gPh)); });
    if (gAcc) {
      S.guardianLinks.unshift({
        id: uid('gl'), childId: acc.id, childNm: acc.nm, childPh: acc.ph,
        guardianId: gAcc.id, guardianNm: gAcc.nm, guardianPh: gAcc.ph,
        st: 'verified_linked', capEgp: 1500, t: tm()
      });
    }
  }
  S.gps = Object.assign({ lat: S.gps.lat, lng: S.gps.lng, bldgType: $('obType').value, area: $('obArea').value }, bf);
  S.addrs.unshift(Object.assign({ id: uid('ad') }, S.gps));
  _v2SocialDraft = { provider: '', email: '', name: '' };
  S.role = 'client'; S.onboardDone = true; S.tab = 'home';
  saveAll(); render();
  toast(minor ? '🛡️ تم فتح حسابك بوضع «طلب آمن للقاصر»!' : ('✅ أهلاً يا ' + nm.split(' ')[0]));
};

window.v2LoginClient = function () {
  var em = normEmail(($('lgEmail') && $('lgEmail').value) || '');
  var pw = (($('lgPass') && $('lgPass').value) || '');
  if (!isValidEmail(em)) { toast('أدخلي بريد إلكتروني صحيح'); return; }
  var acc = S.accounts.find(function (a) { return normEmail(a.email) === em; });
  if (!acc) { toast('⛔ لا يوجد حساب عميل مسجّل بهذا الإيميل'); return; }
  if (!acc.passHash && acc.provider && acc.provider !== 'password') {
    toast('🔗 هذا الحساب مسجّل بـ ' + provLabel(acc.provider) + ' — اضغطي زر ' + provLabel(acc.provider) + ' بالأسفل');
    return;
  }
  if (hashStr(pw) !== acc.passHash) { toast('⛔ كلمة المرور غير صحيحة'); return; }
  S.customer = acc; S.role = 'client'; S.onboardDone = true; S.tab = 'home';
  saveAll(); render(); toast('✅ أهلاً بعودتك يا ' + acc.nm.split(' ')[0]);
};

window.v2RegTech = function () {
  var nm = (($('obNm') && $('obNm').value) || '').trim();
  var em = normEmail(($('obEmail') && $('obEmail').value) || _v2SocialDraft.email);
  var pw = (($('obPass') && $('obPass').value) || '');
  var pw2 = (($('obPass2') && $('obPass2').value) || '');
  var ph = normPhoneKey(($('obPh') && $('obPh').value) || '');
  var nid = decodeEgyNid(($('obNid') && $('obNid').value) || '');
  var fee = Number(($('obFee') && $('obFee').value) || 0);
  var stVal = $('obSt') ? $('obSt').value.trim() : 'ok';
  var isSoc = !!_v2SocialDraft.provider;
  var dup = S.techs.some(function (t) { return normEmail(t.email) === em; });

  var checks = [
    { id: 'obNm', ok: isValidFullName4(nm), msg: 'الاسم الكامل الرباعي للفني' },
    { id: 'obEmail', ok: isValidEmail(em) && !dup, msg: dup ? 'هذا الإيميل مسجّل كفني بالفعل — استخدمي تسجيل الدخول' : 'بريد إلكتروني صحيح' },
    { id: 'obPass', ok: isSoc ? true : pw.length >= 6, msg: 'كلمة المرور (6 أحرف على الأقل)' },
    { id: 'obPass2', ok: isSoc ? true : (pw && pw === pw2), msg: 'تأكيد كلمة المرور متطابق' },
    { id: 'obPh', ok: ph.length >= 10, msg: 'رقم هاتف صحيح' },
    { id: 'obNid', ok: nid.ok && nid.age >= 18, msg: nid.ok ? 'يشترط عمر الفني 18+ سنة' : (nid.msg || 'الرقم القومي المصري (14 رقم)') },
    { id: 'obFee', ok: fee >= 20, msg: 'رسوم المعاينة (20 ج.م فأكثر)' },
    { id: 'obSt', ok: !!stVal, msg: 'اسم الشارع ضمن العنوان' },
    { id: '', ok: !!(_obDocBuf.front && _obDocBuf.back && _obDocBuf.selfie), msg: 'صور التوثيق الثلاثة (وجه البطاقة + ظهر البطاقة + سيلفي الوجه)' }
  ];
  if (!v2ValidateAndHighlight(checks)) return;

  var bf = readBldgFieldsFromDom('ob');
  var t = Object.assign({
    id: uid('t'),
    nm: nm,
    email: em,
    passHash: pw ? hashStr(pw) : '',
    provider: _v2SocialDraft.provider || 'password',
    ph: ph,
    nid: nid.nid,
    nidGov: nid.gov,
    svc: $('obSvc').value,
    fee: fee,
    bldgType: $('obType').value,
    area: $('obArea').value,
    lat: S.gps.lat,
    lng: S.gps.lng,
    available: true,
    verified: 'pending_review',
    autoSuspended: false,
    docs: { front: _obDocBuf.front, back: _obDocBuf.back, selfie: _obDocBuf.selfie },
    t: tm()
  }, bf);
  ensureTechCode(t);
  _obDocBuf = { front: '', back: '', selfie: '' };
  _v2SocialDraft = { provider: '', email: '', name: '' };
  S.techs.unshift(t); S.activeTechId = t.id; S.role = 'tech'; S.onboardDone = true;
  saveAll(); syncAllFirebase(); render();
  toast('⏳ تم إرسال طلبك — لن يُفتح الحساب إلا بعد موافقة الإدارة');
};

window.v2LoginTech = function () {
  var em = normEmail(($('lgEmail') && $('lgEmail').value) || '');
  var pw = (($('lgPass') && $('lgPass').value) || '');
  if (!isValidEmail(em)) { toast('أدخلي بريد إلكتروني صحيح'); return; }
  var t = S.techs.find(function (x) { return normEmail(x.email) === em; });
  if (!t) { toast('⛔ لا يوجد حساب فني مسجّل بهذا الإيميل'); return; }
  if (!t.passHash && t.provider && t.provider !== 'password') {
    toast('🔗 هذا الحساب مسجّل بـ ' + provLabel(t.provider) + ' — اضغطي زر ' + provLabel(t.provider) + ' بالأسفل');
    return;
  }
  if (hashStr(pw) !== t.passHash) { toast('⛔ كلمة المرور غير صحيحة'); return; }
  S.activeTechId = t.id; S.role = 'tech'; S.onboardDone = true;
  saveAll(); render(); toast('✅ أهلاً بعودتك يا ' + t.nm.split(' ')[0]);
};

// تعديل رقم الهاتف (للعميل وللفني بدون فقدان الحساب)
window.v2OpenChangePhone = function (role) {
  var obj = role === 'tech' ? S.techs.find(function (x) { return x.id === S.activeTechId; }) : S.customer;
  if (!obj) return;
  modal('<div class="stk"><div class="btw"><strong>📱 تحديث رقم الهاتف</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="box-pri xs">حسابك مربوط بالإيميل (<span class="mono">' + esc(obj.email || '—') + '</span>) — تقدري تغيّري رقم تليفونك في أي وقت وترجعي لحسابك بدون فقدان أي بيانات.</div>' +
    '<label class="xs">رقم الهاتف الحالي<input class="inp mono" value="' + esc(obj.ph || '') + '" readonly></label>' +
    '<label class="xs">رقم الهاتف الجديد *<input id="v2NewPh" class="inp mono" inputmode="tel" placeholder="01xxxxxxxxx"></label>' +
    '<button type="button" class="btn btn-ok w100" onclick="v2SaveChangePhone(\'' + role + '\')">✅ حفظ الرقم الجديد</button></div>');
};

window.v2SaveChangePhone = function (role) {
  var np = normPhoneKey(($('v2NewPh') && $('v2NewPh').value) || '');
  if (np.length < 10) { toast('أدخلي رقم هاتف صحيح (11 رقم)'); return; }
  if (role === 'tech') {
    var t = S.techs.find(function (x) { return x.id === S.activeTechId; });
    if (t) t.ph = np;
  } else if (S.customer) {
    S.customer.ph = np;
    var a = S.accounts.find(function (x) { return x.id === S.customer.id; });
    if (a) a.ph = np;
  }
  saveAll(); syncAllFirebase(); closeModal(); render();
  toast('✅ تم تحديث رقم هاتفك إلى ' + np);
};

// 8) خريطة التنبؤ بالأعطال وتمركز الفنيين + مؤشر موثوقية المناطق (GIS SDSS)
var GIS_ZONES = [
  { nm: 'سموحة', lat: 31.2156, lng: 29.9553, summer: { ac: 92, elec: 78, plumb: 55, lock: 45, road: 68 }, winter: { ac: 22, elec: 74, plumb: 88, lock: 40, road: 79 }, baseEta: 11, baseAcc: 93, baseFvr: 89 },
  { nm: 'سيدي جابر', lat: 31.2195, lng: 29.9415, summer: { ac: 86, elec: 75, plumb: 62, lock: 52, road: 74 }, winter: { ac: 20, elec: 71, plumb: 84, lock: 48, road: 82 }, baseEta: 12, baseAcc: 91, baseFvr: 87 },
  { nm: 'ميامي', lat: 31.2665, lng: 29.9920, summer: { ac: 96, elec: 84, plumb: 64, lock: 58, road: 70 }, winter: { ac: 24, elec: 78, plumb: 86, lock: 50, road: 76 }, baseEta: 14, baseAcc: 88, baseFvr: 84 },
  { nm: 'سيدي بشر', lat: 31.2585, lng: 29.9885, summer: { ac: 88, elec: 82, plumb: 70, lock: 56, road: 66 }, winter: { ac: 21, elec: 80, plumb: 91, lock: 49, road: 80 }, baseEta: 15, baseAcc: 85, baseFvr: 81 },
  { nm: 'المنتزه', lat: 31.2815, lng: 30.0155, summer: { ac: 89, elec: 73, plumb: 60, lock: 44, road: 72 }, winter: { ac: 18, elec: 68, plumb: 82, lock: 38, road: 75 }, baseEta: 17, baseAcc: 82, baseFvr: 80 },
  { nm: 'سان ستيفانو', lat: 31.2455, lng: 29.9665, summer: { ac: 90, elec: 72, plumb: 54, lock: 48, road: 76 }, winter: { ac: 25, elec: 65, plumb: 70, lock: 45, road: 74 }, baseEta: 10, baseAcc: 95, baseFvr: 92 },
  { nm: 'الإبراهيمية', lat: 31.2115, lng: 29.9275, summer: { ac: 76, elec: 79, plumb: 74, lock: 55, road: 62 }, winter: { ac: 19, elec: 75, plumb: 87, lock: 50, road: 71 }, baseEta: 12, baseAcc: 90, baseFvr: 86 },
  { nm: 'محرم بك', lat: 31.1930, lng: 29.9210, summer: { ac: 72, elec: 83, plumb: 78, lock: 50, road: 65 }, winter: { ac: 17, elec: 82, plumb: 92, lock: 46, road: 83 }, baseEta: 16, baseAcc: 83, baseFvr: 79 },
  { nm: 'محطة الرمل / المنشية', lat: 31.1995, lng: 29.8975, summer: { ac: 80, elec: 81, plumb: 75, lock: 60, road: 78 }, winter: { ac: 20, elec: 84, plumb: 90, lock: 52, road: 88 }, baseEta: 15, baseAcc: 86, baseFvr: 82 },
  { nm: 'جامعة الإسكندرية الأهلية (أبيس)', lat: 31.2145, lng: 29.9768, summer: { ac: 78, elec: 70, plumb: 62, lock: 42, road: 86 }, winter: { ac: 22, elec: 72, plumb: 76, lock: 40, road: 90 }, baseEta: 14, baseAcc: 89, baseFvr: 86 },
  { nm: 'لوران / فيكتوريا', lat: 31.2485, lng: 29.9755, summer: { ac: 85, elec: 76, plumb: 65, lock: 50, road: 68 }, winter: { ac: 21, elec: 74, plumb: 83, lock: 45, road: 73 }, baseEta: 12, baseAcc: 91, baseFvr: 88 },
  { nm: 'العجمي / البيطاش', lat: 31.1190, lng: 29.7820, summer: { ac: 94, elec: 85, plumb: 76, lock: 54, road: 88 }, winter: { ac: 18, elec: 81, plumb: 89, lock: 44, road: 85 }, baseEta: 23, baseAcc: 74, baseFvr: 72 }
];

function computeGisAnalytics() {
  var cfg = S.gisCfg || { layer: 'demand', season: 'auto', svc: 'all' };
  var m = new Date().getMonth() + 1;
  var effSeason = cfg.season === 'auto' ? ((m >= 5 && m <= 10) ? 'summer' : 'winter') : cfg.season;
  var svcKeys = ['plumb', 'elec', 'lock', 'ac', 'road'];

  var zones = GIS_ZONES.map(function (z) {
    var baseMap = effSeason === 'summer' ? z.summer : z.winter;
    var liveOrds = S.orders.filter(function (o) {
      return haversineKm(z.lat, z.lng, o.lat || 31.2156, o.lng || 29.9553) <= 2.8;
    });
    var demand = 0;
    var domSvc = 'ac';
    var maxV = -1;
    if (cfg.svc === 'all') {
      svcKeys.forEach(function (k) {
        var v = baseMap[k] + liveOrds.filter(function (o) { return o.svcId === k; }).length * 8;
        demand += v;
        if (v > maxV) { maxV = v; domSvc = k; }
      });
      demand = Math.min(100, Math.round(demand / svcKeys.length));
    } else {
      domSvc = cfg.svc;
      demand = Math.min(100, baseMap[cfg.svc] + liveOrds.filter(function (o) { return o.svcId === cfg.svc; }).length * 10);
    }

    var acceptedOrds = liveOrds.filter(function (o) { return o.st !== 'unassigned' && o.st !== 'cancelled'; }).length;
    var doneOrds = liveOrds.filter(function (o) { return o.st === 'done'; }).length;
    var accRate = liveOrds.length ? Math.round((z.baseAcc * 0.7) + ((acceptedOrds / liveOrds.length) * 100 * 0.3)) : z.baseAcc;
    var fvrRate = doneOrds ? Math.min(99, Math.round((z.baseFvr * 0.75) + 25)) : z.baseFvr;
    var avgEta = z.baseEta;
    var relScore = Math.max(40, Math.min(99, Math.round((accRate * 0.4) + (fvrRate * 0.4) + (Math.max(0, 30 - avgEta) * 0.9))));
    var recTechs = Math.max(1, Math.round(demand / 24));
    return {
      nm: z.nm, lat: z.lat, lng: z.lng, demand: demand, domSvc: domSvc,
      avgEta: avgEta, accRate: accRate, fvrRate: fvrRate, relScore: relScore,
      liveCnt: liveOrds.length, recTechs: recTechs
    };
  });

  // حساب نقاط تمركز الفنيين المثالية (Weighted Spatial Centroids)
  var sectors = [
    { nm: 'محور شرق (ميامي/سيدي بشر/المنتزه)', filter: function (z) { return z.lng >= 29.972 && z.lat >= 31.245; } },
    { nm: 'محور وسط (سموحة/سيدي جابر/أبيس)', filter: function (z) { return z.lng >= 29.93 && z.lat < 31.248; } },
    { nm: 'محور غرب ووسط البلد (محرم بك/الرمل)', filter: function (z) { return z.lng < 29.93 && z.lng >= 29.87; } },
    { nm: 'محور غرب الإسكندرية (العجمي)', filter: function (z) { return z.lng < 29.87; } }
  ];
  var hubs = [];
  sectors.forEach(function (sec) {
    var grp = zones.filter(sec.filter);
    if (!grp.length) return;
    var sw = 0, slat = 0, slng = 0, totRec = 0;
    grp.forEach(function (z) { sw += z.demand; slat += z.lat * z.demand; slng += z.lng * z.demand; totRec += z.recTechs; });
    hubs.push({
      nm: sec.nm,
      lat: +(slat / sw).toFixed(5),
      lng: +(slng / sw).toFixed(5),
      avgDemand: Math.round(sw / grp.length),
      recTechs: Math.max(2, Math.round(totRec * 0.65))
    });
  });

  return { zones: zones, hubs: hubs, season: effSeason };
}

function renderGisPanelHtml(mapId) {
  var cfg = S.gisCfg;
  var data = computeGisAnalytics();
  var topZones = data.zones.slice().sort(function (a, b) {
    return cfg.layer === 'demand' ? (b.demand - a.demand) : (a.relScore - b.relScore);
  });

  return '<div class="card stk">' +
    '<div class="btw"><strong class="sm">🛰️ نظام دعم القرار المكاني (GIS — الإسكندرية)</strong><span class="pill pri">' + (data.season === 'summer' ? '☀️ نموذج الصيف' : '🌧️ نموذج الشتاء/النوات') + '</span></div>' +
    '<div class="g2">' +
      '<button type="button" class="btn ' + (cfg.layer === 'demand' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="v2SetGisLayer(\'demand\')">🔥 التنبؤ وتمركز الفنيين</button>' +
      '<button type="button" class="btn ' + (cfg.layer === 'reliability' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="v2SetGisLayer(\'reliability\')">📈 مؤشر موثوقية المناطق</button>' +
    '</div>' +
    '<div class="g2">' +
      '<select class="inp" onchange="v2SetGisSeason(this.value)"><option value="auto" ' + (cfg.season === 'auto' ? 'selected' : '') + '>الموسم الحالي (تلقائي)</option><option value="summer" ' + (cfg.season === 'summer' ? 'selected' : '') + '>☀️ توقعات الصيف (تكييف/كهرباء)</option><option value="winter" ' + (cfg.season === 'winter' ? 'selected' : '') + '>🌧️ توقعات الشتاء (سباكة/طرق)</option></select>' +
      '<select class="inp" onchange="v2SetGisSvc(this.value)"><option value="all" ' + (cfg.svc === 'all' ? 'selected' : '') + '>كل الخدمات</option>' + SERVICES.map(function (s) { return '<option value="' + s.id + '" ' + (cfg.svc === s.id ? 'selected' : '') + '>' + s.ic + ' ' + esc(s.nm) + '</option>'; }).join('') + '</select>' +
    '</div>' +
    '<div id="' + mapId + '" class="map-wrap tall"></div>' +
    '<div class="box-pri xs">' + (cfg.layer === 'demand'
      ? '🔥 الدوائر الحمراء/البرتقالية توضح المناطق الأعلى طلباً المتوقعة، وعلامات <strong>★ السماوية</strong> توضح أفضل نقاط تمركز للفنيين لتقليل زمن الوصول.'
      : '📈 الألوان توضح <strong>مؤشر الموثوقية</strong> لكل حي (🟢 ممتاز 85%+ • 🟡 جيد 75-84% • 🔴 يحتاج دعم فنيين). اضغطي أي دائرة لعرض المؤشرات التفصيلية.') + '</div>' +
    (cfg.layer === 'demand'
      ? '<div class="stk"><strong class="xs">📍 نقاط التمركز المقترحة للفنيين (Spatial Clustering):</strong>' + data.hubs.map(function (hb) {
          return '<div class="btw xs" style="border-bottom:1px solid var(--bd);padding:4px 0"><span>⭐ ' + esc(hb.nm) + '</span><span class="pill pri">' + hb.recTechs + ' فني مقترح</span></div>';
        }).join('') + '</div>'
      : '') +
    '<div style="overflow-x:auto"><table class="gis-tbl"><thead><tr><th>المنطقة</th><th>' + (cfg.layer === 'demand' ? 'الطلب المتوقع' : 'الموثوقية') + '</th><th>متوسط الوصول</th><th>القبول</th><th>الحل أول زيارة</th></tr></thead><tbody>' +
    topZones.slice(0, 8).map(function (z) {
      var sv = SERVICES.find(function (x) { return x.id === z.domSvc; }) || { ic: '🔧' };
      return '<tr><td><strong>' + esc(z.nm) + '</strong> ' + sv.ic + '</td>' +
        '<td><span class="pill ' + (cfg.layer === 'demand' ? (z.demand >= 82 ? 'red' : (z.demand >= 65 ? 'warn' : 'ok')) : (z.relScore >= 85 ? 'ok' : (z.relScore >= 75 ? 'warn' : 'red'))) + '">' + (cfg.layer === 'demand' ? (z.demand + '%') : (z.relScore + '/100')) + '</span></td>' +
        '<td class="mono">' + z.avgEta + ' د</td><td class="mono">' + z.accRate + '%</td><td class="mono">' + z.fvrRate + '%</td></tr>';
    }).join('') +
    '</tbody></table></div></div>';
}

function mountGisMap(mapId) {
  var el = $(mapId);
  if (!el || typeof L === 'undefined') return;
  if (_v2GisMaps[mapId]) { try { _v2GisMaps[mapId].remove(); } catch (e) {} }
  var m = L.map(el, { zoomControl: true, attributionControl: false }).setView([31.225, 29.95], 11);
  _v2GisMaps[mapId] = m;
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { maxZoom: 18 }).addTo(m);

  var cfg = S.gisCfg;
  var data = computeGisAnalytics();
  data.zones.forEach(function (z) {
    var col = '#10b981';
    if (cfg.layer === 'demand') {
      col = z.demand >= 82 ? '#ef4444' : (z.demand >= 65 ? '#f59e0b' : '#10b981');
    } else {
      col = z.relScore >= 85 ? '#10b981' : (z.relScore >= 75 ? '#f59e0b' : '#ef4444');
    }
    var rad = cfg.layer === 'demand' ? (450 + z.demand * 11) : 950;
    var sv = SERVICES.find(function (x) { return x.id === z.domSvc; }) || { nm: z.domSvc };
    L.circle([z.lat, z.lng], { color: col, fillColor: col, fillOpacity: 0.34, weight: 2, radius: rad })
      .addTo(m)
      .bindPopup('<div style="direction:rtl;font-family:sans-serif;font-size:12px"><strong>' + esc(z.nm) + '</strong><br>' +
        '🔥 الطلب المتوقع: <strong>' + z.demand + '%</strong> (' + esc(sv.nm) + ')<br>' +
        '⏱️ متوسط الوصول: <strong>' + z.avgEta + ' دقيقة</strong><br>' +
        '✅ نسبة القبول: <strong>' + z.accRate + '%</strong><br>' +
        '🛠️ الحل من أول زيارة: <strong>' + z.fvrRate + '%</strong><br>' +
        '📊 مؤشر الموثوقية: <strong>' + z.relScore + '/100</strong></div>');
  });

  if (cfg.layer === 'demand') {
    data.hubs.forEach(function (hb) {
      var ic = L.divIcon({
        className: '',
        html: '<div style="background:#00e5ff;color:#070f1d;font-weight:900;font-size:11px;padding:3px 7px;border-radius:999px;border:2px solid #fff;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,.5)">⭐ ' + hb.recTechs + ' فني</div>',
        iconSize: [68, 24], iconAnchor: [34, 12]
      });
      L.marker([hb.lat, hb.lng], { icon: ic }).addTo(m)
        .bindPopup('<div style="direction:rtl;font-size:12px"><strong>نقطة تمركز مقترحة (GIS Hub)</strong><br>' + esc(hb.nm) + '<br>العدد المقترح: <strong>' + hb.recTechs + ' فني</strong></div>');
    });
  }
}

window.v2SetGisLayer = function (l) { S.gisCfg.layer = l; saveAll(); render(); };
window.v2SetGisSeason = function (s) { S.gisCfg.season = s; saveAll(); render(); };
window.v2SetGisSvc = function (v) { S.gisCfg.svc = v; saveAll(); render(); };

// 9) شاشة البداية المحدّثة (تسجيل جديد / تسجيل دخول + Google/FB/MS + حماية القُصّر)
function renderSocialButtonsHtml(mode) {
  return '<div class="social-grid">' +
    '<button type="button" class="btn-soc g" onclick="v2SocialAuth(\'google\',\'' + mode + '\')">🔴 Google</button>' +
    '<button type="button" class="btn-soc fb" onclick="v2SocialAuth(\'facebook\',\'' + mode + '\')">🔵 Facebook</button>' +
    '<button type="button" class="btn-soc ms" onclick="v2SocialAuth(\'microsoft\',\'' + mode + '\')">🪟 Microsoft</button>' +
  '</div>';
}

window.renderOnboarding = function () {
  var r = S.obRole || 'client';
  var mode = S.authMode || 'register';
  var h = '<div class="stk" style="padding:14px 12px 30px;width:100%">' +
    '<div class="hero ctr stk">' + logoSvg(96, true) + '<div class="xl b">نجدة — NAGDA V2</div><div class="xs" style="color:#9fb0c7">طوارئ الإسكندرية 24/7 • GIS + ETA + Gemini AI</div></div>' +
    '<div class="card row"><select class="inp" onchange="S.lang=this.value;applyTheme();saveAll();render()">' +
      Object.keys(V2_LANGS).map(function (k) { return '<option value="' + k + '" ' + (S.lang === k ? 'selected' : '') + '>' + V2_LANGS[k].nm + '</option>'; }).join('') +
    '</select><button type="button" class="btn btn-soft btn-sm" onclick="S.theme=S.theme===\'dark\'?\'light\':\'dark\';applyTheme();saveAll()">🌓</button></div>' +
    '<div class="stk">' +
      '<button type="button" class="role-card ' + (r === 'client' ? 'on' : '') + '" onclick="S.obRole=\'client\';render()"><div class="sv-ic">👤</div><div><div class="b">عميل / ولي أمر / قاصر محمي</div><div class="xs mut">حساب بالإيميل + حماية القُصّر + مساعد صوتي + Gemini AI</div></div></button>' +
      '<button type="button" class="role-card ' + (r === 'tech' ? 'on' : '') + '" onclick="S.obRole=\'tech\';render()"><div class="sv-ic">👷</div><div><div class="b">فني معتمد</div><div class="xs mut">توثيق البطاقة + هوية رقمية QR + موافقة الإدارة</div></div></button>' +
      '<button type="button" class="role-card ' + (r === 'admin' ? 'on' : '') + '" onclick="S.obRole=\'admin\';render()"><div class="sv-ic">🔐</div><div><div class="b">خدمة العملاء والإدارة (خاص)</div><div class="xs mut">لوحة العمليات + خرائط التنبؤ GIS مقفولة بـ PIN</div></div></button>' +
    '</div>';

  if (r === 'admin') {
    h += !S.adminCfg.setupDone
      ? '<div class="card stk"><strong class="sm">إعداد حساب الإدارة (مرة واحدة)</strong><input id="adNm" class="inp" placeholder="اسم الإدارة (مثلاً: رحمه)"><input id="adP1" class="inp mono" type="password" inputmode="numeric" placeholder="PIN (4-8 أرقام)"><input id="adP2" class="inp mono" type="password" inputmode="numeric" placeholder="تأكيد الـ PIN"><button type="button" class="btn btn-pri" onclick="setupAdmin()">إنشاء وقفل الحساب</button></div>'
      : '<div class="card stk"><strong class="sm">دخول لوحة الإدارة</strong><input id="adPin" class="inp mono ctr" type="password" inputmode="numeric" placeholder="أدخلي الـ PIN" onkeydown="if(event.key===\'Enter\')loginAdmin()"><button type="button" class="btn btn-pri" onclick="loginAdmin()">دخول</button></div>';
  } else {
    h += '<div class="auth-tabs">' +
      '<button type="button" class="auth-tab ' + (mode === 'register' ? 'on' : '') + '" onclick="v2SetAuthMode(\'register\')">🆕 تسجيل جديد (أول مرة)</button>' +
      '<button type="button" class="auth-tab ' + (mode === 'login' ? 'on' : '') + '" onclick="v2SetAuthMode(\'login\')">🔑 لديّ حساب (دخول)</button>' +
    '</div>';

    if (mode === 'login') {
      h += '<div class="card stk"><strong class="sm">' + (r === 'tech' ? '👷 تسجيل دخول الفني' : '👤 تسجيل دخول العميل') + '</strong>' +
        '<div class="xs mut">ادخلي بالإيميل والباسورد أو الحساب المربوط — حتى لو غيّرتي رقم موبايلك تقدرِ ترجعي لحسابك وتعدّلي الرقم بالداخل.</div>' +
        '<input id="lgEmail" class="inp mono" type="email" placeholder="البريد الإلكتروني *">' +
        '<input id="lgPass" class="inp" type="password" placeholder="كلمة المرور *" onkeydown="if(event.key===\'Enter\')' + (r === 'tech' ? 'v2LoginTech()' : 'v2LoginClient()') + '">' +
        '<button type="button" class="btn btn-org w100" onclick="' + (r === 'tech' ? 'v2LoginTech()' : 'v2LoginClient()') + '">🔓 دخول للحساب</button>' +
        '<div class="sep"></div><div class="xs ctr mut">أو الدخول السريع بالحساب المربوط:</div>' +
        renderSocialButtonsHtml('login') +
        (r === 'client' ? '<button type="button" class="btn btn-soft btn-sm w100" onclick="openRestoreModal()">🔄 استعادة حساب بكود NGDA1</button>' : '') +
      '</div>';
    } else {
      h += '<div class="card stk"><strong class="sm">' + (r === 'tech' ? '👷 تسجيل فني جديد (جميع البيانات إلزامية)' : '👤 تسجيل عميل جديد (جميع البيانات إلزامية)') + '</strong>' +
        '<div class="xs mut">الربط السريع بالإيميل (اختياري للسرعة مع إلزام باقي البيانات):</div>' +
        renderSocialButtonsHtml('register') +
        '<div id="v2SocStatus"></div>' +
        '<div id="obErrBox" class="box-red xs hidden"></div>' +
        '<input id="obNm" class="inp" placeholder="الاسم الكامل الرباعي *">' +
        '<input id="obEmail" class="inp mono" type="email" placeholder="البريد الإلكتروني *">' +
        '<div class="g2"><input id="obPass" class="inp" type="password" placeholder="كلمة المرور (6+ أحرف) *"><input id="obPass2" class="inp" type="password" placeholder="تأكيد كلمة المرور *"></div>' +
        '<div class="g2"><input id="obPh" class="inp mono" inputmode="tel" placeholder="رقم الهاتف (11 رقم) *"><input id="obDob" class="inp" type="date" onchange="v2OnDobChange()"></div>' +
        (r === 'client'
          ? '<div id="obMinorBox" class="minor-bar stk hidden"><strong class="xs">🛡️ نظام حماية القُصّر (&lt; 18 سنة) مفعّل تلقائياً</strong><div class="xs">يلزم إضافة بيانات ولي أمر أو شخص بالغ مسؤول لمتابعة والموافقة على طلباتك:</div>' +
            '<input id="obGuardNm" class="inp" placeholder="اسم ولي الأمر المسؤول *">' +
            '<div class="g2"><input id="obGuardPh" class="inp mono" inputmode="tel" placeholder="رقم هاتف ولي الأمر *"><input id="obGuardEm" class="inp mono" type="email" placeholder="إيميل ولي الأمر (للربط)"></div></div>'
          : '<div class="g2"><select id="obSvc" class="inp">' + SERVICES.map(function (s) { return '<option value="' + s.id + '">' + s.ic + ' ' + esc(s.nm) + '</option>'; }).join('') + '</select><input id="obFee" class="inp" type="number" value="120" placeholder="رسوم المعاينة *"></div>' +
            '<input id="obNid" class="inp mono" maxlength="14" inputmode="numeric" placeholder="الرقم القومي المصري (14 رقم) *">' +
            '<div class="box-pri stk xs"><strong>📸 مستندات التوثيق الإلزامية (لا يُفتح الحساب بدونها):</strong><div class="g3">' +
              '<div class="stk" style="gap:4px"><button type="button" class="btn btn-soft btn-sm" onclick="pickTechPhoto(\'front\')">🪪 وجه البطاقة <span id="docSt_front"></span></button><div id="docPv_front" class="doc-thumb-box"></div></div>' +
              '<div class="stk" style="gap:4px"><button type="button" class="btn btn-soft btn-sm" onclick="pickTechPhoto(\'back\')">🪪 ظهر البطاقة <span id="docSt_back"></span></button><div id="docPv_back" class="doc-thumb-box"></div></div>' +
              '<div class="stk" style="gap:4px"><button type="button" class="btn btn-cyan btn-sm" onclick="pickTechPhoto(\'selfie\')">🤳 سيلفي الوجه <span id="docSt_selfie"></span></button><div id="docPv_selfie" class="doc-thumb-box"></div></div>' +
            '</div></div>') +
        '<button type="button" class="btn btn-cyan btn-sm" onclick="quickGps(function(g){S.gps.lat=g.lat;S.gps.lng=g.lng;S.gps.area=g.area;$(\'obArea\').value=g.area;if(_maps.obMap)_maps.obMap.setPin(g.lat,g.lng,true);updateObPreview();},function(geo){if(geo.street&&$(\'obSt\'))$(\'obSt\').value=geo.street;if(geo.bldgNo&&$(\'obNo\'))$(\'obNo\').value=geo.bldgNo;updateObPreview();})">⚡ تحديد موقعي بالـ GPS الآن</button>' +
        '<div id="obMap" class="map-wrap" style="height:185px"></div>' +
        '<div class="g2"><label class="xs">نوع الموقع<select id="obType" class="inp" onchange="onObBldgTypeChange()">' + BLDG_TYPES.map(function (b) { return '<option value="' + esc(b) + '">' + esc(b) + '</option>'; }).join('') + '</select></label>' +
        '<label class="xs">اسم المنطقة<select id="obArea" class="inp" onchange="var a=ALEX_AREAS.find(function(x){return x.nm===this.value;}.bind(this));if(a){S.gps.lat=a.lat;S.gps.lng=a.lng;if(_maps.obMap)_maps.obMap.setPin(a.lat,a.lng,true);}updateObPreview()">' + ALEX_AREAS.map(function (a) { return '<option value="' + esc(a.nm) + '" ' + (S.gps.area === a.nm ? 'selected' : '') + '>' + esc(a.nm) + '</option>'; }).join('') + '</select></label></div>' +
        '<div id="obDynBldg" class="stk">' + renderDynamicBldgFields('ob', 'عمارة سكنية', {}, 'updateObPreview()') + '</div>' +
        '<div id="obAddrPreview" class="box-pri xs">📍 ' + esc(formatShortAddr(S.gps)) + '</div>' +
        '<button type="button" class="btn btn-org w100" onclick="' + (r === 'tech' ? 'v2RegTech()' : 'v2RegClient()') + '">✅ تأكيد التسجيل وفتح الحساب</button></div>';
    }
  }
  h += '<div class="g2"><button type="button" class="btn btn-cyan btn-sm" onclick="triggerPwaInstall()">📲 تثبيت التطبيق</button><button type="button" class="btn btn-soft btn-sm" onclick="openAboutModal()">ℹ️ عن التطبيق</button></div></div>';

  $('view').innerHTML = h;
  if (r !== 'admin' && mode === 'register') {
    setTimeout(function () {
      createMap('obMap', { lat: S.gps.lat, lng: S.gps.lng, zoom: 14, pin: { lat: S.gps.lat, lng: S.gps.lng }, onClick: function (ll) { S.gps.lat = ll.lat; S.gps.lng = ll.lng; $('obArea').value = nearestAlexArea(ll.lat, ll.lng).nm; updateObPreview(); } });
      updateObPreview();
    }, 40);
  }
};

// 10) إنشاء الطلبات + التوجيه بـ ETA + حماية القُصّر + تتبع مسار OSRM
window.createOrder = function (svcId, mode, techId, note, pay) {
  var c = S.customer; if (!c) { toast('سجّلي دخولك أولاً'); return null; }
  var sv = SERVICES.find(function (x) { return x.id === svcId; }) || SERVICES[0];
  var triage = classifySeverityLocal(note || '');
  if (triage.level === 'critical') {
    if (isMinorAcc(c)) v2LogMinorCriticalAlert(triage.label + ' — ' + note);
    window.v2OpenTriageModal(note);
    return null;
  }

  var chosen = (mode === 'manual' && techId)
    ? S.techs.find(function (t) { return t.id === techId; })
    : findBestTech(sv.id, S.gps.lat, S.gps.lng, []);
  var etaInfo = chosen ? calcAlexEta(S.gps.lat, S.gps.lng, chosen.lat, chosen.lng) : null;
  var price = chosen && chosen.fee ? Number(chosen.fee) : sv.base;
  var minor = isMinorAcc(c);
  var oid = 'ORD' + Math.floor(1000 + Math.random() * 9000);
  var now = Date.now();
  var visitOtp = String(Math.floor(1000 + Math.random() * 9000));

  var o = {
    id: oid,
    clId: c.id,
    clNm: c.nm,
    clPh: c.ph,
    isMinorOrder: minor,
    guardianNm: minor ? (c.guardianNm || '') : '',
    guardianEmail: minor ? (c.guardianEmail || '') : '',
    guardianPh: minor ? (c.guardianPh || '') : '',
    guardianApproved: !minor,
    adultPresentConfirmed: !minor,
    visitOtp: visitOtp,
    visitStartedWithOtp: false,
    severity: S.orderDraft.triageLevel || triage.level,
    svcId: sv.id,
    svcNm: sv.nm,
    price: price,
    pay: pay || 'cash',
    lat: S.gps.lat,
    lng: S.gps.lng,
    area: S.gps.area || 'سموحة',
    ad: formatShortAddr(S.gps),
    note: note || '',
    techId: chosen ? chosen.id : '',
    techNm: chosen ? chosen.nm : 'بانتظار فني',
    techPh: chosen ? chosen.ph : '',
    techLat: chosen ? chosen.lat : S.gps.lat,
    techLng: chosen ? chosen.lng : S.gps.lng,
    etaMin: etaInfo ? etaInfo.etaMin : 15,
    roadKm: etaInfo ? etaInfo.roadKm : 0,
    corridor: etaInfo ? etaInfo.corridor : '',
    pin: visitOtp,
    st: minor ? 'awaiting_guardian' : (chosen ? 'pending_accept' : 'unassigned'),
    triedTechs: chosen ? [chosen.id] : [],
    acceptDeadline: (!minor && chosen) ? (now + Number(S.slaCfg.acceptSec || 300) * 1000) : 0,
    moveDeadline: 0,
    messages: [{ id: uid('m'), from: 'sys', name: 'نجدة', tx: minor ? ('🛡️ طلب آمن للقاصر #' + oid + ' — بانتظار موافقة ولي الأمر') : ('تم إنشاء الطلب #' + oid + (etaInfo ? (' • زمن الوصول المتوقع ~' + etaInfo.etaMin + ' د') : '')), t: tm() }],
    t: tm()
  };

  if (minor) v2AddVisitNotif(o, '📩 طلب جديد بانتظار موافقتك', 'طلب ' + sv.nm + ' — الفني المقترح: ' + o.techNm);
  S.orders.unshift(o);
  if (!minor && S.checkInCfg.autoOnOrder) startCheckInTimer(S.checkInCfg.defaultMin || 15, oid);
  saveAll(); syncOrderFirebase(o);
  return o;
};

window.openOrderModal = function (svcId) {
  var sv = SERVICES.find(function (x) { return x.id === svcId; }) || SERVICES[0];
  S.orderDraft.svcId = sv.id;
  var preNote = S.orderDraft.prefillNote || '';
  S.orderDraft.prefillNote = '';
  var techs = (window.activeTechsForOrder ? activeTechsForOrder(sv.id, []) : S.techs.filter(function (t) { return t.verified === 'approved' && t.available !== false && t.svc === sv.id; }))
    .map(function (t) { return { t: t, eta: calcAlexEta(S.gps.lat, S.gps.lng, t.lat, t.lng) }; })
    .sort(function (a, b) { return a.eta.etaMin - b.eta.etaMin; });

  var payOpts = '<option value="cash">كاش عند الزيارة</option>' +
    (S.payCfg && S.payCfg.vodafone ? '<option value="vodafone">فودافون كاش</option>' : '') +
    (S.payCfg && S.payCfg.instapay ? '<option value="instapay">إنستاباي</option>' : '') +
    (S.payCfg && S.payCfg.paymob ? '<option value="paymob">دفع إلكتروني</option>' : '');

  var minor = isMinorAcc(S.customer);
  var bestEta = techs[0] ? ('⏱️ أسرع فني متاح: ' + techs[0].t.nm + ' (~' + techs[0].eta.etaMin + ' د عبر ' + techs[0].eta.corridor + ')') : 'سيتم التوجيه تلقائياً لأقرب فني معتمد متاح';

  modal('<div class="stk"><div class="btw"><strong>' + sv.ic + ' ' + esc(sv.nm) + ' (' + sv.base + ' ج.م)</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    (minor ? '<div class="minor-bar xs">🛡️ <strong>طلب آمن للقاصر مفعّل:</strong> سيصل إشعار فوري لولي أمرك للموافقة وتأكيد حضور شخص بالغ قبل كشف عنوانك التفصيلي أو إرسال الفني.</div>' : '') +
    '<div class="box-pri xs">📍 ' + esc(formatShortAddr(S.gps)) + '<br>' + esc(bestEta) + '</div>' +
    '<div class="g2"><button type="button" class="btn ' + (S.orderDraft.mode === 'auto' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.orderDraft.mode=\'auto\';openOrderModal(\'' + sv.id + '\')">⚡ الأسرع وصولاً (ETA)</button>' +
    '<button type="button" class="btn ' + (S.orderDraft.mode === 'manual' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.orderDraft.mode=\'manual\';openOrderModal(\'' + sv.id + '\')">🎯 اختاري فني معيّن</button></div>' +
    (S.orderDraft.mode === 'manual' ? (techs.length ? '<select id="ordTech" class="inp">' + techs.map(function (x) {
      return '<option value="' + esc(x.t.id) + '" ' + (x.t.id === S.orderDraft.techId ? 'selected' : '') + '>' + esc(x.t.nm) + ' • ⏱️ ' + x.eta.etaMin + ' د (' + x.eta.roadKm + ' كم) • ' + x.t.fee + ' ج.م</option>';
    }).join('') + '</select>' : '<div class="box-warn xs">لا يوجد فني معتمد لهذا التخصص حالياً.</div>') : '') +
    '<label class="xs">طريقة الدفع<select id="ordPay" class="inp">' + payOpts + '</select></label>' +
    '<input id="ordNote" class="inp" value="' + esc(preNote) + '" placeholder="وصفي المشكلة (يتم فحص الخطورة تلقائياً)..." oninput="v2LiveOrderCheck(this.value)">' +
    '<div id="ordLiveSev"></div>' +
    '<button type="button" class="btn btn-org w100" onclick="submitOrderModal()">' + (minor ? '🛡️ إرسال الطلب لموافقة ولي الأمر' : '✅ تأكيد الطلب الآن') + '</button></div>');
  if (preNote) v2LiveOrderCheck(preNote);
};

window.v2LiveOrderCheck = function (val) {
  var box = $('ordLiveSev'); if (!box) return;
  if (!val || val.trim().length < 3) { box.innerHTML = ''; return; }
  var r = classifySeverityLocal(val);
  box.innerHTML = '<div class="' + (r.level === 'critical' ? 'box-red' : (r.level === 'urgent' ? 'box-warn' : 'box-ok')) + ' xs"><strong>' + esc(r.label) + '</strong> — ' + esc(r.steps[0]) + '</div>';
};

window.submitOrderModal = function () {
  var o = createOrder(S.orderDraft.svcId, S.orderDraft.mode, $('ordTech') ? $('ordTech').value : '', $('ordNote') ? $('ordNote').value.trim() : '', $('ordPay') ? $('ordPay').value : 'cash');
  if (!o) return;
  S.orderDraft.mode = 'auto'; S.orderDraft.techId = ''; S.orderDraft.triageLevel = '';
  closeModal(); S.tab = 'orders'; render();
  toast(o.st === 'awaiting_guardian' ? '🛡️ تم إرسال الطلب لموافقة ولي الأمر' : ('✅ تم إنشاء الطلب #' + o.id));
};

window.openOrdTrackModal = function (oid) {
  var o = S.orders.find(function (x) { return x.id === oid; }); if (!o) return;
  var eta = o.techId ? calcAlexEta(o.lat, o.lng, o.techLat || o.lat, o.techLng || o.lng) : null;
  modal('<div class="stk"><div class="btw"><strong>🗺️ تتبع #' + esc(o.id) + '</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div id="trkMap" class="map-wrap"></div>' +
    '<div id="trkEtaBox" class="box-pri xs"><strong>' + esc(STATUS_AR[o.st] || o.st) + '</strong> • 👷 ' + esc(o.techNm) +
      (eta ? ('<br>⏱️ الوصول المتوقع: <strong>' + eta.etaMin + ' دقيقة</strong> (' + eta.roadKm + ' كم • ' + esc(eta.corridor) + ' • ' + esc(eta.trafficLbl) + ')') : '') +
      '<br>📍 ' + esc(o.ad) + '</div>' +
    '<div class="g2">' +
      (o.techId ? '<button type="button" class="btn btn-cyan btn-sm" onclick="v2OpenTechQr(\'' + jsArg(o.techId) + '\',\'' + jsArg(o.id) + '\')">🪪 هوية الفني QR</button>' : '<span></span>') +
      '<button type="button" class="btn btn-soft btn-sm" onclick="openOrdChat(\'' + jsArg(o.id) + '\',\'client\')">💬 رسائل الطلب</button>' +
    '</div>' +
    (canSeeTechPhone(o) ? '<a class="btn btn-ok btn-sm" href="tel:' + esc(cleanPhone(o.techPh)) + '">📞 اتصال بالفني (' + esc(o.techPh) + ')</a>' : '<div class="box-warn xs">🔒 رقم هاتف الفني يظهر تلقائياً بمجرد قبوله للطلب.</div>') + '</div>');

  setTimeout(function () {
    var el = $('trkMap');
    if (!el || typeof L === 'undefined') return;
    if (_v2GisMaps.trkMap) { try { _v2GisMaps.trkMap.remove(); } catch (e) {} }
    var m = L.map(el, { zoomControl: true, attributionControl: false }).setView([o.lat, o.lng], 13);
    _v2GisMaps.trkMap = m;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(m);
    L.circleMarker([o.lat, o.lng], { radius: 9, color: '#00b8d4', fillColor: '#00e5ff', fillOpacity: 0.9 }).addTo(m).bindPopup('موقع الطلب');
    if (o.techId) {
      L.circleMarker([o.techLat || o.lat, o.techLng || o.lng], { radius: 9, color: '#ff3d00', fillColor: '#ff6d00', fillOpacity: 0.9 }).addTo(m).bindPopup(esc(o.techNm));
      fetchOsrmRoute(o.techLat || o.lat, o.techLng || o.lng, o.lat, o.lng, function (rt) {
        if (!_v2GisMaps.trkMap) return;
        if (rt && rt.pts.length) {
          var pl = L.polyline(rt.pts, { color: '#00e5ff', weight: 4 }).addTo(m);
          m.fitBounds(pl.getBounds(), { padding: [24, 24] });
          if ($('trkEtaBox')) $('trkEtaBox').innerHTML += '<br>🛣️ <strong>توجيه شبكة الطرق (OSRM):</strong> ' + rt.etaMin + ' دقيقة • ' + rt.roadKm + ' كم';
        } else {
          L.polyline([[o.techLat || o.lat, o.techLng || o.lng], [o.lat, o.lng]], { color: '#ff6d00', dashArray: '6 6', weight: 3 }).addTo(m);
        }
      });
    }
  }, 50);
};

// 11) شاشات العميل المحدّثة (تضم كل ميزات V2)
window.renderClient = function () {
  var c = S.customer;
  var minor = isMinorAcc(c);
  var adult = isAdultGuardian(c);
  var myOrds = S.orders.filter(function (o) { return c && o.clId === c.id; });
  var guardPendingOrds = adult ? S.orders.filter(function (o) { return o.st === 'awaiting_guardian' && canGuardianManageOrder(c, o); }) : [];
  var guardAlerts = adult ? S.minorAlerts.filter(function (a) {
    return (c.email && a.guardianEmail && normEmail(a.guardianEmail) === normEmail(c.email)) ||
           (c.ph && a.guardianPh && normPhoneKey(a.guardianPh) === normPhoneKey(c.ph));
  }) : [];
  var gBadge = guardPendingOrds.length + guardAlerts.length;

  var hdr = '<div class="hdr"><div class="hdr-brand">' + logoSvg(34, false) + '<div><span>نجدة</span><span class="sub">NAGDA V2</span></div></div><div class="row"><button type="button" class="btn btn-soft btn-sm" onclick="openAccountSwitchModal()" title="تبديل الحساب">⇄</button><button type="button" class="btn btn-soft btn-sm" onclick="S.theme=S.theme===\'dark\'?\'light\':\'dark\';applyTheme();saveAll()">🌓</button></div></div>';
  var body = '';

  if (S.tab === 'home') {
    body = renderCheckInBanner() +
      '<div class="hero stk"><div class="btw"><div><div class="lg b">أهلاً يا ' + esc(c ? c.nm.split(' ')[0] : 'عميل') + ' 👋</div><div class="xs" style="color:#b6c7dc">' + (minor ? '🛡️ حساب قاصر محمي (&lt; 18 سنة)' : '👤 عميل / ولي أمر معتمد') + '</div></div><button type="button" class="btn btn-org btn-sm" onclick="openCheckInModal()">🛡️ اطمئنان</button></div>' +
      '<div class="xs" style="background:rgba(255,255,255,.07);padding:7px 9px;border-radius:10px">📍 ' + esc(formatShortAddr(S.gps)) + '</div>' +
      '<div class="g2"><button type="button" class="btn btn-cyan btn-sm" onclick="quickGps(function(g){S.gps.lat=g.lat;S.gps.lng=g.lng;S.gps.area=g.area;S.gps.acc=g.acc;saveAll();render();})">⚡ تحديد موقعي GPS</button><button type="button" class="btn btn-soft btn-sm" style="background:rgba(255,255,255,.1);color:#fff" onclick="openAddrModal()">🏠 تعديل العنوان</button></div></div>' +
      (minor ? '<div class="minor-bar stk"><div class="btw"><strong>🛡️ وضع حماية القُصّر مفعّل</strong><span class="pill pri">&lt; 18 سنة</span></div><div class="xs">للطوارئ الخطيرة: استغاثة فورية بلا انتظار. للصيانة العادية: موافقة ولي الأمر + كود الزيارة.</div><button type="button" class="btn btn-indigo w100" onclick="v2OpenMinorSafeModal()">🛡️ طلب آمن للقاصر (Safe Request)</button></div>' : '') +
      '<div class="g2">' +
        '<button type="button" class="btn btn-pri" style="padding:12px 8px;flex-direction:column;gap:3px" onclick="v2OpenVoiceModal()"><span style="font-size:20px">🎤</span><span class="xs">اطلب بصوتك (مصري)</span></button>' +
        '<button type="button" class="btn btn-cyan" style="padding:12px 8px;flex-direction:column;gap:3px" onclick="v2OpenTriageModal(\'\')"><span style="font-size:20px">🧠</span><span class="xs">تصنيف خطورة الحالة</span></button>' +
      '</div>' +
      '<div class="card stk"><strong class="sm">⚡ اطلب خدمة طوارئ (توجيه بأسرع زمن وصول ETA)</strong><div class="sv-grid">' + SERVICES.map(function (s) {
        return '<button type="button" class="sv-card" onclick="openOrderModal(\'' + s.id + '\')"><div class="sv-ic">' + s.ic + '</div><div><div class="b sm">' + esc(s.nm) + '</div><div class="xs mut">' + s.base + ' ج.م</div></div></button>';
      }).join('') + '</div></div>' +
      '<div class="card stk"><strong class="sm">🚨 خطوط الطوارئ الرسمية في مصر</strong><div class="em-grid">' + EMERGENCY_NUMS.map(function (e) {
        return '<a class="em-btn" href="tel:' + e.n + '"><span>' + e.ic + ' ' + e.nm + '</span><span class="mono">' + e.n + '</span></a>';
      }).join('') + '</div></div>';
  } else if (S.tab === 'map') {
    body = '<div class="card stk">' +
      '<div class="g3">' +
        '<button type="button" class="btn ' + (S.clMapView === 'interactive' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.clMapView=\'interactive\';render()">🛰️ تفاعلية</button>' +
        '<button type="button" class="btn ' + (S.clMapView === 'google' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.clMapView=\'google\';render()">🗺️ جوجل</button>' +
        '<button type="button" class="btn ' + (S.clMapView === 'gis' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.clMapView=\'gis\';render()">📊 ذكاء GIS</button>' +
      '</div>';
    if (S.clMapView === 'gis') {
      body += '</div>' + renderGisPanelHtml('clGisMap');
    } else {
      body += '<div class="area-strip">' + ALEX_AREAS.map(function (a) { return '<button type="button" class="chip ' + (S.gps.area === a.nm ? 'on' : '') + '" onclick="S.gps.area=\'' + jsArg(a.nm) + '\';S.gps.lat=' + a.lat + ';S.gps.lng=' + a.lng + ';saveAll();render()">' + esc(a.nm) + '</button>'; }).join('') + '</div>' +
        (S.clMapView === 'google'
          ? (isOffline() ? '<div class="box-warn xs ctr">📵 خرائط جوجل تحتاج إنترنت.</div>'
            : '<div class="row btw"><span class="xs b" style="color:var(--ok)">Google Maps</span><div class="row"><button type="button" class="chip ' + (S.googleMapType === 'm' ? 'on' : '') + '" onclick="S.googleMapType=\'m\';render()">شوارع</button><button type="button" class="chip ' + (S.googleMapType === 'h' ? 'on' : '') + '" onclick="S.googleMapType=\'h\';render()">قمر صناعي</button></div></div><div class="map-wrap tall"><iframe style="width:100%;height:100%;border:0" allowfullscreen src="' + buildGoogleEmbedUrl(S.gps.lat, S.gps.lng, S.googleMapType) + '"></iframe></div>')
          : '<div id="clMap" class="map-wrap tall"></div>') +
        '<div class="row"><input id="clPasteInp" class="inp mono xs" placeholder="الصقي رقم أو رابط Google Maps..."><button type="button" class="btn btn-cyan btn-sm" onclick="applyPasteLoc()">تطبيق</button></div>' +
        '<div class="box-pri xs">📍 ' + esc(formatShortAddr(S.gps)) + '<br><span class="mono">' + S.gps.lat.toFixed(6) + ', ' + S.gps.lng.toFixed(6) + '</span></div>' +
        externalNavLinksHtml(S.gps.lat, S.gps.lng) + '</div>';
    }
  } else if (S.tab === 'techs') {
    var list = S.techs.filter(function (t) { return t.verified === 'approved'; });
    if (S.techFavOnly) list = list.filter(function (t) { return S.favs.indexOf(t.id) >= 0; });
    if (S.techSvcFilter !== 'all') list = list.filter(function (t) { return t.svc === S.techSvcFilter; });
    if (S.techSearch.trim()) { var qs = S.techSearch.trim().toLowerCase(); list = list.filter(function (t) { return (t.nm + ' ' + t.area).toLowerCase().indexOf(qs) >= 0; }); }
    list.sort(function (a, b) {
      if (S.techSort === 'rate') return techRatingFull(b.id).avg - techRatingFull(a.id).avg;
      return calcAlexEta(S.gps.lat, S.gps.lng, a.lat, a.lng).etaMin - calcAlexEta(S.gps.lat, S.gps.lng, b.lat, b.lng).etaMin;
    });
    body = '<div class="card stk"><strong class="sm">👷 الفنيون المعتمدون — مرتّبون بالأسرع وصولاً (ETA)</strong>' +
      '<input class="inp" placeholder="ابحثي بالاسم أو المنطقة..." value="' + esc(S.techSearch) + '" oninput="S.techSearch=this.value;render()">' +
      '<div class="g2"><select class="inp" onchange="S.techSvcFilter=this.value;render()"><option value="all">كل التخصصات</option>' + SERVICES.map(function (s) { return '<option value="' + s.id + '" ' + (S.techSvcFilter === s.id ? 'selected' : '') + '>' + s.ic + ' ' + esc(s.nm) + '</option>'; }).join('') + '</select>' +
      '<select class="inp" onchange="S.techSort=this.value;render()"><option value="dist" ' + (S.techSort === 'dist' ? 'selected' : '') + '>⏱️ الأسرع وصولاً (ETA)</option><option value="rate" ' + (S.techSort === 'rate' ? 'selected' : '') + '>⭐ الأعلى تقييماً</option></select></div></div>' +
      (list.length ? list.map(function (t) {
        var rt = techRatingFull(t.id);
        var eta = calcAlexEta(S.gps.lat, S.gps.lng, t.lat, t.lng);
        return '<div class="card stk"><div class="btw"><div><div class="b">' + esc(t.nm) + ' <span class="pill ok">موثّق ✓</span></div><div class="xs mut">' + esc(t.area) + ' • ⏱️ <strong>' + eta.etaMin + ' دقيقة</strong> (' + eta.roadKm + ' كم) • ' + t.fee + ' ج.م</div></div><div class="ctr"><div class="b" style="color:#ffb300">★ ' + (rt.cnt ? rt.avg : 'جديد') + '</div><span class="pill ' + eta.trafficCls + '">' + esc(eta.trafficLbl) + '</span></div></div>' +
          '<div class="row wrap" style="gap:5px"><button type="button" class="btn btn-cyan btn-sm" onclick="v2OpenTechQr(\'' + jsArg(t.id) + '\',\'\')">🪪 الهوية QR</button><button type="button" class="btn btn-soft btn-sm" onclick="openTechReviewsModal(\'' + jsArg(t.id) + '\')">💬 الآراء (' + rt.cnt + ')</button><button type="button" class="btn btn-pri btn-sm" onclick="S.orderDraft.mode=\'manual\';S.orderDraft.techId=\'' + jsArg(t.id) + '\';openOrderModal(\'' + jsArg(t.svc) + '\')">اطلب الآن</button></div></div>';
      }).join('') : '<div class="card ctr xs mut">لا يوجد فنيون معتمدون مطابقون حالياً.</div>');
  } else if (S.tab === 'orders') {
    body = '<div class="stk"><strong class="sm">📋 طلباتي (' + myOrds.length + ')</strong>' +
      (myOrds.length ? myOrds.map(function (o) {
        var seePh = canSeeTechPhone(o);
        var sevPill = o.severity === 'urgent' ? '<span class="pill warn">🟠 عاجل</span>' : '<span class="pill ok">🟢 صيانة</span>';
        return '<div class="card stk"><div class="btw"><strong>#' + esc(o.id) + ' • ' + esc(o.svcNm) + '</strong><span class="pill ' + (STATUS_CLS[o.st] || '') + '">' + esc(STATUS_AR[o.st] || o.st) + '</span></div>' +
          '<div class="row wrap" style="gap:5px">' + sevPill + (o.isMinorOrder ? '<span class="pill pri">🛡️ طلب قاصر محمي</span>' : '') + (o.etaMin ? '<span class="pill">⏱️ ~' + o.etaMin + ' د</span>' : '') + '</div>' +
          '<div class="xs mut">👷 ' + esc(o.techNm) + ' • ' + o.price + ' ج.م (' + esc(v2PayLbl(o.pay)) + ')' +
          (!o.isMinorOrder ? (' • 🔐 كود الزيارة: <strong class="mono">' + esc(o.visitOtp || o.pin) + '</strong>') : ' • 🔐 كود الزيارة لدى ولي الأمر فقط') +
          '<br>📍 ' + esc(o.ad) + '</div>' +
          v2PayBox(o) +
          (o.st === 'awaiting_guardian' ? '<div class="minor-bar xs">⏳ بانتظار موافقة ولي الأمر (' + esc(o.guardianNm || 'ولي الأمر') + ') وتأكيد حضور شخص بالغ — عنوانك التفصيلي مخفي عن الفني حالياً.</div>' : '') +
          '<div class="row wrap" style="gap:5px"><button type="button" class="btn btn-cyan btn-sm" onclick="openOrdTrackModal(\'' + jsArg(o.id) + '\')">🗺️ تتبع المسار</button>' +
          (o.techId ? '<button type="button" class="btn btn-soft btn-sm" onclick="v2OpenTechQr(\'' + jsArg(o.techId) + '\',\'' + jsArg(o.id) + '\')">🪪 QR الفني</button>' : '') +
          '<button type="button" class="btn btn-soft btn-sm" onclick="openOrdChat(\'' + jsArg(o.id) + '\',\'client\')">💬 رسائل</button>' +
          (seePh ? '<a class="btn btn-ok btn-sm" href="tel:' + esc(cleanPhone(o.techPh)) + '">📞 اتصال</a>' : '') +
          (o.st === 'done' && o.techId ? '<button type="button" class="btn btn-pri btn-sm" onclick="openReviewModal(\'' + jsArg(o.techId) + '\')">⭐ تقييم</button>' : '') +
          (o.st !== 'done' && o.st !== 'cancelled' ? '<button type="button" class="btn btn-red btn-sm" onclick="var x=S.orders.find(function(z){return z.id===\'' + jsArg(o.id) + '\'});if(x){x.st=\'cancelled\';saveAll();render();}">إلغاء</button>' : '') +
          '</div></div>';
      }).join('') : '<div class="card ctr xs mut">لا توجد طلبات مسجّلة حتى الآن.</div>') + '</div>';
  } else if (S.tab === 'guardian' && adult) {
    var trackedMinorOrds = S.orders.filter(function (o) { return o.isMinorOrder && canGuardianManageOrder(c, o); });
    var myNotifs = S.visitNotifs.filter(function (n) {
      return (c.email && n.guardianEmail && normEmail(n.guardianEmail) === normEmail(c.email)) ||
             (c.ph && n.guardianPh && normPhoneKey(n.guardianPh) === normPhoneKey(c.ph));
    });
    body = '<div class="stk"><div class="card stk"><strong class="sm">👨‍👩‍👧 مركز حماية القُصّر وإشراف ولي الأمر</strong><div class="xs mut">تظهر هنا طلبات القُصّر المرتبطين بإيميلك (<span class="mono">' + esc(c.email || '—') + '</span>) أو رقمك (<span class="mono">' + esc(c.ph || '—') + '</span>) للموافقة والمتابعة اللحظية وكود الزيارة.</div></div>' +
      (guardAlerts.length ? '<div class="card stk"><strong class="sm" style="color:var(--red)">🚨 تنبيهات الخطر الفوري للقاصر (' + guardAlerts.length + ')</strong>' + guardAlerts.map(function (a) {
        return '<div class="box-red xs"><strong>[' + esc(a.t) + '] ' + esc(a.childNm) + '</strong>: ' + esc(a.reason) + '<br>📍 ' + esc(a.ad) + '</div>';
      }).join('') + '</div>' : '') +
      (trackedMinorOrds.length ? trackedMinorOrds.map(function (o) {
        var techObj = S.techs.find(function (t) { return t.id === o.techId; });
        var selfie = techObj && techObj.docs && techObj.docs.selfie;
        return '<div class="card stk"><div class="btw"><strong>🛡️ #' + esc(o.id) + ' — ' + esc(o.clNm) + '</strong><span class="pill ' + (STATUS_CLS[o.st] || 'warn') + '">' + esc(STATUS_AR[o.st] || o.st) + '</span></div>' +
          '<div class="row">' +
            (selfie ? '<img src="' + selfie + '" style="width:48px;height:48px;border-radius:50%;object-fit:cover;border:2px solid var(--ok)">' : '<div class="sv-ic">👷</div>') +
            '<div class="xs"><strong>الفني: ' + esc(o.techNm) + '</strong> ' + (techObj && techObj.verified === 'approved' ? '<span class="pill ok">موثّق ✓</span>' : '') + '<br>الخدمة: ' + esc(o.svcNm) + ' (' + o.price + ' ج.م) • ⏱️ الوصول المتوقع: ' + (o.etaMin || 12) + ' د</div>' +
          '</div>' +
          (o.st === 'awaiting_guardian'
            ? '<label class="row xs"><input id="admAdult_' + esc(o.id) + '" type="checkbox"><span>أقرّ بحضور شخص بالغ مسؤول مع القاصر طوال الزيارة</span></label>' +
              '<div class="g2"><button type="button" class="btn btn-ok btn-sm" onclick="v2ApproveMinorOrder(\'' + jsArg(o.id) + '\')">✅ موافقة وإصدار كود الزيارة</button><button type="button" class="btn btn-red btn-sm" onclick="v2RejectMinorOrder(\'' + jsArg(o.id) + '\')">⛔ رفض</button></div>'
            : '<div class="box-ok xs btw"><span>🔐 كود تأكيد الزيارة (OTP): <strong class="mono lg">' + esc(o.visitOtp || o.pin) + '</strong></span><button type="button" class="btn btn-cyan btn-sm" onclick="openOrdTrackModal(\'' + jsArg(o.id) + '\')">🗺️ تتبع مباشر</button></div>') +
          (o.techId ? '<button type="button" class="btn btn-soft btn-sm" onclick="v2OpenTechQr(\'' + jsArg(o.techId) + '\',\'' + jsArg(o.id) + '\')">🪪 عرض الهوية الرقمية للفني (QR)</button>' : '') +
        '</div>';
      }).join('') : '<div class="card ctr xs mut">لا توجد طلبات قُصّر مرتبطة بك حالياً.</div>') +
      '<div class="card stk"><strong class="sm">🔔 إشعارات الزيارة اللحظية (وصول / بدء / انتهاء)</strong>' +
      (myNotifs.length ? myNotifs.slice(0, 12).map(function (n) {
        return '<div class="xs" style="border-bottom:1px solid var(--bd);padding:5px 0"><strong>[' + esc(n.t) + '] ' + esc(n.stage) + '</strong> — #' + esc(n.orderId) + ' (' + esc(n.childNm) + ')<br><span class="mut">' + esc(n.detail) + '</span></div>';
      }).join('') : '<div class="xs mut">ستظهر هنا إشعارات وصول الفني وبدء الخدمة وانتهائها تلقائياً.</div>') + '</div></div>';
  } else {
    body = '<div class="stk"><div class="card stk"><div class="btw"><div><div class="b">' + esc(c ? c.nm : '—') + '</div><div class="xs mut mono">' + esc(c ? (c.email || 'بدون إيميل') : '') + '</div><div class="xs mut mono">📱 ' + esc(c ? c.ph : '') + '</div></div><span class="pill pri">' + esc(provLabel(c && c.provider)) + '</span></div>' +
      (minor ? '<div class="box-pri xs">👨‍👩‍👧 ولي الأمر المرتبط: <strong>' + esc(c.guardianNm || '—') + '</strong> (<span class="mono">' + esc(c.guardianEmail || c.guardianPh || '—') + '</span>)</div>' : '') +
      '<div class="g2"><button type="button" class="btn btn-ok btn-sm" onclick="v2OpenChangePhone(\'client\')">📱 تعديل رقم الهاتف</button><button type="button" class="btn btn-soft btn-sm" onclick="openCheckInModal()">🛡️ اطمئنان</button></div></div>' +
      '<div class="card stk"><strong class="sm">🎨 اللغة والمظهر</strong><div class="row"><select class="inp" onchange="S.lang=this.value;applyTheme();saveAll();render()">' + Object.keys(V2_LANGS).map(function (k) { return '<option value="' + k + '" ' + (S.lang === k ? 'selected' : '') + '>' + V2_LANGS[k].nm + '</option>'; }).join('') + '</select><button type="button" class="btn btn-soft btn-sm" onclick="S.theme=S.theme===\'dark\'?\'light\':\'dark\';applyTheme();saveAll()">🌓</button></div></div>' +
      '<div class="card stk"><strong class="sm">💾 استرجاع وحفظ الحساب</strong><div class="g2"><button type="button" class="btn btn-ok btn-sm" onclick="genRecoveryCode()">🔑 كود NGDA1</button><button type="button" class="btn btn-soft btn-sm" onclick="openRestoreModal()">🔄 استرجاع</button></div></div>' +
      '<div class="g2"><button type="button" class="btn btn-soft btn-sm" onclick="openAboutModal()">ℹ️ عن التطبيق</button><button type="button" class="btn btn-red btn-sm" onclick="S.onboardDone=false;S.authMode=\'login\';render()">🚪 تسجيل خروج / تبديل</button></div></div>';
  }

  var navItems = [['home', '🏠', 'الرئيسية'], ['map', '🗺️', 'الخريطة'], ['techs', '👷', 'الفنيون'], ['orders', '📋', 'طلباتي']];
  if (adult) navItems.push(['guardian', '👨‍👩‍👧', 'ولي الأمر', gBadge]);
  navItems.push(['account', '👤', 'حسابي']);

  var nav = '<div class="bnav">' + navItems.map(function (n) {
    return '<button type="button" class="nbtn ' + (S.tab === n[0] ? 'on' : '') + '" onclick="S.tab=\'' + n[0] + '\';render()"><span class="ic">' + n[1] + '</span><span>' + esc(n[2]) + '</span>' + (n[3] ? '<span class="nbadge">' + n[3] + '</span>' : '') + '</button>';
  }).join('') + '</div>';

  $('view').innerHTML = hdr + '<div class="main">' + body + '</div>' + nav;
  $('csFab').classList.remove('hidden');

  if (S.tab === 'map' && S.clMapView === 'interactive') {
    setTimeout(function () {
      createMap('clMap', {
        lat: S.gps.lat, lng: S.gps.lng, zoom: 14, pin: { lat: S.gps.lat, lng: S.gps.lng }, acc: S.gps.acc,
        markers: S.techs.filter(function (t) { return t.verified === 'approved'; }).map(function (t) { return { lat: t.lat, lng: t.lng, color: '#ff5c00', lbl: t.nm.split(' ')[0] }; }),
        onClick: function (ll) { S.gps.lat = ll.lat; S.gps.lng = ll.lng; S.gps.area = nearestAlexArea(ll.lat, ll.lng).nm; saveAll(); render(); }
      });
    }, 40);
  } else if (S.tab === 'map' && S.clMapView === 'gis') {
    setTimeout(function () { mountGisMap('clGisMap'); }, 50);
  }
};

// 12) بوابة الفني المحدّثة (الهوية QR + تغيير الرقم + إخفاء عنوان القاصر + إشعارات ولي الأمر)
window.v2TechAct = function (oid, act) {
  var o = S.orders.find(function (x) { return x.id === oid; }); if (!o) return;
  if (act === 'accept') {
    o.st = 'accepted';
    o.moveDeadline = Date.now() + Number(S.slaCfg.moveSec || 180) * 1000;
    if (o.isMinorOrder) v2AddVisitNotif(o, '✅ قبول الفني للطلب', 'الفني ' + o.techNm + ' قبل الطلب وسيبدأ التحرك.');
  } else if (act === 'move') {
    o.st = 'moving';
    if (o.isMinorOrder) v2AddVisitNotif(o, '🚗 الفني في الطريق', 'الفني ' + o.techNm + ' تحرك نحو الموقع الآن.');
  } else if (act === 'arrived') {
    o.st = 'arrived';
    o.messages.push({ id: uid('m'), from: 'sys', name: 'نجدة', tx: '📍 وصل الفني للموقع — يرجى التحقق من كود الزيارة OTP', t: tm() });
    if (o.isMinorOrder) v2AddVisitNotif(o, '📍 وصول الفني للموقع', 'وصل الفني ' + o.techNm + ' وينتظر كود تأكيد الزيارة (OTP).');
  } else if (act === 'start') {
    var v = arToEnDigits(($('otp_' + oid) && $('otp_' + oid).value) || '').replace(/\D/g, '');
    if (v !== String(o.visitOtp || o.pin)) { toast('⛔ كود تأكيد الزيارة (OTP) غير صحيح'); return; }
    o.st = 'in_progress';
    o.visitStartedWithOtp = true;
    o.messages.push({ id: uid('m'), from: 'sys', name: 'نجدة', tx: '🔐 تم تأكيد كود الزيارة وبدء الخدمة بنجاح', t: tm() });
    if (o.isMinorOrder) v2AddVisitNotif(o, '🛠️ بدء الخدمة (تم التحقق بالكود)', 'بدأ الفني ' + o.techNm + ' العمل بعد إدخال كود تأكيد الزيارة بنجاح.');
  } else if (act === 'done') {
    o.st = 'done';
    o.messages.push({ id: uid('m'), from: 'sys', name: 'نجدة', tx: '✅ تم إنهاء الخدمة بنجاح', t: tm() });
    if (o.isMinorOrder) v2AddVisitNotif(o, '🏁 انتهاء الزيارة والخدمة', 'أنهى الفني ' + o.techNm + ' الزيارة وأغلق الطلب بأمان.');
  }
  saveAll(); syncOrderFirebase(o); render(); toast('✅ تم تحديث حالة الزيارة');
};

window.renderTech = function () {
  $('csFab').classList.add('hidden');
  var t = S.techs.find(function (x) { return x.id === S.activeTechId; });
  if (!t) { S.onboardDone = false; S.obRole = 'tech'; renderOnboarding(); return; }
  ensureTechCode(t);

  if (t.verified !== 'approved') {
    var rej = t.verified === 'rejected';
    $('view').innerHTML = '<div class="hdr"><div class="b">👷 بوابة الفني</div><button type="button" class="btn btn-soft btn-sm" onclick="S.onboardDone=false;render()">خروج</button></div>' +
      '<div class="main"><div class="card stk ctr" style="padding:22px 14px">' +
        '<div style="font-size:44px">' + (rej ? '⛔' : '⏳') + '</div>' +
        '<strong class="lg">' + (rej ? 'لم تتم الموافقة على الحساب' : 'حسابك قيد مراجعة وموافقة الإدارة') + '</strong>' +
        '<div class="box-warn xs w100">لا يمكنك الدخول لبوابة الفني أو استقبال أي طلبات إلا بعد موافقة الإدارة من قسم «التوثيق».</div>' +
        '<div class="xs mut w100">الإيميل: <span class="mono">' + esc(t.email || '—') + '</span> • الرقم القومي: <span class="mono">' + esc(t.nid || '—') + '</span></div>' +
        '<button type="button" class="btn btn-cyan w100" onclick="pullFromFirebase(false);loadAll();render();toast(\'تم فحص حالة الموافقة\')">🔄 تحديث حالة الموافقة</button>' +
      '</div></div>';
    return;
  }

  var myOrds = S.orders.filter(function (o) { return o.techId === t.id; });
  $('view').innerHTML = '<div class="hdr"><div class="b">👷 ' + esc(t.nm) + '</div><div class="row"><button type="button" class="btn btn-cyan btn-sm" onclick="v2OpenTechQr(\'' + jsArg(t.id) + '\',\'\')">🪪 هويتي QR</button><button type="button" class="btn btn-soft btn-sm" onclick="S.onboardDone=false;S.authMode=\'login\';render()">خروج</button></div></div><div class="main">' +
    '<div class="hero stk"><div class="btw"><div><div class="b lg">' + esc(t.nm) + '</div><div class="xs" style="color:#b6c7dc">' + esc(t.area) + ' • <span class="mono">' + esc(t.techCode) + '</span></div></div><span class="pill ok">معتمد ✓</span></div>' +
    '<div class="g3">' +
      '<button type="button" class="btn ' + (t.available === false ? 'btn-red' : 'btn-ok') + ' btn-sm" onclick="var x=S.techs.find(function(z){return z.id===\'' + jsArg(t.id) + '\'});x.available=(x.available===false);saveAll();render()">' + (t.available === false ? '🔴 مشغول' : '🟢 متاح') + '</button>' +
      '<button type="button" class="btn btn-cyan btn-sm" onclick="quickGps(function(g){var x=S.techs.find(function(z){return z.id===\'' + jsArg(t.id) + '\'});x.lat=g.lat;x.lng=g.lng;x.area=g.area;saveAll();render();})">📍 GPS</button>' +
      '<button type="button" class="btn btn-soft btn-sm" style="background:rgba(255,255,255,.1);color:#fff" onclick="v2OpenChangePhone(\'tech\')">📱 رقمي</button>' +
    '</div></div>' +
    (myOrds.length ? myOrds.map(function (o) {
      var maskAddr = o.isMinorOrder && !o.guardianApproved;
      var shownAddr = maskAddr ? ('🔒 منطقة ' + (o.area || 'الإسكندرية') + ' — العنوان التفصيلي محمي لحين موافقة ولي الأمر') : o.ad;
      return '<div class="card stk"><div class="btw"><strong>#' + esc(o.id) + ' • ' + esc(o.svcNm) + '</strong><span class="pill ' + (STATUS_CLS[o.st] || '') + '">' + esc(STATUS_AR[o.st] || o.st) + '</span></div>' +
        (o.isMinorOrder ? '<div class="minor-bar xs">🛡️ طلب قاصر محمي — يتطلب إدخال كود تأكيد الزيارة (OTP) من ولي الأمر عند الوصول لبدء الخدمة.</div>' : '') +
        '<div class="xs mut">' + esc(o.clNm) + ' • 📍 ' + esc(shownAddr) + '</div>' +
        (o.st === 'pending_accept' ? '<button type="button" class="btn btn-ok btn-sm" onclick="v2TechAct(\'' + jsArg(o.id) + '\',\'accept\')">✅ قبول الطلب</button>' : '') +
        (o.st === 'accepted' ? '<button type="button" class="btn btn-pri btn-sm" onclick="v2TechAct(\'' + jsArg(o.id) + '\',\'move\')">🚗 أنا في الطريق</button>' : '') +
        (o.st === 'moving' ? '<button type="button" class="btn btn-cyan btn-sm" onclick="v2TechAct(\'' + jsArg(o.id) + '\',\'arrived\')">📍 وصلت للموقع</button>' : '') +
        (o.st === 'arrived' ? '<div class="row"><input id="otp_' + esc(o.id) + '" class="inp mono" maxlength="4" inputmode="numeric" placeholder="كود تأكيد الزيارة (OTP)"><button type="button" class="btn btn-ok btn-sm" onclick="v2TechAct(\'' + jsArg(o.id) + '\',\'start\')">🔐 بدء الخدمة</button></div>' : '') +
        (o.st === 'in_progress' ? '<button type="button" class="btn btn-ok btn-sm" onclick="v2TechAct(\'' + jsArg(o.id) + '\',\'done\')">🏁 إنهاء الخدمة بنجاح</button>' : '') +
        '<div class="g2"><button type="button" class="btn btn-soft btn-sm" onclick="openOrdChat(\'' + jsArg(o.id) + '\',\'tech\')">💬 رسائل</button>' +
        (!maskAddr ? '<a class="btn btn-ok btn-sm" href="tel:' + esc(cleanPhone(o.clPh)) + '">📞 اتصال</a>' : '<span class="xs mut ctr">🔒 بانتظار ولي الأمر</span>') + '</div></div>';
    }).join('') : '<div class="card ctr xs mut">لا توجد طلبات مسندة لك حالياً.</div>') + '</div>';
};

// 13) ترقية لوحة الإدارة (إضافة تبويب GIS التحليل والتنبؤ + إعدادات Firebase Auth الهجينة)
var _origRenderAdminV2 = window.renderAdmin;
window.renderAdmin = function () {
  if (!S.adminUnlocked) { S.onboardDone = false; S.obRole = 'admin'; renderOnboarding(); return; }
  if (S.adminTab === 'gis') {
    $('csFab').classList.add('hidden');
    var pendVer = S.techs.filter(function (t) { return t.verified === 'pending_review'; }).length;
    var openTks = S.tickets.filter(function (x) { return x.st === 'open'; }).length;
    $('view').innerHTML = '<div class="hdr"><div class="hdr-brand">' + logoSvg(34, false) + '<div><span>لوحة الإدارة</span><span class="sub">NAGDA GIS OPS</span></div></div><button type="button" class="btn btn-soft btn-sm" onclick="S.adminUnlocked=false;S.onboardDone=false;render()">قفل 🔒</button></div><div class="main">' +
      '<div class="tabs">' +
        [['orders', '📥 الطلبات'], ['gis', '📊 GIS التنبؤ والموثوقية'], ['live', '🗺️ تتبع مباشر'], ['verify', '🛡️ توثيق (' + pendVer + ')'], ['techs', '👷 الفنيون'], ['tickets', '🎫 تذاكر (' + openTks + ')'], ['clients', '👥 عملاء وأمان'], ['settings', '⚙️ الإعدادات']].map(function (t) {
          return '<button type="button" class="tbtn ' + (S.adminTab === t[0] ? 'on' : '') + '" onclick="S.adminTab=\'' + t[0] + '\';render()">' + t[1] + '</button>';
        }).join('') + '</div>' +
      renderGisPanelHtml('adminGisMap') + '</div>';
    setTimeout(function () { mountGisMap('adminGisMap'); }, 50);
    return;
  }

  _origRenderAdminV2();

  // حقن زر تبويب GIS في شريط تبويبات الإدارة + حقن إعدادات Firebase Auth في الإعدادات
  var tabsEl = document.querySelector('#view .tabs');
  if (tabsEl && !tabsEl.querySelector('[data-v2-gis]')) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'tbtn';
    b.setAttribute('data-v2-gis', '1');
    b.textContent = '📊 GIS التنبؤ والموثوقية';
    b.onclick = function () { S.adminTab = 'gis'; render(); };
    tabsEl.insertBefore(b, tabsEl.children[1] || null);
  }

  if (S.adminTab === 'settings') {
    var mainEl = document.querySelector('#view .main');
    if (mainEl && !$('v2FbAuthCard')) {
      var card = document.createElement('div');
      card.id = 'v2FbAuthCard';
      card.className = 'card stk';
      card.innerHTML = '<strong class="sm">🔐 Firebase Auth (تفعيل Google / Facebook / Microsoft الحقيقي — اختياري)</strong>' +
        '<div class="xs mut">حالياً الوضع الهجين يعمل فوراً للتجربة والعرض؛ وعند إدخال مفاتيح Firebase Auth هنا يرتبط التطبيق بها مباشرة.</div>' +
        '<input id="fbaKey" class="inp mono" value="' + esc(S.fbAuthCfg.apiKey) + '" placeholder="Firebase Web API Key">' +
        '<input id="fbaDom" class="inp mono" value="' + esc(S.fbAuthCfg.authDomain) + '" placeholder="your-app.firebaseapp.com">' +
        '<input id="fbaPrj" class="inp mono" value="' + esc(S.fbAuthCfg.projectId) + '" placeholder="Firebase Project ID">' +
        '<button type="button" class="btn btn-indigo btn-sm" onclick="v2SaveFbAuthCfg()">حفظ إعدادات Firebase Auth</button>';
      mainEl.appendChild(card);
    }
  }
};

window.v2SaveFbAuthCfg = function () {
  S.fbAuthCfg = {
    apiKey: ($('fbaKey') && $('fbaKey').value.trim()) || '',
    authDomain: ($('fbaDom') && $('fbaDom').value.trim()) || '',
    projectId: ($('fbaPrj') && $('fbaPrj').value.trim()) || ''
  };
  saveAll();
  toast('✅ تم حفظ إعدادات Firebase Auth');
};

// تشغيل النسخة المحدّثة فوراً
applyTheme();
render();

})();
