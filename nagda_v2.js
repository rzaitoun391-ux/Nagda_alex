'use strict';

// ============================================================================
// NAGDA V3.1 (نجدة) — nagda_v2.js
// محرك ترجمة شامل للـ 8 لغات على كل الشاشات + الحسابات + حماية القُصّر
// + المايك المصري + تصنيف الخطورة + ETA/OSRM + الهوية QR + خرائط GIS (OSM)
// ============================================================================

(function () {

if (!document.getElementById('v3PatchCss')) {
  var st = document.createElement('style');
  st.id = 'v3PatchCss';
  st.textContent = '.main{padding-bottom:156px !important}#csFab{padding:8px 12px !important;font-size:12px !important;box-shadow:0 6px 18px rgba(0,229,255,.26)}';
  document.head.appendChild(st);
}

// 1) تهيئة حالة النظام
function ensureV2State() {
  if (!S.authMode) S.authMode = 'register';
  if (!S.fbAuthCfg) S.fbAuthCfg = { apiKey: '', authDomain: '', projectId: '' };
  if (!Array.isArray(S.minorAlerts)) S.minorAlerts = [];
  if (!Array.isArray(S.visitNotifs)) S.visitNotifs = [];
  if (!S.gisCfg) S.gisCfg = { layer: 'demand', season: 'auto', svc: 'all' };
  if (!S.clMapView) S.clMapView = 'interactive';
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

window.canSeeTechPhone = function (o) {
  return !!(o && (o.st === 'accepted' || o.st === 'moving' || o.st === 'arrived' || o.st === 'in_progress' || o.st === 'done'));
};

var _origLoadV2 = window.loadAll;
window.loadAll = function () {
  if (_origLoadV2) _origLoadV2();
  ensureV2State();
};
ensureV2State();

var _v2SocialDraft = { provider: '', email: '', name: '' };
var _v2TriageImg = '';
var _v2LastTriageTxt = '';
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

// 2) محرك الترجمة الشامل لكل الشاشات بـ 8 لغات (ar, en, fr, de, es, it, tr, ru)
var V2_LANGS = {
  ar: { dir: 'rtl', nm: 'العربية', idx: 0 },
  en: { dir: 'ltr', nm: 'English', idx: 1 },
  fr: { dir: 'ltr', nm: 'Français', idx: 2 },
  de: { dir: 'ltr', nm: 'Deutsch', idx: 3 },
  es: { dir: 'ltr', nm: 'Español', idx: 4 },
  it: { dir: 'ltr', nm: 'Italiano', idx: 5 },
  tr: { dir: 'ltr', nm: 'Türkçe', idx: 6 },
  ru: { dir: 'ltr', nm: 'Русский', idx: 7 }
};

// مصفوفة الترجمات الشاملة: [ar, en, fr, de, es, it, tr, ru]
var V2_DICT = [
  ['لا يوجد اتصال بالإنترنت — وضع GIS أوفلاين + SMS مفعّل', 'No internet — Offline GIS + SMS active', 'Hors ligne — Mode SIG hors ligne + SMS actif', 'Kein Internet — Offline-GIS + SMS aktiv', 'Sin internet — GIS sin conexión + SMS activo', 'Nessuna connessione — GIS offline + SMS attivo', 'İnternet yok — Çevrimdışı GIS + SMS aktif', 'Нет сети — Офлайн ГИС + SMS активен'],
  ['طوارئ الإسكندرية 24/7', 'Alexandria 24/7 Emergency', 'Urgences Alexandrie 24/7', 'Alexandria 24/7 Notdienst', 'Emergencias Alejandría 24/7', 'Emergenze Alessandria 24/7', 'İskenderiye 24/7 Acil', 'Экстренная помощь Александрии 24/7'],
  ['اضغط للتخطي', 'Tap to skip', 'Appuyez pour passer', 'Tippen zum Überspringen', 'Toca para omitir', 'Tocca per saltare', 'Geçmek için dokunun', 'Нажмите, чтобы пропустить'],
  ['عميل / ولي أمر / قاصر محمي', 'Client / Guardian / Protected Minor', 'Client / Tuteur / Mineur protégé', 'Kunde / Vormund / Geschützter Minderjähriger', 'Cliente / Tutor / Menor protegido', 'Cliente / Tutore / Minore protetto', 'Müşteri / Veli / Korumalı Çocuk', 'Клиент / Опекун / Подросток'],
  ['خدمة العملاء والإدارة (خاص)', 'Customer Care & Admin (Private)', 'Service client et Admin (Privé)', 'Kundendienst & Admin (Privat)', 'Atención al cliente y Admin', 'Assistenza e Admin (Privato)', 'Müşteri Hizmetleri ve Yönetim', 'Поддержка и Админ (Приватно)'],
  ['فني معتمد', 'Verified Technician', 'Technicien certifié', 'Geprüfter Techniker', 'Técnico verificado', 'Tecnico certificato', 'Onaylı Teknisyen', 'Проверенный мастер'],
  ['تسجيل جديد (أول مرة)', 'New Account', 'Nouveau compte', 'Registrieren', 'Cuenta nueva', 'Nuovo account', 'Yeni Kayıt', 'Регистрация'],
  ['لديّ حساب (دخول)', 'Sign In', 'Connexion', 'Anmelden', 'Iniciar sesión', 'Accedi', 'Giriş Yap', 'Войти'],
  ['تسجيل عميل جديد (جميع البيانات إلزامية)', 'New Client Registration (All fields required)', 'Inscription client (Champs obligatoires)', 'Kundenregistrierung (Alle Felder Pflicht)', 'Registro de cliente (Todos obligatorios)', 'Registrazione cliente (Campi obbligatori)', 'Yeni Müşteri Kaydı (Tüm alanlar zorunlu)', 'Регистрация клиента (все поля обязательны)'],
  ['تسجيل فني جديد (جميع البيانات إلزامية)', 'New Technician Registration (All required)', 'Inscription technicien (Obligatoire)', 'Techniker-Registrierung (Alle Pflicht)', 'Registro de técnico (Todos obligatorios)', 'Registrazione tecnico (Obbligatorio)', 'Yeni Teknisyen Kaydı (Zorunlu)', 'Регистрация мастера (все поля обязательны)'],
  ['تسجيل دخول العميل', 'Client Sign In', 'Connexion client', 'Kunden-Login', 'Acceso cliente', 'Accesso cliente', 'Müşteri Girişi', 'Вход для клиента'],
  ['تسجيل دخول الفني', 'Technician Sign In', 'Connexion technicien', 'Techniker-Login', 'Acceso técnico', 'Accesso tecnico', 'Teknisyen Girişi', 'Вход для мастера'],
  ['إعداد حساب الإدارة (مرة واحدة)', 'Admin Setup (One-time)', 'Configuration Admin', 'Admin-Einrichtung', 'Configuración de Admin', 'Configurazione Admin', 'Yönetici Kurulumu', 'Настройка админа'],
  ['دخول لوحة الإدارة', 'Admin Panel Sign In', 'Connexion panneau Admin', 'Admin-Bereich Login', 'Acceso panel Admin', 'Accesso pannello Admin', 'Yönetici Paneli Girişi', 'Вход в админ-панель'],
  ['إنشاء وقفل الحساب', 'Create & Lock Account', 'Créer et verrouiller', 'Erstellen & Sperren', 'Crear y bloquear', 'Crea e blocca', 'Oluştur ve Kilitle', 'Создать и защитить'],
  ['الاسم الكامل الرباعي', 'Full Legal Name (4 parts)', 'Nom complet', 'Vollständiger Name', 'Nombre completo', 'Nome completo', 'Tam Ad Soyad', 'Полное имя'],
  ['البريد الإلكتروني', 'Email Address', 'Adresse e-mail', 'E-Mail-Adresse', 'Correo electrónico', 'Indirizzo email', 'E-posta Adresi', 'Эл. почта'],
  ['تأكيد كلمة المرور', 'Confirm Password', 'Confirmer le mot de passe', 'Passwort bestätigen', 'Confirmar contraseña', 'Conferma password', 'Şifreyi Onayla', 'Повторите пароль'],
  ['كلمة المرور', 'Password', 'Mot de passe', 'Passwort', 'Contraseña', 'Password', 'Şifre', 'Пароль'],
  ['تحديث رقم الهاتف', 'Update Phone Number', 'Modifier le numéro', 'Telefonnummer ändern', 'Actualizar teléfono', 'Aggiorna telefono', 'Telefonu Güncelle', 'Обновить телефон'],
  ['تعديل رقم الهاتف', 'Update Phone', 'Changer téléphone', 'Telefon ändern', 'Cambiar teléfono', 'Cambia telefono', 'Telefon Güncelle', 'Изменить номер'],
  ['رقم الهاتف', 'Phone Number', 'Numéro de téléphone', 'Telefonnummer', 'Número de teléfono', 'Numero di telefono', 'Telefon Numarası', 'Номер телефона'],
  ['الرقم القومي المصري', 'Egyptian National ID', 'Carte nationale égyptienne', 'Ägyptische ID-Nummer', 'ID Nacional Egipcio', 'ID Nazionale Egiziano', 'Mısır Kimlik No', 'Египетский ID'],
  ['رسوم المعاينة', 'Inspection Fee', 'Frais d’inspection', 'Anfahrtsgebühr', 'Tarifa de inspección', 'Tariffa di sopralluogo', 'Keşif Ücreti', 'Стоимость выезда'],
  ['مستندات التوثيق الإلزامية', 'Mandatory Verification Docs', 'Documents de vérification', 'Pflicht-Nachweise', 'Documentos obligatorios', 'Documenti obbligatori', 'Zorunlu Doğrulama Belgeleri', 'Обязательные документы'],
  ['تأكيد التسجيل وفتح الحساب', 'Complete Registration', 'Finaliser l’inscription', 'Registrierung abschließen', 'Completar registro', 'Completa registrazione', 'Kaydı Tamamla', 'Завершить регистрацию'],
  ['تحديد موقعي بالـ GPS الآن', 'Detect My GPS Now', 'Détecter mon GPS', 'GPS jetzt ermitteln', 'Detectar mi GPS', 'Rileva il mio GPS', 'GPS Konumumu Bul', 'Определить мой GPS'],
  ['تحديد موقعي GPS', 'Detect GPS', 'Mon GPS', 'GPS finden', 'Mi GPS', 'Trova GPS', 'GPS Bul', 'Мой GPS'],
  ['تعديل العنوان', 'Edit Address', 'Modifier l’adresse', 'Adresse ändern', 'Editar dirección', 'Modifica indirizzo', 'Adresi Düzenle', 'Изменить адрес'],
  ['تثبيت التطبيق', 'Install App', 'Installer l’app', 'App installieren', 'Instalar app', 'Installa app', 'Uygulamayı Yükle', 'Установить'],
  ['عن التطبيق', 'About App', 'À propos', 'Über die App', 'Acerca de', 'Info app', 'Hakkında', 'О приложении'],
  ['تسجيل خروج / تبديل', 'Sign Out / Switch', 'Déconnexion / Changer', 'Abmelden / Wechseln', 'Salir / Cambiar', 'Esci / Cambia', 'Çıkış / Değiştir', 'Выход / Смена'],
  ['نوع الموقع', 'Building Type', 'Type de lieu', 'Gebäudetyp', 'Tipo de lugar', 'Tipo edificio', 'Bina Tipi', 'Тип здания'],
  ['اسم المنطقة', 'District / Area', 'Quartier / Zone', 'Stadtteil', 'Zona / Barrio', 'Quartiere', 'Bölge Adı', 'Район'],
  ['اسم الشارع', 'Street Name', 'Nom de la rue', 'Straßenname', 'Nombre de calle', 'Nome via', 'Sokak Adı', 'Улица'],
  ['رقم العقار', 'Building No.', 'N° bâtiment', 'Hausnummer', 'N° edificio', 'N° civico', 'Bina No', 'Дом №'],
  ['علامة مميزة', 'Landmark', 'Point de repère', 'Orientierungspunkt', 'Referencia', 'Punto di riferimento', 'Tarif Noktası', 'Ориентир'],
  ['عمارة سكنية', 'Residential Building', 'Immeuble résidentiel', 'Wohnhaus', 'Edificio residencial', 'Condominio', 'Apartman', 'Жилой дом'],
  ['اسم ولي الأمر المسؤول', 'Responsible Guardian Name', 'Nom du tuteur', 'Name des Vormunds', 'Nombre del tutor', 'Nome del tutore', 'Veli Adı', 'Имя опекуна'],
  ['هاتف ولي الأمر', 'Guardian Phone', 'Tél. du tuteur', 'Vormund Telefon', 'Tel. del tutor', 'Tel. tutore', 'Veli Telefonu', 'Тел. опекуна'],
  ['إيميل ولي الأمر', 'Guardian Email', 'E-mail du tuteur', 'Vormund E-Mail', 'Email del tutor', 'Email tutore', 'Veli E-postası', 'Email опекуна'],
  ['نظام حماية القُصّر', 'Minors Protection System', 'Protection des mineurs', 'Jugendschutzsystem', 'Protección de menores', 'Protezione minori', 'Çocuk Koruma Sistemi', 'Защита несовершеннолетних'],
  ['طلب آمن للقاصر (Safe Request)', 'Safe Request for Minors', 'Demande sécurisée mineur', 'Sicherer Auftrag (Minderj.)', 'Solicitud segura menor', 'Richiesta sicura minori', 'Güvenli Çocuk Talebi', 'Безопасный запрос'],
  ['طلب آمن للقاصر', 'Safe Minor Request', 'Demande mineur', 'Sicherer Auftrag', 'Solicitud menor', 'Richiesta minori', 'Güvenli Talep', 'Безопасный запрос'],
  ['اطلب بصوتك (مصري)', 'Voice Request', 'Demande vocale', 'Sprachanfrage', 'Pedido por voz', 'Richiesta vocale', 'Sesli Talep', 'Голосовой запрос'],
  ['تصنيف خطورة الحالة تلقائياً', 'Auto Severity Triage', 'Évaluation auto du risque', 'Automatische Risikostufe', 'Evaluación de gravedad', 'Valutazione gravità', 'Otomatik Risk Analizi', 'Автооценка риска'],
  ['تصنيف خطورة الحالة', 'Severity Triage', 'Niveau de risque', 'Risikoprüfung', 'Nivel de riesgo', 'Valuta rischio', 'Risk Sınıflandırma', 'Оценка риска'],
  ['اطلب خدمة طوارئ (توجيه بأسرع وصول ETA)', 'Request Emergency Service (Fastest ETA)', 'Demander une urgence (ETA rapide)', 'Notdienst anfordern (Schnellste ETA)', 'Pedir emergencia (ETA rápido)', 'Richiedi emergenza (ETA rapido)', 'Acil Servis Çağır (En Hızlı ETA)', 'Вызвать службу (Быстрый ETA)'],
  ['خطوط الطوارئ الرسمية في مصر', 'Egypt Official Emergency Hotlines', 'Numéros d’urgence Égypte', 'Notrufnummern Ägypten', 'Emergencias oficiales Egipto', 'Numeri emergenza Egitto', 'Mısır Resmi Acil Hatları', 'Экстренные номера Египта'],
  ['نظام دعم القرار المكاني (GIS — الإسكندرية)', 'Spatial Decision Support (GIS — Alexandria)', 'Aide à la décision SIG (Alexandrie)', 'GIS-Entscheidungssystem (Alexandria)', 'Soporte espacial GIS (Alejandría)', 'Supporto spaziale GIS (Alessandria)', 'Mekansal Karar Sistemi (GIS)', 'ГИС-аналитика (Александрия)'],
  ['نموذج محاكاة تجريبي (Simulation):', 'Demo Simulation Model:', 'Modèle de simulation :', 'Demo-Simulationsmodell:', 'Modelo de simulación:', 'Modello di simulazione:', 'Demo Simülasyon Modeli:', 'Демо-модель симуляции:'],
  ['الأرقام مبدئية للعرض الأكاديمي وتتحدّث تلقائياً مع الطلبات الحقيقية.', 'Baseline academic simulation data, auto-updated with live orders.', 'Données de démonstration mises à jour avec les vraies demandes.', 'Simulationsdaten, automatisch aktualisiert durch echte Aufträge.', 'Datos de simulación actualizados automáticamente con pedidos reales.', 'Dati simulati aggiornati automaticamente con gli ordini reali.', 'Simülasyon verileri gerçek siparişlerle otomatik güncellenir.', 'Демо-данные обновляются автоматически с реальными заказами.'],
  ['التنبؤ وتمركز الفنيين', 'Demand & Tech Hubs', 'Prévision & Hubs', 'Bedarf & Standorte', 'Demanda y bases', 'Domanda e basi', 'Talep ve Merkezler', 'Прогноз и базы'],
  ['مؤشر موثوقية المناطق', 'Area Reliability Index', 'Fiabilité par zone', 'Zuverlässigkeitsindex', 'Fiabilidad por zona', 'Affidabilità aree', 'Bölge Güvenilirliği', 'Надежность районов'],
  ['نقاط تمركز الفنيين المقترحة:', 'Recommended Tech Hubs:', 'Points de déploiement suggérés :', 'Empfohlene Techniker-Standorte:', 'Puntos recomendados de técnicos:', 'Punti consigliati per tecnici:', 'Önerilen Teknisyen Noktaları:', 'Рекомендуемые базы мастеров:'],
  ['تجهيز بيانات العرض الجامعي', 'Demo Presentation Data', 'Données de démonstration', 'Demo-Daten laden', 'Datos de demostración', 'Dati dimostrativi', 'Sunum Demo Verileri', 'Демо-данные для показа'],
  ['يضيف 5 فنيين معتمدين بأكواد QR في مناطق الإسكندرية (سموحة، سيدي جابر، ميامي، سان ستيفانو، أبيس) لتجربة الـ ETA ومسار OSRM فوراً.', 'Adds 5 verified technicians with QR codes across Alexandria to test ETA & OSRM routing immediately.', 'Ajoute 5 techniciens vérifiés avec QR à Alexandrie pour tester ETA et OSRM.', 'Fügt 5 geprüfte Techniker mit QR in Alexandria für ETA & OSRM hinzu.', 'Agrega 5 técnicos verificados con QR en Alejandría para probar ETA y OSRM.', 'Aggiunge 5 tecnici verificati con QR ad Alessandria per testare ETA e OSRM.', 'ETA ve OSRM testi için İskenderiye’de QR’lı 5 onaylı teknisyen ekler.', 'Добавляет 5 проверенных мастеров с QR в Александрии для теста ETA и OSRM.'],
  ['تعبئة فنيين للعرض', 'Load Demo Techs', 'Charger techniciens démo', 'Demo-Techniker laden', 'Cargar técnicos demo', 'Carica tecnici demo', 'Demo Ustaları Yükle', 'Загрузить мастеров'],
  ['مسح التجريبي', 'Clear Demo', 'Effacer démo', 'Demo löschen', 'Borrar demo', 'Elimina demo', 'Demoyu Sil', 'Удалить демо'],
  ['الهوية الرقمية الموثوقة للفني', 'Verified Technician Digital ID', 'Identité numérique du technicien', 'Digitale Techniker-ID', 'ID digital del técnico', 'ID digitale del tecnico', 'Onaylı Teknisyen Dijital Kimliği', 'Цифровой ID мастера'],
  ['موثّق بالرقم القومي من نجدة', 'ID-Verified by NAGDA', 'Vérifié par NAGDA', 'Von NAGDA geprüft', 'Verificado por NAGDA', 'Verificato da NAGDA', 'NAGDA Kimlik Onaylı', 'Проверен NAGDA'],
  ['المساعد الصوتي (اللهجة المصرية)', 'Voice Assistant (Egyptian Arabic)', 'Assistant vocal', 'Sprachassistent', 'Asistente de voz', 'Assistente vocale', 'Sesli Asistan', 'Голосовой помощник'],
  ['اضغطي ضغطة واحدة سريعة على الميكروفون واتكلمي بالمصري، أو جرّبي الأمثلة الجاهزة.', 'Tap the mic once and speak, or try the quick samples below.', 'Appuyez une fois sur le micro ou essayez un exemple.', 'Tippe einmal auf das Mikrofon oder teste ein Beispiel.', 'Toca el micrófono una vez o prueba un ejemplo.', 'Tocca il microfono una volta o prova un esempio.', 'Mikrofona bir kez dokunun veya örnekleri deneyin.', 'Нажмите на микрофон или выберите пример ниже.'],
  ['أمثلة سريعة للتجربة باللهجة المصرية:', 'Quick test samples:', 'Exemples rapides :', 'Schnellbeispiele:', 'Ejemplos rápidos:', 'Esempi rapidi:', 'Hızlı test örnekleri:', 'Быстрые примеры:'],
  ['جاهز للاستماع', 'Ready to listen', 'Prêt à écouter', 'Bereit zuzuhören', 'Listo para escuchar', 'Pronto ad ascoltare', 'Dinlemeye hazır', 'Готов слушать'],
  ['اشرحي المشكلة (أو ارفعي صورة العطل) لتصنيف الخطورة فوراً.', 'Describe the issue (or upload a photo) for instant severity triage.', 'Décrivez le problème ou ajoutez une photo.', 'Beschreibe das Problem oder lade ein Foto hoch.', 'Describe el problema o sube una foto.', 'Descrivi il problema o carica una foto.', 'Sorunu açıklayın veya fotoğraf ekleyin.', 'Опишите проблему или загрузите фото.'],
  ['إرفاق صورة العطل', 'Attach Photo', 'Joindre photo', 'Foto anhängen', 'Adjuntar foto', 'Allega foto', 'Fotoğraf Ekle', 'Прикрепить фото'],
  ['تحليل وتصنيف الخطورة الآن', 'Analyze & Classify Now', 'Analyser maintenant', 'Jetzt analysieren', 'Analizar ahora', 'Analizza ora', 'Şimdi Analiz Et', 'Анализировать сейчас'],
  ['خطر مباشر — تسرب غاز', 'CRITICAL — Gas Leak', 'CRITIQUE — Fuite de gaz', 'KRITISCH — Gasleck', 'CRÍTICO — Fuga de gas', 'CRITICO — Fuga di gas', 'KRİTİK — Gaz Kaçağı', 'ОПАСНО — Утечка газа'],
  ['خطر مباشر — حريق / دخان', 'CRITICAL — Fire / Smoke', 'CRITIQUE — Incendie', 'KRITISCH — Feuer / Rauch', 'CRÍTICO — Incendio', 'CRITICO — Incendio', 'KRİTİK — Yangın', 'ОПАСНО — Пожар / Дым'],
  ['خطر مباشر — خطر كهربائي', 'CRITICAL — Electrical Hazard', 'CRITIQUE — Risque électrique', 'KRITISCH — Stromgefahr', 'CRÍTICO — Riesgo eléctrico', 'CRITICO — Rischio elettrico', 'KRİTİK — Elektrik Tehlikesi', 'ОПАСНО — Удар током'],
  ['يحتاج فني عاجل', 'Urgent Technician Needed', 'Technicien urgent', 'Dringender Techniker', 'Técnico urgente', 'Tecnico urgente', 'Acil Teknisyen Gerekli', 'Нужен срочный мастер'],
  ['صيانة عادية', 'Routine Maintenance', 'Maintenance normale', 'Normale Wartung', 'Mantenimiento normal', 'Manutenzione ordinaria', 'Normal Bakım', 'Обычный ремонт'],
  ['بانتظار موافقة ولي الأمر', 'Awaiting Guardian Approval', 'En attente du tuteur', 'Wartet auf Vormund', 'Esperando tutor', 'In attesa del tutore', 'Veli Onayı Bekleniyor', 'Ожидает опекуна'],
  ['وصل الفني للموقع', 'Technician Arrived', 'Technicien arrivé', 'Techniker angekommen', 'Técnico llegó', 'Tecnico arrivato', 'Teknisyen Geldi', 'Мастер прибыл'],
  ['جاري تنفيذ الخدمة', 'Service In Progress', 'Service en cours', 'Arbeit läuft', 'En progreso', 'In corso', 'Hizmet Sürüyor', 'В процессе'],
  ['بانتظار القبول', 'Pending Acceptance', 'En attente', 'Wartet auf Annahme', 'Pendiente', 'In attesa', 'Onay Bekliyor', 'Ожидает'],
  ['في الطريق', 'On The Way', 'En route', 'Unterwegs', 'En camino', 'In arrivo', 'Yolda', 'В пути'],
  ['مقبول', 'Accepted', 'Accepté', 'Angenommen', 'Aceptado', 'Accettato', 'Kabul Edildi', 'Принят'],
  ['منتهي', 'Completed', 'Terminé', 'Abgeschlossen', 'Completado', 'Completato', 'Tamamlandı', 'Завершен'],
  ['ملغي', 'Cancelled', 'Annulé', 'Storniert', 'Cancelado', 'Annullato', 'İptal', 'Отменен'],
  ['غير مسند', 'Unassigned', 'Non assigné', 'Nicht zugewiesen', 'Sin asignar', 'Non assegnato', 'Atanmadı', 'Не назначен'],
  ['كاش عند الزيارة', 'Cash on Visit', 'Espèces', 'Barzahlung', 'Efectivo', 'Contanti', 'Nakit', 'Наличные'],
  ['فودافون كاش', 'Vodafone Cash', 'Vodafone Cash', 'Vodafone Cash', 'Vodafone Cash', 'Vodafone Cash', 'Vodafone Cash', 'Vodafone Cash'],
  ['إنستاباي', 'InstaPay', 'InstaPay', 'InstaPay', 'InstaPay', 'InstaPay', 'InstaPay', 'InstaPay'],
  ['دفع إلكتروني', 'Online Payment', 'Paiement en ligne', 'Online-Zahlung', 'Pago en línea', 'Pagamento online', 'Online Ödeme', 'Онлайн-оплата'],
  ['ذروة مزدحم', 'Heavy Traffic', 'Trafic dense', 'Starker Verkehr', 'Tráfico intenso', 'Traffico intenso', 'Yoğun Trafik', 'Пробки'],
  ['حركة متوسطة', 'Moderate Traffic', 'Trafic modéré', 'Mäßiger Verkehr', 'Tráfico moderado', 'Traffico moderato', 'Orta Trafik', 'Средний трафик'],
  ['طريق سالك', 'Clear Road', 'Route fluide', 'Freie Fahrt', 'Vía libre', 'Strada libera', 'Açık Yol', 'Свободно'],
  ['سباكة طوارئ', 'Emergency Plumbing', 'Plomberie', 'Klempner', 'Fontanería', 'Idraulico', 'Tesisatçı', 'Сантехник'],
  ['كهرباء طوارئ', 'Emergency Electrical', 'Électricité', 'Elektriker', 'Electricidad', 'Elettricista', 'Elektrikçi', 'Электрик'],
  ['فتح أقفال', 'Locksmith', 'Serrurier', 'Schlüsseldienst', 'Cerrajería', 'Fabbro', 'Çilingir', 'Вскрытие замков'],
  ['تكييف وتبريد', 'AC & Cooling', 'Climatisation', 'Klimaanlage', 'Aire Acond.', 'Climatizzatore', 'Klima', 'Кондиционер'],
  ['طوارئ طرق', 'Roadside Rescue', 'Dépannage route', 'Pannenhilfe', 'Asistencia vial', 'Soccorso stradale', 'Yol Yardım', 'Помощь на дороге'],
  ['الإسعاف', 'Ambulance', 'Ambulance', 'Rettungsdienst', 'Ambulancia', 'Ambulanza', 'Ambulans', 'Скорая'],
  ['طوارئ الغاز', 'Gas Emergency', 'Urgence Gaz', 'Gas-Notruf', 'Urgencia Gas', 'Emergenza Gas', 'Gaz Acil', 'Газ'],
  ['طوارئ الكهرباء', 'Power Emergency', 'Urgence Élec.', 'Strom-Notruf', 'Urgencia Luz', 'Emergenza Luce', 'Elektrik Acil', 'Электросети'],
  ['طوارئ المياه', 'Water Emergency', 'Urgence Eau', 'Wasser-Notruf', 'Urgencia Agua', 'Emergenza Acqua', 'Su Acil', 'Водоканал'],
  ['المطافئ', 'Fire Dept', 'Pompiers', 'Feuerwehr', 'Bomberos', 'Vigili del fuoco', 'İtfaiye', 'Пожарные'],
  ['النجدة', 'Police', 'Police', 'Polizei', 'Policía', 'Polizia', 'Polis', 'Полиция'],
  ['المرور', 'Traffic Police', 'Circulation', 'Verkehrspolizei', 'Tráfico', 'Polizia stradale', 'Trafik', 'ГИБДД'],
  ['تأكيد الطلب الآن', 'Confirm Order Now', 'Confirmer maintenant', 'Jetzt bestätigen', 'Confirmar pedido', 'Conferma ordine', 'Siparişi Onayla', 'Подтвердить заказ'],
  ['إرسال لموافقة ولي الأمر', 'Send to Guardian', 'Envoyer au tuteur', 'An Vormund senden', 'Enviar al tutor', 'Invia al tutore', 'Veliye Gönder', 'Отправить опекуну'],
  ['الأسرع (ETA)', 'Fastest (ETA)', 'Plus rapide (ETA)', 'Schnellster (ETA)', 'Más rápido (ETA)', 'Più veloce (ETA)', 'En Hızlı (ETA)', 'Быстрейший (ETA)'],
  ['اختاري فني', 'Choose Tech', 'Choisir technicien', 'Techniker wählen', 'Elegir técnico', 'Scegli tecnico', 'Usta Seç', 'Выбрать мастера'],
  ['وصفي المشكلة...', 'Describe the issue...', 'Décrivez le problème...', 'Problem beschreiben...', 'Describe el problema...', 'Descrivi il problema...', 'Sorunu açıklayın...', 'Опишите проблему...'],
  ['رقم هاتف الفني يظهر بعد القبول.', 'Technician phone appears after acceptance.', 'Le numéro apparaît après acceptation.', 'Telefonnummer erscheint nach Annahme.', 'El teléfono aparece tras aceptar.', 'Il numero appare dopo l’accettazione.', 'Numara onaydan sonra görünür.', 'Телефон появится после принятия.'],
  ['لا توجد طلبات مسجّلة حتى الآن.', 'No orders yet.', 'Aucune commande.', 'Noch keine Aufträge.', 'Sin pedidos aún.', 'Nessun ordine.', 'Henüz sipariş yok.', 'Заказов пока нет.'],
  ['لا توجد طلبات قُصّر مرتبطة بك حالياً.', 'No linked minor orders right now.', 'Aucune demande mineur.', 'Keine Minderjährigen-Aufträge.', 'Sin pedidos de menores.', 'Nessun ordine minori.', 'Bağlı çocuk talebi yok.', 'Запросов подростков нет.'],
  ['لا توجد طلبات مسندة لك حالياً.', 'No assigned orders right now.', 'Aucune mission en cours.', 'Keine zugewiesenen Aufträge.', 'Sin pedidos asignados.', 'Nessun ordine assegnato.', 'Atanmış sipariş yok.', 'Назначенных заказов нет.'],
  ['لا يوجد فنيون معتمدون حالياً (يمكن إضافة بيانات العرض من إعدادات الإدارة).', 'No verified technicians yet (load Demo Data from Admin Settings).', 'Aucun technicien (chargez les données démo dans Admin).', 'Keine Techniker (Demo-Daten in Admin-Einstellungen laden).', 'Sin técnicos aún (carga datos demo en Admin).', 'Nessun tecnico (carica dati demo da Admin).', 'Henüz onaylı usta yok (Yönetimden Demo Yükleyin).', 'Нет мастеров (загрузите демо в настройках Админа).'],
  ['أقرّ بحضور شخص بالغ مسؤول مع القاصر طوال الزيارة', 'I confirm an adult will be present during the entire visit', 'Je confirme la présence d’un adulte pendant la visite', 'Ich bestätige die Anwesenheit eines Erwachsenen', 'Confirmo la presencia de un adulto durante la visita', 'Confermo la presenza di un adulto durante la visita', 'Ziyaret boyunca bir yetişkinin bulunacağını onaylıyorum', 'Подтверждаю присутствие взрослого во время визита'],
  ['حسابك قيد مراجعة وموافقة الإدارة', 'Account Pending Admin Approval', 'Compte en attente d’approbation', 'Wartet auf Admin-Freigabe', 'Cuenta pendiente de aprobación', 'In attesa di approvazione', 'Hesap Yönetici Onayı Bekliyor', 'Ожидает одобрения админа'],
  ['لم تتم الموافقة على الحساب', 'Account Not Approved', 'Compte non approuvé', 'Konto nicht genehmigt', 'Cuenta no aprobada', 'Account non approvato', 'Hesap Onaylanmadı', 'Аккаунт не одобрен'],
  ['لا يمكنك الدخول إلا بعد موافقة الإدارة من قسم «التوثيق».', 'Access opens after Admin approval in the Verify tab.', 'Accès ouvert après approbation Admin.', 'Zugang erst nach Admin-Freigabe.', 'Acceso tras aprobación del Admin.', 'Accesso dopo approvazione Admin.', 'Yönetici onayından sonra erişim açılır.', 'Доступ откроется после одобрения админом.'],
  ['بوابة الفني', 'Technician Portal', 'Portail technicien', 'Techniker-Portal', 'Portal técnico', 'Portale tecnico', 'Teknisyen Portalı', 'Кабинет мастера'],
  ['لوحة الإدارة', 'Admin Panel', 'Panneau Admin', 'Admin-Panel', 'Panel Admin', 'Pannello Admin', 'Yönetim Paneli', 'Админ-панель'],
  ['GIS التنبؤ والموثوقية', 'GIS Forecast & KPI', 'SIG Prévision', 'GIS Prognose', 'GIS Pronóstico', 'GIS Previsioni', 'GIS Tahmin', 'ГИС Прогноз'],
  ['تتبع مباشر', 'Live Tracking', 'Suivi en direct', 'Live-Tracking', 'Seguimiento', 'Live Tracking', 'Canlı Takip', 'Онлайн-карта'],
  ['عملاء وأمان', 'Clients & Safety', 'Clients & Sécurité', 'Kunden & Schutz', 'Clientes y Seg.', 'Clienti e Sicur.', 'Müşteriler', 'Клиенты'],
  ['خدمة العملاء', 'Support', 'Support', 'Support', 'Soporte', 'Supporto', 'Destek', 'Поддержка'],
  ['اللغة والمظهر', 'Language & Theme', 'Langue & Thème', 'Sprache & Design', 'Idioma y tema', 'Lingua e tema', 'Dil ve Tema', 'Язык и тема'],
  ['تبديل الحساب', 'Switch Account', 'Changer de compte', 'Konto wechseln', 'Cambiar cuenta', 'Cambia account', 'Hesap Değiştir', 'Сменить аккаунт'],
  ['إشعارات الزيارة', 'Visit Notifications', 'Notifications de visite', 'Besuchs-Meldungen', 'Avisos de visita', 'Notifiche visita', 'Ziyaret Bildirimleri', 'Уведомления визита'],
  ['تنبيهات الخطر الفوري', 'Critical Danger Alerts', 'Alertes danger critique', 'Gefahrenmeldungen', 'Alertas de peligro', 'Avvisi di pericolo', 'Acil Tehlike Uyarıları', 'Сигналы опасности'],
  ['حفظ إعدادات Firebase Auth', 'Save Firebase Auth', 'Enregistrer Firebase', 'Firebase speichern', 'Guardar Firebase', 'Salva Firebase', 'Firebase Kaydet', 'Сохранить Firebase'],
  ['تحديث الحالة', 'Refresh Status', 'Actualiser', 'Aktualisieren', 'Actualizar', 'Aggiorna', 'Durumu Yenile', 'Обновить статус'],
  ['تحقق يدوي', 'Manual Verify', 'Vérif. manuelle', 'Manuell prüfen', 'Verif. manual', 'Verifica manuale', 'Manuel Doğrula', 'Проверить код'],
  ['الرئيسية', 'Home', 'Accueil', 'Start', 'Inicio', 'Home', 'Ana Sayfa', 'Главная'],
  ['الخريطة', 'Map', 'Carte', 'Karte', 'Mapa', 'Mappa', 'Harita', 'Карта'],
  ['الفنيون', 'Techs', 'Techniciens', 'Techniker', 'Técnicos', 'Tecnici', 'Ustalar', 'Мастера'],
  ['طلباتي', 'Orders', 'Commandes', 'Aufträge', 'Pedidos', 'Ordini', 'Siparişler', 'Заказы'],
  ['ولي الأمر', 'Guardian', 'Tuteur', 'Vormund', 'Tutor', 'Tutore', 'Veli', 'Опекун'],
  ['حسابي', 'Account', 'Compte', 'Konto', 'Cuenta', 'Account', 'Hesap', 'Аккаунт'],
  ['الطلبات', 'Orders', 'Commandes', 'Aufträge', 'Pedidos', 'Ordini', 'Siparişler', 'Заказы'],
  ['توثيق', 'Verify', 'Vérifier', 'Prüfen', 'Verificar', 'Verifica', 'Onay', 'Проверка'],
  ['تذاكر', 'Tickets', 'Tickets', 'Tickets', 'Tickets', 'Ticket', 'Talepler', 'Тикеты'],
  ['الإعدادات', 'Settings', 'Paramètres', 'Einstellungen', 'Ajustes', 'Impostazioni', 'Ayarlar', 'Настройки'],
  ['تفاعلية', 'Interactive', 'Interactive', 'Interaktiv', 'Interactiva', 'Interattiva', 'Etkileşimli', 'Карта'],
  ['جوجل', 'Google', 'Google', 'Google', 'Google', 'Google', 'Google', 'Google'],
  ['ذكاء GIS', 'GIS AI', 'SIG IA', 'GIS KI', 'GIS IA', 'GIS IA', 'GIS AI', 'ГИС ИИ'],
  ['اطمئنان', 'Check-In', 'Sécurité', 'Schutz', 'Alerta', 'Sicurezza', 'Güvenlik', 'Таймер'],
  ['أهلاً يا', 'Welcome,', 'Bienvenue,', 'Willkommen,', 'Hola,', 'Ciao,', 'Hoş geldin,', 'Привет,'],
  ['المنطقة', 'District', 'Zone', 'Bezirk', 'Zona', 'Zona', 'Bölge', 'Район'],
  ['الطلب', 'Demand', 'Demande', 'Bedarf', 'Demanda', 'Domanda', 'Talep', 'Спрос'],
  ['الموثوقية', 'Reliability', 'Fiabilité', 'Zuverläss.', 'Fiabilidad', 'Affidabilità', 'Güvenilir.', 'Надежн.'],
  ['القبول', 'Accept', 'Accept.', 'Annahme', 'Acept.', 'Accett.', 'Kabul', 'Прием'],
  ['أول زيارة', '1st Fix', '1re visite', '1. Besuch', '1ª visita', '1ª visita', 'İlk Çözüm', 'С 1 визита'],
  ['اختياري', 'Optional', 'Optionnel', 'Optional', 'Opcional', 'Opzionale', 'İsteğe bağlı', 'Необяз.'],
  ['موافقة', 'Approve', 'Approuver', 'Genehmigen', 'Aprobar', 'Approva', 'Onayla', 'Одобрить'],
  ['رفض', 'Reject', 'Refuser', 'Ablehnen', 'Rechazar', 'Rifiuta', 'Reddet', 'Отклонить'],
  ['قبول', 'Accept', 'Accepter', 'Annehmen', 'Aceptar', 'Accetta', 'Kabul Et', 'Принять'],
  ['وصلت', 'Arrived', 'Arrivé', 'Angekommen', 'Llegué', 'Arrivato', 'Geldim', 'Прибыл'],
  ['بدء', 'Start', 'Démarrer', 'Starten', 'Iniciar', 'Inizia', 'Başla', 'Начать'],
  ['إنهاء', 'Finish', 'Terminer', 'Beenden', 'Finalizar', 'Termina', 'Bitir', 'Завершить'],
  ['متاح', 'Online', 'Dispo', 'Verfügbar', 'Activo', 'Attivo', 'Müsait', 'Свободен'],
  ['مشغول', 'Busy', 'Occupé', 'Beschäftigt', 'Ocupado', 'Occupato', 'Meşgul', 'Занят'],
  ['رقمي', 'My Phone', 'Mon Tél.', 'Mein Tel.', 'Mi Tel.', 'Mio Tel.', 'Numaram', 'Мой номер'],
  ['دخول', 'Sign In', 'Entrer', 'Login', 'Entrar', 'Accedi', 'Giriş', 'Войти'],
  ['خروج', 'Exit', 'Quitter', 'Beenden', 'Salir', 'Esci', 'Çıkış', 'Выход'],
  ['قفل', 'Lock', 'Verrou', 'Sperren', 'Bloquear', 'Blocca', 'Kilitle', 'Блок'],
  ['حفظ', 'Save', 'Enregistrer', 'Speichern', 'Guardar', 'Salva', 'Kaydet', 'Сохранить'],
  ['إغلاق', 'Close', 'Fermer', 'Schließen', 'Cerrar', 'Chiudi', 'Kapat', 'Закрыть'],
  ['إلغاء', 'Cancel', 'Annuler', 'Abbrechen', 'Cancelar', 'Annulla', 'İptal', 'Отмена'],
  ['رسائل', 'Chat', 'Messages', 'Chat', 'Mensajes', 'Messaggi', 'Mesajlar', 'Чат'],
  ['اتصال', 'Call', 'Appeler', 'Anrufen', 'Llamar', 'Chiama', 'Ara', 'Позвонить'],
  ['نسخ', 'Copy', 'Copier', 'Kopieren', 'Copiar', 'Copia', 'Kopyala', 'Копировать'],
  ['تحقق', 'Verify', 'Vérifier', 'Prüfen', 'Verificar', 'Verifica', 'Doğrula', 'Проверить'],
  ['تمام', 'OK', 'OK', 'OK', 'OK', 'OK', 'Tamam', 'ОК'],
  ['وجه', 'Front', 'Recto', 'Vorne', 'Frente', 'Fronte', 'Ön', 'Лицо'],
  ['ظهر', 'Back', 'Verso', 'Hinten', 'Dorso', 'Retro', 'Arka', 'Оборот'],
  ['سيلفي', 'Selfie', 'Selfie', 'Selfie', 'Selfie', 'Selfie', 'Selfie', 'Селфи'],
  ['فني', 'Tech', 'Tech', 'Tech', 'Técn.', 'Tecn.', 'Usta', 'Мастер'],
  ['ج.م', 'EGP', 'EGP', 'EGP', 'EGP', 'EGP', 'EGP', 'EGP'],
  ['نجدة', 'NAGDA', 'NAGDA', 'NAGDA', 'NAGDA', 'NAGDA', 'NAGDA', 'NAGDA'],
  ['جامعة الإسكندرية الأهلية (أبيس)', 'Alexandria National Univ. (Abis)', 'Univ. d’Alexandrie (Abis)', 'Alexandria National Univ. (Abis)', 'Univ. de Alejandría (Abis)', 'Univ. di Alessandria (Abis)', 'İskenderiye Üniv. (Abis)', 'Университет Александрии (Абис)'],
  ['محطة الرمل / المنشية', 'Raml Station / Mansheya', 'Gare Raml / Mansheya', 'Raml Station / Mansheya', 'Raml / Mansheya', 'Stazione Raml / Mansheya', 'Raml / Mansheya', 'Рамль / Маншия'],
  ['لوران / فيكتوريا', 'Louran / Victoria', 'Louran / Victoria', 'Louran / Victoria', 'Louran / Victoria', 'Louran / Victoria', 'Louran / Victoria', 'Луран / Виктория'],
  ['العجمي / البيطاش', 'Agami / Bitash', 'Agami / Bitash', 'Agami / Bitash', 'Agami / Bitash', 'Agami / Bitash', 'Agami / Bitash', 'Агами / Биташ'],
  ['سان ستيفانو', 'San Stefano', 'San Stefano', 'San Stefano', 'San Stefano', 'San Stefano', 'San Stefano', 'Сан-Стефано'],
  ['سيدي جابر', 'Sidi Gaber', 'Sidi Gaber', 'Sidi Gaber', 'Sidi Gaber', 'Sidi Gaber', 'Sidi Gaber', 'Сиди Габер'],
  ['سيدي بشر', 'Sidi Bishr', 'Sidi Bishr', 'Sidi Bishr', 'Sidi Bishr', 'Sidi Bishr', 'Sidi Bishr', 'Сиди Бишр'],
  ['الإبراهيمية', 'Ibrahimia', 'Ibrahimia', 'Ibrahimia', 'Ibrahimia', 'Ibrahimia', 'Ibrahimia', 'Ибрагимия'],
  ['محرم بك', 'Moharam Bek', 'Moharam Bek', 'Moharam Bek', 'Moharam Bek', 'Moharam Bek', 'Moharam Bek', 'Мохарам Бек'],
  ['المنتزه', 'Montaza', 'Montaza', 'Montaza', 'Montaza', 'Montaza', 'Montaza', 'Монтаза'],
  ['سموحة', 'Smouha', 'Smouha', 'Smouha', 'Smouha', 'Smouha', 'Smouha', 'Смуха'],
  ['ميامي', 'Miami', 'Miami', 'Miami', 'Miami', 'Miami', 'Miami', 'Майами'],
  ['الإسكندرية', 'Alexandria', 'Alexandrie', 'Alexandria', 'Alejandría', 'Alessandria', 'İskenderiye', 'Александрия']
];

V2_DICT.sort(function (a, b) { return b[0].length - a[0].length; });

function isArChar(ch) {
  return !!(ch && ch >= '\u0600' && ch <= '\u06FF');
}
function replaceArPhrase(str, arKey, trVal) {
  var idx = str.indexOf(arKey);
  while (idx !== -1) {
    var prev = idx > 0 ? str.charAt(idx - 1) : '';
    var next = (idx + arKey.length < str.length) ? str.charAt(idx + arKey.length) : '';
    if (!isArChar(prev) && !isArChar(next)) {
      str = str.slice(0, idx) + trVal + str.slice(idx + arKey.length);
      idx = str.indexOf(arKey, idx + trVal.length);
    } else {
      idx = str.indexOf(arKey, idx + arKey.length);
    }
  }
  return str;
}
function translateStr(str, lang) {
  if (!str || !lang || lang === 'ar' || !/[\u0600-\u06FF]/.test(str)) return str;
  var cfg = V2_LANGS[lang];
  if (!cfg || !cfg.idx) return str;
  var out = str, idx = cfg.idx;
  for (var i = 0; i < V2_DICT.length; i++) {
    if (out.indexOf(V2_DICT[i][0]) !== -1) {
      out = replaceArPhrase(out, V2_DICT[i][0], V2_DICT[i][idx] || V2_DICT[i][1]);
      if (!/[\u0600-\u06FF]/.test(out)) break;
    }
  }
  return out;
}

var _trBusy = false;
var _trTimer = null;
function v2TranslateNodeTree(root) {
  if (!root) return;
  var lang = S.lang || 'ar';
  var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
  var node;
  while ((node = walker.nextNode())) {
    var p = node.parentElement;
    if (!p) continue;
    var tag = p.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA') continue;
    if (p.closest && p.closest('[data-no-tr="1"]')) continue;
    if (lang === 'ar') {
      if (node._v2OrigAr !== undefined && node.nodeValue !== node._v2OrigAr) {
        node.nodeValue = node._v2OrigAr;
      }
    } else {
      if (node._v2OrigAr === undefined) node._v2OrigAr = node.nodeValue;
      var src = node._v2OrigAr;
      if (src && /[\u0600-\u06FF]/.test(src)) {
        var tr = translateStr(src, lang);
        if (tr !== node.nodeValue) node.nodeValue = tr;
      }
    }
  }
  if (root.querySelectorAll) {
    var inps = root.querySelectorAll('input[placeholder],textarea[placeholder]');
    for (var i = 0; i < inps.length; i++) {
      var el = inps[i];
      if (lang === 'ar') {
        if (el.dataset.v2OrigPh !== undefined && el.placeholder !== el.dataset.v2OrigPh) {
          el.placeholder = el.dataset.v2OrigPh;
        }
      } else {
        if (el.dataset.v2OrigPh === undefined) el.dataset.v2OrigPh = el.placeholder;
        var trPh = translateStr(el.dataset.v2OrigPh, lang);
        if (trPh !== el.placeholder) el.placeholder = trPh;
      }
    }
  }
}

window.v2TranslateDom = function () {
  if (_trBusy) return;
  _trBusy = true;
  try {
    ['splash', 'app', 'modalBox', 'csDrawer', 'toast', 'csFab'].forEach(function (id) {
      var el = $(id);
      if (el) v2TranslateNodeTree(el);
    });
  } finally {
    _trBusy = false;
  }
};

function scheduleTranslateDom() {
  if (_trTimer) clearTimeout(_trTimer);
  _trTimer = setTimeout(function () { window.v2TranslateDom(); }, 15);
}

window.v2ChangeLang = function (lang) {
  S.lang = lang || 'ar';
  applyTheme();
  saveAll();
  render();
  scheduleTranslateDom();
};

var _origApplyThemeV3 = window.applyTheme;
window.applyTheme = function () {
  if (_origApplyThemeV3) _origApplyThemeV3();
  var cfg = V2_LANGS[S.lang] || V2_LANGS.ar;
  document.documentElement.setAttribute('dir', cfg.dir);
  document.documentElement.setAttribute('lang', S.lang || 'ar');
  if ($('csFabTxt')) $('csFabTxt').textContent = 'AI';
  scheduleTranslateDom();
};

// أدوات مساعدة
function normEmail(e) { return String(e || '').trim().toLowerCase(); }
function isValidEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normEmail(e)); }
function provLabel(p) {
  return ({ google: 'Google', facebook: 'Facebook', microsoft: 'Microsoft', password: 'Email' })[p] || 'Email';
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
  if (o.pay === 'vodafone' && S.payCfg.vodafone) return '<div class="box-pri xs btw"><span>💳 فودافون كاش: <strong class="mono">' + esc(S.payCfg.vodafone) + '</strong></span><button type="button" class="btn btn-soft btn-sm" onclick="copyTxt(\'' + jsArg(S.payCfg.vodafone) + '\')">نسخ</button></div>';
  if (o.pay === 'instapay' && S.payCfg.instapay) return '<div class="box-pri xs btw"><span>💳 إنستاباي: <strong class="mono">' + esc(S.payCfg.instapay) + '</strong></span><button type="button" class="btn btn-soft btn-sm" onclick="copyTxt(\'' + jsArg(S.payCfg.instapay) + '\')">نسخ</button></div>';
  if (o.pay === 'paymob' && /^https?:\/\//i.test(S.payCfg.paymob || '')) return '<a class="btn btn-pri btn-sm w100" target="_blank" rel="noopener" href="' + esc(S.payCfg.paymob) + '">💳 دفع إلكتروني</a>';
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

window.v2UpdateClientGps = function () {
  quickGps(function (g) {
    S.gps.lat = g.lat; S.gps.lng = g.lng; S.gps.area = g.area; S.gps.acc = g.acc;
    saveAll(); render();
  });
};
window.v2CancelOrder = function (oid) {
  var x = S.orders.find(function (z) { return z.id === oid; });
  if (!x) return;
  x.st = 'cancelled';
  if (S.checkIn && S.checkIn.orderId === x.id && typeof confirmSafetyCheckIn === 'function') confirmSafetyCheckIn();
  saveAll(); syncOrderFirebase(x); render(); toast('تم إلغاء الطلب');
};
window.v2ToggleTechAvail = function (tid) {
  var x = S.techs.find(function (z) { return z.id === tid; });
  if (!x) return;
  x.available = (x.available === false);
  saveAll(); syncAllFirebase(); render();
};
window.v2UpdateTechGps = function (tid) {
  quickGps(function (g) {
    var x = S.techs.find(function (z) { return z.id === tid; });
    if (!x) return;
    x.lat = g.lat; x.lng = g.lng; x.area = g.area;
    saveAll(); syncAllFirebase(); render();
  });
};

// 3) محرك التوجيه حسب زمن الوصول (ETA + OSRM Live Routing)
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
  var avgLat = (lat1 + lat2) / 2, avgLng = (lng1 + lng2) / 2;
  if (avgLng < 29.86) return 'طريق العجمي / الصحراوي';
  if (avgLat > 31.242) return 'الكورنيش / جمال عبد الناصر';
  if (avgLat < 31.208) return 'محور المحمودية';
  return 'طريق الحرية (أبو قير)';
}
function calcAlexEta(lat1, lng1, lat2, lng2) {
  var straightKm = haversineKm(lat1 || 31.2156, lng1 || 29.9553, lat2 || 31.2156, lng2 || 29.9553);
  var roadKm = Math.max(0.4, +(straightKm * 1.28).toFixed(1));
  var tr = getAlexTrafficInfo();
  var etaMin = Math.max(4, Math.round((roadKm / tr.speedKmh) * 60 + 2));
  return {
    straightKm: +straightKm.toFixed(1), roadKm: roadKm, etaMin: etaMin,
    trafficLbl: tr.lbl, trafficCls: tr.cls, corridor: inferAlexCorridor(lat1, lng1, lat2, lng2)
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
      var rt = j.routes[0], tr = getAlexTrafficInfo();
      var pts = (rt.geometry && rt.geometry.coordinates)
        ? rt.geometry.coordinates.map(function (c) { return [c[1], c[0]]; }) : [];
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
    var ea = calcAlexEta(lat, lng, a.lat, a.lng).etaMin;
    var eb = calcAlexEta(lat, lng, b.lat, b.lng).etaMin;
    if (ea !== eb) return ea - eb;
    return (techRatingFull(b.id).avg || 0) - (techRatingFull(a.id).avg || 0);
  });
  return cands[0];
};

// 4) تصنيف خطورة الحالة تلقائياً (قواعد محلية + Gemini AI)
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
      if (shortNm.length >= 3 && q.indexOf(shortNm.toLowerCase()) >= 0) {
        detectedArea = ALEX_AREAS[i].nm; break;
      }
    }
  }
  if (/غاز|ريحه غاز|ريحة غاز|تسريب غاز|انبوبة|أنبوبة|gas/.test(q)) {
    return {
      level: 'critical', label: '🔴 خطر مباشر — تسرب غاز', badgeCls: 'red', svc: svc, area: detectedArea,
      steps: ['لا تُشعلي ناراً ولا تلمسي مفاتيح الكهرباء.', 'افتحي النوافذ فوراً وأغلقي محبس الغاز الرئيسي.', 'غادري المكان واتصلي بطوارئ الغاز 129.'],
      hotlines: [{ nm: '🔥 طوارئ الغاز', n: '129' }, { nm: '🚒 المطافئ', n: '180' }, { nm: '🚑 الإسعاف', n: '123' }]
    };
  }
  if (/حريق|نار|دخان|مولع|بيولع|اشتعال|انفجار|fire|smoke/.test(q)) {
    return {
      level: 'critical', label: '🔴 خطر مباشر — حريق / دخان', badgeCls: 'red', svc: svc, area: detectedArea,
      steps: ['أخلي المكان فوراً ولا تستخدمي المصعد.', 'انخفضي قريباً من الأرض إذا وجد دخان.', 'اتصلي بالمطافئ 180 والإسعاف 123 فوراً.'],
      hotlines: [{ nm: '🚒 المطافئ', n: '180' }, { nm: '🚑 الإسعاف', n: '123' }, { nm: '🚓 النجدة', n: '122' }]
    };
  }
  if (/شرر|شرار|ماس كهرب|صعق|اتكهرب|كهرباء في الميه|سلك عريان|دخان من اللوحة|spark|electrocution/.test(q)) {
    return {
      level: 'critical', label: '🔴 خطر مباشر — خطر كهربائي', badgeCls: 'red', svc: 'elec', area: detectedArea,
      steps: ['لا تلمسي أي أسلاك أو مياه قريبة من الكهرباء.', 'افصلي القاطع العمومي إذا كان آمناً وجافاً.', 'اتصلي بطوارئ الكهرباء 121 أو المطافئ 180.'],
      hotlines: [{ nm: '⚡ طوارئ الكهرباء', n: '121' }, { nm: '🚒 المطافئ', n: '180' }, { nm: '🚑 الإسعاف', n: '123' }]
    };
  }
  if (/ضربت|انفجرت|غرقت|فيضان|غرقان|مقطوع|مقفول على|طفل محبوس|عاجل|طوارئ|فورا|فوراً|عطلت على الطريق|urgent|flood|burst/.test(q)) {
    return {
      level: 'urgent', label: '🟠 يحتاج فني عاجل', badgeCls: 'warn', svc: svc, area: detectedArea,
      steps: ['تم تصنيف الحالة كـ طوارئ عاجلة — سيتم ترشيح أسرع فني وصولاً (ETA).', svc === 'plumb' ? 'أغلقي محبس المياه الرئيسي مؤقتاً لحين وصول الفني.' : 'احفظي مسافة آمنة لحين وصول الفني.'],
      hotlines: []
    };
  }
  return {
    level: 'routine', label: '🟢 صيانة عادية', badgeCls: 'ok', svc: svc, area: detectedArea,
    steps: ['الحالة مستقرة ولا تمثل خطراً فورياً.', 'يمكنك طلب الفني المناسب بالتوجيه السريع حسب زمن الوصول.'],
    hotlines: []
  };
}

