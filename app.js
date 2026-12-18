'use strict';

/* ============================================================================
 * NAGDA (نجدة) — app.js
 * عقل التطبيق الرئيسي (التخزين، الأدوار الثلاثة، قفل الفني، الطلبات، الاطمئنان)
 * ============================================================================ */

/* ==================== 1) الحالة العامة والتخزين ==================== */
var S = {
  role: '', onboardDone: false, obRole: 'client', theme: 'dark', tab: 'home',
  techTab: 'orders', adminTab: 'orders', adminUnlocked: false,
  gps: { lat: 31.2156, lng: 29.9553, area: 'سموحة', bldgType: 'عمارة سكنية', street: '', bldgNo: '', bldgNm: '', tower: '', floor: '', flat: '', landmark: '', acc: null },
  customer: null, accounts: [], addrs: [], techs: [], activeTechId: '',
  reviews: [], favs: [], orders: [], tickets: [], securityAlerts: [], guardianLinks: [],
  adminCfg: { setupDone: false, name: '', pinHash: '' },
  slaCfg: { acceptSec: 300, moveSec: 180 },
  fbUrl: '', csThreads: [], csActiveThreadId: '',
  checkInCfg: { autoOnOrder: true, defaultMin: 15, graceSec: 60, workerUrl: '', workerToken: '' },
  checkIn: { active: false, sessionId: '', cloudSynced: false, orderId: '', endTs: 0, stage: 'idle', graceEndTs: 0 },
  mapMode: 'sat', clMapView: 'interactive', googleMapType: 'm',
  techSearch: '', orderDraft: { svcId: 'plumb', mode: 'auto', techId: '' }
};
var _docTarget = null, _docTechId = '', _obDocBuf = { front: '', back: '', selfie: '' };
var _deferredPrompt = null;

function loadAll() {
  try {
    var raw = localStorage.getItem('nagda_app_v12');
    if (raw) Object.assign(S, JSON.parse(raw));
  } catch (e) {}
}
function saveAll() {
  try { localStorage.setItem('nagda_app_v12', JSON.stringify(S)); } catch (e) { toast('الذاكرة ممتلئة'); }
}
function applyTheme() {
  document.documentElement.setAttribute('data-theme', S.theme === 'light' ? 'light' : 'dark');
}
function hideSplash() {
  var s = $('splash'); if (!s) return;
  s.classList.add('gone');
  setTimeout(function () { s.style.display = 'none'; }, 380);
}
function modal(html) {
  $('modalBox').innerHTML = html;
  $('modalBg').classList.remove('hidden');
}
function closeModal() {
  destroyMap('adMap');
  destroyMap('trkMap');
  $('modalBg').classList.add('hidden');
}
function previewImg(src, ttl) {
  modal('<div class="stk"><div class="btw"><strong>' + esc(ttl || 'معاينة') + '</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div><img class="img-prev" src="' + esc(src) + '"></div>');
}

/* ==================== 2) مؤقت الاطمئنان + Cloudflare Worker ==================== */
function workerBase() {
  var u = String((S.checkInCfg && S.checkInCfg.workerUrl) || '').trim().replace(/\/+$/, '');
  return /^https?:\/\/.+/i.test(u) ? u : '';
}
function syncWorker(act, payload, cb) {
  var base = workerBase(); if (!base || isOffline()) { if (cb) cb({ ok: false }); return; }
  var h = { 'Content-Type': 'application/json' };
  if (S.checkInCfg.workerToken) h['X-Nagda-Token'] = S.checkInCfg.workerToken;
  fetchWithTimeout(base + '/checkin/' + act, { method: 'POST', headers: h, body: JSON.stringify(payload || {}) }, 9000)
    .then(function (r) { return r.json().catch(function () { return { ok: r.ok }; }); })
    .then(function (j) { if (cb) cb(j); })
    .catch(function () { if (cb) cb({ ok: false }); });
}
function startCheckInTimer(mins, oid) {
  var m = Math.max(1, Number(mins || S.checkInCfg.defaultMin || 15));
  var sid = uid('chk'), endTs = Date.now() + m * 60000;
  S.checkIn = { active: true, sessionId: sid, cloudSynced: false, orderId: oid || '', endTs: endTs, stage: 'counting', graceEndTs: 0 };
  saveAll();
  if (workerBase()) {
    syncWorker('start', {
      id: sid, clientName: S.customer ? S.customer.nm : 'عميل', clientPhone: S.customer ? S.customer.ph : '',
      orderId: oid || '', address: formatShortAddr(S.gps), lat: S.gps.lat, lng: S.gps.lng,
      emergencyPhone: (S.customer && S.customer.emergencyPh) || '', endTs: endTs, graceSec: Number(S.checkInCfg.graceSec || 60)
    }, function (res) {
      if (S.checkIn.active && S.checkIn.sessionId === sid) { S.checkIn.cloudSynced = !!(res && res.ok); saveAll(); render(); }
    });
  }
  closeModal(); toast('🛡️ مؤقت الاطمئنان: ' + m + ' دقيقة'); render();
}
function confirmSafetyCheckIn() {
  if (S.checkIn.sessionId && workerBase()) syncWorker('cancel', { id: S.checkIn.sessionId });
  S.checkIn = { active: false, sessionId: '', cloudSynced: false, orderId: '', endTs: 0, stage: 'idle', graceEndTs: 0 };
  saveAll(); closeModal(); toast('✅ تم التأكيد — أنا بخير'); render();
}
function triggerCheckInEmergency(reason) {
  var aid = 'CHK-' + Math.floor(1000 + Math.random() * 9000);
  var clNm = S.customer ? S.customer.nm : 'عميل نجدة', ad = formatShortAddr(S.gps);
  S.securityAlerts.unshift({ id: aid, cl: clNm, ph: S.customer ? S.customer.ph : '', msg: reason + ' — ' + ad, lat: S.gps.lat, lng: S.gps.lng, t: tm() });
  S.tickets.unshift({ id: aid, cl: clNm, clPh: S.customer ? S.customer.ph : '', ad: ad, msg: '🚨 استغاثة: ' + reason, st: 'open', t: tm(), replies: [] });
  if (workerBase()) syncWorker('sos', { id: S.checkIn.sessionId || '', clientName: clNm, address: ad, lat: S.gps.lat, lng: S.gps.lng, reason: reason });
  S.checkIn.active = false; saveAll();
  modal('<div class="stk ctr"><strong class="lg" style="color:var(--red)">🚨 بلاغ طوارئ #' + esc(aid) + '</strong><div class="box-red xs w100">' + esc(reason) + '<br>📍 ' + esc(ad) + '</div><a class="btn btn-red w100" href="tel:122">🚓 اتصال فوري بشرطة النجدة 122</a><button class="btn btn-ok w100" onclick="closeModal()">إغلاق</button></div>');
  render();
}
function openCheckInModal() {
  var emPh = (S.customer && S.customer.emergencyPh) || '';
  modal('<div class="stk"><div class="btw"><strong>🛡️ مؤقت الاطمئنان</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<span class="pill ' + (S.checkIn.cloudSynced ? 'ok' : 'pri') + '">' + (S.checkIn.cloudSynced ? '☁️ محمي بالسيرفر (يعمل والموبايل مقفول ✓)' : '📱 مؤقت محلي (اربطي Worker في الإدارة للخلفية)') + '</span>' +
    '<div class="g3">' + [5, 15, 30].map(function (m) { return '<button class="btn btn-pri btn-sm" onclick="startCheckInTimer(' + m + ')">' + m + ' دقيقة</button>'; }).join('') + '</div>' +
    (S.customer ? '<div class="row"><input id="emPhInp" class="inp mono" value="' + esc(emPh) + '" placeholder="رقم طوارئ عائلي (اختياري)"><button class="btn btn-soft btn-sm" onclick="S.customer.emergencyPh=cleanPhone($(\'emPhInp\').value);saveAll();toast(\'✓ تم الحفظ\')">حفظ</button></div>' : '') +
    '<button class="btn btn-red w100" onclick="triggerCheckInEmergency(\'استغاثة يدوية SOS\')">🚨 خطر — أحتاج مساعدة الآن</button></div>');
}
function renderCheckInBanner() {
  if (!S.checkIn.active) return '';
  var left = S.checkIn.stage === 'grace' ? Math.ceil((S.checkIn.graceEndTs - Date.now()) / 1000) : Math.ceil((S.checkIn.endTs - Date.now()) / 1000);
  return '<div class="chk-banner ' + (S.checkIn.stage === 'grace' ? 'urgent' : '') + '">' +
    '<div class="btw"><strong class="xs">🛡️ مؤقت الاطمئنان</strong><strong class="mono sm" data-chk>' + fmtSec(left) + '</strong></div>' +
    '<div class="g3"><button class="btn btn-ok btn-sm" onclick="confirmSafetyCheckIn()">✅ أنا بخير</button>' +
    '<button class="btn btn-soft btn-sm" onclick="S.checkIn.endTs+=600000;S.checkIn.stage=\'counting\';saveAll();render()">+10 د</button>' +
    '<button class="btn btn-red btn-sm" onclick="triggerCheckInEmergency(\'SOS\')">🚨 خطر</button></div></div>';
}

