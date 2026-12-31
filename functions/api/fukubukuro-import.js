/*
 * 福袋電卓 : URL自動読み込み API（Cloudflare Pages Functions）
 * POST /api/fukubukuro-import  {"url":"https://..."}
 *
 * - https://nedanbu.pages.dev からのみ利用可（Originチェック＋CORS）
 * - SSRF対策：http/httpsのみ・80/443のみ・認証情報付きURL不可・
 *   localhost/プライベートIP/IPv6ローカル等を拒否・リダイレクトは最大3回まで毎回検証
 * - タイムアウト8秒・取得上限1.5MB・text/html と text/plain のみ
 * - 抽出ルールは tools/fukubukuro-calc/fukubukuro-parse.js の共通パーサーを使う
 */
import Parser from '../../tools/fukubukuro-calc/fukubukuro-parse.js';

const ALLOWED_ORIGIN = 'https://nedanbu.pages.dev';
const MAX_BYTES = 1.5 * 1024 * 1024;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;
const MAX_URL_LENGTH = 2000;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1 nedanbu-fukubukuro-calc/1.0';

function corsHeaders(origin) {
  var h = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Vary': 'Origin'
  };
  if (origin) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Content-Type';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}

function jsonResp(body, status, origin) {
  var h = corsHeaders(origin);
  h['Content-Type'] = 'application/json; charset=utf-8';
  return new Response(JSON.stringify(body), { status: status, headers: h });
}

function errorResp(code, message, status, origin, extra) {
  var e = { code: code, message: message, canPaste: true };
  if (extra) { for (var k in extra) e[k] = extra[k]; }
  return jsonResp({ ok: false, error: e }, status || 400, origin);
}

function resolveAllowedOrigin(request) {
  var origin = request.headers.get('Origin');
  if (!origin) return null;
  if (origin === ALLOWED_ORIGIN) return origin;
  // ローカル動作確認（wrangler pages dev）のみ許可
  try {
    var u = new URL(request.url);
    var isLocalHost = (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]');
    if (isLocalHost && /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(origin)) return origin;
  } catch (e) {}
  return null;
}

/* ------------------------------------------------------------
 * SSRF対策 : URL検証
 * ------------------------------------------------------------ */
function ipv4Blocked(a, b, c, d) {
  if (a === 0 || a === 10 || a === 127) return true;              // 0.0.0.0/8, 10/8, 127/8
  if (a === 100 && b >= 64 && b <= 127) return true;               // 100.64/10 (CGNAT)
  if (a === 169 && b === 254) return true;                         // 169.254/16 (link-local / metadata)
  if (a === 172 && b >= 16 && b <= 31) return true;                // 172.16/12
  if (a === 192 && b === 168) return true;                         // 192.168/16
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;   // 192.0.0/24, 192.0.2/24
  if (a === 192 && b === 88 && c === 99) return true;              // 6to4 relay anycast
  if (a === 198 && (b === 18 || b === 19)) return true;            // 198.18/15 benchmark
  if (a === 198 && b === 51 && c === 100) return true;             // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true;              // TEST-NET-3
  if (a >= 224) return true;                                       // multicast / reserved / broadcast
  return false;
}

