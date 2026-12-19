'use strict';

// ============================================================================
// NAGDA V2 (نجدة) — nagda_v2.js
// نظام الحسابات (إيميل + باسورد + Google/FB/Microsoft + تغيير الرقم)
// نظام حماية القُصّر (< 18 سنة) + 6 ميزات الذكاء المكاني والجيوماتكس
// ============================================================================

(function () {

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

function normEmail(e) { return String(e || '').trim().toLowerCase(); }
function isValidEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normEmail(e)); }
function provLabel(p) { return ({ google: 'Google', facebook: 'Facebook', microsoft: 'Microsoft', password: 'بريد إلكتروني' })[p] || 'بريد إلكتروني'; }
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
function v2PayLbl(p) { return ({ cash: 'كاش عند الزيارة', vodafone: 'فودافون كاش', instapay: 'إنستاباي', paymob: 'دفع إلكتروني' })[p] || 'كاش عند الزيارة'; }
function v2PayBox(o) {
  if (!o || !o.pay || o.pay === 'cash' || !S.payCfg) return '';
  if (o.pay === 'vodafone' && S.payCfg.vodafone) return '<div class="box-pri xs btw"><span>💳 فودافون كاش: <strong class="mono">' + esc(S.payCfg.vodafone) + '</strong></span><button class="btn btn-soft btn-sm" onclick="copyTxt(\'' + jsArg(S.payCfg.vodafone) + '\')">نسخ</button></div>';
  if (o.pay === 'instapay' && S.payCfg.instapay) return '<div class="box-pri xs btw"><span>💳 إنستاباي: <strong class="mono">' + esc(S.payCfg.instapay) + '</strong></span><button class="btn btn-soft btn-sm" onclick="copyTxt(\'' + jsArg(S.payCfg.instapay) + '\')">نسخ</button></div>';
  if (o.pay === 'paymob' && /^https?:\/\//i.test(S.payCfg.paymob || '')) return '<a class="btn btn-pri btn-sm w100" target="_blank" rel="noopener" href="' + esc(S.payCfg.paymob) + '">💳 افتح رابط الدفع الإلكتروني</a>';
  return '';
}
function v2AddVisitNotif(order, stageAr, detail) {
  S.visitNotifs.unshift({
    id: uid('vn'), orderId: order.id, childId: order.clId, childNm: order.clNm,
    guardianEmail: order.guardianEmail || '', guardianPh: order.guardianPh || '',
    techNm: order.techNm || '', stage: stageAr, detail: detail || '', t: tm()
  });
  if (S.visitNotifs.length > 80) S.visitNotifs.length = 80;
}

function getAlexTrafficInfo() {
  var hr = new Date().getHours();
  if ((hr >= 8 && hr <= 10) || (hr >= 14 && hr <= 17) || (hr >= 19 && hr <= 22)) return { factor: 1.55, speedKmh: 19, lbl: 'ذروة مزدحم', cls: 'warn' };
  if ((hr >= 11 && hr <= 13) || hr === 18 || hr === 23) return { factor: 1.25, speedKmh: 27, lbl: 'حركة متوسطة', cls: 'pri' };
  return { factor: 1.0, speedKmh: 38, lbl: 'طريق سالك', cls: 'ok' };
}
function inferAlexCorridor(lat1, lng1, lat2, lng2) {
  var avgLat = (lat1 + lat2) / 2, avgLng = (lng1 + lng2) / 2;
  if (avgLng < 29.86) return 'طريق العجمي / الإسكندرية الصحراوي';
  if (avgLat > 31.242) return 'طريق الكورنيش / جمال عبد الناصر';
  if (avgLat < 31.208) return 'محور المحمودية';
  return 'طريق الحرية (أبو قير)';
}
function calcAlexEta(lat1, lng1, lat2, lng2) {
  var straightKm = haversineKm(lat1 || 31.2156, lng1 || 29.9553, lat2 || 31.2156, lng2 || 29.9553);
  var roadKm = Math.max(0.4, +(straightKm * 1.28).toFixed(1));
  var tr = getAlexTrafficInfo();
  var etaMin = Math.max(4, Math.round((roadKm / tr.speedKmh) * 60 + 2));
  return { straightKm: +straightKm.toFixed(1), roadKm: roadKm, etaMin: etaMin, trafficLbl: tr.lbl, trafficCls: tr.cls, corridor: inferAlexCorridor(lat1, lng1, lat2, lng2) };
}
function fetchOsrmRoute(lat1, lng1, lat2, lng2, cb) {
  if (isOffline()) { cb(null); return; }
  var url = 'https://router.project-osrm.org/route/v1/driving/' + lng1 + ',' + lat1 + ';' + lng2 + ',' + lat2 + '?overview=full&geometries=geojson';
  fetchWithTimeout(url, { method: 'GET' }, 5500)
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      if (!j || !j.routes || !j.routes[0]) { cb(null); return; }
      var rt = j.routes[0], tr = getAlexTrafficInfo();
      var pts = (rt.geometry && rt.geometry.coordinates) ? rt.geometry.coordinates.map(function (c) { return [c[1], c[0]]; }) : [];
      cb({ roadKm: +(rt.distance / 1000).toFixed(1), etaMin: Math.max(3, Math.round((rt.duration / 60) * tr.factor)), pts: pts, trafficLbl: tr.lbl });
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
    var ea = calcAlexEta(lat, lng, a.lat, a.lng).etaMin, eb = calcAlexEta(lat, lng, b.lat, b.lng).etaMin;
    return ea !== eb ? ea - eb : (techRatingFull(b.id).avg || 0) - (techRatingFull(a.id).avg || 0);
  });
  return cands[0];
};

