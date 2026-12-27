/* CatTV for webOS - 基础工具 (ES5, 兼容 webOS 3.0 / Chromium 38) */
(function (global) {
  'use strict';
  var U = {};

  U.$ = function (s, r) { return (r || document).querySelector(s); };
  U.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  U.on = function (t, ev, fn, cap) { if (t) t.addEventListener(ev, fn, !!cap); };
  U.stop = function (e) { if (e) { e.preventDefault(); e.stopPropagation(); } };

  U.esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  U.pad2 = function (n) { return (n < 10 ? '0' : '') + n; };

  U.fmtTime = function (sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h > 0) return h + ':' + U.pad2(m) + ':' + U.pad2(s);
    return U.pad2(m) + ':' + U.pad2(s);
  };

  U.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };

  U.extend = function (dst, src) {
    for (var k in src) { if (Object.prototype.hasOwnProperty.call(src, k)) dst[k] = src[k]; }
    return dst;
  };

  U.uid = function (p) { return (p || 'id') + '_' + Math.random().toString(36).slice(2, 9) + '_' + (new Date()).getTime().toString(36); };

  U.findUp = function (el, cls) {
    while (el && el !== document.body) {
      if (el.classList && el.classList.contains(cls)) return el;
      el = el.parentNode;
    }
    return null;
  };

  /* ---------- 网络请求（XHR，失败给明确中文提示） ---------- */
  U.xhr = function (url, opt, cb) {
    opt = opt || {};
    var done = false, xhr = new XMLHttpRequest();
    function finish(err, text) {
      if (done) return; done = true;
      try { cb(err, text); } catch (e) { if (global.console) console.error(e); }
    }
    try {
      xhr.open(opt.method || 'GET', url, true);
      xhr.timeout = opt.timeout || 12000;
      if (opt.headers) { for (var h in opt.headers) xhr.setRequestHeader(h, opt.headers[h]); }
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        if (xhr.status >= 200 && xhr.status < 300) { finish(null, xhr.responseText); }
        else if (xhr.status === 0) { finish(new Error('网络不可达或被安全策略拦截（状态 0），请检查地址与网络')); }
        else { finish(new Error('HTTP ' + xhr.status + ' 请求失败')); }
      };
      xhr.ontimeout = function () { finish(new Error('请求超时（' + Math.round(xhr.timeout / 1000) + 's）')); };
      xhr.onerror = function () { finish(new Error('请求失败，可能是地址错误、服务未启动或跨域被拦截')); };
      xhr.send(opt.body || null);
    } catch (e) {
      finish(new Error('请求异常：' + e.message));
    }
  };


  /* POST JSON（Alist 等需要 POST 的接口） */
  U.postJSON = function (url, obj, cb) {
    U.xhr(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(obj || {}),
      timeout: 15000
    }, cb);
  };

  U.getJSON = function (url, cb) {
    U.xhr(url, null, function (err, text) {
      if (err) return cb(err);
      var data;
      try { data = JSON.parse(text); }
      catch (e) { return cb(new Error('返回内容不是合法 JSON')); }
      cb(null, data);
    });
  };

  U.getText = function (url, cb, opt) { U.xhr(url, opt || null, cb); };

  U.parseXML = function (text) {
    var doc = null;
    try { doc = new DOMParser().parseFromString(text, 'text/xml'); } catch (e) { return null; }
    if (!doc || doc.getElementsByTagName('parsererror').length) return null;
    return doc;
  };

  /* ---------- 轻提示 ---------- */
  var toastTimer = null;
  U.toast = function (msg, ms) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast show';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = 'toast'; }, ms || 2200);
  };

  /* ---------- 图片兜底：加载失败时用文字占位 ---------- */
  U.img = function (src, alt, cls) {
    var s = src ? String(src) : '';
    if (!s) return '';
    return '<img class="' + (cls || '') + '" src="' + U.esc(s) + '" alt="' + U.esc(alt || '') + '" />';
  };

  global.U = U;
})(window);
