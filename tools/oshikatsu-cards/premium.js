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
  var MAX_PRICE = 10000000;

  var $ = function (id) { return document.getElementById(id); };

  var counts = loadCounts();
  var favorites = loadFavorites();
  var prices = loadObject(PRICE_KEY);
  var history = loadObject(HIST_KEY);
  var theme = readString(THEME_KEY, 'pink');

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
      el.append(art, nm, mt, fav, ph);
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

  /* ---------------- 参考価格 ---------------- */
  function priceKey(cardKey, v) { return cardKey + ':' + v; }
  function buildPriceOptions() {
    var sel = $('priceCard');
    O.cards.forEach(function (c) {
      var o = document.createElement('option');
      o.value = c.k;
      o.textContent = c.k + ' ' + c.name;
      sel.appendChild(o);
    });
    if (!O.cards.length) return;
    sel.value = O.cards[0].k;
  }
  function showPrice() {
    var k = $('priceCard').value;
    var v = $('variant').value;
    var card = O.byKey.get(k);
    var key = priceKey(k, v);
    $('price').value = prices[key] == null ? '' : String(prices[key]);
    if (card && ((v === '0' && !card.n) || (v === '1' && !card.p))) {
      $('price').value = '';
      $('price').disabled = true;
    } else {
      $('price').disabled = false;
    }
    var h = Array.isArray(history[key]) ? history[key] : [];
    var hist = $('history');
    hist.replaceChildren();
    if (!h.length) {
      var p = document.createElement('p');
      p.textContent = 'まだ記録がありません。';
      hist.appendChild(p);
    } else {
      h.slice(-8).reverse().forEach(function (entry) {
        var row = document.createElement('div');
        row.className = 'row';
        var d = document.createElement('span');
        d.textContent = entry.date;
        var val = document.createElement('span');
        val.textContent = '¥' + Number(entry.price).toLocaleString('ja-JP');
        row.append(d, val);
        hist.appendChild(row);
      });
    }
    var amount = 0, covered = 0;
    O.cards.forEach(function (c) {
      [0, 1].forEach(function (i) {
        var pv = prices[priceKey(c.k, i)];
        if (typeof pv === 'number' && isFinite(pv) && pv >= 0) {
          var n = qtyOf(c.k)[i];
          amount += n * pv;
          covered += n;
        }
      });
    });
    var totalCopies = O.stats(counts, 'all').copies;
    $('value').textContent = '参考総額 ' + amount.toLocaleString('ja-JP') + ' 円（参考額を入れた ' + covered + ' / ' + totalCopies + ' 枚で計算）';
  }
  function savePrice() {
    var k = $('priceCard').value;
    var v = $('variant').value;
    var key = priceKey(k, v);
    var raw = $('price').value;
    if (raw === '') {
      delete prices[key];
      saveJson(PRICE_KEY, prices);
      showPrice();
      return;
    }
    var n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > MAX_PRICE) {
      toast('0〜10,000,000円の整数で入れてください');
      return;
    }
    prices[key] = n;
    var h = Array.isArray(history[key]) ? history[key] : [];
    h.push({ date: new Date().toLocaleDateString('ja-JP'), price: n });
    history[key] = h.slice(-100);
    saveJson(PRICE_KEY, prices);
    saveJson(HIST_KEY, history);
    showPrice();
    toast('参考額を保存しました');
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
    $('priceCard').addEventListener('change', showPrice);
    $('variant').addEventListener('change', showPrice);
    $('savePrice').addEventListener('click', savePrice);
    $('confirmYes').addEventListener('click', function () { settle(true); });
    $('confirmNo').addEventListener('click', function () { settle(false); });
    $('confirmDlg').addEventListener('close', function () {
      if (confirmResolve) { var f = confirmResolve; confirmResolve = null; f(false); }
    });
    $('confirmDlg').addEventListener('click', function (e) {
      if (e.target === $('confirmDlg')) settle(false);
    });
    showPrice();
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