/* ==================== 3) الطلبات والأمان (إخفاء رقم الفني قبل القبول) ==================== */
function canSeeTechPhone(o) { return !!(o && (o.st === 'accepted' || o.st === 'moving' || o.st === 'done')); }
function findBestTech(svcId, lat, lng) {
  var cands = S.techs.filter(function (t) { return t.verified === 'approved' && t.available !== false && t.svc === svcId; });
  cands.sort(function (a, b) { return haversineKm(lat, lng, a.lat, a.lng) - haversineKm(lat, lng, b.lat, b.lng); });
  return cands[0] || null;
}
function techRating(tid) {
  var rs = S.reviews.filter(function (r) { return r.techId === tid; });
  if (!rs.length) return { avg: 0, cnt: 0 };
  var sum = rs.reduce(function (acc, r) { return acc + r.stars; }, 0);
  return { avg: +(sum / rs.length).toFixed(1), cnt: rs.length };
}
function createOrder(svcId, mode, techId, note) {
  var c = S.customer; if (!c) { toast('سجّلي دخولك أولاً'); return null; }
  var sv = SERVICES.find(function (x) { return x.id === svcId; }) || SERVICES[0];
  var chosen = (mode === 'manual' && techId) ? S.techs.find(function (t) { return t.id === techId; }) : findBestTech(sv.id, S.gps.lat, S.gps.lng);
  var oid = 'ORD' + Math.floor(1000 + Math.random() * 9000);
  var now = Date.now();
  var o = {
    id: oid, clId: c.id, clNm: c.nm, clPh: c.ph, svcId: sv.id, svcNm: sv.nm,
    price: chosen ? (chosen.fee || sv.base) : sv.base,
    lat: S.gps.lat, lng: S.gps.lng, ad: formatShortAddr(S.gps), note: note || '',
    techId: chosen ? chosen.id : '', techNm: chosen ? chosen.nm : 'بانتظار فني', techPh: chosen ? chosen.ph : '',
    techLat: chosen ? chosen.lat : S.gps.lat, techLng: chosen ? chosen.lng : S.gps.lng,
    pin: String(Math.floor(1000 + Math.random() * 9000)),
    st: chosen ? 'pending_accept' : 'unassigned',
    acceptDeadline: now + Number(S.slaCfg.acceptSec || 300) * 1000,
    moveDeadline: 0,
    messages: [{ id: uid('m'), from: 'sys', name: 'نجدة', tx: 'تم إنشاء الطلب #' + oid, t: tm() }],
    t: tm()
  };
  S.orders.unshift(o);
  if (S.checkInCfg.autoOnOrder) startCheckInTimer(S.checkInCfg.defaultMin || 15, oid);
  saveAll(); syncOrderFirebase(o);
  return o;
}
function openOrderModal(svcId) {
  var sv = SERVICES.find(function (x) { return x.id === svcId; }) || SERVICES[0];
  S.orderDraft.svcId = sv.id;
  var techs = S.techs.filter(function (t) { return t.verified === 'approved' && t.available !== false && t.svc === sv.id; });
  modal('<div class="stk"><div class="btw"><strong>' + sv.ic + ' ' + esc(sv.nm) + ' (' + sv.base + ' ج.م)</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="box-pri xs">📍 ' + esc(formatShortAddr(S.gps)) + '</div>' +
    '<div class="g2"><button class="btn ' + (S.orderDraft.mode === 'auto' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.orderDraft.mode=\'auto\';openOrderModal(\'' + sv.id + '\')">⚡ أقرب فني تلقائي</button>' +
    '<button class="btn ' + (S.orderDraft.mode === 'manual' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.orderDraft.mode=\'manual\';openOrderModal(\'' + sv.id + '\')">🎯 اختاري فني معيّن</button></div>' +
    (S.orderDraft.mode === 'manual' ? (techs.length ? '<select id="ordTech" class="inp">' + techs.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.nm) + ' • ' + esc(t.area) + ' (' + t.fee + ' ج.م)</option>'; }).join('') + '</select>' : '<div class="box-warn xs">لا يوجد فني معتمد لهذا التخصص حالياً.</div>') : '') +
    '<input id="ordNote" class="inp" placeholder="وصف سريع للعطل (مثال: تسريب تحت الحوض)">' +
    '<button class="btn btn-org w100" onclick="submitOrderModal()">تأكيد الطلب الآن</button></div>');
}
function submitOrderModal() {
  var o = createOrder(S.orderDraft.svcId, S.orderDraft.mode, $('ordTech') ? $('ordTech').value : '', $('ordNote') ? $('ordNote').value.trim() : '');
  if (!o) return;
  S.orderDraft.mode = 'auto'; closeModal(); S.tab = 'orders'; render(); toast('✅ تم إنشاء الطلب #' + o.id);
}
function openOrdTrackModal(oid) {
  var o = S.orders.find(function (x) { return x.id === oid; }); if (!o) return;
  modal('<div class="stk"><div class="btw"><strong>🗺️ تتبع #' + esc(o.id) + '</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div id="trkMap" class="map-wrap"></div>' +
    '<div class="box-pri xs"><strong>' + esc(STATUS_AR[o.st] || o.st) + '</strong> • 👷 ' + esc(o.techNm) + '<br>📍 ' + esc(o.ad) + '</div>' +
    (canSeeTechPhone(o) ? '<a class="btn btn-ok btn-sm" href="tel:' + esc(cleanPhone(o.techPh)) + '">📞 اتصال بالفني (' + esc(o.techPh) + ')</a>' : '<div class="box-warn xs">🔒 رقم هاتف الفني يظهر تلقائياً بمجرد قبوله للطلب.</div>') +
    '<button class="btn btn-soft btn-sm" onclick="openOrdChat(\'' + jsArg(o.id) + '\',\'client\')">💬 رسائل الطلب</button></div>');
  setTimeout(function () {
    var mk = [{ lat: o.lat, lng: o.lng, color: '#00b8d4', lbl: 'موقعك' }];
    if (o.techId) mk.push({ lat: o.techLat || o.lat, lng: o.techLng || o.lng, color: '#ff5c00', lbl: o.techNm });
    createMap('trkMap', { lat: o.lat, lng: o.lng, zoom: 14, markers: mk, lines: o.techId ? [{ pts: [[o.lat, o.lng], [o.techLat || o.lat, o.techLng || o.lng]] }] : [] });
  }, 40);
}
function openOrdChat(oid, asRole) {
  var o = S.orders.find(function (x) { return x.id === oid; }); if (!o) return;
  modal('<div class="stk"><div class="btw"><strong>💬 رسائل #' + esc(o.id) + '</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="cs-msgs" style="max-height:40vh;min-height:160px;border:1px solid var(--bd);border-radius:12px">' +
    o.messages.map(function (m) { return '<div class="msg ' + (m.from === asRole ? 'me' : (m.from === 'sys' ? 'sys' : 'them')) + '">' + esc(m.tx) + '<div class="xs" style="opacity:.65">' + esc(m.t) + '</div></div>'; }).join('') +
    '</div><div class="row"><input id="ocInp" class="inp" placeholder="اكتبي رسالة..." onkeydown="if(event.key===\'Enter\')sendOrdMsg(\'' + jsArg(o.id) + '\',\'' + asRole + '\')"><button class="btn btn-pri btn-sm" onclick="sendOrdMsg(\'' + jsArg(o.id) + '\',\'' + asRole + '\')">إرسال</button></div></div>');
}
function sendOrdMsg(oid, asRole) {
  var o = S.orders.find(function (x) { return x.id === oid; }); if (!o) return;
  var tx = ($('ocInp') && $('ocInp').value.trim()) || ''; if (!tx) return;
  o.messages.push({ id: uid('m'), from: asRole, name: asRole, tx: tx, t: tm() });
  saveAll(); syncOrderFirebase(o); openOrdChat(oid, asRole);
}