function classifySeverityLocal(text) {
  var q = String(text || '').toLowerCase(), svc = 'plumb';
  if (/كهرب|قاطع|فيش|ماس|شرر|صعق|سلك|نور|لوحة|elec|spark|shock/.test(q)) svc = 'elec';
  else if (/تكييف|فريون|تبريد|سخن|كمبروسر|مكيف|\bac\b|cool/.test(q)) svc = 'ac';
  else if (/قفل|كالون|مفتاح|باب مقفول|قفل الباب|lock|key/.test(q)) svc = 'lock';
  else if (/سيار|عربي|ونش|كاوتش|بطاري|عطل في الطريق|طريق|كورنيش|road|car|tire/.test(q)) svc = 'road';
  var detectedArea = '';
  if (typeof ALEX_AREAS !== 'undefined') {
    for (var i = 0; i < ALEX_AREAS.length; i++) {
      var shortNm = ALEX_AREAS[i].nm.split('(')[0].trim();
      if (shortNm.length >= 3 && q.indexOf(shortNm.toLowerCase()) >= 0) { detectedArea = ALEX_AREAS[i].nm; break; }
    }
  }
  if (/غاز|ريحه غاز|ريحة غاز|تسريب غاز|انبوبة|أنبوبة|gas/.test(q)) return { level: 'critical', label: '🔴 خطر مباشر — تسرب غاز', badgeCls: 'red', svc: svc, area: detectedArea, steps: ['لا تُشعلي ناراً ولا تلمسي مفاتيح الكهرباء.', 'افتحي النوافذ فوراً وأغلقي محبس الغاز.', 'غادري المكان واتصلي بطوارئ الغاز 129.'], hotlines: [{ nm: '🔥 طوارئ الغاز', n: '129' }, { nm: '🚒 المطافئ', n: '180' }, { nm: '🚑 الإسعاف', n: '123' }] };
  if (/حريق|نار|دخان|مولع|بيولع|اشتعال|انفجار|fire|smoke/.test(q)) return { level: 'critical', label: '🔴 خطر مباشر — حريق / دخان', badgeCls: 'red', svc: svc, area: detectedArea, steps: ['أخلي المكان فوراً ولا تستخدمي المصعد.', 'اتصلي بالمطافئ 180 والإسعاف 123 فوراً.'], hotlines: [{ nm: '🚒 المطافئ', n: '180' }, { nm: '🚑 الإسعاف', n: '123' }, { nm: '🚓 النجدة', n: '122' }] };
  if (/شرر|شرار|ماس كهرب|صعق|اتكهرب|كهرباء في الميه|سلك عريان|دخان من اللوحة|spark|electrocution/.test(q)) return { level: 'critical', label: '🔴 خطر مباشر — خطر كهربائي', badgeCls: 'red', svc: 'elec', area: detectedArea, steps: ['لا تلمسي الأسلاك أو المياه.', 'افصلي القاطع العمومي إن أمكن واتصلي بـ 121.'], hotlines: [{ nm: '⚡ طوارئ الكهرباء', n: '121' }, { nm: '🚒 المطافئ', n: '180' }, { nm: '🚑 الإسعاف', n: '123' }] };
  if (/ضربت|انفجرت|غرقت|فيضان|غرقان|مقطوع|مقفول على|طفل محبوس|عاجل|طوارئ|فورا|فوراً|عطلت على الطريق|urgent|flood|burst/.test(q)) return { level: 'urgent', label: '🟠 يحتاج فني عاجل', badgeCls: 'warn', svc: svc, area: detectedArea, steps: ['تم تصنيف الحالة كـ طوارئ عاجلة — سيتم ترشيح أسرع فني وصولاً (ETA).'], hotlines: [] };
  return { level: 'routine', label: '🟢 صيانة عادية', badgeCls: 'ok', svc: svc, area: detectedArea, steps: ['الحالة مستقرة ويمكن طلب الفني المناسب بالتوجيه السريع.'], hotlines: [] };
}

function v2CallGeminiTriage(text, imgDataUrl, cb) {
  var cfg = S.geminiCfg || {};
  if (!cfg.enabled || isOffline() || (!cfg.apiKey && !cfg.proxyUrl)) { cb(null); return; }
  var parts = [{ text: 'صنّف هذه المشكلة في سطرين بالعربية المصرية: درجة الخطورة وأهم خطوة أمان والخدمة المناسبة. المشكلة: ' + (text || 'تحليل الصورة') }];
  if (imgDataUrl && imgDataUrl.indexOf('base64,') > 0) {
    var mime = (imgDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/) || [null, 'image/jpeg'])[1];
    parts.push({ inlineData: { mimeType: mime, data: imgDataUrl.split('base64,')[1] } });
  }
  var model = cfg.model || 'gemini-3.5-flash-lite';
  var url = cfg.proxyUrl ? cfg.proxyUrl.trim() : ('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(cfg.apiKey.trim()));
  fetchWithTimeout(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ role: 'user', parts: parts }], generationConfig: { temperature: 0.2, maxOutputTokens: 220 } }) }, 14000)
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
    '<textarea id="trTxt" class="inp" rows="3" placeholder="مثال: فيه ريحة غاز / الماسورة ضربت / التكييف مش بيسقع...">' + esc(prefill || '') + '</textarea>' +
    '<div class="row"><button type="button" class="btn btn-soft btn-sm" onclick="$(\'trImgInp\').click()">📷 إرفاق صورة</button><span id="trImgSt" class="xs mut">اختياري</span><input id="trImgInp" type="file" accept="image/*" class="hidden" onchange="v2OnTriageImg(this)"></div>' +
    '<button type="button" class="btn btn-pri w100" onclick="v2RunTriage()">🔍 تحليل وتصنيف الخطورة الآن</button>' +
    '<div id="trOut" class="stk"></div></div>');
  if (prefill) setTimeout(function () { window.v2RunTriage(); }, 30);
};
window.v2OnTriageImg = function (inp) {
  var f = inp.files && inp.files[0]; if (!f) return;
  compressImgFile(f, 640, 0.72, function (d) { _v2TriageImg = d || ''; if ($('trImgSt')) $('trImgSt').textContent = _v2TriageImg ? '✅ تم الإرفاق' : 'فشل'; });
  inp.value = '';
};
function renderTriageResultHtml(res, aiNote, rawTxt) {
  var boxCls = res.level === 'critical' ? 'box-red' : (res.level === 'urgent' ? 'box-warn' : 'box-ok');
  var sv = SERVICES.find(function (x) { return x.id === res.svc; }) || SERVICES[0];
  var h = '<div class="' + boxCls + ' stk"><div class="btw"><strong>' + esc(res.label) + '</strong><span class="pill ' + res.badgeCls + '">' + esc(sv.ic + ' ' + sv.nm) + '</span></div>' +
    '<ul style="margin:0;padding-inline-start:18px" class="xs">' + res.steps.map(function (st) { return '<li>' + esc(st) + '</li>'; }).join('') + '</ul>' +
    (aiNote ? '<div class="box-pri xs">✨ <strong>Gemini AI:</strong><br>' + esc(aiNote) + '</div>' : '');
  if (res.level === 'critical') {
    h += '<div class="g2">' + res.hotlines.map(function (hl) { return '<a class="btn btn-red btn-sm" href="tel:' + hl.n + '">' + hl.nm + ' (' + hl.n + ')</a>'; }).join('') + '</div>';
  } else {
    h += '<button type="button" class="btn btn-org w100" onclick="closeModal();S.orderDraft.triageLevel=\'' + res.level + '\';S.orderDraft.prefillNote=\'' + jsArg(rawTxt || '') + '\';openOrderModal(\'' + res.svc + '\')">⚡ اطلب ' + esc(sv.nm) + '</button>';
  }
  return h + '</div>';
}
window.v2RunTriage = function () {
  var tx = ($('trTxt') && $('trTxt').value.trim()) || '';
  if (!tx && !_v2TriageImg) { toast('اكتبي وصف المشكلة أو أرفقي صورة'); return; }
  var res = classifySeverityLocal(tx);
  _v2TriageRes = res;
  if (res.level === 'critical' && isMinorAcc(S.customer)) v2LogMinorCriticalAlert(res.label + ' — ' + tx);
  if ($('trOut')) $('trOut').innerHTML = renderTriageResultHtml(res, '', tx);
  if (S.geminiCfg && S.geminiCfg.enabled && (S.geminiCfg.apiKey || S.geminiCfg.proxyUrl) && !isOffline()) {
    v2CallGeminiTriage(tx, _v2TriageImg, function (aiTxt) {
      if (aiTxt && $('trOut')) $('trOut').innerHTML = renderTriageResultHtml(res, aiTxt, tx);
    });
  }
};