function v2CallGeminiTriage(text, imgDataUrl, cb) {
  var cfg = S.geminiCfg || {};
  if (!cfg.enabled || isOffline() || (!cfg.apiKey && !cfg.proxyUrl)) { cb(null); return; }
  var parts = [{ text: 'Classify this home/roadside issue in 2 short lines in language "' + (S.lang || 'ar') + '": severity (Critical/Urgent/Routine), top safety step, and technician type. Issue: ' + (text || 'Analyze attached photo') }];
  if (imgDataUrl && imgDataUrl.indexOf('base64,') > 0) {
    var mime = (imgDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/) || [null, 'image/jpeg'])[1];
    parts.push({ inlineData: { mimeType: mime, data: imgDataUrl.split('base64,')[1] } });
  }
  var model = cfg.model || 'gemini-3.5-flash-lite';
  var url = cfg.proxyUrl
    ? cfg.proxyUrl.trim()
    : ('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(cfg.apiKey.trim()));
  fetchWithTimeout(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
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

window.v2OrderFromTriage = function (svcId, level) {
  closeModal();
  S.orderDraft.triageLevel = level || 'routine';
  S.orderDraft.prefillNote = _v2LastTriageTxt || '';
  openOrderModal(svcId || 'plumb');
};

function renderTriageResultHtml(res, aiNote, rawTxt) {
  _v2LastTriageTxt = rawTxt || '';
  var boxCls = res.level === 'critical' ? 'box-red' : (res.level === 'urgent' ? 'box-warn' : 'box-ok');
  var sv = SERVICES.find(function (x) { return x.id === res.svc; }) || SERVICES[0];
  var h = '<div class="' + boxCls + ' stk"><div class="btw"><strong>' + esc(res.label) + '</strong><span class="pill ' + res.badgeCls + '">' + esc(sv.ic + ' ' + sv.nm) + '</span></div>' +
    '<ul style="margin:0;padding-inline-start:18px" class="xs">' + res.steps.map(function (st) { return '<li>' + esc(st) + '</li>'; }).join('') + '</ul>' +
    (aiNote ? '<div class="box-pri xs">✨ <strong>Gemini AI:</strong><br>' + esc(aiNote) + '</div>' : '');
  if (res.level === 'critical') {
    h += '<div class="g2">' + res.hotlines.map(function (hl) { return '<a class="btn btn-red btn-sm" href="tel:' + hl.n + '">' + hl.nm + ' (' + hl.n + ')</a>'; }).join('') + '</div>';
  } else {
    h += '<button type="button" class="btn btn-org w100" onclick="v2OrderFromTriage(\'' + jsArg(res.svc) + '\',\'' + jsArg(res.level) + '\')">⚡ ' + esc(sv.nm) + '</button>';
  }
  return h + '</div>';
}

window.v2OpenTriageModal = function (prefill) {
  _v2TriageImg = '';
  modal('<div class="stk"><div class="btw"><strong>🧠 تصنيف خطورة الحالة تلقائياً</strong><button type="button" class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="xs mut">اشرحي المشكلة (أو ارفعي صورة العطل) لتصنيف الخطورة فوراً.</div>' +
    '<textarea id="trTxt" class="inp" rows="3" placeholder="وصفي المشكلة...">' + esc(prefill || '') + '</textarea>' +
    '<div class="row"><button type="button" class="btn btn-soft btn-sm" onclick="$(\'trImgInp\').click()">📷 إرفاق صورة العطل</button><span id="trImgSt" class="xs mut">اختياري</span><input id="trImgInp" type="file" accept="image/*" class="hidden" onchange="v2OnTriageImg(this)"></div>' +
    '<button type="button" class="btn btn-pri w100" onclick="v2RunTriage()">🔍 تحليل وتصنيف الخطورة الآن</button>' +
    '<div id="trOut" class="stk"></div></div>');
  if (prefill) setTimeout(function () { window.v2RunTriage(); }, 30);
};
window.v2OnTriageImg = function (inp) {
  var f = inp.files && inp.files[0]; if (!f) return;
  compressImgFile(f, 640, 0.72, function (d) {
    _v2TriageImg = d || '';
    if ($('trImgSt')) $('trImgSt').textContent = _v2TriageImg ? '✅' : '✕';
  });
  inp.value = '';
};
window.v2RunTriage = function () {
  var tx = ($('trTxt') && $('trTxt').value.trim()) || '';
  if (!tx && !_v2TriageImg) { toast('وصفي المشكلة...'); return; }
  var res = classifySeverityLocal(tx);
  if (res.level === 'critical' && isMinorAcc(S.customer)) v2LogMinorCriticalAlert(res.label + ' — ' + (tx || 'Alert'));
  if ($('trOut')) { $('trOut').innerHTML = renderTriageResultHtml(res, '', tx); scheduleTranslateDom(); }
  if (S.geminiCfg && S.geminiCfg.enabled && (S.geminiCfg.apiKey || S.geminiCfg.proxyUrl) && !isOffline()) {
    v2CallGeminiTriage(tx, _v2TriageImg, function (aiTxt) {
      if (aiTxt && $('trOut')) {
        $('trOut').innerHTML = renderTriageResultHtml(res, aiTxt, tx);
        scheduleTranslateDom();
      }
    });
  }
};

// 5) المساعد الصوتي
window.v2OpenVoiceModal = function () {
  _v2VoiceListening = false;
  modal('<div class="stk ctr"><div class="btw w100"><strong>🎤 المساعد الصوتي (اللهجة المصرية)</strong><button type="button" class="btn btn-soft btn-sm" onclick="v2StopVoice();closeModal()">✕</button></div>' +
    '<div class="xs mut">اضغطي ضغطة واحدة سريعة على الميكروفون واتكلمي بالمصري، أو جرّبي الأمثلة الجاهزة.</div>' +
    '<button id="v2MicBig" type="button" class="btn btn-org" style="width:86px;height:86px;border-radius:50%;font-size:34px;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:manipulation" onclick="v2StartVoice()">🎤</button>' +
    '<div id="v2MicSt" class="xs b" style="color:var(--cyan-ink)">جاهز للاستماع (ar-EG)</div>' +
    '<textarea id="v2VoiceTxt" class="inp" rows="2" placeholder="وصفي المشكلة..."></textarea>' +
    '<div class="xs mut w100" style="text-align:start">أمثلة سريعة للتجربة باللهجة المصرية:</div>' +
    '<div class="row wrap">' +
      '<button type="button" class="chip" onclick="v2ApplyVoiceSample(\'عندي ريحة غاز قوية في المطبخ في سموحة\')">🔥 طوارئ الغاز</button>' +
      '<button type="button" class="chip" onclick="v2ApplyVoiceSample(\'الماسورة ضربت وغرقت الشقة عاوز سباك فوراً\')">🚰 سباكة طوارئ</button>' +
      '<button type="button" class="chip" onclick="v2ApplyVoiceSample(\'التكييف مش بيسقع خالص في ميامي\')">❄️ تكييف وتبريد</button>' +
      '<button type="button" class="chip" onclick="v2ApplyVoiceSample(\'العربية عطلت على الكورنيش عاوز ونش\')">🚗 طوارئ طرق</button>' +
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
  if (!SR) { toast('SpeechRecognition unavailable'); return; }
  try {
    _v2VoiceRec = new SR();
    _v2VoiceRec.lang = S.lang === 'ar' ? 'ar-EG' : (S.lang || 'ar-EG');
    _v2VoiceRec.interimResults = false;
    _v2VoiceRec.maxAlternatives = 1;
    _v2VoiceListening = true;
    if ($('v2MicBig')) $('v2MicBig').classList.add('voice-pulse');
    if ($('v2MicSt')) $('v2MicSt').textContent = '🔴 Listening...';
    _v2VoiceRec.onresult = function (e) {
      var tx = e.results[0][0].transcript;
      if ($('v2VoiceTxt')) $('v2VoiceTxt').value = tx;
      v2StopVoice();
      if ($('v2MicBig')) $('v2MicBig').classList.remove('voice-pulse');
      if ($('v2MicSt')) $('v2MicSt').textContent = '✅ OK';
      v2ProcessVoiceTranscript(tx);
    };
    _v2VoiceRec.onerror = function (ev) {
      v2StopVoice();
      if ($('v2MicBig')) $('v2MicBig').classList.remove('voice-pulse');
      if ($('v2MicSt')) $('v2MicSt').textContent = '⚠️ Mic: ' + ((ev && ev.error) || 'error');
    };
    _v2VoiceRec.onend = function () {
      _v2VoiceListening = false;
      if ($('v2MicBig')) $('v2MicBig').classList.remove('voice-pulse');
    };
    _v2VoiceRec.start();
  } catch (e) { v2StopVoice(); }
};
function v2ProcessVoiceTranscript(txt) {
  var res = classifySeverityLocal(txt);
  if (res.area) {
    var foundA = ALEX_AREAS.find(function (a) { return a.nm === res.area; });
    if (foundA) { S.gps.area = foundA.nm; S.gps.lat = foundA.lat; S.gps.lng = foundA.lng; saveAll(); }
  }
  if (res.level === 'critical' && isMinorAcc(S.customer)) v2LogMinorCriticalAlert(txt);
  if ($('v2VoiceOut')) {
    $('v2VoiceOut').innerHTML = renderTriageResultHtml(res, '', txt);
    scheduleTranslateDom();
  }
}

// 6) الهوية الرقمية الموثوقة للفني (QR)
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
      var on = finder
        ? (function () { var rr = r >= n - 7 ? r - (n - 7) : r, cc = c >= n - 7 ? c - (n - 7) : c; return rr === 0 || rr === 6 || cc === 0 || cc === 6 || (rr >= 2 && rr <= 4 && cc >= 2 && cc <= 4); })()
        : ((((h ^ (r * 73 + c * 137 + r * c * 19)) >>> 0) % 3) === 0);
      if (on) rects += '<rect x="' + (c * cell) + '" y="' + (r * cell) + '" width="' + cell + '" height="' + cell + '" fill="#070f1d"/>';
    }
  }
  return '<svg width="' + (n * cell) + '" height="' + (n * cell) + '" viewBox="0 0 ' + (n * cell) + ' ' + (n * cell) + '" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#fff"/>' + rects + '</svg>';
}
window.v2OpenTechQr = function (techId, orderId) {
  var t = S.techs.find(function (x) { return x.id === techId; }); if (!t) return;
  var o = orderId ? S.orders.find(function (x) { return x.id === orderId; }) : null;
  var code = ensureTechCode(t);
  var sv = SERVICES.find(function (x) { return x.id === t.svc; }) || { ic: '🔧', nm: t.svc };
  var rt = techRatingFull(t.id);
  var selfie = t.docs && t.docs.selfie;
  var qrPayload = 'NAGDA-ID|' + code + '|' + t.nm + '|' + sv.nm + '|' + (t.verified === 'approved' ? 'VERIFIED' : 'PENDING') + (o ? ('|ORD:' + o.id + '|OTP:' + (o.visitOtp || o.pin)) : '');

  modal('<div class="stk"><div class="btw"><strong>🪪 الهوية الرقمية الموثوقة للفني</strong><button type="button" class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="qr-card stk ctr">' +
      '<div class="row" style="justify-content:center">' +
        (selfie ? '<img src="' + selfie + '" style="width:62px;height:62px;border-radius:50%;object-fit:cover;border:2px solid #00e5ff">' : '<div style="width:62px;height:62px;border-radius:50%;background:#132645;border:2px solid #00e5ff;display:flex;align-items:center;justify-content:center;font-size:28px">👷</div>') +
        '<div style="text-align:start"><div class="b lg">' + esc(t.nm) + '</div><div class="xs" style="color:#9fb0c7">' + sv.ic + ' ' + esc(sv.nm) + ' • ' + esc(t.area) + '</div>' +
        '<span class="pill ' + (t.verified === 'approved' ? 'ok' : 'warn') + '">' + (t.verified === 'approved' ? '✅ موثّق بالرقم القومي من نجدة' : '⏳ قيد المراجعة') + '</span></div>' +
      '</div>' +
      '<div id="v2QrMount" class="qr-box"></div>' +
      '<div class="mono b" style="color:#00e5ff;letter-spacing:2px">' + esc(code) + '</div>' +
      '<div class="xs" style="color:#b6c7dc">⭐ ' + (rt.cnt ? rt.avg + ' (' + rt.cnt + ')' : 'New') + ' • ' + esc(t.nidGov || 'الإسكندرية') + '</div>' +
      (o ? '<div class="box-ok xs" style="color:#fff">🔐 OTP #' + esc(o.id) + ': <strong class="mono lg">' + esc(o.visitOtp || o.pin) + '</strong></div>' : '') +
    '</div>' +
    '<div class="row"><input id="v2VerifyInp" class="inp mono" placeholder="تحقق يدوي: NGD-T-..."><button type="button" class="btn btn-cyan btn-sm" onclick="v2VerifyTechCode()">تحقق</button></div></div>');

  setTimeout(function () {
    var mount = $('v2QrMount'); if (!mount) return;
    mount.innerHTML = '';
    if (typeof window.QRCode === 'function') {
      try { new window.QRCode(mount, { text: qrPayload, width: 156, height: 156, colorDark: '#070f1d', colorLight: '#ffffff' }); return; } catch (e) {}
    }
    mount.innerHTML = buildFallbackQrSvg(qrPayload, 156);
  }, 40);
};
window.v2VerifyTechCode = function () {
  var v = (($('v2VerifyInp') && $('v2VerifyInp').value) || '').trim().toUpperCase();
  var t = S.techs.find(function (x) { return ensureTechCode(x).toUpperCase() === v; });
  toast(t ? ('✅ ' + t.nm) : '⛔ Invalid ID');
};

