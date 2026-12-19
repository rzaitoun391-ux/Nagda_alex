'use strict';

/* ============================================================================
 * NAGDA (نجدة) — map.js
 * محرك الخرائط والـ GPS والملاحة الخارجية (Leaflet + خرائط جوجل + أوفلاين GIS)
 * ============================================================================ */

var _maps = {};
var _gpsWatchId = null, _gpsWatchTimer = null, _gpsBest = null;

/* معالم مرجعية دقيقة في الإسكندرية لتحسين مطابقة GPS مع Google Maps */
var NAGDA_LANDMARKS = [
  { nm: 'صيدلية د. سيادة رضا (أبو قير)', area: 'سان ستيفانو', lat: 31.2448, lng: 29.9698 },
  { nm: 'مستشفى الجهاز الهضمي والكبد (أبو قير)', area: 'سان ستيفانو', lat: 31.2452, lng: 29.9706 },
  { nm: 'محطة ترام سان ستيفانو', area: 'سان ستيفانو', lat: 31.2458, lng: 29.9694 },
  { nm: 'جامعة الإسكندرية الأهلية (أبيس)', area: 'جامعة الإسكندرية الأهلية (أبيس)', lat: 31.2145, lng: 29.9768 },
  { nm: 'مكتبة الإسكندرية', area: 'الشاطبي', lat: 31.2089, lng: 29.9092 },
  { nm: 'محطة سيدي جابر', area: 'سيدي جابر', lat: 31.2184, lng: 29.9424 }
];

function nearestLandmark(lat, lng) {
  var best = null, bd = 0.25; /* داخل 250 متر فقط */
  NAGDA_LANDMARKS.forEach(function (lm) {
    var d = haversineKm(lat, lng, lm.lat, lm.lng);
    if (d <= bd) { bd = d; best = lm; }
  });
  return best;
}

/**
 * استخراج خط العرض والطول من أي رابط Google Maps أو إحداثيات منسوخة
 */
function parseAnyLocationInput(raw) {
  var s = arToEnDigits(String(raw || '').trim());
  try {
    if (s.indexOf('%') >= 0) s = decodeURIComponent(s);
  } catch (e) {}
  if (!s) return null;

  if (/maps\.app\.goo\.gl|goo\.gl\/maps/i.test(s)) {
    return { error: 'الرابط ده مختصر — اضغطي مطوّلاً على النقطة الزرقاء في Google Maps وانسخي الأرقام.' };
  }

  var lat = null, lng = null, m;
  if ((m = s.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/))) {
    lat = +m[1]; lng = +m[2];
  } else if ((m = s.match(/(?:[?&](?:q|query|ll|center|destination)=|geo:)(-?\d{1,2}\.\d+)[,\s]+(-?\d{1,3}\.\d+)/i))) {
    lat = +m[1]; lng = +m[2];
  } else if ((m = s.match(/@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/))) {
    lat = +m[1]; lng = +m[2];
  } else if ((m = s.match(/(-?\d{1,2}\.\d+)[\s,;،]+(-?\d{1,3}\.\d+)/))) {
    lat = +m[1]; lng = +m[2];
  }

  if (!isValidLatLng(lat, lng)) return null;
  if (lat < 30.2 && lat > 29.0 && lng > 30.2 && lng < 32.0) {
    var t = lat; lat = lng; lng = t;
  }
  return { lat: lat, lng: lng, landmark: nearestLandmark(lat, lng) };
}

/**
 * جلب اسم الشارع ورقم المبنى من OpenStreetMap عند توفر الإنترنت
 */
function reverseGeocodeOnline(lat, lng, cb) {
  if (isOffline()) {
    if (cb) cb(null);
    return;
  }
  fetchWithTimeout(
    'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=ar&lat=' + lat + '&lon=' + lng,
    { method: 'GET' },
    6000
  )
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      if (j && j.address) {
        var a = j.address;
        var lm = nearestLandmark(lat, lng);
        if (cb) {
          cb({
            area: (lm && lm.area) || nearestAlexArea(lat, lng).nm,
            street: a.road || a.pedestrian || a.neighbourhood || (lm ? 'شارع أبو قير' : ''),
            bldgNo: a.house_number || '',
            landmark: lm ? lm.nm : ''
          });
        }
        return;
      }
      if (cb) cb(null);
    })
    .catch(function () { if (cb) cb(null); });
}