function hostBlockedReason(hostname) {
  var h = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (h.startsWith('[') && h.endsWith(']')) h = h.slice(1, -1);
  if (!h) return 'ホスト名がありません';
  if (h === 'localhost' || h.endsWith('.localhost') || h === 'localhost.localdomain' ||
      h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.localdomain') ||
      h.endsWith('.home.arpa') || h === 'metadata' || h === 'metadata.google.internal' ||
      h === 'instance-data' || h.endsWith('.nip.io') || h.endsWith('.sslip.io') || h.endsWith('.xip.io')) {
    return 'ローカル・内部向けのホストは読み込めません';
  }
  // IPv4リテラル
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) {
    var p = h.split('.').map(function (x) { return parseInt(x, 10); });
    if (ipv4Blocked(p[0], p[1], p[2], p[3])) return 'プライベートIP・ローカルアドレスは読み込めません';
    return null;
  }
  // IPv6リテラル
  if (h.indexOf(':') >= 0) {
    if (h === '::1' || h === '::' || h === '0:0:0:0:0:0:0:1' || h === '0:0:0:0:0:0:0:0') return 'ローカルアドレスは読み込めません';
    var mapped = h.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
    if (mapped) {
      var q = mapped[1].split('.').map(function (x) { return parseInt(x, 10); });
      if (ipv4Blocked(q[0], q[1], q[2], q[3])) return 'プライベートIPは読み込めません';
    }
    if (/^(?:fc|fd)/i.test(h)) return 'プライベートIPv6は読み込めません';
    if (/^fe[89ab]/i.test(h)) return 'リンクローカルIPv6は読み込めません';
    if (/^ff/i.test(h)) return 'マルチキャストIPv6は読み込めません';
    return null;
  }
  // ドットのない単一ラベル（社内ホスト名など）
  if (h.indexOf('.') < 0) return 'ホスト名の形式が正しくありません';
  return null;
}