window.v2OpenVoiceModal = function () {
  _v2VoiceListening = false;
  modal('<div class="stk ctr"><div class="btw w100"><strong>🎤 المساعد الصوتي (اللهجة المصرية)</strong><button class="btn btn-soft btn-sm" onclick="v2StopVoice();closeModal()">✕</button></div>' +
    '<div class="xs mut">اضغطي ضغطة واحدة على الميكروفون واتكلمي بالمصري، أو جرّبي الأمثلة الجاهزة.</div>' +
    '<button id="v2MicBig" type="button" class="btn btn-org" style="width:86px;height:86px;border-radius:50%;font-size:34px;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none" onclick="v2StartVoice()">🎤</button>' +
    '<div id="v2MicSt" class="xs b" style="color:var(--cyan-ink)">جاهز للاستماع (ar-EG)</div>' +
    '<textarea id="v2VoiceTxt" class="inp" rows="2" placeholder="الكلام اللي هتقوليه هيظهر هنا..."></textarea>' +
    '<div class="row wrap">' +
      '<button type="button" class="chip" onclick="v2ApplyVoiceSample(\'عندي ريحة غاز قوية في المطبخ في سموحة\')">ريحة غاز في المطبخ</button>' +
      '<button type="button" class="chip" onclick="v2ApplyVoiceSample(\'الماسورة ضربت وغرقت الشقة عاوز سباك فوراً\')">ماسورة ضربت</button>' +
      '<button type="button" class="chip" onclick="v2ApplyVoiceSample(\'التكييف مش بيسقع خالص في ميامي\')">التكييف مش بيسقع</button>' +
      '<button type="button" class="chip" onclick="v2ApplyVoiceSample(\'العربية عطلت على الكورنيش عاوز ونش\')">العربية عطلت</button>' +
    '</div>' +
    '<div id="v2VoiceOut" class="w100 stk"></div></div>');
};
window.v2StopVoice = function () { _v2VoiceListening = false; try { if (_v2VoiceRec) _v2VoiceRec.stop(); } catch (e) {} _v2VoiceRec = null; };
window.v2ApplyVoiceSample = function (txt) { if ($('v2VoiceTxt')) $('v2VoiceTxt').value = txt; v2ProcessVoiceTranscript(txt); };
window.v2StartVoice = function () {
  if (_v2VoiceListening) { v2StopVoice(); return; }
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('المتصفح لا يدعم الميكروفون — استخدمي Chrome أو جرّبي الأمثلة'); return; }
  try {
    _v2VoiceRec = new SR();
    _v2VoiceRec.lang = 'ar-EG';
    _v2VoiceRec.interimResults = false;
    _v2VoiceRec.maxAlternatives = 1;
    _v2VoiceListening = true;
    if ($('v2MicBig')) $('v2MicBig').classList.add('voice-pulse');
    if ($('v2MicSt')) $('v2MicSt').textContent = '🔴 جاري الاستماع... اتكلمي الآن';
    _v2VoiceRec.onresult = function (e) {
      var tx = e.results[0][0].transcript;
      if ($('v2VoiceTxt')) $('v2VoiceTxt').value = tx;
      v2StopVoice();
      if ($('v2MicBig')) $('v2MicBig').classList.remove('voice-pulse');
      if ($('v2MicSt')) $('v2MicSt').textContent = '✅ تم فهم طلبك بنجاح';
      v2ProcessVoiceTranscript(tx);
    };
    _v2VoiceRec.onerror = function (ev) {
      v2StopVoice();
      if ($('v2MicBig')) $('v2MicBig').classList.remove('voice-pulse');
      var msg = (ev && ev.error === 'not-allowed')
        ? '⛔ فعّلي إذن الميكروفون من إعدادات الموقع في Chrome بالأعلى'
        : '⚠️ تعذر التقاط الصوت (' + ((ev && ev.error) || 'خطأ') + ') — جرّبي الأمثلة بالأسفل';
      if ($('v2MicSt')) $('v2MicSt').textContent = msg;
    };
    _v2VoiceRec.onend = function () {
      _v2VoiceListening = false;
      if ($('v2MicBig')) $('v2MicBig').classList.remove('voice-pulse');
    };
    _v2VoiceRec.start();
  } catch (e) {
    v2StopVoice();
    toast('تعذر تشغيل الميكروفون');
  }
};
function v2ProcessVoiceTranscript(txt) {
  var res = classifySeverityLocal(txt);
  if (res.area) {
    var foundA = ALEX_AREAS.find(function (a) { return a.nm === res.area; });
    if (foundA) { S.gps.area = foundA.nm; S.gps.lat = foundA.lat; S.gps.lng = foundA.lng; saveAll(); }
  }
  if (res.level === 'critical' && isMinorAcc(S.customer)) v2LogMinorCriticalAlert('بلاغ صوتي خطير: ' + txt);
  if ($('v2VoiceOut')) $('v2VoiceOut').innerHTML = renderTriageResultHtml(res, '', txt);
}

function ensureTechCode(t) {
  if (!t.techCode) {
    var num = String(Math.abs(hashStr(t.id + (t.nid || '')))).replace(/\D/g, '').slice(0, 4) || '1024';
    t.techCode = 'NGD-T-' + num;
  }
  return t.techCode;
}
window.v2OpenTechQr = function (techId, orderId) {
  var t = S.techs.find(function (x) { return x.id === techId; }); if (!t) return;
  var o = orderId ? S.orders.find(function (x) { return x.id === orderId; }) : null;
  var code = ensureTechCode(t), sv = SERVICES.find(function (x) { return x.id === t.svc; }) || { ic: '🔧', nm: t.svc };
  var qrPayload = 'NAGDA-ID|' + code + '|' + t.nm + '|' + sv.nm + (o ? ('|ORD:' + o.id + '|OTP:' + (o.visitOtp || o.pin)) : '');
  modal('<div class="stk"><div class="btw"><strong>🪪 الهوية الرقمية للفني</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="qr-card stk ctr"><div class="b lg">' + esc(t.nm) + '</div><div class="xs">' + sv.ic + ' ' + esc(sv.nm) + ' • ' + esc(t.area) + '</div>' +
    '<div id="v2QrMount" class="qr-box"></div><div class="mono b" style="color:#00e5ff">' + esc(code) + '</div>' +
    (o ? '<div class="box-ok xs" style="color:#fff">🔐 كود الزيارة: <strong class="mono">' + esc(o.visitOtp || o.pin) + '</strong></div>' : '') + '</div></div>');
  setTimeout(function () {
    var mount = $('v2QrMount'); if (!mount) return;
    mount.innerHTML = '';
    if (typeof window.QRCode === 'function') {
      try { new window.QRCode(mount, { text: qrPayload, width: 156, height: 156 }); return; } catch (e) {}
    }
    mount.innerHTML = '<div class="mono xs" style="color:#070f1d;padding:12px">' + esc(qrPayload) + '</div>';
  }, 40);
};

