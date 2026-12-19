'use strict';

/* ============================================================================
 * NAGDA (نجدة) — extras.js (النسخة الكاملة والمصحّحة 100%)
 * ============================================================================ */

(function () {

/* ==================== 1) دمج كل أماكن الإسكندرية وجامعة الإسكندرية الأهلية ==================== */
var EXTRA_ALEX_PLACES = [
  { nm: 'جامعة الإسكندرية الأهلية (أبيس)', lat: 31.2145, lng: 29.9768 },
  { nm: 'صيدلية د. سيادة رضا (أبو قير)', lat: 31.2448, lng: 29.9698 },
  { nm: 'مستشفى الجهاز الهضمي والكبد (أبو قير)', lat: 31.2452, lng: 29.9706 },
  { nm: 'سموحة الجديدة / أبيس', lat: 31.2145, lng: 29.9768 },
  { nm: 'حجر النواتية', lat: 31.2150, lng: 29.9680 },
  { nm: 'الظاهرية', lat: 31.2260, lng: 29.9620 },
  { nm: 'أرض الفلكي', lat: 31.2560, lng: 30.0080 },
  { nm: 'خالد بن الوليد', lat: 31.2640, lng: 29.9935 },
  { nm: 'طوسون', lat: 31.3040, lng: 30.0490 },
  { nm: 'رأس التين', lat: 31.2065, lng: 29.8785 },
  { nm: 'الجمرك', lat: 31.2020, lng: 29.8850 },
  { nm: 'الكيلو 21', lat: 31.0720, lng: 29.7250 },
  { nm: 'برج العرب القديمة', lat: 30.9160, lng: 29.5380 }
];
if (typeof ALEX_AREAS !== 'undefined' && Array.isArray(ALEX_AREAS)) {
  var _seenA = {};
  ALEX_AREAS.forEach(function (a) { _seenA[a.nm] = true; });
  EXTRA_ALEX_PLACES.forEach(function (p) {
    if (!_seenA[p.nm]) { ALEX_AREAS.push(p); _seenA[p.nm] = true; }
  });
}

/* ==================== 2) تهيئة الحقول الإضافية في الحالة العامة ==================== */
function ensureExtraState() {
  if (!S.lang) S.lang = 'ar';
  if (!Array.isArray(S.avoided)) S.avoided = [];
  if (!Array.isArray(S.votedRevs)) S.votedRevs = [];
  if (!Array.isArray(S.guardianLinks)) S.guardianLinks = [];
  if (!Array.isArray(S.guardianApprovals)) S.guardianApprovals = [];
  if (!Array.isArray(S.dispatchLog)) S.dispatchLog = [];
  if (!S.payCfg) S.payCfg = { cash: true, vodafone: '', instapay: '', paymob: '' };
  if (!S.supportCfg) S.supportCfg = { phone: '', sms: '', whatsapp: '', email: '' };
  if (!S.geminiCfg) S.geminiCfg = { enabled: true, apiKey: '', model: 'gemini-2.5-flash', proxyUrl: '' };
  if (!S.techSvcFilter) S.techSvcFilter = 'all';
  if (!S.techSort) S.techSort = 'dist';
  if (typeof S.techFavOnly !== 'boolean') S.techFavOnly = false;
  if (!S.orderDraft) S.orderDraft = { svcId: 'plumb', mode: 'auto', techId: '', pay: 'cash' };
  if (!S.orderDraft.pay) S.orderDraft.pay = 'cash';
}

var _origLoadAll = window.loadAll;
window.loadAll = function () {
  if (_origLoadAll) _origLoadAll();
  ensureExtraState();
};
ensureExtraState();

/* ==================== 3) اللغات الـ 8 ونظام الترجمة الشامل ==================== */
var LANGS_8 = {
  ar: { dir: 'rtl', nm: 'العربية' },
  en: { dir: 'ltr', nm: 'English' },
  fr: { dir: 'ltr', nm: 'Français' },
  de: { dir: 'ltr', nm: 'Deutsch' },
  es: { dir: 'ltr', nm: 'Español' },
  it: { dir: 'ltr', nm: 'Italiano' },
  tr: { dir: 'ltr', nm: 'Türkçe' },
  ru: { dir: 'ltr', nm: 'Русский' }
};

var I18N_ALL = {
  home:          { ar: 'الرئيسية', en: 'Home', fr: 'Accueil', de: 'Start', es: 'Inicio', it: 'Home', tr: 'Ana Sayfa', ru: 'Главная' },
  map:           { ar: 'الخريطة', en: 'Map', fr: 'Carte', de: 'Karte', es: 'Mapa', it: 'Mappa', tr: 'Harita', ru: 'Карта' },
  techs:         { ar: 'الفنيون', en: 'Techs', fr: 'Techs', de: 'Tech', es: 'Técnicos', it: 'Tecnici', tr: 'Ustalar', ru: 'Мастера' },
  orders:        { ar: 'طلباتي', en: 'Orders', fr: 'Ordres', de: 'Aufträge', es: 'Pedidos', it: 'Ordini', tr: 'Sipariş', ru: 'Заказы' },
  guard:         { ar: 'ولي الأمر', en: 'Guardian', fr: 'Tuteur', de: 'Vormund', es: 'Tutor', it: 'Tutore', tr: 'Veli', ru: 'Опекун' },
  account:       { ar: 'حسابي', en: 'Account', fr: 'Compte', de: 'Konto', es: 'Cuenta', it: 'Account', tr: 'Hesap', ru: 'Аккаунт' },
  cs:            { ar: 'مساعد نجدة AI', en: 'NAGDA AI', fr: 'NAGDA IA', de: 'NAGDA KI', es: 'NAGDA IA', it: 'NAGDA AI', tr: 'NAGDA AI', ru: 'NAGDA ИИ' },
  tagline:       { ar: 'طوارئ الإسكندرية 24/7 • GIS + GPS + Gemini AI', en: 'Alexandria 24/7 Emergency • GIS + GPS + Gemini AI', fr: 'Urgences Alexandrie 24/7 • GIS + GPS + IA', de: 'Alexandria 24/7 Notdienst • GIS + GPS + KI', es: 'Emergencias Alejandría 24/7 • GIS + GPS + IA', it: 'Emergenze Alessandria 24/7 • GIS + GPS + IA', tr: 'İskenderiye 24/7 Acil • GIS + GPS + AI', ru: 'Экстренная помощь Александрия 24/7' },
  roleClient:    { ar: 'عميل / ولي أمر (21+)', en: 'Client / Guardian (21+)', fr: 'Client / Tuteur (21+)', de: 'Kunde / Vormund (21+)', es: 'Cliente / Tutor (21+)', it: 'Cliente / Tutore (21+)', tr: 'Müşteri / Veli (21+)', ru: 'Клиент / Опекун (21+)' },
  roleClientSub: { ar: 'طلب فني طوارئ + Gemini AI + خرائط دقيقة', en: 'Emergency tech + Gemini AI + live maps', fr: 'Technicien urgence + IA + cartes', de: 'Notdienst + KI + Karten', es: 'Técnico urgencia + IA + mapas', it: 'Tecnico urgenze + IA + mappe', tr: 'Acil usta + AI + harita', ru: 'Вызов мастера + ИИ + карты' },
  roleTech:      { ar: 'فني معتمد', en: 'Verified Technician', fr: 'Technicien vérifié', de: 'Geprüfter Techniker', es: 'Técnico verificado', it: 'Tecnico verificato', tr: 'Onaylı Usta', ru: 'Мастер' },
  roleTechSub:   { ar: 'صورة البطاقة وش وضهر + سيلفي الوجه + موافقة الإدارة', en: 'ID front/back + face selfie + admin approval', fr: 'CNI recto/verso + selfie + validation', de: 'Ausweis + Selfie + Freigabe', es: 'DNI + selfie + aprobación', it: 'Documento + selfie + approvazione', tr: 'Kimlik + selfie + onay', ru: 'Документы + селфи + одобрение' },
  roleAdmin:     { ar: 'خدمة العملاء والإدارة (خاص)', en: 'Support & Admin (Private)', fr: 'Support & Admin (Privé)', de: 'Support & Admin (Privat)', es: 'Soporte y Admin (Privado)', it: 'Supporto e Admin (Privato)', tr: 'Destek ve Admin (Özel)', ru: 'Поддержка и Админ' },
  roleAdminSub:  { ar: 'لوحة عمليات مقفولة برمز PIN', en: 'PIN-locked operations console', fr: 'Console protégée par PIN', de: 'PIN-geschützte Konsole', es: 'Panel protegido con PIN', it: 'Console protetta da PIN', tr: 'PIN korumalı panel', ru: 'Панель с PIN-кодом' },
  regClient:     { ar: '👤 تسجيل عميل جديد', en: '👤 New Client Registration', fr: '👤 Inscription Client', de: '👤 Kundenregistrierung', es: '👤 Registro de Cliente', it: '👤 Registrazione Cliente', tr: '👤 Yeni Müşteri Kaydı', ru: '👤 Регистрация клиента' },
  regTech:       { ar: '👷 تسجيل فني جديد (يبدأ قيد موافقة الإدارة)', en: '👷 New Technician (Pending Admin Approval)', fr: '👷 Inscription Technicien', de: '👷 Technikerregistrierung', es: '👷 Registro de Técnico', it: '👷 Registrazione Tecnico', tr: '👷 Yeni Usta Kaydı', ru: '👷 Регистрация мастера' },
  fullNamePh:    { ar: 'الاسم الكامل الرباعي *', en: 'Full Name (4 parts) *', fr: 'Nom complet *', de: 'Vollständiger Name *', es: 'Nombre completo *', it: 'Nome completo *', tr: 'Ad Soyad *', ru: 'Полное имя *' },
  phonePh:       { ar: 'رقم الهاتف *', en: 'Phone Number *', fr: 'Téléphone *', de: 'Telefonnummer *', es: 'Teléfono *', it: 'Telefono *', tr: 'Telefon *', ru: 'Телефон *' },
  gpsBtn:        { ar: '⚡ تحديد موقعي بالـ GPS الآن', en: '⚡ Detect My GPS Now', fr: '⚡ Détecter mon GPS', de: '⚡ GPS jetzt ermitteln', es: '⚡ Detectar GPS ahora', it: '⚡ Rileva GPS ora', tr: '⚡ GPS Konumumu Bul', ru: '⚡ Определить GPS' },
  bldgTypeLbl:   { ar: 'نوع الموقع', en: 'Location Type', fr: 'Type de lieu', de: 'Gebäudetyp', es: 'Tipo de lugar', it: 'Tipo di luogo', tr: 'Konum Türü', ru: 'Тип объекта' },
  areaLbl:       { ar: 'اسم المنطقة', en: 'District / Area', fr: 'Quartier', de: 'Bezirk', es: 'Zona', it: 'Quartiere', tr: 'Bölge', ru: 'Район' },
  confirmReg:    { ar: '✅ تأكيد التسجيل', en: '✅ Confirm Registration', fr: '✅ Confirmer', de: '✅ Bestätigen', es: '✅ Confirmar', it: '✅ Conferma', tr: '✅ Kaydı Onayla', ru: '✅ Подтвердить' },
  restoreAcc:    { ar: '🔄 استعادة حساب بكود NGDA1', en: '🔄 Restore Account (NGDA1)', fr: '🔄 Restaurer NGDA1', de: '🔄 Mit NGDA1 wiederherstellen', es: '🔄 Restaurar NGDA1', it: '🔄 Ripristina NGDA1', tr: '🔄 NGDA1 ile Geri Yükle', ru: '🔄 Восстановить NGDA1' },
  installApp:    { ar: '📲 تثبيت التطبيق', en: '📲 Install App', fr: '📲 Installer', de: '📲 Installieren', es: '📲 Instalar', it: '📲 Installa', tr: '📲 Uygulamayı Yükle', ru: '📲 Установить' },
  aboutApp:      { ar: 'ℹ️ عن التطبيق', en: 'ℹ️ About App', fr: 'ℹ️ À propos', de: 'ℹ️ Über die App', es: 'ℹ️ Acerca de', it: 'ℹ️ Info app', tr: 'ℹ️ Hakkında', ru: 'ℹ️ О приложении' },
  welcome:       { ar: 'أهلاً يا', en: 'Welcome,', fr: 'Bienvenue,', de: 'Willkommen,', es: 'Hola,', it: 'Ciao,', tr: 'Hoş geldin,', ru: 'Привет,' },
  safetyBtn:     { ar: '🛡️ اطمئنان', en: '🛡️ Check-In', fr: '🛡️ Sécurité', de: '🛡️ Schutz', es: '🛡️ Alerta', it: '🛡️ Sicurezza', tr: '🛡️ Güvenlik', ru: '🛡️ Таймер' },
  editAddr:      { ar: '🏠 تعديل العنوان', en: '🏠 Edit Address', fr: '🏠 Adresse', de: '🏠 Adresse', es: '🏠 Dirección', it: '🏠 Indirizzo', tr: '🏠 Adres', ru: '🏠 Адрес' },
  reqSvcTitle:   { ar: '⚡ اطلب خدمة طوارئ الآن', en: '⚡ Request Emergency Service', fr: '⚡ Demander un service', de: '⚡ Notdienst anfordern', es: '⚡ Solicitar servicio', it: '⚡ Richiedi intervento', tr: '⚡ Acil Servis Çağır', ru: '⚡ Вызвать мастера' },
  emergTitle:    { ar: '🚨 خطوط الطوارئ الرسمية في مصر', en: '🚨 Egypt Official Emergency Hotlines', fr: '🚨 Urgences Égypte', de: '🚨 Notrufnummern Ägypten', es: '🚨 Emergencias Egipto', it: '🚨 Emergenze Egitto', tr: '🚨 Mısır Acil Hatlar', ru: '🚨 Экстренные службы Египта' },
  interMap:      { ar: '🛰️ خريطة تفاعلية', en: '🛰️ Interactive Map', fr: '🛰️ Carte interactive', de: '🛰️ Interaktive Karte', es: '🛰️ Mapa interactivo', it: '🛰️ Mappa interattiva', tr: '🛰️ Etkileşimli Harita', ru: '🛰️ Интерактивная карта' },
  googleMap:     { ar: '🗺️ خرائط جوجل', en: '🗺️ Google Maps', fr: '🗺️ Google Maps', de: '🗺️ Google Maps', es: '🗺️ Google Maps', it: '🗺️ Google Maps', tr: '🗺️ Google Haritalar', ru: '🗺️ Google Карты' },
  langTheme:     { ar: '🎨 اللغة والمظهر', en: '🎨 Language & Theme', fr: '🎨 Langue et thème', de: '🎨 Sprache & Design', es: '🎨 Idioma y tema', it: '🎨 Lingua e tema', tr: '🎨 Dil ve Tema', ru: '🎨 Язык и тема' },
  switchAcc:     { ar: '⇄ تبديل الحساب', en: '⇄ Switch Account', fr: '⇄ Changer de compte', de: '⇄ Konto wechseln', es: '⇄ Cambiar cuenta', it: '⇄ Cambia account', tr: '⇄ Hesap Değiştir', ru: '⇄ Сменить аккаунт' },
  svc_plumb:     { ar: 'سباكة طوارئ', en: 'Emergency Plumbing', fr: 'Plomberie', de: 'Klempner', es: 'Fontanería', it: 'Idraulico', tr: 'Tesisatçı', ru: 'Сантехник' },
  svc_elec:      { ar: 'كهرباء طوارئ', en: 'Emergency Electrical', fr: 'Électricité', de: 'Elektriker', es: 'Electricidad', it: 'Elettricista', tr: 'Elektrikçi', ru: 'Электрик' },
  svc_lock:      { ar: 'فتح أقفال', en: 'Locksmith', fr: 'Serrurier', de: 'Schlüsseldienst', es: 'Cerrajería', it: 'Fabbro', tr: 'Çilingir', ru: 'Вскрытие замков' },
  svc_ac:        { ar: 'تكييف وتبريد', en: 'AC & Cooling', fr: 'Climatisation', de: 'Klimaanlage', es: 'Aire Acond.', it: 'Climatizzatore', tr: 'Klima', ru: 'Кондиционер' },
  svc_road:      { ar: 'طوارئ طرق', en: 'Roadside Rescue', fr: 'Dépannage route', de: 'Pannenhilfe', es: 'Asistencia vial', it: 'Soccorso stradale', tr: 'Yol Yardım', ru: 'Помощь на дороге' }
};

function tX(k) {
  var row = I18N_ALL[k];
  if (!row) return k;
  return row[S.lang] || row.en || row.ar;
}
function svcName(s) {
  return tX('svc_' + s.id) || s.nm;
}

var _origApplyTheme = window.applyTheme;
window.applyTheme = function () {
  if (_origApplyTheme) _origApplyTheme();
  var cfg = LANGS_8[S.lang] || LANGS_8.ar;
  document.documentElement.setAttribute('dir', cfg.dir);
  document.documentElement.setAttribute('lang', S.lang || 'ar');
  var fab = $('csFabTxt'); if (fab) fab.textContent = tX('cs');
};

/* ==================== 4) اللوجو الرسمي (logo.png + بديل SVG) ==================== */
var _logoFallbackId = 0;
function logoSvgFallback(sz, bare) {
  sz = sz || 40;
  var p = 'ngl' + (++_logoFallbackId) + '_';
  var bg = bare ? '' : '<rect width="120" height="120" rx="26" fill="#070f1d" stroke="rgba(0,229,255,.32)" stroke-width="1.5"/>';
  return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" style="display:block;flex-shrink:0">' +
    '<defs>' +
      '<linearGradient id="' + p + 'c" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3cf6ff"/><stop offset="100%" stop-color="#00a8e8"/></linearGradient>' +
      '<linearGradient id="' + p + 'o" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#ff2e00"/><stop offset="50%" stop-color="#ff8f00"/><stop offset="100%" stop-color="#ffd54f"/></linearGradient>' +
      '<radialGradient id="' + p + 'g" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fffde7"/><stop offset="45%" stop-color="#ffb300"/><stop offset="100%" stop-color="#ff3d00" stop-opacity="0"/></radialGradient>' +
    '</defs>' + bg +
    '<path d="M60 11 L95 25.5 C95 60 88.5 84.5 60 107 C31.5 84.5 25 60 25 25.5 Z" fill="#07101f" stroke="url(#' + p + 'c)" stroke-width="3.8" stroke-linejoin="round"/>' +
    '<path d="M60 17 L89 29 C89 58 83.5 79 60 99.5 C36.5 79 31 58 31 29 Z" fill="#0e1a30" stroke="url(#' + p + 'o)" stroke-width="4.2" stroke-linejoin="round"/>' +
    '<circle cx="60" cy="56" r="22" fill="none" stroke="#ff5722" stroke-width="1.4" opacity=".32"/>' +
    '<circle cx="60" cy="56" r="14" fill="none" stroke="#ff8f00" stroke-width="1.4" opacity=".48"/>' +
    '<path d="M19 75 C16 59 29 36 43 40 C51 42 55 50 60 56 C65 62 71 71 81 67 C92 63 105 40 99 28" fill="none" stroke="url(#' + p + 'o)" stroke-width="9.5" stroke-linecap="round"/>' +
    '<path d="M89.5 57.5 L92.3 52.8 L91.8 50.2 L96.4 48.2 L93.2 46.8 L96.2 42" fill="none" stroke="#fff8c5" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<circle cx="60" cy="56" r="15" fill="url(#' + p + 'g)"/><circle cx="60" cy="56" r="4.2" fill="#fffde7"/></svg>';
}

window.onLogoImgErr = function (imgEl, sz, bare) {
  if (!imgEl || !imgEl.parentNode) return;
  imgEl.onerror = null;
  var tmp = document.createElement('span');
  tmp.innerHTML = logoSvgFallback(sz, bare);
  imgEl.parentNode.replaceChild(tmp.firstChild, imgEl);
};

window.logoSvg = function (sz, bare) {
  sz = sz || 40;
  var rad = bare ? Math.round(sz * 0.18) : Math.round(sz * 0.24);
  var brd = bare ? 'box-shadow:0 12px 32px rgba(0,0,0,.55)' : 'border:1px solid rgba(0,229,255,.42)';
  return '<img src="./logo.png" alt="نجدة NAGDA" width="' + sz + '" height="' + sz + '" style="object-fit:cover;border-radius:' + rad + 'px;' + brd + ';display:block;flex-shrink:0" onerror="onLogoImgErr(this,' + sz + ',' + (bare ? 'true' : 'false') + ')">';
};

/* ==================== 5) حقول كاميرا التوثيق للفني ==================== */
function ensureCameraInputs() {
  if (!$('idCamFile')) {
    var i1 = document.createElement('input');
    i1.id = 'idCamFile'; i1.type = 'file'; i1.accept = 'image/*';
    i1.setAttribute('capture', 'environment'); i1.className = 'hidden';
    i1.onchange = function () { handleTechPhotoInput(this); };
    document.body.appendChild(i1);
  }
  if (!$('selfieCamFile')) {
    var i2 = document.createElement('input');
    i2.id = 'selfieCamFile'; i2.type = 'file'; i2.accept = 'image/*';
    i2.setAttribute('capture', 'user'); i2.className = 'hidden';
    i2.onchange = function () { handleTechPhotoInput(this); };
    document.body.appendChild(i2);
  }
}
ensureCameraInputs();

window.pickTechPhoto = function (kind, techId) {
  ensureCameraInputs();
  _docTarget = kind;
  _docTechId = techId || '';
  if (kind === 'selfie') $('selfieCamFile').click();
  else $('idCamFile').click();
};

function handleTechPhotoInput(inp) {
  var f = inp.files && inp.files[0];
  if (!f || !_docTarget) return;
  compressImgFile(f, 720, 0.72, function (dataUrl) {
    if (!dataUrl) { toast('تعذر قراءة الصورة'); return; }
    if (_docTechId) {
      var t = S.techs.find(function (x) { return x.id === _docTechId; });
      if (t) {
        t.docs = t.docs || {};
        t.docs[_docTarget] = dataUrl;
        saveAll(); render();
      }
      _docTechId = '';
    } else {
      _obDocBuf[_docTarget] = dataUrl;
      refreshObDocPreview();
    }
    toast('✅ تم التقاط الصورة بنجاح');
  });
  inp.value = '';
}

function refreshObDocPreview() {
  ['front', 'back', 'selfie'].forEach(function (k) {
    var st = $('docSt_' + k); if (st) st.textContent = _obDocBuf[k] ? '✓' : 'مطلوب';
    var pv = $('docPv_' + k);
    if (pv) pv.innerHTML = _obDocBuf[k]
      ? '<img src="' + _obDocBuf[k] + '" style="width:100%;height:64px;object-fit:cover;border-radius:8px;border:1px solid var(--ok)">'
      : '<div class="xs mut" style="padding:14px 4px">—</div>';
  });
}

/* ==================== 6) سجل العمليات ومحرك الـ SLA ==================== */
function addLog(msg, o) {
  ensureExtraState();
  S.dispatchLog.unshift({ id: uid('lg'), msg: msg, oid: o ? o.id : '', t: tm() });
  if (S.dispatchLog.length > 100) S.dispatchLog.length = 100;
}

window.activeTechsForOrder = function (svcId, excludeIds) {
  excludeIds = excludeIds || [];
  return S.techs.filter(function (t) {
    return t.verified === 'approved' && t.available !== false && !t.autoSuspended &&
      t.svc === svcId && excludeIds.indexOf(t.id) === -1 && S.avoided.indexOf(t.id) === -1;
  });
};

window.findBestTech = function (svcId, lat, lng, excludeIds) {
  var cands = activeTechsForOrder(svcId, excludeIds);
  if (!cands.length) return null;
  cands.sort(function (a, b) {
    return haversineKm(lat, lng, a.lat || 31.2156, a.lng || 29.9553) -
           haversineKm(lat, lng, b.lat || 31.2156, b.lng || 29.9553);
  });
  return cands[0];
};

function reassignOrder(o, reason, suspendPrev) {
  var prevId = o.techId;
  if (suspendPrev && prevId) {
    var pt = S.techs.find(function (t) { return t.id === prevId; });
    if (pt) {
      pt.autoSuspended = true;
      pt.suspendReason = reason;
      addLog('⛔ إيقاف تلقائي للفني ' + pt.nm + ' (' + reason + ')', o);
    }
  }
  o.triedTechs = o.triedTechs || [];
  if (prevId && o.triedTechs.indexOf(prevId) < 0) o.triedTechs.push(prevId);
  var next = findBestTech(o.svcId, o.lat, o.lng, o.triedTechs);
  var now = Date.now();
  if (next) {
    o.techId = next.id; o.techNm = next.nm; o.techPh = next.ph;
    o.techLat = next.lat || o.lat; o.techLng = next.lng || o.lng;
    o.st = 'pending_accept';
    o.acceptDeadline = now + Number(S.slaCfg.acceptSec || 300) * 1000;
    o.moveDeadline = 0;
    o.triedTechs.push(next.id);
    o.messages.push({ id: uid('m'), from: 'sys', name: 'نجدة', tx: '🔄 تم التحويل التلقائي إلى ' + next.nm + ' (' + reason + ')', t: tm() });
    addLog('🔄 تحويل #' + o.id + ' إلى ' + next.nm, o);
  } else {
    o.techId = ''; o.techNm = 'بانتظار تعيين فني'; o.techPh = '';
    o.st = 'unassigned'; o.acceptDeadline = 0; o.moveDeadline = 0;
    o.messages.push({ id: uid('m'), from: 'sys', name: 'نجدة', tx: '⚠️ ' + reason + ' — لا يوجد فني بديل متاح حالياً', t: tm() });
    addLog('⚠️ لا يوجد بديل للطلب #' + o.id, o);
  }
  saveAll(); syncOrderFirebase(o);
}

setInterval(function () {
  if (!S.orders || !S.orders.length) return;
  var now = Date.now(), needRender = false;
  S.orders.forEach(function (o) {
    if (o.st === 'pending_accept' && o.acceptDeadline) {
      var left = Math.max(0, Math.ceil((o.acceptDeadline - now) / 1000));
      var el = document.querySelector('[data-acc-id="' + o.id + '"]');
      if (el) el.textContent = fmtSec(left);
      if (left <= 0) { reassignOrder(o, 'انتهاء مهلة القبول', false); needRender = true; }
    } else if (o.st === 'accepted' && o.moveDeadline) {
      var left2 = Math.max(0, Math.ceil((o.moveDeadline - now) / 1000));
      var el2 = document.querySelector('[data-mv-id="' + o.id + '"]');
      if (el2) el2.textContent = fmtSec(left2);
      if (left2 <= 0) { reassignOrder(o, 'انتهاء مهلة التحرك', true); needRender = true; }
    }
  });
  if (needRender && $('modalBg').classList.contains('hidden')) render();
}, 1000);

/* ==================== 7) منظومة ولي الأمر الموثّق (21+) ==================== */
function needsGuardian(acc) { return !!(acc && (acc.ageGroup === 'minor_u18' || acc.ageGroup === 'youth_18_20')); }
function myVerifiedLinks(accId) {
  var id = accId || (S.customer && S.customer.id);
  if (!id) return [];
  return S.guardianLinks.filter(function (l) { return l.childId === id && l.st === 'verified_linked'; });
}
window.openGuardianSetupModal = function () {
  var c = S.customer; if (!c) return;
  if (!needsGuardian(c)) { toast('حسابك بالغ 21+ ولا يحتاج ولي أمر'); return; }
  var cur = S.guardianLinks.filter(function (l) { return l.childId === c.id; });
  modal('<div class="stk"><div class="btw"><strong>👨‍👩‍👧 ربط ولي الأمر (21+)</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="box-pri xs">اربطي رقم هاتف ولي أمر مسجّل في التطبيق (عمره 21+ سنة) لإصدار كود التوثيق وسقف الإنفاق.</div>' +
    cur.map(function (l) {
      return '<div class="card stk"><div class="btw"><strong class="sm">' + esc(l.guardianNm) + '</strong><span class="pill ' + (l.st === 'verified_linked' ? 'ok' : 'warn') + '">' + (l.st === 'verified_linked' ? 'مرتبط ✓' : (l.st === 'await_code' ? 'بانتظار إدخال الكود' : 'بانتظار موافقة ولي الأمر')) + '</span></div>' +
        '<div class="xs mut"><span class="mono">' + esc(l.guardianPh) + '</span> • سقف الإنفاق: ' + Number(l.capEgp || 1000) + ' ج.م</div>' +
        (l.st === 'await_code' ? '<div class="row"><input id="pc_' + esc(l.id) + '" class="inp mono" inputmode="numeric" placeholder="أدخلي الكود من ولي الأمر"><button class="btn btn-ok btn-sm" onclick="verifyGuardianPairCode(\'' + jsArg(l.id) + '\')">تأكيد</button></div>' : '') +
        '<button class="btn btn-red btn-sm" onclick="unlinkGuardian(\'' + jsArg(l.id) + '\')">فك الربط</button></div>';
    }).join('') +
    (cur.length < 2 ? '<div class="sep"></div><label class="lbl">رقم هاتف ولي الأمر (21+)</label><input id="gPhInp" class="inp mono" inputmode="tel" placeholder="01xxxxxxxxx"><button class="btn btn-pri" onclick="sendGuardianRequest()">إرسال طلب الربط</button>' : '') +
  '</div>');
};
window.sendGuardianRequest = function () {
  var c = S.customer; if (!c) return;
  var ph = normPhoneKey(($('gPhInp') && $('gPhInp').value) || '');
  if (ph.length < 10) { toast('أدخلي رقم هاتف صحيح'); return; }
  if (ph === normPhoneKey(c.ph)) { toast('⛔ لا يمكن ربط رقمك الشخصي كولي أمر'); return; }
  var gAcc = S.accounts.find(function (a) { return normPhoneKey(a.ph) === ph; });
  if (!gAcc) { toast('⛔ يجب أن يسجّل ولي الأمر حساباً أولاً بهذا الرقم'); return; }
  if (gAcc.ageGroup !== 'adult_21') { toast('⛔ يشترط أن يكون عمر ولي الأمر 21 سنة فأكثر'); return; }
  S.guardianLinks.unshift({
    id: uid('gl'), childId: c.id, childNm: c.nm, childPh: c.ph,
    guardianId: gAcc.id, guardianNm: gAcc.nm, guardianPh: gAcc.ph,
    st: 'pending_guardian', capEgp: 1000, pairCode: '', matchNum: '', fails: 0, lockUntil: 0, t: tm()
  });
  saveAll(); toast('✅ تم إرسال طلب الربط إلى ' + gAcc.nm); openGuardianSetupModal();
};
function ensureGuardianPin(acc, cb) {
  if (acc.guardianPinHash) {
    modal('<div class="stk"><div class="btw"><strong>🔐 رمز PIN ولي الأمر (4 أرقام)</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div><input id="gpChk" class="inp mono ctr" type="password" inputmode="numeric" maxlength="4" placeholder="••••"><button class="btn btn-pri" id="gpOkBtn">تأكيد</button></div>');
    $('gpOkBtn').onclick = function () {
      if (hashStr(arToEnDigits($('gpChk').value).replace(/\D/g, '')) !== acc.guardianPinHash) { toast('رمز PIN غير صحيح'); return; }
      closeModal(); cb();
    };
  } else {
    modal('<div class="stk"><div class="btw"><strong>🔐 إنشاء رمز PIN لولي الأمر (4 أرقام)</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div><input id="gpNew" class="inp mono ctr" type="password" inputmode="numeric" maxlength="4" placeholder="••••"><button class="btn btn-ok" id="gpSvBtn">حفظ</button></div>');
    $('gpSvBtn').onclick = function () {
      var v = arToEnDigits($('gpNew').value).replace(/\D/g, '');
      if (v.length !== 4) { toast('الرمز يجب أن يكون 4 أرقام'); return; }
      acc.guardianPinHash = hashStr(v); saveAll(); closeModal(); cb();
    };
  }
}
window.approveGuardianPairing = function (lid) {
  var l = S.guardianLinks.find(function (x) { return x.id === lid; }); if (!l || !S.customer) return;
  ensureGuardianPin(S.customer, function () {
    l.pairCode = String(Math.floor(100000 + Math.random() * 900000));
    l.matchNum = String(Math.floor(10 + Math.random() * 89));
    l.st = 'await_code'; saveAll(); render();
    modal('<div class="stk ctr"><strong>✅ كود الربط لـ ' + esc(l.childNm) + '</strong><div class="code-box w100">' + l.pairCode + '</div><div class="xs">رقمي المطابقة: <strong class="mono">' + l.matchNum + '</strong></div><button class="btn btn-pri w100" onclick="closeModal()">تمام</button></div>');
  });
};
window.verifyGuardianPairCode = function (lid) {
  var l = S.guardianLinks.find(function (x) { return x.id === lid; }); if (!l) return;
  if (l.lockUntil && Date.now() < l.lockUntil) { toast('🔒 مقفول 5 دقائق بسبب المحاولات الخاطئة'); return; }
  var v = arToEnDigits(($('pc_' + lid) && $('pc_' + lid).value) || '').replace(/\D/g, '');
  if (v === l.pairCode || v === l.matchNum) {
    l.st = 'verified_linked'; l.fails = 0; l.pairCode = ''; l.matchNum = '';
    saveAll(); toast('✅ تم الربط بنجاح'); openGuardianSetupModal(); render();
  } else {
    l.fails = (l.fails || 0) + 1;
    if (l.fails >= 3) {
      l.lockUntil = Date.now() + 5 * 60000;
      S.securityAlerts.unshift({ id: uid('al'), cl: l.childNm, ph: l.childPh, msg: '3 محاولات خاطئة لكود ربط ولي الأمر', t: tm() });
      toast('⛔ تم القفل 5 دقائق وإرسال تنبيه للإدارة');
    } else toast('كود غير صحيح (متبقي ' + (3 - l.fails) + ')');
    saveAll();
  }
};
window.unlinkGuardian = function (lid) { S.guardianLinks = S.guardianLinks.filter(function (x) { return x.id !== lid; }); saveAll(); openGuardianSetupModal(); render(); };
window.updateGuardianCap = function (lid) {
  var l = S.guardianLinks.find(function (x) { return x.id === lid; }); if (!l) return;
  l.capEgp = Math.max(100, Math.min(50000, Number(($('cap_' + lid) && $('cap_' + lid).value) || 1000)));
  saveAll(); toast('✅ تم حفظ سقف الإنفاق: ' + l.capEgp + ' ج.م');
};
function dispatchAfterGuardianApproval(o) {
  var chosen = o.techId ? S.techs.find(function (t) { return t.id === o.techId; }) : findBestTech(o.svcId, o.lat, o.lng, []);
  if (chosen) {
    o.techId = chosen.id; o.techNm = chosen.nm; o.techPh = chosen.ph;
    o.techLat = chosen.lat; o.techLng = chosen.lng;
    o.st = 'pending_accept'; o.acceptDeadline = Date.now() + Number(S.slaCfg.acceptSec || 300) * 1000;
    o.triedTechs = [chosen.id];
  } else o.st = 'unassigned';
  o.messages.push({ id: uid('m'), from: 'sys', name: 'نجدة', tx: '✅ تمت موافقة ولي الأمر — ' + (STATUS_AR[o.st] || o.st), t: tm() });
  addLog('✅ موافقة ولي الأمر على #' + o.id, o);
  if (S.checkInCfg.autoOnOrder) startCheckInTimer(S.checkInCfg.defaultMin || 15, o.id);
  saveAll(); syncOrderFirebase(o);
}
window.approveOrderInline = function (oid) {
  var o = S.orders.find(function (x) { return x.id === oid; }); if (!o) return;
  if (o.guardianLockUntil && Date.now() < o.guardianLockUntil) { toast('🔒 مقفول 5 دقائق'); return; }
  var v = arToEnDigits(($('gaCode_' + oid) && $('gaCode_' + oid).value) || '').replace(/\D/g, '');
  if (v === o.guardianCode) {
    var ga = S.guardianApprovals.find(function (x) { return x.orderId === oid; }); if (ga) ga.st = 'approved';
    dispatchAfterGuardianApproval(o); render(); toast('✅ تمت موافقة ولي الأمر!');
  } else {
    o.guardianFails = (o.guardianFails || 0) + 1;
    if (o.guardianFails >= 3) {
      o.guardianLockUntil = Date.now() + 5 * 60000;
      S.securityAlerts.unshift({ id: uid('al'), cl: o.clNm, ph: o.clPh, msg: '3 محاولات خاطئة لكود موافقة الطلب #' + o.id, t: tm() });
      toast('⛔ تم قفل المحاولات 5 دقائق');
    } else toast('كود غير صحيح (متبقي ' + (3 - o.guardianFails) + ')');
    saveAll();
  }
};
window.approveOrderByGuardianTap = function (gaId, picked) {
  var ga = S.guardianApprovals.find(function (x) { return x.id === gaId; }); if (!ga || !S.customer) return;
  if (picked !== ga.matchNum) { toast('⛔ الرقم غير مطابق لما يظهر على شاشة الابن!'); return; }
  ensureGuardianPin(S.customer, function () {
    var o = S.orders.find(function (x) { return x.id === ga.orderId; });
    if (o) dispatchAfterGuardianApproval(o);
    ga.st = 'approved'; saveAll(); render(); toast('✅ تمت الموافقة على الطلب #' + ga.orderId);
  });
};
window.rejectOrderByGuardian = function (gaId) {
  var ga = S.guardianApprovals.find(function (x) { return x.id === gaId; }); if (!ga) return;
  var o = S.orders.find(function (x) { return x.id === ga.orderId; });
  if (o) { o.st = 'cancelled'; addLog('رفض ولي الأمر الطلب #' + o.id, o); }
  ga.st = 'rejected'; saveAll(); render(); toast('تم رفض الطلب');
};

/* ==================== 8) التقييمات التفصيلية + المفضلة + التجنب ==================== */
window.techRatingFull = function (tid) {
  var rs = S.reviews.filter(function (r) { return r.techId === tid; });
  if (!rs.length) return { avg: 0, cnt: 0, punc: 0, qual: 0, price: 0, mann: 0 };
  var s = 0, pu = 0, qu = 0, pr = 0, ma = 0;
  rs.forEach(function (r) { s += r.stars; pu += (r.punc || r.stars); qu += (r.qual || r.stars); pr += (r.price || r.stars); ma += (r.mann || r.stars); });
  var n = rs.length;
  return { avg: +(s / n).toFixed(1), cnt: n, punc: +(pu / n).toFixed(1), qual: +(qu / n).toFixed(1), price: +(pr / n).toFixed(1), mann: +(ma / n).toFixed(1) };
};
window.toggleFav = function (tid) {
  var i = S.favs.indexOf(tid);
  if (i >= 0) S.favs.splice(i, 1);
  else { S.favs.push(tid); var ai = S.avoided.indexOf(tid); if (ai >= 0) S.avoided.splice(ai, 1); }
  saveAll(); render();
};
window.toggleAvoid = function (tid) {
  var i = S.avoided.indexOf(tid);
  if (i >= 0) S.avoided.splice(i, 1);
  else { S.avoided.push(tid); var fi = S.favs.indexOf(tid); if (fi >= 0) S.favs.splice(fi, 1); }
  saveAll(); render();
};
window.openTechReviewsModal = function (tid) {
  var t = S.techs.find(function (x) { return x.id === tid; }); if (!t) return;
  var rt = techRatingFull(tid), rs = S.reviews.filter(function (r) { return r.techId === tid; });
  var crit = [['الالتزام بالموعد', rt.punc], ['جودة العمل', rt.qual], ['وضوح السعر', rt.price], ['حسن التعامل', rt.mann]];
  modal('<div class="stk"><div class="btw"><strong>⭐ آراء العملاء — ' + esc(t.nm) + '</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    (rt.cnt ? '<div class="card stk"><div class="btw"><div class="xl" style="color:#ffb300">★ ' + rt.avg + '</div><div class="xs mut">' + rt.cnt + ' تقييم</div></div>' +
      crit.map(function (c) { return '<div class="row xs"><span style="width:98px">' + c[0] + '</span><div style="flex:1;height:8px;border-radius:99px;background:var(--soft);overflow:hidden"><div style="height:100%;background:var(--grad);width:' + Math.round((c[1] / 5) * 100) + '%"></div></div><strong class="mono">' + c[1] + '</strong></div>'; }).join('') + '</div>' +
      '<div class="stk" style="max-height:36vh;overflow-y:auto">' + rs.map(function (r) {
        return '<div class="card stk" style="padding:9px"><div class="btw"><strong class="xs">' + esc(r.clNm) + '</strong><span class="xs" style="color:#ffb300">' + '★'.repeat(r.stars) + '</span></div>' + (r.tx ? '<div class="xs">' + esc(r.tx) + '</div>' : '') + (r.reply ? '<div class="box-pri xs">رد الفني: ' + esc(r.reply) + '</div>' : '') + '<div class="btw xs mut"><span>' + esc(r.t || '') + '</span><button class="btn btn-soft btn-sm" onclick="voteReviewHelpful(\'' + jsArg(r.id) + '\',\'' + jsArg(tid) + '\')">👍 مفيد (' + (r.helpful || 0) + ')</button></div></div>';
      }).join('') + '</div>' : '<div class="box-pri xs ctr">لا توجد تقييمات لهذا الفني بعد.</div>') +
    '<button class="btn btn-pri w100" onclick="openReviewModal(\'' + jsArg(tid) + '\')">⭐ أضف تقييمك</button></div>');
};
window.voteReviewHelpful = function (rid, tid) {
  if (S.votedRevs.indexOf(rid) >= 0) { toast('تم التصويت مسبقاً ✓'); return; }
  var r = S.reviews.find(function (x) { return x.id === rid; }); if (!r) return;
  r.helpful = (r.helpful || 0) + 1; S.votedRevs.push(rid); saveAll(); openTechReviewsModal(tid);
};
window.openReviewModal = function (tid) {
  var t = S.techs.find(function (x) { return x.id === tid; }); if (!t) return;
  modal('<div class="stk"><div class="btw"><strong>⭐ تقييم ' + esc(t.nm) + '</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<select id="rvS" class="inp"><option value="5">⭐⭐⭐⭐⭐ 5 ممتاز</option><option value="4">⭐⭐⭐⭐ 4 جيد جداً</option><option value="3">⭐⭐⭐ 3 متوسط</option><option value="2">⭐⭐ 2 ضعيف</option><option value="1">⭐ 1 سيئ</option></select>' +
    '<div class="g2"><label class="xs">الالتزام بالموعد<input id="rvP" class="inp" type="number" min="1" max="5" value="5"></label><label class="xs">جودة العمل<input id="rvQ" class="inp" type="number" min="1" max="5" value="5"></label><label class="xs">وضوح السعر<input id="rvPr" class="inp" type="number" min="1" max="5" value="5"></label><label class="xs">حسن التعامل<input id="rvM" class="inp" type="number" min="1" max="5" value="5"></label></div>' +
    '<textarea id="rvTx" class="inp" placeholder="اكتبي رأيك باختصار..."></textarea>' +
    '<button class="btn btn-ok" onclick="submitReview(\'' + jsArg(tid) + '\')">حفظ التقييم</button></div>');
};
window.submitReview = function (tid) {
  var c = S.customer;
  S.reviews.unshift({
    id: uid('rv'), techId: tid, clNm: c ? c.nm : 'عميل نجدة',
    stars: Math.max(1, Math.min(5, Number($('rvS').value || 5))),
    punc: Math.max(1, Math.min(5, Number($('rvP').value || 5))),
    qual: Math.max(1, Math.min(5, Number($('rvQ').value || 5))),
    price: Math.max(1, Math.min(5, Number($('rvPr').value || 5))),
    mann: Math.max(1, Math.min(5, Number($('rvM').value || 5))),
    tx: ($('rvTx').value || '').trim(), helpful: 0, reply: '', t: tm()
  });
  saveAll(); closeModal(); render(); toast('✅ شكراً لتقييمك!');
};

/* ==================== 9) تكامل Gemini AI الحقيقي داخل شات العميل ==================== */
function geminiSystemPrompt() {
  var act = S.orders.find(function (o) { return S.customer && o.clId === S.customer.id && o.st !== 'done' && o.st !== 'cancelled'; });
  return 'أنت "مساعد نجدة الذكي (NAGDA AI)" داخل تطبيق نجدة لطوارئ المنازل والطرق بالإسكندرية 24/7. ' +
    'لغة المستخدم الحالية: ' + (S.lang || 'ar') + '. رد دائماً بنفس لغة المستخدم وبأسلوب عملي مختصر وودود. ' +
    'الخدمات المتاحة في التطبيق: سباكة طوارئ (plumb)، كهرباء طوارئ (elec)، فتح أقفال (lock)، تكييف وتبريد (ac)، طوارئ طرق (road). ' +
    'أرقام الطوارئ الرسمية في مصر: الشرطة 122، الإسعاف 123، المطافئ 180، الكهرباء 121، طوارئ الغاز 129، المياه 125. ' +
    'موقع العميل المسجّل حالياً: ' + formatShortAddr(S.gps) + '. ' +
    (act ? ('العميل لديه طلب نشط #' + act.id + ' (' + act.svcNm + ') حالته: ' + (STATUS_AR[act.st] || act.st) + '. ') : 'لا يوجد طلب نشط حالياً. ') +
    'عند وجود خطر فوري (تسريب غاز، حريق، صعق كهربائي) اعطِ خطوات سلامة فورية واضحة ورقم الطوارئ أولاً. ' +
    'وعند إرفاق صورة عطل، شخص العطل باختصار واقترح نوع الفني المناسب من خدمات نجدة وخطوات أمان أولية لحين وصول الفني.';
}
function callGeminiApi(userText, imgDataUrl, th, cb) {
  var cfg = S.geminiCfg || {};
  if (!cfg.enabled || isOffline() || (!cfg.apiKey && !cfg.proxyUrl)) { cb(null); return; }
  var parts = [{ text: userText || 'شخّص العطل الظاهر في هذه الصورة واقترح الخدمة المناسبة من نجدة وخطوات الأمان.' }];
  if (imgDataUrl && imgDataUrl.indexOf('base64,') > 0) {
    var mime = (imgDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/) || [null, 'image/jpeg'])[1];
    parts.push({ inlineData: { mimeType: mime, data: imgDataUrl.split('base64,')[1] } });
  }
  var history = (th.msgs || []).slice(-6, -1).map(function (m) {
    return { role: m.from === 'me' ? 'user' : 'model', parts: [{ text: String(m.tx || '') }] };
  }).filter(function (h) { return h.parts[0].text.trim(); });
  history.push({ role: 'user', parts: parts });

  var model = cfg.model || 'gemini-2.5-flash';
  var url = cfg.proxyUrl
    ? cfg.proxyUrl.trim()
    : ('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(cfg.apiKey.trim()));

  var body = {
    systemInstruction: { parts: [{ text: geminiSystemPrompt() }] },
    contents: history,
    generationConfig: { temperature: 0.4, maxOutputTokens: 450 }
  };
  fetchWithTimeout(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 16000)
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      var txt = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts &&
                j.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join('').trim();
      cb(txt || null);
    })
    .catch(function () { cb(null); });
}
function inferActionsFromText(txt) {
  var q = String(txt || '').toLowerCase(), acts = [];
  if (/129|غاز|gas/.test(q)) acts.push({ lbl: '🔥 طوارئ الغاز 129', tel: '129', cls: 'btn-red' });
  if (/180|حريق|نار|fire/.test(q)) acts.push({ lbl: '🚒 المطافئ 180', tel: '180', cls: 'btn-red' });
  if (/سباك|تسريب|صرف|ماسور|plumb/.test(q)) acts.push({ lbl: '🚰 اطلب سباك', ord: 'plumb', cls: 'btn-pri' });
  if (/كهرب|قاطع|فيش|ماس|elec/.test(q)) acts.push({ lbl: '⚡ اطلب كهربائي', ord: 'elec', cls: 'btn-warn' });
  if (/تكييف|فريون|تبريد|\bac\b/.test(q)) acts.push({ lbl: '❄️ اطلب فني تكييف', ord: 'ac', cls: 'btn-cyan' });
  if (/قفل|كالون|مفتاح|lock/.test(q)) acts.push({ lbl: '🔑 اطلب فتح أقفال', ord: 'lock', cls: 'btn-soft' });
  if (/ونش|بطاريه|كاوتش|طرق|road/.test(q)) acts.push({ lbl: '🚗 طوارئ طرق', ord: 'road', cls: 'btn-soft' });
  return acts.slice(0, 3);
}
window.testGeminiConnection = function () {
  if ($('gemKey')) S.geminiCfg.apiKey = $('gemKey').value.trim();
  if ($('gemMod')) S.geminiCfg.model = $('gemMod').value.trim() || 'gemini-2.5-flash';
  if ($('gemPrx')) S.geminiCfg.proxyUrl = $('gemPrx').value.trim();
  if ($('gemEn')) S.geminiCfg.enabled = !!$('gemEn').checked;
  saveAll();
  if (!S.geminiCfg.apiKey && !S.geminiCfg.proxyUrl) { toast('أدخلي Gemini API Key أو رابط Proxy أولاً'); return; }
  toast('جاري اختبار Gemini AI...');
  callGeminiApi('قل: اتصال نجدة بـ Gemini AI يعمل بنجاح.', null, { msgs: [] }, function (rep) {
    toast(rep ? ('✅ ' + rep.slice(0, 70)) : '⚠️ فشل الاتصال — راجعي المفتاح أو صلاحيات الدومين');
  });
};