/**
 * إيقاف تتبع الـ GPS وتثبيت أدق قراءة تم التقاطها ومطابقتها مع معالم Google Maps
 */
function stopGpsWatch(finalize, onDone, onGeo) {
  if (_gpsWatchId != null) {
    try { navigator.geolocation.clearWatch(_gpsWatchId); } catch (e) {}
    _gpsWatchId = null;
  }
  if (_gpsWatchTimer) {
    clearTimeout(_gpsWatchTimer);
    _gpsWatchTimer = null;
  }
  var best = _gpsBest;
  _gpsBest = null;

  if (finalize && best) {
    var lm = nearestLandmark(best.lat, best.lng);
    if (lm) {
      best.area = lm.area;
      best.landmark = lm.nm;
    }
    if (onDone) onDone(best);
    toast('GPS ↔ Google Maps: ' + best.area + (lm ? ' (' + lm.nm + ')' : '') + ' • ±' + best.acc + 'م ✓');
    if (onGeo) {
      reverseGeocodeOnline(best.lat, best.lng, function (info) {
        if (info) onGeo(Object.assign({}, best, info));
      });
    }
  }
}

/**
 * التقاط قراءة GPS عالية الدقة عبر مراقبة العينات لمدة 12 ثانية
 */
function quickGps(onDone, onGeo, onProgress) {
  if (!navigator.geolocation) {
    toast('المتصفح لا يدعم GPS — حدّدي الدبوس يدوياً أو افتحي Google Maps');
    return;
  }
  stopGpsWatch(false);
  var ts = Date.now();
  toast('🛰️ جاري ربط GPS بنظام Google Maps...');

  _gpsWatchTimer = setTimeout(function () {
    if (_gpsBest) stopGpsWatch(true, onDone, onGeo);
    else {
      stopGpsWatch(false);
      toast('تعذر التقاط GPS — تأكدي من تفعيل الموقع الدقيق');
    }
  }, 12000);

  _gpsWatchId = navigator.geolocation.watchPosition(
    function (pos) {
      var lat = pos.coords.latitude;
      var lng = pos.coords.longitude;
      var acc = Math.max(1, Math.round(pos.coords.accuracy || 999));
      var lm = nearestLandmark(lat, lng);
      var sample = {
        lat: lat,
        lng: lng,
        acc: acc,
        area: (lm && lm.area) || nearestAlexArea(lat, lng).nm,
        landmark: lm ? lm.nm : '',
        googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=' + lat.toFixed(6) + ',' + lng.toFixed(6),
        ts: ts
      };

      if (!_gpsBest || acc <= _gpsBest.acc) {
        _gpsBest = sample;
        if (onProgress) onProgress(sample);
      }
      if (acc <= 12) stopGpsWatch(true, onDone, onGeo);
    },
    function (err) {
      if (_gpsBest) {
        stopGpsWatch(true, onDone, onGeo);
        return;
      }
      stopGpsWatch(false);
      toast(err && err.code === 1 ? 'تم رفض إذن الموقع — فعّلي الموقع الدقيق في Chrome' : 'تعذر التقاط GPS');
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
  );
}

/**
 * فتح تطبيق Google Maps مباشرة على موقع المستخدم
 */
function openInGoogleMapsApp(lat, lng) {
  var la = Number(lat || 31.2156).toFixed(6);
  var ln = Number(lng || 29.9553).toFixed(6);
  var url = 'https://www.google.com/maps/search/?api=1&query=' + la + ',' + ln;
  try {
    window.open(url, '_blank', 'noopener');
  } catch (e) {
    location.href = url;
  }
}

/**
 * أيقونة دبوس الموقع المخصصة لخريطة Leaflet
 */
function makePinIcon() {
  return window.L.divIcon({
    html: '<svg width="32" height="42" viewBox="0 0 36 46"><path d="M18 1C8.6 1 1 8.5 1 17.8C1 29.5 18 45 18 45C18 45 35 29.5 35 17.8C35 8.5 27.4 1 18 1Z" fill="#ff4500" stroke="#00e5ff" stroke-width="2.5"/><circle cx="18" cy="17.5" r="6.5" fill="#fff"/></svg>',
    className: '',
    iconSize: [32, 42],
    iconAnchor: [16, 42]
  });
}

/**
 * إنشاء الخريطة التفاعلية (Leaflet قمر صناعي/شوارع أو Canvas GIS أوفلاين)
 */
function createMap(id, opts) {
  destroyMap(id);
  var host = $(id);
  if (!host) return null;
  opts = opts || {};
  var lat = Number(opts.lat || 31.2156);
  var lng = Number(opts.lng || 29.9553);

  /* الخريطة التفاعلية Leaflet (مع القمر الصناعي والشوارع) */
  if (typeof window.L !== 'undefined' && !isOffline() && S.mapMode !== 'gis') {
    host.innerHTML = '<div id="' + id + '_lf" style="width:100%;height:100%;z-index:1"></div>';
    var mdiv = document.createElement('div');
    mdiv.className = 'map-mode';
    mdiv.innerHTML =
      '<button type="button" data-m="sat" class="' + (S.mapMode === 'sat' ? 'on' : '') + '">قمر صناعي</button>' +
      '<button type="button" data-m="osm" class="' + (S.mapMode === 'osm' ? 'on' : '') + '">شوارع</button>' +
      '<button type="button" data-m="gis">أوفلاين</button>';
    host.appendChild(mdiv);

    var lmap = window.L.map(id + '_lf', { center: [lat, lng], zoom: opts.zoom || 15 });
    var satL = window.L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19 });
    var osmL = window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 });
    (S.mapMode === 'osm' ? osmL : satL).addTo(lmap);

    var pinM = null;
    if (opts.pin && isValidLatLng(opts.pin.lat, opts.pin.lng)) {
      pinM = window.L.marker([+opts.pin.lat, +opts.pin.lng], { draggable: !!opts.onClick, icon: makePinIcon() }).addTo(lmap);
      if (opts.onClick) {
        pinM.on('dragend', function () {
          var ll = pinM.getLatLng();
          opts.onClick({ lat: ll.lat, lng: ll.lng });
        });
      }
      if (opts.acc) {
        window.L.circle([+opts.pin.lat, +opts.pin.lng], { radius: opts.acc, color: '#00e5ff', fillOpacity: 0.14 }).addTo(lmap);
      }
    }

    (opts.markers || []).forEach(function (m) {
      if (!isValidLatLng(m.lat, m.lng)) return;
      window.L.circleMarker([+m.lat, +m.lng], { radius: 8, color: '#fff', fillColor: m.color || '#ff5c00', fillOpacity: 1 })
        .bindTooltip(m.lbl || '', { permanent: true, direction: 'top' })
        .addTo(lmap);
    });

    (opts.lines || []).forEach(function (ln) {
      window.L.polyline(ln.pts, { color: ln.color || '#00e5ff', weight: 3, dashArray: '6,6' }).addTo(lmap);
    });

    if (opts.onClick) {
      lmap.on('click', function (e) {
        if (pinM) pinM.setLatLng(e.latlng);
        else pinM = window.L.marker(e.latlng, { draggable: true, icon: makePinIcon() }).addTo(lmap);
        opts.onClick({ lat: e.latlng.lat, lng: e.latlng.lng });
      });
    }

    mdiv.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || !b.dataset.m) return;
      S.mapMode = b.dataset.m;
      if (S.mapMode === 'gis') {
        createMap(id, opts);
        return;
      }
      lmap.removeLayer(satL);
      lmap.removeLayer(osmL);
      (S.mapMode === 'osm' ? osmL : satL).addTo(lmap);
      mdiv.querySelectorAll('button').forEach(function (x) {
        x.classList.toggle('on', x.dataset.m === S.mapMode);
      });
    });

    setTimeout(function () { try { lmap.invalidateSize(); } catch (e) {} }, 100);
    _maps[id] = {
      setPin: function (la, ln, recenter) {
        if (pinM) pinM.setLatLng([la, ln]);
        if (recenter) lmap.setView([la, ln], 16);
      },
      destroy: function () { try { lmap.remove(); } catch (e) {} }
    };
    return _maps[id];
  }

  /* الخريطة البديلة أوفلاين (Canvas GIS) */
  host.innerHTML = '';
  var cv = document.createElement('canvas');
  host.appendChild(cv);
  var ctx = cv.getContext('2d');
  var st = { lat: lat, lng: lng, pin: opts.pin || { lat: lat, lng: lng } };

  function drawOff() {
    var r = host.getBoundingClientRect();
    cv.width = Math.max(240, Math.floor(r.width || 360));
    cv.height = Math.max(180, Math.floor(r.height || 240));
    ctx.fillStyle = '#08162a';
    ctx.fillRect(0, 0, cv.width, cv.height);

    ALEX_AREAS.forEach(function (a) {
      var x = cv.width / 2 + (a.lng - st.lng) * 460;
      var y = cv.height / 2 - (a.lat - st.lat) * 520;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '10px Tahoma';
      ctx.fillText(a.nm, x + 5, y + 3);
    });

    var px = cv.width / 2 + (st.pin.lng - st.lng) * 460;
    var py = cv.height / 2 - (st.pin.lat - st.lat) * 520;
    ctx.fillStyle = '#ff4500';
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, 6.283);
    ctx.fill();
    ctx.stroke();
  }

  cv.onclick = function (e) {
    if (!opts.onClick) return;
    var r = cv.getBoundingClientRect();
    var ll = {
      lat: st.lat - ((e.clientY - r.top - cv.height / 2) / 520),
      lng: st.lng + ((e.clientX - r.left - cv.width / 2) / 460)
    };
    st.pin = ll;
    drawOff();
    opts.onClick(ll);
  };

  drawOff();
  _maps[id] = {
    setPin: function (la, ln) {
      st.lat = la;
      st.lng = ln;
      st.pin = { lat: la, lng: ln };
      drawOff();
    },
    destroy: function () {}
  };
  return _maps[id];
}

