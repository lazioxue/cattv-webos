/* CatTV for webOS - 本地数据（设置 / 源 / 历史 / 收藏），全部存 localStorage，不上传 */
(function (global) {
  'use strict';

  var KEY = 'cattv.webos.v1';

  var DEFAULTS = {
    settings: {
      defaultPage: 'home',
      historyLimit: 60,
      proxy: 'auto',      /* auto = 内置公共转发链；也可填自建前缀 http://host/proxy?url= */
      epgUrl: '',         /* XMLTV 节目单地址；留空=自动从 M3U 的 x-tvg-url / epg.xml 找 */
      rtpPrefix: '',      /* RTP/UDP 转 HTTP 前缀，例：http://192.168.31.1:5140/rtp */
      autoplayNext: true,
      liveSources: [
        {
          id: 'src_lan',
          name: '局域网 rtp2httpd',
          type: 'url',
          url: 'http://192.168.31.1:5140/playlist.m3u'
        }
      ],
      vodSources: [
        {
          id: 'vod_wujin',
          name: '无尽资源',
          type: 'cms',
          api: 'http://api.wujinapi.me/api.php/provide/vod/',
          url: 'http://api.wujinapi.me/api.php/provide/vod/'
        },
        {
          id: 'vod_jyzy',
          name: '金鹰资源',
          type: 'cms',
          api: 'https://jyzyapi.com/provide/vod/',
          url: 'https://jyzyapi.com/provide/vod/'
        },
        {
          id: 'vod_modu',
          name: '魔都资源',
          type: 'cms',
          api: 'https://caiji.moduapi.cc/api.php/provide/vod/',
          url: 'https://caiji.moduapi.cc/api.php/provide/vod/'
        },
        {
          id: 'vod_baidi',
          name: '白帝资源',
          type: 'cms',
          api: 'https://api.apibdzy.com/api.php/provide/vod/',
          url: 'https://api.apibdzy.com/api.php/provide/vod/'
        },
        {
          id: 'vod_zuid',
          name: '最强资源',
          type: 'cms',
          api: 'https://api.zuidapi.com/api.php/provide/vod/',
          url: 'https://api.zuidapi.com/api.php/provide/vod/'
        },
        {
          id: 'vod_tvbox',
          direct: 1,
          name: 'NAS TVBox 配置',
          type: 'tvbox',
          url: 'http://lazioxuenas.mycloudnas.com:5678/tvbox/my.json',
          api: 'http://lazioxuenas.mycloudnas.com:5678/tvbox/my.json'
        }
      ]
    },
    history: [],
    favs: []
  };

  var Store = { data: null };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  Store.init = function () {
    var raw = null;
    try { raw = global.localStorage.getItem(KEY); } catch (e) { raw = null; }
    var data = null;
    if (raw) { try { data = JSON.parse(raw); } catch (e) { data = null; } }
    if (!data) data = clone(DEFAULTS);
    data.settings = U.extend(clone(DEFAULTS.settings), data.settings || {});
    if (!data.settings.liveSources) data.settings.liveSources = [];
    if (!data.settings.vodSources) data.settings.vodSources = [];
    /* 旧版本写死的公共转发地址：换成 auto（内置链），避免把自己 NAS 的地址也拿去转发 */
    var px = String(data.settings.proxy || '');
    if (/allorigins\.win|corsproxy\.io|codetabs\.com/i.test(px)) data.settings.proxy = 'auto';
    /* 旧版本遗留的 Alist 源：已不支持，直接剔除 */
    data.settings.vodSources = data.settings.vodSources.filter(function (x) { return x && x.type !== 'alist'; });
    if (!data.history) data.history = [];
    if (!data.favs) data.favs = [];
    Store.data = data;
  };

  Store.save = function () {
    try { global.localStorage.setItem(KEY, JSON.stringify(Store.data)); } catch (e) { }
  };

  Store.settings = function () { return Store.data.settings; };
  Store.setSetting = function (k, v) { Store.data.settings[k] = v; Store.save(); };

  Store.liveSources = function () { return Store.data.settings.liveSources; };
  Store.vodSources = function () { return Store.data.settings.vodSources; };

  Store.addLiveSource = function (src) {
    src.id = src.id || U.uid('live');
    Store.data.settings.liveSources.push(src);
    Store.save();
    return src;
  };
  Store.addVodSource = function (src) {
    src.id = src.id || U.uid('vod');
    Store.data.settings.vodSources.push(src);
    Store.save();
    return src;
  };
  Store.removeSource = function (kind, id) {
    var arr = kind === 'live' ? Store.data.settings.liveSources : Store.data.settings.vodSources;
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].id === id) { arr.splice(i, 1); break; }
    }
    Store.save();
  };

  /* ---------- 历史 ---------- */
  Store.history = function () { return Store.data.history; };

  Store.addHistory = function (rec) {
    var list = Store.data.history, key = rec.key;
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) { list.splice(i, 1); break; }
    }
    rec.ts = (new Date()).getTime();
    list.unshift(rec);
    var limit = Store.data.settings.historyLimit || 60;
    while (list.length > limit) list.pop();
    Store.save();
  };

  Store.removeHistory = function (key) {
    var list = Store.data.history;
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) { list.splice(i, 1); break; }
    }
    Store.save();
  };

  Store.clearHistory = function () { Store.data.history = []; Store.save(); };

  /* ---------- 收藏 ---------- */
  Store.favs = function () { return Store.data.favs; };
  Store.isFav = function (key) {
    var l = Store.data.favs;
    for (var i = 0; i < l.length; i++) if (l[i].key === key) return true;
    return false;
  };
  Store.toggleFav = function (item) {
    var l = Store.data.favs, i;
    for (i = 0; i < l.length; i++) {
      if (l[i].key === item.key) { l.splice(i, 1); Store.save(); return false; }
    }
    item.ts = (new Date()).getTime();
    l.unshift(item);
    Store.save();
    return true;
  };

  /* ---------- 地址重写 ---------- */
  Store.fixUrl = function (url) {
    if (!url) return url;
    var s = Store.data.settings;
    var u = String(url);
    /* RTP / UDP 组播 → 单播 HTTP */
    if (s.rtpPrefix) {
      var m = /^(rtp|udp):\/\/([^\/\?]+)/i.exec(u);
      if (m) {
        u = String(s.rtpPrefix).replace(/\/+$/, '') + '/' + m[2];
      }
    }
    /* 代理前缀：由 Api 层按源决定是否套用；这里只在明确填了自建前缀时兜底 */
    if (s.proxy && s.proxy !== 'auto' && /^https?:\/\//i.test(u)) {
      var p = String(s.proxy);
      if (p.indexOf('?') >= 0) u = p + encodeURIComponent(u);
      else u = p.replace(/\/+$/, '') + '/' + u;
    }
    return u;
  };

  Store.resetAll = function () {
    Store.data = clone(DEFAULTS);
    Store.data.settings.liveSources = clone(DEFAULTS.settings.liveSources);
    Store.save();
  };

  global.Store = Store;
})(window);