// 7) نظام حماية القُصّر (< 18 سنة)
function v2LogMinorCriticalAlert(reason) {
  var c = S.customer || {}, ad = formatShortAddr(S.gps);
  var item = {
    id: uid('ma'), childId: c.id || '', childNm: c.nm || 'Minor',
    guardianEmail: c.guardianEmail || '', guardianPh: c.guardianPh || '',
    reason: reason, ad: ad, lat: S.gps.lat, lng: S.gps.lng, t: tm()
  };
  S.minorAlerts.unshift(item);
  S.securityAlerts.unshift({ id: item.id, cl: item.childNm, ph: c.ph || '', msg: '🚨 ' + reason + ' — ' + ad, lat: S.gps.lat, lng: S.gps.lng, t: tm() });
  saveAll();
}
window.v2OpenMinorSafeModal = function () {
  var c = S.customer;
  modal('<div class="stk"><div class="btw"><strong>🛡️ طلب آمن للقاصر (Safe Request)</strong><button type="button" class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="box-red stk"><strong class="sm">🚨 خطر مباشر</strong><div class="g3">' +
      '<button type="button" class="btn btn-red btn-sm" onclick="v2TriggerMinorDanger(\'المطافئ\',\'180\')">🚒 180</button>' +
      '<button type="button" class="btn btn-red btn-sm" onclick="v2TriggerMinorDanger(\'طوارئ الغاز\',\'129\')">🔥 129</button>' +
      '<button type="button" class="btn btn-red btn-sm" onclick="v2TriggerMinorDanger(\'طوارئ الكهرباء\',\'121\')">⚡ 121</button>' +
    '</div></div>' +
    '<div class="box-pri stk"><strong class="sm">🔧 صيانة عادية</strong>' +
      '<div class="xs">👨‍👩‍👧 ولي الأمر: <strong>' + esc((c && c.guardianNm) || '—') + '</strong> (<span class="mono">' + esc((c && (c.guardianEmail || c.guardianPh)) || '—') + '</span>)</div>' +
      '<div class="sv-grid">' + SERVICES.map(function (s) {
        return '<button type="button" class="sv-card" onclick="closeModal();openOrderModal(\'' + s.id + '\')"><div class="sv-ic">' + s.ic + '</div><div class="b xs">' + esc(s.nm) + '</div></button>';
      }).join('') + '</div></div></div>');
};
window.v2TriggerMinorDanger = function (kind, num) {
  v2LogMinorCriticalAlert(kind);
  modal('<div class="stk ctr"><strong class="lg" style="color:var(--red)">🚨 ' + esc(kind) + '</strong>' +
    '<a class="btn btn-red w100" href="tel:' + num + '">📞 اتصال (' + num + ')</a>' +
    '<div class="g2 w100"><a class="btn btn-soft btn-sm" href="tel:123">🚑 123</a><a class="btn btn-soft btn-sm" href="tel:122">🚓 122</a></div>' +
    '<button type="button" class="btn btn-ok w100" onclick="closeModal()">إغلاق</button></div>');
  render();
};
function canGuardianManageOrder(guardianAcc, o) {
  if (!guardianAcc || !o || !o.isMinorOrder) return false;
  var gEm = normEmail(guardianAcc.email), gPh = normPhoneKey(guardianAcc.ph);
  if (gEm && o.guardianEmail && normEmail(o.guardianEmail) === gEm) return true;
  if (gPh && o.guardianPh && normPhoneKey(o.guardianPh) === gPh) return true;
  return S.guardianLinks.some(function (l) { return l.childId === o.clId && l.guardianId === guardianAcc.id; });
}
window.v2ApproveMinorOrder = function (oid) {
  var chk = $('admAdult_' + oid);
  if (chk && !chk.checked) { toast('⛔ Adult confirmation required'); return; }
  var o = S.orders.find(function (x) { return x.id === oid; }); if (!o) return;
  o.guardianApproved = true; o.adultPresentConfirmed = true;
  o.visitOtp = o.visitOtp || String(Math.floor(1000 + Math.random() * 9000));
  var chosen = o.techId ? S.techs.find(function (t) { return t.id === o.techId; }) : findBestTech(o.svcId, o.lat, o.lng, []);
  if (chosen) {
    o.techId = chosen.id; o.techNm = chosen.nm; o.techPh = chosen.ph;
    o.techLat = chosen.lat; o.techLng = chosen.lng;
    o.st = 'pending_accept'; o.acceptDeadline = Date.now() + Number(S.slaCfg.acceptSec || 300) * 1000;
  } else o.st = 'unassigned';
  v2AddVisitNotif(o, '✅ موافقة', 'OTP: ' + o.visitOtp);
  saveAll(); syncOrderFirebase(o); render();
  modal('<div class="stk ctr"><strong>✅ #' + esc(o.id) + '</strong><div class="code-box w100">' + esc(o.visitOtp) + '</div><button type="button" class="btn btn-pri w100" onclick="closeModal()">تمام</button></div>');
};
window.v2RejectMinorOrder = function (oid) {
  var o = S.orders.find(function (x) { return x.id === oid; }); if (!o) return;
  o.st = 'cancelled'; v2AddVisitNotif(o, '⛔ رفض', '');
  saveAll(); syncOrderFirebase(o); render(); toast('⛔');
};