function destroyMap(id) {
  if (_maps[id]) {
    _maps[id].destroy();
    delete _maps[id];
  }
}
function destroyAllMaps() {
  Object.keys(_maps).forEach(destroyMap);
}

/**
 * رابط تضمين خرائط جوجل الرسمية بالعربي (متوافق مع إحداثيات GPS)
 */
function buildGoogleEmbedUrl(lat, lng, mapType) {
  var t = mapType === 'sat' ? 'k' : (mapType === 'h' ? 'h' : (mapType || 'm'));
  return 'https://maps.google.com/maps?q=' + Number(lat).toFixed(6) + ',' + Number(lng).toFixed(6) + '&hl=ar&z=18&t=' + t + '&ie=UTF8&output=embed';
}

/**
 * أزرار فتح الموقع في تطبيقات الملاحة الخارجية (Google Maps / Waze / نسخ الإحداثيات)
 */
function externalNavLinksHtml(lat, lng) {
  var la = Number(lat).toFixed(6);
  var ln = Number(lng).toFixed(6);
  var gSearch = 'https://www.google.com/maps/search/?api=1&query=' + la + ',' + ln;
  var gDir = 'https://www.google.com/maps/dir/?api=1&destination=' + la + ',' + ln + '&travelmode=driving';
  return '<div class="g2">' +
    '<a class="btn btn-ok btn-sm" target="_blank" rel="noopener" href="' + gSearch + '">🗺️ فتح في Google Maps</a>' +
    '<a class="btn btn-pri btn-sm" target="_blank" rel="noopener" href="' + gDir + '">🧭 توجيه Google Maps</a>' +
    '<a class="btn btn-cyan btn-sm" target="_blank" rel="noopener" href="https://waze.com/ul?ll=' + la + ',' + ln + '&navigate=yes">🚗 Waze</a>' +
    '<button type="button" class="btn btn-soft btn-sm" onclick="copyTxt(\'' + la + ', ' + ln + '\')">📋 نسخ الإحداثيات</button>' +
  '</div>';
}