function v2LogMinorCriticalAlert(reason) {
  var c = S.customer || {}, ad = formatShortAddr(S.gps);
  var item = { id: uid('ma'), childId: c.id || '', childNm: c.nm || 'قاصر', guardianEmail: c.guardianEmail || '', guardianPh: c.guardianPh || '', reason: reason, ad: ad, lat: S.gps.lat, lng: S.gps.lng, t: tm() };
  S.minorAlerts.unshift(item);
  S.securityAlerts.unshift({ id: item.id, cl: item.childNm, ph: c.ph || '', msg: '🚨 خطر فوري لقاصر: ' + reason + ' — ' + ad, lat: S.gps.lat, lng: S.gps.lng, t: tm() });
  saveAll();
}
window.v2OpenMinorSafeModal = function () {
  modal('<div class="stk"><div class="btw"><strong>🛡️ طلب آمن للقاصر</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="box-red stk"><strong class="sm">🚨 خطر فوري (بدون انتظار ولي الأمر)</strong><div class="g3">' +
      '<button type="button" class="btn btn-red btn-sm" onclick="v2TriggerMinorDanger(\'حريق\',\'180\')">🚒 180</button>' +
      '<button type="button" class="btn btn-red btn-sm" onclick="v2TriggerMinorDanger(\'غاز\',\'129\')">🔥 129</button>' +
      '<button type="button" class="btn btn-red btn-sm" onclick="v2TriggerMinorDanger(\'كهرباء\',\'121\')">⚡ 121</button>' +
    '</div></div>' +
    '<div class="box-pri stk"><strong class="sm">🔧 صيانة عادية (بموافقة ولي الأمر وكود زيارة)</strong><div class="sv-grid">' +
      SERVICES.map(function (s) { return '<button type="button" class="sv-card" onclick="closeModal();openOrderModal(\'' + s.id + '\')"><div class="sv-ic">' + s.ic + '</div><div class="b xs">' + esc(s.nm) + '</div></button>'; }).join('') +
    '</div></div></div>');
};
window.v2TriggerMinorDanger = function (kind, num) {
  v2LogMinorCriticalAlert(kind);
  modal('<div class="stk ctr"><strong class="lg" style="color:var(--red)">🚨 استغاثة: ' + esc(kind) + '</strong><a class="btn btn-red w100" href="tel:' + num + '">📞 اتصال (' + num + ')</a><button class="btn btn-ok w100" onclick="closeModal()">إغلاق</button></div>');
  render();
};

function canGuardianManageOrder(guardianAcc, o) {
  if (!guardianAcc || !o || !o.isMinorOrder) return false;
  if (guardianAcc.email && o.guardianEmail && normEmail(guardianAcc.email) === normEmail(o.guardianEmail)) return true;
  if (guardianAcc.ph && o.guardianPh && normPhoneKey(guardianAcc.ph) === normPhoneKey(o.guardianPh)) return true;
  return S.guardianLinks.some(function (l) { return l.childId === o.clId && l.guardianId === guardianAcc.id; });
}
window.v2ApproveMinorOrder = function (oid) {
  var chk = $('admAdult_' + oid);
  if (chk && !chk.checked) { toast('⛔ يلزم الإقرار بحضور شخص بالغ مسؤول'); return; }
  var o = S.orders.find(function (x) { return x.id === oid; }); if (!o) return;
  o.guardianApproved = true; o.adultPresentConfirmed = true;
  o.visitOtp = o.visitOtp || String(Math.floor(1000 + Math.random() * 9000));
  var chosen = o.techId ? S.techs.find(function (t) { return t.id === o.techId; }) : findBestTech(o.svcId, o.lat, o.lng, []);
  if (chosen) { o.techId = chosen.id; o.techNm = chosen.nm; o.techPh = chosen.ph; o.techLat = chosen.lat; o.techLng = chosen.lng; o.st = 'pending_accept'; o.acceptDeadline = Date.now() + Number(S.slaCfg.acceptSec || 300) * 1000; }
  else o.st = 'unassigned';
  v2AddVisitNotif(o, '✅ موافقة ولي الأمر', 'كود الزيارة: ' + o.visitOtp);
  saveAll(); syncOrderFirebase(o); render();
  modal('<div class="stk ctr"><strong>✅ تمت الموافقة</strong><div class="code-box w100">' + esc(o.visitOtp) + '</div><button class="btn btn-pri w100" onclick="closeModal()">تمام</button></div>');
};
window.v2RejectMinorOrder = function (oid) {
  var o = S.orders.find(function (x) { return x.id === oid; }); if (!o) return;
  o.st = 'cancelled'; saveAll(); syncOrderFirebase(o); render(); toast('تم رفض الطلب');
};