window.renderCsDrawer = function () {
  var th = ensureCsThread();
  var aiReady = !!(S.geminiCfg.enabled && (S.geminiCfg.apiKey || S.geminiCfg.proxyUrl) && !isOffline());
  var chips = ['حدد موقعي GPS', 'أقرب فني', 'تسريب غاز 🚨', 'متابعة طلبي', 'مؤقت الاطمئنان', 'تحويل لموظف دعم'];
  $('csDrawer').innerHTML =
    '<div class="hdr" style="position:static"><div><div class="b sm">✨ ' + esc(tX('cs')) + ' (Gemini AI)</div><div class="xs" style="color:' + (aiReady ? 'var(--ok)' : 'var(--cyan-ink)') + '">' + (aiReady ? '● Gemini AI متصل — يقرأ النص والصور 📷' : '● وضع ذكي محلي (أضيفي مفتاح Gemini من الإدارة)') + '</div></div><div class="row"><button class="btn btn-soft btn-sm" onclick="S.csThreads.unshift({id:uid(\'cs\'),agent:\'Gemini AI\',msgs:[{id:uid(\'m\'),from:\'agent\',tx:\'أهلاً بيك! ابعتي سؤالك أو صوّري العطل 📷 وسأشخّصه فوراً.\',t:tm()}]});S.csActiveThreadId=S.csThreads[0].id;saveAll();renderCsDrawer()">+ جديد</button><button class="btn btn-soft btn-sm" onclick="closeCsDrawer()">✕</button></div></div>' +
    '<div id="csMsgs" class="cs-msgs">' + th.msgs.map(function (m) {
      var acts = (m.actions && m.actions.length) ? '<div class="row wrap" style="margin-top:6px;gap:5px">' + m.actions.map(function (a) {
        if (a.tel) return '<a class="btn ' + esc(a.cls || 'btn-red') + ' btn-sm" href="tel:' + esc(a.tel) + '">' + esc(a.lbl) + '</a>';
        if (a.ord) return '<button class="btn ' + esc(a.cls || 'btn-pri') + ' btn-sm" onclick="closeCsDrawer();openOrderModal(\'' + jsArg(a.ord) + '\')">' + esc(a.lbl) + '</button>';
        if (a.chk) return '<button class="btn btn-cyan btn-sm" onclick="closeCsDrawer();openCheckInModal()">' + esc(a.lbl) + '</button>';
        return '';
      }).join('') + '</div>' : '';
      return '<div class="msg ' + (m.from === 'me' ? 'me' : 'them') + '">' +
        (m.img ? '<img src="' + esc(m.img) + '" style="max-width:100%;max-height:170px;border-radius:10px;display:block;margin-bottom:5px">' : '') +
        esc(m.tx) + acts + '<div class="xs" style="opacity:.65;margin-top:3px">' + esc(m.t || '') + '</div></div>';
    }).join('') + '</div>' +
    '<div class="area-strip" style="padding:6px 10px;border-top:1px solid var(--bd);background:var(--card)">' + chips.map(function (c) { return '<button class="chip" onclick="$(\'csInp\').value=\'' + jsArg(c) + '\';sendCsMsg()">' + esc(c) + '</button>'; }).join('') + '</div>' +
    '<div class="row" style="padding:8px 10px calc(8px + env(safe-area-inset-bottom));border-top:1px solid var(--bd);background:var(--nav);gap:6px">' +
      '<button class="btn btn-soft btn-sm" onclick="$(\'csImgInp\').click()" title="تصوير العطل للتحليل بـ Gemini">📷</button>' +
      '<button id="csMicBtn" class="btn btn-soft btn-sm" onclick="toggleCsVoice()" title="تحدث بالصوت">🎤</button>' +
      '<input id="csImgInp" type="file" accept="image/*" class="hidden" onchange="onCsImgSelected(this)">' +
      '<input id="csInp" class="inp" placeholder="اسألي Gemini AI أو صوّري العطل 📷..." onkeydown="if(event.key===\'Enter\')sendCsMsg()">' +
      '<button class="btn btn-pri btn-sm" onclick="sendCsMsg()">إرسال</button>' +
    '</div>';
  var bx = $('csMsgs'); if (bx) bx.scrollTop = bx.scrollHeight;
};

