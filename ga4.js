/* ============================================================
   ねだん部 GA4 計測（測定ID: G-2DP0BBMZDP）
   ・ページビュー（年齢層・性別はプロパティ側のGoogleシグナルで取得）
   ・affiliate_click … Amazon / A8 のPRリンクが押されたとき
   ・tool_engagement … 主要な操作（店舗詳細・ガチャ・検索・書き出し等）
   送り先はGA4だけ。D1やAPIへの書き込みは増やさない。
   読み込み失敗・計測失敗はページの動作に影響させない。
   使い方: <script src="../ga4.js" data-tool="aikatsu-kaitori"></script>
   ============================================================ */
(function () {
  'use strict';
  var ID = 'G-2DP0BBMZDP';
  var me = document.currentScript;
  var TOOL = (me && me.getAttribute('data-tool')) || 'unknown';

  window.dataLayer = window.dataLayer || [];
  var gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.gtag = gtag;
  gtag('js', new Date());

  /* GTM（GTM-KK72CB5R）が同じGA4へページビューを送っているページでは二重計上を避ける
     （該当ページは data-pv="off" を付ける。GTMのタグが後ろにある場合も拾えるように両方見る） */
  var pvOff = (me && me.getAttribute('data-pv') === 'off') ||
    !!document.querySelector('script[src*="googletagmanager.com/gtm.js"]');
  try { gtag('config', ID, pvOff ? { send_page_view: false } : {}); } catch (e) {}

  try {
    var g = document.createElement('script');
    g.async = true;
    g.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
    (document.head || document.documentElement).appendChild(g);
  } catch (e) {}

  function trim(v, n) {
    v = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
    return v.length > n ? v.slice(0, n) : v;
  }
  function send(name, params) {
    try { gtag('event', name, params || {}); } catch (e) {}
  }
  /* ページ側から呼ぶ計測関数 */
  window.nbTrack = function (name, params) {
    var p = params || {};
    if (!p.tool) p.tool = TOOL;
    send(name, p);
  };

  /* ---------- アフィリエイト（Amazon / A8 / 楽天）クリック ---------- */
  function partnerOf(host) {
    if (/(^|\.)amazon\.co\.jp$/.test(host)) return 'amazon';
    if (/(^|\.)a8\.net$/.test(host)) return 'a8';
    if (/(^|\.)rakuten\.co\.jp$/.test(host)) return 'rakuten';
    return '';
  }
  function linkKind(host, path) {
    if (/(^|\.)google\.[a-z.]+$/.test(host) && /^\/maps/.test(path)) return 'map';
    if (/(^|\.)(x|twitter)\.com$/.test(host)) return 'x';
    if (/(^|\.)aikatsu\.com$/.test(host)) return 'official';
    return '';
  }
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var u;
    try { u = new URL(a.getAttribute('href'), location.href); } catch (err) { return; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
    var partner = partnerOf(u.hostname);
    if (partner) {
      var label = a.getAttribute('data-nb-label') || a.getAttribute('title') || a.getAttribute('aria-label') || a.textContent;
      var asin = (u.pathname.match(/\/dp\/([A-Z0-9]{10})/) || [])[1] || '';
      var a8mat = (u.search.match(/[?&]a8mat=([^&]+)/) || [])[1] || '';
      window.nbTrack('affiliate_click', {
        partner: partner,
        label: trim(label, 60),
        slot: trim(a.className, 40),
        link_host: u.hostname,
        link_path: trim(u.pathname + u.search, 100),
        asin: asin,
        a8mat: trim(a8mat, 40)
      });
      return;
    }
    var kind = linkKind(u.hostname, u.pathname);
    if (kind) window.nbTrack('tool_engagement', { action: 'outbound', target: kind, link_host: u.hostname });
  }, true);

  /* ---------- 主要な操作ボタン（id で判定・全ツール共通） ---------- */
  var BY_ID = {
    copyBtn: 'copy', exportBtn: 'export', importBtn: 'import', dlBtn: 'download',
    imgBtn: 'image_check', photoAdd: 'photo_add', pmBtn: 'premium',
    fillBtn: 'random_fill', randBtn: 'random_fill', shuffleBtn: 'shuffle',
    saveBtn: 'save', openBtn: 'open_list', startBtn: 'start', againBtn: 'retry',
    resumeBtn: 'resume', moreBtn: 'load_more',
    genRouteBtn: 'route', genShortBtn: 'short_route', addCircleBtn: 'add_circle',
    dlCsvBtn: 'export_csv', dlJsonBtn: 'export_json', toggleDoneAllBtn: 'toggle_all_done',
    mapSetNowBtn: 'map_set_now', jumpNextGoBtn: 'jump_next', jumpNextMapBtn: 'jump_next_map',
    hideDoneChip: 'only_undone', onlyUndoneChip: 'only_undone', onlyGoChip: 'only_go'
  };
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-nb-action],button,a') : null;
    if (!t) return;
    var act = t.getAttribute('data-nb-action') || BY_ID[t.id] || '';
    if (act) window.nbTrack('tool_engagement', { action: act, ui: trim(t.id || t.className, 40) });
  }, true);

  /* ---------- コミケ巡回ナビ：タブ・日付・ジャンル・マップ ----------
     （このスクリプトは head で読むので、要素は後から生まれる。document で受ける） */
  var ZONES = {
    mainTabs: 'switch_tab', startSeg: 'start_point', genreSeg: 'switch_genre',
    mapArea: 'map_open', mapOther: 'map_open', nowChips: 'set_position', daySegs: 'switch_day'
  };
  document.addEventListener('click', function (e) {
    var n = e.target;
    while (n && n !== document) {
      if (n.id && ZONES[n.id]) {
        var b = e.target.closest ? e.target.closest('button,[data-day],[data-genre],[data-block]') : null;
        var label = b ? (b.getAttribute('data-day') || b.getAttribute('data-genre') || b.getAttribute('data-block') || b.textContent) : (e.target.textContent || '');
        window.nbTrack('tool_engagement', { action: ZONES[n.id], label: trim(label, 24) });
        break;
      }
      n = n.parentElement;
    }
  }, true);
})();