/* ==================== 4) Firebase Sync (مسار موحد /nagda_prod) ==================== */
function fbBase() {
  var u = String(S.fbUrl || '').trim().replace(/\/+$/, '');
  return /^https:\/\/[a-z0-9.-]+\.(firebaseio\.com|firebasedatabase\.app)$/i.test(u) ? u : '';
}
function syncOrderFirebase(o) {
  var b = fbBase(); if (!b || !o || isOffline()) return;
  fetchWithTimeout(b + '/nagda_prod/orders/' + encodeURIComponent(o.id) + '.json', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }, 9000).catch(function () {});
}
function syncAllFirebase() {
  var b = fbBase(); if (!b || isOffline()) { toast('تأكدي من رابط Firebase والإنترنت'); return; }
  var toMap = function (arr) { var m = {}; arr.forEach(function (x) { if (x && x.id) m[x.id] = x; }); return m; };
  fetchWithTimeout(b + '/nagda_prod.json', {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ techs: toMap(S.techs), orders: toMap(S.orders), tickets: toMap(S.tickets), securityAlerts: toMap(S.securityAlerts) })
  }, 10000).then(function (r) { toast(r.ok ? '✅ تم الرفع لـ Firebase' : '⚠️ خطأ ' + r.status); }).catch(function () { toast('فشل الاتصال'); });
}
function pullFromFirebase(silent) {
  var b = fbBase(); if (!b || isOffline()) return;
  fetchWithTimeout(b + '/nagda_prod.json', { method: 'GET' }, 10000)
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (!d) return;
      var toArr = function (v) { return Array.isArray(v) ? v.filter(Boolean) : (v && typeof v === 'object' ? Object.values(v) : []); };
      if (d.techs) S.techs = toArr(d.techs);
      if (d.orders) S.orders = toArr(d.orders);
      if (d.tickets) S.tickets = toArr(d.tickets);
      if (d.securityAlerts) S.securityAlerts = toArr(d.securityAlerts);
      saveAll(); render(); if (!silent) toast('✅ تم التحديث من Firebase');
    }).catch(function () {});
}

/* ==================== 5) شات خدمة العملاء (📷 صورة + 🎤 صوت) ==================== */
function ensureCsThread() {
  var th = S.csThreads.find(function (t) { return t.id === S.csActiveThreadId; });
  if (!th) {
    th = { id: uid('cs'), agent: 'نور', msgs: [{ id: uid('m'), from: 'agent', tx: 'أهلاً بيك في خدمة عملاء نجدة! تقدري تبعتي صورة العطل 📷 أو تتكلمي بالصوت 🎤 أو تكتبي طلبك.', t: tm() }] };
    S.csThreads.unshift(th); S.csActiveThreadId = th.id;
  }
  return th;
}
function openCsDrawer() { ensureCsThread(); $('csBackdrop').classList.remove('hidden'); renderCsDrawer(); }
function closeCsDrawer() { $('csBackdrop').classList.add('hidden'); }
function renderCsDrawer() {
  var th = ensureCsThread();
  $('csDrawer').innerHTML =
    '<div class="hdr" style="position:static"><div class="b sm">🎧 ' + esc(th.agent) + ' — خدمة عملاء نجدة</div><button class="btn btn-soft btn-sm" onclick="closeCsDrawer()">✕</button></div>' +
    '<div id="csMsgs" class="cs-msgs">' + th.msgs.map(function (m) {
      return '<div class="msg ' + (m.from === 'me' ? 'me' : 'them') + '">' +
        (m.img ? '<img src="' + esc(m.img) + '" style="max-width:100%;max-height:160px;border-radius:10px;display:block;margin-bottom:4px">' : '') +
        esc(m.tx) + '<div class="xs" style="opacity:.65;margin-top:2px">' + esc(m.t) + '</div></div>';
    }).join('') + '</div>' +
    '<div class="row" style="padding:8px;border-top:1px solid var(--bd);background:var(--nav);gap:6px">' +
      '<button class="btn btn-soft btn-sm" onclick="$(\'csImgInp\').click()" title="إرفاق صورة">📷</button>' +
      '<button id="csMicBtn" class="btn btn-soft btn-sm" onclick="toggleCsVoice()" title="صوت">🎤</button>' +
      '<input id="csImgInp" type="file" accept="image/*" class="hidden" onchange="onCsImgSelected(this)">' +
      '<input id="csInp" class="inp" placeholder="اكتبي رسالتك..." onkeydown="if(event.key===\'Enter\')sendCsMsg()">' +
      '<button class="btn btn-pri btn-sm" onclick="sendCsMsg()">إرسال</button>' +
    '</div>';
  var bx = $('csMsgs'); if (bx) bx.scrollTop = bx.scrollHeight;
}
function onCsImgSelected(inp) {
  var f = inp.files && inp.files[0]; if (!f) return;
  compressImgFile(f, 720, 0.72, function (d) {
    var th = ensureCsThread();
    th.msgs.push({ id: uid('m'), from: 'me', tx: '📷 صورة العطل', img: d, t: tm() });
    th.msgs.push({ id: uid('m'), from: 'agent', tx: 'تم استلام صورة العطل ✓. اختاري نوع الخدمة من الشاشة الرئيسية أو اكتبي تفاصيل أكتر.', t: tm() });
    saveAll(); renderCsDrawer();
  });
  inp.value = '';
}
function toggleCsVoice() {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('المتصفح لا يدعم الصوت — اكتبي رسالتك'); return; }
  var rec = new SR(); rec.lang = 'ar-EG';
  rec.onresult = function (e) { var tx = e.results[0][0].transcript; if ($('csInp')) { $('csInp').value = tx; sendCsMsg(); } };
  rec.start(); toast('🎤 تحدّثي الآن...');
}
function sendCsMsg() {
  var inp = $('csInp'); if (!inp) return;
  var tx = inp.value.trim(); if (!tx) return; inp.value = '';
  var th = ensureCsThread();
  th.msgs.push({ id: uid('m'), from: 'me', tx: tx, t: tm() });
  var rep = 'تم تسجيل رسالتك وفتح تذكرة متابعة ✓. لو حالة طارئة اتصلي فوراً بـ 122 أو 180.';
  if (/تسريب غاز|ريحة غاز|ريحه غاز/.test(tx)) rep = '🚨 تحذير سلامة: لا تُشعلي ناراً أو مفاتيح كهرباء! افتحي النوافذ وأغلقي محبس الغاز واتصلي بـ 129 فوراً.';
  else if (/موقعي|gps/i.test(tx)) rep = '📍 موقعك المسجّل حالياً: ' + formatShortAddr(S.gps);
  else {
    S.tickets.unshift({ id: 'NGD-' + Math.floor(1000 + Math.random() * 9000), cl: S.customer ? S.customer.nm : 'عميل', clPh: S.customer ? S.customer.ph : '', ad: formatShortAddr(S.gps), msg: tx, st: 'open', t: tm(), replies: [] });
  }
  th.msgs.push({ id: uid('m'), from: 'agent', tx: rep, t: tm() });
  saveAll(); renderCsDrawer();
}