window.onCsImgSelected = function (inp) {
  var f = inp.files && inp.files[0]; if (!f) return;
  compressImgFile(f, 720, 0.72, function (dataUrl) {
    if (!dataUrl) { toast('تعذر قراءة الصورة'); return; }
    var th = ensureCsThread();
    th.msgs.push({ id: uid('m'), from: 'me', tx: '📷 صورة العطل للتحليل', img: dataUrl, t: tm() });
    th.msgs.push({ id: 'typing_ai', from: 'agent', tx: '⏳ جاري تحليل صورة العطل بـ Gemini AI...', t: tm() });
    saveAll(); renderCsDrawer();
    callGeminiApi('شخّص العطل الموجود في هذه الصورة، واذكر خطوات أمان سريعة وأي خدمة من نجدة نحتاجها.', dataUrl, th, function (rep) {
      th.msgs = th.msgs.filter(function (m) { return m.id !== 'typing_ai'; });
      if (rep) {
        th.msgs.push({ id: uid('m'), from: 'agent', tx: '✨ Gemini AI:\n' + rep, actions: inferActionsFromText(rep), t: tm() });
      } else {
        th.msgs.push({
          id: uid('m'), from: 'agent', tx: 'تم استلام صورة العطل ✓. اختاري نوع الخدمة الأقرب لمشكلتك لطلب أقرب فني:',
          actions: [{ lbl: '🚰 سباكة', ord: 'plumb', cls: 'btn-cyan' }, { lbl: '⚡ كهرباء', ord: 'elec', cls: 'btn-warn' }, { lbl: '❄️ تكييف', ord: 'ac', cls: 'btn-soft' }],
          t: tm()
        });
      }
      saveAll(); renderCsDrawer();
    });
  });
  inp.value = '';
};

