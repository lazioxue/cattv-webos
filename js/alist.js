/* CatTV for webOS - Alist（小雅）点播：目录浏览 + 直链解析（ES5） */
(function (global) {
  'use strict';

  var A = {};
  var forcedBase = '';   /* 由 JSON 里 ext 声明的服务器地址优先 */

  A.setBase = function (url) { forcedBase = String(url || '').replace(/\/+$/, ''); };
  A.setPwd = function (p) { forcedPwd = String(p || ''); };
  var forcedPwd = '';

  function base() {
    if (forcedBase) return forcedBase;
    var s = Store.settings();
    var b = String(s.alistBase || '').replace(/\/+$/, '');
    return b;
  }
  function pwd() {
    if (forcedPwd) return forcedPwd;
    var s = Store.settings();
    return String(s.alistPwd || '');
  }

  A.enabled = function () { return !!base(); };

  /* 统一 POST，剥掉 {code,message,data} 外壳 */
  function req(path, body, cb) {
    var b = base();
    if (!b) return cb(new Error('还没设置 Alist 地址'));
    U.postJSON(b + path, body, function (err, text) {
      if (err) return cb(err);
      var d = null;
      try { d = JSON.parse(text); } catch (e) { return cb(new Error('Alist 返回的不是 JSON（地址可能不对）')); }
      if (d && d.code !== undefined && d.code !== 200) {
        return cb(new Error('Alist：' + (d.message || ('错误码 ' + d.code))));
      }
      cb(null, d ? d.data : null);
    });
  }

  function norm(e, parent) {
    var name = String(e.name || '');
    var isDir = !!e.is_dir;
    var path = (parent.replace(/\/+$/, '') + '/' + name).replace(/\/{2,}/g, '/');
    return {
      id: path,
      path: path,
      name: name,
      dir: isDir,
      size: Number(e.size || 0),
      thumb: String(e.thumb || ''),
      type: Number(e.type || 0),
      modified: String(e.modified || '')
    };
  }

  /* 列目录：返回 {items, total, page, perPage} */
  A.list = function (path, page, perPage, cb) {
    page = page || 1; perPage = perPage || 200;
    req('/api/fs/list', {
      path: path || '/',
      password: pwd(),
      page: page,
      per_page: perPage,
      refresh: false
    }, function (err, data) {
      if (err) return cb(err);
      var arr = (data && data.content) || [], out = [], i;
      for (i = 0; i < arr.length; i++) {
        var it = norm(arr[i], path || '/');
        if (it.dir) out.push(it);
        else if (isMedia(it.name)) out.push(it);
      }
      cb(null, { items: out, total: (data && data.total) || out.length, page: page, perPage: perPage });
    });
  };

  function isMedia(name) {
    return /\.(mp4|m4v|mkv|mov|avi|ts|m2ts|flv|wmv|webm|mp3|flac|m4a|aac|wav|strm|m3u8)$/i.test(name);
  }
  A.isMedia = isMedia;

  /* 取直链：data.raw_url 或 data.url */
  A.get = function (path, cb) {
    req('/api/fs/get', { path: path, password: pwd() }, function (err, data) {
      if (err) return cb(err);
      var url = String((data && (data.raw_url || data.url)) || '');
      if (!url) return cb(new Error('Alist 没有返回直链'));
      cb(null, {
        url: url,
        sign: String((data && data.sign) || ''),
        size: Number((data && data.size) || 0),
        name: String((data && data.name) || '')
      });
    });
  };

  /* .strm 文件内容是真实地址，取出来用 */
  A.resolveStrm = function (url, cb) {
    U.xhr(url, { timeout: 12000 }, function (err, text) {
      if (err) return cb(err);
      var u = String(text || '').replace(/^\s+|\s+$/g, '').split(/\r?\n/)[0];
      if (!/^https?:\/\//i.test(u)) return cb(new Error('strm 内容不是 http 地址'));
      cb(null, u);
    });
  };

  /* 搜索：Alist /api/fs/search（v3.x） */
  A.search = function (keyword, cb) {
    req('/api/fs/search', {
      parent: '/',
      keywords: keyword,
      scope: 0,
      page: 1,
      per_page: 50,
      password: pwd()
    }, function (err, data) {
      if (err) return cb(err);
      var arr = (data && (data.content || data)) || [], out = [], i;
      for (i = 0; i < arr.length; i++) {
        var e = arr[i] || {};
        var p = String(e.parent || '') + '/' + String(e.name || '');
        p = p.replace(/\/{2,}/g, '/');
        if (!e.is_dir && !isMedia(e.name)) continue;
        out.push({ id: p, path: p, name: String(e.name || ''), dir: !!e.is_dir, size: Number(e.size || 0), thumb: String(e.thumb || '') });
      }
      cb(null, out);
    });
  };

  /* Alist 自己的 /d/ 下载直链（带 sign 时更稳，不经 /p/ 代理） */
  A.dUrl = function (path, sign) {
    var b = base();
    if (!b) return '';
    var p = String(path || '/').split('/').map(function (x) { return encodeURIComponent(x); }).join('/');
    return b + '/d' + p + (sign ? ('?sign=' + encodeURIComponent(sign)) : '');
  };

  /* 把 strm 里的内网地址改写到 JSON 里声明的服务器上 */
  A.fixInner = function (inner, serveBase) {
    var u = String(inner || '');
    var m = u.match(/^(https?:\/\/)([^\/]+)([\s\S]*)$/i);
    if (!m) return u;
    var b = String(serveBase || base() || '');
    var bm = b.match(/^(https?:\/\/)([^\/]+)/i);
    if (!bm) return u;
    if (m[2].toLowerCase() === bm[2].toLowerCase()) return u;
    return b.replace(/\/+$/, '') + (m[3] || '');
  };

  /* 拼一个假的点播条目给播放器用 */
  A.makeItem = function (path, name, url) {
    return {
      id: path,
      name: name,
      pic: '',
      remarks: '',
      year: '', area: '', lang: '', typeName: '',
      content: '',
      plays: [{ name: 'Alist 直链', eps: [{ name: '播放', url: url }] }]
    };
  };

  A.sizeText = function (n) {
    if (!n) return '';
    var u = ['B', 'KB', 'MB', 'GB', 'TB'], i = 0, v = n;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10) + ' ' + u[i];
  };

  global.AA = A;
})(window);
