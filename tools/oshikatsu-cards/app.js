/*!
 * アイカツ！アンコール 推し活カード帳 — 無料版（メイン画面）
 * ・依存ライブラリなし / サーバー送信なし / 記録は localStorage のみ
 * ・写真は IndexedDB（photos.js）に端末内保存
 * ・DOM は textContent と createElement だけで組み立てる（innerHTML にデータを入れない）
 * ・インラインイベントハンドラ・eval・new Function は使わない
 * ・読み込む JSON は公式の型番と 0〜999 の整数だけを通す
 */
(function () {
  'use strict';

  var O = window.OSHIKATSU;
  var IMG = O.imgUrl;
  var LS_KEY = 'nedanbu-card-v1';
  var OLD_KEY = 'aikatsu-encore-kanri-v1';
  var MIG_FLAG = 'oshikatsu-cards-mig-done';
  var MAX = O.MAX;
  var MAX_IMPORT_BYTES = 1024 * 1024;
  var SITE_URL = 'https://nedanbu.pages.dev/tools/oshikatsu-cards/';
  var DEFAULT_SAVE_NOTE = '記録はこの端末の中だけに保存されます（登録不要・送信なし）。';

  /* ============================== カード（1枚=1型番） ============================== */
  var ITEMS = [];
  var ITEM_BY_CODE = new Map();
  O.cards.forEach(function (card) {
    [0, 1].forEach(function (v) {
      var variant = v === 0 ? card.n : card.p;
      if (!variant) return;
      var item = {
        code: variant.code,
        key: card.k,
        name: card.name,
        rarity: variant.rarity,
        type: card.type,
        brand: card.brand,
        category: card.category,
        ap: card.ap,
        series: card.series,
        v: v,
        card: card,
        order: card.order * 2 + v
      };
      ITEMS.push(item);
      ITEM_BY_CODE.set(item.code, item);
    });
  });
  ITEMS.sort(function (a, b) { return a.order - b.order; });

  var BRANDS = [];
  var CATEGORIES = [];
  ITEMS.forEach(function (it) {
    if (BRANDS.indexOf(it.brand) < 0 && it.brand) BRANDS.push(it.brand);
    if (CATEGORIES.indexOf(it.category) < 0 && it.category) CATEGORIES.push(it.category);
  });

  /* 旧アプリ（aikatsu-cards.html）の n12 / p12 → E1-12 のコーデ */
  var LEGACY_ID = new Map();
  O.cards.forEach(function (c) {
    if (c.series !== '1') return;
    var m = /^E1-(\d+)$/.exec(c.k);
    if (!m) return;
    LEGACY_ID.set('n' + parseInt(m[1], 10), { key: c.k, v: 0 });
    if (c.p) LEGACY_ID.set('p' + parseInt(m[1], 10), { key: c.k, v: 1 });
  });

  /* ============================== 状態 ============================== */
  var counts = O.emptyCounts();
  var ui = {
    series: 'all',
    q: '',
    owned: 'all',
    rarity: 'all',
    type: 'all',
    brand: 'all',
    category: 'all',
    sort: 'code'
  };

  var $ = function (id) { return document.getElementById(id); };
  var grid = $('grid');
  var cardEls = new Map();

  function qty(key) {
    var v = counts[key];
    return Array.isArray(v) ? v : [0, 0];
  }
  function countOf(item) { return qty(item.key)[item.v]; }

  /* ============================== 保存 ============================== */
  function storageGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function storageSet(key, value) {
    try { window.localStorage.setItem(key, value); return true; } catch (e) { return false; }
  }
  function storageRemove(key) {
    try { window.localStorage.removeItem(key); } catch (e) { /* noop */ }
  }

  /* 危険なキー（__proto__ 等）を落としてから JSON を読む */
  function parseJsonSafe(text) {
    return JSON.parse(text, function (key, value) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') return undefined;
      return value;
    });
  }

  function payloadOf(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    if (data.version === 1 && data.data && typeof data.data === 'object' && !Array.isArray(data.data)) return data.data;
    if (data.data && typeof data.data === 'object' && !Array.isArray(data.data)) return data.data;
    if (data.counts && typeof data.counts === 'object' && !Array.isArray(data.counts)) return data.counts;
    var keys = Object.keys(data);
    var looksMap = keys.length > 0 && keys.every(function (k) {
      return O.byKey.has(k) || LEGACY_ID.has(k);
    });
    return looksMap ? data : null;
  }

  /* 旧アプリ形式（n1: 2）を、いまの形（E1-01: [2,0]）へ */
  function convertLegacy(src) {
    var out = O.emptyCounts();
    var used = 0;
    Object.keys(src).slice(0, 5000).forEach(function (k) {
      var hit = LEGACY_ID.get(k);
      if (!hit) return;
      var v = src[k];
      if (typeof v === 'boolean') v = v ? 1 : 0;
      if (typeof v !== 'number' || !isFinite(v) || v < 0 || Math.floor(v) !== v) return;
      v = Math.min(v, MAX);
      if (!v) return;
      var arr = out[hit.key] || [0, 0];
      arr[hit.v] = Math.max(arr[hit.v], v);
      out[hit.key] = arr;
      used++;
    });
    return { counts: out, used: used };
  }

  function readPayload(data) {
    var clean = O.sanitize(data);
    if (clean.info.unknown > 0) {
      var legacy = convertLegacy(data);
      if (legacy.used > 0) {
        legacy.counts = mergeCounts(legacy.counts, clean.counts);
        return { counts: legacy.counts, info: clean.info, legacy: legacy.used };
      }
    }
    return { counts: clean.counts, info: clean.info, legacy: 0 };
  }

  function mergeCounts(a, b) {
    Object.keys(b).forEach(function (k) {
      var x = a[k] || [0, 0];
      var y = b[k];
      a[k] = [Math.max(x[0], y[0]), Math.max(x[1], y[1])];
    });
    return a;
  }

  var hadOwnSave = false;
  (function load() {
    var raw = storageGet(LS_KEY);
    if (!raw) return;
    var data;
    try { data = parseJsonSafe(raw); } catch (e) { data = null; }
    var payload = payloadOf(data);
    if (!payload) return;
    var result = readPayload(payload);
    if (Object.keys(result.counts).length) {
      counts = result.counts;
      hadOwnSave = true;
    }
  })();

  var saveTimer = null;
  function serialize() { return JSON.stringify(counts); }
  function saveSoon() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveNow(); }, 180);
  }
  function saveNow(force) {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    var wrote = false, ok = true;
    if (force === true || Object.keys(counts).length > 0 || hadOwnSave) {
      ok = storageSet(LS_KEY, serialize());
      wrote = ok;
      if (ok) hadOwnSave = true;
    }
    if (!wrote) {
      $('saveNote').textContent = ok ? DEFAULT_SAVE_NOTE
        : 'この環境では自動保存が使えません。閉じる前にバックアップを書き出してください。';
      return;
    }
    var d = new Date();
    $('saveNote').textContent = ok
      ? 'この端末に保存しました（' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + '）。記録は送信されません。'
      : 'この環境では自動保存が使えません。閉じる前にバックアップを書き出してください。';
  }

  /* ============================== DOM の小道具 ============================== */
  function el(tag, props, kids) {
    var node = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v == null || v === false) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = String(v);
        else if (k === 'dataset') Object.keys(v).forEach(function (d) { node.dataset[d] = String(v[d]); });
        else if (k === 'on') Object.keys(v).forEach(function (ev) { node.addEventListener(ev, v[ev]); });
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, String(v));
      });
    }
    (kids || []).forEach(function (c) {
      if (c == null || c === false) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }
  function icon(id, cls) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    if (cls) svg.setAttribute('class', cls);
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#' + id);
    svg.appendChild(use);
    return svg;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function pct(part, total) { return total ? Math.round((part / total) * 100) : 0; }

  function normText(s) {
    return String(s == null ? '' : s)
      .normalize('NFKC').toLowerCase()
      .replace(/[\u30a1-\u30f6]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0x60); })
      .replace(/\s+/g, '');
  }

  var toastTimer = null;
  function toast(msg) {
    var box = $('toast');
    clear(box);
    box.appendChild(icon('ic-check'));
    box.appendChild(document.createTextNode(msg));
    box.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.classList.remove('show'); }, 2600);
  }

  /* ============================== 写真 ============================== */
  var photoKeys = new Set();
  var photoUrls = new Map();
  var photosReady = false;

  function photoUrlOf(item) {
    return photoUrls.get(item.code) || photoUrls.get(item.key) || null;
  }
  function hasPhoto(item) {
    return photoKeys.has(item.code) || photoKeys.has(item.key);
  }

  function initPhotos() {
    if (!window.PhotoStore || !window.PhotoStore.available()) return;
    window.PhotoStore.allKeys().then(function (keys) {
      var jobs = keys.map(function (k) {
        photoKeys.add(k);
        return window.PhotoStore.get(k).then(function (blob) {
          if (blob) photoUrls.set(k, URL.createObjectURL(blob));
        }).catch(function () { /* 1枚読めなくても他は出す */ });
      });
      return Promise.all(jobs);
    }).then(function () {
      photosReady = true;
      refreshPhotos();
    }).catch(function () { /* IndexedDB が使えない環境では公式画像のまま */ });
  }

  function refreshPhotos() {
    cardEls.forEach(function (node, code) {
      var item = ITEM_BY_CODE.get(code);
      if (item) applyPhoto(node, item);
    });
    if (detailItem) paintDetailImage();
  }

  function backUrlOf(code) {
    return IMG(code.replace(/_([A-Z]+)(_p1)?$/, '_$1$2_b'));
  }

  function paintDetailImage() {
    if (!detailItem) return;
    var item = detailItem;
    var photo = photoUrlOf(item);
    var img = $('detailImg');
    var showingPhoto = !!photo && !detailBack;
    img.alt = showingPhoto ? item.name + 'の登録写真' : item.name;
    img.src = detailBack ? backUrlOf(item.code) : (photo || IMG(item.code));
    $('detailPhotoFlag').hidden = !showingPhoto;
    $('detailFlip').textContent = detailBack ? 'おもて面を見る' : 'うら面を見る';
    $('photoDel').disabled = !photo;
  }

  function applyPhoto(node, item) {
    var url = photoUrlOf(item);
    var img = node.querySelector('.art img');
    var art = node.querySelector('.art');
    if (!img || !art) return;
    if (url) {
      if (img.dataset.photo !== url) {
        img.dataset.photo = url;
        img.src = url;
        img.alt = item.name + 'の登録写真';
      }
      art.classList.add('is-photo');
      var badge = art.querySelector('.photo-badge');
      if (!badge) art.appendChild(el('span', { class: 'photo-badge', text: 'わたしの写真' }));
    } else if (img.dataset.photo) {
      delete img.dataset.photo;
      img.src = IMG(item.code);
      img.alt = '';
      art.classList.remove('is-photo');
      var old = art.querySelector('.photo-badge');
      if (old) old.remove();
    }
  }

  /* ============================== 集計 ============================== */
  function computeStats() { return O.stats(counts, ui.series); }

  function barRow(labelText, owned, total, extraClass) {
    var b = el('i', { class: extraClass || '' });
    b.style.width = pct(owned, total) + '%';
    return el('div', { class: 'bd-row' }, [
      el('span', { class: 'k', text: labelText }),
      el('span', { class: 'bar' }, [b]),
      el('span', { class: 'n', text: owned + '/' + total })
    ]);
  }

  function renderStats() {
    var s = computeStats();
    var all = O.stats(counts, 'all');

    $('ownedNum').textContent = String(s.owned);
    $('ownedUnit').textContent = '/ ' + s.total + ' 種類';
    $('copiesNum').textContent = String(s.copies);
    $('dupeNum').textContent = String(s.dupes);
    $('pctNum').textContent = String(s.pct);
    $('progText').textContent = 'コンプリートまで あと ' + (s.total - s.owned) + ' 種類';
    $('scopeLabel').textContent = ui.series === 'all' ? '全' + s.total + '枚' : O.seriesLabel(ui.series);
    $('progFill').style.width = s.pct + '%';

    var mini = $('miniBars');
    clear(mini);
    O.series.forEach(function (m) {
      var d = all.bySeries[m.key] || { total: 0, owned: 0 };
      var fill = el('i');
      fill.style.width = pct(d.owned, d.total) + '%';
      mini.appendChild(el('div', { class: 'mini-row' }, [
        el('span', { class: 'mlabel', text: m.label }),
        el('span', { class: 'bar' }, [fill]),
        el('span', { class: 'mnum', text: d.owned + '/' + d.total })
      ]));
    });

    Array.prototype.forEach.call($('tabs').querySelectorAll('.tab'), function (tab) {
      var key = tab.dataset.series;
      var d = key === 'all' ? { owned: all.owned, total: all.total } : (all.bySeries[key] || { owned: 0, total: 0 });
      var small = tab.querySelector('small');
      if (small) small.textContent = d.owned + '/' + d.total;
    });

    if (!$('breakdown').hidden) renderBreakdown(s);
  }

  function renderBreakdown(s) {
    var box = $('breakdown');
    clear(box);

    function splitBox(label, d) {
      var fill = el('i');
      fill.style.width = pct(d.owned, d.total) + '%';
      return el('div', { class: 'bd-box' }, [
        el('span', { class: 't', text: label }),
        el('span', { class: 'v' }, [String(d.owned), el('small', { text: ' / ' + d.total + '枚' })]),
        el('span', { class: 'bar' }, [fill])
      ]);
    }

    box.appendChild(el('div', {}, [
      el('h3', { text: '通常カードとパラレル' }),
      el('div', { class: 'bd-split' }, [
        splitBox('通常カード', s.normal),
        splitBox('パラレル（★）', s.parallel)
      ])
    ]));

    var rarities = Object.keys(s.byRarity).sort(function (a, b) {
      return (O.rarityRank[a] || 0) - (O.rarityRank[b] || 0);
    });
    box.appendChild(el('div', {}, [
      el('h3', { text: 'レアリティ別' }),
      el('div', { class: 'bd-list' }, rarities.map(function (r) {
        return barRow(r, s.byRarity[r].owned, s.byRarity[r].total, r.indexOf('★') >= 0 ? 'is-gold' : '');
      }))
    ]));

    box.appendChild(el('div', {}, [
      el('h3', { text: 'タイプ別' }),
      el('div', { class: 'bd-list' }, Object.keys(s.byType).map(function (t) {
        return barRow(t, s.byType[t].owned, s.byType[t].total);
      }))
    ]));

    box.appendChild(el('div', {}, [
      el('h3', { text: 'ブランド別' }),
      el('div', { class: 'bd-list' }, Object.keys(s.byBrand).map(function (b) {
        return barRow(b, s.byBrand[b].owned, s.byBrand[b].total);
      }))
    ]));
  }

  /* ============================== 絞り込み ============================== */
  function matches(item) {
    if (ui.series !== 'all' && item.series !== ui.series) return false;
    if (ui.rarity !== 'all' && item.rarity !== ui.rarity) return false;
    if (ui.type !== 'all' && item.type !== ui.type) return false;
    if (ui.brand !== 'all' && item.brand !== ui.brand) return false;
    if (ui.category !== 'all' && item.category !== ui.category) return false;
    var n = countOf(item);
    if (ui.owned === 'owned' && n < 1) return false;
    if (ui.owned === 'missing' && n > 0) return false;
    if (ui.owned === 'dupe' && n < 2) return false;
    if (ui.q) {
      var q = normText(ui.q);
      var hay = normText(item.name) + ' ' + normText(item.code) + ' ' + normText(item.brand) + ' ' + normText(item.type);
      if (hay.indexOf(q) < 0) return false;
    }
    return true;
  }

  function sortItems(list) {
    var arr = list.slice();
    if (ui.sort === 'rarity') {
      arr.sort(function (a, b) {
        var d = (O.rarityRank[b.rarity] || 0) - (O.rarityRank[a.rarity] || 0);
        return d !== 0 ? d : a.order - b.order;
      });
    } else if (ui.sort === 'owned') {
      arr.sort(function (a, b) {
        var d = countOf(b) - countOf(a);
        return d !== 0 ? d : a.order - b.order;
      });
    } else if (ui.sort === 'name') {
      arr.sort(function (a, b) { return a.name.localeCompare(b.name, 'ja') || a.order - b.order; });
    } else {
      arr.sort(function (a, b) { return a.order - b.order; });
    }
    return arr;
  }

  function activeFilterCount() {
    var n = 0;
    if (ui.owned !== 'all') n++;
    if (ui.rarity !== 'all') n++;
    if (ui.type !== 'all') n++;
    if (ui.brand !== 'all') n++;
    if (ui.category !== 'all') n++;
    if (ui.q) n++;
    return n;
  }

  /* ============================== カード描画 ============================== */
  function cardEl(item) {
    var n = countOf(item);
    var owned = n > 0;
    var article = el('article', {
      class: 'card' + (owned ? ' is-owned' : '') + (item.v === 1 ? ' is-parallel' : ''),
      dataset: { code: item.code }
    });

    var img = el('img', {
      src: IMG(item.code),
      alt: '',
      loading: 'lazy',
      decoding: 'async',
      width: '460',
      height: '670',
      referrerpolicy: 'same-origin'
    });
    img.addEventListener('error', function () { article.classList.add('no-img'); });

    var art = el('button', {
      type: 'button',
      class: 'art',
      dataset: { act: 'toggle', code: item.code },
      'aria-pressed': owned ? 'true' : 'false',
      'aria-label': item.name + '（' + item.code + '）' + (owned ? n + '枚所持' : '未所持') + '。タップで所持を切り替え'
    }, [
      img,
      el('span', { class: 'veil' }),
      el('span', { class: 'fallback' }, [
        icon('ic-spark', 'fb-star'),
        el('span', { text: '画像を読み込めませんでした' })
      ]),
      el('span', { class: 'rarity', dataset: { r: item.rarity }, text: item.rarity }),
      el('span', { class: 'owned-flag', 'aria-hidden': 'true' }, [icon('ic-check')])
    ]);

    var info = el('button', {
      type: 'button', class: 'info-btn', dataset: { act: 'info', code: item.code },
      'aria-label': item.name + 'のくわしい情報を見る'
    }, [icon('ic-info')]);

    var meta = el('div', { class: 'meta' }, [
      el('p', { class: 'cname', text: item.name }),
      el('p', { class: 'ccode' }, [
        el('span', { class: 'type-dot ' + (O.typeClass[item.type] || ''), 'aria-hidden': 'true' }),
        document.createTextNode(item.code),
        document.createTextNode('・'),
        document.createTextNode(item.type || '—')
      ])
    ]);

    var minus = el('button', {
      type: 'button', class: 'step-btn', dataset: { act: 'minus', code: item.code },
      'aria-label': item.name + 'を1枚へらす', disabled: n < 1
    }, [document.createTextNode('−')]);
    var countBtn = el('button', {
      type: 'button', class: 'step-count', dataset: { act: 'toggle', code: item.code },
      'aria-label': item.name + 'の所持を切り替え', text: n > 0 ? n + '枚' : '未所持'
    });
    var plus = el('button', {
      type: 'button', class: 'step-btn', dataset: { act: 'plus', code: item.code },
      'aria-label': item.name + 'を1枚ふやす'
    }, [document.createTextNode('＋')]);

    article.appendChild(el('div', { class: 'artwrap' }, [art, info]));
    article.appendChild(meta);
    article.appendChild(el('div', { class: 'stepper' }, [minus, countBtn, plus]));
    applyPhoto(article, item);
    return article;
  }

  function updateCardEl(item) {
    var article = cardEls.get(item.code);
    if (!article) return;
    var n = countOf(item);
    var owned = n > 0;
    article.classList.toggle('is-owned', owned);
    var art = article.querySelector('.art');
    var countBtn = article.querySelector('.step-count');
    var minus = article.querySelector('[data-act="minus"]');
    if (art) {
      art.setAttribute('aria-pressed', owned ? 'true' : 'false');
      art.setAttribute('aria-label', item.name + '（' + item.code + '）' + (owned ? n + '枚所持' : '未所持') + '。タップで所持を切り替え');
    }
    if (countBtn) countBtn.textContent = n > 0 ? n + '枚' : '未所持';
    if (minus) minus.disabled = n < 1;
    article.classList.remove('just-changed');
    void article.offsetWidth;
    article.classList.add('just-changed');
    setTimeout(function () { article.classList.remove('just-changed'); }, 340);
  }

  function renderResultText() {
    var list = ITEMS.filter(matches);
    var rt = $('resultText');
    clear(rt);
    rt.appendChild(document.createTextNode(ITEMS.length + '枚中 '));
    rt.appendChild(el('b', { text: String(list.length) }));
    rt.appendChild(document.createTextNode('枚を表示'));
    if (activeFilterCount() > 0) rt.appendChild(document.createTextNode('（絞り込み中）'));
    return list;
  }

  function renderGrid() {
    var list = sortItems(ITEMS.filter(matches));
    var frag = document.createDocumentFragment();
    cardEls.clear();
    list.forEach(function (item) {
      var node = cardEl(item);
      cardEls.set(item.code, node);
      frag.appendChild(node);
    });
    clear(grid);
    grid.appendChild(frag);
    renderResultText();
    $('empty').hidden = list.length > 0;
    grid.hidden = list.length === 0;
  }

  function setCount(item, next) {
    var n = Math.max(0, Math.min(MAX, Math.floor(next)));
    if (!isFinite(n)) return;
    var arr = qty(item.key).slice();
    arr[item.v] = n;
    if (!arr[0] && !arr[1]) delete counts[item.key];
    else counts[item.key] = arr;
    saveSoon();
    if (!matches(item) || ui.sort === 'owned') renderGrid();
    else updateCardEl(item);
    renderStats();
    if (detailItem && detailItem.key === item.key) renderDetail();
    renderResultText();
  }

  /* ============================== タブ・絞り込みUI ============================== */
  function renderTabs() {
    var box = $('tabs');
    clear(box);
    var items = [{ key: 'all', label: 'すべて' }].concat(O.series);
    items.forEach(function (m) {
      box.appendChild(el('button', {
        type: 'button', role: 'tab', class: 'tab', dataset: { series: m.key },
        'aria-selected': ui.series === m.key ? 'true' : 'false'
      }, [document.createTextNode(m.label), el('small', { text: '0/0' })]));
    });
  }

  function optionsFor(group) {
    if (group.options) return group.options;
    if (group.key === 'rarity') {
      var set = {};
      ITEMS.forEach(function (it) { set[it.rarity] = 1; });
      return [['all', 'すべて']].concat(Object.keys(set).sort(function (a, b) {
        return (O.rarityRank[a] || 0) - (O.rarityRank[b] || 0);
      }).map(function (r) { return [r, r]; }));
    }
    if (group.key === 'type') {
      var ts = {};
      ITEMS.forEach(function (it) { if (it.type) ts[it.type] = 1; });
      return [['all', 'すべて']].concat(Object.keys(ts).map(function (t) { return [t, t]; }));
    }
    if (group.key === 'brand') return [['all', 'すべて']].concat(BRANDS.map(function (b) { return [b, b]; }));
    return [['all', 'すべて']].concat(CATEGORIES.map(function (c) { return [c, c]; }));
  }

  var FILTER_GROUPS = [
    { key: 'owned', label: '所持状況', options: [['all', 'すべて'], ['owned', '所持'], ['missing', '未所持'], ['dupe', 'ダブりあり']] },
    { key: 'rarity', label: 'レアリティ', options: null },
    { key: 'type', label: 'タイプ', options: null },
    { key: 'brand', label: 'ブランド', options: null },
    { key: 'category', label: 'カテゴリ', options: null }
  ];

  function renderFilterPanel() {
    var box = $('filterPanel');
    clear(box);
    FILTER_GROUPS.forEach(function (g) {
      var chips = el('div', { class: 'chips' });
      optionsFor(g).forEach(function (pair) {
        chips.appendChild(el('button', {
          type: 'button', class: 'chip', dataset: { group: g.key, value: pair[0] },
          'aria-pressed': ui[g.key] === pair[0] ? 'true' : 'false',
          text: pair[1]
        }));
      });
      box.appendChild(el('div', { class: 'fgroup' }, [
        el('p', { class: 'flabel', text: g.label }),
        chips
      ]));
    });
    box.appendChild(el('div', { class: 'filter-foot' }, [
      el('button', { type: 'button', class: 'reset', id: 'filterReset', text: 'クリア' }),
      el('button', { type: 'button', class: 'apply', id: 'filterApply', text: 'この条件で見る' })
    ]));
  }

  function syncFilterUI() {
    var box = $('filterPanel');
    Array.prototype.forEach.call(box.querySelectorAll('.chip'), function (chip) {
      chip.setAttribute('aria-pressed', ui[chip.dataset.group] === chip.dataset.value ? 'true' : 'false');
    });
    var n = activeFilterCount();
    $('fBadge').textContent = String(n);
    $('filterBtn').classList.toggle('is-active', n > 0);
  }

  function setFilter(key, value) {
    if (!(key in ui)) return;
    ui[key] = value;
    syncFilterUI();
    renderGrid();
  }

  /* ============================== 詳細 ============================== */
  var detailItem = null;
  var detailBack = false;

  function openDetail(item) {
    detailItem = item;
    detailBack = false;
    renderDetail();
    openDialog($('detailDlg'));
  }

  function renderDetail() {
    if (!detailItem) return;
    var item = detailItem;
    var card = item.card;

    $('detailName').textContent = item.name;

    var tabs = $('variantTabs');
    clear(tabs);
    if (card.n && card.p) {
      tabs.hidden = false;
      [0, 1].forEach(function (v) {
        var variant = v === 0 ? card.n : card.p;
        tabs.appendChild(el('button', {
          type: 'button', 'aria-pressed': item.v === v ? 'true' : 'false',
          text: (v === 0 ? '通常 ' : 'パラレル★ ') + variant.rarity,
          on: {
            click: function () {
              var next = ITEM_BY_CODE.get(variant.code);
              if (!next) return;
              detailItem = next;
              detailBack = false;
              renderDetail();
            }
          }
        }));
      });
    } else {
      tabs.hidden = true;
    }

    var img = $('detailImg');
    var photo = photoUrlOf(item);
    img.alt = photo && !detailBack ? item.name + 'の登録写真' : item.name;
    $('detailPhotoFlag').hidden = !photo || detailBack;
    img.src = detailBack ? backUrlOf(item.code) : (photo || IMG(item.code));
    $('detailFlip').textContent = detailBack ? 'おもて面を見る' : 'うら面を見る';
    $('photoDel').disabled = !photo;

    var sub = $('detailSub');
    clear(sub);
    sub.appendChild(el('span', { class: 'rarity', dataset: { r: item.rarity }, text: item.rarity }));
    sub.appendChild(document.createTextNode(item.code));
    sub.appendChild(document.createTextNode('・'));
    sub.appendChild(document.createTextNode(item.v === 1 ? 'パラレル' : '通常カード'));

    var specs = $('detailSpecs');
    clear(specs);
    [
      ['シリーズ', O.seriesLabel(item.series)],
      ['タイプ', item.type || '—'],
      ['ブランド', item.brand || '—'],
      ['カテゴリ', item.category || '—'],
      ['アピールポイント', item.ap ? item.ap + ' AP' : '—'],
      ['型番', item.code]
    ].forEach(function (pair) {
      specs.appendChild(el('div', { class: 'spec' }, [el('dt', { text: pair[0] }), el('dd', { text: pair[1] })]));
    });

    $('dCount').textContent = String(countOf(item));
    $('dMinus').disabled = countOf(item) < 1;
  }

  /* ============================== ダイアログ ============================== */
  function openDialog(dlg) {
    if (!dlg) return;
    if (typeof dlg.showModal === 'function') {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute('open', '');
    }
  }
  function closeDialog(dlg) {
    if (!dlg) return;
    if (typeof dlg.close === 'function' && dlg.open) dlg.close();
    else dlg.removeAttribute('open');
  }

  var confirmResolve = null;
  function askConfirm(title, text, okLabel) {
    return new Promise(function (resolve) {
      confirmResolve = resolve;
      $('confirmTitle').textContent = title;
      $('confirmText').textContent = text;
      $('confirmOk').textContent = okLabel || 'OK';
      openDialog($('confirmDlg'));
    });
  }
  function settleConfirm(value) {
    closeDialog($('confirmDlg'));
    if (confirmResolve) { var fn = confirmResolve; confirmResolve = null; fn(value); }
  }

  /* ============================== シェア ============================== */
  var shareCanvas = null;
  var shareUrl = null;

  function fmtDate(d) {
    return d.getFullYear() + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + ('0' + d.getDate()).slice(-2);
  }

  function shareText() {
    var s = computeStats();
    var scope = ui.series === 'all' ? '' : O.seriesLabel(ui.series) + ' ';
    var lines = [];
    lines.push('アイカツ！アンコール 推し活カード帳');
    lines.push(scope + 'コンプ率 ' + s.pct + '%（' + s.owned + '/' + s.total + '枚）');
    lines.push(O.series.map(function (m) {
      var d = s.bySeries[m.key] || { owned: 0, total: 0 };
      return m.label + ' ' + d.owned + '/' + d.total;
    }).join(' ・ '));
    if (s.dupes > 0) lines.push('ダブり ' + s.dupes + '枚');
    lines.push('#アイカツアンコール #アイカツ');
    lines.push(SITE_URL);
    return lines.join('\n');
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
  function spark(ctx, cx, cy, r, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.quadraticCurveTo(cx + r * 0.16, cy - r * 0.16, cx + r, cy);
    ctx.quadraticCurveTo(cx + r * 0.16, cy + r * 0.16, cx, cy + r);
    ctx.quadraticCurveTo(cx - r * 0.16, cy + r * 0.16, cx - r, cy);
    ctx.quadraticCurveTo(cx - r * 0.16, cy - r * 0.16, cx, cy - r);
    ctx.fill();
    ctx.restore();
  }
  function spaced(ctx, text, cx, y, size, color, gap) {
    ctx.save();
    ctx.font = '700 ' + size + 'px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", sans-serif';
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    var widths = [], total = 0;
    for (var i = 0; i < text.length; i++) {
      var w = ctx.measureText(text[i]).width;
      widths.push(w);
      total += w + (i < text.length - 1 ? gap : 0);
    }
    var x = cx - total / 2;
    for (var j = 0; j < text.length; j++) {
      ctx.fillText(text[j], x, y);
      x += widths[j] + gap;
    }
    ctx.restore();
  }

  function drawShare() {
    var s = computeStats();
    var W = 1080, H = 1350;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');

    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#fff8fc');
    g.addColorStop(0.48, '#ffeaf5');
    g.addColorStop(1, '#efe6ff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    var glow = ctx.createRadialGradient(120, 120, 20, 120, 120, 520);
    glow.addColorStop(0, 'rgba(255,255,255,.95)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    var glow2 = ctx.createRadialGradient(1010, 1260, 20, 1010, 1260, 460);
    glow2.addColorStop(0, 'rgba(214,196,255,.5)');
    glow2.addColorStop(1, 'rgba(214,196,255,0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    [[150, 210, 5], [188, 176, 3.5], [915, 250, 6], [952, 214, 3.5], [120, 700, 4], [980, 760, 5], [176, 1180, 3.5], [900, 1150, 4]].forEach(function (p) {
      ctx.save();
      var pg = ctx.createRadialGradient(p[0] - p[2] * 0.3, p[1] - p[2] * 0.3, 0, p[0], p[1], p[2]);
      pg.addColorStop(0, 'rgba(255,255,255,.98)');
      pg.addColorStop(1, 'rgba(255,255,255,.25)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(p[0], p[1], p[2], 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    spark(ctx, 980, 150, 22, '#ffffff', 0.85);
    spark(ctx, 92, 320, 14, '#ffffff', 0.7);
    spark(ctx, 1010, 520, 12, '#f3d7ff', 0.8);
    spark(ctx, 70, 980, 16, '#ffe0ee', 0.9);

    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = '900 30px "Zen Maru Gothic", sans-serif';
    var bw = ctx.measureText('ねだん部').width + 56;
    ctx.fillStyle = '#c13c72';
    rr(ctx, 82, 78, bw, 52, 26);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText('ねだん部', 82 + 28, 105);
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'right';
    ctx.font = '700 24px "Zen Maru Gothic", sans-serif';
    ctx.fillStyle = 'rgba(110,81,97,.72)';
    ctx.textBaseline = 'middle';
    ctx.fillText('非公式ファンサイト', W - 82, 104);
    ctx.restore();

    spaced(ctx, 'DATA CARDDASS  アイカツ！アンコール', W / 2, 200, 26, '#c1587f', 1.5);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '900 100px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", sans-serif';
    var tg = ctx.createLinearGradient(0, 230, 0, 330);
    tg.addColorStop(0, '#e06394');
    tg.addColorStop(1, '#b23768');
    ctx.fillStyle = tg;
    ctx.fillText('推し活カード帳', W / 2, 322);
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '700 26px "Zen Maru Gothic", sans-serif';
    ctx.fillStyle = 'rgba(110,81,97,.72)';
    var scopeText = ui.series === 'all' ? '全' + s.total + '枚 ・ わたしのカードファイル' : O.seriesLabel(ui.series) + ' ・ わたしのカードファイル';
    ctx.fillText(scopeText, W / 2, 368);
    ctx.restore();

    var cx = W / 2, cy = 640, r = 168;
    ctx.save();
    ctx.lineWidth = 34;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#f7dbe8';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    if (s.owned > 0) {
      var lg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      lg.addColorStop(0, '#ff9dc5');
      lg.addColorStop(1, '#a98be6');
      ctx.strokeStyle = lg;
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (s.owned / s.total));
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 122px "Cormorant Garamond", "Zen Maru Gothic", serif';
    ctx.fillStyle = '#b23768';
    ctx.fillText(s.pct + '%', cx, cy - 14);
    ctx.font = '700 26px "Zen Maru Gothic", sans-serif';
    ctx.fillStyle = 'rgba(110,81,97,.8)';
    ctx.fillText('コンプ率', cx, cy + 66);
    ctx.restore();

    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.font = '900 62px "Zen Maru Gothic", sans-serif';
    var w1 = ctx.measureText(String(s.owned)).width;
    var w2 = ctx.measureText(' / ' + s.total + ' 枚').width;
    var startX = cx - (w1 + w2) / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#c13c72';
    ctx.fillText(String(s.owned), startX, 900);
    ctx.font = '700 34px "Zen Maru Gothic", sans-serif';
    ctx.fillStyle = 'rgba(110,81,97,.8)';
    ctx.fillText(' / ' + s.total + ' 枚', startX + w1, 898);
    ctx.restore();

    if (s.dupes > 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 26px "Zen Maru Gothic", sans-serif';
      var t = 'ダブり ' + s.dupes + '枚';
      var tw = ctx.measureText(t).width;
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      rr(ctx, cx - tw / 2 - 24, 924, tw + 48, 48, 24);
      ctx.fill();
      ctx.fillStyle = '#9c5a78';
      ctx.fillText(t, cx, 949);
      ctx.restore();
    }

    var barX = 300, barW = 600, y = 1030;
    O.series.forEach(function (m, i) {
      var d = s.bySeries[m.key] || { owned: 0, total: 0 };
      var ratio = d.total ? d.owned / d.total : 0;
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = '700 28px "Zen Maru Gothic", sans-serif';
      ctx.fillStyle = '#5d4353';
      ctx.fillText(m.label, 120, y + i * 62);
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      rr(ctx, barX, y + i * 62 - 13, barW, 26, 13);
      ctx.fill();
      if (ratio > 0) {
        var bg = ctx.createLinearGradient(barX, 0, barX + barW, 0);
        bg.addColorStop(0, '#ffb0d0');
        bg.addColorStop(1, '#b79cf0');
        ctx.fillStyle = bg;
        rr(ctx, barX, y + i * 62 - 13, Math.max(10, barW * ratio), 26, 13);
        ctx.fill();
      }
      ctx.textAlign = 'right';
      ctx.font = '700 26px "Zen Maru Gothic", sans-serif';
      ctx.fillStyle = '#7d6070';
      ctx.fillText(d.owned + ' / ' + d.total, W - 120, y + i * 62);
      ctx.restore();
    });

    ctx.save();
    ctx.strokeStyle = 'rgba(193,60,114,.18)';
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
    ctx.fillStyle = 'rgba(110,81,97,.75)';
    ctx.fillText(fmtDate(new Date()) + ' 時点 ・ 非公式ファンサイト', 120, 1294);
    ctx.textAlign = 'right';
    ctx.font = '600 19px "Zen Maru Gothic", sans-serif';
    ctx.fillStyle = 'rgba(110,81,97,.55)';
    ctx.fillText('nedanbu.pages.dev/tools/oshikatsu-cards/', W - 120, 1294);
    ctx.restore();

    return cv;
  }

  function openShare() {
    openDialog($('shareDlg'));
    var img = $('shareImg');
    img.removeAttribute('src');
    var run = function () {
      try {
        shareCanvas = drawShare();
        if (shareUrl) URL.revokeObjectURL(shareUrl);
        shareUrl = null;
        if (shareCanvas.toBlob) {
          shareCanvas.toBlob(function (blob) {
            if (!blob) return;
            shareUrl = URL.createObjectURL(blob);
            img.src = shareUrl;
          }, 'image/png');
        } else {
          img.src = shareCanvas.toDataURL('image/png');
        }
      } catch (e) {
        toast('シェア画像を作れませんでした');
      }
    };
    if (document.fonts && document.fonts.load) {
      Promise.all([
        document.fonts.load('600 122px "Cormorant Garamond"'),
        document.fonts.load('900 100px "Zen Maru Gothic"'),
        document.fonts.load('700 30px "Zen Maru Gothic"'),
        document.fonts.load('700 26px "Zen Maru Gothic"')
      ]).then(function () { return document.fonts.ready; }).then(run).catch(run);
    } else {
      run();
    }
  }

  function downloadShare() {
    if (!shareCanvas) { toast('画像を準備しています…'); return; }
    var name = 'oshikatsu-cards-' + fmtDate(new Date()).replace(/\./g, '') + '.png';
    if (shareCanvas.toBlob) {
      shareCanvas.toBlob(function (blob) {
        if (!blob) { toast('保存できませんでした'); return; }
        var url = URL.createObjectURL(blob);
        var a = el('a', { href: url, download: name, rel: 'noopener' });
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 6000);
        toast('画像を保存しました');
      }, 'image/png');
    } else {
      var a2 = el('a', { href: shareCanvas.toDataURL('image/png'), download: name, rel: 'noopener' });
      document.body.appendChild(a2);
      a2.click();
      a2.remove();
    }
  }

  function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
      }
    } catch (e) { /* APIなし */ }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      var ta = el('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }

  /* ============================== バックアップ ============================== */
  function downloadJson() {
    var name = 'nedanbu-card-backup-' + fmtDate(new Date()).replace(/\./g, '') + '.json';
    var payload = { version: 1, app: 'oshikatsu-cards', exportedAt: new Date().toISOString(), cards: ITEMS.length, data: counts };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = el('a', { href: url, download: name, rel: 'noopener' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 6000);
    toast('バックアップを書き出しました');
  }

  function applyCounts(next, mode) {
    if (mode === 'replace') counts = next;
    else counts = mergeCounts(counts, next);
    saveNow(true);
    renderGrid();
    renderStats();
    if (detailItem) renderDetail();
  }

  function importText(text) {
    if (typeof text !== 'string' || !text) { toast('ファイルが空です'); return; }
    if (text.length > MAX_IMPORT_BYTES) { toast('ファイルが大きすぎます（1MBまで）'); return; }
    var data;
    try { data = parseJsonSafe(text); } catch (e) { toast('JSONとして読めませんでした'); return; }
    var payload = payloadOf(data);
    if (!payload) { toast('読み込める記録が見つかりませんでした'); return; }
    var result = readPayload(payload);
    var keys = Object.keys(result.counts);
    if (!keys.length) { toast('読み込める記録が見つかりませんでした'); return; }

    var note = [];
    if (result.legacy) note.push('以前のツールの記録 ' + result.legacy + '件');
    if (result.info.unknown) note.push('このアプリにない型番 ' + result.info.unknown + '件は除きます');
    if (result.info.noParallel) note.push('パラレルがないカードのパラレル記録 ' + result.info.noParallel + '件は表示しません');
    closeDialog($('dataDlg'));
    askConfirm(
      'バックアップを読み込む',
      keys.length + 'コーデ分の記録を読み込みます。いまの記録は置きかわります。' + (note.length ? '（' + note.join('／') + '）' : ''),
      '読み込む'
    ).then(function (ok) {
      if (!ok) return;
      applyCounts(result.counts, 'replace');
      toast(keys.length + 'コーデ分の記録を読み込みました');
    });
  }

  /* ============================== 旧アプリからの引き継ぎ ============================== */
  function readOldData() {
    var raw = storageGet(OLD_KEY);
    if (!raw || raw.length > MAX_IMPORT_BYTES) return null;
    var data;
    try { data = parseJsonSafe(raw); } catch (e) { return null; }
    var payload = payloadOf(data);
    if (!payload) return null;
    var result = readPayload(payload);
    if (!Object.keys(result.counts).length) return null;
    result.custom = data && Array.isArray(data.custom) ? data.custom.length : 0;
    return result;
  }

  function migrate(old, mode) {
    applyCounts(old.counts, mode || 'merge');
    toast(Object.keys(old.counts).length + 'コーデ分の記録を引き継ぎました');
    hideMigBanner();
    renderMigArea();
  }

  var migBanner = null;
  function hideMigBanner() {
    if (migBanner && migBanner.parentNode) migBanner.parentNode.removeChild(migBanner);
    migBanner = null;
  }

  function showMigBanner(old) {
    hideMigBanner();
    migBanner = el('div', { class: 'mig-card', id: 'migCard' }, [
      el('h3', { text: '以前のカード管理ツールの記録があります' }),
      el('p', { text: 'この端末に残っている記録（' + Object.keys(old.counts).length + 'コーデ）をこのカード帳に引き継げます。元のツールの記録は消さずにそのまま残します。' }),
      el('div', { class: 'mig-actions' }, [
        el('button', { type: 'button', class: 'yes', text: '引き継ぐ', on: { click: function () { migrate(old, 'replace'); } } }),
        el('button', {
          type: 'button', class: 'no', text: 'このまま使う',
          on: { click: function () { storageSet(MIG_FLAG, '1'); hideMigBanner(); } }
        })
      ])
    ]);
    $('main').insertBefore(migBanner, $('main').firstChild);
  }

  function renderMigArea() {
    var area = $('migArea');
    if (!area) return;
    clear(area);
    var old = readOldData();
    if (!old) {
      area.appendChild(el('p', { class: 'data-note', text: '以前の「カード管理ツール」の記録は、この端末には見つかりませんでした。' }));
      return;
    }
    area.appendChild(el('div', { class: 'mig-card' }, [
      el('h3', { text: '以前のツールから引き継ぐ' }),
      el('p', { text: 'カード管理ツールの記録（' + Object.keys(old.counts).length + 'コーデ）が見つかりました。いまの記録と合算し、多いほうの枚数を残します。元の記録は消しません。' }),
      el('div', { class: 'mig-actions' }, [
        el('button', { type: 'button', class: 'yes', text: '読み込む', on: { click: function () { migrate(old, 'merge'); } } })
      ])
    ]));
  }

  /* ============================== イベント ============================== */
  function wire() {
    $('tabs').addEventListener('click', function (e) {
      var tab = e.target.closest('.tab');
      if (!tab) return;
      ui.series = tab.dataset.series;
      Array.prototype.forEach.call($('tabs').querySelectorAll('.tab'), function (t) {
        t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
      });
      renderStats();
      renderGrid();
    });

    grid.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var item = ITEM_BY_CODE.get(btn.dataset.code);
      if (!item) return;
      var act = btn.dataset.act;
      var n = countOf(item);
      if (act === 'toggle') setCount(item, n > 0 ? 0 : 1);
      else if (act === 'plus') setCount(item, n + 1);
      else if (act === 'minus') setCount(item, Math.max(0, n - 1));
      else if (act === 'info') openDetail(item);
    });

    var q = $('q');
    var qTimer = null;
    q.addEventListener('input', function () {
      $('searchBox').classList.toggle('has-value', q.value.length > 0);
      if (qTimer) clearTimeout(qTimer);
      qTimer = setTimeout(function () {
        ui.q = q.value;
        syncFilterUI();
        renderGrid();
      }, 110);
    });
    q.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); q.blur(); }
    });
    $('qClear').addEventListener('click', function () {
      q.value = '';
      ui.q = '';
      $('searchBox').classList.remove('has-value');
      syncFilterUI();
      renderGrid();
      q.focus();
    });

    var fBtn = $('filterBtn');
    fBtn.addEventListener('click', function () {
      var panel = $('filterPanel');
      var open = panel.hidden;
      panel.hidden = !open;
      fBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) syncFilterUI();
    });
    $('filterPanel').addEventListener('click', function (e) {
      var chip = e.target.closest('.chip');
      if (chip) { setFilter(chip.dataset.group, chip.dataset.value); return; }
      if (e.target.closest('#filterApply')) {
        $('filterPanel').hidden = true;
        fBtn.setAttribute('aria-expanded', 'false');
      }
      if (e.target.closest('#filterReset')) {
        ui.owned = ui.rarity = ui.type = ui.brand = ui.category = 'all';
        ui.q = '';
        $('q').value = '';
        $('searchBox').classList.remove('has-value');
        syncFilterUI();
        renderGrid();
      }
    });

    $('emptyReset').addEventListener('click', function () {
      ui.owned = ui.rarity = ui.type = ui.brand = ui.category = 'all';
      ui.q = '';
      ui.series = 'all';
      $('q').value = '';
      $('searchBox').classList.remove('has-value');
      Array.prototype.forEach.call($('tabs').querySelectorAll('.tab'), function (t) {
        t.setAttribute('aria-selected', t.dataset.series === 'all' ? 'true' : 'false');
      });
      syncFilterUI();
      renderStats();
      renderGrid();
    });

    $('sort').addEventListener('change', function () {
      ui.sort = $('sort').value;
      renderGrid();
    });

    $('statsMore').addEventListener('click', function () {
      var box = $('breakdown');
      var open = box.hidden;
      box.hidden = !open;
      $('statsMore').setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) renderBreakdown(computeStats());
    });

    /* 詳細 */
    $('detailFlip').addEventListener('click', function () {
      if (!detailItem) return;
      detailBack = !detailBack;
      renderDetail();
    });
    $('dPlus').addEventListener('click', function () {
      if (detailItem) setCount(detailItem, countOf(detailItem) + 1);
    });
    $('dMinus').addEventListener('click', function () {
      if (detailItem) setCount(detailItem, Math.max(0, countOf(detailItem) - 1));
    });

    /* 写真 */
    $('photoAdd').addEventListener('click', function () {
      if (!window.PhotoStore || !window.PhotoStore.available()) { toast('この環境では写真を保存できません'); return; }
      $('photoFile').click();
    });
    $('photoFile').addEventListener('change', function () {
      var input = this;
      var file = input.files && input.files[0];
      input.value = '';
      if (!file || !detailItem) return;
      var target = detailItem;
      window.PhotoStore.resize(file).then(function (blob) {
        return window.PhotoStore.put(target.code, blob);
      }).then(function () {
        return window.PhotoStore.get(target.code);
      }).then(function (blob) {
        if (!blob) return;
        if (photoUrls.has(target.code)) URL.revokeObjectURL(photoUrls.get(target.code));
        photoUrls.set(target.code, URL.createObjectURL(blob));
        photoKeys.add(target.code);
        photosReady = true;
        refreshPhotos();
        toast('写真を登録しました（この端末だけに保存）');
      }).catch(function () {
        toast('写真を保存できませんでした。20MB以下の画像を選んでください');
      });
    });
    $('photoDel').addEventListener('click', function () {
      if (!detailItem) return;
      var target = detailItem;
      if (!hasPhoto(target)) { toast('このカードの写真はまだありません'); return; }
      askConfirm('写真を削除', target.name + 'の登録写真をこの端末から削除します。元に戻せません。', '削除').then(function (ok) {
        if (!ok) return;
        Promise.all([
          window.PhotoStore.del(target.code),
          target.key !== target.code ? window.PhotoStore.del(target.key) : Promise.resolve()
        ]).then(function () {
          [target.code, target.key].forEach(function (k) {
            if (photoUrls.has(k)) { URL.revokeObjectURL(photoUrls.get(k)); photoUrls.delete(k); }
            photoKeys.delete(k);
          });
          refreshPhotos();
          toast('写真を削除しました');
        }).catch(function () { toast('写真を削除できませんでした'); });
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll('dialog'), function (dlg) {
      dlg.addEventListener('click', function (e) {
        if (e.target === dlg) closeDialog(dlg);
      });
      Array.prototype.forEach.call(dlg.querySelectorAll('[data-close]'), function (btn) {
        btn.addEventListener('click', function () { closeDialog(dlg); });
      });
    });
    $('confirmOk').addEventListener('click', function () { settleConfirm(true); });
    $('confirmCancel').addEventListener('click', function () { settleConfirm(false); });
    $('confirmDlg').addEventListener('close', function () {
      if (confirmResolve) { var fn = confirmResolve; confirmResolve = null; fn(false); }
    });

    /* シェア */
    $('shareBtn').addEventListener('click', openShare);
    $('shareSave').addEventListener('click', downloadShare);
    $('shareCopy').addEventListener('click', function () {
      copyText(shareText()).then(function (ok) {
        toast(ok ? '投稿用の文をコピーしました' : 'コピーできませんでした。長押しで選択してください');
      });
    });
    $('shareX').addEventListener('click', function () {
      window.open('https://x.com/intent/post?text=' + encodeURIComponent(shareText()), '_blank', 'noopener,noreferrer');
    });
    if (navigator.share) {
      var native = el('button', { type: 'button', class: 'share-btn wide', id: 'shareNative' }, [
        icon('ic-share'), document.createTextNode('端末の共有メニューで送る')
      ]);
      native.addEventListener('click', function () {
        navigator.share({ title: '推し活カード帳', text: shareText(), url: SITE_URL }).catch(function () { /* キャンセル */ });
      });
      $('shareX').parentNode.insertBefore(native, $('shareX').nextSibling);
    }

    /* バックアップ */
    $('dataBtn').addEventListener('click', function () {
      renderMigArea();
      openDialog($('dataDlg'));
    });
    $('exportBtn').addEventListener('click', downloadJson);
    $('importBtn').addEventListener('click', function () { $('importFile').click(); });
    $('importFile').addEventListener('change', function () {
      var file = this.files && this.files[0];
      this.value = '';
      if (!file) return;
      if (file.size > MAX_IMPORT_BYTES) { toast('ファイルが大きすぎます（1MBまで）'); return; }
      var reader = new FileReader();
      reader.onerror = function () { toast('ファイルを読めませんでした'); };
      reader.onload = function () { importText(String(reader.result || '')); };
      reader.readAsText(file, 'utf-8');
    });
    $('resetBtn').addEventListener('click', function () {
      closeDialog($('dataDlg'));
      askConfirm('記録をすべて消す', 'この端末の所持・ダブりの記録をすべて消します（写真は残ります）。元に戻せません。先にバックアップを書き出すこともできます。', '消す').then(function (ok) {
        if (!ok) return;
        counts = O.emptyCounts();
        storageRemove(LS_KEY);
        hadOwnSave = false;
        renderGrid();
        renderStats();
        saveNow();
        toast('記録を消しました');
      });
    });

    $('pmBtn').addEventListener('click', function () { openDialog($('pmDlg')); });
    $('howBtn').addEventListener('click', function () { openDialog($('howDlg')); });

    window.addEventListener('pagehide', function () {
      if (Object.keys(counts).length || hadOwnSave) {
        try { window.localStorage.setItem(LS_KEY, serialize()); } catch (e) { /* noop */ }
      }
    });

    /* 下スクロールでツールバーを隠し、上スクロールで戻す */
    var stickyEl = document.querySelector('.sticky');
    var lastY = window.scrollY || 0;
    var ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        ticking = false;
        if (!stickyEl) return;
        var y = window.scrollY || 0;
        if (!$('filterPanel').hidden || stickyEl.contains(document.activeElement)) {
          stickyEl.classList.remove('is-hidden');
          lastY = y;
          return;
        }
        if (y > lastY + 4 && y > 260) stickyEl.classList.add('is-hidden');
        else if (y < lastY - 4 || y < 140) stickyEl.classList.remove('is-hidden');
        lastY = y;
      });
    }, { passive: true });
  }

  /* ============================== 起動 ============================== */
  function init() {
    renderTabs();
    renderFilterPanel();
    renderStats();
    syncFilterUI();
    renderGrid();
    wire();
    initPhotos();
    saveNow();

    var old = readOldData();
    if (old && !hadOwnSave && storageGet(MIG_FLAG) !== '1') showMigBanner(old);

    if (document.fonts && document.fonts.load) {
      document.fonts.load('900 20px "Zen Maru Gothic"').catch(function () { /* noop */ });
    }

    window.OshiCards = {
      version: '2.0.0',
      countOf: function (code) {
        var item = ITEM_BY_CODE.get(code);
        return item ? countOf(item) : 0;
      },
      stats: function () { return O.stats(counts, ui.series); },
      all: function () { return counts; },
      cardCount: ITEMS.length,
      photosReady: function () { return photosReady; }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