/* ==================== 6) شاشة التسجيل (مع العنوان الذكي وقفل الفني) ==================== */
function onObBldgTypeChange() {
  var bt = ($('obType') && $('obType').value) || 'عمارة سكنية';
  if ($('obDynBldg')) $('obDynBldg').innerHTML = renderDynamicBldgFields('ob', bt, readBldgFieldsFromDom('ob'), 'updateObPreview()');
  updateObPreview();
}
function updateObPreview() {
  var el = $('obAddrPreview'); if (!el) return;
  var obj = Object.assign({ bldgType: $('obType') ? $('obType').value : 'عمارة سكنية', area: $('obArea') ? $('obArea').value : 'سموحة' }, readBldgFieldsFromDom('ob'));
  el.textContent = '📍 العنوان المقروء: ' + formatShortAddr(obj);
}
function onDocImgFile(inp) {
  var f = inp.files && inp.files[0]; if (!f || !_docTarget) return;
  compressImgFile(f, 720, 0.72, function (d) {
    if (_docTechId) {
      var t = S.techs.find(function (x) { return x.id === _docTechId; });
      if (t) { t.docs = t.docs || {}; t.docs[_docTarget] = d; saveAll(); render(); }
      _docTechId = '';
    } else {
      _obDocBuf[_docTarget] = d;
      if ($('docSt_' + _docTarget)) $('docSt_' + _docTarget).textContent = '✓';
    }
    toast('✓ تم إرفاق الصورة');
  });
  inp.value = '';
}
function renderOnboarding() {
  var r = S.obRole || 'client';
  var h = '<div class="stk" style="padding:14px 12px 30px">' +
    '<div class="hero ctr stk">' + logoSvg(84) + '<div class="xl b">نجدة — NAGDA</div><div class="xs" style="color:#9fb0c7">طوارئ الإسكندرية 24/7 (GIS + GPS)</div></div>' +
    '<div class="stk">' +
      '<button class="role-card ' + (r === 'client' ? 'on' : '') + '" onclick="S.obRole=\'client\';render()"><div class="sv-ic">👤</div><div><div class="b">عميل / ولي أمر (21+)</div><div class="xs mut">طلب فني طوارئ وتحديد موقع دقيق</div></div></button>' +
      '<button class="role-card ' + (r === 'tech' ? 'on' : '') + '" onclick="S.obRole=\'tech\';render()"><div class="sv-ic">👷</div><div><div class="b">فني معتمد</div><div class="xs mut">توثيق الرقم القومي — لا يدخل إلا بعد موافقة الإدارة</div></div></button>' +
      '<button class="role-card ' + (r === 'admin' ? 'on' : '') + '" onclick="S.obRole=\'admin\';render()"><div class="sv-ic">🔐</div><div><div class="b">خدمة العملاء والإدارة (خاص)</div><div class="xs mut">لوحة عمليات مقفولة برمز PIN</div></div></button>' +
    '</div>';

  if (r === 'admin') {
    h += !S.adminCfg.setupDone
      ? '<div class="card stk"><strong class="sm">إعداد حساب الإدارة (مرة واحدة)</strong><input id="adNm" class="inp" placeholder="اسم الإدارة (مثلاً: رحمه)"><input id="adP1" class="inp mono" type="password" inputmode="numeric" placeholder="PIN (4-8 أرقام)"><input id="adP2" class="inp mono" type="password" inputmode="numeric" placeholder="تأكيد الـ PIN"><button class="btn btn-pri" onclick="setupAdmin()">إنشاء وقفل الحساب</button></div>'
      : '<div class="card stk"><strong class="sm">دخول لوحة الإدارة</strong><input id="adPin" class="inp mono ctr" type="password" inputmode="numeric" placeholder="أدخلي الـ PIN" onkeydown="if(event.key===\'Enter\')loginAdmin()"><button class="btn btn-pri" onclick="loginAdmin()">دخول</button></div>';
  } else {
    h += '<div class="card stk"><strong class="sm">' + (r === 'tech' ? 'تسجيل فني جديد (يبدأ قيد المراجعة)' : 'تسجيل عميل جديد') + '</strong>' +
      '<input id="obNm" class="inp" placeholder="الاسم الكامل الرباعي *">' +
      '<div class="g2"><input id="obPh" class="inp mono" inputmode="tel" placeholder="رقم الهاتف *"><input id="obDob" class="inp" type="date"></div>' +
      (r === 'tech'
        ? '<div class="g2"><select id="obSvc" class="inp">' + SERVICES.map(function (s) { return '<option value="' + s.id + '">' + s.ic + ' ' + esc(s.nm) + '</option>'; }).join('') + '</select><input id="obFee" class="inp" type="number" value="120" placeholder="رسوم المعاينة"></div>' +
          '<input id="obNid" class="inp mono" maxlength="14" inputmode="numeric" placeholder="الرقم القومي المصري (14 رقم) *">' +
          '<div class="g3">' + [['front', 'وجه البطاقة'], ['back', 'ظهر البطاقة'], ['selfie', 'سيلفي']].map(function (d) { return '<button class="btn btn-soft btn-sm" onclick="_docTechId=\'\';_docTarget=\'' + d[0] + '\';$(\'docFile\').click()">📎 ' + d[1] + ' <span id="docSt_' + d[0] + '">' + (_obDocBuf[d[0]] ? '✓' : '') + '</span></button>'; }).join('') + '</div>' +
          '<div class="box-warn xs">⏳ لن يتم فتح بوابة الفني إلا بعد مراجعة وموافقة الإدارة.</div>'
        : '') +
      '<button class="btn btn-cyan btn-sm" onclick="quickGps(function(g){S.gps.lat=g.lat;S.gps.lng=g.lng;S.gps.area=g.area;$(\'obArea\').value=g.area;if(_maps.obMap)_maps.obMap.setPin(g.lat,g.lng,true);updateObPreview();},function(geo){if(geo.street&&$(\'obSt\'))$(\'obSt\').value=geo.street;if(geo.bldgNo&&$(\'obNo\'))$(\'obNo\').value=geo.bldgNo;updateObPreview();})">⚡ تحديد موقعي بالـ GPS الآن</button>' +
      '<div id="obMap" class="map-wrap" style="height:185px"></div>' +
      '<div class="g2"><label class="xs">نوع الموقع<select id="obType" class="inp" onchange="onObBldgTypeChange()">' + BLDG_TYPES.map(function (b) { return '<option value="' + esc(b) + '">' + esc(b) + '</option>'; }).join('') + '</select></label>' +
      '<label class="xs">اسم المنطقة<select id="obArea" class="inp" onchange="var a=ALEX_AREAS.find(function(x){return x.nm===this.value;}.bind(this));if(a){S.gps.lat=a.lat;S.gps.lng=a.lng;if(_maps.obMap)_maps.obMap.setPin(a.lat,a.lng,true);}updateObPreview()">' + ALEX_AREAS.map(function (a) { return '<option value="' + esc(a.nm) + '">' + esc(a.nm) + '</option>'; }).join('') + '</select></label></div>' +
      '<div id="obDynBldg" class="stk">' + renderDynamicBldgFields('ob', 'عمارة سكنية', {}, 'updateObPreview()') + '</div>' +
      '<div id="obAddrPreview" class="box-pri xs">📍 العنوان المقروء: ' + esc(formatShortAddr(S.gps)) + '</div>' +
      '<button class="btn btn-org w100" onclick="' + (r === 'tech' ? 'regTech()' : 'regClient()') + '">✅ تأكيد التسجيل</button></div>';

    if (r === 'tech' && S.techs.length) {
      h += '<div class="card stk"><strong class="sm">حسابات الفنيين المسجّلة:</strong>' + S.techs.map(function (t) {
        return '<button class="btn btn-soft btn-sm btw" onclick="S.activeTechId=\'' + jsArg(t.id) + '\';S.role=\'tech\';S.onboardDone=true;saveAll();render()"><span>👷 ' + esc(t.nm) + '</span><span class="pill ' + (t.verified === 'approved' ? 'ok' : 'warn') + '">' + (t.verified === 'approved' ? 'معتمد ✓' : 'بانتظار الإدارة') + '</span></button>';
      }).join('') + '</div>';
    }
  }
  h += '<div class="g2"><button class="btn btn-cyan btn-sm" onclick="triggerPwaInstall()">📲 تثبيت التطبيق</button><button class="btn btn-soft btn-sm" onclick="S.theme=S.theme===\'dark\'?\'light\':\'dark\';applyTheme();saveAll()">🌓 تبديل المظهر</button></div></div>';
  $('view').innerHTML = h;
  if (r !== 'admin') {
    setTimeout(function () {
      createMap('obMap', { lat: S.gps.lat, lng: S.gps.lng, zoom: 14, pin: { lat: S.gps.lat, lng: S.gps.lng }, onClick: function (ll) { S.gps.lat = ll.lat; S.gps.lng = ll.lng; $('obArea').value = nearestAlexArea(ll.lat, ll.lng).nm; updateObPreview(); } });
      updateObPreview();
    }, 40);
  }
}
function setupAdmin() {
  var p1 = arToEnDigits($('adP1').value).replace(/\D/g, ''), p2 = arToEnDigits($('adP2').value).replace(/\D/g, '');
  if (p1.length < 4 || p1 !== p2) { toast('الـ PIN يجب أن يكون 4–8 أرقام ومتطابق'); return; }
  S.adminCfg = { setupDone: true, name: $('adNm').value.trim() || 'الإدارة', pinHash: hashStr(p1) };
  S.role = 'admin'; S.adminUnlocked = true; S.onboardDone = true; saveAll(); render();
}
function loginAdmin() {
  var p = arToEnDigits($('adPin').value).replace(/\D/g, '');
  if (hashStr(p) !== S.adminCfg.pinHash) { toast('رمز الـ PIN غير صحيح'); return; }
  S.role = 'admin'; S.adminUnlocked = true; S.onboardDone = true; saveAll(); render();
}
function regClient() {
  var nm = $('obNm').value.trim(), ph = normPhoneKey($('obPh').value), dob = $('obDob').value || '2000-01-01';
  if (!isValidFullName4(nm)) { toast('اكتبي الاسم الرباعي كاملاً'); return; }
  if (ph.length < 10) { toast('أدخلي رقم هاتف صحيح'); return; }
  var age = calcAge(dob), bf = readBldgFieldsFromDom('ob');
  var acc = { id: uid('cl'), nm: nm, ph: ph, dob: dob, age: age, ageGroup: ageGroupOf(age), emergencyPh: '' };
  S.accounts.push(acc); S.customer = acc;
  S.gps = Object.assign({ lat: S.gps.lat, lng: S.gps.lng, bldgType: $('obType').value, area: $('obArea').value }, bf);
  S.addrs.unshift(Object.assign({ id: uid('ad') }, S.gps));
  S.role = 'client'; S.onboardDone = true; S.tab = 'home'; saveAll(); render(); toast('✅ أهلاً يا ' + nm.split(' ')[0]);
}
function regTech() {
  var nm = $('obNm').value.trim(), ph = normPhoneKey($('obPh').value), nid = decodeEgyNid($('obNid').value);
  if (!isValidFullName4(nm)) { toast('اكتبي الاسم الرباعي كاملاً'); return; }
  if (!nid.ok) { toast(nid.msg); return; }
  if (nid.age < 18) { toast('⛔ يشترط أن يكون عمر الفني 18+'); return; }
  var bf = readBldgFieldsFromDom('ob');
  var t = Object.assign({
    id: uid('t'), nm: nm, ph: ph, nid: nid.nid, nidGov: nid.gov, svc: $('obSvc').value,
    fee: Number($('obFee').value || 120), bldgType: $('obType').value, area: $('obArea').value,
    lat: S.gps.lat, lng: S.gps.lng, available: true, verified: 'pending_review', docs: Object.assign({}, _obDocBuf)
  }, bf);
  _obDocBuf = { front: '', back: '', selfie: '' };
  S.techs.unshift(t); S.activeTechId = t.id; S.role = 'tech'; S.onboardDone = true;
  saveAll(); syncAllFirebase(); render(); toast('⏳ تم تسجيلك — بانتظار موافقة الإدارة');
}