window.sendCsMsg = function () {
  var inp = $('csInp'); if (!inp) return;
  var tx = inp.value.trim(); if (!tx) return; inp.value = '';
  var th = ensureCsThread();
  th.msgs.push({ id: uid('m'), from: 'me', tx: tx, t: tm() });
  saveAll(); renderCsDrawer();

  if (/تسريب غاز|ريحة غاز|ريحه غاز|gas leak/i.test(tx)) {
    th.msgs.push({ id: uid('m'), from: 'agent', tx: '🚨 تحذير سلامة فوري:\n1) لا تُشعلي ناراً ولا تلمسي مفاتيح الكهرباء.\n2) افتحي النوافذ وأغلقي محبس الغاز.\n3) غادري المكان واتصلي فوراً بطوارئ الغاز:', actions: [{ lbl: '🔥 طوارئ الغاز 129', tel: '129', cls: 'btn-red' }, { lbl: '🚒 المطافئ 180', tel: '180', cls: 'btn-org' }], t: tm() });
    saveAll(); renderCsDrawer(); return;
  }
  if (/حدد موقعي|موقعي gps|locate gps/i.test(tx)) {
    quickGps(function (g) { S.gps.lat = g.lat; S.gps.lng = g.lng; S.gps.area = g.area; S.gps.acc = g.acc; saveAll(); th.msgs.push({ id: uid('m'), from: 'agent', tx: '📍 تم تحديث موقعك: ' + formatShortAddr(S.gps), t: tm() }); renderCsDrawer(); });
    return;
  }
  if (/مؤقت الاطمئنان|اطمئنان|safety timer/i.test(tx)) {
    th.msgs.push({ id: uid('m'), from: 'agent', tx: 'تقدري تفعّلي مؤقت الاطمئنان من الزر بالأسفل لحمايتك طوال زيارة الفني:', actions: [{ lbl: '🛡️ فتح مؤقت الاطمئنان', chk: true }], t: tm() });
    saveAll(); renderCsDrawer(); return;
  }
  if (/متابعة طلبي|حالة الطلب|طلبي/i.test(tx)) {
    var act = S.orders.find(function (o) { return S.customer && o.clId === S.customer.id && o.st !== 'done' && o.st !== 'cancelled'; });
    th.msgs.push({ id: uid('m'), from: 'agent', tx: act ? ('طلبك النشط #' + act.id + ' (' + act.svcNm + ')\nالحالة: ' + (STATUS_AR[act.st] || act.st) + '\n🔐 كود الباب: ' + act.pin) : 'لا توجد طلبات نشطة حالياً.', t: tm() });
    saveAll(); renderCsDrawer(); return;
  }
  if (/تحويل لموظف|موظف دعم|شكوى/i.test(tx)) {
    var tid = 'NGD-' + Math.floor(1000 + Math.random() * 9000);
    S.tickets.unshift({ id: tid, threadId: th.id, cl: S.customer ? S.customer.nm : 'عميل', clPh: S.customer ? S.customer.ph : '', ad: formatShortAddr(S.gps), msg: tx, st: 'open', t: tm(), replies: [] });
    th.msgs.push({ id: uid('m'), from: 'agent', tx: '✅ تم فتح تذكرة دعم بشري برقم #' + tid + ' وسترد الإدارة هنا مباشرة.', t: tm() });
    saveAll(); renderCsDrawer(); return;
  }

  if (S.geminiCfg.enabled && (S.geminiCfg.apiKey || S.geminiCfg.proxyUrl) && !isOffline()) {
    th.msgs.push({ id: 'typing_ai', from: 'agent', tx: '✨ Gemini AI يكتب الآن...', t: tm() });
    renderCsDrawer();
    callGeminiApi(tx, null, th, function (rep) {
      th.msgs = th.msgs.filter(function (m) { return m.id !== 'typing_ai'; });
      if (rep) {
        th.msgs.push({ id: uid('m'), from: 'agent', tx: rep, actions: inferActionsFromText(rep + ' ' + tx), t: tm() });
      } else {
        fallbackLocalSupport(th, tx);
      }
      saveAll(); renderCsDrawer();
    });
    return;
  }
  fallbackLocalSupport(th, tx);
  saveAll(); renderCsDrawer();
};

