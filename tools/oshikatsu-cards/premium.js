/*!
 * 推し活カード帳 Premium（試作版）
 * ・無料版と同じ記録（nedanbu-card-v1）と写真（IndexedDB）を読みます
 * ・着せ替え / お気に入り / コーデ別達成率 / シェア画像 / 参考価格の手入力
 * ・DOM は textContent と createElement のみ。外部送信はありません。
 */
(function () {
  'use strict';

  var O = window.OSHIKATSU;
  var IMG = O.imgUrl;
  var LS_KEY = 'nedanbu-card-v1';
  var FAV_KEY = 'nedanbu-fav-v1';
  var THEME_KEY = 'nedanbu-theme-v1';
  var PRICE_KEY = 'nedanbu-price-v1';
  var HIST_KEY = 'nedanbu-history-v1';
  var MODE_KEY = 'nedanbu-price-mode-v1';
  var MAX_PRICE = 10000000;
  var AUTO_URL = './prices.json';

  var $ = function (id) { return document.getElementById(id); };

  var counts = loadCounts();
  var favorites = loadFavorites();
  var prices = loadObject(PRICE_KEY);
  var history = loadObject(HIST_KEY);
  var theme = readString(THEME_KEY, 'pink');
  var priceMode = readString(MODE_KEY, 'auto') === 'manual' ? 'manual' : 'auto';
  var AUTO = null;          /* 自動相場 prices.json（検証済み） */
  var autoStatus = 'loading'; /* loading | ready | error */

  /* 保存済みの参考額・履歴を、整数 0〜10,000,000 と実在する日付だけに絞る */
  Object.keys(prices).forEach(function (k) {
    var pv = prices[k];
    if (typeof pv !== 'number' || !isFinite(pv) || Math.floor(pv) !== pv || pv < 0 || pv > MAX_PRICE) delete prices[k];
  });
  Object.keys(history).forEach(function (k) {
    var list = sanitizeEntries(history[k]);
    if (list.length) history[k] = list;
    else delete history[k];
  });
  /* 参考額だけ欠けている記録は、履歴の最新額で補う */
  Object.keys(history).forEach(function (k) {
    var list = history[k];
    if (list && list.length && typeof prices[k] !== 'number') prices[k] = list[list.length - 1].price;
  });

  function readString(key, fallback) {
    try {
      var v = window.localStorage.getItem(key);
      if (!v) return fallback;
      var parsed = JSON.parse(v);
      return typeof parsed === 'string' ? parsed : fallback;
    } catch (e) { return fallback; }
  }
  function loadObject(key) {
    try {
      var v = window.localStorage.getItem(key);
      if (!v) return Object.create(null);
      var parsed = JSON.parse(v, function (k, val) {
        return (k === '__proto__' || k === 'constructor' || k === 'prototype') ? undefined : val;
      });
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : Object.create(null);
    } catch (e) { return Object.create(null); }
  }
  function loadCounts() {
    try {
      var raw = window.localStorage.getItem(LS_KEY);
      if (!raw) return O.emptyCounts();
      var parsed = JSON.parse(raw, function (k, val) {
        return (k === '__proto__' || k === 'constructor' || k === 'prototype') ? undefined : val;
      });
      if (parsed && parsed.version === 1 && parsed.data) parsed = parsed.data;
      return O.sanitize(parsed).counts;
    } catch (e) { return O.emptyCounts(); }
  }
  function loadFavorites() {
    var arr = [];
    try {
      var v = window.localStorage.getItem(FAV_KEY);
      var parsed = v ? JSON.parse(v) : [];
      if (Array.isArray(parsed)) {
        arr = parsed.filter(function (k) { return typeof k === 'string' && O.byKey.has(k); });
      }
    } catch (e) { /* 壊れていたら空 */ }
    return new Set(arr);
  }
  function saveJson(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { toast('この端末に保存できませんでした'); return false; }
  }

  /* ---------------- 自動相場（prices.json） ----------------
     外部ファイルなので、形・数値・文字数をここで検証してから使う。
     innerHTML は使わず、すべて textContent で描画する。 */
  function safeNum(v, lo, hi) {
    if (typeof v !== 'number' || !isFinite(v)) return null;
    if (Math.floor(v) !== v) return null;
    if (v < lo || v > hi) return null;
    return v;
  }
  function safeText(v, n) {
    if (typeof v !== 'string') return '';
    return v.slice(0, n || 120);
  }
  function safeIso(v) {
    return parseIso(v) || null;
  }
  function sanitizeAutoNode(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var out = {};
    var med = safeNum(raw.median, 1, MAX_PRICE);
    out.median = med;
    out.n = safeNum(raw.n, 0, 100000) || 0;
    if (med == null) {
      out.reason = safeText(raw.reason, 40);
      return out;
    }
    out.min = safeNum(raw.min, 1, MAX_PRICE);
    out.max = safeNum(raw.max, 1, MAX_PRICE);
    out.low = safeNum(raw.low, 1, MAX_PRICE);
    out.high = safeNum(raw.high, 1, MAX_PRICE);
    if (out.min == null || out.max == null || out.min > out.max) { out.min = med; out.max = med; }
    var hist = [];
    if (Array.isArray(raw.history)) {
      raw.history.slice(-180).forEach(function (h) {
        if (!h || typeof h !== 'object') return;
        var d = safeIso(h.d), p = safeNum(h.price, 1, MAX_PRICE);
        if (d && p != null) hist.push({ d: d, price: p, n: safeNum(h.n, 0, 100000) || 0 });
      });
    }
    out.history = hist;
    var mo = [];
    if (Array.isArray(raw.monthly)) {
      raw.monthly.slice(-24).forEach(function (m) {
        if (!m || typeof m !== 'object') return;
        var mm = typeof m.d === 'string' && /^\d{4}-\d{2}$/.test(m.d) ? m.d : null;
        var p = safeNum(m.price, 1, MAX_PRICE);
        if (mm && p != null) mo.push({ d: mm, price: p, n: safeNum(m.n, 0, 100000) || 0 });
      });
    }
    out.monthly = mo;
    var t = raw.trend && typeof raw.trend === 'object' ? raw.trend : {};
    out.trend = {
      recent30: safeNum(t.recent30, 1, MAX_PRICE),
      prev30: safeNum(t.prev30, 1, MAX_PRICE),
      n30: safeNum(t.n30, 0, 100000) || 0,
      nPrev30: safeNum(t.nPrev30, 0, 100000) || 0,
      pct: typeof t.pct === 'number' && isFinite(t.pct) && Math.abs(t.pct) < 1000 ? t.pct : null
    };
    var samples = [];
    if (Array.isArray(raw.samples)) {
      raw.samples.slice(0, 3).forEach(function (s) {
        if (!s || typeof s !== 'object') return;
        var p = safeNum(s.p, 1, MAX_PRICE);
        if (p == null) return;
        samples.push({ p: p, t: safeText(s.t, 110), d: safeIso(s.d) || '' });
      });
    }
    out.samples = samples;
    return out;
  }
  function sanitizeAuto(raw) {
    var out = { meta: {}, cards: {} };
    if (!raw || typeof raw !== 'object') return out;
    var m = raw.meta && typeof raw.meta === 'object' ? raw.meta : {};
    out.meta = {
      generated_at: safeText(m.generated_at, 40),
      source_label: safeText(m.source_label, 60),
      window_days: safeNum(m.window_days, 1, 3650) || 180
    };
    var src = raw.cards && typeof raw.cards === 'object' ? raw.cards : {};
    Object.keys(src).forEach(function (k) {
      if (!O.byKey.has(k)) return;
      var c = src[k];
      if (!c || typeof c !== 'object') return;
      var node = { name: safeText(c.name, 60) };
      ['n', 'p'].forEach(function (v) {
        if (c[v]) node[v] = sanitizeAutoNode(c[v]);
      });
      if (node.n || node.p) out.cards[k] = node;
    });
    return out;
  }
  function autoNode(k, v) {
    if (!AUTO) return null;
    var c = AUTO.cards[k];
    if (!c) return null;
    return c[v === '1' ? 'p' : 'n'] || null;
  }
  function autoAny(k) {
    if (!AUTO) return null;
    var c = AUTO.cards[k];
    if (!c) return null;
    if (c.n && c.n.median != null) return c.n;
    if (c.p && c.p.median != null) return c.p;
    return null;
  }
  function autoHas(k, v) {
    var n = autoNode(k, v);
    return !!(n && n.median != null);
  }
  function loadAuto() {
    if (!window.fetch) { autoStatus = 'error'; return; }
    window.fetch(AUTO_URL, { cache: 'no-store', credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (json) {
      AUTO = sanitizeAuto(json);
      autoStatus = 'ready';
      renderAlbum();
      showPrice();
    }).catch(function () {
      autoStatus = 'error';
      if (priceMode === 'auto') showPrice();
    });
  }
  function autoUpdatedLabel() {
    var g = AUTO && AUTO.meta && AUTO.meta.generated_at;
    if (!g) return '';
    var m = String(g).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    return m[1] + '/' + Number(m[2]) + '/' + Number(m[3]);
  }

  var toastTimer = null;
  function toast(msg) {
    var box = $('toast');
    box.textContent = msg;
    box.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.classList.remove('show'); }, 2400);
  }

  /* 各コーデの「代表の写真」= 通常カード、無ければパラレル */
  function photoCodeOf(card) { return card.n ? card.n.code : card.p.code; }
  function qtyOf(k) { return O.qtyOf(counts, k); }
  function sumOf(k) { var v = qtyOf(k); return v[0] + v[1]; }

  /* ---------------- 写真 ---------------- */
  var photoKeys = new Set();
  var photoUrls = new Map();
  function initPhotos() {
    if (!window.PhotoStore || !window.PhotoStore.available()) return;
    window.PhotoStore.allKeys().then(function (keys) {
      keys.forEach(function (k) { photoKeys.add(k); });
      return Promise.all(keys.map(function (k) {
        return window.PhotoStore.get(k).then(function (blob) {
          if (blob) photoUrls.set(k, URL.createObjectURL(blob));
        }).catch(function () { /* noop */ });
      }));
    }).then(render).catch(function () {});
  }
  function photoOf(card) {
    var code = photoCodeOf(card);
    return photoUrls.get(code) || photoUrls.get(card.k) || null;
  }

  /* ---------------- テーマ ---------------- */
  var THEMES = [
    ['pink', 'ピンク', '#e2608f'],
    ['lavender', 'ラベンダー', '#a98be6'],
    ['blue', 'ブルー', '#7fa9e8'],
    ['mint', 'ミント', '#7cc7b6']
  ];
  function setTheme(t) {
    theme = t;
    document.body.dataset.theme = t;
    saveJson(THEME_KEY, t);
    Array.prototype.forEach.call($('themes').children, function (b) {
      b.setAttribute('aria-pressed', b.dataset.theme === t ? 'true' : 'false');
    });
    updateSharePreview();
    if (afterTheme) afterTheme();
  }
  function buildThemes() {
    THEMES.forEach(function (t) {
      var sw = document.createElement('span');
      sw.className = 'sw';
      sw.style.background = t[2];
      var b = document.createElement('button');
      b.type = 'button';
      b.dataset.theme = t[0];
      b.appendChild(sw);
      b.appendChild(document.createTextNode(t[1]));
      b.addEventListener('click', function () { setTheme(t[0]); });
      $('themes').appendChild(b);
    });
    if (['pink', 'lavender', 'blue', 'mint'].indexOf(theme) < 0) theme = 'pink';
    setTheme(theme);
  }

  /* ---------------- 集計 ---------------- */
  function summary() {
    var s = O.stats(counts, 'all');
    return s;
  }
  function renderSummary() {
    var s = summary();
    var box = $('summary');
    box.replaceChildren();
    [[String(s.owned), '所持種類 / ' + s.total], [String(s.copies), '総枚数'], [String(favorites.size), 'お気に入り']].forEach(function (p) {
      var d = document.createElement('div');
      var b = document.createElement('b');
      b.textContent = p[0];
      var sp = document.createElement('span');
      sp.textContent = p[1];
      d.append(b, sp);
      box.appendChild(d);
    });
  }

  /* ---------------- アルバム ---------------- */
  function albumCards() {
    var q = $('q').value.trim().toLowerCase();
    var f = $('filter').value;
    var w = $('wave').value;
    return O.cards.filter(function (c) {
      if (w && c.series !== w) return false;
      if (q && (c.k + ' ' + c.name).toLowerCase().indexOf(q) < 0) return false;
      if (f === 'owned') return sumOf(c.k) > 0;
      if (f === 'fav') return favorites.has(c.k);
      return true;
    });
  }

  function renderAlbum() {
    var list = albumCards();
    $('count').textContent = list.length + 'コーデを表示';
    var box = $('album');
    box.replaceChildren();
    if (!list.length) {
      var p = document.createElement('p');
      p.className = 'empty-note';
      p.textContent = 'カードがありません。無料版で所持枚数を登録するか、「すべてのカード」を選んでください。';
      box.appendChild(p);
      return;
    }
    list.forEach(function (card) {
      var photo = photoOf(card);
      var art = document.createElement('div');
      art.className = 'art';
      if (photo) {
        var im = document.createElement('img');
        im.className = 'ph';
        im.alt = card.name + 'の登録写真';
        im.src = photo;
        im.loading = 'lazy';
        art.appendChild(im);
      } else {
        var img = document.createElement('img');
        img.src = IMG(photoCodeOf(card));
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.referrerPolicy = 'same-origin';
        img.width = 460; img.height = 670;
        img.addEventListener('error', function () { img.style.visibility = 'hidden'; });
        art.appendChild(img);
      }

      var nm = document.createElement('p');
      nm.className = 'nm';
      nm.textContent = card.name;

      var mt = document.createElement('div');
      mt.className = 'mt';
      var code = document.createElement('span');
      code.textContent = card.k;
      var qty = document.createElement('span');
      var v = qtyOf(card.k);
      qty.textContent = '通常' + v[0] + (card.p ? ' / P' + v[1] : '');
      mt.append(code, qty);

      var fav = document.createElement('button');
      fav.type = 'button';
      fav.className = 'fav';
      var isFav = favorites.has(card.k);
      fav.setAttribute('aria-pressed', isFav ? 'true' : 'false');
      fav.textContent = isFav ? '♥ お気に入り' : '♡ お気に入り';
      fav.addEventListener('click', function () {
        if (favorites.has(card.k)) favorites.delete(card.k);
        else favorites.add(card.k);
        saveJson(FAV_KEY, Array.from(favorites));
        renderSummary();
        renderAlbum();
      });

      var ph = document.createElement('button');
      ph.type = 'button';
      ph.className = 'fav photo-btn';
      ph.textContent = photo ? '写真を削除' : '写真を登録';
      ph.addEventListener('click', function () {
        if (photo) askRemovePhoto(card);
        else pickPhoto(card);
      });

      var el = document.createElement('article');
      el.className = 'acard';
      el.append(art, nm, mt);
      var auto = autoAny(card.k);
      if (auto) {
        var apx = document.createElement('p');
        apx.className = 'apx';
        var parts = [];
        var qn = autoNode(card.k, '0'), qp = autoNode(card.k, '1');
        if (qn && qn.median != null) parts.push('通常' + yenShort(qn.median));
        if (qp && qp.median != null) parts.push('P' + yenShort(qp.median));
        apx.textContent = '参考 ' + parts.join(' / ');
        el.appendChild(apx);
      }
      el.append(fav, ph);
      box.appendChild(el);
    });
  }

  /* ---------------- 写真の登録・削除 ---------------- */
  var fileInput = null;
  var pendingCard = null;
  function ensureFileInput() {
    if (fileInput) return fileInput;
    fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.hidden = true;
    document.body.appendChild(fileInput);
    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!file || !pendingCard) return;
      var card = pendingCard;
      window.PhotoStore.resize(file).then(function (blob) {
        return window.PhotoStore.put(photoCodeOf(card), blob);
      }).then(function () {
        return window.PhotoStore.get(photoCodeOf(card));
      }).then(function (blob) {
        if (!blob) return;
        var code = photoCodeOf(card);
        if (photoUrls.has(code)) URL.revokeObjectURL(photoUrls.get(code));
        photoUrls.set(code, URL.createObjectURL(blob));
        photoKeys.add(code);
        render();
        toast('写真を登録しました（この端末だけに保存）');
      }).catch(function () { toast('写真を保存できませんでした。20MB以下の画像を選んでください'); });
    });
    return fileInput;
  }
  function pickPhoto(card) {
    if (!window.PhotoStore || !window.PhotoStore.available()) { toast('この環境では写真を保存できません'); return; }
    pendingCard = card;
    ensureFileInput().click();
  }

  var confirmResolve = null;
  function ask(title, text, okLabel) {
    return new Promise(function (resolve) {
      confirmResolve = resolve;
      $('confirmTitle').textContent = title;
      $('confirmText').textContent = text;
      $('confirmYes').textContent = okLabel || 'OK';
      $('confirmDlg').showModal();
    });
  }
  function settle(v) {
    if ($('confirmDlg').open) $('confirmDlg').close();
    if (confirmResolve) { var f = confirmResolve; confirmResolve = null; f(v); }
  }
  function askRemovePhoto(card) {
    ask('写真を削除', card.name + 'の登録写真をこの端末から削除します。元に戻せません。', '削除').then(function (ok) {
      if (!ok) return;
      var code = photoCodeOf(card);
      window.PhotoStore.del(code).then(function () {
        if (card.k !== code) return window.PhotoStore.del(card.k);
      }).then(function () {
        [code, card.k].forEach(function (k) {
          if (photoUrls.has(k)) { URL.revokeObjectURL(photoUrls.get(k)); photoUrls.delete(k); }
          photoKeys.delete(k);
        });
        render();
        toast('写真を削除しました');
      }).catch(function () { toast('写真を削除できませんでした'); });
    });
  }

  /* ---------------- コーデ別 ---------------- */
  function renderGroups() {
    var box = $('groups');
    box.replaceChildren();
    var groups = O.coordinateGroups();
    groups.forEach(function (g) {
      var owned = g.cards.filter(function (c) { return sumOf(c.k) > 0; }).length;
      var pct = Math.round((owned / g.cards.length) * 100);
      var row = document.createElement('div');
      row.className = 'group';
      var head = document.createElement('div');
      head.className = 'ghead';
      var name = document.createElement('span');
      name.textContent = g.name;
      var num = document.createElement('span');
      num.textContent = owned + ' / ' + g.cards.length + ' ・ ' + pct + '%';
      head.append(name, num);
      var bar = document.createElement('div');
      bar.className = 'bar';
      var fill = document.createElement('i');
      fill.style.width = pct + '%';
      bar.appendChild(fill);
      row.append(head, bar);
      box.appendChild(row);
    });
  }

  /* ---------------- シェア画像 ---------------- */
  var shareCanvas = null;
  function themeColors() {
    var cs = getComputedStyle(document.body);
    return {
      accent: cs.getPropertyValue('--accent').trim() || '#c13c72',
      accent2: cs.getPropertyValue('--accent-2').trim() || '#e2608f',
      pale: cs.getPropertyValue('--pale').trim() || '#ffe8f2',
      bg: cs.getPropertyValue('--bg').trim() || '#fff8fc'
    };
  }
  function rr(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }
  function drawShare() {
    var s = summary();
    var C = themeColors();
    var W = 1080, H = 1350;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');

    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, C.pale);
    g.addColorStop(1, C.bg);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = C.accent2;
    ctx.beginPath();
    ctx.arc(1000, 60, 240, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.12;
    ctx.beginPath();
    ctx.arc(60, 1330, 200, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    /* ブランド */
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = '900 30px "Zen Maru Gothic", sans-serif';
    var bw = ctx.measureText('ねだん部').width + 56;
    ctx.fillStyle = C.accent;
    rr(ctx, 82, 78, bw, 52, 26);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText('ねだん部', 82 + 28, 105);
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = '700 24px "Zen Maru Gothic", sans-serif';
    ctx.fillStyle = 'rgba(110,81,97,.7)';
    ctx.fillText('PREMIUM ・ 非公式ファンサイト', W - 82, 104);
    ctx.restore();

    /* タイトル */
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '900 72px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", sans-serif';
    ctx.fillStyle = C.accent;
    ctx.fillText('わたしの推し活アルバム', W / 2, 262);
    ctx.font = '700 26px "Zen Maru Gothic", sans-serif';
    ctx.fillStyle = 'rgba(110,81,97,.72)';
    ctx.fillText('全' + s.total + '枚 ・ お気に入り ' + favorites.size + 'コーデ', W / 2, 318);
    ctx.restore();

    /* リング */
    var cx = W / 2, cy = 590, r = 160;
    ctx.save();
    ctx.lineWidth = 32;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    if (s.owned > 0) {
      var lg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      lg.addColorStop(0, C.accent2);
      lg.addColorStop(1, C.accent);
      ctx.strokeStyle = lg;
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (s.owned / s.total));
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 116px "Cormorant Garamond", "Zen Maru Gothic", serif';
    ctx.fillStyle = C.accent;
    ctx.fillText(s.pct + '%', cx, cy - 12);
    ctx.font = '700 24px "Zen Maru Gothic", sans-serif';
    ctx.fillStyle = 'rgba(110,81,97,.78)';
    ctx.fillText('コンプ率', cx, cy + 64);
    ctx.restore();

    /* 枚数 */
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.font = '900 60px "Zen Maru Gothic", sans-serif';
    var left = '所持 ' + s.owned;
    var right = ' / ' + s.total + ' 枚';
    var w1 = ctx.measureText(left).width;
    var w2 = ctx.measureText(right).width;
    var startX = cx - (w1 + w2) / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = C.accent;
    ctx.fillText(left, startX, 845);
    ctx.font = '700 32px "Zen Maru Gothic", sans-serif';
    ctx.fillStyle = 'rgba(110,81,97,.8)';
    ctx.fillText(right, startX + w1, 843);
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 24px "Zen Maru Gothic", sans-serif';
    var t = '総枚数 ' + s.copies + ' 枚 ・ ダブり ' + s.dupes + ' 枚';
    var tw = ctx.measureText(t).width;
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    rr(ctx, cx - tw / 2 - 24, 870, tw + 48, 46, 23);
    ctx.fill();
    ctx.fillStyle = 'rgba(110,81,97,.85)';
    ctx.fillText(t, cx, 894);
    ctx.restore();

    /* コーデ別（所持のあるものを上に） */
    var groups = O.coordinateGroups().map(function (gr) {
      var owned = gr.cards.filter(function (c) { return sumOf(c.k) > 0; }).length;
      return { name: gr.name, owned: owned, total: gr.cards.length };
    }).filter(function (gr) { return gr.owned > 0; })
      .sort(function (a, b) { return (b.owned / b.total) - (a.owned / a.total); })
      .slice(0, 3);

    ctx.save();
    ctx.textAlign = 'left';
    ctx.font = '700 26px "Zen Maru Gothic", sans-serif';
    ctx.fillStyle = 'rgba(110,81,97,.75)';
    ctx.fillText('コーデ別', 120, 1005);
    var y = 1060;
    groups.forEach(function (gr) {
      var ratio = gr.owned / gr.total;
      ctx.fillStyle = 'rgba(110,81,97,.8)';
      ctx.font = '700 24px "Zen Maru Gothic", sans-serif';
      ctx.fillText(gr.name, 120, y);
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      rr(ctx, 460, y - 11, 450, 22, 11);
      ctx.fill();
      ctx.fillStyle = C.accent2;
      rr(ctx, 460, y - 11, Math.max(10, 450 * ratio), 22, 11);
      ctx.fill();
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(110,81,97,.7)';
      ctx.font = '700 22px "Zen Maru Gothic", sans-serif';
      ctx.fillText(gr.owned + '/' + gr.total, W - 120, y);
      ctx.textAlign = 'left';
      y += 62;
    });
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(110,81,97,.16)';
    ctx.lineWidth = 2;
    ctx.setLineDash([2, 8]);
    ctx.beginPath();
    ctx.moveTo(120, 1252);
    ctx.lineTo(W - 120, 1252);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '700 22px "Zen Maru Gothic", sans-serif';
    ctx.fillStyle = 'rgba(110,81,97,.7)';
    ctx.fillText('2026.12.08 時点 ・ 非公式ファンサイト', 120, 1294);
    ctx.textAlign = 'right';
    ctx.font = '600 19px "Zen Maru Gothic", sans-serif';
    ctx.fillStyle = 'rgba(110,81,97,.55)';
    ctx.fillText('nedanbu.pages.dev/tools/oshikatsu-cards/', W - 120, 1294);
    ctx.restore();

    return cv;
  }
  function updateSharePreview() {
    try {
      shareCanvas = drawShare();
      if (shareCanvas.toBlob) {
        shareCanvas.toBlob(function (blob) {
          if (blob) $('preview').src = URL.createObjectURL(blob);
        }, 'image/png');
      }
    } catch (e) { /* プレビューできない環境では保存時に再挑戦 */ }
  }
  function download() {
    var cv = shareCanvas || drawShare();
    cv.toBlob(function (blob) {
      if (!blob) { toast('画像を作れませんでした'); return; }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'my-card-album.png';
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      toast('画像を保存しました');
    }, 'image/png');
  }

  /* ---------------- 参考価格の記録・推移 ---------------- */
  var SVGNS = 'http://www.w3.org/2000/svg';
  var editing = null;        /* { key, date } 編集中の記録 */
  var afterTheme = null;

  function priceKey(cardKey, v) { return cardKey + ':' + v; }
  function hasVariant(card, v) { return !!(card && (v === '1' ? card.p : card.n)); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function todayIso() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function isoToTime(iso) {
    var p = iso.split('-');
    return Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  function parseIso(s) {
    if (typeof s !== 'string') return null;
    var m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
    if (!m) return null;
    var mo = Number(m[2]), d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return m[1] + '-' + pad2(mo) + '-' + pad2(d);
  }
  function fmtShort(iso) { var p = iso.split('-'); return Number(p[1]) + '/' + Number(p[2]); }
  function fmtLong(iso) { var p = iso.split('-'); return p[0] + '/' + Number(p[1]) + '/' + Number(p[2]); }
  function yen(n) { return '¥' + Number(n).toLocaleString('ja-JP'); }
  function yenShort(n) {
    var v = Number(n);
    if (v >= 10000) {
      var w = v / 10000;
      return '¥' + (w >= 100 ? Math.round(w) : Math.round(w * 10) / 10) + '万';
    }
    return yen(v);
  }
  function signed(n) {
    return (n > 0 ? '+' : n < 0 ? '-' : '±') + yen(Math.abs(n));
  }

  /* 外部から来た履歴を、日付と 0〜10,000,000 の整数だけに絞る（同じ日は後の値で上書き） */
  function sanitizeEntries(v) {
    var out = [];
    var at = Object.create(null);
    if (!Array.isArray(v)) return out;
    v.slice(-300).forEach(function (e) {
      if (!e || typeof e !== 'object') return;
      var iso = parseIso(e.date) || parseIso(e.d);
      var price = e.price != null ? e.price : e.p;
      if (!iso) return;
      if (typeof price !== 'number' || !isFinite(price)) return;
      if (Math.floor(price) !== price || price < 0 || price > MAX_PRICE) return;
      if (at[iso] != null) { out[at[iso]].price = price; return; }
      at[iso] = out.length;
      out.push({ date: iso, price: price });
    });
    out.sort(function (a, b) { return isoToTime(a.date) - isoToTime(b.date); });
    return out.slice(-100);
  }
  function entriesOf(key) {
    return Array.isArray(history[key]) ? history[key] : [];
  }
  function persist(key, entries) {
    entries = sanitizeEntries(entries);
    if (entries.length) {
      history[key] = entries;
      prices[key] = entries[entries.length - 1].price;
    } else {
      delete history[key];
      delete prices[key];
    }
    var ok = saveJson(PRICE_KEY, prices);
    ok = saveJson(HIST_KEY, history) && ok;
    return ok;
  }

  /* 全角数字・カンマ・円記号を受け付けて整数にする */
  function normalizeAmount(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return null;
    s = s.replace(/[０-９]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0);
    }).replace(/[，、,\s]/g, '').replace(/[¥￥円]/g, '');
    if (!/^[0-9]{1,9}$/.test(s)) return { error: true };
    var n = Number(s);
    if (!isFinite(n) || n < 0 || n > MAX_PRICE) return { error: true };
    return { value: n };
  }

  function buildPriceOptions() {
    var sel = $('priceCard');
    sel.replaceChildren();
    var owned = [], rest = [];
    O.cards.forEach(function (c) {
      var v = qtyOf(c.k);
      (v[0] + v[1] > 0 ? owned : rest).push([c, v[0] + v[1]]);
    });
    var groups = [];
    if (owned.length) groups.push(['所持しているカード（' + owned.length + '）', owned]);
    groups.push([owned.length ? 'その他のカード' : 'すべてのカード', rest]);
    groups.forEach(function (g) {
      if (!g[1].length) return;
      var og = document.createElement('optgroup');
      og.label = g[0];
      g[1].forEach(function (pair) {
        var c = pair[0];
        var o = document.createElement('option');
        o.value = c.k;
        o.textContent = c.k + ' ' + c.name + (pair[1] ? '（' + pair[1] + '枚）' : '');
        og.appendChild(o);
      });
      sel.appendChild(og);
    });
    if (!O.cards.length) return;
    sel.value = owned.length ? owned[0][0].k : O.cards[0].k;
  }

  function syncInput(key) {
    if (editing && editing.key === key) return;
    var entries = entriesOf(key);
    var el = $('price');
    el.value = entries.length ? String(entries[entries.length - 1].price) : '';
  }

  function feedback(msg) {
    var box = $('saveFeedback');
    box.textContent = '✓ ' + msg;
    box.hidden = false;
  }

  function renderCurrent(card, v, key, entries) {
    var box = $('priceNow');
    box.replaceChildren();
    var note = $('ownedNote');
    note.hidden = true;
    if (!card) return;
    if (!hasVariant(card, v)) {
      box.textContent = 'このカードに' + (v === '1' ? 'パラレル' : '通常') + 'はありません。';
      return;
    }
    if (entries.length) {
      var last = entries[entries.length - 1];
      box.append('いまの参考額：');
      var b = document.createElement('b');
      b.textContent = yen(last.price);
      box.appendChild(b);
      box.append('（' + fmtLong(last.date) + ' に保存）');
    } else {
      box.textContent = 'このカードはまだ参考額が未登録です。';
    }
    var q = qtyOf(card.k);
    if (q[0] + q[1] === 0) {
      note.textContent = 'このカードは所持 0 枚です。参考額の記録は残りますが、所持枚数が0枚なので参考総額は増えません。無料版で枚数を登録すると、参考総額にも入ります。';
      note.hidden = false;
    } else if (Number(v) === 0 && q[0] === 0) {
      note.textContent = '通常は所持 0 枚です（パラレルは ' + q[1] + ' 枚）。通常の参考額は記録できますが、参考総額には入りません。';
      note.hidden = false;
    } else if (Number(v) === 1 && q[1] === 0) {
      note.textContent = 'パラレルは所持 0 枚です（通常は ' + q[0] + ' 枚）。パラレルの参考額は記録できますが、参考総額には入りません。';
      note.hidden = false;
    }
  }

  function renderTotal() {
    var useAuto = priceMode === 'auto';
    var amount = 0, covered = 0, missing = 0, copies = 0;
    O.cards.forEach(function (c) {
      var q = qtyOf(c.k);
      [0, 1].forEach(function (i) {
        var pv;
        if (useAuto) {
          var node = autoNode(c.k, String(i));
          pv = node && node.median != null ? node.median : undefined;
        } else {
          pv = prices[priceKey(c.k, i)];
        }
        copies += q[i];
        if (typeof pv === 'number' && isFinite(pv) && pv >= 0) {
          amount += q[i] * pv;
          covered += q[i];
        } else if (q[i] > 0) {
          missing += q[i];
        }
      });
    });
    var text = (useAuto ? '自動相場での参考総額 ' : '参考総額 ') + yen(amount);
    if (!copies) text += '（所持 0 枚。無料版でカードを登録すると合計が出ます）';
    else text += '（' + copies + '枚中 ' + covered + '枚に参考額あり' + (missing ? '・未取得 ' + missing + '枚' : '') + '）';
    $('value').textContent = text;
  }

  /* ---------------- 自動相場の表示 ---------------- */
  function autoEntriesFor(node) {
    if (!node) return { mode: 'none', entries: [] };
    var hist = (node.history || []).slice().sort(function (a, b) { return isoToTime(a.d) - isoToTime(b.d); });
    if (hist.length >= 3) {
      return {
        mode: 'daily',
        entries: hist.map(function (h) { return { date: h.d, price: h.price }; })
      };
    }
    var mo = (node.monthly || []).map(function (m) {
      return { date: m.d + '-01', price: m.price, label: Number(m.d.split('-')[1]) + '月' };
    });
    if (mo.length >= 1) return { mode: 'monthly', entries: mo };
    return { mode: 'daily', entries: hist.map(function (h) { return { date: h.d, price: h.price }; }) };
  }

  function renderAutoPanel(card, v, node) {
    var line = $('autoLine'), src = $('autoSrc'), ul = $('autoSamples');
    line.replaceChildren();
    src.textContent = '';
    ul.replaceChildren();
    ul.hidden = true;
    if (!card) return;
    if (!hasVariant(card, v)) {
      line.textContent = 'このカードに' + (v === '1' ? 'パラレル' : '通常') + 'はありません。';
      return;
    }
    if (autoStatus === 'loading') {
      line.textContent = '自動相場を読み込んでいます…';
      return;
    }
    if (autoStatus === 'error') {
      line.textContent = '自動相場を読み込めませんでした';
      src.textContent = '通信できないときは「手入力」に切り替えると、自分の記録を残せます。';
      return;
    }
    if (!node || node.median == null) {
      line.textContent = 'データ不足（参考値なし）';
      var n = node ? node.n || 0 : 0;
      if (card.series === '2') {
        src.textContent = '第2弾は2026-12-17稼働のため、まだ落札データがありません。稼働後、自動で価格が入ります。';
      } else {
        src.textContent = '過去180日の単品落札が' + n + '件でした。セット売り・別カード・旧弾を混ぜないため、3件未満では金額を出しません。' +
          'セット中心のカードは、単品の相場が成立していないことがあります。';
      }
      return;
    }
    line.append('参考相場 ' + yen(node.median));
    var sub = document.createElement('small');
    sub.textContent = '中央値・落札' + node.n + '件（' + yen(node.min) + '〜' + yen(node.max) + '）';
    line.appendChild(sub);
    var label = (AUTO && AUTO.meta && AUTO.meta.source_label) || 'フリマの落札相場';
    var upd = autoUpdatedLabel();
    src.textContent = label + (upd ? '・' + upd + ' 更新' : '') +
      '。セット売り・別カード・旧弾・傷ありは除外しています。';
    (node.samples || []).forEach(function (s) {
      var li = document.createElement('li');
      var t = document.createElement('span');
      t.textContent = s.t + (s.d ? '（' + fmtShort(s.d) + '）' : '');
      var b = document.createElement('b');
      b.textContent = yen(s.p);
      li.append(t, b);
      ul.appendChild(li);
    });
    if (!(node.samples || []).length) ul.hidden = true; else ul.hidden = false;
  }

  function renderAutoStats(node) {
    var box = $('pstats');
    box.replaceChildren();
    if (!node || node.median == null) { box.hidden = true; return; }
    box.hidden = false;
    function stat(label, value, sub) {
      var d = document.createElement('div');
      d.className = 'stat';
      var b = document.createElement('b');
      b.textContent = value;
      var s = document.createElement('span');
      s.textContent = label + (sub ? ' ' + sub : '');
      d.append(b, s);
      box.appendChild(d);
    }
    stat('中央値', yen(node.median), '');
    stat('最安', yen(node.min || node.median), '');
    stat('最高', yen(node.max || node.median), '');
    stat('落札件数', node.n + '件', '180日');
  }

  function renderAutoRange(node) {
    var wrap = $('rangeWrap');
    if (!node || node.median == null || node.min == null || node.max == null) {
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    var span = Math.max(1, node.max - node.min);
    var pos = Math.round(((node.median - node.min) / span) * 100);
    $('rangeMark').style.left = Math.min(100, Math.max(0, pos)) + '%';
    $('rangeMin').textContent = yen(node.min);
    $('rangeMid').textContent = '中央値 ' + yen(node.median);
    $('rangeMax').textContent = yen(node.max);
  }

  function buildAutoComment(node, card, v) {
    var out = { head: '', lines: [], idea: '', dupe: '', note: '' };
    out.note = '※ ヤフオクの落札相場から算出した参考値です。出品中の価格や買取価格とは異なり、売買の利益を保証するものではありません。';
    if (autoStatus === 'error') {
      out.head = '自動相場を読み込めませんでした';
      out.lines.push('通信が戻ると、ここに相場の推移と推察が出ます。');
      return out;
    }
    if (!node || node.median == null) {
      out.head = '参考相場はまだ出せません';
      out.lines.push('過去180日で、このカードの単品落札が' + (node ? node.n || 0 : 0) + '件でした。' +
        'セット売り・別カード・旧アイカツ！のカードを混ぜないよう厳しく絞っているため、少なすぎるときは金額を出しません。');
      out.idea = 'セットや複数枚での取引が多いカードです。単品で買う・売るより、コーデ単位で見たほうが実際の値段に近いかもしれません。';
      out.dupe = dupeHint(card, v, 0);
      return out;
    }
    var t = node.trend || {};
    var pct = (typeof t.pct === 'number') ? t.pct : null;
    if (pct != null && pct >= 5) out.head = '直近30日は上がり気味です';
    else if (pct != null && pct <= -5) out.head = '直近30日は下がり気味です';
    else out.head = '直近30日は落ち着いています';

    out.lines.push('過去180日の単品落札 ' + node.n + '件から、中央値 ' + yen(node.median) +
      '（最安 ' + yen(node.min) + '〜最高 ' + yen(node.max) + '、中心は ' + yen(node.low) + '〜' + yen(node.high) + '）。');
    if (t.recent30 && t.prev30) {
      var d = t.recent30 - t.prev30;
      out.lines.push('直近30日は ' + yen(t.recent30) + '（' + t.n30 + '件）、その前の30日は ' + yen(t.prev30) +
        '（' + t.nPrev30 + '件）で、' + signed(d) + (pct != null ? '（' + pctText(pct) + '）' : '') + '。');
    } else if (t.recent30) {
      out.lines.push('直近30日の中央値は ' + yen(t.recent30) + '（' + t.n30 + '件）。前の30日は件数が少なく、比べられませんでした。');
    }

    if (pct != null && pct >= 5) {
      out.idea = '上がっている時期は、ダブりや手放す候補を整理するなら売り時を検討しやすいかもしれません。' +
        'このまま上がるかは分からないので、実際の買取価格もあわせて見ておくと安心です。';
    } else if (pct != null && pct <= -5) {
      out.idea = '下がり気味なので、売るつもりがあるなら早めの確認を、手元で楽しむなら焦らず様子見でもよさそうです。';
    } else {
      out.idea = '急いで売る必要は薄く、コレクションを楽しみながら様子を見る時期です。' +
        'ダブりがあるなら、1枚残して整理するかどうかだけ決めておくと楽です。';
    }

    var other = autoNode(card ? card.k : '', v === '1' ? '0' : '1');
    if (other && other.median != null && node.median >= other.median * 2.5) {
      out.lines.push('同じ絵柄でも' + (v === '1' ? '通常版は ' + yen(other.median) : 'パラレルは ' + yen(other.median)) +
        'と、レアリティで値段が大きく違います。見間違いに注意してください。');
    }

    out.dupe = dupeHint(card, v, node.n);
    return out;
  }

  function renderComment(entries, card, v, autoNodeArg) {
    var box = $('comment');
    box.replaceChildren();
    var c = autoNodeArg !== undefined ? buildAutoComment(autoNodeArg, card, v) : buildComment(entries, card, v);
    var head = document.createElement('p');
    head.className = 'c-head';
    head.textContent = c.head;
    box.appendChild(head);
    c.lines.forEach(function (line) {
      var p = document.createElement('p');
      p.textContent = line;
      box.appendChild(p);
    });
    if (c.idea) {
      var idea = document.createElement('p');
      idea.className = 'c-idea';
      idea.textContent = c.idea;
      box.appendChild(idea);
    }
    if (c.dupe) {
      var dupe = document.createElement('p');
      dupe.className = 'c-dupe';
      dupe.textContent = c.dupe;
      box.appendChild(dupe);
    }
    var note = document.createElement('p');
    note.className = 'c-note';
    note.textContent = c.note;
    box.appendChild(note);
  }

  function setPriceMode(mode) {
    priceMode = mode === 'manual' ? 'manual' : 'auto';
    try { window.localStorage.setItem(MODE_KEY, priceMode); } catch (e) { /* 保存できなくても動く */ }
    Array.prototype.forEach.call($('priceMode').children, function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-mode') === priceMode ? 'true' : 'false');
    });
    editing = null;
    $('editChip').hidden = true;
    $('saveFeedback').hidden = true;
    showPrice();
  }

  function showPrice() {
    var k = $('priceCard').value;
    var v = $('variant').value;
    var card = O.byKey.get(k);
    var key = priceKey(k, v);
    var usable = hasVariant(card, v);
    var entries = entriesOf(key);
    var node = autoNode(k, v);
    var useAuto = priceMode === 'auto';

    $('manualBlock').hidden = useAuto;
    $('autoBlock').hidden = !useAuto;
    $('manualHistoryBlock').hidden = useAuto;
    $('price').disabled = !usable || useAuto;
    $('savePrice').disabled = !usable || useAuto;

    if (useAuto) {
      var av = node && node.median != null;
      $('chartLead').textContent = card
        ? card.k + ' ' + card.name + '（' + (v === '1' ? 'パラレル' : '通常') + '）・' +
          (av ? '自動相場 ' + yen(node.median) + '（' + node.n + '件）' : '自動相場：データ不足')
        : '選んでいるカードの相場を表示します。';
      $('sumNote').textContent = '自動相場はフリマの落札（過去180日）から算出しています。セット売り・別カード・旧弾は除外。実売価格・買取価格を保証するものではありません。';
      renderAutoPanel(card, v, node);
      renderAutoStats(node);
      renderAutoRange(node);
      var ac = autoEntriesFor(node);
      if (ac.entries.length >= 2) {
        renderChart(ac.entries, card, v);
        $('chartEmpty').hidden = true;
        $('chartNote').hidden = false;
        $('chartNote').textContent = ac.mode === 'monthly'
          ? '※ 月ごとの落札中央値（記録がたまると日ごとの推移に切り替わります）'
          : '※ 日ごとの落札中央値の記録';
      } else {
        // 1点だけの折れ線は推移に見えないので、帯（最安〜最高）と数字で見せる
        renderChart([], card, v);
        $('chartEmpty').hidden = true;
        $('chartNote').hidden = false;
        $('chartNote').textContent = '※ 落札データがまだ1か月分のため、推移グラフは2か月分たまると出ます。下の帯が180日の最安〜最高と中央値です。';
      }
      renderComment([], card, v, node);
      $('history').replaceChildren();
    } else {
      $('chartLead').textContent = card
        ? card.k + ' ' + card.name + '（' + (v === '1' ? 'パラレル' : '通常') + '）・記録 ' + entries.length + '件'
        : '選んでいるカードの記録を、日付順の折れ線で表示します。';
      $('sumNote').textContent = '手入力の参考額だけで計算します。未入力のカードは除外。実売価格・買取価格を保証するものではありません。';
      $('rangeWrap').hidden = true;
      renderCurrent(card, v, key, entries);
      renderHistory(key, entries);
      renderStats(entries);
      renderChart(entries, card, v);
      $('chartNote').hidden = entries.length === 0;
      if (entries.length) $('chartNote').textContent = '※ 横軸は記録した日付、縦軸は手入力の参考額です。';
      renderComment(entries, card, v);
    }
    renderTotal();
  }

  function renderHistory(key, entries) {
    var box = $('history');
    box.replaceChildren();
    if (!entries.length) {
      var p = document.createElement('p');
      p.textContent = 'まだ記録がありません。';
      box.appendChild(p);
      return;
    }
    entries.slice().reverse().forEach(function (e) {
      var idx = entries.indexOf(e);
      var prev = idx > 0 ? entries[idx - 1] : null;
      var row = document.createElement('div');
      row.className = 'hrow';

      var d = document.createElement('span');
      d.className = 'hd';
      d.textContent = fmtShort(e.date);
      d.title = fmtLong(e.date);

      var price = document.createElement('span');
      price.className = 'hp';
      price.textContent = yen(e.price);

      var diff = document.createElement('span');
      diff.className = 'hx';
      if (prev) {
        var dv = e.price - prev.price;
        diff.textContent = dv > 0 ? '↑' + signed(dv) : dv < 0 ? '↓' + signed(dv) : '±¥0';
        diff.className = 'hx ' + (dv > 0 ? 'up' : dv < 0 ? 'down' : 'flat');
      } else {
        diff.textContent = '—';
        diff.className = 'hx flat';
      }

      var ed = document.createElement('button');
      ed.type = 'button';
      ed.className = 'hb';
      ed.textContent = '編集';
      ed.setAttribute('aria-label', fmtLong(e.date) + ' の記録を編集');
      ed.addEventListener('click', function () { startEdit(key, e.date); });

      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'hb del';
      del.textContent = '削除';
      del.setAttribute('aria-label', fmtLong(e.date) + ' の記録を削除');
      del.addEventListener('click', function () { askDelete(key, e.date); });

      row.append(d, price, diff, ed, del);
      box.appendChild(row);
    });
  }

  function startEdit(key, date) {
    var hit = entriesOf(key).filter(function (e) { return e.date === date; })[0];
    if (!hit) return;
    editing = { key: key, date: date };
    $('price').value = String(hit.price);
    $('editChipText').textContent = fmtLong(date) + ' の記録を編集中（' + yen(hit.price) + '）';
    $('editChip').hidden = false;
    $('saveFeedback').hidden = true;
    $('pricePanel').scrollIntoView({ block: 'center' });
    $('price').focus();
  }
  function cancelEdit() {
    editing = null;
    $('editChip').hidden = true;
    syncInput(priceKey($('priceCard').value, $('variant').value));
  }
  function askDelete(key, date) {
    var hit = entriesOf(key).filter(function (e) { return e.date === date; })[0];
    if (!hit) return;
    ask('記録を削除', fmtLong(date) + ' の ' + yen(hit.price) + ' の記録を削除します。元に戻せません。', '削除').then(function (ok) {
      if (!ok) return;
      var keyNow = priceKey($('priceCard').value, $('variant').value);
      persist(key, entriesOf(key).filter(function (e) { return e.date !== date; }));
      if (editing && editing.key === key && editing.date === date) {
        editing = null;
        $('editChip').hidden = true;
      }
      syncInput(keyNow);
      showPrice();
      toast('記録を削除しました');
    });
  }

  /* ---------- 推移グラフ（SVG） ---------- */
  function niceStep(raw) {
    if (!isFinite(raw) || raw <= 0) return 1;
    var mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var n = raw / mag;
    var mult = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return Math.max(1, Math.round(mult * mag));
  }
  function svgEl(name, attrs) {
    var el = document.createElementNS(SVGNS, name);
    if (attrs) Object.keys(attrs).forEach(function (k) { el.setAttribute(k, String(attrs[k])); });
    return el;
  }

  function renderChart(entries, card, v) {
    var host = $('chart');
    var wrap = $('chartWrap');
    host.replaceChildren();
    $('chartEmpty').hidden = entries.length > 0;
    $('chartNote').hidden = entries.length === 0;
    if (!entries.length || !card) {
      host.setAttribute('hidden', '');
      host.removeAttribute('aria-label');
      return;
    }
    host.removeAttribute('hidden');

    var W = Math.round(Math.max(236, Math.min(760, wrap.clientWidth || 280)));
    var H = 168;
    var padL = 46, padR = 14, padT = 24, padB = 24;
    host.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

    var cs = getComputedStyle(document.body);
    var accent = (cs.getPropertyValue('--accent') || '').trim() || '#c13c72';
    var accent2 = (cs.getPropertyValue('--accent-2') || '').trim() || '#e2608f';

    var vals = entries.map(function (e) { return e.price; });
    var hi = Math.max.apply(null, vals);
    var lo = Math.min.apply(null, vals);
    if (hi === lo) {
      var pad = Math.max(1, Math.round(hi * 0.1));
      hi += pad;
      lo = Math.max(0, lo - pad);
    } else {
      var span = hi - lo;
      hi += span * 0.14;
      lo = Math.max(0, lo - span * 0.14);
    }
    if (hi === lo) hi = lo + 1;
    /* 目盛りは切りのよい金額に丸める */
    var step = niceStep((hi - lo) / 2);
    hi = Math.ceil(hi / step) * step;
    lo = Math.floor(lo / step) * step;
    if (lo < 0) lo = 0;
    if (hi === lo) hi = lo + step;

    function yOf(p) { return padT + (1 - (p - lo) / (hi - lo)) * (H - padT - padB); }

    var t0 = isoToTime(entries[0].date);
    var t1 = isoToTime(entries[entries.length - 1].date);
    var xL = padL, xR = W - padR;
    function xOf(i) {
      if (entries.length === 1) return (xL + xR) / 2;
      if (t1 === t0) return xL + (xR - xL) * (i / (entries.length - 1));
      return xL + (xR - xL) * ((isoToTime(entries[i].date) - t0) / (t1 - t0));
    }

    var defs = svgEl('defs');
    var grad = svgEl('linearGradient', { id: 'chartFill', x1: '0', y1: '0', x2: '0', y2: '1' });
    grad.appendChild(svgEl('stop', { offset: '0', 'stop-color': accent2, 'stop-opacity': '0.38' }));
    grad.appendChild(svgEl('stop', { offset: '1', 'stop-color': accent2, 'stop-opacity': '0.02' }));
    defs.appendChild(grad);
    host.appendChild(defs);

    /* 横の目盛り（上・中・下） */
    [[hi, 0], [(hi + lo) / 2, 1], [lo, 2]].forEach(function (t) {
      var y = yOf(t[0]);
      host.appendChild(svgEl('line', {
        x1: padL - 4, y1: y, x2: W - 6, y2: y,
        stroke: t[1] === 2 ? 'rgba(110,81,97,.35)' : 'rgba(110,81,97,.14)',
        'stroke-width': 1, 'stroke-dasharray': t[1] === 2 ? '' : '3 4'
      }));
      var lab = svgEl('text', {
        x: padL - 7, y: y + 3.5, 'text-anchor': 'end',
        'font-size': 9, 'font-family': 'inherit', fill: '#8a6f7d'
      });
      lab.textContent = yenShort(t[0]);
      host.appendChild(lab);
    });

    /* 折れ線と塗り */
    var pts = entries.map(function (e, i) { return [xOf(i), yOf(e.price)]; });
    if (pts.length >= 2) {
      var dLine = 'M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' L');
      var base = yOf(lo);
      var dArea = dLine + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + base.toFixed(1) +
        ' L' + pts[0][0].toFixed(1) + ' ' + base.toFixed(1) + ' Z';
      host.appendChild(svgEl('path', { d: dArea, fill: 'url(#chartFill)', stroke: 'none' }));
      host.appendChild(svgEl('path', {
        d: dLine, fill: 'none', stroke: accent, 'stroke-width': 2.4,
        'stroke-linejoin': 'round', 'stroke-linecap': 'round'
      }));
    }

    /* 点 */
    pts.forEach(function (p, i) {
      var last = i === pts.length - 1;
      host.appendChild(svgEl('circle', {
        cx: p[0], cy: p[1], r: last ? 4.6 : 3,
        fill: last ? accent : '#fff', stroke: accent, 'stroke-width': last ? 2 : 1.8
      }));
    });

    /* 最新値のラベル */
    var lastP = pts[pts.length - 1];
    var valLab = svgEl('text', {
      x: Math.min(Math.max(lastP[0], padL + 22), W - 8),
      y: Math.max(11, lastP[1] - 9),
      'text-anchor': lastP[0] > W - 54 ? 'end' : 'middle',
      'font-size': 11, 'font-weight': 800, 'font-family': 'inherit', fill: accent
    });
    valLab.textContent = yen(entries[entries.length - 1].price);
    host.appendChild(valLab);

    if (entries.length === 1) {
      var only = svgEl('text', {
        x: (xL + xR) / 2, y: Math.min(H - 6, lastP[1] + 22),
        'text-anchor': 'middle', 'font-size': 9.5, 'font-family': 'inherit', fill: '#95798a'
      });
      only.textContent = entries[0].label ? '月別の中央値' : '1件目の記録';
      host.appendChild(only);
    }

    /* 日付（最初・中間・最後） */
    function dateLab(i, anchor) {
      var t = svgEl('text', {
        x: xOf(i), y: H - 7, 'text-anchor': anchor,
        'font-size': 9, 'font-family': 'inherit', fill: '#8a6f7d'
      });
      t.textContent = entries[i].label ? entries[i].label : fmtShort(entries[i].date);
      host.appendChild(t);
    }
    dateLab(0, 'start');
    if (entries.length > 1) {
      dateLab(entries.length - 1, 'end');
      if (entries.length >= 3 && W >= 290) {
        var mid = Math.floor((entries.length - 1) / 2);
        if (mid > 0 && mid < entries.length - 1) dateLab(mid, 'middle');
      }
    }

    var first = entries[0], last = entries[entries.length - 1];
    host.setAttribute('aria-label',
      '参考価格の推移グラフ。' + fmtLong(first.date) + ' の ' + yen(first.price) + ' から ' +
      fmtLong(last.date) + ' の ' + yen(last.price) + '、記録' + entries.length + '件。' +
      '最高 ' + yen(Math.max.apply(null, vals)) + '、最安 ' + yen(Math.min.apply(null, vals)) + '。');
  }

  function renderStats(entries) {
    var box = $('pstats');
    box.replaceChildren();
    if (!entries.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    var latest = entries[entries.length - 1];
    var prev = entries.length > 1 ? entries[entries.length - 2] : null;
    var max = entries[0], min = entries[0];
    entries.forEach(function (e) {
      if (e.price > max.price) max = e;
      if (e.price < min.price) min = e;
    });
    function stat(label, value, cls, sub) {
      var d = document.createElement('div');
      d.className = 'stat';
      var b = document.createElement('b');
      b.textContent = value;
      if (cls) b.className = cls;
      var s = document.createElement('span');
      s.textContent = label + (sub ? ' ' + sub : '');
      d.append(b, s);
      box.appendChild(d);
    }
    stat('最新', yen(latest.price), '', fmtShort(latest.date));
    stat('最高', yen(max.price), '', fmtShort(max.date));
    stat('最安', yen(min.price), '', fmtShort(min.date));
    if (prev) {
      var dv = latest.price - prev.price;
      stat('前回比', (dv > 0 ? '↑' : dv < 0 ? '↓' : '±') + yen(Math.abs(dv)),
        dv > 0 ? 'up' : dv < 0 ? 'down' : 'flat', yen(prev.price) + ' から');
    } else {
      stat('前回比', '—', 'flat', '記録1件');
    }
  }

  /* ---------- 推移からの推察コメント ---------- */
  function buildComment(entries, card, v) {
    var out = { head: '', lines: [], idea: '', dupe: '', note: '' };
    out.note = '※ 手入力の記録から算出した参考コメントであり、売買の利益や将来の価格・実売価格を保証するものではありません。';

    if (!entries.length) {
      out.head = 'まだ記録がありません';
      out.lines.push('上の欄に参考額を入れて「保存」すると、ここに値動きの推察が出ます。');
      out.idea = 'まずは今日の金額を1件。数日おきに記録すると傾向が見えてきます。';
      return out;
    }

    var latest = entries[entries.length - 1];
    var latestIso = latest.date;

    if (entries.length === 1) {
      out.head = 'まだ記録が1件です';
      out.lines.push('いまの参考額は ' + yen(latest.price) + '（' + fmtLong(latest.date) + '）。記録が1件だけなので、値動きの傾向はまだつかめません。');
      out.idea = '数日おきに記録すると、上がっているのか落ち着いているのかが見えてきます。手放すかどうかも、もう少し記録がたまってからのほうが判断しやすいです。';
      out.dupe = dupeHint(card, v, 1);
      return out;
    }

    var first = entries[0];
    var prev = entries[entries.length - 2];
    var max = entries[0], min = entries[0];
    var maxIdx = 0;
    entries.forEach(function (e, i) {
      if (e.price >= max.price) { max = e; maxIdx = i; }
      if (e.price < min.price) min = e;
    });
    var days = Math.max(1, Math.round((isoToTime(latest.date) - isoToTime(first.date)) / 86400000));
    var diffAll = latest.price - first.price;
    var pctAll = first.price > 0 ? (diffAll / first.price) * 100 : 0;
    var diffPrev = latest.price - prev.price;
    var upToDateMax = maxIdx === entries.length - 1;
    var allSame = max.price === min.price;
    var tiedBefore = entries.slice(0, -1).some(function (e) { return e.price === latest.price; });
    var drawdown = Math.max(0, max.price - latest.price);
    var drawdownPct = max.price > 0 ? (drawdown / max.price) * 100 : 0;
    var rangePct = max.price > 0 ? ((max.price - min.price) / max.price) * 100 : 0;

    out.lines.push('記録は' + entries.length + '件（' + fmtLong(first.date) + '〜' + fmtLong(latest.date) +
      '、' + days + '日間）。' + yen(first.price) + ' → ' + yen(latest.price) +
      '（' + signed(diffAll) + (first.price > 0 ? '・' + pctText(pctAll) : '') + '）。');

    if (!allSame && latest.price === max.price && tiedBefore) {
      out.head = '最高値の水準まで戻しています';
      out.lines.push('いまは、この記録の中の最高値（' + yen(max.price) + '）と同じ水準です。' +
        (diffPrev !== 0 ? '前回からは ' + signed(diffPrev) + '。' : '') +
        '高値圏に戻ってきたタイミングといえます。');
      out.idea = 'もし手放す予定やダブり整理を考えているなら、売り時を確認しやすい水準です。' +
        'このまま上がるか下がるかは分からないので、実際の買取価格もあわせて見ておくと安心です。';
    } else if (!allSame && upToDateMax) {
      out.head = '直近で最高値を更新中です';
      out.lines.push('この記録の中では、いまが一番高い水準（' + yen(latest.price) + '）。' +
        (diffPrev > 0 ? '前回の記録からも ' + signed(diffPrev) + ' 上がっています。' : '') +
        '人気が高まっているタイミングなのかもしれません。');
      out.idea = 'もし手放す予定やダブり整理を考えているなら、売り時を検討しやすいタイミングかもしれません。' +
        'とはいえ、これは入力した金額の傾向なので、実際の買取価格や売れる金額はお店・時期で変わります。';
    } else if (!allSame && drawdownPct >= 5) {
      out.head = 'ピークから少し落ち着いてきています';
      out.lines.push('最高値は ' + yen(max.price) + '（' + fmtLong(max.date) + '）。そこから ' + yen(drawdown) +
        '（' + pctText(-drawdownPct) + '）下がって、いまは ' + yen(latest.price) + ' です。' +
        (diffPrev !== 0 ? '前回からは ' + signed(diffPrev) + '。' : ''));
      out.idea = '売るつもりがあるなら早めに確認を、手元で楽しむなら焦らず様子見でもよさそうです。';
    } else if (diffAll > 0 && pctAll >= 3) {
      out.head = 'ゆるやかに上昇しています';
      out.lines.push('直近' + days + '日間で ' + signed(diffAll) + '（' + pctText(pctAll) + '）の上昇傾向。' +
        '最高値（' + yen(max.price) + '）にはまだ届いていません。');
      out.idea = '上がり続けている時期は、ダブりや手放す候補を整理するかどうかを一度考えてみてもよさそうです。' +
        'まだ伸びるとも限らないので、売るなら早め・残すなら気長に、と決めておくと迷いにくいです。';
    } else if (diffAll < 0 && pctAll <= -3) {
      out.head = '下落傾向にあります';
      out.lines.push('直近' + days + '日間で ' + signed(diffAll) + '（' + pctText(pctAll) + '）下がっています。' +
        '最高値は ' + yen(max.price) + '（' + fmtLong(max.date) + '）、最安は ' + yen(min.price) + ' です。');
      out.idea = '売るつもりがあるなら早めに確認を、手元で楽しむなら焦らず様子見でもよさそうです。' +
        '下がり続けているときは、売り急がないほうが落ち着いて選べます。';
    } else {
      out.head = '値動きは横ばい・安定しています';
      out.lines.push('直近' + days + '日間で ' + signed(diffAll) + '（' + pctText(pctAll) + '）。' +
        '最高 ' + yen(max.price) + '・最安 ' + yen(min.price) + ' の範囲で、大きな変化はありません。');
      out.idea = '急いで売る必要は薄く、コレクションを楽しみながら様子を見る時期です。' +
        'ダブりがあるなら、いまのうちに1枚残して整理するかどうかだけ決めておくと楽です。';
    }

    if (rangePct >= 25) {
      out.lines.push('記録の中で値動きが大きめ（最高と最安で' + pctAbs(rangePct) + 'の差）です。日付と一緒に残しておくと、後から振り返りやすくなります。');
    }

    out.dupe = dupeHint(card, v, entries.length);
    return out;
  }

  function pctAbs(p) {
    var v = Math.abs(p);
    return (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10) + '%';
  }
  function pctText(p) {
    return (p > 0 ? '+' : p < 0 ? '-' : '') + pctAbs(p);
  }

  function dupeHint(card, v, count) {
    if (!card) return '';
    var q = qtyOf(card.k);
    var n = q[0], p = q[1];
    var mine = Number(v) === 1 ? p : n;
    var label = Number(v) === 1 ? 'パラレル' : '通常';
    if (mine >= 2) {
      return label + 'を' + mine + '枚持っているので、1枚手元に残して' + (mine - 1) + '枚を整理する候補にもできます。';
    }
    if (n + p >= 2 && mine >= 1) {
      return 'このカードは合計' + (n + p) + '枚（通常' + n + '・パラレル' + p + '）持っているので、1枚手元に残して整理する候補にもできます。';
    }
    return '';
  }

  function onSelection() {
    editing = null;
    $('editChip').hidden = true;
    $('saveFeedback').hidden = true;
    var key = priceKey($('priceCard').value, $('variant').value);
    syncInput(key);
    showPrice();
  }

  /* 全角数字や記号を打っても、その場で半角数字に直す（日本語キーボード対策） */
  function onInput(e) {
    if (e && e.isComposing) return;
    var el = $('price');
    var raw = el.value;
    var cleaned = raw.replace(/[０-９]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0);
    }).replace(/[^0-9]/g, '');
    if (cleaned !== raw) el.value = cleaned.slice(0, 9);
  }

  function savePrice() {
    var k = $('priceCard').value;
    var v = $('variant').value;
    var key = priceKey(k, v);
    var card = O.byKey.get(k);
    if (!card) return;
    if (!hasVariant(card, v)) {
      toast('このカードに' + (v === '1' ? 'パラレル' : '通常') + 'はありません');
      return;
    }
    var parsed = normalizeAmount($('price').value);
    if (parsed == null) {
      toast('参考額を入れてから「保存」を押してください');
      $('price').focus();
      return;
    }
    if (parsed.error) {
      toast('0〜10,000,000円の整数で入れてください');
      $('price').focus();
      return;
    }
    var n = parsed.value;
    var entries = entriesOf(key).slice();
    var today = todayIso();
    var msg = '';
    var wasEdit = !!(editing && editing.key === key);

    if (wasEdit) {
      var target = entries.filter(function (e) { return e.date === editing.date; })[0];
      if (target) {
        target.price = n;
        msg = fmtLong(target.date) + ' の記録を ' + yen(n) + ' に直しました';
      }
    }
    if (!msg) {
      var same = entries.filter(function (e) { return e.date === today; })[0];
      if (same) {
        same.price = n;
        msg = '今日（' + fmtLong(today) + '）の記録を ' + yen(n) + ' で上書きしました';
      } else {
        entries.push({ date: today, price: n });
        msg = fmtLong(today) + ' の記録として ' + yen(n) + ' を保存しました';
      }
    }
    entries.sort(function (a, b) { return isoToTime(a.date) - isoToTime(b.date); });
    editing = null;
    $('editChip').hidden = true;
    persist(key, entries);
    syncInput(key);
    showPrice();
    feedback(msg + '。' + $('value').textContent);
    toast('保存しました ' + yen(n));
    if (document.activeElement === $('price')) $('price').blur();
  }


  /* ---------------- 起動 ---------------- */
  function render() {
    renderSummary();
    renderAlbum();
    renderGroups();
    updateSharePreview();
  }

  function init() {
    buildThemes();
    [['q', 'input'], ['filter', 'change'], ['wave', 'change']].forEach(function (pair) {
      $(pair[0]).addEventListener(pair[1], function () { renderAlbum(); });
    });
    $('download').addEventListener('click', download);
    buildPriceOptions();
    $('priceCard').addEventListener('change', onSelection);
    $('variant').addEventListener('change', onSelection);
    $('savePrice').addEventListener('click', savePrice);
    $('price').addEventListener('input', onInput);
    $('price').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); savePrice(); }
    });
    $('editCancel').addEventListener('click', cancelEdit);
    Array.prototype.forEach.call($('priceMode').children, function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-mode') === priceMode ? 'true' : 'false');
      b.addEventListener('click', function () { setPriceMode(b.getAttribute('data-mode')); });
    });
    $('confirmYes').addEventListener('click', function () { settle(true); });
    $('confirmNo').addEventListener('click', function () { settle(false); });
    $('confirmDlg').addEventListener('close', function () {
      if (confirmResolve) { var f = confirmResolve; confirmResolve = null; f(false); }
    });
    $('confirmDlg').addEventListener('click', function (e) {
      if (e.target === $('confirmDlg')) settle(false);
    });
    showPrice();
    syncInput(priceKey($('priceCard').value, $('variant').value));
    loadAuto();
    afterTheme = function () { showPrice(); };
    var rzTimer = null;
    window.addEventListener('resize', function () {
      if (rzTimer) clearTimeout(rzTimer);
      rzTimer = setTimeout(function () { showPrice(); }, 200);
    });
    render();
    initPhotos();
    if (document.fonts && document.fonts.load) {
      Promise.all([
        document.fonts.load('900 92px "Zen Maru Gothic"'),
        document.fonts.load('600 150px "Cormorant Garamond"')
      ]).then(function () { return document.fonts.ready; }).then(updateSharePreview).catch(function () {});
    }
    window.Premium = {
      theme: function () { return theme; },
      favorites: function () { return favorites.size; },
      priceTotal: function () {
        var amount = 0;
        O.cards.forEach(function (c) {
          [0, 1].forEach(function (i) {
            var pv = prices[priceKey(c.k, i)];
            if (typeof pv === 'number' && isFinite(pv)) amount += qtyOf(c.k)[i] * pv;
          });
        });
        return amount;
      },
      groups: function () { return O.coordinateGroups().length; }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
