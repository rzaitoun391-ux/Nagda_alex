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
    id:
