/**
 * Vanilla Sticker Slap Footer for LogMem (#lm-sticker-footer)
 * Features the single-stroke script "logmem" wordmark, Pad mascot die-cut sticker,
 * draggable LogMem stickers (double-click to reset), click-to-copy email, and credits popover.
 */
(function () {
  var SCRIPT = {
    a: [10.2, "M0 -1C1.4 -1.4 1.4 -9.6 4.3 -10C2.5 -10 1 -7.8 1 -5C1 -2.2 2.5 0 4.3 0C6.1 0 7.6 -2.2 7.6 -5L7.8 -10L7.8 -3C7.8 -0.8 8.8 -1 10.2 -1"],
    e: [9.4, "M0 -1C3.4 -2.4 8 -4.4 8 -7.6C8 -9.4 6.6 -10.4 4.8 -10.4C2.2 -10.4 0.8 -7.8 0.8 -5C0.8 -1.8 2.6 0 5 0C6.8 0 8 -1 9.4 -1"],
    g: [9.6, "M0 -1C1.4 -1.4 1.4 -9.6 4.3 -10C2.5 -10 1 -7.8 1 -5C1 -2.2 2.5 0 4.3 0C6.1 0 7.6 -2.2 7.6 -5L7.8 -10L7.8 4C7.8 8.6 5.8 9.6 4.2 9.6C2 9.6 1.4 7.6 2.8 6C4.6 4 7.4 1.4 9.6 -1"],
    l: [6.4, "M0 -1C2.8 -3 6.2 -12 6 -16.4C5.8 -19.8 1.8 -20 1.8 -16.4L1.8 -3.2C1.8 -0.6 4 -1 6.4 -1"],
    m: [14.6, "M0 -1C1.2 -1.6 1.6 -6 1.8 -9.6L1.8 -1L1.8 -5.6C2.4 -8.6 3.4 -10 4.8 -10C6.2 -10 7 -9 7 -7L7 -1L7 -5.6C7.6 -8.6 8.6 -10 10 -10C11.4 -10 12.2 -9 12.2 -7L12.2 -3C12.2 -0.8 13.2 -1 14.6 -1"],
    o: [9, "M0 -1C1.4 -1.4 1.4 -9.6 4.3 -10C2.5 -10 1 -7.8 1 -5C1 -2.2 2.5 0 4.3 0C6.1 0 7.6 -2.2 7.6 -5C7.6 -7.8 6.1 -10 4.3 -10C6 -10 7.4 -9.2 9 -9", "", 1],
  };

  var SX = 1.22;
  var TRACK = 1;
  var STROKE = 3.3;

  function round(v) { return Math.round(v * 100) / 100; }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function hash(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

  function place(d, dx) {
    var k = 0;
    return d.replace(/-?\d*\.?\d+/g, function (n) {
      return k++ % 2 === 0 ? String(round(+n * SX + dx)) : n;
    });
  }

  function layoutScript(text) {
    var clean = String(text || "").toLowerCase();
    var x = 0;
    var main = "";
    var boxes = [];
    var lift = true;
    var top = 0;
    var bottom = 0;
    for (var i = 0; i < clean.length; i++) {
      var g = SCRIPT[clean[i]];
      if (!g) continue;
      var d = place(g[1], x);
      main += lift ? d : "L" + d.slice(1);
      var ys = (g[1].match(/-?\d*\.?\d+/g) || []).map(Number).filter(function (_, idx) { return idx % 2 === 1; });
      var t = Math.min.apply(null, ys);
      top = Math.min(top, t);
      bottom = Math.max.apply(null, [bottom].concat(ys));
      boxes.push({ x0: round(x), x1: round(x + g[0] * SX), top: t });
      lift = !!g[3];
      x += g[0] * SX + TRACK;
    }
    return { main: main, width: boxes.length ? round(x - TRACK) : 0, top: top, bottom: bottom, boxes: boxes };
  }

  function starPath(points, outer, inner, cx, cy, wobble, seed) {
    var pts = [];
    for (var i = 0; i < points * 2; i++) {
      var a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
      var r = i % 2 ? inner : outer * (1 + (hash(i * 9.7 + seed) - 0.5) * wobble);
      pts.push(round(cx + Math.cos(a) * r) + " " + round(cy + Math.sin(a) * r));
    }
    return "M" + pts.join("L") + "Z";
  }

  function stickerSvg(kind) {
    var padArt =
      '<rect x="14" y="14" width="92" height="92" rx="24" fill="#fff" stroke="#fff" stroke-width="11" stroke-linejoin="round"/>' +
      '<rect x="14" y="14" width="92" height="92" rx="24" fill="#141715"/>' +
      '<rect x="24" y="24" width="72" height="72" rx="16" fill="#0f6e68"/>' +
      '<circle cx="46" cy="54" r="7" fill="#fff"/><circle cx="74" cy="54" r="7" fill="#fff"/>' +
      '<circle cx="48" cy="54" r="3" fill="#141715"/><circle cx="76" cy="54" r="3" fill="#141715"/>' +
      '<path d="M47 73Q60 82 73 73" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>' +
      '<circle cx="88" cy="30" r="6" fill="#d97757"/>';

    if (kind === "pad") return '<svg viewBox="-6 -6 132 132" aria-hidden="true">' + padArt + "</svg>";
    if (kind === "burst") {
      var bp = starPath(13, 54, 39, 60, 60, 0.2, 4);
      var bp2 = starPath(13, 44, 33, 60, 60, 0.2, 4);
      return (
        '<svg viewBox="-6 -6 132 132" aria-hidden="true">' +
        '<path d="' + bp + '" fill="#fff" stroke="#fff" stroke-width="11" stroke-linejoin="round"/>' +
        '<path d="' + bp + '" fill="#d97757"/><path d="' + bp2 + '" fill="#e68a6a"/>' +
        '<text x="60" y="65" text-anchor="middle" font-size="22" font-weight="800" fill="#141715">brief</text>' +
        "</svg>"
      );
    }
    if (kind === "bubble") {
      var bbl = "M24 22H96A14 14 0 0 1 110 36V70A14 14 0 0 1 96 84H56L34 102L38 84H24A14 14 0 0 1 10 70V36A14 14 0 0 1 24 22Z";
      return (
        '<svg viewBox="-6 -6 132 132" aria-hidden="true">' +
        '<path d="' + bbl + '" fill="#fff" stroke="#fff" stroke-width="11" stroke-linejoin="round"/>' +
        '<path d="' + bbl + '" fill="#f7f6f2"/>' +
        '<text x="60" y="60" text-anchor="middle" font-size="21" font-weight="800" fill="#0f6e68">sync!</text>' +
        "</svg>"
      );
    }
    if (kind === "bolt") {
      var blt = "M70 8L26 66H55L44 112L94 48H64Z";
      return (
        '<svg viewBox="-6 -6 132 132" aria-hidden="true">' +
        '<path d="' + blt + '" fill="#fff" stroke="#fff" stroke-width="11" stroke-linejoin="round"/>' +
        '<path d="' + blt + '" fill="#f3d27a"/>' +
        "</svg>"
      );
    }
    // smiley
    return (
      '<svg viewBox="-6 -6 132 132" aria-hidden="true">' +
      '<circle cx="60" cy="60" r="50" fill="#fff" stroke="#fff" stroke-width="11"/>' +
      '<circle cx="60" cy="60" r="50" fill="#1b4d4a"/>' +
      '<circle cx="60" cy="60" r="40" fill="none" stroke="#fff" stroke-width="3" opacity=".9"/>' +
      '<ellipse cx="47" cy="50" rx="4" ry="7.5" fill="#fff"/><ellipse cx="73" cy="50" rx="4" ry="7.5" fill="#fff"/>' +
      '<path d="M36 66Q60 92 84 66" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>' +
      "</svg>"
    );
  }

  function boot() {
    var root = document.getElementById("lm-sticker-footer");
    if (!root || root.dataset.ssfReady === "1") return;
    root.dataset.ssfReady = "1";

    var word = layoutScript("logmem");
    var pad = STROKE / 2 + 0.6;
    var vbX = -1.4 - pad;
    var vbY = word.top - pad;
    var vbW = Math.max(word.width, 1) + 2.8 + pad * 2;
    var vbH = word.bottom + pad - vbY;

    var STICKERS = [
      { kind: "pad", label: "Pad mascot sticker", x: 14, y: 34, size: 11, rot: -10, delay: 0.7 },
      { kind: "burst", label: "Brief sticker", x: 32, y: 20, size: 10.5, rot: 12, delay: 0.9 },
      { kind: "bubble", label: "Sync sticker", x: 52, y: 26, size: 10.5, rot: -6, delay: 1.1 },
      { kind: "bolt", label: "Handoff bolt sticker", x: 70, y: 18, size: 9.5, rot: 14, delay: 1.3 },
      { kind: "smiley", label: "Ready sticker", x: 86, y: 34, size: 10, rot: -8, delay: 1.5 },
    ];

    root.innerHTML =
      '<div class="ssf-top">' +
      '  <a class="ssf-nav" href="/onboarding">' +
      '    <svg viewBox="-50 -50 100 100" aria-hidden="true"><path d="' + starPath(11, 48, 30, 0, 0, 0.3, 7) + '" fill="currentColor"/></svg>' +
      "    <span>setup</span>" +
      "  </a>" +
      '  <a class="ssf-logo" href="#main" aria-label="LogMem home">' +
      '    <svg viewBox="' + [vbX, vbY, vbW, vbH].map(round).join(" ") + '" aria-hidden="true">' +
      '      <path d="' + word.main + '" transform="skewX(-9)"/>' +
      "    </svg>" +
      "  </a>" +
      '  <a class="ssf-chat" href="/connect" aria-label="Connect an agent">' +
      '    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6A9.4 9.4 0 0 0 3.9 16.8L2.7 21.3L7.3 20.1A9.4 9.4 0 1 0 12 2.6Z" fill="currentColor"/><circle cx="9" cy="12" r="1.4" fill="var(--ssf-paper)"/><circle cx="12" cy="12" r="1.4" fill="var(--ssf-paper)"/><circle cx="15" cy="12" r="1.4" fill="var(--ssf-paper)"/></svg>' +
      "  </a>" +
      "</div>" +
      '<div class="ssf-panel">' +
      '  <div class="ssf-cols">' +
      '    <div class="ssf-col">' +
      '      <h3 class="ssf-tag">platform</h3>' +
      '      <ul class="ssf-big">' +
      '        <li class="ssf-line"><a href="#network">how it works</a></li>' +
      '        <li class="ssf-line"><a href="#privacy">your control</a></li>' +
      '        <li class="ssf-line"><a href="/pricing">pricing</a></li>' +
      "      </ul>" +
      "    </div>" +
      '    <div class="ssf-col">' +
      '      <h3 class="ssf-tag">built in</h3>' +
      '      <address class="ssf-big" style="font-style:normal">' +
      '        <span class="ssf-line"><span>charlotte, nc</span></span>' +
      '        <span class="ssf-line"><span>a mad ez media product</span></span>' +
      "      </address>" +
      '      <a class="ssf-map" href="/app">Open workspace<svg viewBox="0 0 88 8" preserveAspectRatio="none" aria-hidden="true"><path d="M1 5C7 1 11 1 15 4S24 8 29 4S38 0 43 4S52 8 57 4S66 1 71 4S80 7 87 3"/></svg></a>' +
      "    </div>" +
      '    <div class="ssf-col">' +
      '      <h3 class="ssf-tag">connect</h3>' +
      '      <ul class="ssf-big">' +
      '        <li class="ssf-line"><button type="button" class="ssf-copy" id="ssf-copy-email"><span class="ssf-addr">hello@logmem.si</span><span class="ssf-done" aria-hidden="true">copied, see you in the log!</span></button></li>' +
      '        <li class="ssf-line"><a href="/connect">connect an agent →</a></li>' +
      "      </ul>" +
      '      <p class="ssf-note">*drag the Pad mascot or stickers around, double-click to snap them home.</p>' +
      '      <div class="ssf-links-mini"><a href="/how-to">How to use</a><a href="/agents">Agent setup</a><a href="/changelog">Changelog</a><a href="/vs/koalafix">vs KoalaFix</a><a href="/vs/mem0">vs Mem0</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></div>' +
      "    </div>" +
      "  </div>" +
      '  <div class="ssf-stage">' +
      '    <div class="ssf-stage-in" id="ssf-stage-in">' +
      '      <button type="button" class="ssf-wm-btn" id="ssf-replay" aria-label="Write logmem again">' +
      '        <svg class="ssf-wm" viewBox="' + [vbX, vbY, vbW, vbH].map(round).join(" ") + '" aria-hidden="true">' +
      '          <path id="ssf-wm-path" d="' + word.main + '" transform="skewX(-9)" style="--dur:1.8s;--at:0.3s"/>' +
      "        </svg>" +
      "      </button>" +
      STICKERS.map(function (s, idx) {
        return (
          '<div class="ssf-st" data-idx="' + idx + '" style="left:' + s.x + '%;top:' + s.y + '%;width:max(' + s.size + 'cqw,52px);--r:' + s.rot + 'deg;--at:' + s.delay + 's">' +
          '  <button type="button" class="ssf-st-btn" aria-label="' + s.label + '. Drag or double-click to reset.">' +
          '    <span class="ssf-st-slap"><span class="ssf-st-lift">' + stickerSvg(s.kind) + "</span></span>" +
          "  </button>" +
          "</div>"
        );
      }).join("") +
      "    </div>" +
      "  </div>" +
      '  <div class="ssf-credits">' +
      '    <ul class="ssf-pop" id="ssf-credits-pop" hidden>' +
      "      <li><b>built by</b><strong>Mikey Shaw · Charlotte, NC</strong></li>" +
      "      <li><b>mascot</b><strong>Pad (shared log keeper)</strong></li>" +
      "      <li><b>stack</b><strong>MCP + Shared Brief</strong></li>" +
      "    </ul>" +
      '    <button type="button" class="ssf-pill" id="ssf-credits-btn" aria-expanded="false">credits</button>' +
      "  </div>" +
      "</div>";

    var wmPath = document.getElementById("ssf-wm-path");
    if (wmPath && wmPath.getTotalLength) {
      wmPath.style.setProperty("--l", Math.ceil(wmPath.getTotalLength()) + 2 + "px");
    }

    if (typeof IntersectionObserver !== "undefined") {
      var io = new IntersectionObserver(
        function (entries) {
          if (entries.some(function (e) { return e.isIntersecting; })) {
            root.classList.add("is-in");
            io.disconnect();
          }
        },
        { threshold: 0.15 }
      );
      io.observe(root);
    } else {
      root.classList.add("is-in");
    }

    var copyBtn = document.getElementById("ssf-copy-email");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        if (navigator.clipboard) navigator.clipboard.writeText("hello@logmem.si").catch(function () {});
        copyBtn.classList.add("is-copied");
        setTimeout(function () { copyBtn.classList.remove("is-copied"); }, 2200);
      });
    }

    var creditsBtn = document.getElementById("ssf-credits-btn");
    var creditsPop = document.getElementById("ssf-credits-pop");
    if (creditsBtn && creditsPop) {
      creditsBtn.addEventListener("click", function () {
        var open = creditsPop.hidden;
        creditsPop.hidden = !open;
        creditsBtn.setAttribute("aria-expanded", open ? "true" : "false");
      });
    }

    // Draggable stickers + double-click reset
    var stageIn = document.getElementById("ssf-stage-in");
    var stickerHosts = [].slice.call(root.querySelectorAll(".ssf-st"));
    var zTop = 10;

    stickerHosts.forEach(function (host, i) {
      var btn = host.querySelector(".ssf-st-btn");
      var home = STICKERS[i];
      var drag = null;
      if (!btn || !stageIn) return;

      btn.addEventListener("pointerdown", function (e) {
        if (e.button !== 0) return;
        var r = stageIn.getBoundingClientRect();
        btn.setPointerCapture(e.pointerId);
        host.style.zIndex = String(++zTop);
        drag = {
          id: e.pointerId,
          sx: parseFloat(host.style.left),
          sy: parseFloat(host.style.top),
          px: e.clientX,
          py: e.clientY,
          lx: e.clientX,
          t: performance.now(),
          tilt: 0,
          w: r.width,
          h: r.height,
          went: false,
        };
      });

      btn.addEventListener("pointermove", function (e) {
        if (!drag || drag.id !== e.pointerId) return;
        var dx = e.clientX - drag.px;
        var dy = e.clientY - drag.py;
        if (!drag.went && Math.hypot(dx, dy) < 4) return;
        if (!drag.went) host.classList.add("is-drag");
        drag.went = true;
        host.style.left = clamp(drag.sx + (dx / drag.w) * 100, 2, 98) + "%";
        host.style.top = clamp(drag.sy + (dy / drag.h) * 100, -40, 94) + "%";
        var now = performance.now();
        var v = (e.clientX - drag.lx) / Math.max(1, now - drag.t);
        drag.tilt = drag.tilt * 0.75 + clamp(v * 22, -24, 24) * 0.25;
        drag.lx = e.clientX;
        drag.t = now;
        host.style.setProperty("--tilt", drag.tilt.toFixed(2) + "deg");
      });

      function endDrag(e) {
        if (!drag || drag.id !== e.pointerId) return;
        drag = null;
        host.classList.remove("is-drag");
        host.style.setProperty("--tilt", "0deg");
      }
      btn.addEventListener("pointerup", endDrag);
      btn.addEventListener("pointercancel", endDrag);
      btn.addEventListener("dblclick", function () {
        host.style.left = home.x + "%";
        host.style.top = home.y + "%";
      });
    });

    var replayBtn = document.getElementById("ssf-replay");
    if (replayBtn) {
      replayBtn.addEventListener("click", function () {
        root.classList.remove("is-in");
        stickerHosts.forEach(function (host, i) {
          host.style.left = STICKERS[i].x + "%";
          host.style.top = STICKERS[i].y + "%";
        });
        void root.offsetWidth;
        root.classList.add("is-in");
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
