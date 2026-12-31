/*!
 * 福袋電卓 : 写真・スクショから文字読み取り（端末内OCR）
 * - 画像はサーバーへ一切送信しません（ブラウザの中だけで処理）
 * - 読み取りエンジン（Tesseract.js）は「📷 写真から」タブを開いたときだけ CDN から遅延読み込み
 * - 画像は長辺 1,800px 以内にリサイズ＋グレースケール＋コントラスト調整してから認識
 */
(function (root) {
  'use strict';

  var TESS_VERSION = '5.1.1';
  var CORE_VERSION = '5.1.1';
  var LANG_PKG_VERSION = '1.0.0';
  var CDN = 'https://cdn.jsdelivr.net/npm/';
  var TESS_SCRIPT = CDN + 'tesseract.js@' + TESS_VERSION + '/dist/tesseract.min.js';
  var TESS_WORKER = CDN + 'tesseract.js@' + TESS_VERSION + '/dist/worker.min.js';
  var TESS_CORE = CDN + 'tesseract.js-core@' + CORE_VERSION;
  // 日本語のみ（jpn_best_int 約2MB）。軽くて精度が高い整数化モデル
  var TESS_LANG = CDN + '@tesseract.js-data/jpn@' + LANG_PKG_VERSION + '/4.0.0_best_int';

  var SCRIPT_TIMEOUT_MS = 30000;
  var ENGINE_TIMEOUT_MS = 90000;
  var RECOGNIZE_TIMEOUT_MS = 120000;
  var MAX_EDGE = 1800;
  var MIN_EDGE = 1100;
  var PAD = 20;

  var scriptPromise = null;
  var workerPromise = null;
  var worker = null;
  var progressHandler = null;

  function mkErr(code, msg) {
    var e = new Error(msg || code);
    e.code = code;
    return e;
  }

  function now() {
    return (root.performance && root.performance.now) ? root.performance.now() : Date.now();
  }

  function emit(phase, percent, label) {
    if (typeof progressHandler !== 'function') return;
    try {
      progressHandler({ phase: phase, percent: Math.max(0, Math.min(100, percent)), label: label });
    } catch (e) {}
  }

  /* ------------------------------------------------------------
   * エンジンの遅延読み込み
   * ------------------------------------------------------------ */
  function loadScript() {
    if (scriptPromise) return scriptPromise;
    var p = new Promise(function (resolve, reject) {
      if (root.Tesseract && root.Tesseract.createWorker) { resolve(root.Tesseract); return; }
      var s = document.createElement('script');
      s.src = TESS_SCRIPT;
      s.async = true;
      s.crossOrigin = 'anonymous';
      var done = false;
      var to = setTimeout(function () {
        if (done) return; done = true;
        s.onload = s.onerror = null;
        reject(mkErr('timeout', 'tesseract.js script timeout'));
      }, SCRIPT_TIMEOUT_MS);
      s.onload = function () {
        if (done) return; done = true; clearTimeout(to);
        if (root.Tesseract && root.Tesseract.createWorker) resolve(root.Tesseract);
        else reject(mkErr('engine', 'tesseract.js missing'));
      };
      s.onerror = function () {
        if (done) return; done = true; clearTimeout(to);
        reject(mkErr('network', 'tesseract.js load failed'));
      };
      (document.head || document.documentElement).appendChild(s);
    });
    scriptPromise = p;
    p.catch(function () { if (scriptPromise === p) scriptPromise = null; });
    return p;
  }

  function mapProgress(m) {
    var p = (typeof m.progress === 'number') ? Math.max(0, Math.min(1, m.progress)) : 0;
    var st = String(m.status || '');
    if (/loading tesseract core/i.test(st)) return { phase: 'core', percent: 5 + p * 15, label: '文字認識エンジンを準備中' };
    if (/initializing tesseract/i.test(st)) return { phase: 'init', percent: 20 + p * 4, label: '文字認識の準備中' };
    if (/loading language traineddata/i.test(st)) return { phase: 'lang', percent: 24 + p * 26, label: '日本語データを読み込み中' };
    if (/initializing api/i.test(st)) return { phase: 'api', percent: 50 + p * 10, label: '文字認識の準備中' };
    if (/recognizing text/i.test(st)) return { phase: 'recognize', percent: 60 + p * 40, label: '文字を読み取り中' };
    return null;
  }

  function destroyWorker() {
    var w = worker;
    worker = null;
    workerPromise = null;
    if (w) { try { w.terminate(); } catch (e) {} }
  }

  function ensureEngine() {
    if (workerPromise) return workerPromise;
    var to;
    var timeoutP = new Promise(function (_, reject) {
      to = setTimeout(function () { reject(mkErr('timeout', 'engine init timeout')); }, ENGINE_TIMEOUT_MS);
    });
    var p = loadScript().then(function (T) {
      emit('script', 3, '文字認識エンジンを読み込み中');
      return T.createWorker('jpn', 1, {
        workerPath: TESS_WORKER,
        corePath: TESS_CORE,
        langPath: TESS_LANG,
        gzip: true,
        logger: function (m) {
          var mp = mapProgress(m);
          if (mp) emit(mp.phase, mp.percent, mp.label);
        },
        errorHandler: function () {}
      });
    }).then(function (w) {
      worker = w;
      return w;
    });
    var raced = Promise.race([p, timeoutP]).then(function (w) {
      clearTimeout(to);
      return w;
    }, function (e) {
      clearTimeout(to);
      destroyWorker();
      throw (e && e.code) ? e : mkErr('engine', 'engine init failed');
    });
    workerPromise = raced;
    raced.catch(function () { if (workerPromise === raced) workerPromise = null; });
    return raced;
  }

  /* ------------------------------------------------------------
   * 画像の前処理（リサイズ・グレースケール・コントラスト調整）
   * ------------------------------------------------------------ */
  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = null;
      try { url = URL.createObjectURL(file); } catch (e) { reject(mkErr('decode', 'no object url')); return; }
      var img = new Image();
      img.onload = function () { resolve({ img: img, url: url }); };
      img.onerror = function () {
        try { URL.revokeObjectURL(url); } catch (e) {}
        reject(mkErr('decode', 'image decode failed'));
      };
      img.src = url;
    });
  }

  function preprocessCanvas(img) {
    var w = img.naturalWidth || img.width || 0;
    var h = img.naturalHeight || img.height || 0;
    if (!w || !h) throw mkErr('decode', 'empty image');
    var long = Math.max(w, h);
    var scale = 1;
    if (long > MAX_EDGE) scale = MAX_EDGE / long;
    else if (long < MIN_EDGE) scale = Math.min(MIN_EDGE / long, MAX_EDGE / long);
    var sw = Math.max(1, Math.round(w * scale));
    var sh = Math.max(1, Math.round(h * scale));

    var canvas = document.createElement('canvas');
    canvas.width = sw + PAD * 2;
    canvas.height = sh + PAD * 2;
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw mkErr('decode', 'no canvas context');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    try { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; } catch (e) {}
    ctx.drawImage(img, PAD, PAD, sw, sh);

    // グレースケール＋2%〜98%のコントラスト伸長
    try {
      var cw = canvas.width, ch = canvas.height, total = cw * ch;
      var id = ctx.getImageData(0, 0, cw, ch);
      var data = id.data;
      var gray = new Uint8Array(total);
      var hist = new Uint32Array(256);
      var i, g;
      for (i = 0; i < total; i++) {
        var o = i * 4;
        g = (data[o] * 0.299 + data[o + 1] * 0.587 + data[o + 2] * 0.114 + 0.5) | 0;
        gray[i] = g;
        hist[g]++;
      }
      var loCut = Math.floor(total * 0.02), hiCut = Math.floor(total * 0.02);
      var lo = 0, hi = 255, acc = 0;
      for (i = 0; i < 256; i++) { acc += hist[i]; if (acc > loCut) { lo = i; break; } }
      acc = 0;
      for (i = 255; i >= 0; i--) { acc += hist[i]; if (acc > hiCut) { hi = i; break; } }
      if (hi - lo < 24) { lo = 0; hi = 255; }
      var range = Math.max(1, hi - lo);
      for (i = 0; i < total; i++) {
        var v = ((gray[i] - lo) * 255 / range + 0.5) | 0;
        if (v < 0) v = 0; else if (v > 255) v = 255;
        var o2 = i * 4;
        data[o2] = data[o2 + 1] = data[o2 + 2] = v;
        data[o2 + 3] = 255;
      }
      ctx.putImageData(id, 0, 0);
    } catch (e) {
      // 前処理だけ失敗しても元のリサイズ画像で認識を続ける
    }
    canvas.__ocrSrc = { w: w, h: h, outW: canvas.width, outH: canvas.height };
    return canvas;
  }

  /* ------------------------------------------------------------
   * OCR結果テキストの軽い整え（Tesseractが入れがちな空白だけ整理）
   * ------------------------------------------------------------ */
  function cleanOcrText(raw) {
    var t = String(raw == null ? '' : raw).replace(/\r\n?/g, '\n');
    var lines = t.split('\n');
    var out = [];
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i].replace(/[\u3000\t ]+/g, ' ').trim();
      if (!l) continue;
      // 日本語（非ASCII）に挟まれた半角スペースを除去（例:「販売 価格」→「販売価格」）
      l = l.replace(/([^\x00-\x7F]) (?=[^\x00-\x7F])/g, '$1');
      // 桁区切りの定番誤認識を直す（「3, 999」→「3,999」／「2.400」→「2,400」）
      l = l.replace(/(\d)[,，]\s+(?=\d{3}(?:\D|$))/g, '$1,');
      l = l.replace(/(\d)\.\s*(?=\d{3}(?:\D|$))/g, '$1,');
      // 数字と単位の間の余分な空白を詰める（「3,999 円」→「3,999円」「4 枚」→「4枚」）
      l = l.replace(/(\d)\s+(?=(?:円|枚|個|点|本|杯|袋|パック|相当|分|年|月|日|時)(?=[^0-9A-Za-z]|$))/g, '$1');
      out.push(l);
    }
    return out.join('\n');
  }

  /* ------------------------------------------------------------
   * 認識実行
   * ------------------------------------------------------------ */
  function recognize(file) {
    var started = now();
    var imgObj = null;
    var canvas = null;
    return loadImage(file).then(function (o) {
      imgObj = o;
      emit('preprocess', 5, '画像を準備中');
      canvas = preprocessCanvas(o.img);
      if (imgObj && imgObj.url) { try { URL.revokeObjectURL(imgObj.url); } catch (e) {} }
      imgObj = null;
      return ensureEngine();
    }).then(function (w) {
      emit('recognize', 60, '文字を読み取り中');
      var to;
      var timeoutP = new Promise(function (_, reject) {
        to = setTimeout(function () { reject(mkErr('timeout', 'recognize timeout')); }, RECOGNIZE_TIMEOUT_MS);
      });
      var recP = w.recognize(canvas);
      return Promise.race([recP, timeoutP]).then(function (res) {
        clearTimeout(to);
        return res;
      }, function (e) {
        clearTimeout(to);
        destroyWorker();
        throw (e && e.code) ? e : mkErr('recognize', 'recognize failed');
      });
    }).then(function (res) {
      var data = (res && res.data) || {};
      var raw = data.text || '';
      var text = cleanOcrText(raw);
      emit('done', 100, '読み取り完了');
      return {
        text: text,
        rawText: raw,
        confidence: (typeof data.confidence === 'number' && isFinite(data.confidence)) ? Math.round(data.confidence) : null,
        ms: Math.round(now() - started),
        srcW: canvas && canvas.__ocrSrc ? canvas.__ocrSrc.w : 0,
        srcH: canvas && canvas.__ocrSrc ? canvas.__ocrSrc.h : 0,
        outW: canvas && canvas.__ocrSrc ? canvas.__ocrSrc.outW : 0,
        outH: canvas && canvas.__ocrSrc ? canvas.__ocrSrc.outH : 0
      };
    }, function (e) {
      if (imgObj && imgObj.url) { try { URL.revokeObjectURL(imgObj.url); } catch (x) {} }
      if (e && e.code) throw e;
      throw mkErr('recognize', 'recognize failed');
    });
  }

  root.FukubukuroOcr = {
    version: '1.0.0',
    engine: 'tesseract.js@' + TESS_VERSION + ' / tesseract.js-core@' + CORE_VERSION + ' / jpn 4.0.0_best_int',
    setProgressHandler: function (fn) { progressHandler = (typeof fn === 'function') ? fn : null; },
    ensureEngine: ensureEngine,
    recognize: recognize,
    preprocessCanvas: function (img) { return preprocessCanvas(img); },
    cleanOcrText: cleanOcrText,
    _paths: { script: TESS_SCRIPT, worker: TESS_WORKER, core: TESS_CORE, lang: TESS_LANG }
  };
})(window);