function fallbackLocalSupport(th, tx) {
  var acts = inferActionsFromText(tx);
  if (acts.length) {
    th.msgs.push({ id: uid('m'), from: 'agent', tx: 'فهمت مشكلتك ✓. تقدري تطلبي الفني المناسب مباشرة من الزر بالأسفل أو تبعتي صورة العطل 📷:', actions: acts, t: tm() });
  } else {
    var tid = 'NGD-' + Math.floor(1000 + Math.random() * 9000);
    S.tickets.unshift({ id: tid, threadId: th.id, cl: S.customer ? S.customer.nm : 'عميل', clPh: S.customer ? S.customer.ph : '', ad: formatShortAddr(S.gps), msg: tx, st: 'open', t: tm(), replies: [] });
    th.msgs.push({ id: uid('m'), from: 'agent', tx: 'تم استلام رسالتك وفتح تذكرة متابعة #' + tid + ' ✓.', t: tm() });
  }
}

/* ==================== 10) الدفع + كود NGDA1 + بيانات المطوّرة + تبديل الحسابات ==================== */
function payLabel(p) {
  return ({ cash: 'كاش عند الزيارة', vodafone: 'فودافون كاش', instapay: 'إنستاباي', paymob: 'دفع إلكتروني' })[p] || 'كاش عند الزيارة';
}
function renderPayBox(o) {
  if (!o || !o.pay || o.pay === 'cash') return '';
  if (o.pay === 'vodafone' && S.payCfg.vodafone) return '<div class="box-pri xs btw"><span>💳 فودافون كاش: <strong class="mono">' + esc(S.payCfg.vodafone) + '</strong></span><button class="btn btn-soft btn-sm" onclick="copyTxt(\'' + jsArg(S.payCfg.vodafone) + '\')">نسخ</button></div>';
  if (o.pay === 'instapay' && S.payCfg.instapay) return '<div class="box-pri xs btw"><span>💳 إنستاباي: <strong class="mono">' + esc(S.payCfg.instapay) + '</strong></span><button class="btn btn-soft btn-sm" onclick="copyTxt(\'' + jsArg(S.payCfg.instapay) + '\')">نسخ</button></div>';
  if (o.pay === 'paymob' && /^https?:\/\//i.test(S.payCfg.paymob || '')) return '<a class="btn btn-pri btn-sm w100" target="_blank" rel="noopener" href="' + esc(S.payCfg.paymob) + '">💳 افتح رابط الدفع الإلكتروني</a>';
  return '';
}
window.openAboutModal = function () {
  modal('<div class="stk ctr">' + logoSvg(96, true) +
    '<strong class="xl">نجدة (NAGDA)</strong><div class="xs mut">' + esc(tX('tagline')) + '</div><div class="sep w100"></div>' +
    '<div class="card w100 stk" style="text-align:start"><strong class="sm">بيانات المطوّرة</strong><div class="sm b">الإعداد والتطوير: رحمه محمد السيد عبدالقادر زيتون</div><div class="xs mut">كلية العلوم الإنسانية والاجتماعية (الجامعة الأهلية) • الفرقة الثانية — الجيوماتكس والدراسات المساحية • كود: 2508127</div></div>' +
    '<button class="btn btn-pri w100" onclick="closeModal()">إغلاق</button></div>');
};
window.genRecoveryCode = function () {
  if (!S.customer) { toast('لا يوجد حساب نشط'); return; }
  var pack = { customer: S.customer, addrs: S.addrs, favs: S.favs, avoided: S.avoided };
  var code = 'NGDA1:' + btoa(unescape(encodeURIComponent(JSON.stringify(pack))));
  modal('<div class="stk"><div class="btw"><strong>🔑 كود استرجاع الحساب (NGDA1)</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<textarea id="ngdaBox" class="inp mono xs" readonly rows="4">' + esc(code) + '</textarea>' +
    '<button class="btn btn-pri btn-sm" onclick="copyTxt($(\'ngdaBox\').value)">📋 نسخ الكود</button></div>');
};
window.openRestoreModal = function () {
  modal('<div class="stk"><div class="btw"><strong>🔄 استعادة الحساب بكود NGDA1</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<textarea id="rstCode" class="inp mono xs" rows="3" placeholder="NGDA1:..."></textarea>' +
    '<button class="btn btn-ok btn-sm" onclick="applyNgdaCode()">استرجاع الحساب</button>' +
    '<button class="btn btn-soft btn-sm" onclick="$(\'jsonFile\').click()">📂 استيراد نسخة JSON</button></div>');
};
window.applyNgdaCode = function () {
  var raw = ($('rstCode') && $('rstCode').value.trim()) || '';
  if (raw.indexOf('NGDA1:') !== 0) { toast('الكود يجب أن يبدأ بـ NGDA1:'); return; }
  try {
    var d = JSON.parse(decodeURIComponent(escape(atob(raw.slice(6)))));
    if (!d || !d.customer) throw new Error();
    S.customer = d.customer;
    if (!S.accounts.some(function (a) { return a.id === d.customer.id; })) S.accounts.push(d.customer);
    if (Array.isArray(d.addrs)) S.addrs = d.addrs;
    if (Array.isArray(d.favs)) S.favs = d.favs;
    if (Array.isArray(d.avoided)) S.avoided = d.avoided;
    S.role = 'client'; S.onboardDone = true; saveAll(); closeModal(); render(); toast('✅ تم استرجاع حساب ' + S.customer.nm);
  } catch (e) { toast('كود غير صالح'); }
};
window.exportFullJson = function () {
  var blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
  var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'nagda-backup.json';
  document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  toast('✅ تم تحميل النسخة الاحتياطية');
};
window.openAccountSwitchModal = function () {
  modal('<div class="stk"><div class="btw"><strong>⇄ التبديل بين الحسابات المسجّلة</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    (S.accounts.length ? S.accounts.map(function (a) {
      return '<button class="role-card ' + (S.customer && S.customer.id === a.id ? 'on' : '') + '" onclick="var x=S.accounts.find(function(z){return z.id===\'' + jsArg(a.id) + '\'});if(x){S.customer=x;S.role=\'client\';S.onboardDone=true;S.tab=\'home\';saveAll();closeModal();render();}"><div class="sv-ic">👤</div><div><div class="b sm">' + esc(a.nm) + '</div><div class="xs mut"><span class="mono">' + esc(a.ph) + '</span> • ' + esc(ageGroupLabel(a.ageGroup).txt) + '</div></div></button>';
    }).join('') : '<div class="box-warn xs">لا توجد حسابات أخرى مسجّلة على هذا الجهاز.</div>') +
    '<button class="btn btn-pri btn-sm" onclick="closeModal();S.onboardDone=false;S.obRole=\'client\';render()">➕ تسجيل عميل / ولي أمر جديد</button>' +
    '<button class="btn btn-soft btn-sm" onclick="closeModal();S.onboardDone=false;S.obRole=\'tech\';render()">👷 بوابة الفني</button>' +
    '<button class="btn btn-soft btn-sm" onclick="closeModal();S.onboardDone=false;S.obRole=\'admin\';render()">🔐 لوحة الإدارة</button></div>');
};

/* ==================== 11) إنشاء الطلبات ==================== */
window.createOrder = function (svcId, mode, techId, note, pay) {
  var c = S.customer; if (!c) { toast('سجّلي دخولك أولاً'); return null; }
  var sv = SERVICES.find(function (x) { return x.id === svcId; }) || SERVICES[0];
  var chosen = (mode === 'manual' && techId) ? S.techs.find(function (t) { return t.id === techId; }) : findBestTech(sv.id, S.gps.lat, S.gps.lng, []);
  var price = chosen && chosen.fee ? Number(chosen.fee) : sv.base;

  var needG = needsGuardian(c), gLinks = myVerifiedLinks(c.id);
  if (needG && !gLinks.length) { toast('⛔ يلزم ربط ولي أمر (21+) قبل أي طلب'); openGuardianSetupModal(); return null; }
  if (needG && gLinks.length) {
    var minCap = Math.min.apply(null, gLinks.map(function (l) { return Number(l.capEgp || 1000); }));
    if (price > minCap) { toast('⛔ السعر (' + price + ' ج.م) يتجاوز سقف الإنفاق المحدد من ولي الأمر (' + minCap + ' ج.م)'); return null; }
  }

  var oid = 'ORD' + Math.floor(1000 + Math.random() * 9000), now = Date.now();
  var o = {
    id: oid, clId: c.id, clNm: c.nm, clPh: c.ph, svcId: sv.id, svcNm: svcName(sv), price: price, pay: pay || 'cash',
    lat: S.gps.lat, lng: S.gps.lng, ad: formatShortAddr(S.gps), note: note || '',
    techId: chosen ? chosen.id : '', techNm: chosen ? chosen.nm : 'بانتظار فني', techPh: chosen ? chosen.ph : '',
    techLat: chosen ? chosen.lat : S.gps.lat, techLng: chosen ? chosen.lng : S.gps.lng,
    pin: String(Math.floor(1000 + Math.random() * 9000)),
    st: needG ? 'awaiting_guardian' : (chosen ? 'pending_accept' : 'unassigned'),
    triedTechs: chosen ? [chosen.id] : [],
    acceptDeadline: (!needG && chosen) ? (now + Number(S.slaCfg.acceptSec || 300) * 1000) : 0,
    moveDeadline: 0,
    messages: [{ id: uid('m'), from: 'sys', name: 'نجدة', tx: 'تم إنشاء الطلب #' + oid, t: tm() }],
    t: tm()
  };
  if (needG) {
    var mNum = String(Math.floor(10 + Math.random() * 89)), dCode = String(Math.floor(100000 + Math.random() * 900000));
    var opts = [mNum];
    while (opts.length < 3) { var r = String(Math.floor(10 + Math.random() * 89)); if (opts.indexOf(r) < 0) opts.push(r); }
    opts.sort(function () { return Math.random() - 0.5; });
    o.guardianMatch = mNum; o.guardianCode = dCode; o.guardianFails = 0;
    S.guardianApprovals.unshift({ id: uid('ga'), orderId: oid, childId: c.id, childNm: c.nm, svcNm: svcName(sv), price: price, matchNum: mNum, code6: dCode, opts: opts, st: 'pending', t: tm() });
  }
  S.orders.unshift(o);
  addLog('📥 طلب جديد #' + oid + ' (' + svcName(sv) + ')', o);
  if (!needG && S.checkInCfg.autoOnOrder) startCheckInTimer(S.checkInCfg.defaultMin || 15, oid);
  saveAll(); syncOrderFirebase(o);
  return o;
};

