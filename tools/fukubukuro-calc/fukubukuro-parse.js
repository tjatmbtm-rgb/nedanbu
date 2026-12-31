/*!
 * 福袋・初売り 損益電卓 : 自動読み取りパーサー（共通）
 * - ブラウザ（文章コピペ）と Cloudflare Pages Functions（URL読み込み）の両方で使う。
 * - 価格・送料・商品券/クーポン額面・枚数×単価・中身アイテム・期限をルールベースで抽出する。
 * - 推測で埋めない：取れなかった金額は null（要確認）にする。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.FukubukuroParse = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  /* ------------------------------------------------------------
   * 基本ユーティリティ
   * ------------------------------------------------------------ */
  function toHalf(s) {
    return String(s == null ? '' : s)
      .replace(/[Ａ-Ｚａ-ｚ０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/￥/g, '¥')
      .replace(/　/g, ' ')
      .replace(/／/g, '/')
      .replace(/．/g, '.')
      .replace(/，/g, ',')
      .replace(/：/g, ':')
      .replace(/（/g, '(')
      .replace(/）/g, ')')
      .replace(/［/g, '[')
      .replace(/］/g, ']')
      .replace(/～/g, '~')
      .replace(/〜/g, '~');
  }
  function normSpace(s) {
    return String(s == null ? '' : s).replace(/[\t\r\n]+/g, ' ').replace(/ {2,}/g, ' ').trim();
  }
  function toInt(numStr) {
    var v = parseInt(String(numStr == null ? '' : numStr).replace(/[^0-9]/g, ''), 10);
    return isFinite(v) ? v : null;
  }
  function uniq(arr) {
    var out = [];
    for (var i = 0; i < arr.length; i++) if (out.indexOf(arr[i]) < 0) out.push(arr[i]);
    return out;
  }
  function stripTags(s) {
    return normSpace(String(s || '').replace(/<[^>]*>/g, ' '));
  }
  function decodeEntities(s) {
    return String(s == null ? '' : s)
      .replace(/&#x([0-9a-fA-F]+);/g, function (_, h) { try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return ''; } })
      .replace(/&#([0-9]+);/g, function (_, d) { try { return String.fromCodePoint(parseInt(d, 10)); } catch (e) { return ''; } })
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
  }

  /* ------------------------------------------------------------
   * HTML → 情報（title / ogp / JSON-LD / 本文テキスト）
   * ------------------------------------------------------------ */
  function getAttr(tag, name) {
    var re = new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i');
    var m = tag.match(re);
    if (!m) return '';
    return decodeEntities(m[1] != null ? m[1] : (m[2] != null ? m[2] : (m[3] || '')));
  }
  function findMeta(html, keys) {
    var re = /<meta\b[^>]*>/gi, m;
    var want = {};
    for (var k = 0; k < keys.length; k++) want[keys[k].toLowerCase()] = true;
    while ((m = re.exec(html))) {
      var tag = m[0];
      var key = (getAttr(tag, 'property') || getAttr(tag, 'name') || getAttr(tag, 'itemprop') || '').toLowerCase();
      if (!key || !want[key]) continue;
      var content = getAttr(tag, 'content');
      if (content) return normSpace(content);
    }
    return '';
  }
  function findAllMeta(html, keys) {
    var re = /<meta\b[^>]*>/gi, m, out = [];
    var want = {};
    for (var k = 0; k < keys.length; k++) want[keys[k].toLowerCase()] = true;
    while ((m = re.exec(html))) {
      var tag = m[0];
      var key = (getAttr(tag, 'property') || getAttr(tag, 'name') || '').toLowerCase();
      if (!key || !want[key]) continue;
      var content = getAttr(tag, 'content');
      if (content) out.push(normSpace(content));
    }
    return out;
  }

  function collectJsonLdProducts(html) {
    var products = [];
    var re = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi, m;
    function visit(node, depth) {
      if (!node || depth > 6) return;
      if (Array.isArray(node)) { for (var i = 0; i < node.length; i++) visit(node[i], depth + 1); return; }
      if (typeof node !== 'object') return;
      var types = node['@type'];
      var tlist = Array.isArray(types) ? types : (types ? [types] : []);
      var isProd = false;
      for (var t = 0; t < tlist.length; t++) {
        var tt = String(tlist[t]).toLowerCase();
        if (tt === 'product' || tt === 'productgroup' || tt === 'offer' || tt === 'aggregateoffer') isProd = true;
      }
      if (isProd) {
        var name = node.name ? String(node.name) : '';
        var offers = node.offers || node;
        if (Array.isArray(offers)) offers = offers[0];
        var price = null, low = null, high = null, cur = '';
        if (offers && typeof offers === 'object') {
          var p = offers.price != null ? offers.price : (offers.lowPrice != null ? offers.lowPrice : null);
          if (p != null) price = toInt(String(p).replace(/[^0-9]/g, ''));
          if (offers.lowPrice != null) low = toInt(String(offers.lowPrice).replace(/[^0-9]/g, ''));
          if (offers.highPrice != null) high = toInt(String(offers.highPrice).replace(/[^0-9]/g, ''));
          cur = String(offers.priceCurrency || node.priceCurrency || '');
        }
        if (name || price) products.push({ name: normSpace(name), price: price, lowPrice: low, highPrice: high, currency: cur });
      }
      for (var key in node) {
        if (key === '@context') continue;
        var v = node[key];
        if (v && typeof v === 'object') visit(v, depth + 1);
      }
    }
    while ((m = re.exec(html))) {
      var raw = m[1].trim();
      if (!raw) continue;
      try { visit(JSON.parse(raw), 0); } catch (e) { /* 壊れたJSON-LDは無視 */ }
    }
    return products;
  }

  function htmlToText(html) {
    var s = String(html == null ? '' : html);
    s = s.replace(/<!--[\s\S]*?-->/g, ' ');
    s = s.replace(/<(script|style|noscript|svg|template|iframe|canvas|select|option)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
    // body があれば優先（header nav等を少しでも減らすためではないが、headのtitle混入を防ぐ）
    var bm = s.match(/<body\b[^>]*>([\s\S]*)<\/body\s*>/i);
    if (bm && bm[1].length > 50) s = bm[1];
    s = s.replace(/<br\s*\/?>/gi, '\n');
    s = s.replace(/<li\b[^>]*>/gi, '\n・');
    s = s.replace(/<\/?(p|div|section|article|header|footer|main|aside|nav|ul|ol|dl|dt|dd|tr|table|thead|tbody|tfoot|blockquote|figure|figcaption|h[1-6]|form|fieldset|details|summary|address)\b[^>]*>/gi, '\n');
    s = s.replace(/<\/(td|th)>/gi, ' ');
    s = s.replace(/<[^>]+>/g, '');
    s = decodeEntities(s);
    s = s.replace(/\u00a0/g, ' ');
    var lines = s.split(/\n+/).map(function (l) { return normSpace(l); }).filter(function (l) { return l.length > 0; });
    // 同じ行の連続をまとめる
    var out = [];
    for (var i = 0; i < lines.length; i++) {
      if (out.length && out[out.length - 1] === lines[i] && lines[i].length < 24) continue;
      out.push(lines[i]);
    }
    return out.join('\n');
  }

  function parseHtmlInfo(html, finalUrl) {
    var s = String(html == null ? '' : html);
    var tm = s.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
    var pageTitle = tm ? normSpace(decodeEntities(tm[1].replace(/<[^>]+>/g, ' '))) : '';
    var ogTitle = findMeta(s, ['og:title', 'twitter:title']);
    var ogDesc = findMeta(s, ['og:description', 'twitter:description']);
    var desc = findMeta(s, ['description']);
    var ogSite = findMeta(s, ['og:site_name']);
    var ogUrl = findMeta(s, ['og:url']);
    var products = collectJsonLdProducts(s);
    var text = htmlToText(s);
    return {
      url: finalUrl || ogUrl || '',
      pageTitle: pageTitle,
      ogTitle: ogTitle,
      ogDescription: ogDesc,
      description: desc,
      siteName: ogSite,
      products: products,
      text: text
    };
  }

  /* ------------------------------------------------------------
   * タイトルの整形
   * ------------------------------------------------------------ */
  var GENERIC_TITLE = /^(トップ|ホーム|HOME|メニュー|お知らせ|ニュース|一覧|詳細|商品情報|商品一覧|検索結果|ページが見つかりません|404|Not Found|Forbidden|Access Denied|Error)/i;

  function cleanTitle(t) {
    var s = normSpace(t || '');
    if (!s) return '';
    s = stripTags(s);
    // 「｜」「 | 」「 - 」でサイト名を切り離す
    var parts = s.split(/\s*[|｜]\s*/);
    if (parts.length > 1 && parts[0].length >= 3) s = parts[0];
    // 【銀だこ福袋2027】のような括弧商品名が具体的ならそれを採用
    var bm = s.match(/【([^】]{4,30})】/);
    if (bm && /福袋|HAPPY\s*BAG|ハッピーバッグ|初売り|ラッキーバッグ/i.test(bm[1])) {
      s = bm[1];
    } else if (parts.length > 1 && /^【?\s*20\d\d\s*福袋\s*】?$/.test(s) && parts[1]) {
      s = s + ' ' + parts[1].split(/\s*[-–—]\s*/)[0];
    }
    // 「ケンタ福袋2027 2027年1月1日より店頭販売」→ 福袋名の後ろの説明文を落とす
    var km = s.match(/^(.{0,24}?(?:福袋|HAPPY\s*BAG|ハッピーバッグ|ラッキーバッグ|初売り)\s?20\d\d)(?:\s|、|,|　|$)/i);
    if (km && km[1].length >= 4) s = km[1];
    // 末尾の価格表記（例：「5,500円（税込）」）は福袋名から外す
    var pm = s.match(/^(.{4,}?)\s*[（(]?[0-9][0-9,]*\s*円/);
    if (pm && pm[1].trim().length >= 4) s = pm[1].trim();
    s = s.replace(/^[\s\-–—:：、]+|[\s\-–—:：、]+$/g, '');
    return s.slice(0, 60);
  }

  /* ------------------------------------------------------------
   * 本文テキストからの抽出
   * ------------------------------------------------------------ */

  // 価格の除外（金額の直後）
  var AFTER_NOT_PRICE = /^\s*(?:相当|分|以上|以下|未満|まで|迄|以内|引き|引|OFF|オフ|割引|値引|還元|ポイント|プレゼント|%|パーセント|台|個|枚|本|袋|点|名|日|ヶ月|か月|回|枚数|円)/i;
  // 価格の除外（金額の直前）
  var BEFORE_NOT_PRICE = /(?:送料|送料金|配送料|送料無料|手数料|値引き|値引|割引|ポイント|キャッシュバック|最大|総額|合計|定価|相当|分の|税抜|本体価格|返金|還元)\s*(?:は|が|を|って)?\s*[：:]?\s*$/;
  // 「A円(税込B円)」形式
  var TAX_INCLUDED_AFTER = /^\s*\(?\s*税込\s*[：:]?\s*([0-9][0-9,]*)\s*円/;

  function scanPriceCandidates(text) {
    var half = toHalf(text);
    var re = /(?:¥|￥)\s*([0-9][0-9,]{2,}(?:\.[0-9]+)?)|([0-9][0-9,]{2,})\s*円/g;
    var out = [];
    var m;
    while ((m = re.exec(half))) {
      var idx = m.index, end = idx + m[0].length;
      var val = toInt(m[1] || m[2]);
      if (!val || val < 100) continue;
      var before = half.slice(Math.max(0, idx - 36), idx);
      var after = half.slice(end, end + 24);
      var lineStart = half.lastIndexOf('\n', idx - 1) + 1;
      var lineEnd = half.indexOf('\n', end); if (lineEnd < 0) lineEnd = half.length;
      var line = half.slice(lineStart, lineEnd);
      var prevStart = half.lastIndexOf('\n', lineStart - 2) + 1;
      var prevLine = lineStart > 0 ? half.slice(prevStart, lineStart - 1) : '';
      var nextEnd = half.indexOf('\n', lineEnd + 1); if (nextEnd < 0) nextEnd = half.length;
      var nextLine = lineEnd < half.length - 1 ? half.slice(lineEnd + 1, nextEnd) : '';
      var beforeT = before.trim();
      var afterT = after;

      var skipped = false;
      var taxNote = false;
      var tm = afterT.match(TAX_INCLUDED_AFTER);
      if (tm) {
        var tv = toInt(tm[1]);
        if (tv && tv >= 100) { val = tv; taxNote = true; }
        var restAfterTax = afterT.slice(tm[0].length + (afterT.match(/^\s*\(?\s*税込\s*\)?/) ? afterT.match(/^\s*\(?\s*税込\s*\)?/)[0].length : 0));
        if (AFTER_NOT_PRICE.test(restAfterTax)) skipped = true;
      } else if (AFTER_NOT_PRICE.test(afterT)) {
        skipped = true;
      } else if (/^[（(][^）)]{0,14}[）)]\s*(?:まで|迄|以下|以上|引き|引|以内|OFF|オフ)/.test(afterT)) {
        skipped = true;
      } else if (AFTER_NOT_PRICE.test(afterT.replace(/^\s*\(?\s*税込\s*\)?/, ''))) {
        skipped = true;
      }
      if (!skipped) {
        if (/税抜/.test(afterT.slice(0, 6))) skipped = true;
        if (BEFORE_NOT_PRICE.test(beforeT)) skipped = true;
        // 送料 550円 / 送料：550円
        if (/(?:送料|配送料|送料金)\s*(?:は|が|を|って)?\s*[：:]?\s*$/.test(beforeT)) skipped = true;
        // 円の直前に別の金額（例: 5,280円相当の商品券付きが3,900円）はOKのまま
      }
      if (skipped) continue;

      var score = 0;
      if (/(?:販売価格|販売金額|販売額|価格|セット価格|お値段|料金|税込価格)\s*(?:は|が)?\s*[：:]?\s*$/.test(beforeT)) score += 6;
      else if (/(?:販売価格|価格|お値段|料金)/.test(beforeT.slice(-16))) score += 3;
      // 見出し行の直後に金額だけがあるケース（販売価格\n4,400円…）
      if (/(?:販売価格|価格|お値段|販売金額|料金)\s*[：:]?\s*$/.test(prevLine.trim())) score += 5;
      if (taxNote || /税込/.test(afterT.slice(0, 8)) || /税込/.test(beforeT.slice(-8))) score += 3;
      if (/福袋|HAPPY\s*BAG|ハッピーバッグ|初売り|ラッキーバッグ|セット/i.test(line)) score += 3;
      if (/福袋|HAPPY\s*BAG|ハッピーバッグ|初売り/i.test(prevLine) || /福袋|HAPPY\s*BAG|ハッピーバッグ/i.test(nextLine)) score += 1;
      if (/(?:各|全\d+種|\d+種類|\d+タイプ|種類)/.test(line)) score += 1;
      if (/[（(]\s*税込\s*[）)]/.test(afterT.slice(0, 8))) score += 2;
      if (/(?:とおトク|お得|おトク)/.test(afterT.slice(0, 12))) score += 2;
      // 金額の直前が商品券・クーポン等の「額面」っぽいときは下げる
      if (/(?:商品券|お食事券|お買物券|お買い物券|クーポン券?|割引券|利用券|ギフト券|チケット|引換券|引換カード)\s*(?:が|は|の|付き|付)?\s*$/.test(beforeT.slice(-14))) score -= 5;
      if (/(?:約|最大|総額|合計|定価|相当)/.test(beforeT.slice(-6))) score -= 4;

      out.push({ value: val, score: score, index: idx, taxNote: taxNote, line: line.slice(0, 80) });
    }
    return out;
  }

  function extractPrice(halfText, jsonldProducts, warns) {
    var cands = scanPriceCandidates(halfText);
    // JSON-LD の Product/Offer 価格
    for (var j = 0; j < (jsonldProducts || []).length; j++) {
      var pr = jsonldProducts[j];
      var pv = pr.price != null ? pr.price : pr.lowPrice;
      if (pv && pv >= 100) {
        cands.push({ value: pv, score: 12, index: -1, jsonld: true, line: 'JSON-LD' });
      }
      if (pr.highPrice && pr.lowPrice && pr.highPrice !== pr.lowPrice) {
        cands.push({ value: pr.highPrice, score: 10, index: -1, jsonld: true, line: 'JSON-LD highPrice' });
      }
    }
    cands = cands.filter(function (c) { return c.score >= 2; });
    if (!cands.length) return { price: null, candidates: [], chosenIndex: -1 };
    cands.sort(function (a, b) { return (b.score - a.score) || (a.index - b.index); });
    var best = cands[0].value;
    var bestScore = cands[0].score;
    var near = cands.filter(function (c) { return c.score >= Math.max(2, bestScore - 2); });
    var values = uniq(near.map(function (c) { return c.value; }));
    values.sort(function (a, b) { return a - b; });
    if (values.length > 1) {
      warns.push('価格の候補が複数見つかりました（' + values.map(function (v) { return fmtYen(v); }).join(' / ') + '）。電卓には ' + fmtYen(best) + ' を入れています。違う場合は変更してください。');
    }
    return { price: best, candidates: values, chosenIndex: cands[0].index };
  }

  function extractShipping(halfText) {
    if (/(?:送料|配送料|送料金)\s*(?:は|が|を|も)?\s*(?:無料|0円|ゼロ円|かかりません|不要|なし)|送料無料|送料込み|送料込\b|送料サービス|全国送料無料/.test(halfText)) {
      return 0;
    }
    var m = halfText.match(/(?:送料|配送料|送料金)\s*(?:は|が|を|って)?\s*[：:]?\s*(?:¥\s*)?([0-9][0-9,]*)\s*円/);
    if (m) {
      var v = toInt(m[1]);
      if (v != null && v >= 0) return v;
    }
    return null;
  }

  var VOUCHER_WORDS = '(?:商品券|お食事券|お買物券|お買い物券|クーポン券?|割引券|利用券|ギフト券|ギフトカード|ポイント券|ドリンクチケット|デジタルチケット|チケット)';

  function extractVoucher(halfText, warns) {
    var best = null;
    var re1 = new RegExp('([0-9][0-9,]*)\\s*円\\s*(?:\\(税込\\)|税込)?\\s*(?:分相当|相当分|分|相当)?\\s*(?:の|分の)?\\s*[「『]?(' + VOUCHER_WORDS + ')', 'g');
    var m;
    while ((m = re1.exec(halfText))) {
      var idx = m.index, end = idx + m[0].length;
      var before = halfText.slice(Math.max(0, idx - 20), idx);
      var after = halfText.slice(end, end + 6);
      var v = toInt(m[1]);
      if (!v || v < 100) continue;
      if (/引き|引\b|まで|以上|以下|値引|割引|還元|プレゼント/.test(after)) continue;
      if (/(?:最大|定価|総額|販売価格|価格)\s*[：:]?\s*$/.test(before)) continue;
      // 「1枚100円引きクーポン」は上で除外済み。「2,000円までのコーヒー豆チケット」はまで で除外
      var label = m[2];
      // 直前の「N枚合計」を拾う
      var qm = before.match(/([0-9]{1,2})\s*枚\s*(?:合計|分)?\s*(?:税込|\(税込\))?\s*$/);
      var qty = qm ? toInt(qm[1]) : null;
      var cand = { amount: v, label: label, qty: qty, index: idx };
      if (!best || cand.amount > best.amount) {
        cand.all = best ? [best].concat([cand]) : [cand];
        best = cand;
      }
    }
    // 逆パターン：商品券 … 3,000円分
    var re2 = new RegExp('(商品券|お食事券|お買物券|お買い物券|クーポン券?|ギフト券)[^。\\n]{0,14}?([0-9][0-9,]*)\\s*円\\s*(?:分|相当)', 'g');
    while ((m = re2.exec(halfText))) {
      var v2 = toInt(m[2]);
      if (!v2 || v2 < 100) continue;
      if (!best || v2 > best.amount) best = { amount: v2, label: m[1], qty: null, index: m.index };
    }
    if (!best) return { voucher: null, label: '', qty: null };
    return { voucher: best.amount, label: best.label, qty: best.qty };
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function findDatesIn(s) {
    var out = [];
    var re = /(\d{4})\s*[年\/.\-]\s*(\d{1,2})\s*[月\/.\-]\s*(\d{1,2})\s*日?|(\d{1,2})\s*月\s*(\d{1,2})\s*日/g;
    var m;
    while ((m = re.exec(s))) {
      if (m[1]) {
        out.push({ text: m[1] + '/' + pad2(parseInt(m[2], 10)) + '/' + pad2(parseInt(m[3], 10)), index: m.index });
      } else {
        out.push({ text: pad2(parseInt(m[4], 10)) + '/' + pad2(parseInt(m[5], 10)), index: m.index });
      }
    }
    return out;
  }

  function extractDeadline(halfText) {
    var lines = halfText.split('\n');
    var passes = [
      /(有効期限|有効期間|使用期限|引換期限|引き換え期限|ご利用期限|利用期限|使えるの?は|有効日)/,
      /(期限)/
    ];
    for (var pi = 0; pi < passes.length; pi++) {
      var keywords = passes[pi];
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (!keywords.test(line)) continue;
        var ds = findDatesIn(line);
        if (ds.length) return { date: ds[ds.length - 1].text, raw: line.slice(0, 80) };
        // 見出し行の次に日付だけがある場合（期間なら終了日を採用）
        if (i + 1 < lines.length) {
          var ds2 = findDatesIn(lines[i + 1]);
          if (ds2.length) return { date: ds2[ds2.length - 1].text, raw: (line + ' ' + lines[i + 1]).slice(0, 80) };
        }
      }
    }
    // 有効期限という語がなくても「〜2027年6月30日」形式の最終日
    var m = halfText.match(/(?:~|から)\s*(\d{4}\s*[年\/.\-]\s*\d{1,2}\s*[月\/.\-]\s*\d{1,2}\s*日?)/);
    if (m) {
      var d = findDatesIn(m[1]);
      if (d.length) return { date: d[0].text, raw: m[0].slice(0, 80) };
    }
    return null;
  }

  function extractSaleDate(halfText) {
    var lines = halfText.split('\n');
    var keywords = /(販売開始|発売日|販売日|販売期間|発売開始|発売|受付開始|予約開始|予約受付|お渡し期間|お届け|配送期間|販売スケジュール)/;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!keywords.test(line)) continue;
      var ds = findDatesIn(line);
      if (ds.length) {
        return { date: ds[0].text + (ds.length > 1 ? '〜' + ds[ds.length - 1].text : ''), raw: line.slice(0, 80) };
      }
    }
    return null;
  }

  /* ------------------------------------------------------------
   * 中身アイテムの抽出
   * ------------------------------------------------------------ */
  var ITEM_KEYWORDS = /(券|チケット|カード|クーポン|引換|引き換え|グッズ|セット|バッグ|ポーチ|トート|マグ|カップ|ボトル|タンブラー|チャーム|テディ|ぬいぐるみ|コーヒー|ドーナツ|たこ焼|たこめし|茶|ティー|ビーンズ|チョコ|アソート|カレンダー|スケジュール|シール|ステッカー|タオル|エコバッグ|福袋|限定|オリジナル|セット|箱|パック|袋|瓶|ボックス|ケース|ストラップ|キーホルダー|ミニ|巾着|エプロン|食器|箸|スプーン|フォーク|トレー|ポスター|クリアファイル|ノート|ペン|メモ|マスク|ハンドクリーム|コスメ|ポーチ|財布|靴下|手袋|マフラー|帽子|Tシャツ|シャツ|タオル|入浴剤|アロマ|キャンドル|お茶|お菓子|スイーツ|食品|詰め合わせ|詰合せ)/;

  var ITEM_SKIP = /^(?:※|＊|\*|注|備考|お知らせ|ニュース|メニュー|ホーム|HOME|ログイン|店舗検索|店舗を探す|お問い合わせ|会社概要|採用情報|プライバシー|利用規約|サイトマップ|フォロー|シェア|ツイート|LINE|X|Instagram|Facebook|YouTube|TikTok|トップ|TOP|戻る|次へ|送信|確認|必須|任意|カート|購入|予約|詳細|一覧|検索|FAQ|Q\.|A\.|お支払い|送料|販売価格|価格|販売店舗|販売期間|販売開始|発売日|販売日|お渡し期間|受付期間|予約期間|有効期限|期限|住所|電話|営業時間|定休日|Copyright|©|All Rights)/i;

  function looksLikeItemWord(s) {
    if (!s) return false;
    if (ITEM_SKIP.test(s)) return false;
    if (s.length < 2 || s.length > 70) return false;
    return ITEM_KEYWORDS.test(s) || /[¥円]/.test(s) ? true : (s.length >= 4 && /(入り|付き|セット|個|枚|本|点|種)/.test(s) && !/[。、]/.test(s.slice(0, 30)) && s.length <= 40);
  }

  function cleanItemName(name) {
    var s = normSpace(name || '');
    s = s.replace(/[「」『』"”]/g, '').trim();
    s = s.replace(/\s*※\s*\d+(?:\s*[・,、]\s*\d+)*/g, '');
    s = s.replace(/\s*[=＝]\s*.*$/, '');
    s = s.replace(/\s*[（(]\s*[）)]\s*$/, '');
    s = s.replace(/\s*[:：]\s*$/, '');
    return s.trim().slice(0, 60);
  }

  function splitChunks(s) {
    var out = [];
    var t = normSpace(s);
    // 「」で囲われた列挙を優先
    var quoted = [];
    var qre = /[「『]([^「」『』]{2,44})[」』]/g, m;
    while ((m = qre.exec(t))) quoted.push(m[1]);
    if (quoted.length >= 2) return quoted;
    if (quoted.length === 1 && t.replace(/[^「」『』]/g, '').length === 2 && t.length < 70) {
      // 1個だけ囲われている場合も、その中身が主体なら採用
      return quoted;
    }
    // 、 ／ ＋ + で区切る（() 内では区切らない）
    var cur = '', depth = 0;
    for (var i = 0; i < t.length; i++) {
      var ch = t[i];
      if (ch === '(' || ch === '（' || ch === '「' || ch === '『') depth++;
      else if (ch === ')' || ch === '）' || ch === '」' || ch === '』') depth = Math.max(0, depth - 1);
      var isSep = false;
      if (depth === 0) {
        if (ch === '、' || ch === '／' || ch === '＋' || ch === '+') isSep = true;
        else if (ch === '/' && t[i - 1] === ' ' && t[i + 1] === ' ') isSep = true;
        else if (ch === '・' && cur.trim().length >= 3 && t.slice(i + 1).trim().length >= 3) isSep = true;
      }
      if (isSep) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  }

  function parseItemChunk(chunk) {
    var raw = normSpace(chunk).replace(/^[\s・●○◎•◦▸▶►◆■□★☆\-–—*]+/, '').trim();
    if (!raw) return null;
    if (/^(?:内容|セット内容|福袋内容|中身|内訳|価格|販売価格|送料|有効期限|期限|販売|発売|予約|お渡し|受付|販売店舗|全国の)/.test(raw)) return null;
    if (ITEM_SKIP.test(raw)) return null;
    if (raw.length < 2) return null;
    var half = toHalf(raw);
    if (!looksLikeItemWord(half)) return null;

    var name = cleanItemName(half);
    if (!name) return null;

    // 1枚あたり / 1個あたりの単価
    var unitLabel = null, unitPrice = null, qty = null, price = null, qtyRaw = null;
    var um = half.match(/1\s*(枚|個|杯|本|舟|袋|点|玉|こ|箱|パック)\s*(?:あたり|につき|当り)?\s*(?:税込|税抜)?\s*[：:]?\s*([0-9][0-9,]*)\s*円\s*(?:以下|まで|迄|以内|上限)?/);
    if (um) {
      var uv = toInt(um[2]);
      if (uv && !/(?:引き|引|OFF|オフ|割引|値引)/.test(half.slice(half.indexOf(um[0]) + um[0].length, half.indexOf(um[0]) + um[0].length + 4))) {
        unitPrice = uv;
        unitLabel = um[1] === '個' ? '個' : (um[1] === '杯' ? '杯' : (um[1] === '本' ? '本' : (um[1] === '点' ? '点' : '枚')));
      }
    }
    // 見出し「1枚700円」形式（「1枚」のあとに円が来る）は上で拾えない場合があるため別途
    if (!unitPrice) {
      var um2 = half.match(/1\s*(枚|個|杯|本|舟|袋|点)\s*[（(]?\s*(?:税込)?\s*([0-9][0-9,]*)\s*円/);
      if (um2 && !/(?:引き|引|OFF|オフ|割引|値引)/.test(half.slice(half.indexOf(um2[0]) + um2[0].length, half.indexOf(um2[0]) + um2[0].length + 4))) {
        unitPrice = toInt(um2[2]);
        unitLabel = um2[1] === '個' ? '個' : (um2[1] === '杯' ? '杯' : '枚');
      }
    }
    // 数量（枚数・個数）— 「8個入り」「1舟引換」のように数量ではないものは飛ばし、最後の数量を採用
    var qre = /([0-9]{1,3})\s*(枚|個|杯|本|舟|袋|点|玉|箱|パック)/g, qmm;
    var qTokens = [];
    while ((qmm = qre.exec(half))) {
      var qtail = half.slice(qmm.index + qmm[0].length, qmm.index + qmm[0].length + 10);
      if (/^\s*分/.test(qtail)) qTokens.push({ n: toInt(qmm[1]), u: qmm[2] });
      else if (/^\s*(?:入り|入|セット|引き|引|円|以下|まで|以上|相当|当たり|あたり)/.test(qtail)) continue;
      else if (/^\s*(?:税込|税抜)?\s*[0-9][0-9,]*\s*円/.test(qtail)) continue;
      else if (/^\s*引換/.test(qtail)) continue;
      else if (toInt(qmm[1]) >= 1 && toInt(qmm[1]) <= 100) qTokens.push({ n: toInt(qmm[1]), u: qmm[2] });
    }
    if (qTokens.length) {
      var qtLast = qTokens[qTokens.length - 1];
      qty = qtLast.n; qtyRaw = qtLast.u;
    }
    if (!qty) {
      var qm2 = half.match(/[×xX]\s*([0-9]{1,3})\s*(枚|個|杯|本|袋|点)?/);
      if (qm2) { qty = toInt(qm2[1]); qtyRaw = qm2[2] || '枚'; }
    }

    // 額面・相当額（例：4,400円相当 / 3,000円分）
    var am = half.match(/([0-9][0-9,]*)\s*円\s*(?:相当|分)(?:\(税込\)|税込)?|\=\s*([0-9][0-9,]*)\s*円\s*(?:相当|分)?/);
    if (am) {
      var av = toInt(am[1] || am[2]);
      if (av && av >= 100) price = av;
    }
    // 「3,000円のクーポン」など、券の額面が直接書かれている場合
    if (price == null) {
      var vm = half.match(/([0-9][0-9,]*)\s*円\s*(?:\(税込\)|税込)?\s*の?\s*(?:商品券|お食事券|お買物券|お買い物券|クーポン券?|ギフト券|ギフトカード|デジタルチケット|ドリンクチケット|チケット)/);
      if (vm) {
        var vv = toInt(vm[1]);
        var tail = half.slice(half.indexOf(vm[0]) + vm[0].length, half.indexOf(vm[0]) + vm[0].length + 4);
        if (vv && vv >= 100 && !/^(引き|引|まで|以上|以下|値引|割引)/.test(tail)) price = vv;
      }
    }
    // 単価 × 数量
    if (unitPrice && qty) {
      price = qty * unitPrice;
    } else if (unitPrice && !qty) {
      qty = 1;
      price = unitPrice;
    } else if (!unitPrice && qty && price != null) {
      // 額面が分かっていれば単価を割り出す（割り切れる場合のみ）
      if (price % qty === 0) { unitPrice = price / qty; }
    }
    if (unitPrice && qty && qty > 0) {
      if (unitLabel && qtyRaw && qtyRaw !== unitLabel && '枚個杯本舟袋点玉箱'.indexOf(qtyRaw) >= 0) unitLabel = qtyRaw;
      if (!unitLabel) unitLabel = '枚';
    } else {
      unitPrice = null; unitLabel = null; qty = null;
    }

    var isVoucher = /(商品券|お食事券|お買物券|お買い物券|クーポン|チケット|引換券|引き換え券|引換カード|お食事券|利用券|ギフト券|ドリンク券)/.test(name);
    var note = '';
    var dm = half.match(/(?:^|[^0-9])([0-9]{1,4})\s*円\s*(?:引き|引)/);
    if (dm && isVoucher) {
      note = '1回' + dm[1] + '円引きの割引券（額面ではないので価格は要確認）';
      if (price != null && price === toInt(dm[1])) price = null;
      if (unitPrice === toInt(dm[1])) { unitPrice = null; qty = null; price = null; }
    }
    return {
      name: name,
      price: price,
      qty: qty,
      unitPrice: unitPrice,
      unitLabel: unitLabel,
      voucher: isVoucher,
      note: note,
      confirm: price == null || !isVoucher
    };
  }

  function extractItems(halfText, warns) {
    var lines = halfText.split('\n').map(function (l) { return normSpace(l); }).filter(function (l) { return l.length > 0; });
    var rawChunks = [];
    var inContentBlock = false;
    var contentHeader = /^(?:内容|セット内容|福袋内容|商品内容|中身|内訳|セット内容は|内容は|内容：|内容:)\s*[：:]?\s*(.*)$/;

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var hm = line.match(contentHeader);
      if (hm) {
        var rest = (hm[1] || '').trim();
        inContentBlock = true;
        if (rest) {
          var pieces = splitChunks(rest);
          if (pieces.length >= 2) {
            for (var p = 0; p < pieces.length; p++) rawChunks.push({ txt: pieces[p], src: 'content' });
            inContentBlock = false;
          } else {
            rawChunks.push({ txt: rest, src: 'content' });
          }
        }
        continue;
      }
      if (inContentBlock) {
        if (/^(?:※|価格|販売|発売|有効期限|期限|送料|お渡し|予約|受付|販売店舗|注意|【|■|◆|●\s*[^・])/.test(line) || /円\s*\(税込\)/.test(line) && /福袋/.test(line)) {
          inContentBlock = false;
        } else if (/^[・●○◎•◦▸▶►◆■□★☆]/.test(line)) {
          var cb = line.replace(/^[・●○◎•◦▸▶►◆■□★☆]\s*/, '');
          var cchunks = splitChunks(cb);
          if (!isNoteLine(cb)) {
            for (var cc = 0; cc < cchunks.length; cc++) rawChunks.push({ txt: cchunks[cc], src: 'content' });
          }
          continue;
        } else if (line.length <= 50 && looksLikeItemWord(toHalf(line))) {
          rawChunks.push({ txt: line, src: 'content-line' });
          continue;
        } else {
          inContentBlock = false;
        }
      }
      var isBullet = /^[・●○◎•◦▸▶►◆■□★☆]/.test(line) || /^[0-9]{1,2}[)．.)]\s*[^0-9]/.test(line) || /^\([0-9]{1,2}\)/.test(line);
      if (isBullet) {
        // 「１）「ぜったいお得な!! 福袋」 1,200円（税込）」のような商品行は除く
        if (/福袋/.test(line) && /[0-9][0-9,]*\s*円\s*[（(]税込/.test(line)) continue;
        if (/^[0-9]{1,2}[)．.)]/.test(line) && !ITEM_KEYWORDS.test(line) && !/[0-9][0-9,]*\s*円/.test(line)) continue;
        var body = line.replace(/^[・●○◎•◦▸▶►◆■□★☆]\s*/, '');
        var chunks = splitChunks(body);
        if (!isNoteLine(body)) {
          for (var c = 0; c < chunks.length; c++) rawChunks.push({ txt: chunks[c], src: 'bullet' });
        }
        continue;
      }
      // 「＋」で区切られた列挙行（例：ドリンクチケット7枚＋コーヒー豆チケット1枚＋限定グッズ3点）
      if (/[＋+]/.test(line) && line.length <= 120) {
        var parts = line.split(/[＋+]/);
        var kw = 0;
        for (var q = 0; q < parts.length; q++) if (ITEM_KEYWORDS.test(parts[q])) kw++;
        if (parts.length >= 2 && kw >= Math.min(2, parts.length) && !isNoteLine(line)) {
          for (var r = 0; r < parts.length; r++) rawChunks.push({ txt: parts[r], src: 'plus' });
          continue;
        }
      }
    }

    // 箇条書き・内容ヘッダが無いページ向け：商品名らしい短い行だけを候補に（ナビや説明文は拾わない）
    var hasStructured = rawChunks.length > 0;
    if (!hasStructured) {
      var strongItem = /(チケット|引換カード|引換券|クーポン券?|商品券|お食事券|グッズ|トートバッグ|ポーチ|マグカップ|マグ|タンブラー|ステンレスボトル|ボトル|コーヒー豆|ドーナツ|たこ焼|テディ|チャーム|スケジュールン|カレンダー|巾着|アソート|チョコレート|シール|ビーンズ|スプーン|キャニスター|カード|バッグ|福袋限定|引換カード|クーポン)/;
      for (var li = 0; li < lines.length; li++) {
        var l = lines[li];
        if (l.length < 5 || l.length > 40) continue;
        if (/[。、！？!?]/.test(l)) continue;
        if (/^[・●○◎•◦▸▶►◆■□★☆]/.test(l)) continue;
        var h = toHalf(l);
        if (/(?:福袋|HAPPY\s*BAG)[^、。]{0,10}[0-9][0-9,]*\s*円/.test(h)) continue;
        if (/[0-9][0-9,]*\s*円/.test(h) && !/(相当|分)/.test(h)) continue;
        if (/(販売価格|価格|送料|有効期限|期限|販売店舗|販売期間|受付|予約|お問い合わせ|お支払い|注意)/.test(h)) continue;
        if (!strongItem.test(h)) continue;
        if (isJunkItemName(h)) continue;
        rawChunks.push({ txt: l, src: 'line' });
        if (rawChunks.length >= 12) break;
      }
    }

    var items = [];
    var seen = {};
    var contentChunks = rawChunks.filter(function (rc) { return rc.src === 'content' || rc.src === 'content-line'; });
    var useChunks = contentChunks.length ? contentChunks : rawChunks;
    for (var x = 0; x < useChunks.length && items.length < 20; x++) {
      var it = parseItemChunk(useChunks[x].txt);
      if (!it) continue;
      if (isJunkItemName(it.name)) continue;
      var key = it.name.replace(/\s+/g, '').toLowerCase();
      if (seen[key]) continue;
      seen[key] = true;
      items.push(it);
    }
    return items;
  }

  function isNoteLine(s) {
    return /(ございます|ください|ません|ます|です|対象外|注意|除く|場合|際は|に限り|できません|含まれます|除きます|お支払い|支払い方法|購入可能|値引き|お値引き|ポイント|ご利用いただけ|注意点|とは|について|一部店舗)/.test(s);
  }

  function isJunkItemName(n) {
    if (!n) return true;
    if (n.length < 2 || n.length > 48) return true;
    if (/[。！？!?]/.test(n)) return true;
    if (/福袋[^0-9]{0,6}[0-9][0-9,]*\s*円/.test(n)) return true;
    if (/(お支払い|支払い方法|購入可能|お値引き|値引き|注意点|一部店舗|対象外)/.test(n)) return true;
    if (/(?:は|が|を|に|で|と|も|の|や|へ|より|から|まで|場合|とき|際|について|に対して|により|ため|こと|もの|ください|ます|です|ました|ません|する|した|して|なる|あり|なし|および|など|につき|につきまして|当たり|あたり|ごと)$/.test(n)) return true;
    if (/(について|に対して|によると|できます|ください|ましょう|いただけ|されています|されている|となって|があります|ができ|とは|どんな|どのよう|教えて|ですか|ますか|しました|ません|ました|ください|に際し)/.test(n)) return true;
    if (/(?:サイドオーダー|個人情報|プライバシー|採用情報|会社概要|お問い合わせ|サイトマップ|利用規約|会員登録|ログイン|カート|ランキング|口コミ|レビュー|特集|一覧を見る|もっと見る|詳しく見る|予約する|購入する|注文する|応募する|エントリー|シェア|フォロー|配信中|配信|お知らせ|ニュース|メニュー)/.test(n)) return true;
    if (/^(?:ご|お)/.test(n) && /(?:注意|確認|案内|利用|購入|予約|支払|問合|連絡|了承|選択|注文|手続|登録|提示|持参|来店|来場|受取|受け取り|値引き|会計|食事)/.test(n)) return true;
    return false;
  }

  /* ------------------------------------------------------------
   * テキスト全体からの抽出（コピペ用・URL用の共通ルール）
   * ------------------------------------------------------------ */
  function fmtYen(n) { return Number(n).toLocaleString('ja-JP') + '円'; }

  function extractFromText(text, opts) {
    opts = opts || {};
    var warns = [];
    var raw = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    var halfText = toHalf(raw);

    var title = '';
    if (opts.title) title = cleanTitle(opts.title);
    if (!title) {
      var firstLines = raw.split('\n').map(function (l) { return normSpace(l); }).filter(Boolean);
      for (var i = 0; i < Math.min(firstLines.length, 3); i++) {
        var l = firstLines[i];
        if (l.length >= 4 && l.length <= 60 && /福袋|HAPPY\s*BAG|ハッピーバッグ|ラッキーバッグ|初売り/i.test(l) && !/[。]$/.test(l)) {
          title = cleanTitle(l); break;
        }
      }
    }
    if (title && opts.siteName && title.length <= 10 && /福袋|HAPPY\s*BAG/i.test(title)) {
      title = (title + ' ' + opts.siteName).slice(0, 50);
    }

    var pr = extractPrice(halfText, opts.products || [], warns);
    var shipping = extractShipping(halfText);
    var vv = extractVoucher(halfText, warns);
    var dl = extractDeadline(halfText);
    var sd = extractSaleDate(halfText);
    // 複数種類の福袋があるページでは、選んだ価格の近く（その商品の「内容」行）だけから中身を拾う
    var itemText = halfText;
    if (pr.candidates.length > 1 && pr.chosenIndex >= 0) {
      var allLines = halfText.split('\n');
      var startLine = halfText.slice(0, pr.chosenIndex).split('\n').length - 1;
      var endLine = allLines.length;
      for (var ln = startLine + 1; ln < allLines.length && ln <= startLine + 10; ln++) {
        var otherHit = false;
        for (var ci = 0; ci < pr.candidates.length; ci++) {
          var valStr = String(pr.candidates[ci]).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
          if (new RegExp(valStr + '\\s*円').test(allLines[ln])) { otherHit = true; break; }
        }
        if (otherHit) { endLine = ln; break; }
      }
      itemText = allLines.slice(Math.max(0, startLine - 1), endLine).join('\n');
    }
    var items = extractItems(itemText, warns);

    // 期限は券系アイテムの note に入れる（プリセットと同じ書き方）
    var dlText = dl ? dl.date : '';
    for (var k = 0; k < items.length; k++) {
      if (items[k].voucher && dlText && !items[k].note) items[k].note = '有効期限 ' + dlText + '（自動抽出・要確認）';
    }

    // 商品券・クーポン額面が見つかったのに中身アイテムに無い場合は追加する
    if (vv.voucher && vv.voucher >= 100) {
      var hasVoucherItem = items.some(function (it) { return it.price === vv.voucher || (it.voucher && it.price != null && Math.abs(it.price - vv.voucher) < 1); });
      if (!hasVoucherItem) {
        var vname = (vv.label || '商品券・クーポン') + ' ' + fmtYen(vv.voucher) + '分';
        var vItem = { name: vname, price: vv.voucher, qty: null, unitPrice: null, unitLabel: null, voucher: true, note: dlText ? ('有効期限 ' + dlText + '（自動抽出・要確認）') : '', confirm: true };
        if (vv.qty && vv.qty > 1 && vv.voucher % vv.qty === 0) {
          vItem.qty = vv.qty; vItem.unitPrice = vv.voucher / vv.qty; vItem.unitLabel = '枚';
        }
        items.unshift(vItem);
      }
    }

    if (!pr.price && items.length === 0) {
      warns.push('価格と中身アイテムを自動で読み取れませんでした。');
    }
    if (pr.candidates && pr.candidates.length === 1 && !pr.price) warns.push('価格を読み取れませんでした。手入力で入れてください。');
    if (dl == null) warns.push('有効期限は読み取れませんでした（必要な場合は確認してください）。');

    var usable = !!(pr.price || items.length || vv.voucher);
    return {
      ok: usable,
      source: opts.source || 'text',
      url: opts.url || '',
      title: title || '',
      price: pr.price,
      priceCandidates: pr.candidates || [],
      shipping: shipping,
      voucher: vv.voucher,
      voucherLabel: vv.label || '',
      deadline: dl ? dl.date : '',
      deadlineRaw: dl ? dl.raw : '',
      saleDate: sd ? sd.date : '',
      items: items,
      warnings: warns,
      textLength: raw.length
    };
  }

  function extractFromHtml(html, finalUrl) {
    var info = parseHtmlInfo(html, finalUrl);
    var lines = [];
    if (info.ogTitle) lines.push(info.ogTitle);
    if (info.ogDescription) lines.push(info.ogDescription);
    if (info.description && info.description !== info.ogDescription) lines.push(info.description);
    if (info.text) lines.push(info.text);
    // JSON-LD の商品名・価格も本文の先頭付近に足す（タイトル補助）
    var jtitle = '';
    var products = info.products || [];
    for (var i = 0; i < products.length; i++) {
      if (products[i].name && products[i].name.length >= 3) { jtitle = products[i].name; break; }
    }
    var titleHint = info.ogTitle || jtitle || info.pageTitle || '';
    var res = extractFromText(lines.join('\n'), {
      title: titleHint,
      siteName: info.siteName,
      products: products,
      source: 'url',
      url: finalUrl || info.url || ''
    });
    // JSON-LDの商品名が具体的で og:title が長すぎる場合は商品名を優先
    if (jtitle && (!res.title || res.title.length > 40)) {
      var ct = cleanTitle(jtitle);
      if (ct) res.title = ct;
    }
    res.pageTitle = info.pageTitle || '';
    res.ogTitle = info.ogTitle || '';
    res.ogDescription = info.ogDescription || '';
    res.siteName = info.siteName || '';
    res.textLength = (info.text || '').length;
    res.usable = res.ok;
    if ((info.text || '').replace(/\s+/g, '').length < 60 && !res.price && !res.items.length) {
      res.warnings = res.warnings || [];
      res.warnings.unshift('ページの本文がほとんど取得できませんでした（JavaScriptで描画されるページや、画像だけのページの可能性があります）。');
    }
    return res;
  }

  return {
    version: '1.0.0',
    toHalf: toHalf,
    htmlToText: htmlToText,
    parseHtmlInfo: parseHtmlInfo,
    cleanTitle: cleanTitle,
    extractFromText: extractFromText,
    extractFromHtml: extractFromHtml
  };
});