function validateTargetUrl(raw) {
  var s = String(raw == null ? '' : raw).trim();
  if (!s) return { ok: false, code: 'EMPTY_URL', message: 'URLが入力されていません。' };
  if (s.length > MAX_URL_LENGTH) return { ok: false, code: 'URL_TOO_LONG', message: 'URLが長すぎます。' };
  var u;
  try { u = new URL(s); } catch (e) { return { ok: false, code: 'INVALID_URL', message: 'URLの形式が正しくありません（http:// または https:// で始まるURLを貼ってください）。' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    return { ok: false, code: 'SCHEME_NOT_ALLOWED', message: 'http:// または https:// のURLだけ読み込めます。' };
  }
  if (u.username || u.password) {
    return { ok: false, code: 'CREDENTIALS_NOT_ALLOWED', message: '認証情報（ID・パスワード）を含むURLは読み込めません。' };
  }
  if (u.port && u.port !== '80' && u.port !== '443') {
    return { ok: false, code: 'PORT_NOT_ALLOWED', message: '80番・443番以外のポートは読み込めません。' };
  }
  var blocked = hostBlockedReason(u.hostname);
  if (blocked) return { ok: false, code: 'HOST_NOT_ALLOWED', message: blocked };
  return { ok: true, url: u.toString() };
}

/* ------------------------------------------------------------
 * 取得（リダイレクト手動・タイムアウト・サイズ上限・Content-Type制限）
 * ------------------------------------------------------------ */
function contentKind(ct) {
  var c = String(ct || '').toLowerCase();
  if (c.indexOf('text/html') === 0 || c.indexOf('application/xhtml+xml') === 0) return 'html';
  if (c.indexOf('text/plain') === 0) return 'text';
  return '';
}

function pickCharset(contentType, bytes) {
  var m = String(contentType || '').match(/charset\s*=\s*["']?([\w\-]+)/i);
  if (m) return m[1];
  try {
    var head = new TextDecoder('latin1').decode(bytes.slice(0, 4096));
    var m2 = head.match(/<meta[^>]+charset\s*=\s*["']?([\w\-]+)/i);
    if (m2) return m2[1];
  } catch (e) {}
  return 'utf-8';
}

async function readLimited(res, maxBytes) {
  if (!res.body) {
    var buf0 = new Uint8Array(await res.arrayBuffer());
    if (buf0.byteLength > maxBytes) return { tooLarge: true };
    return { bytes: buf0 };
  }
  var reader = res.body.getReader();
  var chunks = [];
  var total = 0;
  for (;;) {
    var r = await reader.read();
    if (r.done) break;
    total += r.value.byteLength;
    if (total > maxBytes) {
      try { await reader.cancel(); } catch (e) {}
      return { tooLarge: true };
    }
    chunks.push(r.value);
  }
  var out = new Uint8Array(total);
  var off = 0;
  for (var i = 0; i < chunks.length; i++) { out.set(chunks[i], off); off += chunks[i].byteLength; }
  return { bytes: out };
}

async function fetchPage(startUrl) {
  var current = startUrl;
  var controller = new AbortController();
  var timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
  try {
    for (var hop = 0; hop <= MAX_REDIRECTS; hop++) {
      var check = validateTargetUrl(current);
      if (!check.ok) {
        return { ok: false, code: check.code === 'INVALID_URL' ? 'REDIRECT_BLOCKED' : check.code, status: 400, message: check.code === 'INVALID_URL' ? 'リダイレクト先のURLが正しくありません。' : check.message };
      }
      current = check.url;
      var res;
      try {
        res = await fetch(current, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': UA,
            'Accept': 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
            'Accept-Language': 'ja,en-US;q=0.8,en;q=0.6'
          }
        });
      } catch (e) {
        if (controller.signal.aborted) return { ok: false, code: 'TIMEOUT', status: 504, message: 'ページの応答がありませんでした（8秒タイムアウト）。' };
        return { ok: false, code: 'FETCH_FAILED', status: 502, message: 'ページに接続できませんでした（URLや相手サイトの状態を確認してください）。' };
      }

      // リダイレクトは手動で検証（上限3回）
      if (res.status >= 300 && res.status < 400) {
        var loc = res.headers.get('Location');
        try { if (res.body) await res.body.cancel(); } catch (e) {}
        if (!loc) return { ok: false, code: 'REDIRECT_NO_LOCATION', status: 502, message: 'リダイレクト先が分かりませんでした。' };
        if (hop >= MAX_REDIRECTS) return { ok: false, code: 'TOO_MANY_REDIRECTS', status: 502, message: 'リダイレクトが多すぎて読み込めませんでした。' };
        try { current = new URL(loc, current).toString(); } catch (e) { return { ok: false, code: 'REDIRECT_BLOCKED', status: 400, message: 'リダイレクト先のURLが正しくありません。' }; }
        continue;
      }

      if (res.status === 401 || res.status === 403) {
        try { if (res.body) await res.body.cancel(); } catch (e) {}
        return { ok: false, code: 'BLOCKED_BY_SITE', status: 502, httpStatus: res.status, message: '相手のサイトに自動アクセスをブロックされました（HTTP ' + res.status + '）。' };
      }
      if (res.status === 429) {
        try { if (res.body) await res.body.cancel(); } catch (e) {}
        return { ok: false, code: 'RATE_LIMITED', status: 502, httpStatus: 429, message: '相手のサイトでアクセス制限がかかっています（HTTP 429）。少し時間をおいて試してください。' };
      }
      if (res.status === 404 || res.status === 410) {
        try { if (res.body) await res.body.cancel(); } catch (e) {}
        return { ok: false, code: 'NOT_FOUND', status: 404, httpStatus: res.status, message: 'ページが見つかりませんでした（HTTP ' + res.status + '）。URLを確認してください。' };
      }
      if (res.status >= 500) {
        try { if (res.body) await res.body.cancel(); } catch (e) {}
        return { ok: false, code: 'SITE_ERROR', status: 502, httpStatus: res.status, message: '相手のサイトでエラーが発生しています（HTTP ' + res.status + '）。' };
      }
      if (!res.ok) {
        try { if (res.body) await res.body.cancel(); } catch (e) {}
        return { ok: false, code: 'HTTP_ERROR', status: 502, httpStatus: res.status, message: 'ページを読み込めませんでした（HTTP ' + res.status + '）。' };
      }

      var ct = res.headers.get('Content-Type') || '';
      var kind = contentKind(ct);
      if (!kind) {
        try { if (res.body) await res.body.cancel(); } catch (e) {}
        var shortCt = ct.split(';')[0].trim() || '不明';
        return { ok: false, code: 'UNSUPPORTED_CONTENT', status: 415, message: 'HTML以外のページは自動で読み込めません（' + shortCt + '）。画像やPDFは文章コピペか手入力でお願いします。' };
      }

      var body;
      try {
        body = await readLimited(res, MAX_BYTES);
      } catch (e) {
        if (controller.signal.aborted) return { ok: false, code: 'TIMEOUT', status: 504, message: 'ページの読み込みが途中で止まりました（8秒タイムアウト）。' };
        return { ok: false, code: 'READ_FAILED', status: 502, message: 'ページの内容を読み込めませんでした。' };
      }
      if (body.tooLarge) return { ok: false, code: 'TOO_LARGE', status: 413, message: 'ページが大きすぎて読み込めませんでした（1.5MB超）。' };

      var charset = pickCharset(ct, body.bytes);
      var text;
      try { text = new TextDecoder(charset).decode(body.bytes); }
      catch (e) { text = new TextDecoder('utf-8').decode(body.bytes); }

      return { ok: true, kind: kind, text: text, finalUrl: current, contentType: ct, bytes: body.bytes.byteLength };
    }
    return { ok: false, code: 'TOO_MANY_REDIRECTS', status: 502, message: 'リダイレクトが多すぎて読み込めませんでした。' };
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------
 * Handlers
 * ------------------------------------------------------------ */
export async function onRequestOptions(context) {
  var origin = resolveAllowedOrigin(context.request);
  if (!origin) return new Response(null, { status: 403, headers: corsHeaders(null) });
  return new Response(null, { status: 204, headers: corsHeaders(origin) });
}

export async function onRequestPost(context) {
  var request = context.request;
  var origin = resolveAllowedOrigin(request);
  if (!origin) {
    return errorResp('FORBIDDEN_ORIGIN', 'このサイトからの利用だけ許可しています。', 403, null);
  }

  var body;
  try { body = await request.json(); } catch (e) { return errorResp('INVALID_JSON', 'リクエストの形式が正しくありません。', 400, origin); }
  var rawUrl = body && typeof body.url === 'string' ? body.url : '';
  var check = validateTargetUrl(rawUrl);
  if (!check.ok) return errorResp(check.code, check.message, 400, origin);

  var fetched = await fetchPage(check.url);
  if (!fetched.ok) {
    return errorResp(fetched.code, fetched.message, fetched.status || 502, origin, fetched.httpStatus ? { httpStatus: fetched.httpStatus } : null);
  }

  var result;
  try {
    if (fetched.kind === 'html') {
      result = Parser.extractFromHtml(fetched.text, fetched.finalUrl);
    } else {
      result = Parser.extractFromText(fetched.text, { source: 'url', url: fetched.finalUrl, title: '' });
    }
  } catch (e) {
    return errorResp('PARSE_FAILED', 'ページの内容を解析できませんでした。', 502, origin);
  }

  result.source = 'url';
  result.url = check.url;
  result.finalUrl = fetched.finalUrl;
  result.fetchedAt = new Date().toISOString();
  result.bytes = fetched.bytes;
  result.usable = !!(result.price || (result.items && result.items.length) || result.voucher);
  if (!result.usable) {
    result.ok = true;
    result.warnings = result.warnings || [];
    if (!result.warnings.some(function (w) { return /取得できません|読み取れ|本文/.test(w); })) {
      result.warnings.unshift('ページから価格や中身を読み取れませんでした（JavaScriptで描画されるページや、画像だけのページの可能性があります）。');
    }
  } else {
    result.ok = true;
  }
  return jsonResp(result, 200, origin);
}

export async function onRequest(context) {
  if (context.request.method === 'OPTIONS') return onRequestOptions(context);
  if (context.request.method === 'POST') return onRequestPost(context);
  var origin = resolveAllowedOrigin(context.request);
  return errorResp('METHOD_NOT_ALLOWED', 'POSTのみ対応しています。', 405, origin || null);
}
