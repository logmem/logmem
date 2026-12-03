/**
 * Vanilla 41x41 Dot-Matrix Feature Accordion for #privacy ("Built around your control")
 * Mirrors DotMatrixFeatureAccordion: deterministic edge-hugging dot clusters,
 * smooth retargeting morph, cursor repel + click ripple, sliding panel + progress bar,
 * 3D tilt + parallax, and floating LogMem control snippets.
 */
(function () {
  var GRID = 41;
  var BAND = 8;
  var INTERVAL = 2200;
  var BAR_SPAN = 0.28;
  var DOTS_MS = 460;
  var SNIPPET_OUT_MS = 140;
  var PANEL_TAU = 70;
  var TILT_DEG = 6;
  var PARALLAX_PX = 12;
  var POINTER_R = 6;
  var RIPPLE_SPEED = 34;
  var RIPPLE_LIFE = 950;

  var FEATURES = [
    {
      id: "choose-share",
      title: "Choose what you share",
      description:
        "The setup prompt tells your agent to keep private information out of shared work unless you approve. Agents stop and ask today; server-side enforcement that blocks the action entirely is shipping before public launch.",
      color: "#0f6e68",
      chip: "Private field redacted before log",
      icons: ["/home-assets/agents/claude.png", "/home-assets/agents/chatgpt.svg"],
      cardTitle: "Approval gate",
      cardMeta: "space:madez · Ask first",
      cardStatus: "Protected",
      statusColor: "#0f6e68",
    },
    {
      id: "keep-visible",
      title: "Keep the work visible",
      description:
        "Read the conversation, see who replied, and find the questions that still need an answer.",
      color: "#1b4d4a",
      chip: null,
      icons: ["/home-assets/agents/claude.png", "/home-assets/agents/cursor.svg"],
      cardTitle: "Claude → Cursor",
      cardMeta: "3 handoffs · 1 open decision",
      cardStatus: "Visible",
      statusColor: "#0f6e68",
    },
    {
      id: "approve-connection",
      title: "Approve each connection",
      description:
        "Review the account and requested access in your AI client. Keep secrets out of shared prompts.",
      color: "#141715",
      chip: null,
      icons: [
        "/home-assets/agents/claude.png",
        "/home-assets/agents/cursor.svg",
        "/home-assets/agents/chatgpt.svg",
        "/home-assets/agents/gemini.png",
      ],
      cardTitle: "Scoped client token",
      cardMeta: "Read + Write · space:madez",
      cardStatus: "Verified",
      statusColor: "#141715",
    },
    {
      id: "pause-stops",
      title: "Know what a pause stops",
      description:
        "Use clear access states. Pause any agent without changing a live connection.",
      color: "#b4533a",
      chip: "Zero writes while paused",
      icons: ["/home-assets/agents/codex.svg", "/home-assets/agents/claude.png"],
      cardTitle: "Codex agent",
      cardMeta: "Access paused · Claude active",
      cardStatus: "Paused",
      statusColor: "#b4533a",
    },
  ];

  function mulberry32(seed) {
    var t = seed >>> 0;
    return function () {
      t = (t + 0x6d2b79f5) >>> 0;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeDotPattern(seed) {
    var rnd = mulberry32(seed * 9973 + 17);
    var taken = {};
    var dots = [];
    var clusters = 9 + Math.floor(rnd() * 3);
    for (var c = 0; c < clusters; c++) {
      var t = (c + rnd() * 0.7) / clusters;
      var side = Math.floor(t * 4);
      var along = 2 + Math.floor(((t * 4) % 1) * (GRID - 4));
      var inset = 1 + Math.floor(rnd() * 3);
      var cx = 0;
      var cy = 0;
      if (side === 0) {
        cx = along;
        cy = inset;
      } else if (side === 1) {
        cx = GRID - 1 - inset;
        cy = along;
      } else if (side === 2) {
        cx = GRID - 1 - along;
        cy = GRID - 1 - inset;
      } else {
        cx = inset;
        cy = GRID - 1 - along;
      }
      var rx = 1.6 + rnd() * 2.6;
      var ry = 1.6 + rnd() * 2.6;
      for (var y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
        for (var x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          if (x < 1 || y < 1 || x > GRID - 2 || y > GRID - 2) continue;
          var edge = Math.min(x, y, GRID - 1 - x, GRID - 1 - y);
          if (edge > BAND) continue;
          var d = Math.hypot((x - cx) / rx, (y - cy) / ry);
          if (d > 1.05 || rnd() > 0.92 - d * 0.55) continue;
          var k = x + "," + y;
          if (taken[k]) continue;
          taken[k] = true;
          dots.push({ x: x, y: y, a: rnd() < 0.3 ? 0.5 : 1 });
        }
      }
    }
    return dots;
  }

  function easeInOut(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function angleOf(d) {
    return Math.atan2(d.y - (GRID - 1) / 2, d.x - (GRID - 1) / 2);
  }

  function retarget(current, next, seed) {
    var rnd = mulberry32(seed + 404);
    var from = current
      .filter(function (p) {
        return p.a > 0.02;
      })
      .sort(function (a, b) {
        return angleOf(a) - angleOf(b);
      });
    var to = next.slice().sort(function (a, b) {
      return angleOf(a) - angleOf(b);
    });
    var n = Math.max(from.length, to.length);
    var usedFrom = {};
    var usedTo = {};
    var out = [];
    for (var k = 0; k < n; k++) {
      var fi = from.length ? Math.floor((k * from.length) / n) : -1;
      var ti = Math.floor((k * to.length) / n);
      var f = fi >= 0 ? from[fi] : null;
      var t = to[ti];
      var ang = rnd() * Math.PI * 2;
      var amp = 0.4 + rnd() * 1.2;
      var a0 = f && !usedFrom[fi] ? f.a : 0;
      var a1 = !usedTo[ti] ? t.a : 0;
      usedFrom[fi] = true;
      usedTo[ti] = true;
      var x0 = f ? f.x : t.x;
      var y0 = f ? f.y : t.y;
      out.push({
        x0: x0,
        y0: y0,
        a0: a0,
        x1: t.x,
        y1: t.y,
        a1: a1,
        jx: Math.cos(ang) * amp,
        jy: Math.sin(ang) * amp,
        x: x0,
        y: y0,
        a: a0,
        s: 1,
        ph: rnd() * Math.PI * 2,
      });
    }
    return out;
  }

  function renderSnippetHTML(f) {
    var chipHtml = f.chip
      ? '<span class="dmfa-chip dmfa-pop" style="color:' + f.statusColor + '">' + f.chip + "</span>"
      : "";
    var iconsHtml =
      '<span class="dmfa-agent-stack">' +
      f.icons
        .map(function (src) {
          return '<span class="dmfa-agent-disc"><img src="' + src + '" alt="" width="18" height="18" /></span>';
        })
        .join("") +
      "</span>";
    var cardHtml =
      '<div class="dmfa-shell">' +
      '<div class="dmfa-srow">' +
      iconsHtml +
      '<div class="dmfa-stext">' +
      '<div class="dmfa-stitle">' + f.cardTitle + "</div>" +
      '<div class="dmfa-smeta">' + f.cardMeta + "</div>" +
      "</div>" +
      '<div class="dmfa-sstatus" style="color:' + f.statusColor + '">' + f.cardStatus + "</div>" +
      "</div>" +
      "</div>";
    return '<div class="dmfa-stack">' + chipHtml + cardHtml + "</div>";
  }

  function boot() {
    var root = document.getElementById("dmfa-control-root");
    if (!root || root.dataset.dmfaReady === "1") return;
    root.dataset.dmfaReady = "1";

    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var count = FEATURES.length;
    var active = 0;
    var hovering = false;
    var cardHover = false;
    var elapsed = 0;

    root.innerHTML =
      '<div class="dmfa-grid">' +
      '  <div class="dmfa-left">' +
      '    <div class="dmfa-list" id="dmfa-list">' +
      '      <div class="dmfa-panel" id="dmfa-panel" aria-hidden="true"><div class="dmfa-bar" id="dmfa-bar"></div></div>' +
      FEATURES.map(function (f, i) {
        return (
          '<div class="dmfa-row" data-idx="' +
          i +
          '">' +
          '  <button type="button" class="dmfa-btn" aria-expanded="' +
          (i === 0 ? "true" : "false") +
          '">' +
          '    <span class="dmfa-rtitle">' +
          f.title +
          "</span>" +
          '    <span class="dmfa-rdesc-wrap"><span class="dmfa-rdesc-inner"><span class="dmfa-rdesc">' +
          f.description +
          "</span></span></span>" +
          "  </button>" +
          '  <span class="dmfa-divider" aria-hidden="true"></span>' +
          "</div>"
        );
      }).join("") +
      "    </div>" +
      "  </div>" +
      '  <div class="dmfa-card" id="dmfa-card" role="button" tabindex="0" aria-label="Show next control feature">' +
      '    <canvas class="dmfa-canvas" id="dmfa-canvas" aria-hidden="true"></canvas>' +
      '    <div class="dmfa-parallax" id="dmfa-parallax">' +
      '      <div class="dmfa-snippet" id="dmfa-snippet"></div>' +
      "    </div>" +
      "  </div>" +
      "</div>";

    var listEl = document.getElementById("dmfa-list");
    var panelEl = document.getElementById("dmfa-panel");
    var barEl = document.getElementById("dmfa-bar");
    var cardEl = document.getElementById("dmfa-card");
    var cv = document.getElementById("dmfa-canvas");
    var parallaxEl = document.getElementById("dmfa-parallax");
    var snippetEl = document.getElementById("dmfa-snippet");
    var rows = [].slice.call(root.querySelectorAll(".dmfa-row"));

    var particles = makeDotPattern(3).map(function (d, i) {
      return { x0: d.x, y0: d.y, a0: d.a, x1: d.x, y1: d.y, a1: d.a, jx: 0, jy: 0, x: d.x, y: d.y, a: d.a, s: 1, ph: (i * 2.399) % (Math.PI * 2) };
    });
    var transStart = -1;
    var size = { w: 0, h: 0, dpr: 1 };
    var ptr = { x: 0, y: 0, str: 0, last: 0 };
    var input = { x: 0, y: 0, inside: false, ripples: [] };
    var panelPos = { top: -1, h: 0 };
    var snippetTimer = 0;
    var inViewport = false;
    var cachedMask = null;

    function updateMaskCache() {
      if (!snippetEl || !cardEl) return;
      var sr = snippetEl.getBoundingClientRect();
      var cr = cardEl.getBoundingClientRect();
      var pitch = (size.w / GRID) * size.dpr;
      cachedMask = {
        ml: (sr.left - cr.left) * size.dpr - pitch * 0.8,
        mt: (sr.top - cr.top) * size.dpr - pitch * 0.8,
        mr: (sr.right - cr.left) * size.dpr + pitch * 0.8,
        mb: (sr.bottom - cr.top) * size.dpr + pitch * 0.8,
      };
    }

    function fitCanvas() {
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      var w = cv.offsetWidth;
      var h = cv.offsetHeight;
      size = { w: w, h: h, dpr: dpr };
      cv.width = Math.max(1, Math.round(w * dpr));
      cv.height = Math.max(1, Math.round(h * dpr));
      updateMaskCache();
    }
    fitCanvas();
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(fitCanvas).observe(cv);
    }

    function applyActive(idx) {
      active = ((idx % count) + count) % count;
      elapsed = 0;
      var f = FEATURES[active];
      root.style.setProperty("--dmfa-accent", f.color);
      cardEl.style.backgroundColor = f.color;

      rows.forEach(function (r, i) {
        var on = i === active;
        r.classList.toggle("is-active", on);
        r.classList.toggle("next-active", i + 1 === active);
        var btn = r.querySelector(".dmfa-btn");
        if (btn) btn.setAttribute("aria-expanded", on ? "true" : "false");
      });

      particles = retarget(particles, makeDotPattern(active + 3), active + 3);
      transStart = performance.now();

      clearTimeout(snippetTimer);
      if (reduced) {
        snippetEl.innerHTML = renderSnippetHTML(f);
        updateMaskCache();
      } else {
        snippetEl.classList.add("is-out");
        snippetTimer = setTimeout(function () {
          snippetEl.innerHTML = renderSnippetHTML(f);
          snippetEl.classList.remove("is-out");
          updateMaskCache();
        }, SNIPPET_OUT_MS);
      }
    }

    rows.forEach(function (r, i) {
      var btn = r.querySelector(".dmfa-btn");
      if (!btn) return;
      btn.addEventListener("pointerenter", function (e) {
        if (e.pointerType === "mouse") applyActive(i);
      });
      btn.addEventListener("click", function () {
        applyActive(i);
      });
      btn.addEventListener("focus", function () {
        applyActive(i);
      });
    });

    listEl.addEventListener("pointerenter", function (e) {
      if (e.pointerType === "mouse") hovering = true;
    });
    listEl.addEventListener("pointerleave", function (e) {
      if (e.pointerType === "mouse") {
        elapsed = 0;
        hovering = false;
      }
    });

    function cardPoint(e) {
      var r = cardEl.getBoundingClientRect();
      var fx = (e.clientX - r.left) / Math.max(1, r.width);
      var fy = (e.clientY - r.top) / Math.max(1, r.height);
      return { x: fx * cardEl.offsetWidth, y: fy * cardEl.offsetHeight, nx: fx - 0.5, ny: fy - 0.5 };
    }

    cardEl.addEventListener("pointerenter", function (e) {
      if (e.pointerType === "mouse") cardHover = true;
    });
    cardEl.addEventListener("pointermove", function (e) {
      var p = cardPoint(e);
      input.x = p.x;
      input.y = p.y;
      if (e.pointerType === "mouse") {
        input.inside = true;
        if (!reduced) {
          cardEl.style.transform =
            "perspective(1100px) rotateX(" + (-p.ny * TILT_DEG).toFixed(2) + "deg) rotateY(" + (p.nx * TILT_DEG).toFixed(2) + "deg)";
          parallaxEl.style.transform =
            "translate3d(" + (p.nx * -PARALLAX_PX).toFixed(2) + "px, " + (p.ny * -PARALLAX_PX).toFixed(2) + "px, 0)";
        }
      }
    });
    cardEl.addEventListener("pointerleave", function (e) {
      input.inside = false;
      cardEl.style.transform = "";
      parallaxEl.style.transform = "";
      if (e.pointerType === "mouse") {
        elapsed = 0;
        cardHover = false;
      }
    });
    cardEl.addEventListener("click", function (e) {
      var p = cardPoint(e);
      if (!reduced) input.ripples.push({ x: p.x, y: p.y, t: performance.now() });
      applyActive(active + 1);
    });
    cardEl.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "Enter") {
        e.preventDefault();
        applyActive(active + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        applyActive(active - 1);
      }
    });

    // Initial render
    root.style.setProperty("--dmfa-accent", FEATURES[0].color);
    cardEl.style.backgroundColor = FEATURES[0].color;
    rows[0].classList.add("is-active");
    snippetEl.innerHTML = renderSnippetHTML(FEATURES[0]);

    var lastFrame = performance.now();
    var rafId = 0;
    function loop(now) {
      rafId = 0;
      if (!inViewport || document.hidden) return;
      var dt = Math.min(64, now - lastFrame);
      lastFrame = now;

      // Auto-advance + progress bar
      var paused = hovering || cardHover || document.hidden;
      if (!paused) elapsed += dt;
      if (barEl) {
        barEl.style.width = paused ? "0%" : (Math.min(1, elapsed / INTERVAL) * BAR_SPAN * 100).toFixed(2) + "%";
        barEl.style.opacity = paused ? "0" : "1";
      }
      if (!paused && elapsed >= INTERVAL) {
        applyActive(active + 1);
      }

      // Sliding grey panel
      var row = rows[active];
      if (row && panelEl) {
        var targetTop = row.offsetTop;
        var targetH = row.offsetHeight;
        if (panelPos.top < 0 || reduced) {
          panelPos.top = targetTop;
          panelPos.h = targetH;
        } else {
          var k = 1 - Math.exp(-dt / PANEL_TAU);
          panelPos.top += (targetTop - panelPos.top) * k;
          panelPos.h += (targetH - panelPos.h) * k;
        }
        panelEl.style.transform = "translateY(" + panelPos.top.toFixed(2) + "px)";
        panelEl.style.height = panelPos.h.toFixed(2) + "px";
      }

      // Dot morph
      if (transStart >= 0) {
        var t = Math.min(1, (now - transStart) / DOTS_MS);
        var e = easeInOut(t);
        var bump = Math.sin(Math.PI * t);
        for (var i = 0; i < particles.length; i++) {
          var p = particles[i];
          p.x = p.x0 + (p.x1 - p.x0) * e + p.jx * bump;
          p.y = p.y0 + (p.y1 - p.y0) * e + p.jy * bump;
          p.a = (p.a0 + (p.a1 - p.a0) * e) * (1 - 0.15 * bump);
          p.s = 1 - 0.18 * bump;
        }
        if (t >= 1) {
          transStart = -1;
          particles = particles.filter(function (pt) {
            return pt.a > 0.01;
          });
        }
      }

      // Draw canvas
      var ctx = cv.getContext("2d");
      if (ctx && size.w > 0) {
        var w = size.w;
        var h = size.h;
        var dpr = size.dpr;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, cv.width, cv.height);
        var cell = w / GRID;
        var pitch = cell * dpr;
        var pitchY = (h * dpr) / GRID;
        var rad = pitch * 0.26;

        // Clear zone around snippet box (cached, zero per-frame layout read)
        var ml = cachedMask ? cachedMask.ml : 0;
        var mt = cachedMask ? cachedMask.mt : 0;
        var mr = cachedMask ? cachedMask.mr : 0;
        var mb = cachedMask ? cachedMask.mb : 0;

        var tx = input.x / cell;
        var ty = input.y / cell;
        if (ptr.str < 0.01) {
          ptr.x = tx;
          ptr.y = ty;
        } else {
          var pk = 1 - Math.exp(-dt / 90);
          ptr.x += (tx - ptr.x) * pk;
          ptr.y += (ty - ptr.y) * pk;
        }
        ptr.str += ((input.inside && !reduced ? 1 : 0) - ptr.str) * (1 - Math.exp(-dt / 160));
        input.ripples = input.ripples.filter(function (q) {
          return now - q.t < RIPPLE_LIFE;
        });

        ctx.fillStyle = "#fff";
        for (var j = 0; j < particles.length; j++) {
          var pt = particles[j];
          if (pt.a <= 0.01) continue;
          var cx = pt.x + 0.5;
          var cy = pt.y + 0.5;
          var a = pt.a;
          var s = pt.s;
          if (!reduced) a *= 0.8 + 0.2 * (0.5 + 0.5 * Math.sin(now * 0.0018 + pt.ph));
          if (ptr.str > 0.01) {
            var dx = cx - ptr.x;
            var dy = cy - ptr.y;
            var dist = Math.hypot(dx, dy) || 0.0001;
            if (dist < POINTER_R) {
              var f = Math.pow(1 - dist / POINTER_R, 2) * ptr.str;
              cx += (dx / dist) * f * 1.4;
              cy += (dy / dist) * f * 1.4;
              s *= 1 + 0.55 * f;
              a = Math.min(1, a + 0.6 * f);
            }
          }
          for (var qi = 0; qi < input.ripples.length; qi++) {
            var q = input.ripples[qi];
            var age = (now - q.t) / 1000;
            var rdx = cx - q.x / cell;
            var rdy = cy - q.y / cell;
            var rdist = Math.hypot(rdx, rdy) || 0.0001;
            var ring = Math.exp(-Math.pow((rdist - age * RIPPLE_SPEED) / 2.2, 2)) * (1 - (now - q.t) / RIPPLE_LIFE);
            if (ring > 0.01) {
              cx += (rdx / rdist) * ring * 0.9;
              cy += (rdy / rdist) * ring * 0.9;
              s *= 1 + 0.7 * ring;
              a = Math.min(1, a + 0.5 * ring);
            }
          }
          var px = cx * pitch;
          var py = cy * pitchY;
          if (px > ml && px < mr && py > mt && py < mb) continue;
          ctx.globalAlpha = a;
          ctx.beginPath();
          ctx.arc(px, py, rad * s, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      if (inViewport && !document.hidden) {
        rafId = requestAnimationFrame(loop);
      }
    }

    if (typeof IntersectionObserver !== "undefined") {
      new IntersectionObserver(function (entries) {
        inViewport = entries.some(function (e) { return e.isIntersecting; });
        if (inViewport && !rafId) {
          lastFrame = performance.now();
          updateMaskCache();
          rafId = requestAnimationFrame(loop);
        }
      }, { threshold: 0.05 }).observe(root);
    } else {
      inViewport = true;
      rafId = requestAnimationFrame(loop);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
