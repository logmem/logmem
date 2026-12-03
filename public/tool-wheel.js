(function () {
  'use strict';

  var host = document.querySelector('[data-tool-wheel]');
  if (!host || typeof Path2D === 'undefined') return;

  var LOGMEM_MARK =
    'M6 2h12a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zm3 5a1.5 1.5 0 0 0-1.5 1.5v7a1.5 1.5 0 0 0 3 0v-7A1.5 1.5 0 0 0 9 7zm6 0a1.5 1.5 0 0 0-1.5 1.5v7a1.5 1.5 0 0 0 3 0v-7A1.5 1.5 0 0 0 15 7z';

  var ITEMS = [
    { label: 'Claude', src: '/home-assets/agents/claude.png' },
    { label: 'ChatGPT', src: '/home-assets/agents/chatgpt.svg' },
    { label: 'Cursor', src: '/home-assets/agents/cursor.svg' },
    { label: 'Codex', src: '/home-assets/agents/codex.svg' },
    { label: 'Gemini', src: '/home-assets/agents/gemini.png' },
    { label: 'Claude Code', src: '/home-assets/agents/claude-code.png' },
    { label: 'OpenCode', src: '/home-assets/agents/opencode.svg' },
    { label: 'Hermes', src: '/home-assets/agents/hermes.png' },
    { label: 'Muse', src: '/home-assets/agents/muse.jpg' }
  ];

  var BOX_W = 939, BOX_H = 540;
  var CX = 469, RING_CY = 40, RING_R = 391, SLOT_DEG = 25.58;
  var HUB_CY = 207, FOCUS_CY = 420.5, DISC_R = 36, BIG = 1.735;
  var HUB_R = 62.5, HALO_R = 69.5, PULL = 10.5, ICON = 36;
  var ROT_DUR = 14.53 / 30, ROT_LEAD = (66 - 50.93) / 30, SWITCH_AT = 0.518, SCALE_DUR = 9.5 / 30, COMET_LEN = 30;
  var INTERVAL = 2.2;

  var canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;';
  host.innerHTML = '';
  host.appendChild(canvas);

  var labelBadge = document.createElement('div');
  labelBadge.style.cssText = 'position:absolute;bottom:16px;left:50%;transform:translateX(-50%);padding:6px 14px;border-radius:9999px;background:#fff;border:1px solid #d9e5e2;font-size:13px;font-weight:600;color:#0f6e68;box-shadow:0 4px 12px rgba(15,110,104,0.08);pointer-events:none;';
  host.style.position = 'relative';
  host.appendChild(labelBadge);

  var images = ITEMS.map(function (it) {
    var img = new Image();
    img.src = it.src;
    return img;
  });
  var mark = new Path2D(LOGMEM_MARK);
  var n = ITEMS.length;

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function mod(a, m) { return ((a % m) + m) % m; }

  var L = {
    T: 0, last: -1, rot0: 0, rot1: 0, animStart: -1, animDur: ROT_DUR,
    nextStepAt: INTERVAL - ROT_LEAD, shown: 0,
    scales: new Map([[0, { from: 0, to: 1, start: -0.25 }]]),
    hover: false,
    reduced: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  };
  labelBadge.textContent = ITEMS[0].label;

  function rotAt(T) {
    if (L.animStart < 0 || T >= L.animStart + L.animDur) return L.rot1;
    if (T <= L.animStart) return L.rot0;
    return L.rot0 + (L.rot1 - L.rot0) * ((T - L.animStart) / L.animDur);
  }
  function scaleOf(j, T) {
    var tw = L.scales.get(j);
    if (!tw) return 0;
    var d = L.reduced ? 0 : SCALE_DUR;
    var p = d <= 0 ? 1 : ease(clamp01((T - tw.start) / d));
    return tw.from + (tw.to - tw.from) * p;
  }
  function placeItems(T) {
    var rot = rotAt(T), out = [];
    for (var j = Math.floor(rot) - 6; j <= Math.ceil(rot) + 6; j++) {
      var off = j - rot;
      if (Math.abs(off) > 5.6) continue;
      var deg = 90 + off * SLOT_DEG;
      var dd = Math.abs(deg - 90);
      var pull = PULL * Math.max(0, 1 - (dd / 12) * (dd / 12));
      var a = (deg * Math.PI) / 180;
      var r = RING_R - pull;
      out.push({ j: j, x: CX + r * Math.cos(a), y: RING_CY + r * Math.sin(a), s: 1 + (BIG - 1) * scaleOf(j, T) });
    }
    out.sort(function (a, b) { return a.s - b.s; });
    return out;
  }

  host.addEventListener('pointerenter', function () { L.hover = true; });
  host.addEventListener('pointerleave', function () { L.hover = false; });

  var ctx = canvas.getContext('2d');
  var w = 0, h = 0;
  function resize() {
    w = host.clientWidth || 900;
    h = host.clientHeight || 540;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  function frame() {
    requestAnimationFrame(frame);
    var now = performance.now() / 1000;
    if (L.last < 0) L.last = now;
    var dt = Math.min(0.1, Math.max(0, now - L.last));
    L.last = now;
    L.T += dt;
    var T = L.T;

    while (T >= L.nextStepAt) {
      var at = L.nextStepAt;
      L.nextStepAt += INTERVAL;
      if (!L.hover && !L.reduced && (L.animStart < 0 || at >= L.animStart + L.animDur)) {
        L.rot0 = L.rot1;
        L.rot1 = L.rot1 + 1;
        L.animStart = at;
        L.animDur = ROT_DUR;
      }
    }

    var rot = rotAt(T);
    var next = Math.floor(rot + (1 - SWITCH_AT));
    while (L.shown !== next) {
      var dir = next > L.shown ? 1 : -1;
      var to = L.shown + dir;
      L.scales.set(L.shown, { from: scaleOf(L.shown, T), to: 0, start: T });
      L.scales.set(to, { from: scaleOf(to, T), to: 1, start: T });
      L.shown = to;
      labelBadge.textContent = ITEMS[mod(to, n)].label;
    }

    var k = Math.min(w / BOX_W, h / BOX_H);
    var ox = (w - BOX_W * k) / 2;
    var oy = (h - BOX_H * k) / 2;
    var X = function (x) { return ox + x * k; };
    var Y = function (y) { return oy + y * k; };

    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#dce7e4';
    ctx.lineWidth = Math.max(1, k);
    ctx.beginPath();
    ctx.arc(X(CX), Y(RING_CY), RING_R * k, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(X(CX), Y(HUB_CY + HALO_R));
    ctx.lineTo(X(CX), Y(FOCUS_CY - HALO_R));
    ctx.stroke();

    [HUB_CY, FOCUS_CY].forEach(function (cy) {
      ctx.beginPath();
      ctx.arc(X(CX), Y(cy), HALO_R * k, 0, Math.PI * 2);
      ctx.fillStyle = '#f8fbfa';
      ctx.fill();
      ctx.strokeStyle = '#dce7e4';
      ctx.stroke();
    });

    placeItems(T).forEach(function (it) {
      var x = X(it.x), y = Y(it.y), r = DISC_R * it.s * k;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(15,110,104,0.10)';
      ctx.shadowBlur = 10 * k;
      ctx.shadowOffsetY = 3 * k;
      ctx.fill();
      ctx.restore();

      var img = images[mod(it.j, n)];
      if (img && img.complete && img.naturalWidth > 0) {
        var sz = ICON * it.s * k;
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, sz * 0.55, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, x - sz / 2, y - sz / 2, sz, sz);
        ctx.restore();
      }
    });

    ctx.save();
    ctx.beginPath();
    ctx.arc(X(CX), Y(HUB_CY), HUB_R * k, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(15,110,104,0.14)';
    ctx.shadowBlur = 14 * k;
    ctx.fill();
    ctx.restore();

    var msz = 46 * k;
    ctx.save();
    ctx.translate(X(CX) - msz / 2, Y(HUB_CY) - msz / 2);
    ctx.scale(msz / 24, msz / 24);
    ctx.fillStyle = '#0f6e68';
    ctx.fill(mark, 'evenodd');
    ctx.restore();

    if (!L.reduced) {
      var cycle = mod(T, INTERVAL);
      var LOOP = 2 * Math.PI * HALO_R;
      var SEG = FOCUS_CY - HALO_R - (HUB_CY + HALO_R);
      var TOTAL = 2 * LOOP + 2 * SEG;
      function at(s) {
        s = mod(s, TOTAL);
        if (s < LOOP) { var th = Math.PI / 2 - s / HALO_R; return [CX + HALO_R * Math.cos(th), HUB_CY + HALO_R * Math.sin(th)]; }
        s -= LOOP;
        if (s < SEG) return [CX, HUB_CY + HALO_R + s];
        s -= SEG;
        if (s < LOOP) { var th2 = -Math.PI / 2 + s / HALO_R; return [CX + HALO_R * Math.cos(th2), FOCUS_CY + HALO_R * Math.sin(th2)]; }
        s -= LOOP;
        return [CX, FOCUS_CY - HALO_R - s];
      }
      var head = (cycle / INTERVAL) * TOTAL + 3;
      ctx.strokeStyle = '#0f6e68';
      ctx.lineWidth = Math.max(1.2, 1.5 * k);
      ctx.lineCap = 'round';
      for (var i = 0; i < 12; i++) {
        var s0 = head - COMET_LEN + (COMET_LEN * i) / 12;
        var s1 = head - COMET_LEN + (COMET_LEN * (i + 1)) / 12;
        ctx.globalAlpha = 0.9 * Math.min(1, Math.sin(Math.PI * Math.min(1, ((i + 0.5) / 12) * 1.15)) * 1.6);
        var p0 = at(s0), p1 = at(s1);
        ctx.beginPath();
        ctx.moveTo(X(p0[0]), Y(p0[1]));
        ctx.lineTo(X(p1[0]), Y(p1[1]));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
  requestAnimationFrame(frame);
})();
