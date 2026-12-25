/**
 * Vanilla Meadow Rise Footer for LogMem (#lm-meadow-footer)
 * 6 rolling sage/teal hills painted per-pixel with aerial haze, drifting mist,
 * pointer-following light, scroll parallax, serif-italic reveal, Pad mascot mark,
 * animated wildflowers, and interactive email signup.
 */
(function () {
  var LIGHT_PALETTE = {
    sky: [247, 247, 243],
    sky2: [230, 237, 233],
    haze: [223, 234, 228],
    glow: [255, 251, 239],
    ink: [20, 23, 21],
    ground: [12, 36, 32],
    hills: [
      [[178, 200, 191], [146, 176, 164]],
      [[139, 178, 164], [99, 144, 128]],
      [[94, 150, 133], [61, 116, 100]],
      [[56, 122, 108], [33, 90, 79]],
      [[31, 95, 86], [19, 67, 60]],
      [[20, 66, 59], [11, 40, 36]],
    ],
  };
  var DARK_PALETTE = {
    sky: [16, 24, 27],
    sky2: [24, 38, 40],
    haze: [26, 44, 45],
    glow: [167, 243, 208],
    ink: [238, 243, 240],
    ground: [8, 20, 17],
    hills: [
      [[50, 71, 72], [36, 55, 56]],
      [[38, 64, 61], [26, 48, 45]],
      [[29, 56, 51], [19, 40, 36]],
      [[21, 47, 41], [14, 33, 28]],
      [[16, 38, 32], [9, 25, 21]],
      [[11, 28, 23], [6, 17, 14]],
    ],
  };
  var isDarkTheme = function () {
    var r = document.documentElement;
    return r.dataset.theme === "dark" || r.dataset.theme === "midnight" || r.dataset.appTheme === "midnight" || r.classList.contains("dark");
  };
  var PALETTE = isDarkTheme() ? DARK_PALETTE : LIGHT_PALETTE;
  function syncThemeVars(el) {
    var dark = isDarkTheme();
    el.style.setProperty("--mrf-ink", dark ? "#eef3f0" : "#141715");
    el.style.setProperty("--mrf-sub", dark ? "#a9bbb4" : "#3f4a45");
    el.style.setProperty("--mrf-pill", dark ? "#eef3f0" : "#141715");
    el.style.setProperty("--mrf-pill-ink", dark ? "#081411" : "#ffffff");
    el.style.setProperty("--mrf-ground", dark ? "#081411" : "#0c2420");
  }

  function rng(seed) {
    var a = (seed | 0) ^ 0x9e3779b9;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); }
  function ease(t) { var c = clamp(t); return 1 - Math.pow(1 - c, 4); }
  function css(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }

  function noiseTable(seed) {
    var rnd = rng(seed * 7919 + 17);
    var G = 32;
    var lat = new Float32Array(G * G);
    for (var i = 0; i < lat.length; i++) lat[i] = rnd();
    var out = new Float32Array(65536);
    for (var y = 0; y < 256; y++) {
      var gy = y / 8, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy);
      var r0 = (y0 % G) * G, r1 = ((y0 + 1) % G) * G;
      for (var x = 0; x < 256; x++) {
        var gx = x / 8, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx);
        var c0 = x0 % G, c1 = (x0 + 1) % G;
        var a = lat[r0 + c0] + (lat[r0 + c1] - lat[r0 + c0]) * sx;
        var b = lat[r1 + c0] + (lat[r1 + c1] - lat[r1 + c0]) * sx;
        out[(y << 8) | x] = a + (b - a) * sy;
      }
    }
    return out;
  }

  function sample(t, x, y) {
    var x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0;
    var xa = x0 & 255, xb = (x0 + 1) & 255, ya = (y0 & 255) << 8, yb = ((y0 + 1) & 255) << 8;
    var a = t[ya | xa] + (t[ya | xb] - t[ya | xa]) * fx;
    var b = t[yb | xa] + (t[yb | xb] - t[yb | xa]) * fx;
    return a + (b - a) * fy;
  }

  function layerSpec(i, n, seed) {
    var q = n > 1 ? i / (n - 1) : 1;
    var rnd = rng(seed * 977 + i * 131 + 7);
    var count = q > 0.9 ? 2 : 3 + Math.floor(rnd() * 1.6);
    var domes = [];
    var span = 2.8 / count;
    var lean = i % 2 ? 1 : -1;
    for (var k = 0; k < count; k++) {
      var c = -1.4 + (k + 0.15 + rnd() * 0.7) * span;
      domes.push({ c: c, w: (0.3 + rnd() * 0.32) * (1 + q * 0.7), h: 0.42 + rnd() * 0.42 + 0.16 * clamp(0.5 + c * lean * 0.6) });
    }
    return {
      q: q,
      base: 0.68 + q * 0.29,
      amp: 0.27 - q * 0.17,
      domes: domes,
      waves: [{ f: 1.6 + rnd() * 1.4, p: rnd() * 6.2832, a: 0.07 }, { f: 4.5 + rnd() * 3, p: rnd() * 6.2832, a: 0.025 }],
      depth: 0.16 + q * 0.3,
      haze: 0.03 + 0.5 * Math.pow(1 - q, 1.7),
    };
  }

  function crestAt(spec, x, W, H) {
    // Crisp angular polygonal ridge facets (low-poly geometric peaks)
    var u = (x - W / 2) / 1000;
    var best = 0;
    for (var k = 0; k < spec.domes.length; k++) {
      var d = spec.domes[k];
      var tri = Math.max(0, 1 - Math.abs(u - d.c) / (d.w * 1.45)) * d.h;
      if (tri > best) best = tri;
    }
    return H * (spec.base - spec.amp * best);
  }

  function shade(m, t) {
    var f = Math.pow(clamp(t), 0.6);
    var nx = m * 2.4 * (1 - f), ny = 1 - f + 0.18, nz = 0.22 + f * 1.15;
    var l = Math.hypot(nx, ny, nz);
    var d = (nx * 0.41 + ny * 0.77 + nz * 0.45) / l;
    return clamp(0.12 + 0.88 * d);
  }

  function paintLayer(px, w, h, o, c0, c1) {
    var s = o.s, mx = o.mx, top = o.top, W = o.W, H = o.H, spec = o.spec;
    var lit = o.lit, shadow = o.shadow, haze = o.haze, noise = o.noise;
    var out = new Uint32Array(px.buffer, px.byteOffset, w * h);
    var q = spec.q, depthPx = Math.max(1, spec.depth * H);
    var lane = q * 97 + 4096;
    var detailRows = Math.max(0, Math.min(h, Math.ceil((o.detailTo - top) * s)));
    var dn = Math.ceil(depthPx * s) + 2;
    var hzL = new Float32Array(dn), tL = new Uint8Array(dn), darkL = new Float32Array(dn);
    for (var j = 0; j < dn; j++) {
      var d = j / s, t = clamp(d / depthPx);
      hzL[j] = clamp(spec.haze + 0.16 * (1 - q) * Math.exp(-d / 9) + 0.2 * (1 - q) * t * t);
      tL[j] = Math.round(t * 63);
      darkL[j] = 1 - 0.3 * t * t;
    }
    var shadeT = new Float32Array(128 * 64);
    for (var mi = 0; mi < 128; mi++) {
      var mm = (mi / 127) * 4 - 2;
      for (var k = 0; k < 64; k++) shadeT[mi * 64 + k] = shade(mm, k / 63);
    }
    var sR = shadow[0], sG = shadow[1], sB = shadow[2];
    var dR = lit[0] - sR, dG = lit[1] - sG, dB = lit[2] - sB;
    var hR = haze[0], hG = haze[1], hB = haze[2];
    for (var c = Math.max(0, c0); c < Math.min(w, c1); c++) {
      var X = (c + 0.5) / s - mx;
      var cy = crestAt(spec, X, W, H);
      var m = ((crestAt(spec, X + 1 / s, W, H) - crestAt(spec, X - 1 / s, W, H)) * s) / 2;
      var row = Math.round((Math.max(-2, Math.min(2, m)) + 2) * 31.75) * 64;
      var cyRow = (cy - top) * s;
      var start = Math.max(0, Math.floor(cyRow) - 1);
      var pX = X * 0.045 + lane, cX = X * 0.3 + 4096, yBase = (start + 0.5) / s + top;
      for (var r = start; r < h; r++) {
        var dd = r + 0.5 - cyRow, cov = dd + 0.5;
        if (cov <= 0) continue;
        var jj = dd < 0 ? 0 : dd >= dn ? dn - 1 : dd | 0;
        var sh = shadeT[row + tL[jj]] * darkL[jj];
        var R = sR + dR * sh, G = sG + dG * sh, B = sB + dB * sh;
        if (r < detailRows) {
          var dist = dd / s, Y = yBase + (r - start) / s;
          var patch = sample(noise, pX, dist * 0.09 + Y * 0.02 + lane) - 0.5;
          var clump = sample(noise, cX, dist * 1.25 + lane) - 0.5;
          var tex = 1 + patch * (0.32 + 0.2 * q) + clump * (0.08 + 0.2 * q);
          R *= tex; G *= tex; B *= tex;
        }
        var hz = hzL[jj];
        R += (hR - R) * hz; G += (hG - G) * hz; B += (hB - B) * hz;
        var A = cov >= 1 ? 255 : (cov * 255) | 0;
        out[r * w + c] =
          ((A << 24) |
            ((B > 255 ? 255 : B < 0 ? 0 : B | 0) << 16) |
            ((G > 255 ? 255 : G < 0 ? 0 : G | 0) << 8) |
            (R > 255 ? 255 : R < 0 ? 0 : R | 0)) >>> 0;
      }
    }
  }

  function mistBand(noise, w, h) {
    var out = new Float32Array(w * h);
    for (var y = 0; y < h; y++) {
      var v = (y + 0.5) / h, bell = Math.exp(-Math.pow((v - 0.55) / 0.22, 2));
      for (var x = 0; x < w; x++) {
        var nx = (x * 256) / w;
        var a = noise[((((y * 96) / h) | 0) << 8) | (nx | 0)];
        var b = noise[(((((y * 40) / h) | 0) + 128) << 8) | (((nx * 2) | 0) & 255)];
        out[y * w + x] = clamp((a * 0.65 + b * 0.35 - 0.36) * 2.6) * bell;
      }
    }
    return out;
  }

  function boot() {
    var root = document.getElementById("lm-meadow-footer");
    if (!root || root.dataset.mrfReady === "1") return;
    root.dataset.mrfReady = "1";
    PALETTE = isDarkTheme() ? DARK_PALETTE : LIGHT_PALETTE;
    syncThemeVars(root);

    var year = new Date().getFullYear();
    var landscape = document.documentElement.dataset.look === 'landscape'; // One action on pages with the new look.
    root.innerHTML =
      '<div class="mrf-scene" id="mrf-scene"><canvas id="mrf-canvas" aria-hidden="true"></canvas></div>' +
      '<div class="mrf-hero" id="mrf-hero">' +
      '  <h2 class="mrf-h">' +
      '    <span class="mrf-line"><span class="mrf-w"><span class="mrf-wi" style="--d:420">Hand</span></span> <span class="mrf-w"><span class="mrf-wi" style="--d:495">off</span></span> <span class="mrf-w mrf-acc"><span class="mrf-wi" style="--d:760">every</span></span> <span class="mrf-w mrf-acc"><span class="mrf-wi" style="--d:840">shift</span></span></span>' +
      '    <span class="mrf-line"><span class="mrf-w"><span class="mrf-wi" style="--d:620">with</span></span> <span class="mrf-w"><span class="mrf-wi" style="--d:695">LogMem</span></span> <span class="mrf-w"><span class="mrf-wi" style="--d:770">today.</span></span></span>' +
      "  </h2>" +
      '  <p class="mrf-sub mrf-r" style="--d:950">Shared memory and clean handoffs across Claude Code, Cursor, Codex, Gemini, and ChatGPT.</p>' +
      '  <div class="mrf-cta-wrap mrf-r" style="--d:1100">' +
      '    <a class="mrf-cta js-early-access" href="/#early-access"><span>' + (landscape ? 'Start free' : 'Get early access') + '</span><span class="mrf-cta-arrow"><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4.5 11.5l7-7M5.5 4.5h6v6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span></a>' +
      (landscape ? '' : '    <a class="mrf-cta mrf-cta-secondary" href="/start"><span>Self-host free</span><span class="mrf-cta-arrow"><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4.5 11.5h7M8 4.5v7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span></a>') +
      "  </div>" +
      "</div>" +
      '<div class="mrf-body">' +
      '  <div class="mrf-wrap">' +
      '    <div class="mrf-grid">' +
      '      <div class="mrf-brand">' +
      '        <a class="mrf-logo mrf-r" href="#main" style="--d:1050">' +
      '          <svg class="mrf-mark" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><rect x="2" y="2" width="28" height="28" rx="8" fill="#0f6e68" stroke="rgba(238,243,240,0.45)" stroke-width="1.2"/><circle cx="11.5" cy="14" r="2.2" fill="#fff"/><circle cx="20.5" cy="14" r="2.2" fill="#fff"/><circle cx="12" cy="14" r="1" fill="#0c2420"/><circle cx="21" cy="14" r="1" fill="#0c2420"/><path d="M11.5 20.5Q16 23.5 20.5 20.5" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="25" cy="7" r="2.2" fill="#d97757"/></svg>' +
      "          <span>LogMem</span>" +
      "        </a>" +
      '        <p class="mrf-tag mrf-r" style="--d:1180">Built in Charlotte, NC · A Mad EZ Media product. One scoped log for your AI team.</p>' +
      '        <form class="mrf-form mrf-r" id="mrf-form" style="--d:1300" data-state="idle" novalidate>' +
      '          <label class="mrf-sr" for="mrf-email">Email address</label>' +
      '          <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M4.5 7.5l7.5 5.5 7.5-5.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>' +
      '          <input id="mrf-email" class="mrf-input" type="email" placeholder="Enter your email for release notes" />' +
      '          <div class="lm-hp" aria-hidden="true"><label for="mrf-website">Website</label><input id="mrf-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>' +
      '          <button class="mrf-send" type="submit" aria-label="Subscribe"><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4.5 11.5l7-7M5.5 4.5h6v6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
      '          <p id="mrf-msg" class="mrf-msg" data-show="false" aria-live="polite"></p>' +
      "        </form>" +
      "      </div>" +
      '      <nav class="mrf-cols" style="--mrf-n:3" aria-label="Footer">' +
      '        <div class="mrf-col"><h3 class="mrf-r" style="--d:1120">Platform</h3><ul><li class="mrf-r" style="--d:1180"><a class="mrf-link" href="/#network">How it works</a></li><li class="mrf-r" style="--d:1230"><a class="mrf-link" href="/#privacy">Your control</a></li><li class="mrf-r" style="--d:1280"><a class="mrf-link" href="/agents">Agent setup</a></li><li class="mrf-r" style="--d:1330"><a class="mrf-link" href="/pricing">Pricing</a></li></ul></div>' +
      '        <div class="mrf-col"><h3 class="mrf-r" style="--d:1200">Compare</h3><ul><li class="mrf-r" style="--d:1260"><a class="mrf-link" href="/how-to">How to use</a></li><li class="mrf-r" style="--d:1310"><a class="mrf-link" href="/skills">Skills</a></li><li class="mrf-r" style="--d:1360"><a class="mrf-link" href="/vs/koalafix">vs KoalaFix</a></li><li class="mrf-r" style="--d:1410"><a class="mrf-link" href="/vs/mem0">vs Mem0</a></li><li class="mrf-r" style="--d:1460"><a class="mrf-link" href="/blog">Blog</a></li><li class="mrf-r" style="--d:1510"><a class="mrf-link" href="/changelog">Changelog</a></li></ul></div>' +
      '        <div class="mrf-col"><h3 class="mrf-r" style="--d:1280">Connect</h3><ul><li class="mrf-r" style="--d:1340"><a class="mrf-link" href="/app">Sign in</a></li><li class="mrf-r" style="--d:1390"><a class="mrf-link" href="/connect">Get the setup prompt</a></li><li class="mrf-r" style="--d:1440"><a class="mrf-link" href="/start">Self-host setup</a></li></ul></div>' +
      "      </nav>" +
      "    </div>" +
      '    <div class="mrf-spacer"></div>' +
      '    <div class="mrf-bottom">' +
      '      <span class="mrf-rule" aria-hidden="true"></span>' +
      '      <p class="mrf-r" style="--d:1480">© ' + year + " LogMem · A Mad EZ Media product · Revoke workspace keys anytime · Full audit history included.</p>" +
      '      <ul class="mrf-legal mrf-r" style="--d:1540"><li><a class="mrf-link" href="/privacy">Privacy</a></li><li><a class="mrf-link" href="/terms">Terms</a></li></ul>' +
      "    </div>" +
      "  </div>" +
      "</div>";

    // Newsletter interaction
    var form = document.getElementById("mrf-form");
    var emailInput = document.getElementById("mrf-email");
    var msgEl = document.getElementById("mrf-msg");
    if (form && emailInput && msgEl) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var v = emailInput.value.trim();
        if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i.test(v)) {
          form.dataset.state = "error";
          msgEl.textContent = v ? "That address looks incomplete." : "Add your email to join.";
          msgEl.dataset.show = "true";
          return;
        }
        form.dataset.state = "sending";
        emailInput.disabled = true;
        fetch("/api/onboarding/waitlist", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: v, website: (document.getElementById("mrf-website") || {}).value || "", attribution: { landing_path: location.pathname, source: "footer" } })
        }).then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; });
        }).then(function (res) {
          if (!res.ok) throw new Error((res.j && res.j.error) || "Could not subscribe right now.");
          form.dataset.state = "done";
          msgEl.textContent = "Check your email to confirm. After you confirm, you are on the waitlist.";
          msgEl.dataset.show = "true";
        }).catch(function (err) {
          form.dataset.state = "error";
          emailInput.disabled = false;
          msgEl.textContent = err && err.message ? err.message : "Could not subscribe right now.";
          msgEl.dataset.show = "true";
        });
      });
    }

    // Canvas Hills Scene
    var scene = document.getElementById("mrf-scene");
    var hero = document.getElementById("mrf-hero");
    var canvas = document.getElementById("mrf-canvas");
    if (!scene || !hero || !canvas) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var seed = 3, n = PALETTE.hills.length, noise = noiseTable(seed);
    var specs = PALETTE.hills.map(function (_, i) { return layerSpec(i, n, seed); });
    var MX = 40, W = 1, H = 1, SH = 1, overlap = 1, cs = 1;
    var layers = specs.map(function () { return null; });
    var building = n, builtFor = "", mistC = null, job = null;
    var tx = 0, ty = 0, px = 0, py = 0, kT = 1, k = 1, visible = true, seenAt = null, revealAt = null, raf = 0, last = 0;

    function makeMist() {
      var w = 320, h = 64, a = mistBand(noise, w, h);
      var c = document.createElement("canvas");
      c.width = w; c.height = h;
      var g = c.getContext("2d");
      if (!g) return;
      var img = g.createImageData(w, h);
      for (var i = 0; i < a.length; i++) {
        img.data[i * 4] = PALETTE.haze[0];
        img.data[i * 4 + 1] = PALETTE.haze[1];
        img.data[i * 4 + 2] = PALETTE.haze[2];
        img.data[i * 4 + 3] = a[i] * 255;
      }
      g.putImageData(img, 0, 0);
      mistC = c;
    }

    function measure() {
      W = Math.max(1, scene.clientWidth);
      H = Math.max(1, hero.offsetHeight);
      var bodyH = Math.max(0, root.offsetHeight - H);
      overlap = Math.round(Math.min(340, Math.max(160, bodyH * 0.6)));
      SH = H + overlap;
      scene.style.height = SH + "px";
      cs = 1;
      var cw = Math.round(W * cs), ch = Math.round(SH * cs);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw; canvas.height = ch;
      }
      var sig = W + "x" + H + "x" + SH;
      if (sig !== builtFor) {
        builtFor = sig;
        building = 0;
        job = null;
        makeMist();
        wake();
      }
    }

    function startJob(i) {
      var spec = specs[i], minC = Infinity;
      for (var x = -MX; x <= W + MX; x += 3) minC = Math.min(minC, crestAt(spec, x, W, H));
      var top = Math.floor(minC - 4);
      var s = 1;
      var w = Math.ceil((W + MX * 2) * s), h = Math.ceil((SH - top) * s);
      var c = document.createElement("canvas");
      var g = h > 0 ? c.getContext("2d") : null;
      if (!g) { layers[i] = null; return null; }
      c.width = w; c.height = h;
      var detailTo = H + overlap * 0.8;
      if (i + 1 < n) {
        var maxC = -Infinity;
        for (var x2 = -MX; x2 <= W + MX; x2 += 3) maxC = Math.max(maxC, crestAt(specs[i + 1], x2, W, H));
        detailTo = Math.min(detailTo, maxC + 70);
      }
      return {
        i: i, c: c, g: g, img: g.createImageData(w, h), w: w, h: h, col: 0,
        o: { s: s, mx: MX, top: top, W: W, H: H, spec: spec, lit: PALETTE.hills[i][0], shadow: PALETTE.hills[i][1], haze: PALETTE.haze, noise: noise, detailTo: detailTo },
      };
    }

    function work(budget) {
      var t0 = performance.now();
      while (building < n && performance.now() - t0 < budget) {
        if (!job) job = startJob(building);
        if (!job) { building++; continue; }
        var next = Math.min(job.w, job.col + 45);
        paintLayer(job.img.data, job.w, job.h, job.o, job.col, next);
        job.col = next;
        if (job.col >= job.w) {
          job.g.putImageData(job.img, 0, 0);
          layers[job.i] = { c: job.c, top: job.o.top, w: job.w / job.o.s, h: job.h / job.o.s };
          job = null;
          building++;
        }
      }
    }

    function draw(now) {
      var dt = revealAt === null ? -1 : now - revealAt;
      ctx.setTransform(cs, 0, 0, cs, 0, 0);
      var sky = ctx.createLinearGradient(0, 0, 0, H * 0.8);
      sky.addColorStop(0, css(PALETTE.sky, 1));
      sky.addColorStop(1, css(PALETTE.sky2, 1));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, SH);

      var ox = W * (0.7 + px * 0.3), oy = H * 0.14 + py * H * 0.08;
      var dawn = dt < 0 ? 0 : smooth(0, 1400, dt);
      var R = Math.max(W, H) * 0.62;
      var glow = ctx.createRadialGradient(ox, oy, 0, ox, oy, R);
      glow.addColorStop(0, css(PALETTE.glow, 0.85 * dawn));
      glow.addColorStop(0.35, css(PALETTE.glow, 0.32 * dawn));
      glow.addColorStop(1, css(PALETTE.glow, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, SH);

      var par = !reduced ? 1 - k : 0;
      for (var i = 0; i < (dt < 0 ? 0 : n); i++) {
        var L = layers[i];
        if (!L) continue;
        var e = dt < 0 ? 0 : ease((dt - 120 - i * 110) / 1500);
        var rise = (1 - e) * H * (0.2 + 0.07 * i);
        var sy = par * (10 + i * 20);
        var lx = -px * (2 + i * 5), ly = -py * (1 + i * 2);
        ctx.drawImage(L.c, -MX + lx, L.top + rise + sy + ly, L.w, L.h);
        if (mistC && (i === 1 || i === 3) && i + 1 < n) {
          var bw = W * 1.7, bh = H * (i === 1 ? 0.25 : 0.19);
          var off = reduced ? 0 : ((now * (i === 1 ? 7 : 11)) / 1000) % bw;
          var my = H * specs[i + 1].base - bh * 0.62 + rise * 0.6 + sy;
          ctx.globalAlpha = 0.55 * (i === 1 ? 0.9 : 0.65) * (dt < 0 ? 0 : smooth(700, 2200, dt));
          ctx.drawImage(mistC, -off + lx * 1.4, my, bw, bh);
          ctx.drawImage(mistC, bw - off + lx * 1.4, my, bw, bh);
          ctx.globalAlpha = 1;
        }
      }

      var fog = dt < 0 ? 1 : 1 - smooth(80, 1800, dt);
      if (fog > 0) {
        var f = ctx.createLinearGradient(0, 0, 0, SH);
        f.addColorStop(0, css(PALETTE.sky, fog));
        f.addColorStop(1, css(PALETTE.sky2, fog));
        ctx.fillStyle = f;
        ctx.fillRect(0, 0, W, SH);
      }

      var g = ctx.createLinearGradient(0, H - overlap * 0.05, 0, SH);
      g.addColorStop(0, css(PALETTE.ground, 0));
      g.addColorStop(0.55, css(PALETTE.ground, 0.72));
      g.addColorStop(1, css(PALETTE.ground, 1));
      ctx.fillStyle = g;
      ctx.fillRect(0, H - overlap * 0.05, W, SH - H + overlap * 0.05 + 1);
    }

    function tick(now) {
      raf = 0;
      var busy = building < n;
      if (busy) work(revealAt === null ? 14 : visible ? 8 : 6);
      if (revealAt === null && seenAt !== null && building >= n) {
        revealAt = reduced ? -1e9 : now;
        root.classList.add("mrf-in");
      }
      if (!visible) {
        if (busy) raf = requestAnimationFrame(tick);
        return;
      }
      if (!reduced) {
        var r = root.getBoundingClientRect();
        var vh = window.innerHeight || r.height;
        var end = Math.max(0, vh - r.height);
        kT = clamp((vh - r.top) / Math.max(1, vh - end));
      } else kT = 1;
      px += ((reduced ? 0 : tx) - px) * 0.06;
      py += ((reduced ? 0 : ty) - py) * 0.06;
      k += (kT - k) * 0.1;
      root.style.setProperty("--mrf-k", k.toFixed(4));
      var intro = revealAt !== null && now - revealAt < 2800;
      if (busy || intro || now - last > 33) {
        draw(now);
        last = now;
      }
      if (busy || intro || !reduced) raf = requestAnimationFrame(tick);
    }

    function wake() {
      if (!raf && (visible || building < n)) raf = requestAnimationFrame(tick);
    }

    root.addEventListener("pointermove", function (e) {
      var r = scene.getBoundingClientRect();
      tx = Math.max(-0.5, Math.min(0.5, (e.clientX - r.left) / Math.max(1, r.width) - 0.5));
      ty = Math.max(-0.5, Math.min(0.5, (e.clientY - r.top) / Math.max(1, r.height) - 0.5));
      wake();
    });
    root.addEventListener("pointerleave", function () { tx = 0; ty = 0; wake(); });
    window.addEventListener("scroll", wake, { passive: true });
    if (typeof IntersectionObserver !== "undefined") {
      new IntersectionObserver(function (entries) {
        var e = entries[0];
        if (!e) return;
        visible = e.isIntersecting;
        if (e.isIntersecting && seenAt === null) seenAt = performance.now();
        if (visible) wake();
      }, { threshold: [0, 0.1, 0.25] }).observe(root);
    } else {
      seenAt = performance.now();
    }

    measure();
    draw(performance.now());
    wake();

    if (typeof MutationObserver !== "undefined") {
      new MutationObserver(function () {
        var nextP = isDarkTheme() ? DARK_PALETTE : LIGHT_PALETTE;
        if (nextP === PALETTE) return;
        PALETTE = nextP;
        syncThemeVars(root);
        builtFor = "";
        measure();
        draw(performance.now());
        wake();
      }).observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "data-app-theme"] });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
