/* CatTV for webOS - 遥控器焦点导航（几何就近算法，兼容 webOS 3.0 遥控器按键） */
(function (global) {
  'use strict';

  var Nav = {
    enabled: true,
    onKey: null,          /* 页面自定义按键拦截：function(code)->true 表示已消费 */
    scope: null,          /* 焦点范围：弹层 / 播放器面板打开时限制在其中 */
    lastFocus: {}
  };

  Nav.setScope = function (el) { Nav.scope = el || null; };

  var KEY = {
    37: 'left', 38: 'up', 39: 'right', 40: 'down',
    13: 'ok', 461: 'back', 8: 'back',
    415: 'play', 19: 'pause', 413: 'stop', 417: 'ff', 412: 'rew',
    33: 'pgup', 34: 'pgdn', 457: 'info', 403: 'red', 404: 'green', 405: 'yellow', 406: 'blue'
  };

  function visible(el) {
    if (!el || el.disabled) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    var cs = global.getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.opacity === '0') return false;
    return true;
  }

  function items() {
    var all = U.$$('.f', Nav.scope || document), out = [];
    for (var i = 0; i < all.length; i++) { ensure(all[i]); if (visible(all[i])) out.push(all[i]); }
    return out;
  }

  function current() {
    var a = document.activeElement;
    if (a && a.classList && a.classList.contains('f') && visible(a)) return a;
    return null;
  }

  function scrollTo(el) {
    var node = el.parentNode;
    while (node && node !== document.body && node.nodeType === 1) {
      var cs = global.getComputedStyle(node);
      var r = el.getBoundingClientRect(), nr = node.getBoundingClientRect();
      var oy = cs.overflowY, ox = cs.overflowX;
      if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 4) {
        if (r.top < nr.top + 10) node.scrollTop -= (nr.top + 10 - r.top) + 40;
        else if (r.bottom > nr.bottom - 10) node.scrollTop += (r.bottom - nr.bottom) + 40;
      }
      if ((ox === 'auto' || ox === 'scroll') && node.scrollWidth > node.clientWidth + 4) {
        if (r.left < nr.left + 10) node.scrollLeft -= (nr.left + 10 - r.left) + 80;
        else if (r.right > nr.right - 10) node.scrollLeft += (r.right - nr.right) + 80;
      }
      node = node.parentNode;
    }
  }

  function ensure(el) {
    if (el && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
  }

  function focus(el, noScroll) {
    if (!el) return;
    ensure(el);
    try { el.focus(); } catch (e) { }
    if (!noScroll) scrollTo(el);
  }

  function pick(a, dir, list) {
    var ar = a.getBoundingClientRect();
    var ax = ar.left + ar.width / 2, ay = ar.top + ar.height / 2;
    var best = null, bestScore = 1e9;
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (b === a) continue;
      var br = b.getBoundingClientRect();
      if (br.width < 2 || br.height < 2) continue;
      var bx = br.left + br.width / 2, by = br.top + br.height / 2;
      var dx = bx - ax, dy = by - ay;
      var ok = dir === 'left' ? dx < -2 : dir === 'right' ? dx > 2 : dir === 'up' ? dy < -2 : dy > 2;
      if (!ok) continue;
      var primary = (dir === 'left' || dir === 'right') ? Math.abs(dx) : Math.abs(dy);
      var secondary = (dir === 'left' || dir === 'right') ? Math.abs(dy) : Math.abs(dx);
      var score = primary + secondary * 2.5;
      if (score < bestScore) { bestScore = score; best = b; }
    }
    return best;
  }

  /* 到边界时滚动容器；返回是否真的滚动了 */
  function scrollStep(el, dir) {
    var moved = false, node = el.parentNode;
    while (node && node !== document.body && node.nodeType === 1) {
      var cs = global.getComputedStyle(node);
      var oy = cs.overflowY, ox = cs.overflowX;
      if ((dir === 'down' || dir === 'up') && (oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 4) {
        var before = node.scrollTop;
        node.scrollTop += (dir === 'down' ? 1 : -1) * Math.round(node.clientHeight * 0.8);
        if (node.scrollTop !== before) moved = true;
      }
      if ((dir === 'left' || dir === 'right') && (ox === 'auto' || ox === 'scroll') && node.scrollWidth > node.clientWidth + 4) {
        var b2 = node.scrollLeft;
        node.scrollLeft += (dir === 'right' ? 1 : -1) * Math.round(node.clientWidth * 0.8);
        if (node.scrollLeft !== b2) moved = true;
      }
      node = node.parentNode;
    }
    return moved;
  }

  function move(dir) {
    var list = items();
    if (!list.length) return;
    var a = current();
    if (!a) { focus(list[0]); return; }
    var best = pick(a, dir, list);
    if (best) { focus(best); return; }
    /* 到容器边缘：先滚动，再在滚动后的布局里找下一个 —— 长列表也能一格格走到底 */
    if (scrollStep(a, dir)) {
      var best2 = pick(a, dir, items());
      if (best2) focus(best2);
    }
  }

  /* 当前是否有真实输入框处于编辑态（系统输入法接管按键） */
  function isEditing() {
    var el = document.activeElement;
    if (!el || !el.tagName) return null;
    var t = el.tagName.toUpperCase();
    if (t === 'TEXTAREA') return el;
    if (t === 'INPUT') {
      var ty = (el.type || 'text').toLowerCase();
      if (ty === 'text' || ty === 'search' || ty === 'number' || ty === 'url' || ty === 'password') return el;
    }
    return null;
  }

  function onKeyDown(e) {
    if (!Nav.enabled) return;
    var code = e.keyCode || e.which;
    var name = KEY[code];

    /* 输入框获得焦点时（系统输入法弹出），按键全部交给系统，否则打不了字 */
    var ed = isEditing();
    if (ed) {
      if (name === 'back') {
        U.stop(e);
        try { ed.blur(); } catch (e1) { }
        return;
      }
      return;
    }

    /* 页面优先处理（播放器、输入面板） */
    if (Nav.onKey && Nav.onKey(code, name)) return;

    if (!name) return;
    if (name === 'left' || name === 'right' || name === 'up' || name === 'down') {
      var a = current();
      if (a && a.getAttribute('data-nav') === 'v') {
        /* 纵向列表内的上下仍走几何算法 */
      }
      move(name);
      U.stop(e);
      return;
    }
    if (name === 'ok') {
      var cur = current();
      if (cur) { U.stop(e); cur.click(); }
      return;
    }
    if (name === 'back') {
      U.stop(e);
      if (global.App && App.back) App.back();
      return;
    }
    if (name === 'pgup' || name === 'pgdn') {
      var list = items(), c = current();
      if (!list.length) return;
      var i = c ? list.indexOf(c) : 0;
      if (i < 0) i = 0;
      var step = 6;
      var t = list[U.clamp(i + (name === 'pgdn' ? step : -step), 0, list.length - 1)];
      focus(t);
      U.stop(e);
      return;
    }
  }

  /* 鼠标/遥控器指针：指到哪儿就把焦点放到哪儿，点击直接生效 */
  function nearestF(node) {
    var el = node;
    while (el && el !== document.body) {
      if (el.classList && el.classList.contains('f') && visible(el)) return el;
      el = el.parentNode;
    }
    return null;
  }

  function onPointerOver(e) {
    var el = nearestF(e.target);
    if (!el) return;
    var t = el.tagName ? el.tagName.toUpperCase() : '';
    if (t === 'INPUT' || t === 'TEXTAREA') return;
    if (Nav.scope && !Nav.scope.contains(el)) return;
    if (document.activeElement === el) return;
    focus(el, true);
  }

  function onPointerDown(e) {
    var el = nearestF(e.target);
    if (!el) return;
    if (Nav.scope && !Nav.scope.contains(el)) return;
    focus(el, true);
  }

  Nav.init = function () {
    U.on(document, 'keydown', onKeyDown);
    U.on(document, 'mouseover', onPointerOver);
    U.on(document, 'mousedown', onPointerDown);
    U.on(document, 'mouseup', function (e) {
      var el = nearestF(e.target);
      if (el && document.activeElement !== el) focus(el, true);
    });
  };
  Nav.focus = focus;
  Nav.items = items;
  Nav.move = move;
  Nav.current = current;

  global.Nav = Nav;
})(window);