window.openOrderModal = function (svcId) {
  var sv = SERVICES.find(function (x) { return x.id === svcId; }) || SERVICES[0];
  S.orderDraft.svcId = sv.id;
  var techs = activeTechsForOrder(sv.id, []).sort(function (a, b) {
    var fa = S.favs.indexOf(a.id) >= 0 ? -1 : 0, fb = S.favs.indexOf(b.id) >= 0 ? -1 : 0;
    if (fa !== fb) return fa - fb;
    return haversineKm(S.gps.lat, S.gps.lng, a.lat, a.lng) - haversineKm(S.gps.lat, S.gps.lng, b.lat, b.lng);
  });
  var payOpts = '<option value="cash">كاش عند الزيارة</option>' +
    (S.payCfg.vodafone ? '<option value="vodafone">فودافون كاش</option>' : '') +
    (S.payCfg.instapay ? '<option value="instapay">إنستاباي</option>' : '') +
    (S.payCfg.paymob ? '<option value="paymob">دفع إلكتروني</option>' : '');
  modal('<div class="stk"><div class="btw"><strong>' + sv.ic + ' ' + esc(svcName(sv)) + ' (' + sv.base + ' ج.م)</strong><button class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="box-pri xs">📍 ' + esc(formatShortAddr(S.gps)) + '</div>' +
    '<div class="g2"><button class="btn ' + (S.orderDraft.mode === 'auto' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.orderDraft.mode=\'auto\';openOrderModal(\'' + sv.id + '\')">⚡ أقرب فني تلقائي</button>' +
    '<button class="btn ' + (S.orderDraft.mode === 'manual' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.orderDraft.mode=\'manual\';openOrderModal(\'' + sv.id + '\')">🎯 اختاري فني معيّن</button></div>' +
    (S.orderDraft.mode === 'manual' ? (techs.length ? '<select id="ordTech" class="inp">' + techs.map(function (t) { var r = techRatingFull(t.id); return '<option value="' + esc(t.id) + '" ' + (t.id === S.orderDraft.techId ? 'selected' : '') + '>' + (S.favs.indexOf(t.id) >= 0 ? '❤️ ' : '') + esc(t.nm) + ' • ' + t.fee + ' ج.م • ★ ' + (r.cnt ? r.avg : 'جديد') + '</option>'; }).join('') + '</select>' : '<div class="box-warn xs">لا يوجد فني معتمد لهذا التخصص حالياً.</div>') : '') +
    '<label class="xs">طريقة الدفع<select id="ordPay" class="inp">' + payOpts + '</select></label>' +
    '<input id="ordNote" class="inp" placeholder="وصف سريع للعطل...">' +
    '<button class="btn btn-org w100" onclick="submitOrderModal()">تأكيد الطلب الآن</button></div>');
};

window.submitOrderModal = function () {
  var o = createOrder(S.orderDraft.svcId, S.orderDraft.mode, $('ordTech') ? $('ordTech').value : '', $('ordNote') ? $('ordNote').value.trim() : '', $('ordPay') ? $('ordPay').value : 'cash');
  if (!o) return;
  S.orderDraft.mode = 'auto'; S.orderDraft.techId = '';
  closeModal(); S.tab = 'orders'; render();
  toast(o.st === 'awaiting_guardian' ? '⏳ الطلب بانتظار موافقة ولي الأمر' : ('✅ تم إنشاء الطلب #' + o.id));
};

/* ==================== 12) تسجيل الفني وشاشة البداية المترجمة ==================== */
window.regTech = function () {
  var nm = $('obNm').value.trim(), ph = normPhoneKey($('obPh').value), nid = decodeEgyNid($('obNid').value);
  if (!isValidFullName4(nm)) { toast('اكتبي الاسم الرباعي كاملاً'); return; }
  if (ph.length < 10) { toast('أدخلي رقم هاتف صحيح'); return; }
  if (!nid.ok) { toast(nid.msg); return; }
  if (nid.age < 18) { toast('⛔ يشترط أن يكون عمر الفني 18+'); return; }
  if (!_obDocBuf.front || !_obDocBuf.back || !_obDocBuf.selfie) {
    toast('⛔ مطلوب تصوير: وجه البطاقة + ظهر البطاقة + صورة سيلفي للوجه بالموبايل أولاً');
    return;
  }
  var bf = readBldgFieldsFromDom('ob');
  var t = Object.assign({
    id: uid('t'), nm: nm, ph: ph, nid: nid.nid, nidGov: nid.gov, svc: $('obSvc').value,
    fee: Number($('obFee').value || 120), bldgType: $('obType').value, area: $('obArea').value,
    lat: S.gps.lat, lng: S.gps.lng, available: true, verified: 'pending_review', autoSuspended: false,
    docs: { front: _obDocBuf.front, back: _obDocBuf.back, selfie: _obDocBuf.selfie }, t: tm()
  }, bf);
  _obDocBuf = { front: '', back: '', selfie: '' };
  S.techs.unshift(t); S.activeTechId = t.id; S.role = 'tech'; S.onboardDone = true;
  saveAll(); syncAllFirebase(); render();
  toast('⏳ تم إرسال بياناتك وصور التوثيق — بانتظار موافقة الإدارة');
};

window.renderOnboarding = function () {
  var r = S.obRole || 'client';
  var h = '<div class="stk" style="padding:14px 12px 30px;width:100%">' +
    '<div class="hero ctr stk">' + logoSvg(104, true) + '<div class="xl b">نجدة — NAGDA</div><div class="xs" style="color:#9fb0c7">' + esc(tX('tagline')) + '</div></div>' +
    '<div class="card row"><select class="inp" onchange="S.lang=this.value;applyTheme();saveAll();render()">' +
      Object.keys(LANGS_8).map(function (k) { return '<option value="' + k + '" ' + (S.lang === k ? 'selected' : '') + '>' + LANGS_8[k].nm + '</option>'; }).join('') +
    '</select><button class="btn btn-soft btn-sm" onclick="S.theme=S.theme===\'dark\'?\'light\':\'dark\';applyTheme();saveAll()">🌓</button></div>' +
    '<div class="stk">' +
      '<button class="role-card ' + (r === 'client' ? 'on' : '') + '" onclick="S.obRole=\'client\';render()"><div class="sv-ic">👤</div><div><div class="b">' + esc(tX('roleClient')) + '</div><div class="xs mut">' + esc(tX('roleClientSub')) + '</div></div></button>' +
      '<button class="role-card ' + (r === 'tech' ? 'on' : '') + '" onclick="S.obRole=\'tech\';render()"><div class="sv-ic">👷</div><div><div class="b">' + esc(tX('roleTech')) + '</div><div class="xs mut">' + esc(tX('roleTechSub')) + '</div></div></button>' +
      '<button class="role-card ' + (r === 'admin' ? 'on' : '') + '" onclick="S.obRole=\'admin\';render()"><div class="sv-ic">🔐</div><div><div class="b">' + esc(tX('roleAdmin')) + '</div><div class="xs mut">' + esc(tX('roleAdminSub')) + '</div></div></button>' +
    '</div>';

  if (r === 'admin') {
    h += !S.adminCfg.setupDone
      ? '<div class="card stk"><strong class="sm">إعداد حساب الإدارة (مرة واحدة)</strong><input id="adNm" class="inp" placeholder="اسم الإدارة (مثلاً: رحمه)"><input id="adP1" class="inp mono" type="password" inputmode="numeric" placeholder="PIN (4-8 أرقام)"><input id="adP2" class="inp mono" type="password" inputmode="numeric" placeholder="تأكيد الـ PIN"><button class="btn btn-pri" onclick="setupAdmin()">إنشاء وقفل الحساب</button></div>'
      : '<div class="card stk"><strong class="sm">دخول لوحة الإدارة</strong><input id="adPin" class="inp mono ctr" type="password" inputmode="numeric" placeholder="أدخلي الـ PIN" onkeydown="if(event.key===\'Enter\')loginAdmin()"><button class="btn btn-pri" onclick="loginAdmin()">دخول</button></div>';
  } else {
    h += '<div class="card stk"><strong class="sm">' + esc(r === 'tech' ? tX('regTech') : tX('regClient')) + '</strong>' +
      '<input id="obNm" class="inp" placeholder="' + esc(tX('fullNamePh')) + '">' +
      '<div class="g2"><input id="obPh" class="inp mono" inputmode="tel" placeholder="' + esc(tX('phonePh')) + '"><input id="obDob" class="inp" type="date"></div>' +
      (r === 'tech'
        ? '<div class="g2"><select id="obSvc" class="inp">' + SERVICES.map(function (s) { return '<option value="' + s.id + '">' + s.ic + ' ' + esc(svcName(s)) + '</option>'; }).join('') + '</select><input id="obFee" class="inp" type="number" value="120" placeholder="رسوم المعاينة"></div>' +
          '<input id="obNid" class="inp mono" maxlength="14" inputmode="numeric" placeholder="الرقم القومي المصري (14 رقم) *">' +
          '<div class="box-pri stk xs"><strong>📸 مستندات التوثيق الإلزامية (مطلوبة قبل الموافقة):</strong>' +
          '<div class="g3">' +
            '<div class="stk" style="gap:4px"><button type="button" class="btn btn-soft btn-sm" onclick="pickTechPhoto(\'front\')">🪪 وجه البطاقة <span id="docSt_front"></span></button><div id="docPv_front" class="doc-thumb-box"></div></div>' +
            '<div class="stk" style="gap:4px"><button type="button" class="btn btn-soft btn-sm" onclick="pickTechPhoto(\'back\')">🪪 ظهر البطاقة <span id="docSt_back"></span></button><div id="docPv_back" class="doc-thumb-box"></div></div>' +
            '<div class="stk" style="gap:4px"><button type="button" class="btn btn-cyan btn-sm" onclick="pickTechPhoto(\'selfie\')">🤳 سيلفي الوجه <span id="docSt_selfie"></span></button><div id="docPv_selfie" class="doc-thumb-box"></div></div>' +
          '</div></div>' +
          '<div class="box-warn xs">⏳ لن يتم فتح بوابة الفني أو إظهار أي طلبات إلا بعد مراجعة صورك وموافقة الإدارة.</div>'
        : '') +
      '<button type="button" class="btn btn-cyan btn-sm" onclick="quickGps(function(g){S.gps.lat=g.lat;S.gps.lng=g.lng;S.gps.area=g.area;$(\'obArea\').value=g.area;if(_maps.obMap)_maps.obMap.setPin(g.lat,g.lng,true);updateObPreview();},function(geo){if(geo.street&&$(\'obSt\'))$(\'obSt\').value=geo.street;if(geo.bldgNo&&$(\'obNo\'))$(\'obNo\').value=geo.bldgNo;updateObPreview();})">' + esc(tX('gpsBtn')) + '</button>' +
      '<div id="obMap" class="map-wrap" style="height:190px"></div>' +
      '<div class="g2"><label class="xs">' + esc(tX('bldgTypeLbl')) + '<select id="obType" class="inp" onchange="onObBldgTypeChange()">' + BLDG_TYPES.map(function (b) { return '<option value="' + esc(b) + '">' + esc(b) + '</option>'; }).join('') + '</select></label>' +
      '<label class="xs">' + esc(tX('areaLbl')) + '<select id="obArea" class="inp" onchange="var a=ALEX_AREAS.find(function(x){return x.nm===this.value;}.bind(this));if(a){S.gps.lat=a.lat;S.gps.lng=a.lng;if(_maps.obMap)_maps.obMap.setPin(a.lat,a.lng,true);}updateObPreview()">' + ALEX_AREAS.map(function (a) { return '<option value="' + esc(a.nm) + '" ' + (S.gps.area === a.nm ? 'selected' : '') + '>' + esc(a.nm) + '</option>'; }).join('') + '</select></label></div>' +
      '<div id="obDynBldg" class="stk">' + renderDynamicBldgFields('ob', 'عمارة سكنية', {}, 'updateObPreview()') + '</div>' +
      '<div id="obAddrPreview" class="box-pri xs">📍 ' + esc(formatShortAddr(S.gps)) + '</div>' +
      '<button type="button" class="btn btn-org w100" onclick="' + (r === 'tech' ? 'regTech()' : 'regClient()') + '">' + esc(tX('confirmReg')) + '</button>' +
      (r === 'client' ? '<button type="button" class="btn btn-soft btn-sm w100" onclick="openRestoreModal()">' + esc(tX('restoreAcc')) + '</button>' : '') +
    '</div>';

    if (r === 'tech' && S.techs.length) {
      h += '<div class="card stk"><strong class="sm">حسابات الفنيين المسجّلة:</strong>' + S.techs.map(function (t) {
        return '<button class="btn btn-soft btn-sm btw" onclick="S.activeTechId=\'' + jsArg(t.id) + '\';S.role=\'tech\';S.onboardDone=true;saveAll();render()"><span>👷 ' + esc(t.nm) + '</span><span class="pill ' + (t.verified === 'approved' ? 'ok' : 'warn') + '">' + (t.verified === 'approved' ? 'معتمد ✓' : 'بانتظار الإدارة') + '</span></button>';
      }).join('') + '</div>';
    }
  }
  h += '<div class="g2"><button class="btn btn-cyan btn-sm" onclick="triggerPwaInstall()">' + esc(tX('installApp')) + '</button><button class="btn btn-soft btn-sm" onclick="openAboutModal()">' + esc(tX('aboutApp')) + '</button></div></div>';

  $('view').innerHTML = h;
  if (r === 'tech') refreshObDocPreview();
  if (r !== 'admin') {
    setTimeout(function () {
      createMap('obMap', { lat: S.gps.lat, lng: S.gps.lng, zoom: 14, pin: { lat: S.gps.lat, lng: S.gps.lng }, onClick: function (ll) { S.gps.lat = ll.lat; S.gps.lng = ll.lng; $('obArea').value = nearestAlexArea(ll.lat, ll.lng).nm; updateObPreview(); } });
      updateObPreview();
    }, 40);
  }
};

/* ==================== 13) شاشات العميل المترجمة ==================== */
window.renderClient = function () {
  var c = S.customer, isAdult = c && c.ageGroup === 'adult_21';
  var myOrds = S.orders.filter(function (o) { return c && o.clId === c.id; });
  var gLinks = c ? myVerifiedLinks(c.id) : [];
  var pendingG = isAdult
    ? S.guardianApprovals.filter(function (ga) { return ga.st === 'pending' && S.guardianLinks.some(function (l) { return l.childId === ga.childId && l.guardianId === c.id && l.st === 'verified_linked'; }); }).length +
      S.guardianLinks.filter(function (l) { return l.guardianId === c.id && l.st === 'pending_guardian'; }).length
    : 0;

  var hdr = '<div class="hdr"><div class="hdr-brand">' + logoSvg(34, false) + '<div><span>نجدة</span><span class="sub">NAGDA</span></div></div><div class="row"><button class="btn btn-soft btn-sm" onclick="openAccountSwitchModal()" title="تبديل الحساب">⇄</button><button class="btn btn-soft btn-sm" onclick="S.theme=S.theme===\'dark\'?\'light\':\'dark\';applyTheme();saveAll()">🌓</button></div></div>';
  var body = '';

  if (S.tab === 'home') {
    body = renderCheckInBanner() +
      '<div class="hero stk"><div class="btw"><div><div class="lg b">' + esc(tX('welcome')) + ' ' + esc(c ? c.nm.split(' ')[0] : 'NAGDA') + ' 👋</div><div class="xs" style="color:#b6c7dc">' + esc(ageGroupLabel(c ? c.ageGroup : 'adult_21').txt) + '</div></div><button class="btn btn-org btn-sm" onclick="openCheckInModal()">' + esc(tX('safetyBtn')) + '</button></div>' +
      '<div class="xs" style="background:rgba(255,255,255,.07);padding:7px 9px;border-radius:10px">📍 ' + esc(formatShortAddr(S.gps)) + '</div>' +
      '<div class="g2"><button class="btn btn-cyan btn-sm" onclick="quickGps(function(g){S.gps.lat=g.lat;S.gps.lng=g.lng;S.gps.area=g.area;S.gps.acc=g.acc;saveAll();render();})">' + esc(tX('gpsBtn')) + '</button><button class="btn btn-soft btn-sm" style="background:rgba(255,255,255,.1);color:#fff" onclick="openAddrModal()">' + esc(tX('editAddr')) + '</button></div></div>' +
      (c && needsGuardian(c) && !gLinks.length ? '<div class="box-red stk"><strong class="xs">⛔ يلزم ربط ولي أمر (21+) قبل أي طلب</strong><button class="btn btn-warn btn-sm" onclick="openGuardianSetupModal()">👨‍👩‍👧 اربطي ولي الأمر الآن</button></div>' : '') +
      '<div class="card stk"><strong class="sm">' + esc(tX('reqSvcTitle')) + '</strong><div class="sv-grid">' + SERVICES.map(function (s) { return '<button class="sv-card" onclick="openOrderModal(\'' + s.id + '\')"><div class="sv-ic">' + s.ic + '</div><div><div class="b sm">' + esc(svcName(s)) + '</div><div class="xs mut">' + s.base + ' EGP</div></div></button>'; }).join('') + '</div></div>' +
      '<div class="card stk"><strong class="sm">' + esc(tX('emergTitle')) + '</strong><div class="em-grid">' + EMERGENCY_NUMS.map(function (e) { return '<a class="em-btn" href="tel:' + e.n + '"><span>' + e.ic + ' ' + e.nm + '</span><span class="mono">' + e.n + '</span></a>'; }).join('') + '</div></div>';
  } else if (S.tab === 'map') {
    body = '<div class="card stk">' +
      '<div class="g2"><button class="btn ' + (S.clMapView === 'interactive' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.clMapView=\'interactive\';render()">' + esc(tX('interMap')) + '</button>' +
      '<button class="btn ' + (S.clMapView === 'google' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.clMapView=\'google\';render()">' + esc(tX('googleMap')) + '</button></div>' +
      '<div class="area-strip">' + ALEX_AREAS.map(function (a) { return '<button class="chip ' + (S.gps.area === a.nm ? 'on' : '') + '" onclick="S.gps.area=\'' + jsArg(a.nm) + '\';S.gps.lat=' + a.lat + ';S.gps.lng=' + a.lng + ';saveAll();render()">' + esc(a.nm) + '</button>'; }).join('') + '</div>' +
      (S.clMapView === 'google'
        ? (isOffline() ? '<div class="box-warn xs ctr">📵 خرائط جوجل تحتاج إنترنت — بدّلي للخريطة التفاعلية.</div>'
          : '<div class="row btw"><span class="xs b" style="color:var(--ok)">Google Maps</span><div class="row"><button class="chip ' + (S.googleMapType === 'm' ? 'on' : '') + '" onclick="S.googleMapType=\'m\';render()">شوارع</button><button class="chip ' + (S.googleMapType === 'h' ? 'on' : '') + '" onclick="S.googleMapType=\'h\';render()">قمر صناعي</button></div></div><div class="map-wrap tall"><iframe style="width:100%;height:100%;border:0" allowfullscreen src="' + buildGoogleEmbedUrl(S.gps.lat, S.gps.lng, S.googleMapType) + '"></iframe></div>')
        : '<div id="clMap" class="map-wrap tall"></div>') +
      '<div class="row"><input id="clPasteInp" class="inp mono xs" placeholder="الصقي رقم أو رابط Google Maps..."><button class="btn btn-cyan btn-sm" onclick="applyPasteLoc()">تطبيق</button></div>' +
      '<div class="box-pri xs">📍 ' + esc(formatShortAddr(S.gps)) + '<br><span class="mono">' + S.gps.lat.toFixed(6) + ', ' + S.gps.lng.toFixed(6) + '</span></div>' +
      externalNavLinksHtml(S.gps.lat, S.gps.lng) + '</div>';
  } else if (S.tab === 'techs') {
    var list = S.techs.filter(function (t) { return t.verified === 'approved'; });
    if (S.techFavOnly) list = list.filter(function (t) { return S.favs.indexOf(t.id) >= 0; });
    if (S.techSvcFilter !== 'all') list = list.filter(function (t) { return t.svc === S.techSvcFilter; });
    if (S.techSearch.trim()) { var qs = S.techSearch.trim().toLowerCase(); list = list.filter(function (t) { return (t.nm + ' ' + t.area).toLowerCase().indexOf(qs) >= 0; }); }
    list.sort(function (a, b) {
      if (S.techSort === 'fav') { var fa = S.favs.indexOf(a.id) >= 0 ? -1 : 0, fb = S.favs.indexOf(b.id) >= 0 ? -1 : 0; if (fa !== fb) return fa - fb; }
      if (S.techSort === 'rate') return techRatingFull(b.id).avg - techRatingFull(a.id).avg;
      return haversineKm(S.gps.lat, S.gps.lng, a.lat, a.lng) - haversineKm(S.gps.lat, S.gps.lng, b.lat, b.lng);
    });
    body = '<div class="card stk"><strong class="sm">👷 ' + esc(tX('techs')) + ' (' + list.length + ')</strong>' +
      '<input class="inp" placeholder="ابحثي بالاسم أو المنطقة..." value="' + esc(S.techSearch) + '" oninput="S.techSearch=this.value;render()">' +
      '<div class="g2"><select class="inp" onchange="S.techSvcFilter=this.value;render()"><option value="all">كل التخصصات</option>' + SERVICES.map(function (s) { return '<option value="' + s.id + '" ' + (S.techSvcFilter === s.id ? 'selected' : '') + '>' + s.ic + ' ' + esc(svcName(s)) + '</option>'; }).join('') + '</select>' +
      '<select class="inp" onchange="S.techSort=this.value;render()"><option value="dist" ' + (S.techSort === 'dist' ? 'selected' : '') + '>الأقرب GPS</option><option value="rate" ' + (S.techSort === 'rate' ? 'selected' : '') + '>الأعلى تقييماً</option><option value="fav" ' + (S.techSort === 'fav' ? 'selected' : '') + '>المفضّلين أولاً</option></select></div>' +
      '<div class="row"><button class="chip ' + (S.techFavOnly ? 'on' : '') + '" onclick="S.techFavOnly=!S.techFavOnly;render()">❤️ المفضلة فقط (' + S.favs.length + ')</button></div></div>' +
      (list.length ? list.map(function (t) {
        var rt = techRatingFull(t.id), d = haversineKm(S.gps.lat, S.gps.lng, t.lat, t.lng).toFixed(1);
        var isF = S.favs.indexOf(t.id) >= 0, isA = S.avoided.indexOf(t.id) >= 0;
        return '<div class="card stk"><div class="btw"><div><div class="b">' + esc(t.nm) + ' <span class="pill ok">موثّق ✓</span></div><div class="xs mut">' + esc(t.area) + ' • ' + d + ' كم • ' + t.fee + ' ج.م</div></div><div class="ctr"><div class="b" style="color:#ffb300">★ ' + (rt.cnt ? rt.avg : 'جديد') + '</div><div class="xs mut">' + rt.cnt + ' رأي</div></div></div>' +
          '<div class="row wrap" style="gap:5px"><button class="btn ' + (isF ? 'btn-red' : 'btn-soft') + ' btn-sm" onclick="toggleFav(\'' + jsArg(t.id) + '\')">' + (isF ? '❤️ مفضّل' : '🤍 مفضلة') + '</button><button class="btn ' + (isA ? 'btn-warn' : 'btn-soft') + ' btn-sm" onclick="toggleAvoid(\'' + jsArg(t.id) + '\')">' + (isA ? '🚫 متجنَّب' : 'تجنّب تلقائي') + '</button><button class="btn btn-soft btn-sm" onclick="openTechReviewsModal(\'' + jsArg(t.id) + '\')">💬 الآراء (' + rt.cnt + ')</button><button class="btn btn-pri btn-sm" onclick="S.orderDraft.mode=\'manual\';S.orderDraft.techId=\'' + jsArg(t.id) + '\';openOrderModal(\'' + jsArg(t.svc) + '\')">اطلب الآن</button></div></div>';
      }).join('') : '<div class="card ctr xs mut">لا يوجد فنيون معتمدون مطابقون حالياً.</div>');
  } else if (S.tab === 'orders') {
    body = '<div class="stk"><strong class="sm">📋 ' + esc(tX('orders')) + ' (' + myOrds.length + ')</strong>' +
      (myOrds.length ? myOrds.map(function (o) {
        var seePh = canSeeTechPhone(o);
        var accLeft = o.acceptDeadline ? Math.max(0, Math.ceil((o.acceptDeadline - Date.now()) / 1000)) : 0;
        var mvLeft = o.moveDeadline ? Math.max(0, Math.ceil((o.moveDeadline - Date.now()) / 1000)) : 0;
        return '<div class="card stk"><div class="btw"><strong>#' + esc(o.id) + ' • ' + esc(o.svcNm) + '</strong><span class="pill ' + (STATUS_CLS[o.st] || '') + '">' + esc(STATUS_AR[o.st] || o.st) + '</span></div>' +
          '<div class="xs mut">👷 ' + esc(o.techNm) + ' • ' + o.price + ' ج.م (' + esc(payLabel(o.pay)) + ') • 🔐 كود الباب: <strong class="mono">' + esc(o.pin) + '</strong><br>📍 ' + esc(o.ad) + '</div>' +
          renderPayBox(o) +
          (o.st === 'awaiting_guardian' ? '<div class="box-warn stk xs"><div>👨‍👩‍👧 رقمي المطابقة الظاهرين لولي الأمر: <strong class="mono lg">' + esc(o.guardianMatch) + '</strong></div><div class="row"><input id="gaCode_' + esc(o.id) + '" class="inp mono" placeholder="أو أدخلي كود الـ 6 أرقام من ولي الأمر"><button class="btn btn-ok btn-sm" onclick="approveOrderInline(\'' + jsArg(o.id) + '\')">تأكيد</button></div></div>' : '') +
          (o.st === 'pending_accept' ? '<div class="box-warn xs btw"><span>⏳ مهلة القبول: <strong data-acc-id="' + esc(o.id) + '">' + fmtSec(accLeft) + '</strong></span><span class="pill warn">تحويل تلقائي</span></div>' : '') +
          (o.st === 'accepted' ? '<div class="box-pri xs btw"><span>⏳ مهلة التحرك: <strong data-mv-id="' + esc(o.id) + '">' + fmtSec(mvLeft) + '</strong></span><span class="pill pri">إلزامي</span></div>' : '') +
          (!seePh && o.techId ? '<div class="xs mut">🔒 رقم هاتف الفني يظهر تلقائياً بعد قبوله للطلب.</div>' : '') +
          '<div class="row wrap" style="gap:5px"><button class="btn btn-cyan btn-sm" onclick="openOrdTrackModal(\'' + jsArg(o.id) + '\')">🗺️ تتبع</button><button class="btn btn-soft btn-sm" onclick="openOrdChat(\'' + jsArg(o.id) + '\',\'client\')">💬 رسائل</button>' +
          (seePh ? '<a class="btn btn-ok btn-sm" href="tel:' + esc(cleanPhone(o.techPh)) + '">📞 اتصال</a>' : '') +
          (o.st === 'done' && o.techId ? '<button class="btn btn-pri btn-sm" onclick="openReviewModal(\'' + jsArg(o.techId) + '\')">⭐ تقييم الفني</button>' : '') +
          (o.st !== 'done' && o.st !== 'cancelled' ? '<button class="btn btn-red btn-sm" onclick="var x=S.orders.find(function(z){return z.id===\'' + jsArg(o.id) + '\'});if(x){x.st=\'cancelled\';if(S.checkIn.orderId===x.id)confirmSafetyCheckIn();saveAll();render();}">إلغاء</button>' : '') +
          '</div></div>';
      }).join('') : '<div class="card ctr xs mut">لا توجد طلبات مسجّلة حتى الآن.</div>') + '</div>';
  } else if (S.tab === 'guardian' && isAdult) {
    var gReqs = S.guardianLinks.filter(function (l) { return l.guardianId === c.id; });
    var gApps = S.guardianApprovals.filter(function (ga) { return ga.st === 'pending' && gReqs.some(function (l) { return l.childId === ga.childId && l.st === 'verified_linked'; }); });
    body = '<div class="stk"><div class="card stk"><strong class="sm">👨‍👩‍👧 مركز ولي الأمر الموثّق (21+)</strong><div class="xs mut">تظهر هنا طلبات الربط وطلبات الطوارئ التي تنتظر موافقتك بالرقمين ورمز PIN.</div></div>' +
      (gApps.length ? gApps.map(function (ga) {
        return '<div class="card stk"><div class="btw"><strong>#' + esc(ga.orderId) + ' — ' + esc(ga.childNm) + '</strong><span class="pill warn">' + ga.price + ' ج.م</span></div><div class="xs">الخدمة: ' + esc(ga.svcNm) + ' • كود بديل (6 أرقام): <strong class="mono">' + esc(ga.code6) + '</strong></div><div class="xs b">اضغطي نفس رقمي المطابقة الظاهرين على شاشة الابن للموافقة:</div><div class="g3">' + ga.opts.map(function (op) { return '<button class="btn btn-pri" onclick="approveOrderByGuardianTap(\'' + jsArg(ga.id) + '\',\'' + op + '\')">' + op + '</button>'; }).join('') + '</div><button class="btn btn-red btn-sm" onclick="rejectOrderByGuardian(\'' + jsArg(ga.id) + '\')">رفض الطلب</button></div>';
      }).join('') : '') +
      (gReqs.length ? gReqs.map(function (l) {
        return '<div class="card stk"><div class="btw"><strong>' + esc(l.childNm) + '</strong><span class="pill ' + (l.st === 'verified_linked' ? 'ok' : 'warn') + '">' + (l.st === 'verified_linked' ? 'مرتبط ✓' : (l.st === 'await_code' ? 'الكود: ' + l.pairCode : 'طلب جديد')) + '</span></div>' +
          (l.st === 'pending_guardian' ? '<button class="btn btn-ok btn-sm" onclick="approveGuardianPairing(\'' + jsArg(l.id) + '\')">الموافقة وإصدار كود الربط</button>' : '') +
          '<div class="row"><label class="xs" style="flex:1">سقف الإنفاق (ج.م)<input id="cap_' + esc(l.id) + '" class="inp" type="number" value="' + (l.capEgp || 1000) + '"></label><button class="btn btn-soft btn-sm" onclick="updateGuardianCap(\'' + jsArg(l.id) + '\')">حفظ</button></div></div>';
      }).join('') : '<div class="card ctr xs mut">لا توجد حسابات مرتبطة بك حالياً.</div>') + '</div>';
  } else {
    body = '<div class="stk"><div class="card stk"><div class="btw"><div><div class="b">' + esc(c ? c.nm : '—') + '</div><div class="xs mut mono">' + esc(c ? c.ph : '') + '</div></div><span class="pill ' + ageGroupLabel(c ? c.ageGroup : 'adult_21').cls + '">' + esc(ageGroupLabel(c ? c.ageGroup : 'adult_21').txt) + '</span></div>' +
      (c && needsGuardian(c) ? '<button class="btn btn-warn btn-sm" onclick="openGuardianSetupModal()">👨‍👩‍👧 إدارة ولي الأمر المرتبط</button>' : '') +
      '<div class="g2"><button class="btn btn-cyan btn-sm" onclick="triggerPwaInstall()">' + esc(tX('installApp')) + '</button><button class="btn btn-soft btn-sm" onclick="openCheckInModal()">' + esc(tX('safetyBtn')) + '</button></div></div>' +
      '<div class="card stk"><strong class="sm">' + esc(tX('langTheme')) + '</strong><div class="row"><select class="inp" onchange="S.lang=this.value;applyTheme();saveAll();render()">' + Object.keys(LANGS_8).map(function (k) { return '<option value="' + k + '" ' + (S.lang === k ? 'selected' : '') + '>' + LANGS_8[k].nm + '</option>'; }).join('') + '</select><button class="btn btn-soft btn-sm" onclick="S.theme=S.theme===\'dark\'?\'light\':\'dark\';applyTheme();saveAll()">🌓</button></div></div>' +
      '<div class="card stk"><strong class="sm">💾 استرجاع وحفظ الحساب</strong><div class="g2"><button class="btn btn-ok btn-sm" onclick="genRecoveryCode()">🔑 كود NGDA1</button><button class="btn btn-soft btn-sm" onclick="openRestoreModal()">🔄 استرجاع</button></div></div>' +
      '<div class="g2"><button class="btn btn-soft btn-sm" onclick="openAboutModal()">' + esc(tX('aboutApp')) + '</button><button class="btn btn-soft btn-sm" onclick="openAccountSwitchModal()">' + esc(tX('switchAcc')) + '</button></div></div>';
  }

  var navItems = [['home', '🏠', tX('home')], ['map', '🗺️', tX('map')], ['techs', '👷', tX('techs')], ['orders', '📋', tX('orders')]];
  if (isAdult) navItems.push(['guardian', '👨‍👩‍👧', tX('guard'), pendingG]);
  navItems.push(['account', '👤', tX('account')]);

  var nav = '<div class="bnav">' + navItems.map(function (n) {
    return '<button class="nbtn ' + (S.tab === n[0] ? 'on' : '') + '" onclick="S.tab=\'' + n[0] + '\';render()"><span class="ic">' + n[1] + '</span><span>' + esc(n[2]) + '</span>' + (n[3] ? '<span class="nbadge">' + n[3] + '</span>' : '') + '</button>';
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
};

/* ==================== 14) لوحة الإدارة الكاملة (7 تبويبات + Gemini AI) ==================== */
window.replyTicketAdmin = function (tid) {
  var tk = S.tickets.find(function (x) { return x.id === tid; });
  var v = ($('tkr_' + tid) && $('tkr_' + tid).value.trim()) || '';
  if (!tk || !v) return;
  tk.replies = tk.replies || []; tk.replies.push({ tx: v, t: tm() }); tk.st = 'closed';
  if (tk.threadId) {
    var th = S.csThreads.find(function (x) { return x.id === tk.threadId; });
    if (th) th.msgs.push({ id: uid('m'), from: 'agent', tx: '📩 رد إدارة نجدة (#' + tk.id + '):\n' + v, t: tm() });
  }
  saveAll(); render(); toast('✅ تم إرسال الرد');
};

window.renderAdmin = function () {
  $('csFab').classList.add('hidden');
  if (!S.adminUnlocked) { S.onboardDone = false; S.obRole = 'admin'; renderOnboarding(); return; }
  var pendVer = S.techs.filter(function (t) { return t.verified === 'pending_review'; });
  var openTks = S.tickets.filter(function (x) { return x.st === 'open'; }).length;

  var h = '<div class="hdr"><div class="hdr-brand">' + logoSvg(34, false) + '<div><span>لوحة الإدارة</span><span class="sub">NAGDA OPS</span></div></div><button class="btn btn-soft btn-sm" onclick="S.adminUnlocked=false;S.onboardDone=false;render()">قفل 🔒</button></div><div class="main">' +
    '<div class="hero stk"><div class="b lg">أهلاً يا ' + esc(S.adminCfg.name || 'الإدارة') + ' 👋</div><div class="g3">' +
      '<div class="kpi"><div class="v">' + S.orders.length + '</div><div class="xs">الطلبات</div></div>' +
      '<div class="kpi"><div class="v">' + pendVer.length + '</div><div class="xs">بانتظار التوثيق</div></div>' +
      '<div class="kpi"><div class="v">' + openTks + '</div><div class="xs">تذاكر مفتوحة</div></div>' +
    '</div></div>' +
    '<div class="tabs">' +
      [['orders', '📥 الطلبات'], ['live', '🗺️ تتبع مباشر'], ['verify', '🛡️ توثيق (' + pendVer.length + ')'], ['techs', '👷 الفنيون'], ['tickets', '🎫 تذاكر (' + openTks + ')'], ['clients', '👥 عملاء وأمان'], ['settings', '⚙️ الإعدادات']].map(function (t) {
        return '<button class="tbtn ' + (S.adminTab === t[0] ? 'on' : '') + '" onclick="S.adminTab=\'' + t[0] + '\';render()">' + t[1] + '</button>';
      }).join('') + '</div>';

  if (S.adminTab === 'verify') {
    h += S.techs.length ? S.techs.map(function (t) {
      var d = t.docs || {};
      return '<div class="card stk"><div class="btw"><strong>' + esc(t.nm) + '</strong><span class="pill ' + (t.verified === 'approved' ? 'ok' : (t.verified === 'rejected' ? 'red' : 'warn')) + '">' + (t.verified === 'approved' ? 'معتمد ✓' : (t.verified === 'rejected' ? 'مرفوض' : 'بانتظار الموافقة')) + '</span></div>' +
        '<div class="xs mut">القومي: <span class="mono">' + esc(t.nid || '—') + '</span> (' + esc(t.nidGov || '') + ') • ' + esc(formatShortAddr(t)) + '</div>' +
        '<div class="g3">' + [['front', 'وجه البطاقة'], ['back', 'ظهر البطاقة'], ['selfie', 'سيلفي الوجه']].map(function (x) {
          return d[x[0]] ? '<div class="doc-thumb-box" onclick="previewImg(\'' + jsArg(d[x[0]]) + '\',\'' + x[1] + '\')"><img src="' + d[x[0]] + '"><div class="xs">' + x[1] + '</div></div>' : '<div class="doc-thumb-box xs mut" style="padding:18px 4px">' + x[1] + '<br>—</div>';
        }).join('') + '</div>' +
        '<div class="g2"><button class="btn btn-ok btn-sm" onclick="adminVerify(\'' + jsArg(t.id) + '\',\'approved\')">✅ موافقة واعتماد</button><button class="btn btn-red btn-sm" onclick="adminVerify(\'' + jsArg(t.id) + '\',\'rejected\')">رفض</button></div></div>';
    }).join('') : '<div class="card ctr xs mut">لا يوجد فنيون مسجّلون بعد.</div>';
  } else if (S.adminTab === 'live') {
    h += '<div class="card stk"><strong class="sm">🗺️ خريطة الإسكندرية الحية</strong><div id="adminLiveMap" class="map-wrap tall"></div></div>' +
      '<div class="card stk"><strong class="sm">📜 سجل التوزيع والـ SLA (' + S.dispatchLog.length + ')</strong>' +
      (S.dispatchLog.slice(0, 20).map(function (l) { return '<div class="xs" style="border-bottom:1px solid var(--bd);padding:4px 0">[' + esc(l.t) + '] ' + esc(l.msg) + '</div>'; }).join('') || '<div class="xs mut">—</div>') + '</div>';
  } else if (S.adminTab === 'techs') {
    h += S.techs.length ? S.techs.map(function (t) {
      return '<div class="card stk"><div class="btw"><strong>' + esc(t.nm) + '</strong><span class="pill ' + (t.autoSuspended ? 'red' : (t.available === false ? 'warn' : 'ok')) + '">' + (t.autoSuspended ? 'موقوف تلقائياً' : (t.available === false ? 'مشغول' : 'متاح')) + '</span></div><div class="xs mut">' + esc(t.area) + ' • <span class="mono">' + esc(t.ph) + '</span> • ' + t.fee + ' ج.م</div><div class="row wrap">' +
        (t.autoSuspended ? '<button class="btn btn-ok btn-sm" onclick="var x=S.techs.find(function(z){return z.id===\'' + jsArg(t.id) + '\'});x.autoSuspended=false;saveAll();render();toast(\'✓ تم إعادة التفعيل\')">🔄 إعادة تفعيل</button>' : '') +
        '<button class="btn btn-soft btn-sm" onclick="openTechReviewsModal(\'' + jsArg(t.id) + '\')">⭐ التقييمات</button>' +
        '<button class="btn btn-red btn-sm" onclick="S.techs=S.techs.filter(function(z){return z.id!==\'' + jsArg(t.id) + '\'});saveAll();render()">🗑️</button></div></div>';
    }).join('') : '<div class="card ctr xs mut">لا يوجد فنيون.</div>';
  } else if (S.adminTab === 'tickets') {
    h += S.tickets.length ? S.tickets.map(function (tk) {
      return '<div class="card stk"><div class="btw"><strong>#' + esc(tk.id) + ' — ' + esc(tk.cl) + '</strong><span class="pill ' + (tk.st === 'closed' ? 'ok' : 'warn') + '">' + esc(tk.st) + '</span></div><div class="xs">' + esc(tk.msg) + '</div><div class="xs mut">📍 ' + esc(tk.ad) + '</div><div class="row"><input id="tkr_' + esc(tk.id) + '" class="inp" placeholder="اكتبي رد الإدارة..."><button class="btn btn-pri btn-sm" onclick="replyTicketAdmin(\'' + jsArg(tk.id) + '\')">إرسال</button></div></div>';
    }).join('') : '<div class="card ctr xs mut">لا توجد تذاكر.</div>';
  } else if (S.adminTab === 'clients') {
    h += '<div class="card stk"><strong class="sm">🚨 التنبيهات الأمنية (' + S.securityAlerts.length + ')</strong>' + (S.securityAlerts.map(function (a) { return '<div class="box-red xs">[' + esc(a.t) + '] ' + esc(a.cl) + ' — ' + esc(a.msg) + '</div>'; }).join('') || '<div class="xs mut">—</div>') + '</div>' +
      '<div class="card stk"><strong class="sm">👨‍👩‍👧 روابط أولياء الأمور (' + S.guardianLinks.length + ')</strong>' + (S.guardianLinks.map(function (l) { return '<div class="btw xs" style="border-bottom:1px solid var(--bd);padding:4px 0"><span>' + esc(l.childNm) + ' ⇄ ' + esc(l.guardianNm) + '</span><span class="pill ' + (l.st === 'verified_linked' ? 'ok' : 'warn') + '">' + (l.st === 'verified_linked' ? 'مرتبط ✓' : 'معلّق') + '</span></div>'; }).join('') || '<div class="xs mut">—</div>') + '</div>' +
      '<div class="card stk"><strong class="sm">👤 الحسابات المسجّلة (' + S.accounts.length + ')</strong>' + (S.accounts.map(function (a) { return '<div class="btw xs" style="border-bottom:1px solid var(--bd);padding:4px 0"><span>' + esc(a.nm) + ' (<span class="mono">' + esc(a.ph) + '</span>)</span><span class="pill ' + ageGroupLabel(a.ageGroup).cls + '">' + esc(ageGroupLabel(a.ageGroup).txt) + '</span></div>'; }).join('') || '<div class="xs mut">—</div>') + '</div>';
  } else if (S.adminTab === 'settings') {
    h += '<div class="card stk"><strong class="sm">✨ تكامل Gemini AI (للعملاء + تحليل الصور)</strong>' +
        '<label class="row xs"><input id="gemEn" type="checkbox" ' + (S.geminiCfg.enabled ? 'checked' : '') + '><span>تفعيل Gemini AI داخل شات العميل</span></label>' +
        '<input id="gemKey" class="inp mono" type="password" value="' + esc(S.geminiCfg.apiKey) + '" placeholder="Gemini API Key (AIza...)">' +
        '<input id="gemMod" class="inp mono" value="' + esc(S.geminiCfg.model || 'gemini-2.5-flash') + '" placeholder="gemini-2.5-flash">' +
        '<input id="gemPrx" class="inp mono" value="' + esc(S.geminiCfg.proxyUrl) + '" placeholder="رابط Worker Proxy (اختياري)">' +
        '<div class="g2"><button class="btn btn-ok btn-sm" onclick="S.geminiCfg={enabled:$(\'gemEn\').checked,apiKey:$(\'gemKey\').value.trim(),model:$(\'gemMod\').value.trim()||\'gemini-2.5-flash\',proxyUrl:$(\'gemPrx\').value.trim()};saveAll();toast(\'✅ تم حفظ Gemini AI\')">حفظ</button><button class="btn btn-cyan btn-sm" onclick="testGeminiConnection()">اختبار Gemini</button></div></div>' +
      '<div class="card stk"><strong class="sm">⏱️ إعدادات الـ SLA والدفع</strong>' +
        '<div class="g2"><label class="xs">مهلة القبول (ث)<input id="slaA" class="inp" type="number" value="' + S.slaCfg.acceptSec + '"></label><label class="xs">مهلة التحرك (ث)<input id="slaM" class="inp" type="number" value="' + S.slaCfg.moveSec + '"></label></div>' +
        '<div class="g2"><input id="pyVf" class="inp mono" value="' + esc(S.payCfg.vodafone) + '" placeholder="فودافون كاش"><input id="pyIp" class="inp mono" value="' + esc(S.payCfg.instapay) + '" placeholder="name@instapay"></div>' +
        '<input id="pyPm" class="inp mono" value="' + esc(S.payCfg.paymob) + '" placeholder="رابط الدفع الإلكتروني (اختياري)">' +
        '<button class="btn btn-pri btn-sm" onclick="S.slaCfg.acceptSec=Math.max(30,Number($(\'slaA\').value||300));S.slaCfg.moveSec=Math.max(30,Number($(\'slaM\').value||180));S.payCfg={cash:true,vodafone:$(\'pyVf\').value.trim(),instapay:$(\'pyIp\').value.trim(),paymob:$(\'pyPm\').value.trim()};saveAll();toast(\'✅ تم الحفظ\')">حفظ الـ SLA والدفع</button></div>' +
      '<div class="card stk"><strong class="sm">🔥 Firebase & ☁️ Cloudflare Worker</strong>' +
        '<input id="cfgFb" class="inp mono" value="' + esc(S.fbUrl) + '" placeholder="Firebase RTDB URL">' +
        '<input id="cfgWk" class="inp mono" value="' + esc(S.checkInCfg.workerUrl) + '" placeholder="Cloudflare Worker URL">' +
        '<input id="cfgTk" class="inp mono" type="password" value="' + esc(S.checkInCfg.workerToken) + '" placeholder="Worker Token (اختياري)">' +
        '<div class="g2"><button class="btn btn-ok btn-sm" onclick="S.fbUrl=$(\'cfgFb\').value.trim();S.checkInCfg.workerUrl=$(\'cfgWk\').value.trim();S.checkInCfg.workerToken=$(\'cfgTk\').value.trim();saveAll();syncAllFirebase()">حفظ ومزامنة</button><button class="btn btn-cyan btn-sm" onclick="pullFromFirebase(false)">سحب البيانات</button></div></div>' +
      '<div class="card stk"><strong class="sm">💾 النسخ الاحتياطي</strong><div class="g2"><button class="btn btn-soft btn-sm" onclick="exportFullJson()">⬇️ تصدير JSON</button><button class="btn btn-soft btn-sm" onclick="$(\'jsonFile\').click()">⬆️ استعادة</button></div></div>';
  } else {
    h += S.orders.length ? S.orders.map(function (o) {
      return '<div class="card stk"><div class="btw"><strong>#' + esc(o.id) + ' • ' + esc(o.svcNm) + '</strong><span class="pill ' + (STATUS_CLS[o.st] || '') + '">' + esc(STATUS_AR[o.st] || o.st) + '</span></div><div class="xs mut">' + esc(o.clNm) + ' • 👷 ' + esc(o.techNm) + '<br>📍 ' + esc(o.ad) + '</div></div>';
    }).join('') : '<div class="card ctr xs mut">لا توجد طلبات بعد.</div>';
  }

  h += '</div>';
  $('view').innerHTML = h;
  if (S.adminTab === 'live') {
    setTimeout(function () {
      var mk = S.techs.map(function (t) { return { lat: t.lat, lng: t.lng, color: t.autoSuspended ? '#ef4444' : '#10b981', lbl: t.nm.split(' ')[0] }; });
      S.orders.filter(function (o) { return o.st !== 'done' && o.st !== 'cancelled'; }).forEach(function (o) { mk.push({ lat: o.lat, lng: o.lng, color: '#ff3d00', lbl: '#' + o.id }); });
      createMap('adminLiveMap', { lat: 31.2156, lng: 29.9553, zoom: 12, markers: mk });
    }, 40);
  }
};

/* تحديث اللوجو وإعادة الرسم فوراً */
if ($('splashLogo')) $('splashLogo').innerHTML = logoSvg(144, true);
applyTheme();
render();

})();