// 8) نظام الحسابات
window.v2SetAuthMode = function (mode) {
  S.authMode = mode;
  _v2SocialDraft = { provider: '', email: '', name: '' };
  render();
};
window.v2SocialAuth = function (provider, mode) {
  var pNm = provLabel(provider), role = S.obRole || 'client';
  var existingList = (role === 'tech' ? S.techs : S.accounts).filter(function (a) { return a.provider === provider && a.email; });
  modal('<div class="stk"><div class="btw"><strong>🔗 ' + esc(pNm) + '</strong><button type="button" class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    (mode === 'login' && existingList.length
      ? existingList.map(function (a) {
          return '<button type="button" class="role-card" onclick="$(\'socEm\').value=\'' + jsArg(a.email) + '\';v2CompleteSocialHybrid(\'' + provider + '\',\'login\')"><div class="sv-ic">👤</div><div><div class="b sm">' + esc(a.nm) + '</div><div class="xs mut mono">' + esc(a.email) + '</div></div></button>';
        }).join('') : '') +
    '<input id="socEm" class="inp mono" type="email" placeholder="البريد الإلكتروني">' +
    (mode === 'register' ? '<input id="socNm" class="inp" placeholder="الاسم الكامل الرباعي">' : '') +
    '<button type="button" class="btn btn-pri w100" onclick="v2CompleteSocialHybrid(\'' + provider + '\',\'' + mode + '\')">' + esc(pNm) + '</button></div>');
};
window.v2CompleteSocialHybrid = function (provider, mode) {
  var em = normEmail(($('socEm') && $('socEm').value) || ''), nm = (($('socNm') && $('socNm').value) || '').trim();
  if (!isValidEmail(em)) { toast('Invalid email'); return; }
  var role = S.obRole || 'client';
  if (mode === 'login') {
    var list = role === 'tech' ? S.techs : S.accounts;
    var found = list.find(function (a) { return normEmail(a.email) === em; });
    if (!found) { toast('⛔ Account not found'); return; }
    closeModal();
    if (role === 'tech') { S.activeTechId = found.id; S.role = 'tech'; S.onboardDone = true; }
    else { S.customer = found; S.role = 'client'; S.onboardDone = true; S.tab = 'home'; }
    saveAll(); render(); toast('✅'); return;
  }
  _v2SocialDraft = { provider: provider, email: em, name: nm };
  closeModal();
  if ($('obEmail')) { $('obEmail').value = em; $('obEmail').readOnly = true; }
  if (nm && $('obNm') && !$('obNm').value.trim()) $('obNm').value = nm;
  if ($('v2SocStatus')) {
    $('v2SocStatus').innerHTML = '<div class="box-ok xs btw"><span>✅ ' + esc(provLabel(provider)) + ' (<span class="mono">' + esc(em) + '</span>)</span><button type="button" class="btn btn-soft btn-sm" onclick="v2ClearSocialDraft()">✕</button></div>';
  }
};
window.v2ClearSocialDraft = function () {
  _v2SocialDraft = { provider: '', email: '', name: '' };
  if ($('obEmail')) { $('obEmail').readOnly = false; $('obEmail').value = ''; }
  if ($('v2SocStatus')) $('v2SocStatus').innerHTML = '';
};
window.v2OnDobChange = function () {
  var dob = ($('obDob') && $('obDob').value) || '', box = $('obMinorBox');
  if (!box) return;
  if (dob && calcAge(dob) < 18) box.classList.remove('hidden'); else box.classList.add('hidden');
};
function v2ValidateAndHighlight(checks) {
  var allInps = document.querySelectorAll('.inp-err');
  for (var i = 0; i < allInps.length; i++) allInps[i].classList.remove('inp-err');
  var missing = [], firstEl = null;
  checks.forEach(function (c) {
    if (!c.ok) {
      missing.push(c.msg);
      var el = c.id ? $(c.id) : null;
      if (el) { el.classList.add('inp-err'); if (!firstEl) firstEl = el; }
    }
  });
  var errBox = $('obErrBox');
  if (missing.length) {
    if (errBox) {
      errBox.classList.remove('hidden');
      errBox.innerHTML = '<strong>⛔:</strong> ' + esc(missing.join(' • '));
      scheduleTranslateDom();
    }
    if (firstEl) try { firstEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    return false;
  }
  if (errBox) errBox.classList.add('hidden');
  return true;
}
window.v2RegClient = function () {
  var nm = (($('obNm') && $('obNm').value) || '').trim();
  var em = normEmail(($('obEmail') && $('obEmail').value) || _v2SocialDraft.email);
  var pw = (($('obPass') && $('obPass').value) || ''), pw2 = (($('obPass2') && $('obPass2').value) || '');
  var ph = normPhoneKey(($('obPh') && $('obPh').value) || ''), dob = ($('obDob') && $('obDob').value) || '';
  var stVal = $('obSt') ? $('obSt').value.trim() : 'ok';
  var isSoc = !!_v2SocialDraft.provider, age = dob ? calcAge(dob) : 0, minor = !!(dob && age < 18);
  var gNm = (($('obGuardNm') && $('obGuardNm').value) || '').trim();
  var gEm = normEmail(($('obGuardEm') && $('obGuardEm').value) || '');
  var gPh = normPhoneKey(($('obGuardPh') && $('obGuardPh').value) || '');
  var dup = S.accounts.some(function (a) { return normEmail(a.email) === em; });

  var checks = [
    { id: 'obNm', ok: isValidFullName4(nm), msg: 'الاسم الكامل الرباعي' },
    { id: 'obEmail', ok: isValidEmail(em) && !dup, msg: 'البريد الإلكتروني' },
    { id: 'obPass', ok: isSoc ? true : pw.length >= 6, msg: 'كلمة المرور' },
    { id: 'obPass2', ok: isSoc ? true : (pw && pw === pw2), msg: 'تأكيد كلمة المرور' },
    { id: 'obPh', ok: ph.length >= 10, msg: 'رقم الهاتف' },
    { id: 'obDob', ok: !!dob && age >= 6 && age <= 105, msg: 'DOB' },
    { id: 'obSt', ok: !!stVal, msg: 'اسم الشارع' }
  ];
  if (minor) {
    checks.push({ id: 'obGuardNm', ok: gNm.split(/\s+/).length >= 2, msg: 'اسم ولي الأمر المسؤول' });
    checks.push({ id: 'obGuardPh', ok: gPh.length >= 10 || isValidEmail(gEm), msg: 'هاتف ولي الأمر' });
  }
  if (!v2ValidateAndHighlight(checks)) return;

  var bf = readBldgFieldsFromDom('ob');
  var acc = {
    id: uid('cl'), nm: nm, email: em, passHash: pw ? hashStr(pw) : '',
    provider: _v2SocialDraft.provider || 'password', ph: ph, dob: dob, age: age,
    ageGroup: ageGroupOf(age), isMinor: minor,
    guardianNm: minor ? gNm : '', guardianEmail: minor ? gEm : '',
    guardianPh: minor ? gPh : '', emergencyPh: minor ? gPh : ''
  };
  S.accounts.push(acc); S.customer = acc;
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
};
window.v2LoginClient = function () {
  var em = normEmail(($('lgEmail') && $('lgEmail').value) || ''), pw = (($('lgPass') && $('lgPass').value) || '');
  var acc = S.accounts.find(function (a) { return normEmail(a.email) === em; });
  if (!acc || (acc.passHash && hashStr(pw) !== acc.passHash)) { toast('⛔ Invalid credentials'); return; }
  S.customer = acc; S.role = 'client'; S.onboardDone = true; S.tab = 'home';
  saveAll(); render();
};
window.v2RegTech = function () {
  var nm = (($('obNm') && $('obNm').value) || '').trim();
  var em = normEmail(($('obEmail') && $('obEmail').value) || _v2SocialDraft.email);
  var pw = (($('obPass') && $('obPass').value) || ''), pw2 = (($('obPass2') && $('obPass2').value) || '');
  var ph = normPhoneKey(($('obPh') && $('obPh').value) || ''), nid = decodeEgyNid(($('obNid') && $('obNid').value) || '');
  var fee = Number(($('obFee') && $('obFee').value) || 0), stVal = $('obSt') ? $('obSt').value.trim() : 'ok';
  var isSoc = !!_v2SocialDraft.provider;
  var dup = S.techs.some(function (t) { return normEmail(t.email) === em; });
  var checks = [
    { id: 'obNm', ok: isValidFullName4(nm), msg: 'الاسم الكامل الرباعي' },
    { id: 'obEmail', ok: isValidEmail(em) && !dup, msg: 'البريد الإلكتروني' },
    { id: 'obPass', ok: isSoc ? true : pw.length >= 6, msg: 'كلمة المرور' },
    { id: 'obPass2', ok: isSoc ? true : (pw && pw === pw2), msg: 'تأكيد كلمة المرور' },
    { id: 'obPh', ok: ph.length >= 10, msg: 'رقم الهاتف' },
    { id: 'obNid', ok: nid.ok && nid.age >= 18, msg: 'الرقم القومي المصري' },
    { id: 'obFee', ok: fee >= 20, msg: 'رسوم المعاينة' },
    { id: 'obSt', ok: !!stVal, msg: 'اسم الشارع' },
    { id: '', ok: !!(_obDocBuf.front && _obDocBuf.back && _obDocBuf.selfie), msg: 'مستندات التوثيق الإلزامية' }
  ];
  if (!v2ValidateAndHighlight(checks)) return;

  var bf = readBldgFieldsFromDom('ob');
  var t = Object.assign({
    id: uid('t'), nm: nm, email: em, passHash: pw ? hashStr(pw) : '',
    provider: _v2SocialDraft.provider || 'password', ph: ph, nid: nid.nid, nidGov: nid.gov,
    svc: $('obSvc').value, fee: fee, bldgType: $('obType').value, area: $('obArea').value,
    lat: S.gps.lat, lng: S.gps.lng, available: true, verified: 'pending_review', autoSuspended: false,
    docs: { front: _obDocBuf.front, back: _obDocBuf.back, selfie: _obDocBuf.selfie }, t: tm()
  }, bf);
  ensureTechCode(t);
  _obDocBuf = { front: '', back: '', selfie: '' };
  _v2SocialDraft = { provider: '', email: '', name: '' };
  S.techs.unshift(t); S.activeTechId = t.id; S.role = 'tech'; S.onboardDone = true;
  saveAll(); syncAllFirebase(); render();
};
window.v2LoginTech = function () {
  var em = normEmail(($('lgEmail') && $('lgEmail').value) || ''), pw = (($('lgPass') && $('lgPass').value) || '');
  var t = S.techs.find(function (x) { return normEmail(x.email) === em; });
  if (!t || (t.passHash && hashStr(pw) !== t.passHash)) { toast('⛔ Invalid credentials'); return; }
  S.activeTechId = t.id; S.role = 'tech'; S.onboardDone = true;
  saveAll(); render();
};
window.v2OpenChangePhone = function (role) {
  var obj = role === 'tech' ? S.techs.find(function (x) { return x.id === S.activeTechId; }) : S.customer;
  if (!obj) return;
  modal('<div class="stk"><div class="btw"><strong>📱 تحديث رقم الهاتف</strong><button type="button" class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div class="box-pri xs"><span class="mono">' + esc(obj.email || '—') + '</span></div>' +
    '<input id="v2NewPh" class="inp mono" inputmode="tel" value="' + esc(obj.ph || '') + '" placeholder="01xxxxxxxxx">' +
    '<button type="button" class="btn btn-ok w100" onclick="v2SaveChangePhone(\'' + role + '\')">✅ حفظ</button></div>');
};
window.v2SaveChangePhone = function (role) {
  var np = normPhoneKey(($('v2NewPh') && $('v2NewPh').value) || '');
  if (np.length < 10) { toast('Invalid phone'); return; }
  if (role === 'tech') {
    var t = S.techs.find(function (x) { return x.id === S.activeTechId; });
    if (t) t.ph = np;
  } else if (S.customer) {
    S.customer.ph = np;
    var a = S.accounts.find(function (x) { return x.id === S.customer.id; });
    if (a) a.ph = np;
  }
  saveAll(); syncAllFirebase(); closeModal(); render(); toast('✅');
};

// 9) نظام دعم القرار المكاني GIS (OpenStreetMap)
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
    var demand = 0, domSvc = 'ac', maxV = -1;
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
    return {
      nm: z.nm, lat: z.lat, lng: z.lng, demand: demand, domSvc: domSvc,
      avgEta: avgEta, accRate: accRate, fvrRate: fvrRate, relScore: relScore,
      liveCnt: liveOrds.length, recTechs: Math.max(1, Math.round(demand / 24))
    };
  });

  var sectors = [
    { nm: 'ميامي / سيدي بشر / المنتزه', filter: function (z) { return z.lng >= 29.972 && z.lat >= 31.245; } },
    { nm: 'سموحة / سيدي جابر / أبيس', filter: function (z) { return z.lng >= 29.93 && z.lat < 31.248; } },
    { nm: 'محرم بك / محطة الرمل / المنشية', filter: function (z) { return z.lng < 29.93 && z.lng >= 29.87; } },
    { nm: 'العجمي / البيطاش', filter: function (z) { return z.lng < 29.87; } }
  ];
  var hubs = [];
  sectors.forEach(function (sec) {
    var grp = zones.filter(sec.filter);
    if (!grp.length) return;
    var sw = 0, slat = 0, slng = 0, totRec = 0;
    grp.forEach(function (z) { sw += z.demand; slat += z.lat * z.demand; slng += z.lng * z.demand; totRec += z.recTechs; });
    hubs.push({
      nm: sec.nm, lat: +(slat / sw).toFixed(5), lng: +(slng / sw).toFixed(5),
      avgDemand: Math.round(sw / grp.length), recTechs: Math.max(2, Math.round(totRec * 0.65))
    });
  });
  return { zones: zones, hubs: hubs, season: effSeason };
}

