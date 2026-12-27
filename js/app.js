/* CatTV for webOS 3.0 - 主程序（ES5） */
(function (global) {
  'use strict';

  var $ = U.$, $$ = U.$$;

  var App = { page: 'home', params: {} };
  var S = {
    home: { item: null, src: null, clsId: '' },
    live: { srcId: '', data: null, group: '', chans: [], epg: null, epgErr: '', epgKey: '', epgLoading: false },
    vod: { srcId: '', classes: [], clsId: '', items: [], page: 1, pagecount: 1, loading: false, item: null, line: 0, path: '/' },
    search: { q: '', items: [] }
  };

  /* 展开后的点播站点（含 TVBox 配置里的各个站点），统一入口 */
  function vodSrcs() { return global.Api.vodSrcs || []; }

  /* =========================== 基础 =========================== */
  function fitStage() {
    var st = $('#stage');
    var k = Math.min(global.innerWidth / 1920, global.innerHeight / 1080);
    if (k > 0 && k < 0.999) {
      st.style.webkitTransform = 'scale(' + k + ')';
      st.style.transform = 'scale(' + k + ')';
    } else {
      st.style.webkitTransform = 'none';
      st.style.transform = 'none';
    }
  }

  function updateClock() {
    var d = new Date();
    var el = $('#clock');
    if (el) el.textContent = U.pad2(d.getHours()) + ':' + U.pad2(d.getMinutes());
  }

  function focusFirst(root, sel) {
    root = root || $('#p-' + App.page);
    if (!root) return;
    var els = U.$$(sel || '.f', root).filter(function (e) {
      var r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    if (els.length) Nav.focus(els[0], true);
  }

  function focusFirstOK(root) {
    if (!root) return false;
    var els = U.$$('.f', root).filter(function (e) {
      var r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    if (!els.length) return false;
    Nav.focus(els[0], true);
    return true;
  }

  function refreshNav() {
    $$('.nav-item').forEach(function (b) {
      if (b.getAttribute('data-page') === App.page) b.classList.add('active');
      else b.classList.remove('active');
    });
  }

  /* =========================== 路由 =========================== */
  App.show = function (name, params) {
    params = params || {};
    var screen = $('#p-' + name);
    if (!screen) return;
    $$('.screen').forEach(function (s) { s.classList.remove('on'); });
    screen.classList.add('on');
    App.page = name;
    App.params = params;
    document.body.className = (name === 'home' ? '' : 'solid');
    $('#topbar').style.display = (name === 'detail') ? 'none' : '';
    refreshNav();
    screen.scrollTop = 0;
    var fn = Pages[name];
    if (fn) fn(params);
  };

  App.back = function () {
    if (Modal.isOpen()) { Modal.close(); return; }
    if (Player.isOpen()) { Player.close(); return; }
    if (App.page === 'detail') { App.show(vodSrcs().length ? 'vod' : 'home'); return; }
    if (App.page === 'home') { try { global.close(); } catch (e) { } return; }
    App.show('home');
  };

  /* =========================== 通用组件 =========================== */
  function posterCard(item, opt) {
    opt = opt || {};
    var cls = 'f poster' + (opt.del ? ' showdel' : '');
    var h = '<div class="' + cls + '" data-act="' + (opt.act || 'item') + '" data-id="' + U.esc(item.id || '') + '"' +
      (opt.data ? ' ' + opt.data : '') + '>';
    h += '<div class="picbox' + (item.pic ? '' : ' noimg') + '">';
    if (item.pic) h += U.img(item.pic, item.name, '');
    h += '<div class="ph">' + U.esc(item.name) + '</div>';
    if (item.remarks) h += '<div class="tag">' + U.esc(item.remarks) + '</div>';
    if (opt.del) {
      h += '<div class="f del" data-act="' + opt.del + '" data-key="' + U.esc(item.key) + '">✕</div>';
    }
    if (opt.progress) {
      h += '<div class="progress"><i style="width:' + U.esc(String(opt.progress)) + '%"></i></div>';
    }
    h += '</div><div class="name">' + U.esc(item.name) + '</div></div>';
    return h;
  }

  function chInner(c) {
    var logo = '';
    if (c.logo) logo = U.img(c.logo, c.name, 'logo');
    else logo = '<div class="logo ph2">' + U.esc(String(c.name || '?').substring(0, 1)) + '</div>';
    var epg = c.__epg ? '<div class="epgtxt">' + U.esc(c.__epg) + '</div>' : '';
    return logo + '<div class="tx"><div class="t">' + U.esc(c.name) + '</div>' + epg + '</div>' +
      '<div class="num">' + (c.num || '') + '</div>';
  }

  /* =========================== 弹层 =========================== */
  var Modal = {
    el: null, open_: false, onClose: null, prevFocus: null,
    init: function () { this.el = $('#modal'); },
    isOpen: function () { return this.open_; },

    open: function (html, opt) {
      if (!this.open_) this.prevFocus = document.activeElement;
      opt = opt || {};
      $('#modalCard').innerHTML = html;
      this.el.classList.add('on');
      this.open_ = true;
      this.onClose = opt.onClose || null;
      Nav.setScope($('#modalCard'));
      var first = $('#modalCard .f');
      if (first) Nav.focus(first, true);
    },
    close: function () {
      this.el.classList.remove('on');
      this.open_ = false;
      Nav.setScope(null);
      if (this.onClose) { var f = this.onClose; this.onClose = null; f(); }
      var pf = this.prevFocus;
      this.prevFocus = null;
      if (pf && document.body.contains(pf)) { try { pf.focus(); } catch (e) { } }
    }
  };

  /* =========================== 软键盘 =========================== */
  var KB = {
    title: '', value: '', upper: false, done: null, mode: 'text',
    rows: [
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '_'],
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '.', '/'],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ':', '@'],
      ['z', 'x', 'c', 'v', 'b', 'n', 'm', '?', '=', '&', '%', '~']
    ],
    open: function (title, value, cb) {
      this.title = title || '输入';
      this.value = value || '';
      this.done = cb;
      this.render();
    },
    render: function () {
      var h = '<div class="modal-title">' + U.esc(this.title) + '</div>';
      h += '<div class="modal-desc">方向键移动，确定键输入；本键盘支持英文/数字与常用符号</div>';
      h += '<div class="kb-input" id="kbInput">' + U.esc(this.value) + '<span class="cur"></span></div>';
      var rows = this.rows, i, j;
      for (i = 0; i < rows.length; i++) {
        h += '<div class="kb-row">';
        for (j = 0; j < rows[i].length; j++) {
          var k = rows[i][j];
          var show = this.upper ? k.toUpperCase() : k;
          h += '<div class="f kb-key" data-act="kb-key" data-k="' + U.esc(k) + '">' + U.esc(show) + '</div>';
        }
        h += '</div>';
      }
      h += '<div class="kb-row">' +
        '<div class="f kb-key wide" data-act="kb-space">空格</div>' +
        '<div class="f kb-key wide" data-act="kb-case">' + (this.upper ? '小写' : '大写') + '</div>' +
        '<div class="f kb-key wide" data-act="kb-back">退格</div>' +
        '<div class="f kb-key wide" data-act="kb-clear">清空</div>' +
        '<div class="f kb-key wide" data-act="kb-cancel">取消</div>' +
        '<div class="f kb-key wide prim" data-act="kb-done">完成</div>' +
        '</div>';
      Modal.open(h);
      var inp = $('#kbInput');
      if (inp) inp.scrollLeft = 9999;
    },
    input: function (ch) {
      if (this.value.length > 800) return;
      this.value += this.upper ? ch.toUpperCase() : ch;
      var inp = $('#kbInput');
      if (inp) { inp.innerHTML = U.esc(this.value) + '<span class="cur"></span>'; inp.scrollLeft = 9999; }
    },
    backspace: function () {
      this.value = this.value.substring(0, this.value.length - 1);
      var inp = $('#kbInput');
      if (inp) { inp.innerHTML = U.esc(this.value) + '<span class="cur"></span>'; inp.scrollLeft = 9999; }
    }
  };

  /* =========================== 播放器 =========================== */
  var Player = {
    el: null, video: null, open_: false, mode: 'vod',
    title: '', sub: '', list: [], index: 0, ctx: {},
    overlay: false, timer: null, digits: '', digitTimer: null,
    saveTick: 0,

    init: function () {
      this.el = $('#player');
      this.video = $('#video');
      var self = this;
      try {
        this.video.setAttribute('autoplay', '');
        this.video.setAttribute('preload', 'auto');
      } catch (e0) { }
      U.on(this.video, 'error', function () { self.onError(); });
      /* 缓冲提示只在"真的卡住"时出现：时间轴还在走 / 已有可播数据 / 已暂停，一律不提示，
         避免首帧后解码器短暂 underrun 被误报成"缓冲中" */
      U.on(this.video, 'waiting', function () {
        if (self._wt) { clearTimeout(self._wt); self._wt = null; }
        var ct0 = self.video.currentTime || 0;
        self._wt = setTimeout(function () {
          self._wt = null;
          var v = self.video;
          if (!v || v.paused || v.ended) return;
          if ((v.currentTime || 0) > ct0 + 0.12) return;
          if (v.readyState >= 3) return;
          self.setState('缓冲中…');
          /* 真卡死超过 6 秒：静默重连一次（每个频道每次打开只重试一次，避免死链循环） */
          if (!self._retryTried) {
            self._retryTried = true;
            setTimeout(function () {
              var v2 = self.video;
              if (!v2 || v2.paused || v2.ended) return;
              if (v2.readyState >= 3) return;
              if ((v2.currentTime || 0) > ct0 + 0.12) return;
              try { v2.src = self._curUrl || self.video.currentSrc || v2.src; v2.play(); } catch (e9) { }
            }, 6000);
          }
        }, 1200);
      });
      U.on(this.video, 'playing', function () {
        if (self._wt) { clearTimeout(self._wt); self._wt = null; }
        if (!self._tCounted && self._t0) {
          self._tCounted = true;
          self.lastStartMs = (new Date()).getTime() - self._t0;
          try { global.lastStartMs = self.lastStartMs; } catch (e5) { }
        }
        self.setState('');
        if (self._pendingHint) { var ph = self._pendingHint; self._pendingHint = ''; self.hint(ph, 1600); }
        self.hideOverlayLater();
      });
      U.on(this.video, 'canplay', function () {
        if (self._wt) { clearTimeout(self._wt); self._wt = null; }
        self.setState('');
      });
      U.on(this.video, 'loadedmetadata', function () { self.onMeta(); });
      U.on(this.video, 'ended', function () { self.onEnded(); });
      U.on(this.video, 'timeupdate', function () {
        self.onTime();
        /* 画面在推进就撤掉"缓冲中…"，避免残留 */
        var sp = $('#playerState');
        if (sp && sp.classList.contains('on') && sp.textContent.indexOf('缓冲') >= 0 && !self.video.paused) self.setState('');
      });
      U.on(this.video, 'progress', function () {
        var v = self.video;
        if (!v.paused && v.readyState >= 3) {
          var sp = $('#playerState');
          if (sp && sp.classList.contains('on') && sp.textContent.indexOf('缓冲') >= 0) self.setState('');
        }
      });
    },

    isOpen: function () { return this.open_; },

    hideUnder: function () {
      var a = $('#pages'), b = $('#topbar');
      if (a) a.style.visibility = 'hidden';
      if (b) b.style.visibility = 'hidden';
    },
    showUnder: function () {
      var a = $('#pages'), b = $('#topbar');
      if (a) a.style.visibility = '';
      if (b) b.style.visibility = '';
    },

    setState: function (msg) {
      var s = $('#playerState');
      if (!s) return;
      if (msg) { s.textContent = msg; s.classList.add('on'); }
      else s.classList.remove('on');
    },

    hint: function (msg, ms) {
      var h = $('#playerHint');
      if (!h) return;
      h.textContent = msg;
      h.classList.add('on');
      if (this._hintT) clearTimeout(this._hintT);
      var self = this;
      this._hintT = setTimeout(function () { h.classList.remove('on'); }, ms || 1200);
    },

    /* ---- 打开点播 ---- */
    openVod: function (item, line, epIndex, histKey) {
      var plays = item.plays || [];
      if (!plays.length) { U.toast('该影片没有可播放地址'); return; }
      line = Math.min(line || 0, plays.length - 1);
      var eps = plays[line].eps;
      this.mode = 'vod';
      this.title = item.name;
      this.sub = plays[line].name;
      this.list = eps;
      this.index = Math.min(epIndex || 0, eps.length - 1);
      this.ctx = { item: item, line: line, histKey: histKey || ('vod:' + S.vod.srcId + ':' + item.id) };
      this.open_ = true;
      this.el.classList.add('on');
      this.hideUnder();
      this.renderTop();
      this.renderBottom();
      this.playIndex(this.index, true);
    },

    /* ---- 打开直播 ---- */
    openLive: function (channels, index, srcId, groupName) {
      this.mode = 'live';
      this.list = channels;
      this.index = Math.max(0, index || 0);
      this.ctx = { srcId: srcId, group: groupName || '' };
      this.open_ = true;
      this.el.classList.add('on');
      this.hideUnder();
      this.playIndex(this.index, true);
    },

    playIndex: function (i, resetTime) {
      this._t0 = (new Date()).getTime();
      this._tCounted = false;
      this._retryTried = false;
      if (i < 0) i = 0;
      if (i >= this.list.length) i = this.list.length - 1;
      this.index = i;
      var it = this.list[i] || {};
      var url = Store.fixUrl(it.url || '');
      this.title = this.mode === 'live' ? (it.name || '') : this.ctx.item.name;
      var epgLine = '';
      if (this.mode === 'live') {
        var t0 = epgTextFor(it, (new Date()).getTime());
        if (t0) epgLine = ' · ' + t0;
      }
      this.sub = this.mode === 'live' ? ((it.group || this.ctx.group || '') + epgLine) : this.list.length + ' 集 · ' + (it.name || '');
      this.renderTop();
      this.setState(this.mode === 'live' ? '' : '正在加载…');
      var self = this;
      try {
        /* 直播：直接换地址、立刻 play，中间不 pause、不 load，避免多一次连接和重新缓冲 */
        this.video.autoplay = true;
        this.video.src = url;
        var pr = this.video.play();
        if (pr && pr['catch']) {
          pr['catch'](function () {
            self.setState('按“确定”键开始播放');
            self.showOverlay();
          });
        }
      } catch (e) { }
      if (resetTime) this.overlay = false;
      this.applyOverlay();
      this.saveHistory(true);
      if (this.mode === 'live') {
        this._pendingHint = '第 ' + (it.num || (i + 1)) + ' 台 · ' + (it.name || '');
      } else { this._pendingHint = ''; }
    },

    onMeta: function () {
      this.setState('');
      if (this.mode === 'vod') {
        var dur = this.video.duration || 0;
        var pos = this.ctx.resume || 0;
        if (pos > 5 && pos < dur - 10) { try { this.video.currentTime = pos; } catch (e) { } }
        this.ctx.resume = 0;
      }
      this.renderBottom();
    },

    onError: function () {
      var src = this.video.currentSrc || this.video.src || '';
      var msg = '无法播放该地址';
      if (/^rtp:/i.test(src) || /^udp:/i.test(src)) msg = 'RTP/UDP 组播无法直接播放，请在设置里填写“RTP→HTTP 前缀”';
      else if (/\.ts(\?|$)/i.test(src)) msg = 'MPEG-TS 直连无法播放，请用 rtp2httpd / ffmpeg 转成 HLS(m3u8)';
      else if (/\.m3u8/i.test(src)) msg = 'HLS 加载失败：地址不可达或服务未启动';
      this.setState(msg + '\n按返回键退出');
      this.renderTop();
    },

    onEnded: function () {
      if (this.mode === 'vod' && Store.settings().autoplayNext && this.index < this.list.length - 1) {
        this.playIndex(this.index + 1, true);
      } else {
        this.showOverlay();
      }
    },

    onTime: function () {
      if (this.mode !== 'vod') return;
      this.saveTick++;
      if (this.saveTick % 5 === 0) this.saveHistory(false);
      if (!this.overlay) return;
      var v = this.video;
      var d = v.duration || 0, c = v.currentTime || 0;
      var fill = $('#pFill'), knob = $('#pKnob'), tc = $('#pTimeNow');
      if (fill) fill.style.width = (d ? (c / d * 100) : 0) + '%';
      if (knob) knob.style.left = (d ? (c / d * 100) : 0) + '%';
      if (tc) tc.textContent = U.fmtTime(c);
      var td = $('#pTimeAll');
      if (td) td.textContent = U.fmtTime(d);
    },

    saveHistory: function (force) {
      var it = this.list[this.index] || {};
      if (this.mode === 'vod') {
        var item = this.ctx.item;
        Store.addHistory({
          key: this.ctx.histKey,
          kind: 'vod',
          name: item.name,
          pic: item.pic,
          sub: (this.list.length > 1 ? (it.name || '') : ''),
          srcId: S.vod.srcId,
          itemId: item.id,
          line: this.ctx.line,
          ep: this.index,
          position: Math.floor(this.video.currentTime || 0),
          duration: Math.floor(this.video.duration || 0)
        });
      } else {
        Store.addHistory({
          key: 'live:' + this.ctx.srcId + ':' + (it.id || it.name),
          kind: 'live',
          name: it.name,
          pic: it.logo || '',
          sub: it.group || '',
          srcId: this.ctx.srcId,
          chId: it.id,
          num: it.num,
          position: 0,
          duration: 0
        });
      }
    },

    renderTop: function () {
      var t = $('#playerTop');
      var sub = this.mode === 'live' ? (this.sub ? '直播 · ' + this.sub : '直播') : ('点播 · ' + this.sub);
      t.innerHTML = '<div class="pt-title">' + U.esc(this.title || '') + '</div>' +
        '<div class="pt-sub">' + U.esc(sub) + '</div>';
    },

    renderBottom: function () {
      var b = $('#playerBottom');
      if (this.mode === 'live') {
        b.innerHTML = '<div class="pctl">' +
          '<button class="f pbtn" data-act="p-chlist">频道列表</button>' +
          '<button class="f pbtn" data-act="p-prev">上一台</button>' +
          '<button class="f pbtn" data-act="p-next">下一台</button>' +
          '<button class="f pbtn" data-act="p-close">退出</button>' +
          '<div class="ptime right" style="margin-left:auto">数字键可直接跳台</div>' +
          '</div>';
        return;
      }
      var v = this.video;
      b.innerHTML = '<div class="pbar-row">' +
        '<div class="ptime" id="pTimeNow">' + U.fmtTime(v.currentTime || 0) + '</div>' +
        '<div class="f pbar" data-act="p-bar"><div class="pfill" id="pFill" style="width:0%"></div>' +
        '<div class="pknob" id="pKnob" style="left:0%"></div></div>' +
        '<div class="ptime right" id="pTimeAll">' + U.fmtTime(v.duration || 0) + '</div>' +
        '</div>' +
        '<div class="pctl">' +
        '<button class="f pbtn" data-act="p-pp">' + (v.paused ? '▶ 播放' : '❚❚ 暂停') + '</button>' +
        '<button class="f pbtn" data-act="p-back10">« 10 秒</button>' +
        '<button class="f pbtn" data-act="p-fwd10">10 秒 »</button>' +
        '<button class="f pbtn" data-act="p-prev">上一集</button>' +
        '<button class="f pbtn" data-act="p-next">下一集</button>' +
        '<button class="f pbtn" data-act="p-panel">选集</button>' +
        '<button class="f pbtn" data-act="p-close">退出</button>' +
        '<div class="ptime right" style="margin-left:auto">' + (this.index + 1) + ' / ' + this.list.length + '</div>' +
        '</div>';
    },

    applyOverlay: function () {
      var t = $('#playerTop'), b = $('#playerBottom');
      if (this.overlay) { t.classList.add('show'); b.classList.add('show'); }
      else { t.classList.remove('show'); b.classList.remove('show'); }
    },

    showOverlay: function () {
      this.overlay = true;
      this.renderBottom();
      this.applyOverlay();
      this.onTime();
      var btn = $('#playerBottom .pbtn');
      Nav.setScope($('#playerBottom'));
      if (btn) Nav.focus(btn, true);
      this.hideOverlayLater();
    },

    hideOverlay: function () {
      this.overlay = false;
      this.applyOverlay();
      var p = $('#playerPanel');
      if (p) p.classList.remove('on');
      Nav.setScope(null);
    },

    hideOverlayLater: function () {
      var self = this;
      if (this.timer) clearTimeout(this.timer);
      if (!this.overlay) return;
      this.timer = setTimeout(function () {
        /* 选集/频道列表/节目单面板还开着，就别自动收 */
        var pn = $('#playerPanel');
        if (pn && pn.classList.contains('on')) { self.hideOverlayLater(); return; }
        self.hideOverlay();
      }, 10000);
    },

    toggle: function () {
      if (this.video.paused) { try { this.video.play(); } catch (e) { } }
      else { try { this.video.pause(); } catch (e) { } }
      this.showOverlay();
      this.renderBottom();
    },

    seek: function (delta) {
      var d = this.video.duration || 0;
      if (!d) return;
      var t = U.clamp((this.video.currentTime || 0) + delta, 0, d - 1);
      try { this.video.currentTime = t; } catch (e) { }
      this.hint((delta > 0 ? '» ' : '« ') + U.fmtTime(t), 900);
    },

    openPanel: function () {
      var p = $('#playerPanel');
      if (this.mode === 'live') return this.openChList();
      var h = '<div class="sec-title" style="padding:0 0 16px"><i></i>选集</div><div class="eps" style="padding:0">';
      for (var i = 0; i < this.list.length; i++) {
        h += '<div class="f ep' + (i === this.index ? ' now' : '') + '" data-act="p-ep" data-i="' + i + '">' +
          U.esc(this.list[i].name || ('第' + (i + 1) + '集')) + '</div>';
      }
      h += '</div>';
      var plays = (this.ctx.item && this.ctx.item.plays) || [];
      if (plays.length > 1) {
        h += '<div class="sec-title" style="padding:24px 0 10px"><i></i>线路</div><div class="lines" style="padding:0">';
        for (var j = 0; j < plays.length; j++) {
          h += '<div class="f line-chip' + (j === this.ctx.line ? ' active' : '') + '" data-act="p-line" data-i="' + j + '">' +
            U.esc(plays[j].name) + '</div>';
        }
        h += '</div>';
      }
      h += '<div style="margin-top:20px"><button class="f pbtn" data-act="p-panel-close">关闭面板</button></div>';
      p.innerHTML = h;
      p.classList.add('on');
      this.overlay = true;
      this.applyOverlay();
      Nav.setScope(p);
      var f = $('#playerPanel .f');
      if (f) Nav.focus(f, true);
      this.hideOverlayLater();
    },

    epgNowText: function (c) {
      if (!S.live.epg || !c) return '';
      var m = Api.epgMatch(S.live.epg, c);
      if (!m || !m.list.length) return '';
      var n = Api.epgNow(m.list);
      if (!n) return '';
      if (n.cur) return Api.fmtHM(n.cur.s) + ' ' + n.cur.t;
      if (n.next) return Api.fmtHM(n.next.s) + ' ' + n.next.t;
      return '';
    },

    /* 播放器里看本台节目单 */
    openChEpg: function (i) {
      var p = $('#playerPanel'), self = this;
      this.panelMode = 'cepg';
      var ch = this.list[i || 0];
      var h = '<div class="sec-title" style="padding:0 0 16px"><i></i>' + U.esc(ch ? ch.name : '') + ' · 节目单</div>';
      var m = (S.live.epg && ch) ? Api.epgMatch(S.live.epg, ch) : null;
      if (!m || !m.list.length) {
        h += '<div class="pdesc">这个台没有节目单数据（节目单没加载，或台名/tvg-id 对不上）。</div>';
      } else {
        var n = Api.epgNow(m.list);
        h += '<div class="pdesc">共 ' + m.list.length + ' 档' + (n && n.cur ? '，正在播：' + U.esc(n.cur.t) : '') + '</div>';
        h += '<div class="epg-list" style="max-height:520px">';
        for (var j = 0; j < m.list.length; j++) {
          var it = m.list[j], isNow = n && n.cur && it === n.cur;
          h += '<div class="f epg-row' + (isNow ? ' now' : '') + '">' +
            '<div class="etime">' + Api.fmtHM(it.s) + '<span class="sep">-</span>' + Api.fmtHM(it.e) + '</div>' +
            '<div class="etitle">' + U.esc(it.t) + (isNow ? '<span class="live-badge">正在播</span>' : '') + '</div></div>';
        }
        h += '</div>';
      }
      h += '<div style="margin-top:16px"><button class="f pbtn" data-act="p-chlist">返回频道列表</button>' +
        '<button class="f pbtn" data-act="p-panel-close">关闭面板</button></div>';
      p.innerHTML = h;
      p.classList.add('on');
      this.overlay = true;
      this.applyOverlay();
      Nav.setScope(p);
      var cur = $('#playerPanel .epg-row.now');
      var f = $('#playerPanel .epg-row');
      if (f) Nav.focus(cur || f, true);
      if (cur && cur.scrollIntoView) { try { cur.scrollIntoView(false); } catch (e) { } }
      this.keepPanelAlive();
    },

    openChList: function (page) {
      var p = $('#playerPanel');
      this.panelMode = 'chlist';
      var PER = 20, total = this.list.length, pages = Math.max(1, Math.ceil(total / PER));
      if (page == null) page = this.chPage || 0;
      page = U.clamp(page, 0, pages - 1);
      this.chPage = page;
      var from = page * PER, to = Math.min(total, from + PER);
      var h = '<div class="sec-title" style="padding:0 0 10px"><i></i>频道列表　' +
        '<span class="pgind">第 ' + (page + 1) + '/' + pages + ' 页 · 共 ' + total + ' 台</span></div>';
      h += '<div class="pdesc">' + (pages > 1 ? '左右键翻页（每页 20 台），上下选台，确定换台' : '上下选台，确定换台') + '</div>';
      h += '<div class="eps" style="padding:0">';
      for (var i = from; i < to; i++) {
        var c = this.list[i];
        var nw = this.epgNowText(c);
        h += '<div class="f ep chrow' + (i === this.index ? ' now' : '') + '" data-act="p-ch" data-i="' + i + '">' +
          '<span class="cn">' + U.esc((c.num ? c.num + '  ' : '') + c.name) + '</span>' +
          (nw ? '<span class="cp">' + U.esc(nw) + '</span>' : '') + '</div>';
      }
      h += '</div><div style="margin-top:20px">' +
        (pages > 1 ? '<button class="f pbtn" data-act="p-chprev">‹ 上一页</button>' +
          '<button class="f pbtn" data-act="p-chnext">下一页 ›</button>' : '') +
        '<button class="f pbtn" data-act="p-epg" data-i="' + this.index + '">本台节目单</button>' +
        '<button class="f pbtn" data-act="p-panel-close">关闭面板</button></div>';
      p.innerHTML = h;
      p.classList.add('on');
      this.overlay = true;
      this.applyOverlay();
      Nav.setScope(p);
      var f = $('#playerPanel .f');
      if (f) Nav.focus(f, true);
      this.keepPanelAlive();
    },

    /* 面板开着时持续续命，绝不自动关 */
    keepPanelAlive: function () {
      this.overlay = true;
      this.applyOverlay();
      this.hideOverlayLater();
    },

    channelJump: function (num) {
      for (var i = 0; i < this.list.length; i++) {
        if (Number(this.list[i].num) === num) { this.playIndex(i, true); return true; }
      }
      return false;
    },

    key: function (code, name) {
      /* 面板打开时交给焦点导航 */
      var panel = $('#playerPanel');
      if (panel && panel.classList.contains('on')) {
        if (name === 'back') { this.hideOverlay(); return true; }
        this.keepPanelAlive();   /* 在面板里操作就一直不自动关 */
        /* 频道列表：焦点在某个台上时，左右 = 翻页（每页 20 台） */
        if (this.panelMode === 'chlist' && (name === 'left' || name === 'right')) {
          var ae = document.activeElement;
          if (ae && ae.getAttribute && ae.getAttribute('data-act') === 'p-ch' && this.list.length > 20) {
            var pages2 = Math.ceil(this.list.length / 20);
            var np = U.clamp((this.chPage || 0) + (name === 'right' ? 1 : -1), 0, pages2 - 1);
            if (np !== this.chPage) { this.openChList(np); return true; }
            return true;
          }
        }
        return false;
      }
      if (this.overlay) {
        if (name === 'back') { this.hideOverlay(); return true; }
        return false; /* 让导航键在按钮间移动 */
      }
      if (name === 'back') { this.close(); return true; }
      if (code >= 48 && code <= 57) {
        var self = this;
        this.digits += String(code - 48);
        this.hint('跳转 ' + this.digits, 1000);
        if (this.digitTimer) clearTimeout(this.digitTimer);
        this.digitTimer = setTimeout(function () {
          var n = parseInt(self.digits, 10);
          self.digits = '';
          if (n && !self.channelJump(n)) self.hint('没有第 ' + n + ' 台', 1200);
        }, 900);
        return true;
      }
      if (name === 'ok') { this.showOverlay(); return true; }
      if (name === 'play' || name === 'pause') { this.toggle(); return true; }
      if (name === 'left') { if (this.mode === 'vod') this.seek(-10); else this.showOverlay(); return true; }
      if (name === 'right') { if (this.mode === 'vod') this.seek(10); else this.showOverlay(); return true; }
      if (name === 'up' || name === 'down') {
        if (this.mode === 'live') {
          var d = name === 'up' ? -1 : 1;
          var t = this.index + d;
          if (t < 0) t = this.list.length - 1;
          if (t >= this.list.length) t = 0;
          this.playIndex(t, false);
          return true;
        }
        this.showOverlay();
        return true;
      }
      return true;
    },

    close: function () {
      this.open_ = false;
      try { this.video.pause(); } catch (e) { }
      this.video.removeAttribute('src');
      try { this.video.load(); } catch (e) { }
      this.el.classList.remove('on');
      this.showUnder();
      this.overlay = false;
      this.applyOverlay();
      var p = $('#playerPanel');
      if (p) { p.classList.remove('on'); p.innerHTML = ''; }
      Nav.setScope(null);
      this.setState('');
      if (this._hintT) clearTimeout(this._hintT);
      var h = $('#playerHint');
      if (h) h.classList.remove('on');
      /* 回到对应页面并刷新历史 */
      if (App.page === 'history') Pages.history();
      else if (App.page === 'home') Pages.home();
      else focusFirst($('#p-' + App.page));
    }
  };

  /* =========================== 页面 =========================== */
  var Pages = {};

  /* ---------- 首页 ---------- */
  Pages.home = function () {
    var vs = vodSrcs();
    var hero = $('#hero'), rowEl = $('#homeRow'), chipsEl = $('#homeChips');
    rowEl.innerHTML = '';
    chipsEl.innerHTML = '';
    var src = Api.findVod(S.vod.srcId) || vs[0];
    if (src && src.type === 'alist') { S.home.src = src; renderAlistHome(src, hero, rowEl, chipsEl); return; }
    if (!src) {
      S.home.src = null;
      hero.className = 'hero is-empty';
      $('#heroBg').style.backgroundImage = '';
      $('#heroTitle').textContent = 'CatTV';
      $('#heroMeta').innerHTML = '随心乐享，每一天';
      $('#heroDesc').textContent = Api.vodErr
        ? ('点播源读取失败：' + Api.vodErr + '（可到「设置」里检查地址，或填代理前缀）')
        : '还没有点播源。到「设置 → 点播源管理」填入一个苹果CMS(JSON/XML)接口地址，或一个 TVBox 配置 JSON 即可浏览影视；没有点播源也可以直接用直播播放 M3U 频道。';
      $('#heroActions').innerHTML =
        '<button class="f btn primary" data-act="nav" data-page="settings">添加点播源</button>' +
        '<button class="f btn" data-act="nav" data-page="live">打开直播</button>';
      homeLiveRow();
      focusFirst($('#p-home'));
      return;
    }
    S.home.src = src;
    if (S.vod.srcId !== src.id) { S.vod.srcId = src.id; S.vod.classes = []; S.vod.items = []; }
    var ck = 'cls:' + src.id + ':' + (Api.cache['cls:' + src.id] ? '1' : '0');
    Api.vodClasses(src, function (err, classes) {
      if (App.page !== 'home') return;
      if (err) {
        rowEl.innerHTML = '<div class="empty">点播接口请求失败：' + U.esc(err.message) +
          '<br />可到「设置 → 播放与网络」填写代理前缀，或换一个接口地址。</div>';
        $('#heroMeta').innerHTML = '接口异常';
        $('#heroDesc').textContent = err.message;
        focusFirst($('#p-home'));
        return;
      }
      S.vod.classes = classes;
      var clsId = classes.length ? classes[0].id : '';
      S.home.clsId = clsId;
      renderHomeChips(classes, clsId);
      loadHomeRow(src, clsId);
    });
  };

  function renderHomeChips(classes, activeId) {
    var h = '';
    for (var i = 0; i < classes.length && i < 12; i++) {
      h += '<div class="f chip' + (classes[i].id === activeId ? ' active' : '') + '" data-act="home-chip" data-id="' +
        U.esc(classes[i].id) + '">' + U.esc(classes[i].name) + '</div>';
    }
    $('#homeChips').innerHTML = h;
  }

  function loadHomeRow(src, clsId) {
    var rowEl = $('#homeRow');
    rowEl.innerHTML = '<div class="hint" style="padding:40px 0">正在加载…</div>';
    Api.vodList(src, { t: clsId, pg: 1 }, function (err, res) {
      if (App.page !== 'home') return;
      if (err) {
        rowEl.innerHTML = '<div class="empty">加载失败：' + U.esc(err.message) + '</div>';
        return;
      }
      var items = res.list || [];
      if (!items.length) {
        rowEl.innerHTML = '<div class="empty">这个分类还没有内容</div>';
        return;
      }
      S.home.item = items[0];
      renderHero(items[0]);
      var h = '';
      for (var i = 0; i < items.length; i++) {
        h += posterCard(items[i], { act: 'item' });
      }
      rowEl.innerHTML = h;
      focusFirst($('#heroActions'));
    });
  }

  function renderHero(item) {
    var hero = $('#hero');
    hero.className = 'hero';
    if (item.pic) {
      hero.classList.remove('is-empty');
      $('#heroBg').style.backgroundImage = 'url("' + item.pic + '")';
    } else {
      hero.classList.add('is-empty');
      $('#heroBg').style.backgroundImage = '';
    }
    $('#heroTitle').textContent = item.name || 'CatTV';
    var meta = [];
    if (item.year) meta.push(U.esc(item.year));
    if (item.area) meta.push(U.esc(item.area));
    if (item.typeName) meta.push(U.esc(item.typeName));
    if (item.remarks) meta.push(U.esc(item.remarks));
    $('#heroMeta').innerHTML = meta.join('<span class="dot">·</span>');
    $('#heroDesc').textContent = item.content || '暂无简介';
    var faved = Store.isFav('vod:' + S.vod.srcId + ':' + item.id);
    $('#heroActions').innerHTML =
      '<button class="f btn primary" data-act="hero-play">▶ 播放</button>' +
      '<button class="f btn" data-act="hero-fav">' + (faved ? '★ 已收藏' : '☆ 收藏') + '</button>' +
      '<button class="f btn" data-act="hero-detail">详情</button>';
  }

  function homeLiveRow() {
    var src = Store.liveSources()[0];
    if (!src) return;
    Api.loadLive(src, function (err, data) {
      if (err || App.page !== 'home') return;
      var row = $('#homeRow');
      var h = '<div class="chips" style="padding-left:0"><div class="chip active">直播频道</div></div><div class="row" style="padding-left:0">';
      var list = data.channels.slice(0, 24);
      for (var i = 0; i < list.length; i++) {
        h += '<div class="f ch" data-act="live-ch" data-src="' + U.esc(src.id) + '" data-id="' + U.esc(list[i].id) + '">' + chInner(list[i]) + '</div>';
      }
      h += '</div>';
      row.innerHTML = h;
      var d2 = data;
      attachEpg(src, data, function () {
        if (App.page === 'home') paintEpg('#homeRow', d2);
      });
    });
  }

  /* ---------- 直播 ---------- */
  Pages.live = function () {
    var srcs = Store.liveSources();
    var head = $('#liveHead');
    if (!srcs.length) {
      head.innerHTML = '<button class="f btn" data-act="src-add-live">+ 添加直播源</button>';
      $('#liveGroups').innerHTML = '';
      $('#liveChannels').innerHTML = '<div class="empty">还没有直播源。<br />在设置里添加 M3U 地址（如 rtp2httpd 的 playlist.m3u），或直接粘贴 M3U 文本。</div>';
      focusFirst($('#p-live'));
      return;
    }
    var src = null;
    for (var i = 0; i < srcs.length; i++) { if (srcs[i].id === S.live.srcId) { src = srcs[i]; break; } }
    if (!src) src = srcs[0];
    S.live.srcId = src.id;
    head.innerHTML =
      '<button class="f btn" data-act="live-switch">源：' + U.esc(src.name) + '</button>' +
      '<button class="f btn" data-act="live-epg">节目单</button>' +
      '<button class="f btn" data-act="src-add-live">+ 添加源</button>';

    $('#liveGroups').innerHTML = '<div class="hint">正在加载…</div>';
    $('#liveChannels').innerHTML = '';

    Api.loadLive(src, function (err, data) {
      if (App.page !== 'live' || S.live.srcId !== src.id) return;
      if (err) {
        $('#liveGroups').innerHTML = '';
        $('#liveChannels').innerHTML = '<div class="empty">直播源加载失败：' + U.esc(err.message) +
          '<br />检查地址是否可访问（手机浏览器试一下），或在设置里填写代理前缀。</div>';
        focusFirst($('#p-live .head-actions'));
        return;
      }
      S.live.data = data;
      S.live.page = 0;
      var grp = S.live.group || '';
      var ok = (grp === '');
      for (var j = 0; j < data.groups.length; j++) if (data.groups[j].name === grp) ok = true;
      if (!ok) grp = data.groups.length ? data.groups[0].name : '';
      S.live.group = grp;
      renderLiveGroups(data, grp);
      renderLiveChannels(data, grp);
      if (!focusFirstOK($('#liveChannels'))) focusFirst($('#p-live .head-actions'));
      attachEpg(src, data);
    });
  };

  function renderLiveGroups(data, active) {
    var h = '<div class="f grp' + (active === '' ? ' active' : '') + '" data-act="live-group" data-g="">全部<span class="cnt">' +
      data.channels.length + '</span></div>';
    for (var i = 0; i < data.groups.length; i++) {
      h += '<div class="f grp' + (data.groups[i].name === active ? ' active' : '') + '" data-act="live-group" data-g="' +
        U.esc(data.groups[i].name) + '">' + U.esc(data.groups[i].name) + '<span class="cnt">' +
        data.groups[i].items.length + '</span></div>';
    }
    $('#liveGroups').innerHTML = h;
  }

  function renderLiveChannels(data, group) {
    var list = [], i;
    if (!group) list = data.channels;
    else {
      for (i = 0; i < data.groups.length; i++) if (data.groups[i].name === group) list = data.groups[i].items;
    }
    S.live.chans = list;
    if (!list.length) { $('#liveChannels').innerHTML = '<div class="empty">该分组没有频道</div>'; return; }
    var h = '', tnow = (new Date()).getTime();
    for (i = 0; i < list.length; i++) list[i].__epg = epgTextFor(list[i], tnow);
    /* 每页 20 个台，左右键在行尾翻页 */
    var PER = 20, total = list.length, pages = Math.max(1, Math.ceil(total / PER));
    var pg = U.clamp(S.live.page || 0, 0, pages - 1);
    S.live.page = pg;
    var from = pg * PER, to = Math.min(total, from + PER);
    if (pages > 1) {
      h += '<div class="pager"><div class="f pgbtn" data-act="live-prev"' + (pg === 0 ? ' style="opacity:.4"' : '') + '>‹ 上一页</div>' +
        '<div class="pginfo">第 ' + (pg + 1) + ' / ' + pages + ' 页　共 ' + total + ' 台</div>' +
        '<div class="f pgbtn" data-act="live-next"' + (pg === pages - 1 ? ' style="opacity:.4"' : '') + '>下一页 ›</div></div>';
    }
    for (i = from; i < to; i++) {
      h += '<div class="f ch" data-act="live-ch" data-src="' + U.esc(S.live.srcId) + '" data-id="' + U.esc(list[i].id) + '">' + chInner(list[i]) + '</div>';
    }
    $('#liveChannels').innerHTML = h;
  }

  /* 直播页翻页：dir=1 下一页，-1 上一页 */
  function livePage(dir) {
    var data = S.live.data;
    if (!data) return;
    var list = S.live.chans || data.channels;
    var pages = Math.max(1, Math.ceil(list.length / 20));
    var pg = U.clamp((S.live.page || 0) + dir, 0, pages - 1);
    if (pg === S.live.page) return;
    S.live.page = pg;
    renderLiveChannels(data, S.live.group);
    var f = $('#liveChannels .ch');
    if (f) Nav.focus(f);
  }

  /* ---------- 直播节目单（EPG） ---------- */
  function epgTextFor(c, ts) {
    if (!S.live.epg || !c) return '';
    var m = Api.epgMatch(S.live.epg, c);
    if (!m || !m.list.length) return '';
    var n = Api.epgNow(m.list, ts);
    if (!n) return '';
    if (n.cur) return Api.fmtHM(n.cur.s) + ' ' + n.cur.t;
    if (n.next) return Api.fmtHM(n.next.s) + ' ' + n.next.t;
    return '';
  }

  function attachEpg(src, data, onDone) {
    var st = Store.settings();
    var own = String(st.epgUrl == null ? '' : st.epgUrl).replace(/^\s+|\s+$/g, '');
    var base = (src && src.url) ? src.url : '';
    var raw = [], i;
    if (own) raw.push(own);
    if (data && data.epgUrl) raw.push(data.epgUrl);
    if (data && data.epgCandidates) { for (i = 0; i < data.epgCandidates.length; i++) raw.push(data.epgCandidates[i]); }
    if (src && src.url) { var g = Api.epgGuess(src.url); for (i = 0; i < g.length; i++) raw.push(g[i]); }
    var list = [], seen = {};
    for (i = 0; i < raw.length && list.length < 6; i++) {
      var abs = Api.absUrl(base, raw[i]);
      if (abs && !seen[abs]) { seen[abs] = 1; list.push(abs); }
    }
    S.live.epgHead = (data && data.head) || '';
    S.live.epgCand = list;
    if (!list.length) {
      S.live.epgErr = '播放列表里没有节目单地址（表头没有 x-tvg-url），也没猜到 epg.xml';
      return;
    }
    var key = src.id + '|' + list.join(',');
    if (S.live.epgKey === key) {
      if (S.live.epg) { if (onDone) onDone(); }
      return;
    }
    S.live.epg = null; S.live.epgErr = ''; S.live.epgKey = key; S.live.epgLoading = true; S.live.epgTried = [];
    var idx = 0;
    (function next() {
      if (idx >= list.length) {
        S.live.epgLoading = false;
        S.live.epgErr = '节目单地址都打不开（见下方逐个结果）';
        return;
      }
      var u = list[idx++];
      Api.loadEpg(u, function (err, epg) {
        if (err) {
          S.live.epgTried.push({ u: u, e: err.message });
          return next();
        }
        S.live.epgLoading = false;
        S.live.epg = epg;
        S.live.epgUrlUsed = u;
        S.live.epgStat = epgStat(epg, S.live.data || data);
        paintEpg('#liveChannels', S.live.data || data);
        paintEpg('#homeRow', S.live.data || data);
        if (onDone) onDone();
      });
    })();
  }

  function epgStat(epg, data) {
    var st = { total: 0, matched: 0, miss: [] };
    if (!data || !epg) return st;
    for (var i = 0; i < data.channels.length; i++) {
      var c = data.channels[i];
      st.total++;
      var m = Api.epgMatch(epg, c);
      if (m && m.list.length) st.matched++;
      else if (st.miss.length < 12) st.miss.push((c.tvgId ? c.tvgId + ' / ' : '') + c.name);
    }
    return st;
  }

  function paintEpg(rootSel, data) {
    var root = $(rootSel);
    if (!root || !data || !S.live.epg) return;
    var map = {}, i;
    for (i = 0; i < data.channels.length; i++) map[data.channels[i].id] = data.channels[i];
    var nodes = U.$$('.ch', root), tnow = (new Date()).getTime();
    for (i = 0; i < nodes.length; i++) {
      var c = map[nodes[i].getAttribute('data-id')];
      if (!c) continue;
      var txt = epgTextFor(c, tnow);
      c.__epg = txt;
      var box = nodes[i].querySelector('.epgtxt');
      if (!box) {
        var tx = nodes[i].querySelector('.tx');
        if (!tx) continue;
        box = document.createElement('div');
        box.className = 'epgtxt';
        tx.appendChild(box);
      }
      box.textContent = txt;
    }
  }

  /* 节目单面板：给了频道就是该频道全天节目，不给就是当前分组正在播 */
  function epgPanel(chId) {
    var data = S.live.data, epg = S.live.epg;
    var h = '';
    var ch = null, i, j;
    if (data && chId) {
      for (i = 0; i < data.channels.length; i++) if (data.channels[i].id === chId) { ch = data.channels[i]; break; }
    }
    if (!epg) {
      h += '<div class="modal-title">节目单</div>';
      h += '<div class="modal-desc">' + (S.live.epgLoading ? '正在加载节目单…' :
        U.esc(S.live.epgErr || '还没拿到节目单')) + '</div>';
      if (S.live.epgHead) h += '<div class="diag">M3U 表头：<br /><b>' + U.esc(String(S.live.epgHead).substring(0, 300)) + '</b></div>';
      var cand = S.live.epgCand || [];
      if (cand.length) {
        h += '<div class="diag">尝试过的节目单地址：';
        for (var ci = 0; ci < cand.length; ci++) {
          var tried = null;
          var tl = S.live.epgTried || [];
          for (var tj = 0; tj < tl.length; tj++) if (tl[tj].u === cand[ci]) tried = tl[tj];
          h += '<br />' + (ci + 1) + '. ' + U.esc(cand[ci]) + (tried ? '　→ ' + U.esc(tried.e) : '　→ 未尝试');
        }
        h += '</div>';
      } else {
        h += '<div class="diag">你的 M3U 表头里没有 x-tvg-url，也没在同一目录找到 epg.xml / xmltv.xml。<br />' +
          '到「设置 → 节目单地址」手动填一个 XMLTV 链接即可。</div>';
      }
      h += '<div style="margin-top:20px"><button class="f btn" data-act="close-modal">关闭</button></div>';
      Modal.open(h);
      return;
    }
    if (!ch) {
      var list = S.live.chans && S.live.chans.length ? S.live.chans : data.channels;
      h += '<div class="modal-title">正在播出 · ' + U.esc(S.live.group || '全部频道') + '</div>';
      h += '<div class="modal-desc">共 ' + list.length + ' 个频道；选中频道按“确定”直接换台。当前时间：' + Api.fmtHM((new Date()).getTime()) + '</div>';
      h += '<div class="epg-list">';
      var tnow = (new Date()).getTime();
      for (i = 0; i < list.length; i++) {
        var m = Api.epgMatch(epg, list[i]), n = m ? Api.epgNow(m.list, tnow) : null;
        h += '<div class="f epg-row" data-act="live-ch" data-src="' + U.esc(S.live.srcId) + '" data-id="' + U.esc(list[i].id) + '">' +
          '<div class="en">' + U.esc(list[i].name) + '</div>' +
          '<div class="et">' + (n && n.cur ? '<b>' + U.esc(Api.fmtHM(n.cur.s) + ' ' + n.cur.t) + '</b>' +
            (n.next ? '<span class="nx">下一档 ' + U.esc(Api.fmtHM(n.next.s) + ' ' + n.next.t) + '</span>' : '') : '<span class="nx">暂无节目单</span>') +
          '</div></div>';
      }
      h += '</div>';
      h += '<div style="margin-top:16px"><button class="f btn" data-act="close-modal">关闭</button></div>';
      Modal.open(h);
      return;
    }
    var mm = Api.epgMatch(epg, ch);
    h += '<div class="modal-title">' + U.esc(ch.name) + ' · 节目单</div>';
    if (!mm || !mm.list.length) {
      var stt = S.live.epgStat || epgStat(epg, data);
      h += '<div class="modal-desc">这个频道在节目单里没有匹配到节目（按 tvg-id / 台名都对不上）。' +
        '<br />本机匹配情况：' + stt.matched + ' / ' + stt.total + ' 个频道有节目单。' +
        (stt.miss.length ? '<br />没对上的前几个：' + U.esc(stt.miss.join('；')) : '') + '</div>';
      h += '<div style="margin-top:20px"><button class="f btn" data-act="close-modal">关闭</button></div>';
      Modal.open(h);
      return;
    }
    var nn = Api.epgNow(mm.list, (new Date()).getTime());
    h += '<div class="modal-desc">共 ' + mm.list.length + ' 档节目' +
      (nn && nn.cur ? '，正在播：' + U.esc(nn.cur.t) : '') + '</div>';
    h += '<div class="epg-list" id="epgList">';
    for (j = 0; j < mm.list.length; j++) {
      var p = mm.list[j], isNow = nn && nn.cur && p === nn.cur;
      h += '<div class="f epg-row' + (isNow ? ' now' : '') + '" data-act="epg-item">' +
        '<div class="etime">' + Api.fmtHM(p.s) + '<span class="sep">-</span>' + Api.fmtHM(p.e) + '</div>' +
        '<div class="etitle">' + U.esc(p.t) + (isNow ? '<span class="live-badge">正在播</span>' : '') + '</div></div>';
    }
    h += '</div>';
    h += '<div style="margin-top:16px"><button class="f btn primary" data-act="close-modal">关闭</button></div>';
    Modal.open(h);
    var cur = $('#epgList .epg-row.now');
    if (cur && cur.scrollIntoView) { try { cur.scrollIntoView(false); } catch (e) { } }
  }

  /* ---------- 点播 ---------- */
  Pages.vod = function () {
    var srcs = vodSrcs();
    var head = $('#vodHead');
    if (!srcs.length) {
      head.innerHTML = '<button class="f btn" data-act="src-add-vod">+ 添加点播源</button>';
      $('#vodChips').innerHTML = '';
      $('#vodGrid').innerHTML = '<div class="empty">还没有点播源。添加一个苹果CMS V10 接口地址（一般形如 https://站点/api.php/provide/vod/），支持 JSON 与 XML 返回。</div>';
      focusFirst($('#p-vod'));
      return;
    }
    var src = null, i;
    for (i = 0; i < srcs.length; i++) if (srcs[i].id === S.vod.srcId) { src = srcs[i]; break; }
    if (!src) src = srcs[0];
    if (S.vod.srcId !== src.id) S.vod.path = srcStartPath(src);
    S.vod.srcId = src.id;
    if (src.type === 'alist') { renderAlistVod(src); return; }
    head.innerHTML = '<button class="f btn" data-act="vod-switch">源：' + U.esc(src.name) + '</button>' +
      (srcs.length > 1 ? '<button class="f btn" data-act="vod-switch">切换</button>' : '');

    if (S.vod.classes.length) {
      if (!S.vod.clsId) S.vod.clsId = S.vod.classes[0].id;
      renderVodChips(S.vod.classes, S.vod.clsId);
      if (S.vod.items.length) {
        renderVodGrid(S.vod.items);
        focusFirst($('#vodChips'));
      } else {
        loadVodPage(1, true);
        focusFirst($('#vodChips'));
      }
      return;
    }
    $('#vodChips').innerHTML = '<div class="hint">正在读取分类…</div>';
    $('#vodGrid').innerHTML = '';
    Api.vodClasses(src, function (err, classes) {
      if (App.page !== 'vod') return;
      if (err) {
        $('#vodChips').innerHTML = '';
        $('#vodGrid').innerHTML = '<div class="empty">接口请求失败：' + U.esc(err.message) + '</div>';
        return;
      }
      S.vod.classes = classes;
      S.vod.clsId = classes.length ? classes[0].id : '';
      renderVodChips(classes, S.vod.clsId);
      loadVodPage(1, true);
      focusFirst($('#vodChips'));
    });
  };

  /* ---------- Alist（小雅）目录浏览 ---------- */
  function curVodSrc() {
    var srcs = vodSrcs();
    for (var i = 0; i < srcs.length; i++) if (srcs[i].id === S.vod.srcId) return srcs[i];
    return srcs[0] || null;
  }

  function srcStartPath(src) {
    if (src && src.type === 'alist' && src.channels && src.channels.length) return src.channels[0].path || '/';
    return '/';
  }

  function useSrcServer(src) {
    if (src && src.type === 'alist' && src.server) AA.setBase(src.server);
  }

  function crumbHtml(path) {
    var parts = String(path || '/').split('/').filter(function (x) { return !!x; });
    var h = '<div class="f chip' + (parts.length ? '' : ' active') + '" data-act="al-go" data-path="/">媒体库</div>';
    var acc = '';
    for (var i = 0; i < parts.length; i++) {
      acc += '/' + parts[i];
      h += '<div class="f chip' + (i === parts.length - 1 ? ' active' : '') + '" data-act="al-go" data-path="' +
        U.esc(acc) + '">' + U.esc(parts[i]) + '</div>';
    }
    return h;
  }

  function chanHtml(src, path) {
    var chs = (src && src.channels) || [], h = '';
    if (chs.length < 2) return '';
    for (var i = 0; i < chs.length; i++) {
      h += '<div class="f chip' + (chs[i].path === path ? ' active' : '') + '" data-act="al-go" data-path="' +
        U.esc(chs[i].path) + '">' + U.esc(chs[i].name) + '</div>';
    }
    return h;
  }

  function renderAlistVod(src) {
    var head = $('#vodHead'), grid = $('#vodGrid'), path = S.vod.path || '/';
    useSrcServer(src);
    head.innerHTML = '<button class="f btn" data-act="vod-switch">源：' + U.esc(src.name) + '</button>' +
      (path !== '/' ? '<button class="f btn" data-act="al-up">⬆ 上一级</button>' : '') +
      '<button class="f btn" data-act="al-refresh">刷新</button>';
    $('#vodChips').innerHTML = chanHtml(src, path) + crumbHtml(path);
    grid.innerHTML = '<div class="hint" style="padding:40px 0">正在读取目录…</div>';
    AA.list(path, 1, 300, function (err, res) {
      if (App.page !== 'vod') return;
      if (err) {
        grid.innerHTML = '<div class="empty">Alist 读取失败：' + U.esc(err.message) +
          '<br />检查「设置 → 播放与网络 → Alist 地址」，或该实例是否允许跨域。</div>';
        focusFirst($('#p-vod'));
        return;
      }
      S.vod.items = res.items;
      renderAlistGrid(res.items);
      if (!focusFirstOK($('#vodGrid'))) focusFirst($('#vodChips'));
    });
  }

  function renderAlistGrid(items) {
    var h = '', i;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      h += '<div class="f poster' + (it.dir ? ' folder' : '') + '" data-act="al-open" data-path="' + U.esc(it.path) +
        '" data-dir="' + (it.dir ? 1 : 0) + '" data-name="' + U.esc(it.name) + '">' +
        '<div class="picbox' + (it.thumb ? '' : ' noimg') + '">' +
        (it.thumb ? U.img(it.thumb, it.name, '') : '') +
        '<div class="ph">' + (it.dir ? '📁' : '🎬') + '</div>' +
        (it.dir ? '<div class="tag">目录</div>' : (it.size ? '<div class="tag">' + U.esc(AA.sizeText(it.size)) + '</div>' : '')) +
        '</div><div class="name">' + U.esc(it.name) + '</div></div>';
    }
    if (!items.length) h = '<div class="empty">这个目录里没有可播放的视频</div>';
    $('#vodGrid').innerHTML = h;
  }

  function alistGo(path) {
    S.vod.path = path || '/';
    var src = curVodSrc();
    if (src) {
      if (App.page !== 'vod') { App.show('vod'); return; }
      renderAlistVod(src);
    }
  }

  function alistPlay(path, name) {
    var src = curVodSrc();
    useSrcServer(src);
    var baseSrv = (src && src.server) || Store.settings().alistBase || '';
    U.toast('正在取播放地址…');
    AA.get(path, function (err, r) {
      if (err) { U.toast('取直链失败：' + err.message); return; }
      if (/\.strm$/i.test(path)) {
        AA.resolveStrm(r.url, function (e2, real) {
          if (e2) { startAlistPlay(path, name, r.url); return; }
          /* strm 里常写内网域名（如 xiaoya.host），改写到 JSON 里声明的服务器 */
          startAlistPlay(path, name, AA.fixInner(real, baseSrv));
        });
        return;
      }
      /* 普通文件：有 sign 时走 /d/ 直链，否则用 raw_url */
      var d = r.sign ? AA.dUrl(path, r.sign) : '';
      startAlistPlay(path, name, d || r.url);
    });
  }

  function startAlistPlay(path, name, url) {
    var item = AA.makeItem(path, name || '未命名', url);
    var key = 'vod:alist:' + path;
    var hist = null, hl = Store.history();
    for (var i = 0; i < hl.length; i++) if (hl[i].key === key) hist = hl[i];
    Player.openVod(item, 0, 0, key);
    Player.ctx.resume = hist ? hist.position : 0;
  }

  function renderAlistHome(src, hero, rowEl, chipsEl) {
    useSrcServer(src);
    hero.className = 'hero';
    $('#heroBg').style.backgroundImage = '';
    $('#heroTitle').textContent = src.name;
    $('#heroMeta').innerHTML = '点播源 · 目录浏览与直链播放';
    $('#heroDesc').textContent = '这个站点来自你导入的 JSON（站点 ext 里写明的服务器），不用另外配置。点下面的目录进入浏览，选中视频直接播放。';
    $('#heroActions').innerHTML =
      '<button class="f btn primary" data-act="al-go-home" data-path="/">浏览媒体库</button>' +
      '<button class="f btn" data-act="nav" data-page="search">搜索</button>';
    chipsEl.innerHTML = '';
    rowEl.innerHTML = '<div class="hint" style="padding:40px 0">正在读取媒体库…</div>';
    AA.list('/', 1, 60, function (err, res) {
      if (App.page !== 'home') return;
      if (err) {
        rowEl.innerHTML = '<div class="empty">Alist 读取失败：' + U.esc(err.message) + '</div>';
        return;
      }
      var dirs = [], i;
      for (i = 0; i < res.items.length; i++) if (res.items[i].dir) dirs.push(res.items[i]);
      var h = '<div class="row">';
      for (i = 0; i < dirs.length; i++) {
        h += '<div class="f ch" data-act="al-go-home" data-path="' + U.esc(dirs[i].path) + '">' +
          '<div class="logo ph2">' + U.esc(String(dirs[i].name || '?').substring(0, 1)) + '</div>' +
          '<div class="t">' + U.esc(dirs[i].name) + '</div><div class="num">目录</div></div>';
      }
      h += '</div>';
      rowEl.innerHTML = dirs.length ? h : '<div class="empty">媒体库根目录是空的</div>';
      focusFirst($('#p-home'));
    });
  }

  function renderVodChips(classes, active) {
    var h = '';
    for (var i = 0; i < classes.length; i++) {
      h += '<div class="f chip' + (classes[i].id === active ? ' active' : '') + '" data-act="vod-chip" data-id="' +
        U.esc(classes[i].id) + '">' + U.esc(classes[i].name) + '</div>';
    }
    $('#vodChips').innerHTML = h;
  }

  function loadVodPage(page, reset) {
    var src = null, srcs = vodSrcs();
    for (var i = 0; i < srcs.length; i++) if (srcs[i].id === S.vod.srcId) src = srcs[i];
    if (!src) return;
    if (S.vod.loading) return;
    S.vod.loading = true;
    var grid = $('#vodGrid');
    if (reset) { grid.innerHTML = '<div class="hint" style="padding:40px 0">正在加载…</div>'; }
    Api.vodList(src, { t: S.vod.clsId, pg: page }, function (err, res) {
      S.vod.loading = false;
      if (App.page !== 'vod') return;
      if (err) {
        if (reset) grid.innerHTML = '<div class="empty">加载失败：' + U.esc(err.message) + '</div>';
        else U.toast('加载失败：' + err.message);
        return;
      }
      S.vod.page = res.page || page;
      S.vod.pagecount = res.pagecount || 1;
      if (reset) S.vod.items = res.list || [];
      else S.vod.items = S.vod.items.concat(res.list || []);
      renderVodGrid(S.vod.items);
    });
  }

  function renderVodGrid(items) {
    var grid = $('#vodGrid');
    if (!items || !items.length) {
      grid.innerHTML = '<div class="empty">这个分类暂时没有内容</div>';
      return;
    }
    var h = '';
    for (var i = 0; i < items.length; i++) h += posterCard(items[i], { act: 'item' });
    if (S.vod.page < S.vod.pagecount) {
      h += '<div class="f poster more" data-act="vod-more">加载更多 ›</div>';
    }
    grid.innerHTML = h;
  }

  /* ---------- 详情 ---------- */
  Pages.detail = function (params) {
    var item = params.item;
    if (!item) { App.show('vod'); return; }
    S.vod.item = item;
    S.vod.line = params.line || 0;
    renderDetail(item);
    if (!item.plays || !item.plays.length) {
      /* 列表接口没给播放地址，补一次详情 */
      var src = null, srcs = vodSrcs();
      for (var i = 0; i < srcs.length; i++) if (srcs[i].id === S.vod.srcId) src = srcs[i];
      if (src && item.id) {
        Api.vodList(src, { ids: item.id }, function (err, res) {
          if (err || !res.list.length) return;
          var full = res.list[0];
          full.name = full.name || item.name;
          full.pic = full.pic || item.pic;
          S.vod.item = full;
          renderDetail(full);
        });
      }
    }
  };

  function renderDetail(item) {
    var root = $('#detailRoot');
    var plays = item.plays || [];
    if (plays.length && S.vod.line >= plays.length) S.vod.line = 0;
    var meta = [];
    if (item.year) meta.push(U.esc(item.year));
    if (item.area) meta.push(U.esc(item.area));
    if (item.typeName) meta.push(U.esc(item.typeName));
    if (plays.length) meta.push('共 ' + plays[S.vod.line < plays.length ? S.vod.line : 0].eps.length + ' 集');
    if (item.remarks) meta.push(U.esc(item.remarks));

    var faved = Store.isFav('vod:' + S.vod.srcId + ':' + item.id);
    var h = '<div class="detail-hero">';
    if (item.pic) h += '<div class="bg" style="background-image:url(&quot;' + U.esc(item.pic) + '&quot;)"></div>';
    h += '<div class="fade"></div><div class="detail-inner">';
    h += '<h1 class="detail-title">' + U.esc(item.name) + '</h1>';
    h += '<div class="detail-meta">' + meta.join('<span class="dot">·</span>') + '</div>';
    h += '<p class="detail-desc">' + U.esc(item.content || '暂无简介') + '</p>';
    h += '<div class="detail-actions">';
    h += '<button class="f btn primary" data-act="d-play"' + (plays.length ? '' : ' disabled') + '>▶ ' + (plays.length ? '播放' : '暂无资源') + '</button>';
    h += '<button class="f btn" data-act="d-fav">' + (faved ? '★ 已收藏' : '☆ 收藏') + '</button>';
    h += '<button class="f btn" data-act="d-back">返回</button>';
    h += '</div></div></div>';

    if (plays.length > 1) {
      h += '<div class="sec-title"><i></i>播放线路</div><div class="lines">';
      for (var i = 0; i < plays.length; i++) {
        h += '<div class="f line-chip' + (i === S.vod.line ? ' active' : '') + '" data-act="d-line" data-i="' + i + '">' +
          U.esc(plays[i].name) + '</div>';
      }
      h += '</div>';
    }
    if (plays.length) {
      var eps = plays[S.vod.line] ? plays[S.vod.line].eps : [];
      h += '<div class="sec-title"><i></i>选集</div><div class="eps">';
      for (var j = 0; j < eps.length; j++) {
        h += '<div class="f ep" data-act="d-ep" data-i="' + j + '">' + U.esc(eps[j].name || ('第' + (j + 1) + '集')) + '</div>';
      }
      h += '</div>';
    } else {
      h += '<div class="empty">该影片在列表接口里没有返回播放地址，可能是接口只提供分类/列表。换一个线路或接口再试。</div>';
    }
    root.innerHTML = h;
    focusFirst(root);
    if (S.vod.pendingPlay && item.plays && item.plays.length) {
      var pp = S.vod.pendingPlay;
      S.vod.pendingPlay = null;
      Player.openVod(item, pp.line || 0, pp.ep || 0, pp.key);
      Player.ctx.resume = pp.resume || 0;
    }
  }

  function searchableSrcs() {
    var all = vodSrcs(), out = [];
    for (var i = 0; i < all.length && out.length < 12; i++) {
      if (all[i].searchable === 0) continue;
      out.push(all[i]);
    }
    return out;
  }

  /* ---------- 搜索 ---------- */
  Pages.search = function () {
    var srcs = vodSrcs();
    if (!srcs.length) {
      $('#searchKey').textContent = '需要先添加点播源才能搜索';
      $('#searchGrid').innerHTML = '';
      focusFirst($('#p-search .head-actions'));
      return;
    }
    var src = srcs[0];
    var box = $('#searchBox');
    if (box) box.value = S.search.q || '';
    $('#searchKey').textContent = S.search.q ? ('关键词：' + S.search.q) : '中文直接点上面的输入框（系统输入法）；没有系统键盘就用「英数键盘」';
    if (S.search.items.length) {
      var h = '';
      for (var i = 0; i < S.search.items.length; i++) h += posterCard(S.search.items[i], { act: 'item' });
      $('#searchGrid').innerHTML = h;
    } else {
      $('#searchGrid').innerHTML = '';
    }
    focusFirst($('#p-search .head-actions'));
  };

  /* 唤起电视系统输入法：优先 input 聚焦（webOS 会自动弹系统键盘，可切中文），再尝试 Luna 键盘 API */
  function openSysKeyboard() {
    var box = $('#searchBox');
    if (!box) return;
    try { box.focus(); } catch (e) { }
    try {
      if (global.webOS && global.webOS.keyboard && global.webOS.keyboard.show) {
        var r = global.webOS.keyboard.show({
          text: box.value || '',
          placeholder: '输入片名（支持中文）',
          submitLabel: '搜索',
          autoCapitalize: false
        });
        if (r && typeof r.then === 'function') {
          r.then(function (res) {
            if (res && res.text != null) {
              box.value = res.text;
              if (String(res.text).replace(/\s/g, '')) doSearch(String(res.text));
            }
          }, function () { });
        }
      }
    } catch (e2) { /* 老机型没有 Luna 键盘，聚焦 input 也能弹系统键盘 */ }
  }

  function doSearch(q) {
    S.search.q = q;
    S.search.items = [];
    var srcs = searchableSrcs();
    if (!srcs.length) return;
    var grid = $('#searchGrid');
    grid.innerHTML = '<div class="hint" style="padding:40px 0">正在搜索…</div>';
    $('#searchKey').textContent = '关键词：' + q;
    var all = [], pending = srcs.length, shownN = -1;
    function renderSearch() {
      S.search.items = all;
      if (App.page !== 'search') return;
      if (!all.length) {
        if (pending <= 0) grid.innerHTML = '<div class="empty">没有找到相关内容</div>';
        return;
      }
      if (all.length === shownN) return;
      shownN = all.length;
      var h = '';
      for (var i = 0; i < all.length; i++) {
        if (all[i].__alist) {
          h += '<div class="f poster' + (all[i].dir ? ' folder' : '') + '" data-act="al-open" data-path="' + U.esc(all[i].path) +
            '" data-dir="' + (all[i].dir ? 1 : 0) + '" data-name="' + U.esc(all[i].name) + '">' +
            '<div class="picbox noimg"><div class="ph">' + (all[i].dir ? '📁' : '🎬') + '</div></div>' +
            '<div class="name">' + U.esc(all[i].name) + '</div></div>';
        } else h += posterCard(all[i], { act: 'item' });
      }
      grid.innerHTML = h;
    }
    var doneOne = function () {
      pending--;
      renderSearch();
    };
    srcs.forEach(function (s) {
      if (s.type === 'alist') {
        AA.search(q, function (err, arr) {
          if (!err && arr) for (var i = 0; i < arr.length; i++) { arr[i].__alist = true; all.push(arr[i]); }
          doneOne();
        });
        return;
      }
      Api.vodList(s, { wd: q, pg: 1 }, function (err, res) {
        if (!err && res.list) {
          for (var i = 0; i < res.list.length; i++) {
            res.list[i].__src = s.id;
            all.push(res.list[i]);
          }
        }
        doneOne();
      });
    });
  }

  /* ---------- 历史 ---------- */
  Pages.history = function () {
    var list = Store.history();
    var grid = $('#historyGrid');
    if (!list.length) {
      grid.innerHTML = '<div class="empty">还没有观看记录</div>';
      focusFirst($('#p-history .head-actions'));
      return;
    }
    var h = '';
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      var pr = 0;
      if (it.duration > 0 && it.position > 0) pr = Math.min(100, Math.round(it.position / it.duration * 100));
      h += posterCard({
        key: it.key,
        id: it.itemId || it.chId || '',
        name: it.name,
        pic: it.pic,
        remarks: it.kind === 'live' ? '直播' : (it.sub || '')
      }, { act: 'hist-play', del: 'hist-del', progress: pr, data: 'data-key="' + U.esc(it.key) + '" data-kind="' + it.kind + '"' });
    }
    grid.innerHTML = h;
    if (!focusFirstOK($('#historyGrid'))) focusFirst($('#p-history .head-actions'));
  };

  /* ---------- 收藏 ---------- */
  Pages.fav = function () {
    var list = Store.favs();
    var grid = $('#favGrid');
    if (!list.length) {
      grid.innerHTML = '<div class="empty">还没有收藏，详情页按“☆ 收藏”即可加入</div>';
      focusFirst($('#p-fav'));
      return;
    }
    var h = '';
    for (var i = 0; i < list.length; i++) {
      h += posterCard({
        id: list[i].itemId, name: list[i].name, pic: list[i].pic, remarks: list[i].remarks || ''
      }, { act: 'fav-play', del: 'fav-del', data: 'data-key="' + U.esc(list[i].key) + '"' });
    }
    grid.innerHTML = h;
    if (!focusFirstOK($('#favGrid'))) focusFirst($('#p-fav'));
  };

  /* ---------- 设置 ---------- */
  Pages.settings = function () {
    var s = Store.settings();
    var h = '';
    h += setRow('set-vod', '🎬', '点播源管理', '苹果CMS 接口 / TVBox 配置 JSON',
      (s.vodSources || []).length + ' 个源 · ' + vodSrcs().length + ' 个站点');
    h += setRow('set-live', '📡', '直播源管理', 'M3U 地址或直接粘贴文本', (s.liveSources || []).length + ' 个');
    h += setRow('set-play', '⚙️', '播放与网络', 'RTP→HTTP 前缀 / 代理前缀 / 自动连播',
      s.autoplayNext ? '自动连播 开' : '自动连播 关');
    h += setRow('set-epg', '🗓', '节目单地址', 'XMLTV / epg.xml，留空=自动从 M3U 里找',
      (String(s.epgUrl || '').replace(/^\s+|\s+$/g, '') ? '已设置' : '自动'));
    h += setRow('set-pref', '🎛️', '偏好设置', '默认启动页 / 历史记录上限',
      '上限 ' + s.historyLimit + ' 条');
    h += setRow('set-clear', '🧹', '清除观看历史', '只清除本机记录', (Store.history().length) + ' 条');
    h += setRow('set-reset', '↺', '恢复默认设置', '清除所有源与设置', '');
    h += setRow('set-about', 'ℹ️', '关于 CatTV webOS', '版本 1.1.0 · 基于 CatTV / AVBox 思路重写', '');
    h += '<div class="hint">数据全部存于本机（localStorage），不上传任何服务器。播放能力取决于电视解码器：支持 MP4 与 HLS(m3u8)；RTP/UDP 组播与裸 MPEG-TS 需先用 rtp2httpd / ffmpeg 转成 HLS。</div>';
    $('#setRoot').innerHTML = h;
    focusFirst($('#setRoot'));
  };

  function setRow(act, ico, title, sub, val) {
    return '<div class="f set-row" data-act="' + act + '">' +
      '<div class="ico">' + ico + '</div>' +
      '<div><div class="txt">' + U.esc(title) + '</div><div class="sub">' + U.esc(sub) + '</div></div>' +
      '<div class="val">' + U.esc(val || '') + '</div><div class="arr">›</div></div>';
  }

  /* ---------- 设置子面板 ---------- */
  function panelVod() {
    var list = Store.vodSources(), h = '';
    h += '<div class="modal-title">点播源管理</div>';
    h += '<div class="modal-desc">两种都支持：① 苹果CMS V10 接口（…/api.php/provide/vod/，返回 JSON 或 XML）；② TVBox 配置 JSON（.json，自动展开其中 type 0/1 的 CMS 站点）。接口需允许跨域，或用「代理前缀」中转。</div>';
    for (var i = 0; i < list.length; i++) {
      var src = list[i], isCfg = Api.isConfigSource(src);
      var sites = isCfg ? Api.vodSitesOf(src.id) : [], n = sites.length, st = Api.vodStats[src.id];
      var sub = isCfg
        ? String(src.url || src.api) + '　·　TVBox 配置' + (n ? '，' + n + ' 个可用站点' : (st ? '，' + Api.tvboxWhy(st) : '，待展开'))
        : String(src.api || src.url);
      h += '<div class="f set-row" data-act="' + (isCfg ? 'vod-expand' : 'vod-use') + '" data-id="' + U.esc(src.id) + '">' +
        '<div class="ico">' + (isCfg ? '🗂' : '🎬') + '</div><div><div class="txt">' + U.esc(src.name) + '</div>' +
        '<div class="sub">' + U.esc(sub) + '</div></div>' +
        '<div class="val">' + (isCfg ? '展开 ›' : (src.id === S.vod.srcId ? '使用中' : '')) + '</div>' +
        '<div class="f arr" style="padding:0 10px;font-size:30px" data-act="src-del" data-kind="vod" data-id="' + U.esc(src.id) + '">🗑</div></div>';
    }
    if (!list.length) h += '<div class="modal-desc">还没有点播源。</div>';
    h += '<div style="margin-top:22px"><button class="f btn primary" data-act="src-add-vod">+ 添加点播源</button>' +
      '<button class="f btn" data-act="vod-add-rec">一键添加推荐接口（' + ((Api.RECOMMEND || []).length) + ' 个）</button>' +
      '<button class="f btn" data-act="close-modal">关闭</button></div>';
    Modal.open(h);
  }

  /* TVBox 配置展开后的站点列表 */
  /* 展开结果：JSON 里解析到的全部站点都列出来，可用的可点，不可用的标原因 */
  function sitePanel(cfg, pack) {
    var all = pack.all || [], list = pack.list || [], lv = pack.lives || [];
    if (!all.length && list.length) {
      for (var z = 0; z < list.length; z++) all.push({ key: '', name: list[z].name, api: list[z].api, usable: 1, why: '' });
    }
    var h = '<div class="modal-title">' + U.esc(cfg.name) + ' · 解析结果</div>';
    h += '<div class="modal-desc">JSON 解析成功：共 ' + all.length + ' 个站点，其中 ' + list.length + ' 个可在本机直接用' +
      (list.length ? '，选一个开始点播。' : '（其余站点要靠 TVBox 安卓端的爬虫引擎，电视浏览器里跑不了）。') + '</div>';
    var shown = 0;
    for (var i = 0; i < all.length; i++) {
      var it = all[i];
      if (it.usable) {
        shown++;
        var sid = 'tb:' + cfg.id + ':' + it.key, used = (sid === S.vod.srcId);
        h += '<div class="f set-row" data-act="vod-use" data-id="' + U.esc(sid) + '">' +
          '<div class="ico">🎬</div><div><div class="txt">' + U.esc(it.name) + '</div>' +
          '<div class="sub">' + U.esc(it.api) + '</div></div>' +
          '<div class="val">' + (used ? '使用中' : '') + '</div><div class="arr">›</div></div>';
      } else {
        h += '<div class="f set-row" style="opacity:.45">' +
          '<div class="ico">🚫</div><div><div class="txt">' + U.esc(it.name) + '</div>' +
          '<div class="sub">' + U.esc(it.why) + '</div></div>' +
          '<div class="val">不可用</div></div>';
      }
    }
    if (!all.length) h += '<div class="modal-desc">这个 JSON 里没有 sites 站点列表。</div>';
    h += '<div style="margin-top:16px"><button class="f btn" data-act="close-modal">关闭</button></div>';
    Modal.open(h);
  }

  function panelLive() {
    var list = Store.liveSources(), h = '';
    h += '<div class="modal-title">直播源管理</div>';
    h += '<div class="modal-desc">M3U 地址：填 rtp2httpd 之类的播放列表地址；也可以直接粘贴 M3U 文本（适合内网无 HTTP 服务时）。</div>';
    for (var i = 0; i < list.length; i++) {
      h += '<div class="f set-row" data-act="live-use" data-id="' + U.esc(list[i].id) + '">' +
        '<div class="ico">📡</div><div><div class="txt">' + U.esc(list[i].name) + '</div>' +
        '<div class="sub">' + U.esc(list[i].type === 'text' ? '文本粘贴' : list[i].url) + '</div></div>' +
        '<div class="val">' + (list[i].id === S.live.srcId ? '使用中' : '') + '</div>' +
        '<div class="f arr" style="padding:0 10px;font-size:30px" data-act="src-del" data-kind="live" data-id="' + U.esc(list[i].id) + '">🗑</div></div>';
    }
    h += '<div style="margin-top:22px"><button class="f btn primary" data-act="src-add-live">+ 添加直播源</button>' +
      '<button class="f btn" data-act="close-modal">关闭</button></div>';
    Modal.open(h);
  }

  function panelPlay() {
    var s = Store.settings();
    var h = '<div class="modal-title">播放与网络</div>';
    h += '<div class="modal-desc">这些设置解决两类问题：跨域取不到接口、组播地址不能直接播。</div>';
    h += '<div class="f set-row" data-act="set-rtp"><div class="ico">📶</div><div><div class="txt">RTP → HTTP 前缀</div>' +
      '<div class="sub">把 rtp://232.0.0.1:1234 改写成 前缀/232.0.0.1:1234</div></div>' +
      '<div class="val">' + U.esc(s.rtpPrefix || '未设置') + '</div><div class="arr">›</div></div>';
    h += '<div class="f set-row" data-act="set-proxy"><div class="ico">🔀</div><div><div class="txt">代理前缀</div>' +
      '<div class="sub">接口跨域被拦截时，把请求交给本地代理转发</div></div>' +
      '<div class="val">' + U.esc(s.proxy || '未设置') + '</div><div class="arr">›</div></div>';
    h += '<div class="f set-row" data-act="set-auto"><div class="ico">⏭</div><div><div class="txt">自动连播下一集</div>' +
      '<div class="sub">一集播完自动下一集</div></div>' +
      '<div class="val">' + (s.autoplayNext ? '开' : '关') + '</div><div class="arr">›</div></div>';
    h += '<div style="margin-top:22px"><button class="f btn" data-act="close-modal">关闭</button></div>';
    Modal.open(h);
  }

  function panelPref() {
    var s = Store.settings();
    var h = '<div class="modal-title">偏好设置</div>';
    h += '<div class="f set-row" data-act="set-default"><div class="ico">🏠</div><div><div class="txt">默认启动页</div>' +
      '<div class="sub">打开应用后先进入哪一页</div></div><div class="val">' + U.esc(pageName(s.defaultPage)) + '</div><div class="arr">›</div></div>';
    h += '<div class="f set-row" data-act="set-limit"><div class="ico">🕘</div><div><div class="txt">历史记录上限</div>' +
      '<div class="sub">最多保留多少条观看记录</div></div><div class="val">' + s.historyLimit + ' 条</div><div class="arr">›</div></div>';
    h += '<div style="margin-top:22px"><button class="f btn" data-act="close-modal">关闭</button></div>';
    Modal.open(h);
  }

  function pageName(k) {
    var m = { home: '首页', live: '直播', vod: '点播', search: '搜索', history: '历史', fav: '收藏' };
    return m[k] || '首页';
  }

  function panelAbout() {
    var lm = (global.Player && Player.lastStartMs) ? (Player.lastStartMs + ' 毫秒') : '还没播过';
    var h = '<div class="modal-title">CatTV · webOS 版</div>';
    h += '<div class="modal-desc" style="font-size:24px;line-height:1.8;color:rgba(255,255,255,.66)">' +
      '版本 1.1.0　适配 webOS 3.0（Chromium 38）<br />' +
      '上次起播耗时：<b>' + lm + '</b>（从按确定到出画面）<br />' +
      '本项目参考 CatTV / AVBox / TVBoxOS / FongMi 的交互与数据格式，用 HTML5 重写，只提供播放界面与源配置能力。<br />' +
      '不内置、不提供任何影视内容与频道，所有源由用户自行添加，内容合法性由源提供方与用户负责。<br />' +
      '播放依赖电视解码器：<b>MP4 与 HLS(m3u8) 可直接播</b>；RTP/UDP 组播、裸 MPEG-TS、部分加密流需要上游先转封装。' +
      '</div>';
    h += '<div style="margin-top:20px"><button class="f btn" data-act="close-modal">关闭</button></div>';
    Modal.open(h);
  }

  /* =========================== 事件 =========================== */
  function actParent(node) {
    while (node && node !== document.body) {
      if (node.getAttribute && node.getAttribute('data-act')) return node;
      node = node.parentNode;
    }
    return null;
  }

  function findVod(id, srcId) {
    var lists = [S.vod.items, S.search.items, S.home.item ? [S.home.item] : []];
    for (var a = 0; a < lists.length; a++) {
      var l = lists[a] || [];
      for (var i = 0; i < l.length; i++) if (l[i] && l[i].id === id) return l[i];
    }
    /* 收藏 / 历史里只有精简信息 */
    var favs = Store.favs();
    for (var j = 0; j < favs.length; j++) if (favs[j].itemId === id) {
      return { id: id, name: favs[j].name, pic: favs[j].pic, plays: [] };
    }
    return null;
  }

  function openItem(id) {
    var item = findVod(id);
    if (!item) { U.toast('找不到该条目，请刷新列表'); return; }
    if (item.__src && item.__src !== S.vod.srcId) S.vod.srcId = item.__src;
    App.show('detail', { item: item });
  }

  function openLiveChannel(srcId, chId) {
    var srcs = Store.liveSources(), src = null;
    for (var i = 0; i < srcs.length; i++) if (srcs[i].id === srcId) src = srcs[i];
    if (!src) src = srcs[0];
    if (!src) return;
    Api.loadLive(src, function (err, data) {
      if (err) { U.toast('直播源加载失败：' + err.message); return; }
      var idx = -1;
      for (var j = 0; j < data.channels.length; j++) if (data.channels[j].id === chId) idx = j;
      if (idx < 0) idx = 0;
      Player.openLive(data.channels, idx, src.id, data.channels[idx].group);
    });
  }

  function handle(act, el, e) {
    var id = el.getAttribute('data-id');
    switch (act) {
      case 'nav': App.show(el.getAttribute('data-page')); break;

      /* 首页 */
      case 'home-chip':
        S.home.clsId = id;
        renderHomeChips(S.vod.classes, id);
        var src = vodSrcs()[0];
        if (src) loadHomeRow(src, id);
        break;
      case 'hero-play':
        if (S.home.item) App.show('detail', { item: S.home.item });
        break;
      case 'hero-detail':
        if (S.home.item) App.show('detail', { item: S.home.item });
        break;
      case 'hero-fav':
        if (S.home.item) {
          var on = Store.toggleFav({ key: 'vod:' + S.vod.srcId + ':' + S.home.item.id, itemId: S.home.item.id, name: S.home.item.name, pic: S.home.item.pic });
          U.toast(on ? '已收藏' : '已取消收藏');
          renderHero(S.home.item);
        }
        break;

      /* 直播 */
      case 'live-group':
        S.live.group = el.getAttribute('data-g') || '';
        S.live.page = 0;
        if (S.live.data) {
          renderLiveGroups(S.live.data, S.live.group);
          renderLiveChannels(S.live.data, S.live.group);
          focusFirst($('#liveChannels'));
        }
        break;
      case 'live-ch':
        openLiveChannel(el.getAttribute('data-src') || S.live.srcId, id);
        break;
      case 'live-prev': livePage(-1); break;
      case 'live-next': livePage(1); break;
      case 'live-epg': {
        var ael = document.activeElement;
        var cid2 = '';
        if (ael && ael.getAttribute && ael.getAttribute('data-act') === 'live-ch') cid2 = ael.getAttribute('data-id') || '';
        epgPanel(cid2);
        break;
      }
      case 'epg-item':
        Modal.close();
        break;
      case 'live-switch':
        var srcs = Store.liveSources(), h = '<div class="modal-title">选择直播源</div>';
        for (var i = 0; i < srcs.length; i++) {
          h += '<div class="f set-row" data-act="live-use" data-id="' + U.esc(srcs[i].id) + '"><div class="ico">📡</div>' +
            '<div><div class="txt">' + U.esc(srcs[i].name) + '</div><div class="sub">' +
            U.esc(srcs[i].type === 'text' ? '文本粘贴' : srcs[i].url) + '</div></div></div>';
        }
        h += '<div style="margin-top:20px"><button class="f btn" data-act="close-modal">关闭</button></div>';
        Modal.open(h);
        break;
      case 'live-use':
        S.live.srcId = id; Modal.close(); App.show('live');
        break;

      /* 点播 */
      case 'vod-chip':
        S.vod.clsId = id;
        renderVodChips(S.vod.classes, id);
        loadVodPage(1, true);
        break;
      case 'vod-more':
        loadVodPage(S.vod.page + 1, false);
        break;
      case 'vod-switch':
        var vs = vodSrcs(), vh = '<div class="modal-title">选择点播源</div>';
        for (var k = 0; k < vs.length; k++) {
          vh += '<div class="f set-row" data-act="vod-use" data-id="' + U.esc(vs[k].id) + '"><div class="ico">🎬</div>' +
            '<div><div class="txt">' + U.esc(vs[k].name) + '</div><div class="sub">' + U.esc(vs[k].api) + '</div></div></div>';
        }
        vh += '<div style="margin-top:20px"><button class="f btn" data-act="close-modal">关闭</button></div>';
        Modal.open(vh);
        break;
      case 'vod-use':
        if (!Api.findVod(id)) { handle('vod-expand', el, e); break; }
        if (S.vod.srcId !== id) { S.vod.classes = []; S.vod.items = []; S.vod.clsId = ''; }
        S.vod.srcId = id; Modal.close();
        if (App.page === 'vod') App.show('vod'); else App.show('settings');
        break;
      case 'vod-expand':
        var cfg = null, raw = Store.vodSources();
        for (var ri = 0; ri < raw.length; ri++) if (raw[ri].id === id) cfg = raw[ri];
        if (!cfg) return;
        Modal.open('<div class="modal-title">正在展开配置…</div><div class="modal-desc">' + U.esc(cfg.url || cfg.api) + '</div>');
        Api.expandTvbox(cfg, function (err, pack) {
          if (err) {
            Modal.open('<div class="modal-title">展开失败</div><div class="modal-desc">' + U.esc(err.message) +
              '<br />若是 NAS/内网地址，请到「播放与网络」把代理前缀设为 auto 或清空后重试；公网地址则可能是被跨域拦截。</div>' +
              '<div style="margin-top:20px"><button class="f btn" data-act="close-modal">关闭</button></div>');
            return;
          }
          Api.vodStats[cfg.id] = pack.stats;
          Api.vodLives[cfg.id] = pack.lives;
          Api.vodAll[cfg.id] = pack.all || [];
          for (var k = 0; k < pack.list.length; k++) { if (!Api.findVod(pack.list[k].id)) Api.vodSrcs.push(pack.list[k]); }
          sitePanel(cfg, pack);
        });
        break;
      /* Alist 目录 */
      case 'al-go':
        alistGo(el.getAttribute('data-path') || '/');
        break;
      case 'al-up': {
        var cur = S.vod.path || '/', segs = cur.split('/').filter(function (x) { return !!x; });
        segs.pop();
        alistGo('/' + segs.join('/'));
        break;
      }
      case 'al-refresh':
        alistGo(S.vod.path || '/');
        break;
      case 'al-go-home':
        S.vod.path = el.getAttribute('data-path') || '/';
        S.vod.srcId = (curVodSrc() || {}).id || S.vod.srcId;
        App.show('vod');
        break;
      case 'al-open':
        if (el.getAttribute('data-dir') === '1') alistGo(el.getAttribute('data-path'));
        else alistPlay(el.getAttribute('data-path'), el.getAttribute('data-name') || '');
        break;
      case 'item':
        openItem(id);
        break;

      /* 详情 */
      case 'd-back':
        App.show('vod');
        break;
      case 'd-line':
        S.vod.line = parseInt(el.getAttribute('data-i'), 10) || 0;
        renderDetail(S.vod.item);
        break;
      case 'd-play':
        if (!S.vod.item) return;
        var plays = S.vod.item.plays || [];
        if (!plays.length) { U.toast('暂无播放地址'); return; }
        var hist = null, hl = Store.history();
        for (var m = 0; m < hl.length; m++) {
          if (hl[m].key === 'vod:' + S.vod.srcId + ':' + S.vod.item.id) hist = hl[m];
        }
        Player.openVod(S.vod.item, hist ? hist.line : S.vod.line, hist ? hist.ep : 0);
        Player.ctx.resume = hist ? hist.position : 0;
        break;
      case 'd-ep':
        if (!S.vod.item) return;
        Player.openVod(S.vod.item, S.vod.line, parseInt(el.getAttribute('data-i'), 10) || 0);
        break;
      case 'd-fav':
        if (!S.vod.item) return;
        var it = S.vod.item;
        var fav = Store.toggleFav({
          key: 'vod:' + S.vod.srcId + ':' + it.id, itemId: it.id, name: it.name, pic: it.pic,
          remarks: it.remarks, srcId: S.vod.srcId
        });
        U.toast(fav ? '已收藏' : '已取消收藏');
        renderDetail(it);
        break;

      /* 历史 / 收藏 */
      case 'hist-play':
        var key = el.getAttribute('data-hkey') || el.getAttribute('data-key');
        var hlist = Store.history(), rec = null;
        for (var n = 0; n < hlist.length; n++) if (hlist[n].key === key) rec = hlist[n];
        if (!rec) return;
        if (rec.kind === 'live') {
          openLiveChannel(rec.srcId, rec.chId);
        } else {
          S.vod.srcId = rec.srcId || S.vod.srcId;
          var found = findVod(rec.itemId) || { id: rec.itemId, name: rec.name, pic: rec.pic, plays: [] };
          S.vod.pendingPlay = { line: rec.line || 0, ep: rec.ep || 0, resume: rec.position || 0, key: rec.key };
          App.show('detail', { item: found, line: rec.line || 0 });
        }
        break;
      case 'hist-del':
        Store.removeHistory(el.getAttribute('data-key'));
        Pages.history();
        break;
      case 'fav-play':
        var fkey = el.getAttribute('data-key'), favs = Store.favs(), f = null;
        for (var q = 0; q < favs.length; q++) if (favs[q].key === fkey) f = favs[q];
        if (!f) return;
        S.vod.srcId = f.srcId || S.vod.srcId;
        App.show('detail', { item: findVod(f.itemId) || { id: f.itemId, name: f.name, pic: f.pic, plays: [] } });
        break;
      case 'fav-del':
        var fk = el.getAttribute('data-key');
        Store.toggleFav({ key: fk });
        Pages.fav();
        break;
      case 'history-clear':
        Store.clearHistory();
        Pages.history();
        U.toast('历史已清空');
        break;

      /* 搜索 */
      case 'search-sys':
        openSysKeyboard();
        break;
      case 'search-go': {
        var box = $('#searchBox');
        var q = box ? String(box.value || '').replace(/^\s+|\s+$/g, '') : '';
        if (!q) { U.toast('先输入关键词'); return; }
        doSearch(q);
        break;
      }
      case 'search-input':
        KB.open('输入关键词', S.search.q, function (v) {
          Modal.close();
          if (v) doSearch(v); else Pages.search();
        });
        break;

      /* 设置 */
      case 'set-vod': panelVod(); break;
      case 'set-live': panelLive(); break;
      case 'set-epg':
        KB.open('节目单地址（XMLTV，如 http://192.168.31.1:5140/epg.xml；留空=自动）', Store.settings().epgUrl || '', function (v) {
          Store.setSetting('epgUrl', String(v || '').replace(/^\s+|\s+$/g, ''));
          S.live.epg = null; S.live.epgKey = '';
          Modal.close(); Pages.settings();
        });
        break;
      case 'set-play': panelPlay(); break;
      case 'set-pref': panelPref(); break;
      case 'set-about': panelAbout(); break;
      case 'set-clear':
        Store.clearHistory(); U.toast('历史已清空'); Pages.settings();
        break;
      case 'set-reset':
        Store.resetAll(); S.vod = { srcId: '', classes: [], clsId: '', items: [], page: 1, pagecount: 1, loading: false, item: null, line: 0 };
        S.live = { srcId: '', data: null, group: '', chans: [] };
        U.toast('已恢复默认'); Pages.settings();
        break;
      case 'set-rtp':
        KB.open('RTP→HTTP 前缀（例 http://192.168.31.1:5140/rtp）', Store.settings().rtpPrefix, function (v) {
          Store.setSetting('rtpPrefix', v); Modal.close(); panelPlay();
        });
        break;
      case 'set-proxy':
        KB.open('代理前缀（例 http://192.168.31.1:5140/proxy?url=）', Store.settings().proxy, function (v) {
          Store.setSetting('proxy', v); Modal.close(); panelPlay();
        });
        break;
      case 'set-auto':
        Store.setSetting('autoplayNext', !Store.settings().autoplayNext);
        panelPlay();
        break;
      case 'set-default':
        var opts = ['home', 'live', 'vod'], oh = '<div class="modal-title">默认启动页</div>';
        for (var o = 0; o < opts.length; o++) {
          oh += '<div class="f set-row" data-act="set-default-pick" data-id="' + opts[o] + '"><div class="ico">🏠</div>' +
            '<div><div class="txt">' + pageName(opts[o]) + '</div></div><div class="val">' +
            (Store.settings().defaultPage === opts[o] ? '当前' : '') + '</div></div>';
        }
        Modal.open(oh);
        break;
      case 'set-default-pick':
        Store.setSetting('defaultPage', id); Modal.close(); panelPref();
        break;
      case 'set-limit':
        var lims = [30, 60, 100, 200], lh = '<div class="modal-title">历史记录上限</div>';
        for (var p = 0; p < lims.length; p++) {
          lh += '<div class="f set-row" data-act="set-limit-pick" data-id="' + lims[p] + '"><div class="ico">🕘</div>' +
            '<div><div class="txt">' + lims[p] + ' 条</div></div><div class="val">' +
            (Store.settings().historyLimit === lims[p] ? '当前' : '') + '</div></div>';
        }
        Modal.open(lh);
        break;
      case 'set-limit-pick':
        Store.setSetting('historyLimit', parseInt(id, 10)); Modal.close(); panelPref();
        break;

      /* 源增删 */
      case 'vod-add-rec': {
        var rec = Api.RECOMMEND || [], had = Store.vodSources(), added2 = 0;
        for (var ri2 = 0; ri2 < rec.length; ri2++) {
          var dup2 = false;
          for (var rj = 0; rj < had.length; rj++) if (String(had[rj].api || had[rj].url) === rec[ri2].api) dup2 = true;
          if (dup2) continue;
          Store.addVodSource({ name: rec[ri2].name, api: rec[ri2].api, url: rec[ri2].api, type: 'cms' });
          added2++;
        }
        Api.refreshVod(function () {
          Modal.close();
          U.toast(added2 ? ('已添加 ' + added2 + ' 个接口，正在读取') : '推荐接口都已经在列表里了');
          if (App.page === 'settings') panelVod(); else App.show('vod');
        });
        break;
      }
      case 'src-add-vod':
        KB.open('苹果CMS 接口 或 TVBox 配置 .json 地址', '', function (v) {
          if (!v) { return; }
          Modal.close();
          KB.open('给这个源起个名字', '点播源', function (n) {
            var isCfg = /\.json(\?|#|$)/i.test(v);
            Store.addVodSource({ name: n || '点播源', api: v, url: v, type: isCfg ? 'tvbox' : 'cms' });
            Modal.close();
            U.toast(isCfg ? '已添加，正在展开配置…' : '已添加');
            Api.refreshVod(function () {
              if (App.page === 'settings') Pages.settings(); else App.show('vod');
            });
          });
        });
        break;
      case 'src-add-live':
        var mh = '<div class="modal-title">添加直播源</div><div class="modal-desc">选一种方式：填 M3U 地址，或直接粘贴 M3U 文本内容。</div>' +
          '<div class="f set-row" data-act="src-add-live-url"><div class="ico">🔗</div><div><div class="txt">添加 M3U 地址</div>' +
          '<div class="sub">例：http://192.168.31.1:5140/playlist.m3u</div></div><div class="arr">›</div></div>' +
          '<div class="f set-row" data-act="src-add-live-text"><div class="ico">📝</div><div><div class="txt">粘贴 M3U 文本</div>' +
          '<div class="sub">适合内网没有 HTTP 服务时，只适合少量频道</div></div><div class="arr">›</div></div>' +
          '<div style="margin-top:20px"><button class="f btn" data-act="close-modal">取消</button></div>';
        Modal.open(mh);
        break;
      case 'src-add-live-url':
        KB.open('M3U 地址', 'http://192.168.31.1:5140/playlist.m3u', function (v) {
          if (!v) return;
          Modal.close();
          KB.open('给这个源起个名字', '直播源', function (n) {
            Store.addLiveSource({ name: n || '直播源', type: 'url', url: v });
            Modal.close();
            U.toast('已添加');
            if (App.page === 'settings') Pages.settings(); else App.show('live');
          });
        });
        break;
      case 'src-add-live-text':
        KB.open('粘贴 M3U 文本（#EXTINF 开头）', '', function (v) {
          if (!v) return;
          Modal.close();
          Store.addLiveSource({ name: '粘贴源', type: 'text', text: v });
          U.toast('已添加');
          App.show('live');
        });
        break;
      case 'src-del':
        Store.removeSource(el.getAttribute('data-kind'), id);
        if (el.getAttribute('data-kind') === 'vod') {
          Api.refreshVod(function () { panelVod(); });
        } else {
          panelLive();
        }
        break;

      /* 播放器 */
      case 'p-pp': Player.toggle(); break;
      case 'p-close': Player.close(); break;
      case 'p-back10': Player.seek(-10); Player.showOverlay(); break;
      case 'p-fwd10': Player.seek(10); Player.showOverlay(); break;
      case 'p-prev':
        if (Player.mode === 'live') {
          var pi = Player.index - 1; if (pi < 0) pi = Player.list.length - 1;
          Player.playIndex(pi, false);
        } else if (Player.index > 0) Player.playIndex(Player.index - 1, true);
        else U.toast('已经是第一集');
        Player.showOverlay();
        break;
      case 'p-next':
        if (Player.mode === 'live') {
          var ni = Player.index + 1; if (ni >= Player.list.length) ni = 0;
          Player.playIndex(ni, false);
        } else if (Player.index < Player.list.length - 1) Player.playIndex(Player.index + 1, true);
        else U.toast('已经是最后一集');
        Player.showOverlay();
        break;
      case 'p-panel': Player.openPanel(); break;
      case 'p-chlist': Player.openChList(); break;
      case 'p-chprev': Player.openChList((Player.chPage || 0) - 1); break;
      case 'p-chnext': Player.openChList((Player.chPage || 0) + 1); break;
      case 'p-epg': Player.openChEpg(parseInt(el.getAttribute('data-i'), 10) || 0); break;
      case 'p-panel-close':
        var pp = $('#playerPanel'); if (pp) pp.classList.remove('on');
        Player.hideOverlay();
        break;
      case 'p-ep':
        var idx = parseInt(el.getAttribute('data-i'), 10) || 0;
        Player.openVod(Player.ctx.item, Player.ctx.line, idx);
        break;
      case 'p-line':
        var li = parseInt(el.getAttribute('data-i'), 10) || 0;
        Player.openVod(Player.ctx.item, li, 0);
        break;
      case 'p-ch':
        Player.playIndex(parseInt(el.getAttribute('data-i'), 10) || 0, true);
        var pc = $('#playerPanel'); if (pc) pc.classList.remove('on');
        Player.hideOverlay();
        break;
      case 'p-bar':
        var bar = el, r = bar.getBoundingClientRect();
        /* 用焦点位置模拟：每次按左右移动 5% */
        var d = Player.video.duration || 0;
        if (d) {
          var cur = Player.video.currentTime || 0;
          Player.video.currentTime = U.clamp(cur + d * 0.05, 0, d - 1);
          Player.showOverlay();
        }
        break;

      /* 键盘 */
      case 'kb-key': KB.input(el.getAttribute('data-k')); break;
      case 'kb-space': KB.input(' '); break;
      case 'kb-case': KB.upper = !KB.upper; KB.render(); break;
      case 'kb-back': KB.backspace(); break;
      case 'kb-clear': KB.value = ''; KB.render(); break;
      case 'kb-cancel': Modal.close(); break;
      case 'kb-done':
        var cb = KB.done; var val = KB.value;
        if (cb) { KB.done = null; cb(val); }
        break;
      case 'close-modal': Modal.close(); break;
    }
  }

  /* =========================== 启动 =========================== */
  function boot() {
    Store.init();
    Modal.init();
    Player.init();
    Nav.init();
    Nav.onKey = function (code, name) {
      /* 直播页：焦点在某一行最右/最左的台上时，左右键直接翻页 */
      if (App.page === 'live' && (name === 'right' || name === 'left')) {
        var ae = document.activeElement;
        if (ae && ae.getAttribute && ae.getAttribute('data-act') === 'live-ch') {
          var rr = ae.getBoundingClientRect(), cards = U.$$('#liveChannels .ch'), has = false;
          for (var ci = 0; ci < cards.length; ci++) {
            var bb = cards[ci].getBoundingClientRect();
            if (Math.abs(bb.top - rr.top) < 20) {
              if (name === 'right' && bb.left > rr.left + 5) has = true;
              if (name === 'left' && bb.left < rr.left - 5) has = true;
            }
          }
          if (!has) { livePage(name === 'right' ? 1 : -1); return true; }
        }
      }
      if (Modal.isOpen()) {
        if (name === 'back') { Modal.close(); return true; }
        return false;
      }
      if (Player.isOpen()) return Player.key(code, name);
      return false;
    };

    U.on(document, 'click', function (e) {
      var el = actParent(e.target);
      if (!el) return;
      var act = el.getAttribute('data-act');
      if (!act) return;
      U.stop(e);
      handle(act, el, e);
    });

    /* 图片加载失败 → 显示占位 */
    document.addEventListener('error', function (e) {
      var t = e.target;
      if (t && t.tagName === 'IMG') {
        t.style.display = 'none';
        var box = t.parentNode;
        if (box) box.className = (box.className || '') + ' noimg';
      }
    }, true);

    updateClock();
    setInterval(updateClock, 20000);
    fitStage();
    var sBox = $('#searchBox');
    if (sBox) {
      U.on(sBox, 'keydown', function (e) {
        if (e && (e.keyCode === 13 || e.which === 13)) {
          U.stop(e);
          var q = String(sBox.value || '').replace(/^\s+|\s+$/g, '');
          if (q) doSearch(q);
        }
      });
      /* 系统输入法打字不会触发 keydown，只能听 input/change：停手 800ms 自动搜 */
      var boxTimer = null;
      var onBoxInput = function () {
        if (boxTimer) clearTimeout(boxTimer);
        boxTimer = setTimeout(function () {
          var q = String(sBox.value || '').replace(/^\s+|\s+$/g, '');
          if (q && q !== S.search.q) doSearch(q);
        }, 800);
      };
      U.on(sBox, 'input', onBoxInput);
      U.on(sBox, 'change', onBoxInput);
      /* 系统键盘弹出/收起事件（webOS 3.0+），只做记录，方便排查 */
      U.on(document, 'keyboardStateChange', function (e) {
        try { S.kbVisible = !!(e && e.detail && e.detail.visibility); } catch (e4) { }
      });
    }
    global.addEventListener('resize', fitStage, false);
    if (global.webOS && global.webOS.platformBack) {
      try { global.webOS.platformBack(); } catch (e) { }
    }
    U.on(document, 'visibilitychange', function () {
      if (document.hidden && Player.isOpen()) {
        try { Player.video.pause(); } catch (e) { }
        Player.showOverlay();
      }
    });
    var start = Store.settings().defaultPage || 'home';
    if (['home', 'live', 'vod', 'search', 'history', 'fav', 'settings'].indexOf(start) < 0) start = 'home';
    if (start === 'home') {
      $('#heroTitle').textContent = 'CatTV';
      $('#heroMeta').textContent = '正在读取源配置…';
      $('#heroDesc').textContent = '首次启动会展开 TVBox 配置里的站点，稍等几秒。';
    }
    App.show(start);
    Api.refreshVod(function () {
      if (App.page === start) App.show(start);
    });
  }

  global.App = App;
  global.Player = Player;
  global.Pages = Pages;

  if (document.readyState === 'loading') U.on(document, 'DOMContentLoaded', boot);
  else boot();
})(window);
