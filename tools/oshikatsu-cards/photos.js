/*!
 * 写真ストア（IndexedDB）— 第3版 photos.js の保存先をそのまま使います。
 * 登録した写真はこの端末の中だけに保存され、外部には送信しません。
 * 画像は長辺800px・JPEG(0.83)に縮小して保存します。
 */
(function () {
  'use strict';

  var DB_NAME = 'nedanbu-photos-v1';
  var STORE = 'photos';
  var MAX_BYTES = 20 * 1000 * 1000;
  var MAX_SIDE = 800;
  var dbPromise = null;

  function available() {
    return typeof window.indexedDB !== 'undefined' && window.indexedDB !== null;
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!available()) { reject(new Error('indexeddb-unavailable')); return; }
      var req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('indexeddb-error')); };
      req.onblocked = function () { reject(new Error('indexeddb-blocked')); };
    });
    return dbPromise;
  }

  function run(mode, fn) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, mode);
        var store = tx.objectStore(STORE);
        var result;
        try { result = fn(store); } catch (e) { reject(e); return; }
        tx.oncomplete = function () { resolve(result && result.value !== undefined ? result.value : result); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error || new Error('aborted')); };
      });
    });
  }

  function get(id) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var req = db.transaction(STORE, 'readonly').objectStore(STORE).get(id);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function put(id, blob) {
    return run('readwrite', function (store) {
      if (blob) store.put(blob, id); else store.delete(id);
    });
  }

  function del(id) {
    return put(id, null);
  }

  function allKeys() {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var req = db.transaction(STORE, 'readonly').objectStore(STORE).getAllKeys();
        req.onsuccess = function () { resolve((req.result || []).filter(function (k) { return typeof k === 'string'; })); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function resize(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !file.type || file.type.indexOf('image/') !== 0) { reject(new Error('not-image')); return; }
      if (file.size > MAX_BYTES) { reject(new Error('too-large')); return; }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(function (blob) {
            URL.revokeObjectURL(url);
            if (blob) resolve(blob); else reject(new Error('encode-failed'));
          }, 'image/jpeg', 0.83);
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(e);
        }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('decode-failed')); };
      img.src = url;
    });
  }

  window.PhotoStore = {
    available: available,
    get: get,
    put: put,
    del: del,
    allKeys: allKeys,
    resize: resize
  };
})();