function renderGisPanelHtml(mapId) {
  var cfg = S.gisCfg, data = computeGisAnalytics();
  var topZones = data.zones.slice().sort(function (a, b) {
    return cfg.layer === 'demand' ? (b.demand - a.demand) : (a.relScore - b.relScore);
  });
  return '<div class="card stk">' +
    '<div class="btw"><strong class="sm">🛰️ نظام دعم القرار المكاني (GIS — الإسكندرية)</strong><span class="pill pri">' + (data.season === 'summer' ? '☀️ Summer' : '🌧️ Winter') + '</span></div>' +
    '<div class="box-warn xs">ℹ️ <strong>نموذج محاكاة تجريبي (Simulation):</strong> الأرقام مبدئية للعرض الأكاديمي وتتحدّث تلقائياً مع الطلبات الحقيقية.</div>' +
    '<div class="g2">' +
      '<button type="button" class="btn ' + (cfg.layer === 'demand' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="v2SetGisLayer(\'demand\')">🔥 التنبؤ وتمركز الفنيين</button>' +
      '<button type="button" class="btn ' + (cfg.layer === 'reliability' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="v2SetGisLayer(\'reliability\')">📈 مؤشر موثوقية المناطق</button>' +
    '</div>' +
    '<div class="g2">' +
      '<select class="inp" onchange="v2SetGisSeason(this.value)"><option value="auto" ' + (cfg.season === 'auto' ? 'selected' : '') + '>Auto</option><option value="summer" ' + (cfg.season === 'summer' ? 'selected' : '') + '>☀️ Summer</option><option value="winter" ' + (cfg.season === 'winter' ? 'selected' : '') + '>🌧️ Winter</option></select>' +
      '<select class="inp" onchange="v2SetGisSvc(this.value)"><option value="all" ' + (cfg.svc === 'all' ? 'selected' : '') + '>All</option>' + SERVICES.map(function (s) { return '<option value="' + s.id + '" ' + (cfg.svc === s.id ? 'selected' : '') + '>' + s.ic + ' ' + esc(s.nm) + '</option>'; }).join('') + '</select>' +
    '</div>' +
    '<div id="' + mapId + '" class="map-wrap tall"></div>' +
    (cfg.layer === 'demand'
      ? '<div class="stk"><strong class="xs">⭐ نقاط تمركز الفنيين المقترحة:</strong>' + data.hubs.map(function (hb) {
          return '<div class="btw xs" style="border-bottom:1px solid var(--bd);padding:4px 0"><span>⭐ ' + esc(hb.nm) + '</span><span class="pill pri">' + hb.recTechs + ' فني</span></div>';
        }).join('') + '</div>' : '') +
    '<div style="overflow-x:auto"><table class="gis-tbl"><thead><tr><th>المنطقة</th><th>' + (cfg.layer === 'demand' ? 'الطلب' : 'الموثوقية') + '</th><th>ETA</th><th>القبول</th><th>أول زيارة</th></tr></thead><tbody>' +
    topZones.slice(0, 8).map(function (z) {
      var sv = SERVICES.find(function (x) { return x.id === z.domSvc; }) || { ic: '🔧' };
      return '<tr><td><strong>' + esc(z.nm) + '</strong> ' + sv.ic + '</td>' +
        '<td><span class="pill ' + (cfg.layer === 'demand' ? (z.demand >= 82 ? 'red' : (z.demand >= 65 ? 'warn' : 'ok')) : (z.relScore >= 85 ? 'ok' : (z.relScore >= 75 ? 'warn' : 'red'))) + '">' + (cfg.layer === 'demand' ? (z.demand + '%') : (z.relScore + '/100')) + '</span></td>' +
        '<td class="mono">' + z.avgEta + 'm</td><td class="mono">' + z.accRate + '%</td><td class="mono">' + z.fvrRate + '%</td></tr>';
    }).join('') + '</tbody></table></div></div>';
}

function mountGisMap(mapId) {
  var el = $(mapId); if (!el || typeof L === 'undefined') return;
  if (_v2GisMaps[mapId]) { try { _v2GisMaps[mapId].remove(); } catch (e) {} }
  var m = L.map(el, { zoomControl: true, attributionControl: false }).setView([31.225, 29.95], 11);
  _v2GisMaps[mapId] = m;
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(m);
  setTimeout(function () { try { m.invalidateSize(); } catch (e) {} }, 150);

  var cfg = S.gisCfg, data = computeGisAnalytics(), lang = S.lang || 'ar';
  data.zones.forEach(function (z) {
    var col = cfg.layer === 'demand'
      ? (z.demand >= 82 ? '#ef4444' : (z.demand >= 65 ? '#f59e0b' : '#10b981'))
      : (z.relScore >= 85 ? '#10b981' : (z.relScore >= 75 ? '#f59e0b' : '#ef4444'));
    var rad = cfg.layer === 'demand' ? (450 + z.demand * 10) : 900;
    var sv = SERVICES.find(function (x) { return x.id === z.domSvc; }) || { nm: z.domSvc };
    var pHtml = '<div style="font-family:sans-serif;font-size:12px"><strong>' + esc(translateStr(z.nm, lang)) + '</strong><br>' +
      '🔥 ' + esc(translateStr('الطلب', lang)) + ': <strong>' + z.demand + '%</strong> (' + esc(translateStr(sv.nm, lang)) + ')<br>' +
      '⏱️ ETA: <strong>' + z.avgEta + 'm</strong> • ' + esc(translateStr('الموثوقية', lang)) + ': <strong>' + z.relScore + '/100</strong></div>';
    L.circle([z.lat, z.lng], { color: col, fillColor: col, fillOpacity: 0.36, weight: 2, radius: rad }).addTo(m).bindPopup(pHtml);
  });

  if (cfg.layer === 'demand') {
    data.hubs.forEach(function (hb) {
      var lbl = hb.recTechs + ' ' + translateStr('فني', lang);
      var ic = L.divIcon({
        className: '',
        html: '<div style="background:#00e5ff;color:#070f1d;font-weight:900;font-size:11px;padding:3px 7px;border-radius:999px;border:2px solid #070f1d;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,.45)">⭐ ' + esc(lbl) + '</div>',
        iconSize: [72, 24], iconAnchor: [36, 12]
      });
      L.marker([hb.lat, hb.lng], { icon: ic }).addTo(m)
        .bindPopup('<div style="font-size:12px"><strong>GIS Hub</strong><br>' + esc(translateStr(hb.nm, lang)) + '<br>' + esc(lbl) + '</div>');
    });
  }
}
window.v2SetGisLayer = function (l) { S.gisCfg.layer = l; saveAll(); render(); };
window.v2SetGisSeason = function (s) { S.gisCfg.season = s; saveAll(); render(); };
window.v2SetGisSvc = function (v) { S.gisCfg.svc = v; saveAll(); render(); };

// 10) بيانات العرض التجريبية
window.v2LoadDemoData = function () {
  var demoTechs = [
    { id: 'demo_t1', isDemo: true, nm: 'أحمد محمود حسن علي', email: 'ahmed.plumb@nagda.demo', passHash: hashStr('123456'), provider: 'password', ph: '01012345001', nid: '29504120201123', nidGov: 'الإسكندرية', svc: 'plumb', fee: 120, area: 'سموحة', lat: 31.2165, lng: 29.9532, available: true, verified: 'approved', autoSuspended: false, techCode: 'NGD-T-1001', docs: {}, t: tm() },
    { id: 'demo_t2', isDemo: true, nm: 'كريم سعيد إبراهيم محمد', email: 'karim.elec@nagda.demo', passHash: hashStr('123456'), provider: 'password', ph: '01012345002', nid: '29308190202234', nidGov: 'الإسكندرية', svc: 'elec', fee: 140, area: 'سيدي جابر', lat: 31.2210, lng: 29.9428, available: true, verified: 'approved', autoSuspended: false, techCode: 'NGD-T-1002', docs: {}, t: tm() },
    { id: 'demo_t3', isDemo: true, nm: 'مصطفى طارق جمال الدين', email: 'mostafa.ac@nagda.demo', passHash: hashStr('123456'), provider: 'password', ph: '01012345003', nid: '29106150203345', nidGov: 'الإسكندرية', svc: 'ac', fee: 160, area: 'ميامي', lat: 31.2652, lng: 29.9905, available: true, verified: 'approved', autoSuspended: false, techCode: 'NGD-T-1003', docs: {}, t: tm() },
    { id: 'demo_t4', isDemo: true, nm: 'يوسف عادل عبد الله سالم', email: 'youssef.lock@nagda.demo', passHash: hashStr('123456'), provider: 'password', ph: '01012345004', nid: '29611200204456', nidGov: 'الإسكندرية', svc: 'lock', fee: 110, area: 'سان ستيفانو', lat: 31.2450, lng: 29.9672, available: true, verified: 'approved', autoSuspended: false, techCode: 'NGD-T-1004', docs: {}, t: tm() },
    { id: 'demo_t5', isDemo: true, nm: 'عمرو خالد فتحي منصور', email: 'amr.road@nagda.demo', passHash: hashStr('123456'), provider: 'password', ph: '01012345005', nid: '29002100205567', nidGov: 'الإسكندرية', svc: 'road', fee: 200, area: 'جامعة الإسكندرية الأهلية (أبيس)', lat: 31.2148, lng: 29.9762, available: true, verified: 'approved', autoSuspended: false, techCode: 'NGD-T-1005', docs: {}, t: tm() }
  ];
  demoTechs.forEach(function (dt) {
    if (!S.techs.some(function (x) { return x.id === dt.id; })) {
      S.techs.push(dt);
      S.reviews.unshift({ id: 'demo_rv_' + dt.id, isDemo: true, techId: dt.id, clNm: 'NAGDA Client', stars: 5, punc: 5, qual: 5, price: 4, mann: 5, tx: 'Fast arrival & great service', helpful: 3, reply: '', t: tm() });
    }
  });
  saveAll(); render(); toast('✅ Demo Ready');
};
window.v2ClearDemoData = function () {
  S.techs = S.techs.filter(function (t) { return !t.isDemo; });
  S.reviews = S.reviews.filter(function (r) { return !r.isDemo; });
  saveAll(); render(); toast('🗑️');
};

// 11) شاشة البداية
function renderLangSelectHtml() {
  return '<select class="inp" data-no-tr="1" onchange="v2ChangeLang(this.value)">' +
    Object.keys(V2_LANGS).map(function (k) {
      return '<option value="' + k + '" ' + (S.lang === k ? 'selected' : '') + '>' + V2_LANGS[k].nm + '</option>';
    }).join('') + '</select>';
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
  var h = '<div class="stk" style="padding:14px 12px 30px;width:100%">' +
    '<div class="hero ctr stk">' + logoSvg(96, true) + '<div class="xl b">نجدة</div><div class="xs" style="color:#9fb0c7">طوارئ الإسكندرية 24/7 • GIS + ETA + Gemini AI</div></div>' +
    '<div class="card row">' + renderLangSelectHtml() + '<button type="button" class="btn btn-soft btn-sm" onclick="S.theme=S.theme===\'dark\'?\'light\':\'dark\';applyTheme();saveAll()">🌓</button></div>' +
    '<div class="stk">' +
      '<button type="button" class="role-card ' + (r === 'client' ? 'on' : '') + '" onclick="S.obRole=\'client\';render()"><div class="sv-ic">👤</div><div><div class="b">عميل / ولي أمر / قاصر محمي</div><div class="xs mut">Email + Minor Safety + Voice + Gemini AI</div></div></button>' +
      '<button type="button" class="role-card ' + (r === 'tech' ? 'on' : '') + '" onclick="S.obRole=\'tech\';render()"><div class="sv-ic">👷</div><div><div class="b">فني معتمد</div><div class="xs mut">ID Verification + Digital QR + Admin Approval</div></div></button>' +
      '<button type="button" class="role-card ' + (r === 'admin' ? 'on' : '') + '" onclick="S.obRole=\'admin\';render()"><div class="sv-ic">🔐</div><div><div class="b">خدمة العملاء والإدارة (خاص)</div><div class="xs mut">PIN Ops Console + GIS SDSS</div></div></button>' +
    '</div>';

  if (r === 'admin') {
    h += !S.adminCfg.setupDone
      ? '<div class="card stk"><strong class="sm">إعداد حساب الإدارة (مرة واحدة)</strong><input id="adNm" class="inp" placeholder="الاسم الكامل الرباعي"><input id="adP1" class="inp mono" type="password" inputmode="numeric" placeholder="PIN (4-8)"><input id="adP2" class="inp mono" type="password" inputmode="numeric" placeholder="PIN"><button type="button" class="btn btn-pri" onclick="setupAdmin()">إنشاء وقفل الحساب</button></div>'
      : '<div class="card stk"><strong class="sm">دخول لوحة الإدارة</strong><input id="adPin" class="inp mono ctr" type="password" inputmode="numeric" placeholder="PIN" onkeydown="if(event.key===\'Enter\')loginAdmin()"><button type="button" class="btn btn-pri" onclick="loginAdmin()">دخول</button></div>';
  } else {
    h += '<div class="auth-tabs">' +
      '<button type="button" class="auth-tab ' + (mode === 'register' ? 'on' : '') + '" onclick="v2SetAuthMode(\'register\')">🆕 تسجيل جديد (أول مرة)</button>' +
      '<button type="button" class="auth-tab ' + (mode === 'login' ? 'on' : '') + '" onclick="v2SetAuthMode(\'login\')">🔑 لديّ حساب (دخول)</button>' +
    '</div>';
    if (mode === 'login') {
      h += '<div class="card stk"><strong class="sm">' + (r === 'tech' ? '👷 تسجيل دخول الفني' : '👤 تسجيل دخول العميل') + '</strong>' +
        '<input id="lgEmail" class="inp mono" type="email" placeholder="البريد الإلكتروني *">' +
        '<input id="lgPass" class="inp" type="password" placeholder="كلمة المرور *" onkeydown="if(event.key===\'Enter\')' + (r === 'tech' ? 'v2LoginTech()' : 'v2LoginClient()') + '">' +
        '<button type="button" class="btn btn-org w100" onclick="' + (r === 'tech' ? 'v2LoginTech()' : 'v2LoginClient()') + '">🔓 دخول</button>' +
        '<div class="sep"></div>' + renderSocialButtonsHtml('login') +
        (r === 'client' ? '<button type="button" class="btn btn-soft btn-sm w100" onclick="openRestoreModal()">🔄 NGDA1</button>' : '') +
      '</div>';
    } else {
      h += '<div class="card stk"><strong class="sm">' + (r === 'tech' ? '👷 تسجيل فني جديد (جميع البيانات إلزامية)' : '👤 تسجيل عميل جديد (جميع البيانات إلزامية)') + '</strong>' +
        renderSocialButtonsHtml('register') +
        '<div id="v2SocStatus"></div><div id="obErrBox" class="box-red xs hidden"></div>' +
        '<input id="obNm" class="inp" placeholder="الاسم الكامل الرباعي *">' +
        '<input id="obEmail" class="inp mono" type="email" placeholder="البريد الإلكتروني *">' +
        '<div class="g2"><input id="obPass" class="inp" type="password" placeholder="كلمة المرور *"><input id="obPass2" class="inp" type="password" placeholder="تأكيد كلمة المرور *"></div>' +
        '<div class="g2"><input id="obPh" class="inp mono" inputmode="tel" placeholder="رقم الهاتف *"><input id="obDob" class="inp" type="date" onchange="v2OnDobChange()"></div>' +
        (r === 'client'
          ? '<div id="obMinorBox" class="minor-bar stk hidden"><strong class="xs">🛡️ نظام حماية القُصّر (&lt; 18)</strong>' +
            '<input id="obGuardNm" class="inp" placeholder="اسم ولي الأمر المسؤول *">' +
            '<div class="g2"><input id="obGuardPh" class="inp mono" inputmode="tel" placeholder="هاتف ولي الأمر *"><input id="obGuardEm" class="inp mono" type="email" placeholder="إيميل ولي الأمر"></div></div>'
          : '<div class="g2"><select id="obSvc" class="inp">' + SERVICES.map(function (s) { return '<option value="' + s.id + '">' + s.ic + ' ' + esc(s.nm) + '</option>'; }).join('') + '</select><input id="obFee" class="inp" type="number" value="120" placeholder="رسوم المعاينة *"></div>' +
            '<input id="obNid" class="inp mono" maxlength="14" inputmode="numeric" placeholder="الرقم القومي المصري *">' +
            '<div class="box-pri stk xs"><strong>📸 مستندات التوثيق الإلزامية:</strong><div class="g3">' +
              '<div class="stk" style="gap:4px"><button type="button" class="btn btn-soft btn-sm" onclick="pickTechPhoto(\'front\')">🪪 وجه <span id="docSt_front"></span></button><div id="docPv_front" class="doc-thumb-box"></div></div>' +
              '<div class="stk" style="gap:4px"><button type="button" class="btn btn-soft btn-sm" onclick="pickTechPhoto(\'back\')">🪪 ظهر <span id="docSt_back"></span></button><div id="docPv_back" class="doc-thumb-box"></div></div>' +
              '<div class="stk" style="gap:4px"><button type="button" class="btn btn-cyan btn-sm" onclick="pickTechPhoto(\'selfie\')">🤳 سيلفي <span id="docSt_selfie"></span></button><div id="docPv_selfie" class="doc-thumb-box"></div></div>' +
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
  scheduleTranslateDom();
  if (r !== 'admin' && mode === 'register') {
    setTimeout(function () {
      createMap('obMap', { lat: S.gps.lat, lng: S.gps.lng, zoom: 14, pin: { lat: S.gps.lat, lng: S.gps.lng }, onClick: function (ll) { S.gps.lat = ll.lat; S.gps.lng = ll.lng; $('obArea').value = nearestAlexArea(ll.lat, ll.lng).nm; updateObPreview(); } });
      updateObPreview();
    }, 40);
  }
};

// 12) الطلبات والتتبع
window.createOrder = function (svcId, mode, techId, note, pay) {
  var c = S.customer; if (!c) return null;
  var sv = SERVICES.find(function (x) { return x.id === svcId; }) || SERVICES[0];
  var triage = classifySeverityLocal(note || '');
  if (triage.level === 'critical') {
    if (isMinorAcc(c)) v2LogMinorCriticalAlert(triage.label + ' — ' + note);
    window.v2OpenTriageModal(note); return null;
  }
  var chosen = (mode === 'manual' && techId)
    ? S.techs.find(function (t) { return t.id === techId; })
    : findBestTech(sv.id, S.gps.lat, S.gps.lng, []);
  var etaInfo = chosen ? calcAlexEta(S.gps.lat, S.gps.lng, chosen.lat, chosen.lng) : null;
  var price = chosen && chosen.fee ? Number(chosen.fee) : sv.base;
  var minor = isMinorAcc(c), oid = 'ORD' + Math.floor(1000 + Math.random() * 9000);
  var now = Date.now(), visitOtp = String(Math.floor(1000 + Math.random() * 9000));

  var o = {
    id: oid, clId: c.id, clNm: c.nm, clPh: c.ph,
    isMinorOrder: minor, guardianNm: minor ? (c.guardianNm || '') : '',
    guardianEmail: minor ? (c.guardianEmail || '') : '', guardianPh: minor ? (c.guardianPh || '') : '',
    guardianApproved: !minor, adultPresentConfirmed: !minor,
    visitOtp: visitOtp, visitStartedWithOtp: false,
    severity: S.orderDraft.triageLevel || triage.level,
    svcId: sv.id, svcNm: sv.nm, price: price, pay: pay || 'cash',
    lat: S.gps.lat, lng: S.gps.lng, area: S.gps.area || 'سموحة', ad: formatShortAddr(S.gps), note: note || '',
    techId: chosen ? chosen.id : '', techNm: chosen ? chosen.nm : '—', techPh: chosen ? chosen.ph : '',
    techLat: chosen ? chosen.lat : S.gps.lat, techLng: chosen ? chosen.lng : S.gps.lng,
    etaMin: etaInfo ? etaInfo.etaMin : 15, roadKm: etaInfo ? etaInfo.roadKm : 0, corridor: etaInfo ? etaInfo.corridor : '',
    pin: visitOtp, st: minor ? 'awaiting_guardian' : (chosen ? 'pending_accept' : 'unassigned'),
    triedTechs: chosen ? [chosen.id] : [],
    acceptDeadline: (!minor && chosen) ? (now + Number(S.slaCfg.acceptSec || 300) * 1000) : 0, moveDeadline: 0,
    messages: [{ id: uid('m'), from: 'sys', name: 'NAGDA', tx: '#' + oid + (etaInfo ? (' • ETA ~' + etaInfo.etaMin + 'm') : ''), t: tm() }],
    t: tm()
  };
  if (minor) v2AddVisitNotif(o, '📩 طلب آمن للقاصر', sv.nm + ' — ' + o.techNm);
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
  var bestEta = techs[0] ? ('⏱️ ' + techs[0].t.nm + ' (~' + techs[0].eta.etaMin + 'm)') : 'ETA';

  modal('<div class="stk"><div class="btw"><strong>' + sv.ic + ' ' + esc(sv.nm) + ' (' + sv.base + ' ج.م)</strong><button type="button" class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    (minor ? '<div class="minor-bar xs">🛡️ <strong>طلب آمن للقاصر</strong></div>' : '') +
    '<div class="box-pri xs">📍 ' + esc(formatShortAddr(S.gps)) + '<br>' + esc(bestEta) + '</div>' +
    '<div class="g2"><button type="button" class="btn ' + (S.orderDraft.mode === 'auto' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.orderDraft.mode=\'auto\';openOrderModal(\'' + sv.id + '\')">⚡ الأسرع (ETA)</button>' +
    '<button type="button" class="btn ' + (S.orderDraft.mode === 'manual' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.orderDraft.mode=\'manual\';openOrderModal(\'' + sv.id + '\')">🎯 اختاري فني</button></div>' +
    (S.orderDraft.mode === 'manual' ? (techs.length ? '<select id="ordTech" class="inp">' + techs.map(function (x) {
      return '<option value="' + esc(x.t.id) + '" ' + (x.t.id === S.orderDraft.techId ? 'selected' : '') + '>' + esc(x.t.nm) + ' • ⏱️ ' + x.eta.etaMin + 'm • ' + x.t.fee + ' ج.م</option>';
    }).join('') + '</select>' : '<div class="box-warn xs">لا يوجد فنيون معتمدون حالياً (يمكن إضافة بيانات العرض من إعدادات الإدارة).</div>') : '') +
    '<select id="ordPay" class="inp">' + payOpts + '</select>' +
    '<input id="ordNote" class="inp" value="' + esc(preNote) + '" placeholder="وصفي المشكلة..." oninput="v2LiveOrderCheck(this.value)">' +
    '<div id="ordLiveSev"></div>' +
    '<button type="button" class="btn btn-org w100" onclick="submitOrderModal()">' + (minor ? '🛡️ إرسال لموافقة ولي الأمر' : '✅ تأكيد الطلب الآن') + '</button></div>');
  if (preNote) v2LiveOrderCheck(preNote);
};
window.v2LiveOrderCheck = function (val) {
  var box = $('ordLiveSev'); if (!box) return;
  if (!val || val.trim().length < 3) { box.innerHTML = ''; return; }
  var r = classifySeverityLocal(val);
  box.innerHTML = '<div class="' + (r.level === 'critical' ? 'box-red' : (r.level === 'urgent' ? 'box-warn' : 'box-ok')) + ' xs"><strong>' + esc(r.label) + '</strong></div>';
  scheduleTranslateDom();
};
window.submitOrderModal = function () {
  var o = createOrder(S.orderDraft.svcId, S.orderDraft.mode, $('ordTech') ? $('ordTech').value : '', $('ordNote') ? $('ordNote').value.trim() : '', $('ordPay') ? $('ordPay').value : 'cash');
  if (!o) return;
  S.orderDraft.mode = 'auto'; S.orderDraft.techId = ''; S.orderDraft.triageLevel = '';
  closeModal(); S.tab = 'orders'; render();
};

window.openOrdTrackModal = function (oid) {
  var o = S.orders.find(function (x) { return x.id === oid; }); if (!o) return;
  var eta = o.techId ? calcAlexEta(o.lat, o.lng, o.techLat || o.lat, o.techLng || o.lng) : null;
  modal('<div class="stk"><div class="btw"><strong>🗺️ #' + esc(o.id) + '</strong><button type="button" class="btn btn-soft btn-sm" onclick="closeModal()">✕</button></div>' +
    '<div id="trkMap" class="map-wrap"></div>' +
    '<div id="trkEtaBox" class="box-pri xs"><strong>' + esc(STATUS_AR[o.st] || o.st) + '</strong> • 👷 ' + esc(o.techNm) +
      (eta ? ('<br>⏱️ ETA: <strong>' + eta.etaMin + 'm</strong> (' + eta.roadKm + ' km)') : '') +
      '<br>📍 ' + esc(o.ad) + '</div>' +
    '<div class="g2">' +
      (o.techId ? '<button type="button" class="btn btn-cyan btn-sm" onclick="v2OpenTechQr(\'' + jsArg(o.techId) + '\',\'' + jsArg(o.id) + '\')">🪪 QR</button>' : '<span></span>') +
      '<button type="button" class="btn btn-soft btn-sm" onclick="openOrdChat(\'' + jsArg(o.id) + '\',\'client\')">💬 رسائل</button>' +
    '</div>' +
    (canSeeTechPhone(o) ? '<a class="btn btn-ok btn-sm" href="tel:' + esc(cleanPhone(o.techPh)) + '">📞 ' + esc(o.techPh) + '</a>' : '<div class="box-warn xs">🔒 رقم هاتف الفني يظهر بعد القبول.</div>') + '</div>');

  setTimeout(function () {
    var el = $('trkMap'); if (!el || typeof L === 'undefined') return;
    if (_v2GisMaps.trkMap) { try { _v2GisMaps.trkMap.remove(); } catch (e) {} }
    var m = L.map(el, { zoomControl: true, attributionControl: false }).setView([o.lat, o.lng], 13);
    _v2GisMaps.trkMap = m;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(m);
    L.circleMarker([o.lat, o.lng], { radius: 9, color: '#00b8d4', fillColor: '#00e5ff', fillOpacity: 0.9 }).addTo(m);
    if (o.techId) {
      L.circleMarker([o.techLat || o.lat, o.techLng || o.lng], { radius: 9, color: '#ff3d00', fillColor: '#ff6d00', fillOpacity: 0.9 }).addTo(m).bindPopup(esc(o.techNm));
      fetchOsrmRoute(o.techLat || o.lat, o.techLng || o.lng, o.lat, o.lng, function (rt) {
        if (!_v2GisMaps.trkMap) return;
        if (rt && rt.pts.length) {
          var pl = L.polyline(rt.pts, { color: '#00e5ff', weight: 4 }).addTo(m);
          m.fitBounds(pl.getBounds(), { padding: [24, 24] });
          if ($('trkEtaBox')) $('trkEtaBox').innerHTML += '<br>🛣️ <strong>OSRM:</strong> ' + rt.etaMin + 'm • ' + rt.roadKm + ' km';
        } else {
          L.polyline([[o.techLat || o.lat, o.techLng || o.lng], [o.lat, o.lng]], { color: '#ff6d00', dashArray: '6 6', weight: 3 }).addTo(m);
        }
      });
    }
  }, 50);
};

// 13) شاشات العميل
window.renderClient = function () {
  var c = S.customer, minor = isMinorAcc(c), adult = isAdultGuardian(c);
  var myOrds = S.orders.filter(function (o) { return c && o.clId === c.id; });
  var guardPendingOrds = adult ? S.orders.filter(function (o) { return o.st === 'awaiting_guardian' && canGuardianManageOrder(c, o); }) : [];
  var guardAlerts = adult ? S.minorAlerts.filter(function (a) {
    return (c.email && a.guardianEmail && normEmail(a.guardianEmail) === normEmail(c.email)) ||
           (c.ph && a.guardianPh && normPhoneKey(a.guardianPh) === normPhoneKey(c.ph));
  }) : [];
  var gBadge = guardPendingOrds.length + guardAlerts.length;

  var hdr = '<div class="hdr"><div class="hdr-brand">' + logoSvg(34, false) + '<div><span>نجدة</span><span class="sub">NAGDA</span></div></div><div class="row"><button type="button" class="btn btn-soft btn-sm" onclick="openAccountSwitchModal()" title="Switch">⇄</button><button type="button" class="btn btn-soft btn-sm" onclick="S.theme=S.theme===\'dark\'?\'light\':\'dark\';applyTheme();saveAll()">🌓</button></div></div>';
  var body = '';

  if (S.tab === 'home') {
    body = renderCheckInBanner() +
      '<div class="hero stk"><div class="btw"><div><div class="lg b">أهلاً يا ' + esc(c ? c.nm.split(' ')[0] : 'NAGDA') + ' 👋</div><div class="xs" style="color:#b6c7dc">' + (minor ? '🛡️ نظام حماية القُصّر (&lt;18)' : '👤 عميل / ولي أمر / قاصر محمي') + '</div></div><button type="button" class="btn btn-org btn-sm" onclick="openCheckInModal()">🛡️ اطمئنان</button></div>' +
      '<div class="xs" style="background:rgba(255,255,255,.07);padding:7px 9px;border-radius:10px">📍 ' + esc(formatShortAddr(S.gps)) + '</div>' +
      '<div class="g2"><button type="button" class="btn btn-cyan btn-sm" onclick="v2UpdateClientGps()">⚡ تحديد موقعي GPS</button><button type="button" class="btn btn-soft btn-sm" style="background:rgba(255,255,255,.1);color:#fff" onclick="openAddrModal()">🏠 تعديل العنوان</button></div></div>' +
      (minor ? '<div class="minor-bar stk"><button type="button" class="btn btn-indigo w100" onclick="v2OpenMinorSafeModal()">🛡️ طلب آمن للقاصر (Safe Request)</button></div>' : '') +
      '<div class="g2">' +
        '<button type="button" class="btn btn-pri" style="padding:12px 8px;flex-direction:column;gap:3px" onclick="v2OpenVoiceModal()"><span style="font-size:20px">🎤</span><span class="xs">اطلب بصوتك (مصري)</span></button>' +
        '<button type="button" class="btn btn-cyan" style="padding:12px 8px;flex-direction:column;gap:3px" onclick="v2OpenTriageModal(\'\')"><span style="font-size:20px">🧠</span><span class="xs">تصنيف خطورة الحالة</span></button>' +
      '</div>' +
      '<div class="card stk"><strong class="sm">⚡ اطلب خدمة طوارئ (توجيه بأسرع وصول ETA)</strong><div class="sv-grid">' + SERVICES.map(function (s) {
        return '<button type="button" class="sv-card" onclick="openOrderModal(\'' + s.id + '\')"><div class="sv-ic">' + s.ic + '</div><div><div class="b sm">' + esc(s.nm) + '</div><div class="xs mut">' + s.base + ' ج.م</div></div></button>';
      }).join('') + '</div></div>' +
      '<div class="card stk"><strong class="sm">🚨 خطوط الطوارئ الرسمية في مصر</strong><div class="em-grid">' + EMERGENCY_NUMS.map(function (e) {
        return '<a class="em-btn" href="tel:' + e.n + '"><span>' + e.ic + ' ' + e.nm + '</span><span class="mono">' + e.n + '</span></a>';
      }).join('') + '</div></div>';
  } else if (S.tab === 'map') {
    var topBar = '<div class="card stk">' +
      '<div class="g3">' +
        '<button type="button" class="btn ' + (S.clMapView === 'interactive' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.clMapView=\'interactive\';saveAll();render()">🛰️ تفاعلية</button>' +
        '<button type="button" class="btn ' + (S.clMapView === 'google' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.clMapView=\'google\';saveAll();render()">🗺️ جوجل</button>' +
        '<button type="button" class="btn ' + (S.clMapView === 'gis' ? 'btn-pri' : 'btn-soft') + ' btn-sm" onclick="S.clMapView=\'gis\';saveAll();render()">📊 ذكاء GIS</button>' +
      '</div>' +
      '<button type="button" class="btn btn-cyan btn-sm w100" onclick="v2UpdateClientGps()">⚡ تحديد موقعي بالـ GPS الآن</button>' +
    '</div>';
    if (S.clMapView === 'gis') {
      body = topBar + renderGisPanelHtml('clGisMap');
    } else {
      body = topBar + '<div class="card stk">' +
        '<div class="area-strip">' + ALEX_AREAS.map(function (a) {
          return '<button type="button" class="chip ' + (S.gps.area === a.nm ? 'on' : '') + '" onclick="S.gps.area=\'' + jsArg(a.nm) + '\';S.gps.lat=' + a.lat + ';S.gps.lng=' + a.lng + ';saveAll();render()">' + esc(a.nm) + '</button>';
        }).join('') + '</div>' +
        (S.clMapView === 'google'
          ? (isOffline() ? '<div class="box-warn xs ctr">📵 Offline</div>'
            : '<div class="row btw"><span class="xs b" style="color:var(--ok)">Google Maps</span><div class="row"><button type="button" class="chip ' + (S.googleMapType === 'm' ? 'on' : '') + '" onclick="S.googleMapType=\'m\';render()">Streets</button><button type="button" class="chip ' + (S.googleMapType === 'h' ? 'on' : '') + '" onclick="S.googleMapType=\'h\';render()">Satellite</button></div></div><div class="map-wrap tall"><iframe style="width:100%;height:100%;border:0" allowfullscreen src="' + buildGoogleEmbedUrl(S.gps.lat, S.gps.lng, S.googleMapType) + '"></iframe></div>')
          : '<div id="clMap" class="map-wrap tall"></div>') +
        '<div class="row"><input id="clPasteInp" class="inp mono xs" placeholder="Google Maps link / lat,lng..."><button type="button" class="btn btn-cyan btn-sm" onclick="applyPasteLoc()">OK</button></div>' +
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
    body = '<div class="card stk"><strong class="sm">👷 الفنيون (ETA)</strong>' +
      '<input class="inp" placeholder="Search..." value="' + esc(S.techSearch) + '" oninput="S.techSearch=this.value;render()">' +
      '<div class="g2"><select class="inp" onchange="S.techSvcFilter=this.value;render()"><option value="all">All</option>' + SERVICES.map(function (s) { return '<option value="' + s.id + '" ' + (S.techSvcFilter === s.id ? 'selected' : '') + '>' + s.ic + ' ' + esc(s.nm) + '</option>'; }).join('') + '</select>' +
      '<select class="inp" onchange="S.techSort=this.value;render()"><option value="dist" ' + (S.techSort === 'dist' ? 'selected' : '') + '>⏱️ ETA</option><option value="rate" ' + (S.techSort === 'rate' ? 'selected' : '') + '>⭐ Rating</option></select></div></div>' +
      (list.length ? list.map(function (t) {
        var rt = techRatingFull(t.id), eta = calcAlexEta(S.gps.lat, S.gps.lng, t.lat, t.lng);
        return '<div class="card stk"><div class="btw"><div><div class="b">' + esc(t.nm) + ' <span class="pill ok">✓</span></div><div class="xs mut">' + esc(t.area) + ' • ⏱️ <strong>' + eta.etaMin + 'm</strong> (' + eta.roadKm + ' km) • ' + t.fee + ' ج.م</div></div><div class="ctr"><div class="b" style="color:#ffb300">★ ' + (rt.cnt ? rt.avg : 'New') + '</div><span class="pill ' + eta.trafficCls + '">' + esc(eta.trafficLbl) + '</span></div></div>' +
          '<div class="row wrap" style="gap:5px"><button type="button" class="btn btn-cyan btn-sm" onclick="v2OpenTechQr(\'' + jsArg(t.id) + '\',\'\')">🪪 QR</button><button type="button" class="btn btn-soft btn-sm" onclick="openTechReviewsModal(\'' + jsArg(t.id) + '\')">💬 (' + rt.cnt + ')</button><button type="button" class="btn btn-pri btn-sm" onclick="S.orderDraft.mode=\'manual\';S.orderDraft.techId=\'' + jsArg(t.id) + '\';openOrderModal(\'' + jsArg(t.svc) + '\')">⚡</button></div></div>';
      }).join('') : '<div class="card ctr xs mut">لا يوجد فنيون معتمدون حالياً (يمكن إضافة بيانات العرض من إعدادات الإدارة).</div>');
  } else if (S.tab === 'orders') {
    body = '<div class="stk"><strong class="sm">📋 طلباتي (' + myOrds.length + ')</strong>' +
      (myOrds.length ? myOrds.map(function (o) {
        var seePh = canSeeTechPhone(o);
        return '<div class="card stk"><div class="btw"><strong>#' + esc(o.id) + ' • ' + esc(o.svcNm) + '</strong><span class="pill ' + (STATUS_CLS[o.st] || '') + '">' + esc(STATUS_AR[o.st] || o.st) + '</span></div>' +
          '<div class="xs mut">👷 ' + esc(o.techNm) + ' • ' + o.price + ' ج.م (' + esc(v2PayLbl(o.pay)) + ')' +
          (!o.isMinorOrder ? (' • 🔐 OTP: <strong class="mono">' + esc(o.visitOtp || o.pin) + '</strong>') : '') +
          '<br>📍 ' + esc(o.ad) + '</div>' +
          v2PayBox(o) +
          '<div class="row wrap" style="gap:5px"><button type="button" class="btn btn-cyan btn-sm" onclick="openOrdTrackModal(\'' + jsArg(o.id) + '\')">🗺️</button>' +
          (o.techId ? '<button type="button" class="btn btn-soft btn-sm" onclick="v2OpenTechQr(\'' + jsArg(o.techId) + '\',\'' + jsArg(o.id) + '\')">🪪 QR</button>' : '') +
          '<button type="button" class="btn btn-soft btn-sm" onclick="openOrdChat(\'' + jsArg(o.id) + '\',\'client\')">💬 رسائل</button>' +
          (seePh ? '<a class="btn btn-ok btn-sm" href="tel:' + esc(cleanPhone(o.techPh)) + '">📞 اتصال</a>' : '') +
          (o.st === 'done' && o.techId ? '<button type="button" class="btn btn-pri btn-sm" onclick="openReviewModal(\'' + jsArg(o.techId) + '\')">⭐</button>' : '') +
          (o.st !== 'done' && o.st !== 'cancelled' ? '<button type="button" class="btn btn-red btn-sm" onclick="v2CancelOrder(\'' + jsArg(o.id) + '\')">إلغاء</button>' : '') +
          '</div></div>';
      }).join('') : '<div class="card ctr xs mut">لا توجد طلبات مسجّلة حتى الآن.</div>') + '</div>';
  } else if (S.tab === 'guardian' && adult) {
    var trackedMinorOrds = S.orders.filter(function (o) { return o.isMinorOrder && canGuardianManageOrder(c, o); });
    var myNotifs = S.visitNotifs.filter(function (n) {
      return (c.email && n.guardianEmail && normEmail(n.guardianEmail) === normEmail(c.email)) ||
             (c.ph && n.guardianPh && normPhoneKey(n.guardianPh) === normPhoneKey(c.ph));
    });
    body = '<div class="stk"><div class="card stk"><strong class="sm">👨‍👩‍👧 ولي الأمر</strong><div class="xs mut"><span class="mono">' + esc(c.email || '—') + '</span> • <span class="mono">' + esc(c.ph || '—') + '</span></div></div>' +
      (guardAlerts.length ? '<div class="card stk"><strong class="sm" style="color:var(--red)">🚨 تنبيهات الخطر الفوري (' + guardAlerts.length + ')</strong>' + guardAlerts.map(function (a) {
        return '<div class="box-red xs"><strong>[' + esc(a.t) + '] ' + esc(a.childNm) + '</strong>: ' + esc(a.reason) + '<br>📍 ' + esc(a.ad) + '</div>';
      }).join('') + '</div>' : '') +
      (trackedMinorOrds.length ? trackedMinorOrds.map(function (o) {
        return '<div class="card stk"><div class="btw"><strong>🛡️ #' + esc(o.id) + ' — ' + esc(o.clNm) + '</strong><span class="pill ' + (STATUS_CLS[o.st] || 'warn') + '">' + esc(STATUS_AR[o.st] || o.st) + '</span></div>' +
          '<div class="xs"><strong>' + esc(o.techNm) + '</strong> • ' + esc(o.svcNm) + ' (' + o.price + ' ج.م)</div>' +
          (o.st === 'awaiting_guardian'
            ? '<label class="row xs"><input id="admAdult_' + esc(o.id) + '" type="checkbox"><span>أقرّ بحضور شخص بالغ مسؤول مع القاصر طوال الزيارة</span></label>' +
              '<div class="g2"><button type="button" class="btn btn-ok btn-sm" onclick="v2ApproveMinorOrder(\'' + jsArg(o.id) + '\')">✅ موافقة</button><button type="button" class="btn btn-red btn-sm" onclick="v2RejectMinorOrder(\'' + jsArg(o.id) + '\')">⛔ رفض</button></div>'
            : '<div class="box-ok xs btw"><span>🔐 OTP: <strong class="mono lg">' + esc(o.visitOtp || o.pin) + '</strong></span><button type="button" class="btn btn-cyan btn-sm" onclick="openOrdTrackModal(\'' + jsArg(o.id) + '\')">🗺️</button></div>') +
        '</div>';
      }).join('') : '<div class="card ctr xs mut">لا توجد طلبات قُصّر مرتبطة بك حالياً.</div>') +
      '<div class="card stk"><strong class="sm">🔔 إشعارات الزيارة</strong>' +
      (myNotifs.length ? myNotifs.slice(0, 12).map(function (n) {
        return '<div class="xs" style="border-bottom:1px solid var(--bd);padding:5px 0"><strong>[' + esc(n.t) + '] ' + esc(n.stage) + '</strong> — #' + esc(n.orderId) + '<br><span class="mut">' + esc(n.detail) + '</span></div>';
      }).join('') : '<div class="xs mut">—</div>') + '</div></div>';
  } else {
    body = '<div class="stk"><div class="card stk"><div class="btw"><div><div class="b">' + esc(c ? c.nm : '—') + '</div><div class="xs mut mono">' + esc(c ? (c.email || '—') : '') + '</div><div class="xs mut mono">📱 ' + esc(c ? c.ph : '') + '</div></div><span class="pill pri">' + esc(provLabel(c && c.provider)) + '</span></div>' +
      '<div class="g2"><button type="button" class="btn btn-ok btn-sm" onclick="v2OpenChangePhone(\'client\')">📱 تعديل رقم الهاتف</button><button type="button" class="btn btn-soft btn-sm" onclick="openCheckInModal()">🛡️ اطمئنان</button></div></div>' +
      '<div class="card stk"><strong class="sm">🎨 اللغة والمظهر</strong><div class="row">' + renderLangSelectHtml() + '<button type="button" class="btn btn-soft btn-sm" onclick="S.theme=S.theme===\'dark\'?\'light\':\'dark\';applyTheme();saveAll()">🌓</button></div></div>' +
      '<div class="card stk"><strong class="sm">💾 NGDA1 Backup</strong><div class="g2"><button type="button" class="btn btn-ok btn-sm" onclick="genRecoveryCode()">🔑 NGDA1</button><button type="button" class="btn btn-soft btn-sm" onclick="openRestoreModal()">🔄 Restore</button></div></div>' +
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
  scheduleTranslateDom();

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

// 14) بوابة الفني
window.v2TechAct = function (oid, act) {
  var o = S.orders.find(function (x) { return x.id === oid; }); if (!o) return;
  if (act === 'accept') { o.st = 'accepted'; o.moveDeadline = Date.now() + Number(S.slaCfg.moveSec || 180) * 1000; }
  else if (act === 'move') { o.st = 'moving'; }
  else if (act === 'arrived') { o.st = 'arrived'; }
  else if (act === 'start') {
    var v = arToEnDigits(($('otp_' + oid) && $('otp_' + oid).value) || '').replace(/\D/g, '');
    if (v !== String(o.visitOtp || o.pin)) { toast('⛔ OTP'); return; }
    o.st = 'in_progress'; o.visitStartedWithOtp = true;
  } else if (act === 'done') { o.st = 'done'; }
  if (o.isMinorOrder) v2AddVisitNotif(o, STATUS_AR[o.st] || o.st, o.techNm);
  saveAll(); syncOrderFirebase(o); render();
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
        '<div class="box-warn xs w100">لا يمكنك الدخول إلا بعد موافقة الإدارة من قسم «التوثيق».</div>' +
        '<button type="button" class="btn btn-cyan w100" onclick="pullFromFirebase(false);loadAll();render()">🔄 تحديث الحالة</button>' +
      '</div></div>';
    scheduleTranslateDom();
    return;
  }

  var myOrds = S.orders.filter(function (o) { return o.techId === t.id; });
  $('view').innerHTML = '<div class="hdr"><div class="b">👷 ' + esc(t.nm) + '</div><div class="row"><button type="button" class="btn btn-cyan btn-sm" onclick="v2OpenTechQr(\'' + jsArg(t.id) + '\',\'\')">🪪 QR</button><button type="button" class="btn btn-soft btn-sm" onclick="S.onboardDone=false;S.authMode=\'login\';render()">خروج</button></div></div><div class="main">' +
    '<div class="hero stk"><div class="btw"><div><div class="b lg">' + esc(t.nm) + '</div><div class="xs" style="color:#b6c7dc">' + esc(t.area) + ' • <span class="mono">' + esc(t.techCode) + '</span></div></div><span class="pill ok">✓</span></div>' +
    '<div class="g3">' +
      '<button type="button" class="btn ' + (t.available === false ? 'btn-red' : 'btn-ok') + ' btn-sm" onclick="v2ToggleTechAvail(\'' + jsArg(t.id) + '\')">' + (t.available === false ? '🔴 مشغول' : '🟢 متاح') + '</button>' +
      '<button type="button" class="btn btn-cyan btn-sm" onclick="v2UpdateTechGps(\'' + jsArg(t.id) + '\')">📍 GPS</button>' +
      '<button type="button" class="btn btn-soft btn-sm" style="background:rgba(255,255,255,.1);color:#fff" onclick="v2OpenChangePhone(\'tech\')">📱 رقمي</button>' +
    '</div></div>' +
    (myOrds.length ? myOrds.map(function (o) {
      var maskAddr = o.isMinorOrder && !o.guardianApproved;
      var shownAddr = maskAddr ? ('🔒 ' + (o.area || 'الإسكندرية')) : o.ad;
      return '<div class="card stk"><div class="btw"><strong>#' + esc(o.id) + ' • ' + esc(o.svcNm) + '</strong><span class="pill ' + (STATUS_CLS[o.st] || '') + '">' + esc(STATUS_AR[o.st] || o.st) + '</span></div>' +
        '<div class="xs mut">' + esc(o.clNm) + ' • 📍 ' + esc(shownAddr) + '</div>' +
        (o.st === 'pending_accept' ? '<button type="button" class="btn btn-ok btn-sm" onclick="v2TechAct(\'' + jsArg(o.id) + '\',\'accept\')">✅ قبول</button>' : '') +
        (o.st === 'accepted' ? '<button type="button" class="btn btn-pri btn-sm" onclick="v2TechAct(\'' + jsArg(o.id) + '\',\'move\')">🚗 في الطريق</button>' : '') +
        (o.st === 'moving' ? '<button type="button" class="btn btn-cyan btn-sm" onclick="v2TechAct(\'' + jsArg(o.id) + '\',\'arrived\')">📍 وصلت</button>' : '') +
        (o.st === 'arrived' ? '<div class="row"><input id="otp_' + esc(o.id) + '" class="inp mono" maxlength="4" inputmode="numeric" placeholder="OTP"><button type="button" class="btn btn-ok btn-sm" onclick="v2TechAct(\'' + jsArg(o.id) + '\',\'start\')">🔐 بدء</button></div>' : '') +
        (o.st === 'in_progress' ? '<button type="button" class="btn btn-ok btn-sm" onclick="v2TechAct(\'' + jsArg(o.id) + '\',\'done\')">🏁 إنهاء</button>' : '') +
        '<div class="g2"><button type="button" class="btn btn-soft btn-sm" onclick="openOrdChat(\'' + jsArg(o.id) + '\',\'tech\')">💬 رسائل</button>' +
        (!maskAddr ? '<a class="btn btn-ok btn-sm" href="tel:' + esc(cleanPhone(o.clPh)) + '">📞 اتصال</a>' : '<span class="xs mut ctr">🔒</span>') + '</div></div>';
    }).join('') : '<div class="card ctr xs mut">لا توجد طلبات مسندة لك حالياً.</div>') + '</div>';
  scheduleTranslateDom();
};

// 15) لوحة الإدارة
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
    scheduleTranslateDom();
    setTimeout(function () { mountGisMap('adminGisMap'); }, 50);
    return;
  }

  _origRenderAdminV2();

  var tabsEl = document.querySelector('#view .tabs');
  if (tabsEl && !tabsEl.querySelector('[data-v2-gis]')) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'tbtn'; b.setAttribute('data-v2-gis', '1');
    b.textContent = '📊 GIS التنبؤ والموثوقية';
    b.onclick = function () { S.adminTab = 'gis'; render(); };
    tabsEl.insertBefore(b, tabsEl.children[1] || null);
  }
  if (S.adminTab === 'settings') {
    var mainEl = document.querySelector('#view .main');
    if (mainEl && !$('v3DemoCard')) {
      var dCard = document.createElement('div');
      dCard.id = 'v3DemoCard'; dCard.className = 'card stk';
      dCard.innerHTML = '<strong class="sm">🎓 تجهيز بيانات العرض الجامعي</strong>' +
        '<div class="xs mut">يضيف 5 فنيين معتمدين بأكواد QR في مناطق الإسكندرية (سموحة، سيدي جابر، ميامي، سان ستيفانو، أبيس) لتجربة الـ ETA ومسار OSRM فوراً.</div>' +
        '<div class="g2"><button type="button" class="btn btn-ok btn-sm" onclick="v2LoadDemoData()">✨ تعبئة فنيين للعرض</button><button type="button" class="btn btn-red btn-sm" onclick="v2ClearDemoData()">🗑️ مسح التجريبي</button></div>';
      mainEl.insertBefore(dCard, mainEl.firstChild);
    }
    if (mainEl && !$('v2FbAuthCard')) {
      var card = document.createElement('div');
      card.id = 'v2FbAuthCard'; card.className = 'card stk';
      card.innerHTML = '<strong class="sm">🔐 Firebase Auth (Google / Facebook / Microsoft)</strong>' +
        '<input id="fbaKey" class="inp mono" value="' + esc(S.fbAuthCfg.apiKey) + '" placeholder="Firebase Web API Key">' +
        '<input id="fbaDom" class="inp mono" value="' + esc(S.fbAuthCfg.authDomain) + '" placeholder="your-app.firebaseapp.com">' +
        '<input id="fbaPrj" class="inp mono" value="' + esc(S.fbAuthCfg.projectId) + '" placeholder="Firebase Project ID">' +
        '<button type="button" class="btn btn-indigo btn-sm" onclick="v2SaveFbAuthCfg()">حفظ إعدادات Firebase Auth</button>';
      mainEl.appendChild(card);
    }
  }
  scheduleTranslateDom();
};
window.v2SaveFbAuthCfg = function () {
  S.fbAuthCfg = {
    apiKey: ($('fbaKey') && $('fbaKey').value.trim()) || '',
    authDomain: ($('fbaDom') && $('fbaDom').value.trim()) || '',
    projectId: ($('fbaPrj') && $('fbaPrj').value.trim()) || ''
  };
  saveAll(); toast('✅');
};

// 16) ربط المراقب التلقائي لترجمة أي نافذة أو شات من app.js / extras.js فوراً
['modal', 'openCsDrawer', 'toast', 'render'].forEach(function (fn) {
  if (typeof window[fn] === 'function') {
    var orig = window[fn];
    window[fn] = function () {
      var r = orig.apply(this, arguments);
      scheduleTranslateDom();
      return r;
    };
  }
});

if (typeof MutationObserver !== 'undefined') {
  var mo = new MutationObserver(function () {
    if (!_trBusy && S.lang && S.lang !== 'ar') scheduleTranslateDom();
  });
  mo.observe(document.body, { childList: true, subtree: true });
}

applyTheme();
render();

})();
