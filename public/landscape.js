/* The landscape behind the homepage: ridges, light, film handoff, steps and the phone scene.
   One scroll-driven frame loop. It sleeps when nothing changes. */
(function () {
  'use strict';
  var root = document.documentElement;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (q, r) { return (r || document).querySelector(q); };
  var $$ = function (q, r) { return [].slice.call((r || document).querySelectorAll(q)); };

  // Links inside the page glide to their section. Other links work as normal.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"], a[href^="/#"]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var id = a.hash.slice(1), t = id && document.getElementById(id);
    if (!t || id === 'main') return;
    e.preventDefault();
    if (location.hash !== a.hash) history.pushState(null, '', a.hash);
    scrollTo({ top: t.getBoundingClientRect().top + scrollY + (id === 'film' && !still ? innerHeight * 1.8 : 0), behavior: still ? 'auto' : 'smooth' });
    if (!t.hasAttribute('tabindex')) t.tabIndex = -1;
    t.focus({ preventScroll: true });
  });

  /* ---------- Upgrade illustration ---------- */
  var room = $('.ls-room');
  $('#ls-upgrade').onclick = function () {
    var on = room.classList.toggle('done'), f = +room.dataset.free, d = +room.dataset.dev, t = $('.ls-ask p');
    if (!room._t) room._t = t.innerHTML;
    $('#ls-seats').textContent = on ? f + 1 + ' of ' + d : f + ' of ' + f;
    room.style.setProperty('--fill', on ? (f + 1) / d * 100 + '%' : '100%');
    if (on) { t.textContent = ''; var h = document.createElement('b'); h.textContent = 'Cursor is in.'; t.append(h, 'Same space. Same log.'); } else t.innerHTML = room._t;
    this.textContent = on ? 'Show again' : 'See it on Dev';
  };

  function cl(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function p(x, a, b) { return cl((x - a) / (b - a)); }
  function eo(x) { return 1 - Math.pow(1 - x, 3); }
  function eio(x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function mix(a, b, k) { return a + (b - a) * k; }

  /* ---------- Landscape ---------- */
  var cv = $('#ls-land'), cx = cv.getContext('2d');
  // First points come from hero-poly-bg.svg. The rest continue the range to the right.
  var RANGE = [
    { par: .34, pts: [[-40, 720], [260, 540], [560, 640], [890, 480], [1220, 590], [1480, 470]], lo: 645, hi: 480 },
    { par: .62, pts: [[-40, 800], [320, 620], [680, 710], [1040, 560], [1480, 680]], lo: 725, hi: 575 },
    { par: 1, pts: [[-40, 890], [380, 740], [740, 830], [1120, 690], [1480, 790]], lo: 838, hi: 705 },
    { par: 1.4, pts: [[-40, 950], [440, 840], [820, 910], [1200, 810], [1480, 880]], lo: 925, hi: 820 }
  ];
  var SPAN = 2000, seed = 11;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  RANGE.forEach(function (R) {
    var last = R.pts[R.pts.length - 1], up = last[1] < (R.lo + R.hi) / 2;
    while (last[0] < 1600 + SPAN * R.par + 500) {
      up = !up;
      last = [last[0] + 270 + rnd() * 150, (up ? R.hi : R.lo) + (rnd() - .5) * 46];
      R.pts.push(last);
    }
  });
  // Light keys: sky top, sky low, glow, then four ridge colours. Each ridge has a lit and a shaded face.
  var KEYS = [
    [0, 'f9faf8', 'dfeae5', 'fff6dc', 'd2e2da', 'a9c9bd', '6fa496', '2b645c'],
    [.34, 'fdfaf1', 'e6ede2', 'ffeebf', 'cfdccb', '9fc0ac', '5b9484', '1f5750'],
    [.52, 'fcf3e2', 'f3dfc7', 'ffd9a3', 'd8c9ac', '9db49b', '4c8374', '184b45'],
    [.72, '16403b', '3f7266', 'e0a070', '4f8073', '2f665c', '1b4d47', '0f332f'],
    [1, '081816', '15403a', '6fb3a2', '1f5149', '163f39', '0f2e2a', '081b18']
  ].map(function (k) { return [k[0]].concat(k.slice(1).map(function (h) { return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }); })); });
  function tone(L) {
    var i = 0; while (i < KEYS.length - 2 && L > KEYS[i + 1][0]) i++;
    var a = KEYS[i], b = KEYS[i + 1], k = cl((L - a[0]) / (b[0] - a[0]));
    return a.slice(1).map(function (c, j) { return c.map(function (v, n) { return mix(v, b[j + 1][n], k); }); });
  }
  function rgb(c, al, m) { m = m || 1; return 'rgba(' + c.map(function (v) { return Math.min(255, v * m) | 0; }).join(',') + ',' + (al == null ? 1 : al) + ')'; }
  var stars = []; for (var si = 0; si < 60; si++) stars.push([rnd(), rnd() * .5, rnd()]);
  var W = 0, H = 0, D = 1, ground = null, crest = null, introT = 0;
  function size() {
    W = cv.clientWidth; H = cv.clientHeight; D = Math.min(devicePixelRatio || 1, W < 769 ? 2 : 1.5);
    cv.width = Math.round(W * D); cv.height = Math.round(H * D);
  }
  function yAt(pts, x) { for (var i = 1; i < pts.length; i++) if (x <= pts[i][0]) return mix(pts[i - 1][1], pts[i][1], (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])); return pts[pts.length - 1][1]; }
  // c: L light, dy ridge drop, pan 0..1, zoom, rise 0..1, nodes, tip (where the log line ends, 720 is mid-screen), glow 0..1
  function draw(c) {
    var T = tone(c.L), S = Math.max(W / 1440, H / 1000) * c.zoom;
    var ox = W / 2 - 720 * S, oy = H - 1000 * S + (c.zoom - 1) * H * .18;
    cx.setTransform(D, 0, 0, D, 0, 0);
    var g = cx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgb(T[0])); g.addColorStop(.85, rgb(T[1]));
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    var gx = W * mix(.72, .3, c.pan), gy = H * mix(.16, .7, p(c.L, 0, .72)), gr = Math.max(W, H) * .5;
    g = cx.createRadialGradient(gx, gy, 0, gx, gy, gr);
    var ga = mix(.85, .4, p(c.L, .5, 1));
    g.addColorStop(0, rgb(T[2], ga)); g.addColorStop(1, rgb(T[2], 0));
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    var na = p(c.L, .74, .95);
    if (na) stars.forEach(function (s) { cx.fillStyle = 'rgba(235,246,241,' + (na * (.25 + s[2] * .6)).toFixed(2) + ')'; cx.fillRect(s[0] * W, s[1] * H, 1 + s[2], 1 + s[2]); });
    RANGE.forEach(function (R, i) {
      var sh = c.pan * SPAN * R.par, col = T[3 + i], drop = c.dy * (1 - i * .16) + (1 - eo(p(c.rise, i * .12, .64 + i * .12))) * (260 + i * 90);
      var X = function (x) { return ox + (x - sh) * S; }, Y = function (y) { return oy + (y + drop) * S; };
      if (i === 1) crest = function (x) { return [X(x), Y(yAt(R.pts, x))]; };
      if (i === 2) ground = function (sx) { return Y(yAt(R.pts, (sx - ox) / S + sh)); };
      var a = 0, b = R.pts.length - 1;
      while (a < b - 1 && X(R.pts[a + 1][0]) < 0) a++;
      while (b > a + 1 && X(R.pts[b - 1][0]) > W) b--;
      var v = R.pts.slice(a, b + 1);
      cx.beginPath(); cx.moveTo(X(v[0][0]), H + 2);
      v.forEach(function (q) { cx.lineTo(X(q[0]), Y(q[1])); });
      cx.lineTo(X(v[v.length - 1][0]), H + 2); cx.closePath();
      g = cx.createLinearGradient(0, Y(R.hi), 0, H);
      g.addColorStop(0, rgb(col, 1, 1.05)); g.addColorStop(1, rgb(col, 1, .78));
      cx.fillStyle = g; cx.fill();
      // Shaded faces fall to the right of each peak.
      cx.fillStyle = rgb(col, .55, .8);
      for (var n = 1; n < v.length; n++) if (v[n][1] > v[n - 1][1]) {
        cx.beginPath(); cx.moveTo(X(v[n - 1][0]), Y(v[n - 1][1])); cx.lineTo(X(v[n][0]), Y(v[n][1]));
        cx.lineTo(X(v[n][0] - 60), H + 2); cx.lineTo(X(v[n - 1][0] - 110), H + 2); cx.closePath(); cx.fill();
      }
      if (i < 3) {
        cx.beginPath(); v.forEach(function (q, n) { cx[n ? 'lineTo' : 'moveTo'](X(q[0]), Y(q[1])); });
        cx.strokeStyle = 'rgba(255,255,255,' + mix(.5, .14, p(c.L, .5, .8)).toFixed(2) + ')'; cx.lineWidth = 1.2; cx.stroke();
      }
      if (i === 1 && c.nodes) { // The log line: it grows with the scroll and lights a node for each section.
        var end = sh + (c.tip == null ? 720 : c.tip), from = Math.max(-40, sh - 720);
        cx.beginPath(); cx.moveTo(X(from), Y(yAt(R.pts, from)));
        R.pts.forEach(function (q) { if (q[0] > from && q[0] < end) cx.lineTo(X(q[0]), Y(q[1])); });
        cx.lineTo(X(end), Y(yAt(R.pts, end)));
        cx.globalAlpha = c.rise; cx.strokeStyle = '#d97757'; cx.lineWidth = 2; cx.stroke();
        c.nodes.concat([end]).forEach(function (x, n) {
          if (x > end || X(x) < -20 || (n < c.nodes.length && x > sh + 720)) return;
          var r = n === c.nodes.length ? 5 + (c.glow || 0) * 3 : 3.5;
          cx.fillStyle = 'rgba(217,119,87,.25)'; cx.beginPath(); cx.arc(X(x), Y(yAt(R.pts, x)), r * 2.4, 0, 7); cx.fill();
          cx.fillStyle = '#d97757'; cx.beginPath(); cx.arc(X(x), Y(yAt(R.pts, x)), r, 0, 7); cx.fill();
        });
        cx.globalAlpha = 1;
      }
    });
  }

  /* ---------- Page map ---------- */
  var LIGHT = [['#floo-root', 0], ['.mh', .1], ['#film', .2], ['#examples', .34], ['#network', .42], ['#connect', .52], ['section.control', .74], ['#objections', .78], ['#plans', .82], ['#founder', .87], ['#early-access', .94], ['#lm-meadow-footer', 1]];
  var map = [], docH = 1, phone = false, trail = $('#ls-trail'), room0 = 0;
  LIGHT.forEach(function (l) { var el = $(l[0]); if (el) { map.push({ el: el, L: l[1], top: 0 }); if (l[1] > .6) el.classList.add('ls-night'); } });
  function measure() {
    size(); phone = innerWidth <= 768;
    docH = Math.max(1, root.scrollHeight - innerHeight);
    map.forEach(function (m) { m.on = m.el.offsetHeight > 0; m.top = m.el.getBoundingClientRect().top + scrollY; });
    // On short, wide screens the ridge would reach the hero text. Lower it so the trail cards stay clear.
    var S0 = Math.max(W / 1440, H / 1000), textEnd = 0;
    for (var n = $('#floo-sub'), at = n.offsetHeight; n; n = n.offsetParent) at += n.offsetTop; // Offsets ignore the intro's movement.
    textEnd = at;
    room0 = phone ? 0 : Math.max(0, Math.min(190, (textEnd + 134 - (H - 1000 * S0 + yAt(RANGE[1].pts, AT[1]) * S0)) / (S0 * .84)));
    if (!still) placeFilm();
    placeOrbs(); wake();
  }

  /* ---------- Film ---------- */
  var film = $('#film'), stage = $('.ls-stage', film), scr = $('.ls-screen'), vid = $('#ls-video'), head = $('.ls-film-head'), bar = $('.ls-film-bar');
  var play = $('#ls-play'), sound = $('#ls-sound'), held = !!(navigator.connection && navigator.connection.saveData), F = {};
  if (!still) { vid.controls = false; vid.muted = true; }
  function label() { play.textContent = vid.ended ? 'Replay' : vid.paused ? 'Play' : 'Pause'; sound.textContent = vid.muted ? 'Play with sound' : 'Mute'; }
  ['play', 'pause', 'ended', 'volumechange'].forEach(function (n) { vid.addEventListener(n, label); });
  function go(v) { var r = v.play(); if (r && r.catch) r.catch(label); }
  play.onclick = function () { if (vid.paused) { held = false; go(vid); } else { held = true; vid.pause(); } };
  sound.onclick = function () { if (vid.muted) { vid.muted = false; vid.currentTime = 0; held = false; go(vid); } else vid.muted = true; };
  function placeFilm() {
    var vw = root.clientWidth, vh = stage.clientHeight, hh = head.offsetHeight;
    var fit = function (top, foot, side) { var w = Math.min(vw - side * 2, (vh - top - foot) * 16 / 9); return { w: w, x: (vw - w) / 2, y: top + Math.max(0, (vh - top - foot - w * 9 / 16) / 2) }; };
    if (phone) { F.full = fit(104 + hh + 20, 90, 12); F.full.y = Math.min(F.full.y, vh * .34); F.mid = F.full; bar.style.top = F.full.y + F.full.w * 9 / 16 + 16 + 'px'; }
    else { F.mid = fit(104 + hh + 26, 44, 60); F.full = fit(92, 84, 24); bar.style.top = ''; }
    F.vh = vh;
    scr.style.width = F.full.w + 'px'; scr.style.height = F.full.w * 9 / 16 + 'px';
  }
  function box(r) { var w = Math.min(r.width, r.height * 16 / 9); return { w: w, x: r.left + (r.width - w) / 2, y: r.top + Math.min((r.height - w * 9 / 16) / 2, 40) }; }
  function lerpBox(a, b, k) { return { w: mix(a.w, b.w, k), x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) }; }
  function filmFrame() {
    var r = film.getBoundingClientRect(), vh = F.vh, q = -r.top / vh, total = r.height / vh - 1;
    if (r.top > vh || r.bottom < 0) { if (!vid.paused) { vid.pause(); } scr.style.opacity = 0; bar.style.visibility = 'hidden'; return; }
    var from = box((phone ? $('.mh-card') : $('#floo-pic')).getBoundingClientRect()), to = $('#case-panel').getBoundingClientRect();
    to = { w: to.width, x: to.left, y: to.top + 70 };
    var b = lerpBox(from, F.mid, eio(p(q, .06, .95))), grow = eio(p(q, 1.2, 1.7)), out = eio(p(q, total - .95, total - .1));
    b = lerpBox(b, F.full, grow); b = lerpBox(b, to, out);
    scr.style.transform = 'translate3d(' + b.x.toFixed(1) + 'px,' + b.y.toFixed(1) + 'px,0) scale(' + (b.w / F.full.w).toFixed(4) + ')';
    scr.style.opacity = (p(q, 0, .1) * (1 - p(q, total - .28, total - .06))).toFixed(3);
    var hk = eo(p(q, .72, 1.05)) * (1 - (phone ? p(q, total - .95, total - .6) : eio(p(q, 1.15, 1.45))));
    head.style.opacity = hk.toFixed(3); head.style.filter = hk > .99 ? 'none' : 'blur(' + ((1 - hk) * 14).toFixed(1) + 'px)';
    head.style.transform = 'translateY(' + ((1 - eo(p(q, .72, 1.05))) * 24 - (phone ? 0 : eio(p(q, 1.15, 1.45)) * 90)).toFixed(1) + 'px)';
    var live = q > .95 && q < total - .7, bk = p(q, .95, 1.1) * (1 - p(q, total - .95, total - .75));
    bar.style.opacity = bk.toFixed(2); bar.style.visibility = bk > .05 ? 'visible' : 'hidden'; bar.style.pointerEvents = bk > .5 ? 'auto' : 'none';
    if (live && vid.paused && !held && !vid.ended) go(vid);
    if (!live && !vid.paused) vid.pause();
    $('#case-panel').style.opacity = q < total ? p(q, total - .3, total - .08).toFixed(3) : '';
  }

  /* ---------- Steps ---------- */
  var steps = $('.ls-steps'), cards = $$('.ls-step'), tabs = $$('.ls-tabs button'), wide = matchMedia('(min-width:900px) and (min-height:680px)');
  cards.forEach(function (c, i) { c.style.setProperty('--i', i); });
  tabs.forEach(function (t, i) { t.onclick = function () { var r = steps.getBoundingClientRect(); scrollTo({ top: r.top + scrollY + (r.height - innerHeight) * (i + .5) / 3, behavior: 'smooth' }); }; });
  function loop(v, on) { if (on && v.paused) go(v); if (!on && !v.paused) v.pause(); }
  function stepFrame() {
    var r = steps.getBoundingClientRect(), vh = innerHeight, near = r.top < vh && r.bottom > 0;
    if (!near) { cards.forEach(function (c) { loop(c.lastElementChild, false); }); return; }
    if (wide.matches) {
      var s = cl(-r.top / (r.height - vh)) * 3;
      cards.forEach(function (c, i) {
        var a = i ? eio(p(s, i - .16, i + .16)) : 1, z = i < 2 ? eio(p(s, i + .84, i + 1.16)) : 0, cp = c.firstElementChild, v = c.lastElementChild;
        var k = a * (1 - z);
        cp.style.opacity = k.toFixed(3); cp.style.filter = k > .99 ? 'none' : 'blur(' + ((1 - k) * 12).toFixed(1) + 'px)';
        cp.style.transform = 'translateY(' + ((1 - a) * 26 - z * 26).toFixed(1) + 'px)';
        v.style.opacity = a.toFixed(3); v.style.transform = 'translateY(' + ((1 - a) * 60).toFixed(1) + 'px) scale(' + (1 - z * .05).toFixed(4) + ')';
        tabs[i].lastElementChild.style.transform = 'scaleX(' + cl(s - i).toFixed(3) + ')';
        var on = s >= i - .02 && (s < i + 1 || i === 2);
        if (on) tabs[i].setAttribute('aria-current', 'step'); else tabs[i].removeAttribute('aria-current');
        loop(v, k > .1 && r.top < vh * .5);
      });
    } else {
      var rs = cards.map(function (c) { return c.getBoundingClientRect(); });
      cards.forEach(function (c, i) {
        var next = rs[i + 1], cover = next ? cl(1 - (next.top - 92) / (vh * .7)) : 0;
        c.style.transform = 'scale(' + (1 - cover * .06 * (2 - i) / 1.5).toFixed(4) + ')';
        c.firstElementChild.style.cssText = ''; var v = c.lastElementChild; v.style.opacity = ''; v.style.transform = '';
        loop(v, rs[i].top < vh * .8 && rs[i].bottom > 100 && cover < .8);
      });
    }
  }

  /* ---------- Hero trail ---------- */
  // The light runs along the ridge once. An agent lands at each stop, and the last one asks a person.
  var stops = $$('.ls-stop'), say = $('.mh-say'), AT = [130, 265, 1080, 1290], FIRST = 1900, GAP = 1750, HOP = 1150, TRAIL_END = FIRST + GAP * 3 + 1100, saying = -1;
  var SAY = ['ChatGPT writes down the plan', 'Claude takes the next job', 'Gemini checks the work', 'Cursor asks you before it ships'];
  function stopX(i) { return phone ? 720 + ([.15, .39, .64, .87][i] - .5) * W / (Math.max(W / 1440, H / 1000)) : AT[i]; }
  function tipAt(t) {
    if (still) return stopX(3);
    var x = stopX(0) - 260;
    for (var i = 0; i < 4; i++) x = mix(x, stopX(i), eio(p(t, FIRST + i * GAP - HOP, FIRST + i * GAP)));
    return x;
  }
  function moving(t) { for (var i = 0, m = 0; i < 4; i++) m = Math.max(m, Math.sin(Math.PI * p(t, FIRST + i * GAP - HOP, FIRST + i * GAP + 250))); return still ? 0 : m; }
  function trailFrame(y) {
    var gone = p(y, innerHeight * .04, innerHeight * .4);
    trail.style.visibility = gone < 1 ? 'visible' : 'hidden';
    if (gone >= 1) { if (say) say.style.opacity = 0; return; }
    trail.style.opacity = (1 - gone).toFixed(3);
    if (!phone) stops.forEach(function (el, i) {
      var t = still ? 1e6 : introT - FIRST - i * GAP, land = p(t, -120, 420), q = crest(AT[i]), card = eo(p(t, 260, 760));
      // A drop, one small bounce, then rest on the ridge.
      var fall = land < .6 ? 1 - Math.pow(land / .6, 2) : 0, bounce = land > .6 ? Math.sin((land - .6) / .4 * Math.PI) * 9 : 0;
      el.style.opacity = p(land, 0, .3).toFixed(3);
      el.style.transform = 'translate3d(' + q[0].toFixed(1) + 'px,' + (q[1] - 4 - fall * 90 - bounce).toFixed(1) + 'px,0)';
      var c = el.lastElementChild; c.style.opacity = card.toFixed(3); c.style.transform = 'translateY(' + ((1 - card) * 12).toFixed(1) + 'px)';
    });
    else if (say && !still) {
      var n = Math.min(3, Math.floor((introT - FIRST) / GAP)), a = n < 0 ? 0 : eo(p(introT - FIRST - n * GAP, 0, 350)) * (n < 3 ? 1 - p(introT - FIRST - n * GAP, GAP - 300, GAP - 40) : 1);
      if (n >= 0 && n !== saying) { saying = n; say.firstElementChild.textContent = SAY[n]; say.classList.toggle('is-ask', n === 3); }
      var low = Math.max.apply(null, orbs.map(function (o) { return o.getBoundingClientRect().bottom; }));
      say.style.opacity = (a * (1 - gone)).toFixed(3);
      say.style.transform = 'translateY(' + (Math.min(low + 14, innerHeight - 52) - say.offsetParent.getBoundingClientRect().top + (1 - a) * 8).toFixed(1) + 'px)';
    }
  }

  /* ---------- Phone scene ---------- */
  var mh = $('.mh'), card = $('.mh-card'), caps = $$('.mh-cap'), orbs = $$('.mh-orb'), rows = $$('.mh-row'), lines = $$('.mh-lines path'), askEl = $('.mh-ask'), ok = $('.mh-ok'), O = [];
  function placeOrbs() {
    if (!phone || still) return;
    var st = $('.ls-stage', mh), vw = st.clientWidth, vh = st.clientHeight, list = $('.mh-card ol');
    var home = [[.15, -.075], [.39, -.125], [.64, -.12], [.87, -.07]];
    O = orbs.map(function (o, i) {
      var a = [home[i][0] * vw, card.offsetTop + home[i][1] * vh];
      var b = [card.offsetLeft + rows[i].offsetLeft + 22, card.offsetTop + rows[i].offsetTop + rows[i].offsetHeight / 2];
      var m = [i < 2 ? -vw * .12 : vw * 1.12, (a[1] + b[1]) / 2 + vh * .04];
      lines[i].setAttribute('d', 'M' + a + ' Q' + m + ' ' + b);
      return { a: a, b: b, m: m };
    });
  }
  function mhFrame() {
    if (!phone || still || !O.length) return;
    var r = mh.getBoundingClientRect(), vh = innerHeight;
    if (r.top > vh * 1.1 || r.bottom < 0) return;
    var q = -r.top / vh, end = r.height / vh - 1.35, s = cl(q / end), come = p(q, -1, 0);
    // The card tips up from the ridge, then floats as the scene plays.
    var up = eo(p(q, -.75, .05));
    card.style.transform = 'perspective(1000px) translate3d(0,' + ((1 - up) * 120).toFixed(1) + 'px,0) rotateX(' + ((1 - up) * 38 - Math.sin(s * 9) * 1.6).toFixed(2) + 'deg) rotateY(' + (Math.sin(s * 7) * 3).toFixed(2) + 'deg) scale(' + (.86 + up * .14).toFixed(3) + ')';
    var win = [[-.3, -.02, .24, .3], [.3, .36, .6, .66], [.66, .72, 1.2, 1.3]];
    caps.forEach(function (c, i) {
      var w = win[i], x = i ? s : q < 0 ? q : s, a = eo(p(x, w[0], w[1])), z = eio(p(s, w[2], w[3])), k = a * (1 - z);
      c.style.opacity = k.toFixed(3); c.style.filter = k > .99 ? 'none' : 'blur(' + ((1 - k) * 12).toFixed(1) + 'px)';
      c.style.transform = 'translateY(' + ((1 - a) * 30 - z * 34).toFixed(1) + 'px)';
    });
    var clear = $('#floo-owner').getBoundingClientRect().bottom + 40; // Keep the icons off the button and link.
    orbs.forEach(function (o, i) {
      var g = O[i], pop = eo(p(introT, 900 + i * 170, 1500 + i * 170)), lift = eio(p(come, .3 + i * .05, .85 + i * .05)), t0 = .06 + i * .125, k = eio(p(s, t0, t0 + .16)), land = p(s, t0 + .13, t0 + .17);
      var j = 1 - k, x = j * j * g.a[0] + 2 * j * k * g.m[0] + k * k * g.b[0], y = j * j * g.a[1] + 2 * j * k * g.m[1] + k * k * g.b[1];
      y += Math.sin(s * 14 + i * 1.7) * 7 * j;
      // At rest the icons sit on the near ridge. They lift off as the card arrives.
      if (lift < 1) y = mix(Math.max(Math.min(ground(x) - 22, vh * .9), clear) - r.top, y, lift);
      y -= (1 - pop) * 120 + Math.sin(Math.PI * p(introT, FIRST + i * GAP - 150, FIRST + i * GAP + 450)) * 18 * (1 - come);
      o.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + (Math.sin(k * 3.14) * (i < 2 ? -24 : 24)).toFixed(1) + 'deg) scale(' + mix(pop * (1 + Math.sin(k * 3.14) * .35), .42, eio(p(k, .55, 1))).toFixed(3) + ')';
      o.style.opacity = (pop * (1 - land)).toFixed(3);
      lines[i].style.strokeDashoffset = (1 - k).toFixed(3); lines[i].style.opacity = (.9 * (1 - p(s, t0 + .16, t0 + .26))).toFixed(2);
      fillRow(i, eo(p(s, t0 + .13, t0 + .2)));
    });
    var a = eio(p(s, .7, .79)), press = p(s, .84, .9), z = eio(p(s, .93, .98));
    askEl.style.opacity = (a * (1 - z)).toFixed(3); askEl.style.visibility = a > .01 && z < .99 ? 'visible' : 'hidden';
    askEl.style.transform = 'translateY(' + ((1 - a) * 150 + z * 60).toFixed(1) + 'px) scale(' + (1 - Math.sin(press * 3.14) * .035).toFixed(4) + ')';
    ok.style.setProperty('--r', (press * 120).toFixed(1) + '%');
    fillRow(4, eo(p(s, .94, 1)));
  }
  function fillRow(i, k) {
    var c = rows[i].children;
    c[0].style.opacity = k.toFixed(3); c[1].style.opacity = k.toFixed(3); c[1].style.transform = 'translateX(' + ((1 - k) * 22).toFixed(1) + 'px)';
    rows[i].style.transform = 'scale(' + (1 + Math.sin(k * 3.14) * .03).toFixed(4) + ')';
  }

  /* ---------- Section reveals, the hero's blur and lift ---------- */
  var heads = $$('.section > .section-title, .ls-steps .section-title');
  var lifts = $$('.home .section > .split > *, .ls-panel, .dashboard-showcase, .connect-card, .objection-card, .preview-plan-card, .founder-card, .early-access-card, .network-hub-wrap')
    .filter(function (e) { return e.id !== 'dashboard-preview' && e.id !== 'case-panel'; });
  function reveals() {
    var vh = innerHeight, rs = heads.map(function (h) { return h.getBoundingClientRect(); }), ls = lifts.map(function (h) { return h.offsetParent ? h.getBoundingClientRect() : null; });
    heads.forEach(function (h, i) {
      var r = rs[i]; if (r.top > vh * 1.2 || r.bottom < -200) return;
      var pinned = wide.matches && h.closest('.ls-steps');
      var y = pinned ? steps.getBoundingClientRect().top + vh * .1 : r.top - (h._y || 0);
      var a = eo(p(vh - y, vh * .3, vh * .58)), z = pinned ? 0 : eio(p(110 - (r.bottom - (h._y || 0)), 0, 110)), k = a * (1 - z);
      h._y = (1 - a) * 34;
      h.style.opacity = k.toFixed(3); h.style.filter = k > .99 ? 'none' : 'blur(' + ((1 - k) * 14).toFixed(1) + 'px)'; h.style.transform = 'translateY(' + h._y.toFixed(1) + 'px)';
    });
    lifts.forEach(function (h, i) {
      var r = ls[i]; if (!r || r.top > vh * 1.4 || r.bottom < -200) return;
      var a = eo(p(vh - (r.top - (h._y || 0)), 0, vh * .34)); h._y = (1 - a) * 90;
      h.style.transform = a > .999 ? '' : 'translateY(' + h._y.toFixed(1) + 'px) scale(' + (.96 + a * .04).toFixed(4) + ')';
    });
  }

  /* ---------- Loop ---------- */
  var raf = 0, sy = scrollY, t0 = performance.now(), INTRO = 2200, prev = 0;
  function camera(y) {
    var vh = innerHeight, L = 0, last = 0, nodes = [];
    map.forEach(function (m, i) {
      if (!m.on) return;
      var k = i ? p(y + vh - m.top, vh * .05, vh * .5) : 1; k = k * k * (3 - 2 * k);
      L += (m.L - last) * k; last = m.L;
      nodes.push(cl(m.top / docH) * SPAN * RANGE[1].par + 720);
    });
    var hero = p(y, 0, 1.4 * vh), mz = phone && mh.offsetHeight ? p(y, vh * .3, mh.offsetTop + mh.offsetHeight * .5) : 0;
    var foot = map[map.length - 1], low = p(y + vh - foot.top, 0, vh);
    var dy = phone ? mix(mix(60, -150, Math.sin(mz * 3.14) * .9), 190, p(y, mh.offsetTop + mh.offsetHeight - vh * 1.4, mh.offsetTop + mh.offsetHeight)) : mix(room0, 190, eio(hero));
    return { L: L, dy: mix(dy, 60, low), pan: still ? 0 : cl(y / docH), zoom: phone ? 1 + Math.sin(mz * 3.14) * .35 : 1 + .06 * Math.sin(hero * 3.14), nodes: nodes };
  }
  function frame(now) {
    raf = 0;
    var target = Math.max(0, scrollY), dt = Math.min(50, now - (prev || now) || 16); prev = now;
    sy = still ? target : sy + (target - sy) * (1 - Math.pow(.88, dt / 16.7));
    if (Math.abs(target - sy) < .4) sy = target;
    var t = introT = now - t0, c = camera(sy);
    if (still) c.dy = sy > innerHeight ? 190 : room0;
    c.rise = still ? 1 : cl(t / INTRO);
    c.tip = mix(tipAt(t), 720, eio(p(sy, innerHeight * .1, innerHeight * .7))); c.glow = moving(t) * (1 - p(sy, 0, innerHeight * .4));
    draw(c); mark(target);
    if (!still) { mhFrame(); filmFrame(); stepFrame(); reveals(); }
    trailFrame(sy);
    if (sy !== target || c.rise < 1 || (!still && t < TRAIL_END && sy < innerHeight)) wake(); else prev = 0;
  }
  // Header: show reading progress and the section in view.
  var bar0 = $('.nav'), links = null;
  function mark(y) {
    if (!links || !links.length) links = $$('.nav-list a[href^="/#"]').map(function (a) { return { a: a, el: document.getElementById(a.getAttribute('href').slice(2)) }; });
    bar0.style.setProperty('--ls-read', cl(y / docH).toFixed(4));
    var now = null, vh = innerHeight;
    links.forEach(function (l) { var s = l.el.closest('section'), r = s.getBoundingClientRect(); if (r.top < vh * .45 && r.bottom > vh * .45) now = l; });
    if (now && now.a.hash === '#examples' && film.getBoundingClientRect().bottom > vh * .6) now = null;
    links.forEach(function (l) { if (l === now) l.a.setAttribute('aria-current', 'location'); else l.a.removeAttribute('aria-current'); });
  }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', measure);
  addEventListener('load', measure);
  var sizeWatch = new ResizeObserver(function () { var h = root.scrollHeight; if (h !== sizeWatch.h) { sizeWatch.h = h; measure(); } });
  sizeWatch.observe(document.body);
  if (still) { $$('.ls-loop').forEach(function (v) { v.controls = true; }); }
  label(); measure();
})();