window.v2SetAuthMode = function (mode) { S.authMode = mode; _v2SocialDraft = { provider: '', email: '', name: '' }; render(); };
window.v2SocialAuth = function (provider, mode) {
  var pNm = provLabel(provider), role = S.obRole || 'client';
  modal('<div class="stk"><div class="btw"><strong>🔗 الربط بـ ' + esc(pNm) + '</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<input id="socEm" class="inp mono" type="email" placeholder="البريد الإلكتروني في ' + esc(pNm) + '">' +
    (mode === 'register' ? '<input id="socNm" class="inp" placeholder="الاسم الكامل الرباعي">' : '') +
    '<button type="button" class="btn btn-pri w100" onclick="v2CompleteSocialHybrid(\'' + provider + '\',\'' + mode + '\')">متابعة</button></div>');
};
window.v2CompleteSocialHybrid = function (provider, mode) {
  var em = normEmail(($('socEm') && $('socEm').value) || ''), nm = (($('socNm') && $('socNm').value) || '').trim();
  if (!isValidEmail(em)) { toast('أدخلي بريد إلكتروني صحيح'); return; }
  var role = S.obRole || 'client';
  if (mode === 'login') {
    var list = role === 'tech' ? S.techs : S.accounts;
    var found = list.find(function (a) { return normEmail(a.email) === em; });
    if (!found) { toast('⛔ لا يوجد حساب بهذا الإيميل'); return; }
    closeModal();
    if (role === 'tech') { S.activeTechId = found.id; S.role = 'tech'; S.onboardDone = true; }
    else { S.customer = found; S.role = 'client'; S.onboardDone = true; S.tab = 'home'; }
    saveAll(); render(); toast('✅ أهلاً بعودتك!'); return;
  }
  _v2SocialDraft = { provider: provider, email: em, name: nm };
  closeModal();
  if ($('obEmail')) { $('obEmail').value = em; $('obEmail').readOnly = true; }
  if (nm && $('obNm') && !$('obNm').value.trim()) $('obNm').value = nm;
  toast('✅ تم الربط — أكملي باقي البيانات');
};
window.v2OnDobChange = function () {
  var dob = ($('obDob') && $('obDob').value) || '', box = $('obMinorBox');
  if (!box) return;
  if (dob && calcAge(dob) < 18) box.classList.remove('hidden'); else box.classList.add('hidden');
};
function v2ValidateAndHighlight(checks) {
  document.querySelectorAll('.inp-err').forEach(function (el) { el.classList.remove('inp-err'); });
  var missing = [];
  checks.forEach(function (c) { if (!c.ok) { missing.push(c.msg); var el = c.id ? $(c.id) : null; if (el) el.classList.add('inp-err'); } });
  var errBox = $('obErrBox');
  if (missing.length) {
    if (errBox) { errBox.classList.remove('hidden'); errBox.innerHTML = '<strong>⛔ بيانات ناقصة:</strong> ' + esc(missing.join(' — ')); }
    toast('⛔ أكملي الحقول الناقصة'); return false;
  }
  if (errBox) errBox.classList.add('hidden');
  return true;
}
window.v2RegClient = function () {
  var nm = (($('obNm') && $('obNm').value) || '').trim(), em = normEmail(($('obEmail') && $('obEmail').value) || _v2SocialDraft.email);
  var pw = (($('obPass') && $('obPass').value) || ''), pw2 = (($('obPass2') && $('obPass2').value) || '');
  var ph = normPhoneKey(($('obPh') && $('obPh').value) || ''), dob = ($('obDob') && $('obDob').value) || '';
  var isSoc = !!_v2SocialDraft.provider, age = dob ? calcAge(dob) : 0, minor = !!(dob && age < 18);
  var gNm = (($('obGuardNm') && $('obGuardNm').value) || '').trim(), gEm = normEmail(($('obGuardEm') && $('obGuardEm').value) || ''), gPh = normPhoneKey(($('obGuardPh') && $('obGuardPh').value) || '');
  var dup = S.accounts.some(function (a) { return normEmail(a.email) === em; });
  var checks = [
    { id: 'obNm', ok: isValidFullName4(nm), msg: 'الاسم الرباعي' },
    { id: 'obEmail', ok: isValidEmail(em) && !dup, msg: dup ? 'الإيميل مسجّل مسبقاً' : 'إيميل صحيح' },
    { id: 'obPass', ok: isSoc ? true : pw.length >= 6, msg: 'باسورد 6+' },
    { id: 'obPass2', ok: isSoc ? true : (pw && pw === pw2), msg: 'تأكيد الباسورد' },
    { id: 'obPh', ok: ph.length >= 10, msg: 'رقم الهاتف' },
    { id: 'obDob', ok: !!dob && age >= 6 && age <= 105, msg: 'تاريخ الميلاد' }
  ];
  if (minor) { checks.push({ id: 'obGuardNm', ok: gNm.split(/\s+/).length >= 2, msg: 'اسم ولي الأمر' }); checks.push({ id: 'obGuardPh', ok: gPh.length >= 10 || isValidEmail(gEm), msg: 'هاتف/إيميل ولي الأمر' }); }
  if (!v2ValidateAndHighlight(checks)) return;
  var bf = readBldgFieldsFromDom('ob');
  var acc = { id: uid('cl'), nm: nm, email: em, passHash: pw ? hashStr(pw) : '', provider: _v2SocialDraft.provider || 'password', ph: ph, dob: dob, age: age, ageGroup: ageGroupOf(age), isMinor: minor, guardianNm: minor ? gNm : '', guardianEmail: minor ? gEm : '', guardianPh: minor ? gPh : '', emergencyPh: minor ? gPh : '' };
  S.accounts.push(acc); S.customer = acc;
  S.gps = Object.assign({ lat: S.gps.lat, lng: S.gps.lng, bldgType: $('obType').value, area: $('obArea').value }, bf);
  _v2SocialDraft = { provider: '', email: '', name: '' };
  S.role = 'client'; S.onboardDone = true; S.tab = 'home'; saveAll(); render(); toast('✅ أهلاً يا ' + nm.split(' ')[0]);
};
window.v2LoginClient = function () {
  var em = normEmail(($('lgEmail') && $('lgEmail').value) || ''), pw = (($('lgPass') && $('lgPass').value) || '');
  var acc = S.accounts.find(function (a) { return normEmail(a.email) === em; });
  if (!acc || (acc.passHash && hashStr(pw) !== acc.passHash)) { toast('⛔ بيانات الدخول غير صحيحة'); return; }
  S.customer = acc; S.role = 'client'; S.onboardDone = true; S.tab = 'home'; saveAll(); render(); toast('✅ أهلاً بعودتك!');
};
window.v2RegTech = function () {
  var nm = (($('obNm') && $('obNm').value) || '').trim(), em = normEmail(($('obEmail') && $('obEmail').value) || _v2SocialDraft.email);
  var pw = (($('obPass') && $('obPass').value) || ''), pw2 = (($('obPass2') && $('obPass2').value) || '');
  var ph = normPhoneKey(($('obPh') && $('obPh').value) || ''), nid = decodeEgyNid(($('obNid') && $('obNid').value) || '');
  var isSoc = !!_v2SocialDraft.provider;
  var checks = [
    { id: 'obNm', ok: isValidFullName4(nm), msg: 'الاسم الرباعي' },
    { id: 'obEmail', ok: isValidEmail(em), msg: 'إيميل صحيح' },
    { id: 'obPass', ok: isSoc ? true : pw.length >= 6, msg: 'باسورد 6+' },
    { id: 'obPass2', ok: isSoc ? true : (pw && pw === pw2), msg: 'تأكيد الباسورد' },
    { id: 'obPh', ok: ph.length >= 10, msg: 'رقم الهاتف' },
    { id: 'obNid', ok: nid.ok && nid.age >= 18, msg: 'الرقم القومي' },
    { id: '', ok: !!(_obDocBuf.front && _obDocBuf.back && _obDocBuf.selfie), msg: 'صور التوثيق' }
  ];
  if (!v2ValidateAndHighlight(checks)) return;
  var bf = readBldgFieldsFromDom('ob');
  var t = Object.assign({ id: uid('t'), nm: nm, email: em, passHash: pw ? hashStr(pw) : '', provider: _v2SocialDraft.provider || 'password', ph: ph, nid: nid.nid, nidGov: nid.gov, svc: $('obSvc').value, fee: Number($('obFee').value || 120), bldgType: $('obType').value, area: $('obArea').value, lat: S.gps.lat, lng: S.gps.lng, available: true, verified: 'pending_review', autoSuspended: false, docs: { front: _obDocBuf.front, back: _obDocBuf.back, selfie: _obDocBuf.selfie }, t: tm() }, bf);
  ensureTechCode(t); _obDocBuf = { front: '', back: '', selfie: '' }; _v2SocialDraft = { provider: '', email: '', name: '' };
  S.techs.unshift(t); S.activeTechId = t.id; S.role = 'tech'; S.onboardDone = true; saveAll(); syncAllFirebase(); render(); toast('⏳ بانتظار موافقة الإدارة');
};
window.v2LoginTech = function () {
  var em = normEmail(($('lgEmail') && $('lgEmail').value) || ''), pw = (($('lgPass') && $('lgPass').value) || '');
  var t = S.techs.find(function (x) { return normEmail(x.email) === em; });
  if (!t || (t.passHash && hashStr(pw) !== t.passHash)) { toast('⛔ بيانات الدخول غير صحيحة'); return; }
  S.activeTechId = t.id; S.role = 'tech'; S.onboardDone = true; saveAll(); render(); toast('✅ أهلاً بعودتك!');
};
window.v2OpenChangePhone = function (role) {
  var obj = role === 'tech' ? S.techs.find(function (x) { return x.id === S.activeTechId; }) : S.customer;
  if (!obj) return;
  modal('<div class="stk"><div class="btw"><strong>📱 تحديث رقم الهاتف</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<input id="v2NewPh" class="inp mono" inputmode="tel" value="' + esc(obj.ph || '') + '">' +
    '<button type="button" class="btn btn-ok w100" onclick="v2SaveChangePhone(\'' + role + '\')">حفظ</button></div>');
};
window.v2SaveChangePhone = function (role) {
  var np = normPhoneKey(($('v2NewPh') && $('v2NewPh').value) || '');
  if (np.length < 10) { toast('رقم غير صحيح'); return; }
  if (role === 'tech') { var t = S.techs.find(function (x) { return x.id === S.activeTechId; }); if (t) t.ph = np; }
  else if (S.customer) { S.customer.ph = np; var a = S.accounts.find(function (x) { return x.id === S.customer.id; }); if (a) a.ph = np; }
  saveAll(); syncAllFirebase(); closeModal(); render(); toast('✅ تم التحديث');
};

