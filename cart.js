/* MarCilok - Keranjang pesanan + alamat antar COD berbatas radius (dipakai di semua halaman)

   PENGATURAN YANG MUNGKIN ANDA UBAH:
   - WA_NUMBER      : nomor WhatsApp penerima nota (format 62..., tanpa + atau 0 di depan)
   - STORE          : titik pusat pengantaran (koordinat alamat MarCilok)
   - RADIUS_KM      : jarak maksimal pengantaran dari titik pusat, dalam kilometer
   - SHOW_STORE_MARKER : false = penanda "MarCilok" di peta disembunyikan                        */
(function () {
  'use strict';
  var WA_NUMBER = '6285233561546';
  var STORE = { lat: -7.626138, lng: 111.093141 };
  var RADIUS_KM = 3;
  var SHOW_STORE_MARKER = true;

  var LEAFLET_CSS = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css';
  var LEAFLET_JS = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
  var KEY = 'marcilok_cart_v1', INFO_KEY = 'marcilok_cart_info_v1', MAX_QTY = 999;

  var CATALOG = [
    { id: 'original', name: 'Cilok Original', price: 5000, img: 'images/menu-original.jpg' },
    { id: 'pedas',    name: 'Cilok Pedas',    price: 7000, img: 'images/menu-pedas.jpg' },
    { id: 'keju',     name: 'Cilok Isi Keju', price: 8000, img: 'images/menu-isi-keju.jpg' },
    { id: 'mercon',   name: 'Cilok Mercon',   price: 8000, img: 'images/menu-mercon.jpg' }
  ];
  var byId = {};
  CATALOG.forEach(function (p) { byId[p.id] = p; });

  function rp(n) { return 'Rp' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function clampQty(q) { q = parseInt(q, 10); if (isNaN(q) || q < 1) q = 1; return Math.min(q, MAX_QTY); }
  function fmtKm(d) { return d.toFixed(1).replace('.', ','); }
  var RADIUS_TXT = (RADIUS_KM % 1 === 0) ? String(RADIUS_KM) : fmtKm(RADIUS_KM);
  function distKm(a, b) {            /* jarak garis lurus (haversine) */
    var R = 6371, rad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  /* ---------- penyimpanan ---------- */
  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || '{}'), c = {};
      Object.keys(o).forEach(function (k) { if (byId[k] && parseInt(o[k], 10) > 0) c[k] = clampQty(o[k]); });
      return c;
    } catch (e) { return {}; }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} }
  function loadInfo() { try { return JSON.parse(localStorage.getItem(INFO_KEY) || '{}'); } catch (e) { return {}; } }
  function saveInfo() {
    try {
      localStorage.setItem(INFO_KEY, JSON.stringify({
        name: nameEl.value, note: noteEl.value, address: addrEl.value,
        lat: point ? point.lat : null, lng: point ? point.lng : null
      }));
    } catch (e) {}
  }

  var cart = load();
  function count() { return Object.keys(cart).reduce(function (s, k) { return s + cart[k]; }, 0); }
  function total() { return Object.keys(cart).reduce(function (s, k) { return s + cart[k] * byId[k].price; }, 0); }

  /* ---------- DOM drawer & toast ---------- */
  var WA_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.9L2 22l5.25-1.38A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 1 1 6.97 3.85Zm4.5-6.13c-.25-.12-1.46-.72-1.69-.8-.22-.08-.39-.12-.55.12-.17.25-.64.8-.78.96-.14.17-.29.19-.53.06-.25-.12-1.04-.38-1.98-1.22-.73-.65-1.22-1.46-1.37-1.7-.14-.25-.02-.38.1-.5.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47c-.17 0-.43.06-.65.31-.22.25-.85.83-.85 2.03s.87 2.36 1 2.52c.12.17 1.71 2.61 4.14 3.66.58.25 1.03.4 1.38.51.58.18 1.1.16 1.52.1.46-.07 1.46-.6 1.66-1.17.2-.58.2-1.07.14-1.17-.06-.1-.22-.16-.47-.29Z"/></svg>';
  var root = document.createElement('div');
  root.innerHTML =
    '<div class="cart-overlay" data-cart-close></div>' +
    '<aside class="cart-drawer" id="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-title" aria-hidden="true">' +
      '<div class="cart-head"><div><span class="cart-kicker">Pesananmu</span><h2 id="cart-title">Keranjang</h2></div>' +
      '<button type="button" class="cart-close" data-cart-close aria-label="Tutup keranjang"><span aria-hidden="true">×</span></button></div>' +
      '<form class="cart-form" id="cart-form" novalidate>' +
        '<div class="cart-scroll">' +
          '<ul class="cart-items" id="cart-items"></ul>' +
          '<div class="cart-empty" id="cart-empty"><div class="cart-empty-icon" aria-hidden="true">🥢</div><p>Keranjangmu masih kosong.</p><a class="button button-outline" href="menu.html">Lihat Menu <span aria-hidden="true">→</span></a></div>' +
          '<div class="cart-checkout" id="cart-checkout">' +
            '<label class="cart-field"><span>Nama pemesan <em>*</em></span><input type="text" id="cart-name" autocomplete="name" placeholder="Nama kamu" maxlength="60"><small class="cart-error" id="cart-error-name" role="alert"></small></label>' +
            '<fieldset class="cart-addr"><legend>Alamat pengantaran (COD) <em>*</em></legend>' +
              '<p class="addr-info" id="addr-info"></p>' +
              '<div class="addr-search"><input type="search" id="addr-q" placeholder="Cari desa, jalan, atau tempat" aria-label="Cari lokasi" maxlength="80"><button type="button" id="addr-search-btn">Cari</button></div>' +
              '<ul class="addr-results" id="addr-results" hidden></ul>' +
              '<div class="addr-map-wrap" id="addr-map-wrap"><div id="addr-map" aria-label="Peta area pengantaran"></div>' +
                '<div class="addr-map-fallback" id="addr-map-fallback"><span id="addr-map-msg">Memuat peta…</span><button type="button" id="addr-map-retry" hidden>Coba lagi</button></div></div>' +
              '<button type="button" class="addr-locate" id="addr-locate">Gunakan lokasi saya</button>' +
              '<p class="addr-status" id="addr-status" role="status"></p>' +
              '<label class="cart-field"><span>Alamat lengkap <em>*</em></span><textarea id="cart-address" rows="3" maxlength="300" placeholder="Nama jalan, nomor rumah, RT/RW, patokan"></textarea><small class="cart-error" id="cart-error-address" role="alert"></small></label>' +
            '</fieldset>' +
            '<label class="cart-field"><span>Catatan <i>(opsional)</i></span><textarea id="cart-note" rows="2" maxlength="300" placeholder="Mis. permintaan khusus untuk pesananmu"></textarea></label>' +
            '<p class="cart-hint" id="cart-hint"></p>' +
            '<button type="button" class="cart-clear" id="cart-clear">Kosongkan keranjang</button>' +
          '</div>' +
        '</div>' +
        '<div class="cart-foot" id="cart-foot">' +
          '<div class="cart-total"><span>Total <small id="cart-count-text"></small></span><strong id="cart-total">Rp0</strong></div>' +
          '<button type="submit" class="button button-primary cart-send" id="cart-send">' + WA_ICON + ' Kirim Pesanan via WhatsApp</button>' +
        '</div>' +
      '</form>' +
    '</aside>' +
    '<div class="cart-toast" id="cart-toast" role="status" aria-live="polite"><span id="cart-toast-text"></span><button type="button" id="cart-toast-btn">Lihat keranjang</button></div>';
  document.body.appendChild(root);

  var $ = function (id) { return document.getElementById(id); };
  var drawer = $('cart-drawer'), itemsEl = $('cart-items'), emptyEl = $('cart-empty'), formEl = $('cart-form');
  var checkoutEl = $('cart-checkout'), footEl = $('cart-foot');
  var nameEl = $('cart-name'), noteEl = $('cart-note'), addrEl = $('cart-address'), hintEl = $('cart-hint');
  var errNameEl = $('cart-error-name'), errAddrEl = $('cart-error-address');
  var qEl = $('addr-q'), resultsEl = $('addr-results'), statusEl = $('addr-status');
  var toastEl = $('cart-toast'), toastTimer = null, lastTrigger = null, pendingFocus = null;
  var HINT_DEFAULT = 'Nota pesanan akan terisi otomatis di WhatsApp. Tinggal tekan tombol kirim di sana. Pembayaran COD (bayar di tempat saat pesanan diantar).';

  $('addr-info').innerHTML = 'Pengantaran hanya untuk area dalam radius <b>' + RADIUS_TXT + ' km</b> dari MarCilok (lingkaran di peta). Tentukan titik antar di dalam lingkaran, lalu lengkapi alamatnya.';
  hintEl.textContent = HINT_DEFAULT;

  /* ---------- alamat & peta ---------- */
  var map = null, circle = null, marker = null, mapReady = false, mapLoading = false;
  var point = null, lastValid = null, lastAuto = '';
  var info = loadInfo();
  nameEl.value = info.name || ''; noteEl.value = info.note || ''; addrEl.value = info.address || '';
  var stored = (typeof info.lat === 'number' && typeof info.lng === 'number' && distKm(STORE, info) <= RADIUS_KM) ? { lat: info.lat, lng: info.lng } : null;

  function setStatus(kind, text) {
    statusEl.className = 'addr-status ' + (kind || '');
    statusEl.textContent = text;
    if (kind === 'warn' || kind === 'error') { statusEl.classList.remove('flash'); void statusEl.offsetWidth; statusEl.classList.add('flash'); }
  }
  function defaultStatus() {
    setStatus('', 'Ketuk peta atau cari lokasi untuk menentukan titik antar.');
  }
  defaultStatus();

  function setFallback(msg, retry) {
    $('addr-map-fallback').hidden = false;
    $('addr-map-msg').textContent = msg;
    $('addr-map-retry').hidden = !retry;
  }

  function loadLeaflet() {
    if (window.L && window.L.map) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      if (!document.getElementById('leaflet-css')) {
        var l = document.createElement('link'); l.id = 'leaflet-css'; l.rel = 'stylesheet'; l.href = LEAFLET_CSS;
        document.head.appendChild(l);
      }
      var s = document.createElement('script'); s.src = LEAFLET_JS;
      s.onload = function () { (window.L && window.L.map) ? resolve() : reject(); };
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function pinIcon(cls, label) {
    return L.divIcon({ className: 'map-pin', iconSize: [0, 0],
      html: '<div class="pin ' + cls + '"><i></i>' + (label ? '<b>' + label + '</b>' : '') + '</div>' });
  }

  function buildMap() {
    var c = [STORE.lat, STORE.lng];
    map = L.map('addr-map', { scrollWheelZoom: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
    circle = L.circle(c, { radius: RADIUS_KM * 1000, color: '#a97850', weight: 2, dashArray: '6 6', fillColor: '#a97850', fillOpacity: 0.12 }).addTo(map);
    map.fitBounds(circle.getBounds(), { padding: [4, 4] });
    map.setMaxBounds(circle.getBounds().pad(0.4));
    map.setMinZoom(map.getZoom() - 1);
    if (SHOW_STORE_MARKER) L.marker(c, { icon: pinIcon('pin-store', 'MarCilok'), interactive: false, keyboard: false }).addTo(map);
    map.on('click', function (e) { setPoint({ lat: e.latlng.lat, lng: e.latlng.lng }, {}); });
    mapReady = true; mapLoading = false;
    $('addr-map-fallback').hidden = true;
    if (stored) setPoint(stored, { silent: true, pan: true });
    setTimeout(function () { if (map) map.invalidateSize(); }, 460);
  }

  function initMap() {
    if (mapReady) { setTimeout(function () { map.invalidateSize(); }, 460); return; }
    if (mapLoading) return;
    mapLoading = true; setFallback('Memuat peta…', false);
    loadLeaflet().then(buildMap).catch(function () {
      mapLoading = false;
      setFallback('Peta tidak dapat dimuat. Periksa koneksi internet kamu.', true);
    });
  }
  $('addr-map-retry').addEventListener('click', initMap);

  function placeMarker(ll) {
    if (!marker) {
      marker = L.marker([ll.lat, ll.lng], { draggable: true, icon: pinIcon('pin-me', ''), keyboard: false, title: 'Titik antar (geser untuk memindahkan)' }).addTo(map);
      marker.on('dragend', function () { var p = marker.getLatLng(); setPoint({ lat: p.lat, lng: p.lng }, {}); });
    } else { marker.setLatLng([ll.lat, ll.lng]); }
  }

  function pulseCircle() {
    if (!circle) return;
    circle.setStyle({ color: '#c0452f', fillColor: '#c0452f', fillOpacity: 0.22 });
    setTimeout(function () { if (circle) circle.setStyle({ color: '#a97850', fillColor: '#a97850', fillOpacity: 0.12 }); }, 900);
  }

  /* menetapkan titik antar; menolak titik di luar radius */
  function setPoint(ll, opts) {
    opts = opts || {};
    var d = distKm(STORE, ll);
    if (d > RADIUS_KM) {
      setStatus('warn', 'Titik itu berjarak ± ' + fmtKm(d) + ' km dari MarCilok, di luar jangkauan antar (maks. ' + RADIUS_TXT + ' km). Pilih titik di dalam lingkaran.');
      pulseCircle();
      if (marker && lastValid) marker.setLatLng([lastValid.lat, lastValid.lng]);   /* kembalikan penanda ke titik sah terakhir */
      return false;
    }
    point = { lat: Math.round(ll.lat * 1e6) / 1e6, lng: Math.round(ll.lng * 1e6) / 1e6, d: d };
    lastValid = { lat: point.lat, lng: point.lng };
    if (mapReady) { placeMarker(point); if (opts.pan) map.setView([point.lat, point.lng], Math.max(map.getZoom(), 16)); }
    setStatus('ok', '✓ Dalam jangkauan: ± ' + fmtKm(d) + ' km dari MarCilok.');
    errAddrEl.textContent = '';
    if (!opts.silent) { saveInfo(); reverseGeocode(point); }
    return true;
  }

  function applyAuto(text) {
    var cur = addrEl.value.trim();
    if (text && (!cur || cur === lastAuto)) { addrEl.value = text; lastAuto = text; saveInfo(); }
  }
  function reverseGeocode(p) {
    var url = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=' + p.lat + '&lon=' + p.lng;
    fetch(url, { headers: { 'Accept-Language': 'id' } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.address) return;
      var a = j.address, parts = [a.road, a.neighbourhood || a.hamlet, a.village || a.suburb || a.town, a.county || a.city]
        .filter(function (x, i, arr) { return x && arr.indexOf(x) === i; });
      applyAuto(parts.join(', '));
    }).catch(function () {});
  }

  function doSearch() {
    var q = qEl.value.trim();
    if (q.length < 3) { setStatus('warn', 'Ketik minimal 3 huruf nama desa, jalan, atau tempat.'); return; }
    if (!mapReady) { setStatus('warn', 'Peta belum termuat. Tunggu sebentar atau periksa koneksi internet.'); return; }
    var dLat = RADIUS_KM / 111.32, dLng = RADIUS_KM / (111.32 * Math.cos(STORE.lat * Math.PI / 180));
    var url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&countrycodes=id&bounded=1&viewbox=' +
      [STORE.lng - dLng, STORE.lat + dLat, STORE.lng + dLng, STORE.lat - dLat].join(',') + '&q=' + encodeURIComponent(q);
    resultsEl.hidden = false; resultsEl.innerHTML = '<li class="addr-msg">Mencari…</li>';
    fetch(url, { headers: { 'Accept-Language': 'id' } }).then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(function (list) {
      var ok = list.map(function (x) { return { name: x.display_name, lat: parseFloat(x.lat), lng: parseFloat(x.lon) }; })
        .filter(function (x) { return distKm(STORE, x) <= RADIUS_KM; }).slice(0, 5);
      resultsEl.innerHTML = '';
      if (!ok.length) { resultsEl.innerHTML = '<li class="addr-msg">Tidak ada hasil di area jangkauan. Coba kata lain, atau ketuk langsung di peta.</li>'; return; }
      ok.forEach(function (x) {
        var li = document.createElement('li'), b = document.createElement('button');
        b.type = 'button'; b.textContent = x.name;
        b.addEventListener('click', function () { resultsEl.hidden = true; setPoint({ lat: x.lat, lng: x.lng }, { pan: true }); });
        li.appendChild(b); resultsEl.appendChild(li);
      });
    }).catch(function () { resultsEl.innerHTML = '<li class="addr-msg">Pencarian gagal. Ketuk langsung di peta untuk menentukan titik.</li>'; });
  }
  $('addr-search-btn').addEventListener('click', doSearch);
  qEl.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doSearch(); } });

  $('addr-locate').addEventListener('click', function () {
    if (!mapReady) { setStatus('warn', 'Peta belum termuat. Tunggu sebentar atau periksa koneksi internet.'); return; }
    if (!navigator.geolocation) { setStatus('warn', 'Browser ini tidak mendukung deteksi lokasi. Ketuk langsung di peta.'); return; }
    setStatus('', 'Mencari lokasimu…');
    navigator.geolocation.getCurrentPosition(function (pos) {
      setPoint({ lat: pos.coords.latitude, lng: pos.coords.longitude }, { pan: true });
    }, function () { setStatus('warn', 'Lokasi tidak bisa dideteksi. Ketuk langsung di peta untuk menentukan titik.'); }, { enableHighAccuracy: true, timeout: 10000 });
  });

  /* ---------- render ---------- */
  var wasEmpty = true;
  function render() {
    var ids = Object.keys(cart), n = count();
    itemsEl.innerHTML = ids.map(function (id) {
      var p = byId[id], q = cart[id];
      return '<li class="cart-item" data-id="' + id + '">' +
        '<img src="' + p.img + '" alt="" width="64" height="64">' +
        '<div class="ci-main"><strong>' + p.name + '</strong><span class="ci-unit">' + rp(p.price) + '</span>' +
          '<div class="qty-stepper"><button type="button" data-act="dec" aria-label="Kurangi ' + p.name + '"' + (q <= 1 ? ' disabled' : '') + '>−</button>' +
          '<input class="qty-input" type="number" inputmode="numeric" min="1" max="' + MAX_QTY + '" value="' + q + '" aria-label="Jumlah ' + p.name + '">' +
          '<button type="button" data-act="inc" aria-label="Tambah ' + p.name + '"' + (q >= MAX_QTY ? ' disabled' : '') + '>+</button></div></div>' +
        '<div class="ci-side"><span class="ci-total">' + rp(p.price * q) + '</span><button type="button" class="ci-remove" data-act="remove" aria-label="Hapus ' + p.name + '">Hapus</button></div>' +
      '</li>';
    }).join('');
    var has = ids.length > 0;
    emptyEl.hidden = has; itemsEl.hidden = !has; checkoutEl.hidden = !has; footEl.hidden = !has;
    $('cart-total').textContent = rp(total());
    $('cart-count-text').textContent = has ? '(' + n + ' item)' : '';
    var prev = parseInt(document.documentElement.getAttribute('data-cart-n') || '0', 10);
    document.documentElement.setAttribute('data-cart-n', n);
    document.querySelectorAll('.cart-count').forEach(function (b) {
      b.textContent = n; b.hidden = n === 0;
      if (n > prev) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
    });
    if (pendingFocus) {
      var t = itemsEl.querySelector('[data-id="' + pendingFocus.id + '"] [data-act="' + pendingFocus.act + '"]:not([disabled])') ||
              itemsEl.querySelector('[data-id="' + pendingFocus.id + '"] .qty-input');
      if (t) t.focus();
      pendingFocus = null;
    }
    if (has && wasEmpty && drawer.classList.contains('is-open')) initMap();
    wasEmpty = !has;
  }

  function set(id, q, focusAct) {
    if (!byId[id]) return;
    if (q <= 0) delete cart[id]; else cart[id] = clampQty(q);
    save(); pendingFocus = focusAct ? { id: id, act: focusAct } : null; render();
  }

  /* ---------- buka / tutup ---------- */
  function open(trigger) {
    lastTrigger = trigger || document.activeElement;
    toastEl.classList.remove('show');
    hintEl.classList.remove('sent'); hintEl.textContent = HINT_DEFAULT;
    drawer.classList.add('is-open'); document.body.classList.add('cart-open');
    drawer.setAttribute('aria-hidden', 'false');
    if (count()) initMap();
    setTimeout(function () { var c = drawer.querySelector('.cart-close'); if (c) c.focus(); }, 60);
  }
  function close() {
    if (!drawer.classList.contains('is-open')) return;
    drawer.classList.remove('is-open'); document.body.classList.remove('cart-open');
    drawer.setAttribute('aria-hidden', 'true');
    if (lastTrigger && lastTrigger.focus) lastTrigger.focus();
  }

  function toast(text) {
    $('cart-toast-text').textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2800);
  }

  function add(id, qty) {
    if (!byId[id]) return;
    qty = clampQty(qty || 1);
    var before = cart[id] || 0;
    set(id, before + qty);
    toast(qty + '× ' + byId[id].name + ' masuk keranjang');
  }

  /* ---------- nota WhatsApp ---------- */
  function buildNota(name, address, note) {
    var d = new Date();
    var pad = function (x) { return (x < 10 ? '0' : '') + x; };
    var noNota = 'MC-' + String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
    var tgl = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) + ', ' +
              d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    var lines = ['*NOTA PESANAN MARCILOK*', 'No. Nota: ' + noNota, 'Tanggal: ' + tgl, '', 'Nama: ' + name, '', '*Pesanan:*'];
    Object.keys(cart).forEach(function (id, i) {
      var p = byId[id], q = cart[id];
      lines.push((i + 1) + '. ' + p.name);
      lines.push('    ' + q + ' x ' + rp(p.price) + ' = ' + rp(p.price * q));
    });
    lines.push('', '*TOTAL (' + count() + ' item): ' + rp(total()) + '*');
    lines.push('', '*Pengantaran (COD / bayar di tempat)*');
    lines.push('Alamat: ' + address);
    lines.push('Titik lokasi: https://www.google.com/maps?q=' + point.lat + ',' + point.lng);
    lines.push('Jarak dari MarCilok: ± ' + fmtKm(distKm(STORE, point)) + ' km');
    if (note) lines.push('', 'Catatan: ' + note);
    lines.push('', 'Mohon konfirmasi pesanan ini. Terima kasih!');
    return lines.join('\n');
  }

  /* ---------- event ---------- */
  document.addEventListener('click', function (e) {
    var trg = e.target.closest('.cart-trigger');
    if (trg) { e.preventDefault(); open(trg); return; }
    if (e.target.closest('[data-cart-close]')) close();
  });
  $('cart-toast-btn').addEventListener('click', function () { toastEl.classList.remove('show'); open(); });
  document.addEventListener('keydown', function (e) {
    if (!drawer.classList.contains('is-open')) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') {
      var f = drawer.querySelectorAll('button:not([disabled]), input, textarea, a[href]');
      f = Array.prototype.filter.call(f, function (el) { return el.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  itemsEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var li = b.closest('.cart-item'), id = li.dataset.id, act = b.dataset.act;
    if (act === 'inc') set(id, cart[id] + 1, 'inc');
    else if (act === 'dec') set(id, cart[id] - 1, 'dec');
    else if (act === 'remove') {
      li.classList.add('removing');
      setTimeout(function () { set(id, 0); }, 220);
    }
  });
  itemsEl.addEventListener('change', function (e) {
    if (!e.target.classList.contains('qty-input')) return;
    set(e.target.closest('.cart-item').dataset.id, clampQty(e.target.value));
  });
  $('cart-clear').addEventListener('click', function () {
    if (!window.confirm('Kosongkan semua pesanan di keranjang?')) return;
    cart = {}; save(); render();
  });
  nameEl.addEventListener('input', function () { errNameEl.textContent = ''; nameEl.classList.remove('invalid'); saveInfo(); });
  addrEl.addEventListener('input', function () { errAddrEl.textContent = ''; addrEl.classList.remove('invalid'); saveInfo(); });
  noteEl.addEventListener('input', saveInfo);

  function shake(el) { el.classList.remove('invalid'); void el.offsetWidth; el.classList.add('invalid'); }

  formEl.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!count()) return;
    var name = nameEl.value.trim(), address = addrEl.value.trim(), note = noteEl.value.trim();
    var firstBad = null;
    errNameEl.textContent = ''; errAddrEl.textContent = '';
    if (!name) { errNameEl.textContent = 'Isi nama pemesan dulu ya.'; shake(nameEl); firstBad = nameEl; }
    if (!point || distKm(STORE, point) > RADIUS_KM) {
      setStatus('error', mapReady ? 'Tentukan titik antar di dalam area jangkauan (lingkaran di peta).'
                                  : 'Peta belum termuat sehingga lokasi belum bisa diperiksa. Periksa koneksi internet lalu coba lagi.');
      point = null; firstBad = firstBad || qEl;
    }
    if (address.length < 8) { errAddrEl.textContent = 'Lengkapi alamat: nama jalan, nomor rumah, RT/RW, atau patokan.'; shake(addrEl); firstBad = firstBad || addrEl; }
    if (firstBad) {
      try { firstBad.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) {}
      firstBad.focus({ preventScroll: true });
      return;
    }
    var url = 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(buildNota(name, address, note));
    var a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    hintEl.classList.add('sent');
    hintEl.textContent = 'WhatsApp dibuka dengan nota pesananmu. Tekan tombol kirim di WhatsApp untuk menyelesaikan pesanan.';
  });
  window.addEventListener('storage', function (ev) { if (ev.key === KEY) { cart = load(); render(); } });

  document.querySelectorAll('[data-delivery-radius]').forEach(function (el) { el.textContent = RADIUS_TXT; });

  window.MarCilokCart = { add: add, open: open, close: close, rp: rp };
  render();
})();
