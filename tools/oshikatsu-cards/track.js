/* 内部計測: 表示数と滞在時間（画面には出さない・失敗しても動作に影響しない）
   CSP（script-src 'self' / connect-src 'self' https://aikatsu-shopguide.pages.dev）対応のため外部ファイル。 */
(function (t) {
  try {
    var u = 'https://aikatsu-shopguide.pages.dev/api/ping';
    var send = function (p) {
      var b = JSON.stringify(p);
      if (navigator.sendBeacon) { navigator.sendBeacon(u, new Blob([b], { type: 'text/plain' })); }
      else { fetch(u, { method: 'POST', body: b, keepalive: true, mode: 'cors' }).catch(function () {}); }
    };
    send({ tool: t, event: 'view' });
    var acc = 0, st = document.visibilityState === 'visible' ? Date.now() : 0, sent = false;
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { if (st) { acc += Date.now() - st; st = 0; } }
      else if (!st) { st = Date.now(); }
    });
    var flush = function () {
      if (sent) return; sent = true;
      if (st) { acc += Date.now() - st; st = 0; }
      var sec = Math.round(acc / 1000);
      if (sec >= 1) send({ tool: t, event: 'dwell', sec: sec });
    };
    window.addEventListener('pagehide', flush);
  } catch (_) {}
})('oshikatsu-cards');