var GIS_ZONES = [
  { nm: 'سموحة', lat: 31.2156, lng: 29.9553, summer: { ac: 92, elec: 78, plumb: 55, lock: 45, road: 68 }, winter: { ac: 22, elec: 74, plumb: 88, lock: 40, road: 79 }, baseEta: 11, baseAcc: 93, baseFvr: 89 },
  { nm: 'ميامي', lat: 31.2665, lng: 29.9920, summer: { ac: 96, elec: 84, plumb: 64, lock: 58, road: 70 }, winter: { ac: 24, elec: 78, plumb: 86, lock: 50, road: 76 }, baseEta: 14, baseAcc: 88, baseFvr: 84 },
  { nm: 'سان ستيفانو', lat: 31.2455, lng: 29.9665, summer: { ac: 90, elec: 72, plumb: 54, lock: 48, road: 76 }, winter: { ac: 25, elec: 65, plumb: 70, lock: 45, road: 74 }, baseEta: 10, baseAcc: 95, baseFvr: 92 },
  { nm: 'محطة الرمل / المنشية', lat: 31.1995, lng: 29.8975, summer: { ac: 80, elec: 81, plumb: 75, lock: 60, road: 78 }, winter: { ac: 20, elec: 84, plumb: 90, lock: 52, road: 88 }, baseEta: 15, baseAcc: 86, baseFvr: 82 },
  { nm: 'جامعة الإسكندرية الأهلية (أبيس)', lat: 31.2145, lng: 29.9768, summer: { ac: 78, elec: 70, plumb: 62, lock: 42, road: 86 }, winter: { ac: 22, elec: 72, plumb: 76, lock: 40, road: 90 }, baseEta: 14, baseAcc: 89, baseFvr: 86 }
];
function computeGisAnalytics() {
  var cfg = S.gisCfg || { layer: 'demand', season: 'auto', svc: 'all' };
  var m = new Date().getMonth() + 1;
  var effSeason = cfg.season === 'auto' ? ((m >= 5 && m <= 10) ? 'summer' : 'winter') : cfg.season;
  var zones = GIS_ZONES.map(function (z) {
    var baseMap = effSeason === 'summer' ? z.summer : z.winter;
    var demand = cfg.svc === 'all' ? Math.round((baseMap.ac + baseMap.elec + baseMap.plumb + baseMap.lock + baseMap.road) / 5) : baseMap[cfg.svc];
    var relScore = Math.max(40, Math.min(99, Math.round((z.baseAcc * 0.4) + (z.baseFvr * 0.4) + (Math.max(0, 30 - z.baseEta) * 0.9))));
    return { nm: z.nm, lat: z.lat, lng: z.lng, demand: demand, avgEta: z.baseEta, accRate: z.baseAcc, fvrRate: z.baseFvr, relScore: relScore, recTechs: Math.max(1, Math.round(demand / 24)) };
  });
  return { zones: zones, season: effSeason };
}
function renderGisPanelHtml(mapId) {
  var cfg = S.gisCfg, data = computeGisAnalytics();
  return '<div class="card stk"><div class="btw"><strong class="sm">🛰️ ذكاء GIS — الإسكندرية</strong><span class="pill pri">' + (data.season === 'summer' ? '☀️ صيف' : '🌧️ شتاء') + '</span></div>' +
    '<div class="g2"><button type="button" class="btn ' + (cfg.layer === 'demand' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.gisCfg.layer=\'demand\';saveAll();render()">🔥 التنبؤ</button>' +
    '<button type="button" class="btn ' + (cfg.layer === 'reliability' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.gisCfg.layer=\'reliability\';saveAll();render()">📈 الموثوقية</button></div>' +
    '<div id="' + mapId + '" class="map-wrap tall"></div>' +
    '<table class="gis-tbl"><thead><tr><th>المنطقة</th><th>الطلب</th><th>الوصول</th><th>الموثوقية</th></tr></thead><tbody>' +
    data.zones.map(function (z) { return '<tr><td>' + esc(z.nm) + '</td><td>' + z.demand + '%</td><td class="mono">' + z.avgEta + ' د</td><td>' + z.relScore + '/100</td></tr>'; }).join('') +
    '</tbody></table></div>';
}
function mountGisMap(mapId) {
  var el = $(mapId); if (!el || typeof L === 'undefined') return;
  if (_v2GisMaps[mapId]) { try { _v2GisMaps[mapId].remove(); } catch (e) {} }
  var m = L.map(el, { zoomControl: true, attributionControl: false }).setView([31.225, 29.95], 11);
  _v2GisMaps[mapId] = m;
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { maxZoom: 18 }).addTo(m);
  computeGisAnalytics().zones.forEach(function (z) {
    var col = z.demand >= 82 ? '#ef4444' : (z.demand >= 65 ? '#f59e0b' : '#10b981');
    L.circle([z.lat, z.lng], { color: col, fillColor: col, fillOpacity: 0.35, radius: 750 }).addTo(m).bindPopup('<strong>' + esc(z.nm) + '</strong><br>الطلب: ' + z.demand + '%');
  });
}

function renderSocialButtonsHtml(mode) {
  return '<div class="social-grid">' +
    '<button type="button" class="btn-soc g" onclick="v2SocialAuth(\'google\',\'' + mode + '\')">🔴 Google</button>' +
    '<button type="button" class="btn-soc fb" onclick="v2SocialAuth(\'facebook\',\'' + mode + '\')">🔵 Facebook</button>' +
    '<button type="button" class="btn-soc ms" onclick="v2SocialAuth(\'microsoft\',\'' + mode + '\')">🪟 Microsoft</button>' +
  '</div>';
}
window.renderOnboarding = function () {
  var r = S.obRole || 'client', mode = S.authMode || 'register';
  var h = '<div class="stk" style="padding:14px 12px 30px;width:100%"><div class="hero ctr stk">' + logoSvg(96, true) + '<div class="xl b">نجدة — NAGDA V2</div></div>' +
    '<div class="stk"><button type="button" class="role-card ' + (r === 'client' ? 'on' : '') + '" onclick="S.obRole=\'client\';render()"><div class="sv-ic">👤</div><div><div class="b">عميل / ولي أمر / قاصر</div></div></button>' +
    '<button type="button" class="role-card ' + (r === 'tech' ? 'on' : '') + '" onclick="S.obRole=\'tech\';render()"><div class="sv-ic">👷</div><div><div class="b">فني معتمد</div></div></button>' +
    '<button type="button" class="role-card ' + (r === 'admin' ? 'on' : '') + '" onclick="S.obRole=\'admin\';render()"><div class="sv-ic">🔐</div><div><div class="b">الإدارة</div></div></button></div>';
  if (r === 'admin') {
    h += !S.adminCfg.setupDone
      ? '<div class="card stk"><input id="adNm" class="inp" placeholder="اسم الإدارة"><input id="adP1" class="inp mono" type="password" placeholder="PIN"><input id="adP2" class="inp mono" type="password" placeholder="تأكيد PIN"><button type="button" class="btn btn-pri" onclick="setupAdmin()">إنشاء</button></div>'
      : '<div class="card stk"><input id="adPin" class="inp mono ctr" type="password" placeholder="PIN"><button type="button" class="btn btn-pri" onclick="loginAdmin()">دخول</button></div>';
  } else {
    h += '<div class="auth-tabs"><button type="button" class="auth-tab ' + (mode === 'register' ? 'on' : '') + '" onclick="v2SetAuthMode(\'register\')">🆕 تسجيل جديد</button><button type="button" class="auth-tab ' + (mode === 'login' ? 'on' : '') + '" onclick="v2SetAuthMode(\'login\')">🔑 لديّ حساب</button></div>';
    if (mode === 'login') {
      h += '<div class="card stk"><input id="lgEmail" class="inp mono" type="email" placeholder="البريد الإلكتروني *"><input id="lgPass" class="inp" type="password" placeholder="كلمة المرور *"><button type="button" class="btn btn-org w100" onclick="' + (r === 'tech' ? 'v2LoginTech()' : 'v2LoginClient()') + '">دخول</button>' + renderSocialButtonsHtml('login') + '</div>';
    } else {
      h += '<div class="card stk">' + renderSocialButtonsHtml('register') + '<div id="obErrBox" class="box-red xs hidden"></div>' +
        '<input id="obNm" class="inp" placeholder="الاسم الرباعي *"><input id="obEmail" class="inp mono" type="email" placeholder="الإيميل *">' +
        '<div class="g2"><input id="obPass" class="inp" type="password" placeholder="باسورد *"><input id="obPass2" class="inp" type="password" placeholder="تأكيد *"></div>' +
        '<div class="g2"><input id="obPh" class="inp mono" placeholder="الموبايل *"><input id="obDob" class="inp" type="date" onchange="v2OnDobChange()"></div>' +
        (r === 'client' ? '<div id="obMinorBox" class="minor-bar stk hidden"><input id="obGuardNm" class="inp" placeholder="اسم ولي الأمر *"><div class="g2"><input id="obGuardPh" class="inp mono" placeholder="هاتف ولي الأمر *"><input id="obGuardEm" class="inp mono" placeholder="إيميل ولي الأمر"></div></div>'
          : '<div class="g2"><select id="obSvc" class="inp">' + SERVICES.map(function (s) { return '<option value="' + s.id + '">' + esc(s.nm) + '</option>'; }).join('') + '</select><input id="obFee" class="inp" type="number" value="120"></div><input id="obNid" class="inp mono" maxlength="14" placeholder="الرقم القومي *"><div class="g3"><button type="button" class="btn btn-soft btn-sm" onclick="pickTechPhoto(\'front\')">وجه</button><button type="button" class="btn btn-soft btn-sm" onclick="pickTechPhoto(\'back\')">ظهر</button><button type="button" class="btn btn-cyan btn-sm" onclick="pickTechPhoto(\'selfie\')">سيلفي</button></div>') +
        '<div id="obMap" class="map-wrap" style="height:175px"></div>' +
        '<div class="g2"><select id="obType" class="inp" onchange="onObBldgTypeChange()">' + BLDG_TYPES.map(function (b) { return '<option value="' + esc(b) + '">' + esc(b) + '</option>'; }).join('') + '</select><select id="obArea" class="inp">' + ALEX_AREAS.map(function (a) { return '<option value="' + esc(a.nm) + '">' + esc(a.nm) + '</option>'; }).join('') + '</select></div>' +
        '<div id="obDynBldg" class="stk">' + renderDynamicBldgFields('ob', 'عمارة سكنية', {}, 'updateObPreview()') + '</div>' +
        '<button type="button" class="btn btn-org w100" onclick="' + (r === 'tech' ? 'v2RegTech()' : 'v2RegClient()') + '">✅ تأكيد التسجيل</button></div>';
    }
  }
  $('view').innerHTML = h + '</div>';
  if (r !== 'admin' && mode === 'register') setTimeout(function () { createMap('obMap', { lat: S.gps.lat, lng: S.gps.lng, zoom: 14, pin: { lat: S.gps.lat, lng: S.gps.lng } }); }, 40);
};

window.renderClient = function () {
  var c = S.customer, minor = isMinorAcc(c), adult = isAdultGuardian(c);
  var myOrds = S.orders.filter(function (o) { return c && o.clId === c.id; });
  var hdr = '<div class="hdr"><div class="hdr-brand">' + logoSvg(34, false) + '<div><span>نجدة</span><span class="sub">NAGDA V2</span></div></div><div class="row"><button type="button" class="btn btn-soft btn-sm" onclick="openAccountSwitchModal()">⇄</button><button type="button" class="btn btn-soft btn-sm" onclick="S.theme=S.theme===\'dark\'?\'light\':\'dark\';applyTheme();saveAll()">🌓</button></div></div>';
  var body = '';
  if (S.tab === 'home') {
    body = renderCheckInBanner() +
      '<div class="hero stk"><div class="btw"><div><div class="lg b">أهلاً يا ' + esc(c ? c.nm.split(' ')[0] : 'عميل') + ' 👋</div><div class="xs" style="color:#b6c7dc">' + (minor ? '🛡️ حساب قاصر محمي' : '👤 حساب معتمد') + '</div></div><button type="button" class="btn btn-org btn-sm" onclick="openCheckInModal()">🛡️ اطمئنان</button></div>' +
      '<div class="xs">📍 ' + esc(formatShortAddr(S.gps)) + '</div>' +
      '<div class="g2"><button type="button" class="btn btn-cyan btn-sm" onclick="quickGps(function(g){S.gps.lat=g.lat;S.gps.lng=g.lng;S.gps.area=g.area;saveAll();render();})">⚡ GPS</button><button type="button" class="btn btn-soft btn-sm" onclick="openAddrModal()">🏠 العنوان</button></div></div>' +
      (minor ? '<div class="minor-bar stk"><button type="button" class="btn btn-indigo w100" onclick="v2OpenMinorSafeModal()">🛡️ طلب آمن للقاصر</button></div>' : '') +
      '<div class="g2"><button type="button" class="btn btn-pri" onclick="v2OpenVoiceModal()">🎤 اطلب بصوتك</button><button type="button" class="btn btn-cyan" onclick="v2OpenTriageModal(\'\')">🧠 تصنيف الخطورة</button></div>' +
      '<div class="card stk"><div class="sv-grid">' + SERVICES.map(function (s) { return '<button type="button" class="sv-card" onclick="openOrderModal(\'' + s.id + '\')"><div class="sv-ic">' + s.ic + '</div><div><div class="b sm">' + esc(s.nm) + '</div><div class="xs mut">' + s.base + ' ج.م</div></div></button>'; }).join('') + '</div></div>';
  } else if (S.tab === 'map') {
    body = S.clMapView === 'gis' ? renderGisPanelHtml('clGisMap') : '<div class="card stk"><div class="g2"><button type="button" class="btn btn-pri btn-sm" onclick="S.clMapView=\'interactive\';render()">🛰️ تفاعلية</button><button type="button" class="btn btn-cyan btn-sm" onclick="S.clMapView=\'gis\';render()">📊 GIS</button></div><div id="clMap" class="map-wrap tall"></div></div>';
  } else if (S.tab === 'techs') {
    var list = S.techs.filter(function (t) { return t.verified === 'approved'; });
    body = '<div class="stk">' + (list.length ? list.map(function (t) {
      var eta = calcAlexEta(S.gps.lat, S.gps.lng, t.lat, t.lng);
      return '<div class="card stk"><div class="btw"><strong>' + esc(t.nm) + '</strong><span class="pill ok">⏱️ ' + eta.etaMin + ' د</span></div><div class="row"><button type="button" class="btn btn-cyan btn-sm" onclick="v2OpenTechQr(\'' + jsArg(t.id) + '\',\'\')">🪪 QR</button><button type="button" class="btn btn-pri btn-sm" onclick="S.orderDraft.mode=\'manual\';S.orderDraft.techId=\'' + jsArg(t.id) + '\';openOrderModal(\'' + jsArg(t.svc) + '\')">اطلب</button></div></div>';
    }).join('') : '<div class="card ctr xs mut">لا يوجد فنيون معتمدون بعد.</div>') + '</div>';
  } else if (S.tab === 'orders') {
    body = '<div class="stk">' + (myOrds.length ? myOrds.map(function (o) {
      return '<div class="card stk"><div class="btw"><strong>#' + esc(o.id) + ' • ' + esc(o.svcNm) + '</strong><span class="pill">' + esc(STATUS_AR[o.st] || o.st) + '</span></div>' + v2PayBox(o) + '<div class="row"><button type="button" class="btn btn-cyan btn-sm" onclick="openOrdTrackModal(\'' + jsArg(o.id) + '\')">🗺️ تتبع</button><button type="button" class="btn btn-soft btn-sm" onclick="openOrdChat(\'' + jsArg(o.id) + '\',\'client\')">💬 رسائل</button></div></div>';
    }).join('') : '<div class="card ctr xs mut">لا توجد طلبات.</div>') + '</div>';
  } else if (S.tab === 'guardian' && adult) {
    var gOrds = S.orders.filter(function (o) { return o.isMinorOrder && canGuardianManageOrder(c, o); });
    body = '<div class="stk">' + (gOrds.length ? gOrds.map(function (o) {
      return '<div class="card stk"><strong>#' + esc(o.id) + ' — ' + esc(o.clNm) + '</strong>' +
        (o.st === 'awaiting_guardian' ? '<label class="row xs"><input id="admAdult_' + esc(o.id) + '" type="checkbox"><span>أقرّ بحضور بالغ</span></label><div class="g2"><button type="button" class="btn btn-ok btn-sm" onclick="v2ApproveMinorOrder(\'' + jsArg(o.id) + '\')">موافقة</button><button type="button" class="btn btn-red btn-sm" onclick="v2RejectMinorOrder(\'' + jsArg(o.id) + '\')">رفض</button></div>' : '<div class="code-box">' + esc(o.visitOtp || o.pin) + '</div>') + '</div>';
    }).join('') : '<div class="card ctr xs mut">لا توجد طلبات قُصّر.</div>') + '</div>';
  } else {
    body = '<div class="card stk"><div class="b">' + esc(c ? c.nm : '—') + '</div><div class="xs mut mono">' + esc(c ? (c.email || c.ph) : '') + '</div><button type="button" class="btn btn-ok btn-sm" onclick="v2OpenChangePhone(\'client\')">📱 تعديل رقم الهاتف</button><button type="button" class="btn btn-red btn-sm" onclick="S.onboardDone=false;S.authMode=\'login\';render()">خروج</button></div>';
  }
  var navItems = [['home', '🏠', 'الرئيسية'], ['map', '🗺️', 'الخريطة'], ['techs', '👷', 'الفنيون'], ['orders', '📋', 'طلباتي']];
  if (adult) navItems.push(['guardian', '👨‍👩‍👧', 'ولي الأمر']);
  navItems.push(['account', '👤', 'حسابي']);
  $('view').innerHTML = hdr + '<div class="main">' + body + '</div><div class="bnav">' + navItems.map(function (n) { return '<button type="button" class="nbtn ' + (S.tab === n[0] ? 'on' : '') + '" onclick="S.tab=\'' + n[0] + '\';render()"><span class="ic">' + n[1] + '</span><span>' + n[2] + '</span></button>'; }).join('') + '</div>';
  $('csFab').classList.remove('hidden');
  if (S.tab === 'map' && S.clMapView === 'gis') setTimeout(function () { mountGisMap('clGisMap'); }, 50);
  else if (S.tab === 'map') setTimeout(function () { createMap('clMap', { lat: S.gps.lat, lng: S.gps.lng, zoom: 14, pin: { lat: S.gps.lat, lng: S.gps.lng } }); }, 40);
};

applyTheme();
render();

})();
