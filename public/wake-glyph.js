/**
 * Vanilla WakeGlyph — ambient monospace ASCII character-comet field.
 * Sleeps completely (0 rAF) when no pointer wake heat is active.
 */
(function () {
  var RAMP = " .:-=+*#%@";
  var CELL = 22;

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function boot() {
    var canvas = document.getElementById("lm-wake-glyph");
    if (!canvas || canvas.dataset.wakeReady === "1") return;
    canvas.dataset.wakeReady = "1";

    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var dpr = 1, w = 0, h = 0, cols = 0, rows = 0;
    var heat = new Float32Array(0);
    var rate = new Float32Array(0);
    var ambient = new Float32Array(0);
    var raf = 0, last = 0, hasHeat = false;
    var pointer = { x: -1, y: -1, t: 0, has: false };

    function getInk() {
      var r = document.documentElement;
      return r.dataset.theme === "dark" || r.classList.contains("dark") ? "#5eead4" : "#0f6e68";
    }
    var fg = getInk();

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = CELL * 0.78 + "px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      cols = Math.max(1, Math.ceil(w / CELL));
      rows = Math.max(1, Math.ceil(h / CELL));
      var n = cols * rows;
      heat = new Float32Array(n);
      rate = new Float32Array(n).fill(1.6);
      ambient = new Float32Array(n);
      hasHeat = false;

      var rand = mulberry32(0xa53f9c1 ^ (cols * 71 + rows));
      for (var i = 0; i < n; i++) {
        if (rand() < 0.03) ambient[i] = 0.08 + rand() * 0.14;
      }
      draw();
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = fg;
      for (var gy = 0; gy < rows; gy++) {
        for (var gx = 0; gx < cols; gx++) {
          var idx = gy * cols + gx;
          var lum = ambient[idx] > heat[idx] ? ambient[idx] : heat[idx];
          if (lum <= 0.03) continue;
          var ch = RAMP[Math.min(RAMP.length - 1, Math.floor(lum * (RAMP.length - 1)))];
          if (ch === " ") continue;
          ctx.globalAlpha = Math.min(1, 0.14 + lum * 0.86);
          ctx.fillText(ch, gx * CELL + CELL / 2, gy * CELL + CELL / 2);
        }
      }
      ctx.globalAlpha = 1;
    }

    function stamp(px, py, radiusCells, decayRate) {
      var cx = px / CELL, cy = py / CELL;
      var r = Math.max(0.6, radiusCells);
      var minGx = Math.max(0, Math.floor(cx - r)), maxGx = Math.min(cols - 1, Math.ceil(cx + r));
      var minGy = Math.max(0, Math.floor(cy - r)), maxGy = Math.min(rows - 1, Math.ceil(cy + r));
      for (var gy = minGy; gy <= maxGy; gy++) {
        for (var gx = minGx; gx <= maxGx; gx++) {
          var d = Math.hypot(gx + 0.5 - cx, gy + 0.5 - cy);
          if (d > r) continue;
          var falloff = 1 - d / r;
          var idx = gy * cols + gx;
          if (falloff > heat[idx]) {
            heat[idx] = falloff;
            rate[idx] = decayRate;
            hasHeat = true;
          }
        }
      }
    }

    function loop(now) {
      raf = 0;
      var dt = last ? Math.min(64, now - last) / 1000 : 1 / 60;
      last = now;
      var active = false;
      for (var i = 0; i < heat.length; i++) {
        if (heat[i] > 0) {
          heat[i] -= rate[i] * dt;
          if (heat[i] <= 0) heat[i] = 0;
          else active = true;
        }
      }
      hasHeat = active;
      draw();
      if (hasHeat && !document.hidden) {
        raf = requestAnimationFrame(loop);
      } else {
        last = 0;
      }
    }

    function wake() {
      if (!raf && hasHeat && !reduced) {
        last = 0;
        raf = requestAnimationFrame(loop);
      }
    }

    function onPointerMove(e) {
      var x = e.clientX, y = e.clientY, now = performance.now();
      if (pointer.has) {
        var dx = x - pointer.x, dy = y - pointer.y, dist = Math.hypot(dx, dy);
        if (dist < 2) return;
        var dt = Math.max(1, now - pointer.t), speed = dist / dt;
        var radiusCells = Math.max(0.6, Math.min(2.2, 2.0 / (1 + speed * 1.6)));
        var decayRate = Math.max(1.0, Math.min(4.5, 1.2 + speed * 3.2));
        var steps = Math.min(6, Math.max(1, Math.ceil(dist / CELL)));
        for (var s = 1; s <= steps; s++) {
          var t = s / steps;
          stamp(pointer.x + dx * t, pointer.y + dy * t, radiusCells, decayRate);
        }
      } else {
        stamp(x, y, 1.3, 1.6);
      }
      pointer.x = x;
      pointer.y = y;
      pointer.t = now;
      pointer.has = true;
      wake();
    }

    resize();
    if (!reduced) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      document.addEventListener("pointerleave", function () { pointer.has = false; });
    }

    var resizeTimer = null;
    window.addEventListener("resize", function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { resizeTimer = null; resize(); }, 180);
    });

    if (typeof MutationObserver !== "undefined") {
      new MutationObserver(function () {
        fg = getInk();
        draw();
      }).observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "data-app-theme"] });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