/* ==================== 7) شاشات العميل ==================== */
function openAddrModal() {
  var d = Object.assign({}, S.gps), bt = d.bldgType || 'عمارة سكنية';
  modal('<div class="stk"><div class="btw"><strong>🏠 تعديل العنوان والموقع</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div id="adMap" class="map-wrap" style="height:180px"></div>' +
    '<div class="g2"><label class="xs">نوع الموقع<select id="adType" class="inp" onchange="$(\'adDyn\').innerHTML=renderDynamicBldgFields(\'ad\',this.value,readBldgFieldsFromDom(\'ad\'),\'\')">' + BLDG_TYPES.map(function (b) { return '<option value="' + esc(b) + '" ' + (bt === b ? 'selected' : '') + '>' + esc(b) + '</option>'; }).join('') + '</select></label>' +
    '<label class="xs">المنطقة<select id="adArea" class="inp">' + ALEX_AREAS.map(function (a) { return '<option value="' + esc(a.nm) + '" ' + (d.area === a.nm ? 'selected' : '') + '>' + esc(a.nm) + '</option>'; }).join('') + '</select></label></div>' +
    '<div id="adDyn" class="stk">' + renderDynamicBldgFields('ad', bt, d, '') + '</div>' +
    '<button class="btn btn-ok" onclick="S.gps=Object.assign({lat:S.gps.lat,lng:S.gps.lng,bldgType:$(\'adType\').value,area:$(\'adArea\').value},readBldgFieldsFromDom(\'ad\'));saveAll();closeModal();render();toast(\'✅ تم الحفظ\')">حفظ العنوان</button></div>');
  setTimeout(function () { createMap('adMap', { lat: d.lat, lng: d.lng, zoom: 15, pin: { lat: d.lat, lng: d.lng }, onClick: function (ll) { S.gps.lat = ll.lat; S.gps.lng = ll.lng; $('adArea').value = nearestAlexArea(ll.lat, ll.lng).nm; } }); }, 40);
}
function applyPasteLoc() {
  var p = parseAnyLocationInput($('clPasteInp').value);
  if (!p) { toast('الصقي أرقام أو رابط Google Maps صحيح'); return; }
  if (p.error) { toast(p.error); return; }
  S.gps.lat = p.lat; S.gps.lng = p.lng; S.gps.area = nearestAlexArea(p.lat, p.lng).nm;
  saveAll(); render(); toast('📍 تم تحديث الموقع ✓');
}
function renderClient() {
  var c = S.customer, myOrds = S.orders.filter(function (o) { return c && o.clId === c.id; });
  var hdr = '<div class="hdr"><div class="hdr-brand">' + logoSvg(34) + '<div><span>نجدة</span><span class="sub">NAGDA</span></div></div><div class="row"><button class="btn btn-soft btn-sm" onclick="S.theme=S.theme===\'dark\'?\'light\':\'dark\';applyTheme();saveAll()">🌓</button><button class="btn btn-soft btn-sm" onclick="S.onboardDone=false;render()">تبديل</button></div></div>';
  var body = '';

  if (S.tab === 'home') {
    body = renderCheckInBanner() +
      '<div class="hero stk"><div class="btw"><div><div class="lg b">أهلاً يا ' + esc(c ? c.nm.split(' ')[0] : 'عميل') + ' 👋</div><div class="xs" style="color:#b6c7dc">' + esc(ageGroupLabel(c ? c.ageGroup : 'adult_21').txt) + '</div></div><button class="btn btn-org btn-sm" onclick="openCheckInModal()">🛡️ اطمئنان</button></div>' +
      '<div class="xs" style="background:rgba(255,255,255,.07);padding:7px 9px;border-radius:10px">📍 ' + esc(formatShortAddr(S.gps)) + '</div>' +
      '<div class="g2"><button class="btn btn-cyan btn-sm" onclick="quickGps(function(g){S.gps.lat=g.lat;S.gps.lng=g.lng;S.gps.area=g.area;S.gps.acc=g.acc;saveAll();render();})">⚡ تحديد موقعي GPS</button><button class="btn btn-soft btn-sm" style="background:rgba(255,255,255,.1);color:#fff" onclick="openAddrModal()">🏠 تعديل العنوان</button></div></div>' +
      '<div class="card stk"><strong class="sm">⚡ اطلب خدمة طوارئ الآن</strong><div class="sv-grid">' + SERVICES.map(function (s) { return '<button class="sv-card" onclick="openOrderModal(\'' + s.id + '\')"><div class="sv-ic">' + s.ic + '</div><div><div class="b sm">' + esc(s.nm) + '</div><div class="xs mut">' + s.base + ' ج.م</div></div></button>'; }).join('') + '</div></div>' +
      '<div class="card stk"><strong class="sm">🚨 خطوط الطوارئ الرسمية في مصر</strong><div class="em-grid">' + EMERGENCY_NUMS.map(function (e) { return '<a class="em-btn" href="tel:' + e.n + '"><span>' + e.ic + ' ' + e.nm + '</span><span class="mono">' + e.n + '</span></a>'; }).join('') + '</div></div>';
  } else if (S.tab === 'map') {
    body = '<div class="card stk">' +
      '<div class="g2"><button class="btn ' + (S.clMapView === 'interactive' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.clMapView=\'interactive\';render()">🛰️ خريطة تفاعلية</button>' +
      '<button class="btn ' + (S.clMapView === 'google' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.clMapView=\'google\';render()">🗺️ خرائط جوجل (عربي)</button></div>' +
      '<div class="area-strip">' + ALEX_AREAS.map(function (a) { return '<button class="chip ' + (S.gps.area === a.nm ? 'on' : '') + '" onclick="S.gps.area=\'' + jsArg(a.nm) + '\';S.gps.lat=' + a.lat + ';S.gps.lng=' + a.lng + ';saveAll();render()">' + esc(a.nm) + '</button>'; }).join('') + '</div>' +
      (S.clMapView === 'google'
        ? (isOffline() ? '<div class="box-warn xs ctr">📵 خرائط جوجل تحتاج إنترنت — بدّلي للخريطة التفاعلية أوفلاين.</div>'
          : '<div class="row btw"><span class="xs b" style="color:var(--ok)">خريطة جوجل الرسمية بالعربي</span><div class="row"><button class="chip ' + (S.googleMapType === 'm' ? 'on' : '') + '" onclick="S.googleMapType=\'m\';render()">شوارع</button><button class="chip ' + (S.googleMapType === 'h' ? 'on' : '') + '" onclick="S.googleMapType=\'h\';render()">قمر صناعي</button></div></div><div class="map-wrap tall"><iframe style="width:100%;height:100%;border:0" allowfullscreen src="' + buildGoogleEmbedUrl(S.gps.lat, S.gps.lng, S.googleMapType) + '"></iframe></div>')
        : '<div id="clMap" class="map-wrap tall"></div>') +
      '<div class="row"><input id="clPasteInp" class="inp mono xs" placeholder="الصقي رقم أو رابط Google Maps..."><button class="btn btn-cyan btn-sm" onclick="applyPasteLoc()">تطبيق</button></div>' +
      '<div class="box-pri xs">📍 ' + esc(formatShortAddr(S.gps)) + '<br><span class="mono">' + S.gps.lat.toFixed(6) + ', ' + S.gps.lng.toFixed(6) + '</span></div>' +
      externalNavLinksHtml(S.gps.lat, S.gps.lng) + '</div>';
  } else if (S.tab === 'techs') {
    var list = S.techs.filter(function (t) { return t.verified === 'approved'; });
    body = '<div class="stk"><strong class="sm">👷 دليل الفنيين المعتمدين (' + list.length + ')</strong>' +
      (list.length ? list.map(function (t) {
        var r = techRating(t.id), d = haversineKm(S.gps.lat, S.gps.lng, t.lat, t.lng).toFixed(1);
        return '<div class="card stk"><div class="btw"><strong>' + esc(t.nm) + ' <span class="pill ok">موثّق ✓</span></strong><span>⭐ ' + (r.cnt ? r.avg : 'جديد') + '</span></div><div class="xs mut">' + esc(t.area) + ' • ' + d + ' كم • ' + t.fee + ' ج.م</div><button class="btn btn-pri btn-sm" onclick="S.orderDraft.mode=\'manual\';S.orderDraft.techId=\'' + jsArg(t.id) + '\';openOrderModal(\'' + jsArg(t.svc) + '\')">اطلب الآن</button></div>';
      }).join('') : '<div class="card ctr xs mut">لا يوجد فنيون معتمدون بعد (أضيفيهم أو وافقي عليهم من لوحة الإدارة).</div>') + '</div>';
  } else if (S.tab === 'orders') {
    body = '<div class="stk"><strong class="sm">📋 طلباتي (' + myOrds.length + ')</strong>' +
      (myOrds.length ? myOrds.map(function (o) {
        var seePh = canSeeTechPhone(o);
        return '<div class="card stk"><div class="btw"><strong>#' + esc(o.id) + ' • ' + esc(o.svcNm) + '</strong><span class="pill ' + (STATUS_CLS[o.st] || '') + '">' + esc(STATUS_AR[o.st] || o.st) + '</span></div>' +
          '<div class="xs mut">👷 ' + esc(o.techNm) + ' • ' + o.price + ' ج.م • 🔐 كود الباب: <strong class="mono">' + esc(o.pin) + '</strong><br>📍 ' + esc(o.ad) + '</div>' +
          (!seePh && o.techId ? '<div class="xs mut">🔒 رقم هاتف الفني يظهر بعد قبوله للطلب.</div>' : '') +
          '<div class="row wrap">' +
            '<button class="btn btn-cyan btn-sm" onclick="openOrdTrackModal(\'' + jsArg(o.id) + '\')">🗺️ تتبع</button>' +
            '<button class="btn btn-soft btn-sm" onclick="openOrdChat(\'' + jsArg(o.id) + '\',\'client\')">💬 رسائل</button>' +
            (seePh ? '<a class="btn btn-ok btn-sm" href="tel:' + esc(cleanPhone(o.techPh)) + '">📞 اتصال</a>' : '') +
            (o.st !== 'done' && o.st !== 'cancelled' ? '<button class="btn btn-red btn-sm" onclick="var x=S.orders.find(function(z){return z.id===\'' + jsArg(o.id) + '\'});if(x){x.st=\'cancelled\';saveAll();render();}">إلغاء</button>' : '') +
          '</div></div>';
      }).join('') : '<div class="card ctr xs mut">لا توجد طلبات مسجّلة حتى الآن.</div>') + '</div>';
  } else {
    body = '<div class="card stk"><div class="b">' + esc(c ? c.nm : '—') + '</div><div class="xs mut mono">' + esc(c ? c.ph : '') + '</div><div class="xs mut">📍 ' + esc(formatShortAddr(S.gps)) + '</div>' +
      '<div class="g2"><button class="btn btn-cyan btn-sm" onclick="triggerPwaInstall()">📲 تثبيت التطبيق</button><button class="btn btn-soft btn-sm" onclick="openCheckInModal()">🛡️ مؤقت الاطمئنان</button></div>' +
      '<button class="btn btn-soft btn-sm" onclick="S.onboardDone=false;render()">🚪 تبديل الدور / تسجيل جديد</button></div>';
  }

  var nav = '<div class="bnav">' + [['home', '🏠', 'الرئيسية'], ['map', '🗺️', 'الخريطة'], ['techs', '👷', 'الفنيون'], ['orders', '📋', 'طلباتي'], ['account', '👤', 'حسابي']].map(function (n) {
    return '<button class="nbtn ' + (S.tab === n[0] ? 'on' : '') + '" onclick="S.tab=\'' + n[0] + '\';render()"><span class="ic">' + n[1] + '</span><span>' + n[2] + '</span></button>';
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
  }
}

/* ==================== 8) بوابة الفني (مقفولة حتى موافقة الإدارة) ==================== */
function renderTech() {
  $('csFab').classList.add('hidden');
  var t = S.techs.find(function (x) { return x.id === S.activeTechId; });
  if (!t) { S.onboardDone = false; S.obRole = 'tech'; renderOnboarding(); return; }

  /* القفل الإلزامي قبل موافقة الإدارة */
  if (t.verified !== 'approved') {
    var rej = t.verified === 'rejected';
    $('view').innerHTML = '<div class="hdr"><div class="b">👷 بوابة الفني</div><button class="btn btn-soft btn-sm" onclick="S.onboardDone=false;render()">خروج</button></div>' +
      '<div class="main"><div class="card stk ctr" style="padding:22px 14px">' +
        '<div style="font-size:44px">' + (rej ? '⛔' : '⏳') + '</div>' +
        '<strong class="lg">' + (rej ? 'لم تتم الموافقة على الحساب' : 'حسابك قيد مراجعة وموافقة الإدارة') + '</strong>' +
        '<div class="box-warn xs w100">لا يمكنك الدخول لبوابة الفني أو استقبال أي طلبات إلا بعد موافقة الإدارة من قسم «التوثيق».</div>' +
        '<div class="xs mut w100">الرقم القومي: <span class="mono">' + esc(t.nid || '—') + '</span> • ' + esc(formatShortAddr(t)) + '</div>' +
        '<button class="btn btn-cyan w100" onclick="pullFromFirebase(false);loadAll();render();toast(\'تم فحص حالة الموافقة\')">🔄 تحديث حالة الموافقة</button>' +
      '</div></div>';
    return;
  }

  var myOrds = S.orders.filter(function (o) { return o.techId === t.id; });
  $('view').innerHTML = '<div class="hdr"><div class="b">👷 ' + esc(t.nm) + '</div><button class="btn btn-soft btn-sm" onclick="S.onboardDone=false;render()">خروج</button></div><div class="main">' +
    '<div class="hero stk"><div class="btw"><div><div class="b lg">' + esc(t.nm) + '</div><div class="xs" style="color:#b6c7dc">' + esc(t.area) + '</div></div><span class="pill ok">معتمد ✓</span></div>' +
    '<div class="g2"><button class="btn ' + (t.available === false ? 'btn-red' : 'btn-ok') + ' btn-sm" onclick="var x=S.techs.find(function(z){return z.id===\'' + jsArg(t.id) + '\'});x.available=(x.available===false);saveAll();render()">' + (t.available === false ? '🔴 مشغول' : '🟢 متاح الآن') + '</button>' +
    '<button class="btn btn-cyan btn-sm" onclick="quickGps(function(g){var x=S.techs.find(function(z){return z.id===\'' + jsArg(t.id) + '\'});x.lat=g.lat;x.lng=g.lng;x.area=g.area;saveAll();render();})">📍 تحديث GPS</button></div></div>' +
    (myOrds.length ? myOrds.map(function (o) {
      return '<div class="card stk"><div class="btw"><strong>#' + esc(o.id) + ' • ' + esc(o.svcNm) + '</strong><span class="pill ' + (STATUS_CLS[o.st] || '') + '">' + esc(STATUS_AR[o.st] || o.st) + '</span></div>' +
        '<div class="xs mut">' + esc(o.clNm) + ' • 📍 ' + esc(o.ad) + '</div>' +
        (o.st === 'pending_accept' ? '<button class="btn btn-ok btn-sm" onclick="techAct(\'' + jsArg(o.id) + '\',\'accept\')">✅ قبول الطلب</button>' : '') +
        (o.st === 'accepted' ? '<button class="btn btn-pri btn-sm" onclick="techAct(\'' + jsArg(o.id) + '\',\'move\')">🚗 أنا في الطريق</button>' : '') +
        (o.st === 'moving' ? '<div class="row"><input id="pin_' + esc(o.id) + '" class="inp mono" maxlength="4" placeholder="كود الباب (4 أرقام)"><button class="btn btn-ok btn-sm" onclick="techAct(\'' + jsArg(o.id) + '\',\'done\')">إنهاء ✓</button></div>' : '') +
        '<div class="g2"><button class="btn btn-soft btn-sm" onclick="openOrdChat(\'' + jsArg(o.id) + '\',\'tech\')">💬 رسائل</button><a class="btn btn-ok btn-sm" href="tel:' + esc(cleanPhone(o.clPh)) + '">📞 اتصال بالعميل</a></div></div>';
    }).join('') : '<div class="card ctr xs mut">لا توجد طلبات مسندة لك حالياً.</div>') + '</div>';
}
function techAct(oid, act) {
  var o = S.orders.find(function (x) { return x.id === oid; }); if (!o) return;
  if (act === 'accept') { o.st = 'accepted'; o.moveDeadline = Date.now() + Number(S.slaCfg.moveSec || 180) * 1000; }
  else if (act === 'move') { o.st = 'moving'; }
  else if (act === 'done') {
    var v = arToEnDigits(($('pin_' + oid) && $('pin_' + oid).value) || '').replace(/\D/g, '');
    if (v !== o.pin) { toast('كود الباب غير صحيح'); return; }
    o.st = 'done';
  }
  saveAll(); syncOrderFirebase(o); render(); toast('✓ تم التحديث');
}

/* ==================== 9) لوحة الإدارة الخاصة ==================== */
function renderAdmin() {
  $('csFab').classList.add('hidden');
  if (!S.adminUnlocked) { S.onboardDone = false; S.obRole = 'admin'; renderOnboarding(); return; }
  var pendVer = S.techs.filter(function (t) { return t.verified !== 'approved'; });
  var h = '<div class="hdr"><div class="hdr-brand">' + logoSvg(34) + '<div><span>لوحة الإدارة</span><span class="sub">NAGDA OPS</span></div></div><button class="btn btn-soft btn-sm" onclick="S.adminUnlocked=false;S.onboardDone=false;render()">قفل 🔒</button></div><div class="main">' +
    '<div class="hero stk"><div class="b lg">أهلاً يا ' + esc(S.adminCfg.name || 'الإدارة') + ' 👋</div><div class="g3">' +
      '<div class="kpi"><div class="v">' + S.orders.length + '</div><div class="xs">الطلبات</div></div>' +
      '<div class="kpi"><div class="v">' + pendVer.length + '</div><div class="xs">بانتظار التوثيق</div></div>' +
      '<div class="kpi"><div class="v">' + S.securityAlerts.length + '</div><div class="xs">بلاغات طوارئ</div></div>' +
    '</div></div>' +
    '<div class="tabs">' + [['orders', '📥 الطلبات'], ['verify', '🛡️ توثيق الفنيين (' + pendVer.length + ')'], ['live', '🗺️ الخريطة الحية'], ['tickets', '🎫 التذاكر (' + S.tickets.length + ')'], ['settings', '⚙️ الإعدادات']].map(function (t) {
      return '<button class="tbtn ' + (S.adminTab === t[0] ? 'on' : '') + '" onclick="S.adminTab=\'' + t[0] + '\';render()">' + t[1] + '</button>';
    }).join('') + '</div>';

  if (S.adminTab === 'verify') {
    h += S.techs.length ? S.techs.map(function (t) {
      var d = t.docs || {};
      return '<div class="card stk"><div class="btw"><strong>' + esc(t.nm) + '</strong><span class="pill ' + (t.verified === 'approved' ? 'ok' : 'warn') + '">' + (t.verified === 'approved' ? 'معتمد ✓' : 'قيد المراجعة') + '</span></div>' +
        '<div class="xs mut">القومي: <span class="mono">' + esc(t.nid || '—') + '</span> (' + esc(t.nidGov || '') + ') • ' + esc(formatShortAddr(t)) + '</div>' +
        '<div class="g3">' + ['front', 'back', 'selfie'].map(function (k) { return d[k] ? '<div class="doc-thumb-box" onclick="previewImg(\'' + jsArg(d[k]) + '\',\'' + k + '\')"><img src="' + d[k] + '"></div>' : '<div class="doc-thumb-box xs mut">—</div>'; }).join('') + '</div>' +
        '<div class="g2"><button class="btn btn-ok btn-sm" onclick="adminVerify(\'' + jsArg(t.id) + '\',\'approved\')">✅ موافقة</button><button class="btn btn-red btn-sm" onclick="adminVerify(\'' + jsArg(t.id) + '\',\'rejected\')">رفض</button></div></div>';
    }).join('') : '<div class="card ctr xs mut">لا يوجد فنيون مسجّلون بعد.</div>';
  } else if (S.adminTab === 'live') {
    h += '<div class="card stk"><strong class="sm">🗺️ خريطة الإسكندرية الحية</strong><div id="adminLiveMap" class="map-wrap tall"></div></div>';
  } else if (S.adminTab === 'tickets') {
    h += (S.securityAlerts.length ? '<div class="card stk"><strong class="sm">🚨 بلاغات الطوارئ</strong>' + S.securityAlerts.map(function (a) { return '<div class="box-red xs">[' + esc(a.t) + '] ' + esc(a.cl) + ' — ' + esc(a.msg) + '</div>'; }).join('') + '</div>' : '') +
      (S.tickets.length ? S.tickets.map(function (tk) { return '<div class="card stk"><div class="btw"><strong>#' + esc(tk.id) + ' — ' + esc(tk.cl) + '</strong><span class="pill warn">' + esc(tk.st) + '</span></div><div class="xs">' + esc(tk.msg) + '</div><div class="xs mut">📍 ' + esc(tk.ad) + '</div></div>'; }).join('') : '<div class="card ctr xs mut">لا توجد تذاكر.</div>');
  } else if (S.adminTab === 'settings') {
    h += '<div class="card stk"><strong class="sm">🔥 Firebase Realtime Database</strong><input id="cfgFb" class="inp mono" value="' + esc(S.fbUrl) + '" placeholder="https://your-project-default-rtdb.firebaseio.com"><div class="g2"><button class="btn btn-ok btn-sm" onclick="S.fbUrl=$(\'cfgFb\').value.trim();saveAll();syncAllFirebase()">⬆️ حفظ ومزامنة</button><button class="btn btn-cyan btn-sm" onclick="S.fbUrl=$(\'cfgFb\').value.trim();saveAll();pullFromFirebase(false)">⬇️ سحب البيانات</button></div></div>' +
      '<div class="card stk"><strong class="sm">☁️ Cloudflare Worker (مؤقت الاطمئنان بالخلفية)</strong><input id="cfgWk" class="inp mono" value="' + esc(S.checkInCfg.workerUrl) + '" placeholder="https://nagda-checkin.xxx.workers.dev"><input id="cfgTk" class="inp mono" type="password" value="' + esc(S.checkInCfg.workerToken) + '" placeholder="Worker Token (اختياري)"><button class="btn btn-pri btn-sm" onclick="S.checkInCfg.workerUrl=$(\'cfgWk\').value.trim();S.checkInCfg.workerToken=$(\'cfgTk\').value.trim();saveAll();toast(\'✅ تم الحفظ\')">حفظ إعدادات Worker</button></div>';
  } else {
    h += S.orders.length ? S.orders.map(function (o) {
      return '<div class="card stk"><div class="btw"><strong>#' + esc(o.id) + ' • ' + esc(o.svcNm) + '</strong><span class="pill ' + (STATUS_CLS[o.st] || '') + '">' + esc(STATUS_AR[o.st] || o.st) + '</span></div><div class="xs mut">' + esc(o.clNm) + ' • 👷 ' + esc(o.techNm) + '<br>📍 ' + esc(o.ad) + '</div></div>';
    }).join('') : '<div class="card ctr xs mut">لا توجد طلبات بعد.</div>';
  }

  h += '</div>';
  $('view').innerHTML = h;
  if (S.adminTab === 'live') {
    setTimeout(function () {
      var mk = S.techs.map(function (t) { return { lat: t.lat, lng: t.lng, color: '#10b981', lbl: t.nm.split(' ')[0] }; });
      S.orders.filter(function (o) { return o.st !== 'done' && o.st !== 'cancelled'; }).forEach(function (o) { mk.push({ lat: o.lat, lng: o.lng, color: '#ff3d00', lbl: '#' + o.id }); });
      createMap('adminLiveMap', { lat: 31.2156, lng: 29.9553, zoom: 12, markers: mk });
    }, 40);
  }
}
function adminVerify(tid, st) {
  var t = S.techs.find(function (x) { return x.id === tid; }); if (!t) return;
  t.verified = st; saveAll(); syncAllFirebase(); render(); toast(st === 'approved' ? '✅ تم اعتماد الفني' : 'تم الرفض');
}
function onJsonFile(inp) {
  var f = inp.files && inp.files[0]; if (!f) return;
  var rd = new FileReader(); rd.onload = function () { try { Object.assign(S, JSON.parse(rd.result)); saveAll(); render(); toast('✅ تم الاسترجاع'); } catch (e) { toast('ملف غير صالح'); } };
  rd.readAsText(f); inp.value = '';
}

/* ==================== 10) التشغيل، المؤقت، وتثبيت PWA ==================== */
function render() {
  destroyAllMaps(); applyTheme();
  $('offlineBar').classList.toggle('hidden', !isOffline());
  if (!S.onboardDone || !S.role) { $('csFab').classList.add('hidden'); renderOnboarding(); return; }
  if (S.role === 'tech') renderTech();
  else if (S.role === 'admin') renderAdmin();
  else renderClient();
}

window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); _deferredPrompt = e; });
function triggerPwaInstall() {
  if (_deferredPrompt) { _deferredPrompt.prompt(); _deferredPrompt = null; return; }
  modal('<div class="stk"><div class="btw"><strong>📲 تثبيت نجدة كتطبيق على الموبايل</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="box-pri xs"><strong>على أندرويد (Chrome):</strong> اضغطي <strong>⋮</strong> بالأعلى ← <strong>تثبيت التطبيق (Add to Home screen)</strong>.<br><br><strong>على آيفون (Safari):</strong> اضغطي زر المشاركة <strong>⬆️</strong> ← <strong>إضافة إلى الشاشة الرئيسية</strong>.</div></div>');
}

setInterval(function () {
  if (!S.checkIn.active) return;
  var now = Date.now();
  if (S.checkIn.stage === 'counting') {
    var left = Math.ceil((S.checkIn.endTs - now) / 1000);
    var el = document.querySelector('[data-chk]'); if (el) el.textContent = fmtSec(left);
    if (left <= 0) { S.checkIn.stage = 'grace'; S.checkIn.graceEndTs = now + Number(S.checkInCfg.graceSec || 60) * 1000; saveAll(); render(); }
  } else if (S.checkIn.stage === 'grace') {
    var gl = Math.ceil((S.checkIn.graceEndTs - now) / 1000);
    var el2 = document.querySelector('[data-chk]'); if (el2) el2.textContent = fmtSec(gl);
    if (gl <= 0) triggerCheckInEmergency('انتهاء مؤقت الاطمئنان بدون رد');
  }
}, 1000);

loadAll();
$('splashLogo').innerHTML = logoSvg(124);
applyTheme();
render();
setTimeout(hideSplash, 900);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(function () {});
}
