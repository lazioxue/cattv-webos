/* CatTV for webOS - 数据源解析（M3U 直播 + 苹果CMS 点播接口） */
(function (global) {
  'use strict';

  var Api = { cache: {} };

  function cacheGet(k, ttl) {
    var c = Api.cache[k];
    if (!c) return null;
    if ((new Date()).getTime() - c.t > (ttl || 180000)) { delete Api.cache[k]; return null; }
    return c.v;
  }
  function cacheSet(k, v) { Api.cache[k] = { t: (new Date()).getTime(), v: v }; }

  /* ---------------- 直播：M3U ---------------- */
  Api.parseM3U = function (text) {
    var lines = String(text || '').split(/\r?\n/);
    var chans = [], i, j, epgUrl = '', head = '';
    for (i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/^\s+|\s+$/g, '');
      /* 表头 #EXTM3U 里通常就带节目单地址：x-tvg-url / url-tvg / tvg-url */
      if (line.indexOf('#EXTM3U') === 0) {
        head = line;
        var oh = {}, rh = /([\w-]+)="([^"]*)"/g, mh;
        while ((mh = rh.exec(line))) oh[mh[1].toLowerCase()] = mh[2];
        if (!epgUrl) epgUrl = oh['x-tvg-url'] || oh['url-tvg'] || oh['tvg-url'] || oh['x-tvg'] || oh['epg-url'] || oh['epg'] || '';
        continue;
      }
      if (line.indexOf('#EXTINF') !== 0) continue;
      var o0 = {}, r0 = /([\w-]+)="([^"]*)"/g, m0;
      while ((m0 = r0.exec(line))) { o0[m0[1].toLowerCase()] = m0[2]; }
      if (!epgUrl) epgUrl = o0['x-tvg-url'] || o0['url-tvg'] || o0['tvg-url'] || o0['x-tvg'] || '';
      var info = line.substring(line.indexOf(':') + 1);
      var comma = info.lastIndexOf(',');
      var attrs = comma >= 0 ? info.substring(0, comma) : info;
      var name = comma >= 0 ? info.substring(comma + 1) : '';
      var o = {}, re = /([\w-]+)="([^"]*)"/g, m;
      while ((m = re.exec(attrs))) { o[m[1].toLowerCase()] = m[2]; }
      var url = '';
      for (j = i + 1; j < lines.length; j++) {
        var nx = lines[j].replace(/^\s+|\s+$/g, '');
        if (!nx) continue;
        if (nx.charAt(0) === '#') continue;
        url = nx; i = j; break;
      }
      if (!url) continue;
      chans.push({
        name: (name || o['tvg-name'] || '未命名频道').replace(/\s+/g, ' '),
        url: url,
        logo: o['tvg-logo'] || '',
        group: o['group-title'] || '未分组',
        tvgId: o['tvg-id'] || '',
        tvgName: o['tvg-name'] || ''
      });
    }
    chans.forEach(function (c, k) { c.num = k + 1; c.id = 'ch' + (k + 1); });

    var groups = [], map = {};
    chans.forEach(function (c) {
      if (!map[c.group]) { map[c.group] = { name: c.group, items: [] }; groups.push(map[c.group]); }
      map[c.group].items.push(c);
    });
    groups.sort(function (a, b) { return a.name === '未分组' ? 1 : (b.name === '未分组' ? -1 : 0); });
    /* 再从整份文本里捞一遍节目单线索（有的列表把 tvg-url 写在频道行或注释里） */
    var cands = [], mm;
    if (epgUrl) cands.push(epgUrl);
    var r1 = /(?:x-tvg-url|url-tvg|tvg-url|epg-url)\s*=\s*"([^"]+)"/gi;
    while ((mm = r1.exec(text))) cands.push(mm[1]);
    var r2 = /(https?:\/\/[^\s"'<>]*?(?:epg|xmltv|guide)[^\s"'<>]*?\.(?:xml|xmltv)(?:\.gz)?)/gi;
    while ((mm = r2.exec(text))) cands.push(mm[1]);
    var seen = {}, uniq = [], k;
    for (k = 0; k < cands.length; k++) {
      var c = cands[k];
      if (c && !seen[c]) { seen[c] = 1; uniq.push(c); }
    }
    return { channels: chans, groups: groups, epgUrl: epgUrl, epgCandidates: uniq, head: head };
  };

  /* iptv-org / tvbox live.txt 风格的文本频道表：分组名,#genre# 换行 频道名,url */
  Api.parseTvList = function (text) {
    var lines = String(text || '').split(/\r?\n/), chans = [], group = '未分组';
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i].replace(/^\s+|\s+$/g, '');
      if (!l || l.charAt(0) === '#') continue;
      var c = l.indexOf(',');
      if (c < 0) continue;
      var name = l.substring(0, c).replace(/^\s+|\s+$/g, '');
      var url = l.substring(c + 1).replace(/^\s+|\s+$/g, '');
      if (/#genre#/i.test(url)) { group = name || '未分组'; continue; }
      if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) continue;
      chans.push({ name: name || '未命名频道', url: url, logo: '', group: group });
    }
    chans.forEach(function (c, k) { c.num = k + 1; c.id = 'ch' + (k + 1); });
    var groups = [], map = {};
    chans.forEach(function (c) {
      if (!map[c.group]) { map[c.group] = { name: c.group, items: [] }; groups.push(map[c.group]); }
      map[c.group].items.push(c);
    });
    return { channels: chans, groups: groups };
  };

  Api.loadLive = function (source, cb) {
    if (!source) return cb(new Error('没有可用的直播源'));
    if (source.type === 'text') {
      return cb(null, Api.parseM3U(source.text || ''));
    }
    var ck = 'live:' + source.url;
    var hit = cacheGet(ck);
    if (hit) return cb(null, hit);
    U.getText(Store.fixUrl(source.url), function (err, text) {
      if (err) return cb(err);
      var data = Api.parseM3U(text);
      if (!data.channels.length) data = Api.parseTvList(text);
      if (!data.channels.length) return cb(new Error('播放列表为空：既不是 M3U，也不是「频道名,地址」的文本列表'));
      cacheSet(ck, data);
      cb(null, data);
    });
  };

  /* ---------------- 直播节目单（EPG / XMLTV） ---------------- */
  function xtDec(s) {
    return String(s == null ? '' : s)
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'").replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
  }
  /* "20261227080000 +0800" / ISO → 毫秒时间戳 */
  Api.xtTime = function (v) {
    v = String(v == null ? '' : v).replace(/^\s+|\s+$/g, '');
    if (!v) return 0;
    var m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{2}):?(\d{2})?/.exec(v);
    if (m) {
      var off = 0;
      if (m[7]) off = (m[7].charAt(0) === '-' ? -1 : 1) * (parseInt(m[7].substring(1), 10) * 60 + parseInt(m[8] || '0', 10));
      return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) - off * 60000;
    }
    var t = Date.parse(v.replace(/\s+/g, ' '));
    return isNaN(t) ? 0 : t;
  };
  Api.parseXMLTV = function (text) {
    var txt = String(text || ''), epg = { chan: {}, count: 0 }, m, n2;
    var rc = /<channel\b([^>]*)>([\s\S]*?)<\/channel>/g;
    while ((m = rc.exec(txt))) {
      var id = (/id="([^"]*)"/.exec(m[1]) || [])[1];
      if (!id) continue;
      var names = [], rn = /<display-name[^>]*>([\s\S]*?)<\/display-name>/g;
      while ((n2 = rn.exec(m[2]))) { var nm = xtDec(n2[1]); if (nm) names.push(nm); }
      epg.chan[id] = { id: id, names: names, list: [] };
    }
    var rp = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/g;
    while ((m = rp.exec(txt))) {
      var a = m[1], body = m[2];
      var cid = (/channel="([^"]*)"/.exec(a) || [])[1];
      if (!cid) continue;
      var st = Api.xtTime((/start="([^"]*)"/.exec(a) || [])[1]);
      if (!st) continue;
      var et = Api.xtTime((/stop="([^"]*)"/.exec(a) || [])[1]);
      var ti = (/<title[^>]*>([\s\S]*?)<\/title>/.exec(body) || [])[1];
      var de = (/<desc[^>]*>([\s\S]*?)<\/desc>/.exec(body) || [])[1];
      if (!epg.chan[cid]) epg.chan[cid] = { id: cid, names: [], list: [] };
      epg.chan[cid].list.push({ s: st, e: et || st + 3600000, t: xtDec(ti) || '未命名节目', d: xtDec(de) });
      epg.count++;
    }
    for (var k in epg.chan) {
      if (!Object.prototype.hasOwnProperty.call(epg.chan, k)) continue;
      epg.chan[k].list.sort(function (x, y) { return x.s - y.s; });
    }
    return epg;
  };
  function epgNormName(s) {
    return String(s || '').toLowerCase()
      .replace(/[\s\-_·・]/g, '')
      .replace(/高清|超清|蓝光|标清|超高清|频道|电视台|电视|广播|hd|sd|uhd|4k|8k|1080p|720p/g, '');
  }
  /* 按 tvg-id → 台名精确 → 台名包含 的顺序匹配 */
  Api.epgMatch = function (epg, chan) {
    if (!epg || !chan || !epg.chan) return null;
    if (chan.tvgId && epg.chan[chan.tvgId]) return epg.chan[chan.tvgId];
    var want = epgNormName(chan.tvgName || chan.name), keys = [], k;
    if (!want) return null;
    for (k in epg.chan) if (Object.prototype.hasOwnProperty.call(epg.chan, k)) keys.push(k);
    var i, j;
    for (i = 0; i < keys.length; i++) {
      var c = epg.chan[keys[i]];
      if (epgNormName(c.id) === want) return c;
      for (j = 0; j < c.names.length; j++) if (epgNormName(c.names[j]) === want) return c;
    }
    for (i = 0; i < keys.length; i++) {
      var c2 = epg.chan[keys[i]], pool = [c2.id].concat(c2.names);
      for (j = 0; j < pool.length; j++) {
        var nn = epgNormName(pool[j]);
        if (nn && nn.length > 1 && (nn.indexOf(want) >= 0 || want.indexOf(nn) >= 0)) return c2;
      }
    }
    return null;
  };
  /* 当前在播 / 下一个 */
  Api.epgNow = function (list, ts) {
    ts = ts || (new Date()).getTime();
    if (!list || !list.length) return null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].s <= ts && list[i].e > ts) return { cur: list[i], next: list[i + 1] || null, idx: i };
    }
    if (list[0].s > ts) return { cur: null, next: list[0], idx: 0 };
    return { cur: list[list.length - 1], next: null, idx: list.length - 1 };
  };
  Api.fmtHM = function (ms) {
    var d = new Date(ms);
    return U.pad2(d.getHours()) + ':' + U.pad2(d.getMinutes());
  };
  /* 相对地址解析 */
  Api.absUrl = function (base, rel) {
    rel = String(rel || '').replace(/^\s+|\s+$/g, '');
    if (!rel) return '';
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(rel)) return rel;
    var m = /^(https?:\/\/[^\/]+)(.*)$/i.exec(String(base || ''));
    if (!m) return rel;
    if (rel.charAt(0) === '/') return m[1] + rel;
    var path = m[2] || '/';
    var idx = path.lastIndexOf('/');
    return m[1] + (idx >= 0 ? path.substring(0, idx + 1) : '/') + rel;
  };
  /* 没有 x-tvg-url 时按常见文件名猜 */
  Api.epgGuess = function (playlistUrl) {
    if (!playlistUrl || !/^https?:\/\//i.test(playlistUrl)) return [];
    var base = String(playlistUrl).replace(/[?#].*$/, '');
    var dir = base.substring(0, base.lastIndexOf('/') + 1);
    return [dir + 'epg.xml', dir + 'xmltv.xml', dir + 'playlist.xml', dir + 'epg/egp.xml'];
  };
  Api.loadEpg = function (url, cb) {
    var ck = 'epg:' + url;
    var hit = cacheGet(ck, 600000);
    if (hit) return cb(null, hit);
    U.getText(Store.fixUrl(url), function (err, text) {
      if (err) return cb(err);
      if (!/<programme|<channel/i.test(String(text || ''))) return cb(new Error('不是 XMLTV 节目单'));
      var epg = Api.parseXMLTV(text);
      if (!epg.count) return cb(new Error('节目单里没有节目'));
      cacheSet(ck, epg);
      cb(null, epg);
    }, { timeout: 20000 });
  };
  /* 依次尝试候选地址 */
  Api.loadEpgAny = function (urls, cb) {
    if (!urls || !urls.length) return cb(new Error('没有节目单地址'));
    var i = 0;
    (function next() {
      if (i >= urls.length) return cb(new Error('节目单加载失败'));
      var u = urls[i++];
      Api.loadEpg(u, function (err, epg) {
        if (err) return next();
        cb(null, epg, u);
      });
    })();
  };

  /* ---------------- 点播：苹果CMS V10 接口 ---------------- */
  Api.joinUrl = function (api, params) {
    var sep = api.indexOf('?') >= 0 ? '&' : '?';
    var q = [];
    for (var k in params) {
      if (!Object.prototype.hasOwnProperty.call(params, k)) continue;
      if (params[k] === null || params[k] === undefined || params[k] === '') continue;
      q.push(k + '=' + encodeURIComponent(params[k]));
    }
    return api + sep + q.join('&');
  };

  /* 内网/本机地址不走转发 */
  function isLocalUrl(u) {
    var m = /^https?:\/\/([^\/:]+)/i.exec(String(u || ''));
    if (!m) return true;
    var h = m[1].toLowerCase();
    if (h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0') return true;
    if (/^10\./.test(h) || /^192\.168\./.test(h) || /^127\./.test(h)) return true;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
    if (/\.local$/.test(h)) return true;
    return false;
  }

  /* 默认转发链（按顺序试，前一个不通换下一个） */
  var PROXIES = [
    'https://api.allorigins.win/raw?url=',
    'https://corsproxy.io/?',
    'https://api.codetabs.com/v1/proxy?quest='
  ];

  function joinProxy(p, u) {
    if (p.indexOf('?') >= 0) return p + encodeURIComponent(u);
    return p.replace(/\/+$/, '') + '/' + u;
  }

  /* 取文本：自带跨域的直接取；否则依次过转发链/自建前缀，任一成功即返回 */
  Api.getAny = function (url, opt, cb) {
    if (typeof opt === 'function') { cb = opt; opt = {}; }
    opt = opt || {};
    var s = Store.settings();
    var conf = String(s.proxy || 'auto');
    var list = [];
    if (conf && conf !== 'auto') {
      list.push(joinProxy(conf, url));          /* 用户指定自建前缀：优先 */
    } else if (!opt.direct && !isLocalUrl(url)) {
      list.push(url);                            /* 先直连（有些接口本身带 CORS） */
      for (var i = 0; i < PROXIES.length; i++) list.push(joinProxy(PROXIES[i], url));
    } else {
      list.push(url);
    }
    var idx = 0, lastErr = null;
    function next() {
      if (idx >= list.length) return cb(lastErr || new Error('请求失败'));
      var u = list[idx++];
      U.getText(u, function (err, text) {
        if (!err && text) return cb(null, text);
        lastErr = err || new Error('接口返回空内容');
        next();
      }, { timeout: 12000 });
    }
    next();
  };

  /* 兼容 CORS 转发服务（如 allorigins 的 {"contents":"..."}）的外壳 */
  function unwrap(text) {
    var s = String(text || '').replace(/^\s+/, '');
    if (s.charAt(0) !== '{') return s;
    try {
      var o = JSON.parse(s);
      if (o && typeof o.contents === 'string') return o.contents;
    } catch (e) { /* 原样返回 */ }
    return s;
  }

  Api.fetch = function (api, params, cb, opt) {
    var url = Store.fixUrl(Api.joinUrl(api, params));
    Api.getAny(url, opt || {}, function (err, text) {
      if (err) return cb(err);
      var s = unwrap(text);
      if (!s) return cb(new Error('接口返回空内容'));
      var data = null;
      if (s.charAt(0) === '{' || s.charAt(0) === '[') {
        try { data = JSON.parse(s); } catch (e) { return cb(new Error('接口返回的 JSON 无法解析')); }
      } else if (s.charAt(0) === '<') {
        var doc = U.parseXML(s);
        if (!doc) return cb(new Error('接口返回的 XML 无法解析'));
        data = { __doc: doc };
      } else {
        return cb(new Error('无法识别接口返回格式'));
      }
      cb(null, data);
    });
  };

  function txt(node, tag) {
    if (!node || !node.getElementsByTagName) return '';
    var n = node.getElementsByTagName(tag)[0];
    if (!n) return '';
    return n.textContent || '';
  }
  function pick(obj, keys) {
    for (var i = 0; i < keys.length; i++) {
      var v = obj[keys[i]];
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return '';
  }

  /* 解析 "线路1$$$线路2" + "第1集$url#第2集$url$$$..." */
  Api.splitPlays = function (from, urls) {
    var froms = String(from || '').split('$$$');
    var list = String(urls || '').split('$$$');
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var eps = [];
      var parts = list[i].split('#');
      for (var j = 0; j < parts.length; j++) {
        var p = String(parts[j]).replace(/^\s+|\s+$/g, '');
        if (!p) continue;
        var k = p.indexOf('$');
        var nm = k >= 0 ? p.substring(0, k) : '';
        var u = k >= 0 ? p.substring(k + 1) : p;
        if (!u) continue;
        eps.push({ name: nm || ('第' + (eps.length + 1) + '集'), url: u });
      }
      if (!eps.length) continue;
      out.push({ name: froms[i] || ('线路' + (i + 1)), eps: eps });
    }
    return out;
  };

  function normalizeItem(o) {
    var plays = [];
    if (o.plays) plays = o.plays;
    else plays = Api.splitPlays(pick(o, ['vod_play_from', 'from']), pick(o, ['vod_play_url', 'url']));
    return {
      id: String(pick(o, ['vod_id', 'id']) || ''),
      name: String(pick(o, ['vod_name', 'name']) || ''),
      pic: String(pick(o, ['vod_pic', 'pic', 'vod_pic_thumb']) || ''),
      remarks: String(pick(o, ['vod_remarks', 'note', 'state']) || ''),
      year: String(pick(o, ['vod_year', 'year']) || ''),
      area: String(pick(o, ['vod_area', 'area']) || ''),
      lang: String(pick(o, ['vod_lang', 'lang']) || ''),
      typeName: String(pick(o, ['vod_class', 'type_name', 'class']) || ''),
      content: String(pick(o, ['vod_content', 'des', 'content']) || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, ''),
      plays: plays
    };
  }

  function parseClasses(data) {
    var out = [];
    if (data.__doc) {
      var tys = data.__doc.getElementsByTagName('ty');
      for (var i = 0; i < tys.length; i++) {
        out.push({ id: String(tys[i].getAttribute('id') || ''), name: (tys[i].textContent || '').replace(/^\s+|\s+$/g, '') });
      }
      return out;
    }
    var arr = data['class'] || data.classes || [];
    for (var j = 0; j < arr.length; j++) {
      var c = arr[j];
      out.push({ id: String(pick(c, ['type_id', 'id']) || ''), name: String(pick(c, ['type_name', 'name']) || '') });
    }
    return out;
  }

  function parseList(data) {
    var items = [];
    if (data.__doc) {
      var vids = data.__doc.getElementsByTagName('video');
      for (var i = 0; i < vids.length; i++) {
        var node = vids[i], plays = [];
        var dds = node.getElementsByTagName('dd');
        for (var k = 0; k < dds.length; k++) {
          var flag = dds[k].getAttribute('flag') || ('线路' + (k + 1));
          var eps = Api.splitPlays(flag, dds[k].textContent);
          /* dd 内可能有多条线路，展开 */
          for (var e = 0; e < eps.length; e++) plays.push(eps[e]);
        }
        items.push(normalizeItem({
          id: txt(node, 'id'),
          name: txt(node, 'name'),
          pic: txt(node, 'pic'),
          remarks: txt(node, 'note') || txt(node, 'state'),
          year: txt(node, 'year'),
          area: txt(node, 'area'),
          lang: txt(node, 'lang'),
          type_name: txt(node, 'type'),
          des: txt(node, 'des'),
          plays: plays
        }));
      }
    } else {
      var list = data.list || [];
      for (var j = 0; j < list.length; j++) items.push(normalizeItem(list[j]));
    }
    return items;
  }

  Api.vodClasses = function (source, cb) {
    var ck = 'cls:' + source.id;
    var hit = cacheGet(ck, 600000);
    if (hit) return cb(null, hit);
    Api.fetch(source.api, { ac: 'list' }, function (err, data) {
      if (err) return cb(err);
      var cls = parseClasses(data);
      /* ac=list 有时直接返回视频列表，没有分类 */
      cacheSet(ck, cls);
      cb(null, cls);
    });
  };

  Api.vodList = function (source, params, cb) {
    var p = { ac: 'videolist', pg: params.pg || 1 };
    if (params.t) p.t = params.t;
    if (params.wd) { p.wd = params.wd; }
    if (params.ids) { p.ids = params.ids; p.ac = 'detail'; }
    var url = Api.joinUrl(source.api, p);
    var ck = 'list:' + source.id + ':' + url;
    var hit = cacheGet(ck, 120000);
    if (hit) return cb(null, hit);
    Api.fetch(source.api, p, function (err, data) {
      if (err) return cb(err);
      var res = {
        list: parseList(data),
        page: Number(pick(data, ['page']) || 0) || (params.pg || 1),
        pagecount: Number(pick(data, ['pagecount', 'page_count']) || 1),
        total: Number(pick(data, ['total']) || 0)
      };
      cacheSet(ck, res);
      cb(null, res);
    });
  };


  /* ---------------- 点播：TVBox 配置（单仓 / 多仓 JSON） ---------------- */
  /* 推荐接口（一键添加用，都是公开苹果CMS JSON 接口） */
  Api.RECOMMEND = [
    { name: '无尽资源②', api: 'https://api.wujinapi.com/api.php/provide/vod/' },
    { name: '1080资源', api: 'https://api.1080zyku.com/inc/api.php/provide/vod/' },
    { name: '量子资源', api: 'https://cj.lziapi.com/api.php/provide/vod/' },
    { name: '电影天堂', api: 'https://caiji.dyttzyapi.com/api.php/provide/vod/' },
    { name: '非凡资源', api: 'https://api.ffzyapi.com/api.php/provide/vod/' },
    { name: '虎牙资源', api: 'https://www.huyaapi.com/api.php/provide/vod/' },
    { name: '红牛资源', api: 'https://www.hongniuzy2.com/api.php/provide/vod/' },
    { name: '光速资源', api: 'https://api.guangsuapi.com/api.php/provide/vod/' },
    { name: '暴风资源', api: 'https://bfzyapi.com/api.php/provide/vod/' },
    { name: '极速资源', api: 'https://jszyapi.com/api.php/provide/vod/' },
    { name: '卧龙资源', api: 'https://collect.wolongzyw.com/api.php/provide/vod/' },
    { name: '天空资源', api: 'https://api.tiankongapi.com/api.php/provide/vod/' },
    { name: '快看资源', api: 'https://kuaikan-api.com/api.php/provide/vod/' },
    { name: '黑木耳', api: 'https://json.heimuer.xyz/api.php/provide/vod/' },
    { name: '360资源', api: 'https://360zy.com/api.php/provide/vod/' },
    { name: '魔都②', api: 'https://www.mdzyapi.com/api.php/provide/vod/' }
  ];

  Api.vodSrcs = [];     /* 展开后的可用站点列表（应用各页面统一从这里取） */
  Api.vodErr = '';      /* 源配置读取失败时的提示 */
  Api.vodStats = {};    /* 每个配置源的站点统计 */
  Api.vodLives = {};    /* 每个配置源里 lives[] 解析出的直播源 */
  Api.vodAll = {};      /* 每个配置源解析出的全部站点（含不可用，带原因） */

  Api.isConfigSource = function (s) {
    if (!s) return false;
    if (s.type === 'tvbox' || s.type === 'json') return true;
    var u = String(s.url || s.api || s.apiUrl || '');
    return /\.json(\?|#|$)/i.test(u);
  };

  /* 从一个 TVBox 配置对象里挑出能直接用的 CMS 站点（type 0=XML / 1=JSON） */
  function tvboxStat(arr) {
    var st = { total: 0, cms: 0, spider: 0, drpy: 0, other: 0, names: [] };
    for (var i = 0; i < arr.length; i++) {
      var o = arr[i] || {}, api = String(o.api || '');
      var t = (o.type === undefined || o.type === null) ? 1 : Number(o.type);
      st.total++;
      if ((t === 0 || t === 1) && /^https?:\/\//i.test(api)) st.cms++;
      else if (t === 3 && /^csp_/i.test(api)) { st.spider++; if (st.names.length < 3) st.names.push(String(o.name || o.key || '')); }
      else if (t === 3) { st.drpy++; if (st.names.length < 3) st.names.push(String(o.name || o.key || '')); }
      else st.other++;
    }
    return st;
  }

  /* 列出配置里的全部站点，并标注能否在浏览器里直连使用 */
  Api.tvboxAll = function (cfg) {
    var arr = (cfg && (cfg.sites || cfg.site)) || [], out = [];
    for (var i = 0; i < arr.length; i++) {
      var o = arr[i] || {}, api = String(o.api || '');
      var t = (o.type === undefined || o.type === null) ? 1 : Number(o.type);
      var ok = (t === 0 || t === 1) && /^https?:\/\//i.test(api);
      var why = ok ? ('CMS 接口（type ' + t + '）')
        : (/^csp_/i.test(api) ? '安卓加固爬虫（dex + arm 原生库），只能在安卓端运行'
          : (t === 3 ? 'type 3 爬虫（js），需要 TVBox 引擎' : ('type ' + t + '，接口不是 http 地址')));
      out.push({
        key: String(o.key || ('s' + i)),
        name: String(o.name || ('站点' + (i + 1))),
        api: api,
        type: t,
        usable: ok ? 1 : 0,
        kind: ok ? 'cms' : '',
        why: why
      });
    }
    return out;
  };

  Api.parseTvbox = function (cfg, parentId) {
    var out = [], i, arr;
    if (!cfg || typeof cfg !== 'object') return out;
    arr = cfg.sites || cfg.site || [];
    if (!arr || !arr.length) return out;
    for (i = 0; i < arr.length; i++) {
      var o = arr[i] || {};
      var api = String(o.api || '');
      var key0 = String(o.key || ('s' + i));
      if (!/^https?:\/\//i.test(api)) continue;   /* csp_ 爬虫是安卓加固包，浏览器里跑不了 */
      var t = (o.type === undefined || o.type === null) ? 1 : Number(o.type);
      if (t !== 0 && t !== 1) continue;
      var key = key0;
      out.push({
        id: 'tb:' + parentId + ':' + key,
        name: String(o.name || ('站点' + (i + 1))),
        api: api,
        type: 'cms',
        searchable: (o.searchable === 0 || o.searchable === false) ? 0 : 1,
        parent: parentId
      });
    }
    return out;
  };

  function fetchJson(url, cb) {
    Api.getAny(Store.fixUrl(url), { direct: 1 }, function (err, text) {
      if (err) return cb(err);
      var t = unwrap(text);
      if (!t) return cb(new Error('配置内容为空'));
      var d = null;
      try { d = JSON.parse(t); } catch (e) {
        return cb(new Error('不是合法 JSON（' + t.substring(0, 40).replace(/\s+/g, ' ') + '…）'));
      }
      cb(null, d);
    });
  }

  function tvboxLives(cfg, parentId) {
    var arr = (cfg && cfg.lives) || [], out = [];
    for (var i = 0; i < arr.length; i++) {
      var l = arr[i] || {}, u = String(l.url || '');
      if (!/^https?:\/\//i.test(u)) continue;
      out.push({ id: 'tbl:' + parentId + ':' + i, name: String(l.name || ('直播源' + (i + 1))), type: 'url', url: u });
    }
    return out;
  }

  Api.expandTvbox = function (source, cb) {
    var url = String(source.url || source.api || '');
    var ck = 'tb:' + url;
    var hit = cacheGet(ck, 600000);
    if (hit) return cb(null, hit);
    fetchJson(url, function (err, cfg) {
      if (err) return cb(err);
      var out = Api.parseTvbox(cfg, source.id);
      var pack = { list: out, all: Api.tvboxAll(cfg), stats: tvboxStat((cfg && cfg.sites) || []), lives: tvboxLives(cfg, source.id) };
      if (out.length) { cacheSet(ck, pack); return cb(null, pack); }
      /* 多仓：urls 里再取第一个子配置 */
      var urls = cfg && (cfg.urls || cfg.URLs);
      if (urls && urls.length) {
        var sub = String(urls[0] || '');
        if (!/^https?:\/\//i.test(sub)) {
          var m = url.match(/^(https?:\/\/[^\/]+)/i);
          if (m && sub.charAt(0) === '/') sub = m[1] + sub;
        }
        return fetchJson(sub, function (e2, c2) {
          if (e2) return cb(e2);
          var o2 = Api.parseTvbox(c2, source.id);
          var p2 = { list: o2, all: Api.tvboxAll(c2), stats: tvboxStat((c2 && c2.sites) || []), lives: tvboxLives(c2, source.id) };
          cacheSet(ck, p2);
          cb(null, p2);
        });
      }
      cacheSet(ck, pack);
      cb(null, pack);
    });
  };

  Api.tvboxAllOf = function (parentId) {
    var arr = Api.vodAll[parentId] || [], out = [];
    for (var i = 0; i < arr.length; i++) out.push(arr[i]);
    return out;
  };

  /* 把统计结果变成一句人话 */
  Api.tvboxWhy = function (st) {
    if (!st || !st.total) return '配置里没有 sites 列表';
    var parts = [];
    if (st.spider) parts.push(st.spider + ' 个 csp_ 爬虫型（type 3，需要 TVBox 内置 jar 引擎）');
    if (st.drpy) parts.push(st.drpy + ' 个 drpy js 爬虫（type 3）');
    if (st.other) parts.push(st.other + ' 个其他类型');
    return '共 ' + st.total + ' 个站点，其中 ' + parts.join('、') + '，可用 0 个';
  };

  /* 把设置里的源（含 TVBox 配置）展开成实际可请求的站点，顺序保持不变 */
  Api.refreshVod = function (cb) {
    var raw = Store.vodSources(), out = [], failed = [], i = 0;
    function next() {
      if (i >= raw.length) {
        Api.vodSrcs = out;
        Api.vodErr = failed.length ? (failed[0].name + '：' + failed[0].msg) : '';
        if (cb) cb(failed);
        return;
      }
      var s = raw[i++];
      if (s.type === 'alist') {
        failed.push({ name: s.name, msg: 'Alist 源已不再支持，请用 TVBox 配置 JSON 或苹果CMS 接口' });
        next();
        return;
      }
      if (Api.isConfigSource(s)) {
        Api.expandTvbox(s, function (err, pack) {
          if (err) failed.push({ name: s.name, msg: err.message });
          else {
            Api.vodStats[s.id] = pack.stats;
            Api.vodLives[s.id] = pack.lives;
            for (var k = 0; k < pack.list.length; k++) out.push(pack.list[k]);
            if (!pack.list.length) failed.push({ name: s.name, msg: Api.tvboxWhy(pack.stats) });
          }
          next();
        });
      } else {
        if (s.api || s.url) out.push({ id: s.id, name: s.name, api: s.api || s.url, type: 'cms', searchable: 1, parent: '' });
        next();
      }
    }
    next();
  };

  Api.findVod = function (id) {
    for (var i = 0; i < Api.vodSrcs.length; i++) if (Api.vodSrcs[i].id === id) return Api.vodSrcs[i];
    return null;
  };

  Api.vodSitesOf = function (parentId) {
    var out = [];
    for (var i = 0; i < Api.vodSrcs.length; i++) if (Api.vodSrcs[i].parent === parentId) out.push(Api.vodSrcs[i]);
    return out;
  };

  global.Api = Api;
})(window);
