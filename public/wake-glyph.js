/**
 * Vanilla WakeGlyph — ambient monospace ASCII character-comet field.
 * Mounted behind the page at low opacity, reacting to pointer velocity.
 */
(function () {
  var RAMP = " .:-=+*#%@";
  var CELL = 14;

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
    var dpr = 1;
    var cols = 0;
    var rows = 0;
    var heat = new Float32Array(0);
    var rate = new Float32Array(0);
    var ambient = new Float32Array(0);
    var last = 0;
    var pointer = { x: -1, y: -1, t: 0, has: false };

    function getInk() {
      return document.documentElement.classList.contains("dark") ? "#5eead4" : "#0f6e68";
    }
    var fg = getInk();

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = window.innerWidth;
      var h = window.innerHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = CELL * 0.85 + "px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      cols = Math.max(1, Math.ceil(w / CELL));
      rows = Math.max(1, Math.ceil(h / CELL));
      var n = cols * rows;
      heat = new Float32Array(n);
      rate = new Float32Array(n).fill(1.4);
      ambient = new Float32Array(n);

      var rand = mulberry32(0xa53f9c1 ^ (cols * 71 + rows));
      for (var i = 0; i < n; i++) {
        if (rand() < 0.032) ambient[i] = 0.08 + rand() * 0.14;
      }
    }

    function draw() {
      var w = window.innerWidth;
      var h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = fg;
      for (var gy = 0; gy < rows; gy++) {
        for (var gx = 0; gx < cols; gx++) {
          var idx = gy * cols + gx;
          var lum = Math.max(ambient[idx], heat[idx]);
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
      var cx = px / CELL;
      var cy = py / CELL;
      var r = Math.max(0.6, radiusCells);
      var minGx = Math.max(0, Math.floor(cx - r));
      var maxGx = Math.min(cols - 1, Math.ceil(cx + r));
      var minGy = Math.max(0, Math.floor(cy - r));
      var maxGy = Math.min(rows - 1, Math.ceil(cy + r));
      for (var gy = minGy; gy <= maxGy; gy++) {
        for (var gx = minGx; gx <= maxGx; gx++) {
          var d = Math.hypot(gx + 0.5 - cx, gy + 0.5 - cy);
          if (d > r) continue;
          var falloff = 1 - d / r;
          var idx = gy * cols + gx;
          if (falloff > heat[idx]) {
            heat[idx] = falloff;
            rate[idx] = decayRate;
          }
        }
      }
    }

    function onPointerMove(e) {
      var x = e.clientX;
      var y = e.clientY;
      var now = performance.now();
      if (pointer.has) {
        var dx = x - pointer.x;
        var dy = y - pointer.y;
        var dist = Math.hypot(dx, dy);
        var dt = Math.max(1, now - pointer.t);
        var speed = dist / dt;
        var radiusCells = Math.max(0.6, Math.min(2.6, 2.4 / (1 + speed * 1.6)));
        var decayRate = Math.max(0.8, Math.min(4.5, 1.0 + speed * 3.2));
        var steps = Math.max(1, Math.ceil(dist / (CELL * 0.5)));
        for (var s = 1; s <= steps; s++) {
          var t = s / steps;
          stamp(pointer.x + dx * t, pointer.y + dy * t, radiusCells, decayRate);
        }
      } else {
        stamp(x, y, 1.4, 1.4);
      }
      pointer.x = x;
      pointer.y = y;
      pointer.t = now;
      pointer.has = true;
    }

    function loop(now) {
      var dt = last ? Math.min(64, now - last) / 1000 : 1 / 60;
      last = now;
      if (!document.hidden) {
        for (var i = 0; i < heat.length; i++) {
          if (heat[i] > 0) {
            heat[i] -= rate[i] * dt;
            if (heat[i] < 0) heat[i] = 0;
          }
        }
        draw();
      }
      requestAnimationFrame(loop);
    }

    resize();
    if (reduced) {
      draw();
    } else {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      document.addEventListener("pointerleave", function () {
        pointer.has = false;
      });
      requestAnimationFrame(loop);
    }

    var resizeTimer = null;
    window.addEventListener("resize", function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        resizeTimer = null;
        resize();
        if (reduced) draw();
      }, 150);
    });

    if (typeof MutationObserver !== "undefined") {
      new MutationObserver(function () {
        fg = getInk();
        if (reduced) draw();
      }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
