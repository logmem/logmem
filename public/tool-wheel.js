(function () {
  'use strict';

  var host = document.querySelector('[data-tool-wheel]');
  if (!host || typeof Path2D === 'undefined') return;

  var LOGMEM_MARK =
    'M6 2h12a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zm3 5a1.5 1.5 0 0 0-1.5 1.5v7a1.5 1.5 0 0 0 3 0v-7A1.5 1.5 0 0 0 9 7zm6 0a1.5 1.5 0 0 0-1.5 1.5v7a1.5 1.5 0 0 0 3 0v-7A1.5 1.5 0 0 0 15 7z';

  var ITEMS = [
    { label: 'Claude', path: 'm4.714 15.956 4.718-2.648.079-.23-.08-.128h-.23l-.79-.048-2.695-.073-2.337-.097-2.265-.122-.57-.121-.535-.704.055-.353.48-.321.685.06 1.518.104 2.277.157 1.651.098 2.447.255h.389l.054-.158-.133-.097-.103-.098-2.356-1.596-2.55-1.688-1.336-.972-.722-.491L2 6.223l-.158-1.008.656-.722.88.06.224.061.893.686 1.906 1.476 2.49 1.833.364.304.146-.104.018-.072-.164-.274-1.354-2.446-1.445-2.49-.644-1.032-.17-.619a3 3 0 0 1-.103-.729L6.287.133 6.7 0l.995.134.42.364.619 1.415L9.735 4.14l1.555 3.03.455.898.243.832.09.255h.159V9.01l.127-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.583.28.48.685-.067.444-.286 1.851-.558 2.903-.365 1.942h.213l.243-.242.983-1.306 1.652-2.064.728-.82.85-.904.547-.431h1.032l.759 1.129-.34 1.166-1.063 1.347-.88 1.142-1.263 1.7-.79 1.36.074.11.188-.02 2.853-.606 1.542-.28 1.84-.315.832.388.09.395-.327.807-1.967.486-2.307.462-3.436.813-.043.03.049.061 1.548.146.662.036h1.62l3.018.225.79.522.473.638-.08.485-1.213.62-1.64-.389-3.825-.91-1.31-.329h-.183v.11l1.093 1.068 2.003 1.81 2.508 2.33.127.578-.321.455-.34-.049-2.204-1.657-.85-.747-1.925-1.62h-.127v.17l.443.649 2.343 3.521.122 1.08-.17.353-.607.213-.668-.122-1.372-1.924-1.415-2.168-1.141-1.943-.14.08-.674 7.254-.316.37-.728.28-.607-.461-.322-.747.322-1.476.388-1.924.316-1.53.285-1.9.17-.632-.012-.042-.14.018-1.432 1.967-2.18 2.945-1.724 1.845-.413.164-.716-.37.066-.662.401-.589 2.386-3.036 1.439-1.882.929-1.086-.006-.158h-.055L4.138 18.56l-1.13.146-.485-.456.06-.746.231-.243 1.907-1.312Z' },
    { label: 'ChatGPT', path: 'M22.282 9.821a6 6 0 0 0-.516-4.91 6.05 6.05 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a6 6 0 0 0-3.998 2.9 6.05 6.05 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.05 6.05 0 0 0 6.515 2.9A6 6 0 0 0 13.26 24a6.06 6.06 0 0 0 5.772-4.206 6 6 0 0 0 3.997-2.9 6.06 6.06 0 0 0-.747-7.073M13.26 22.43a4.48 4.48 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.8.8 0 0 0 .392-.681v-6.737l2.02 1.168a.07.07 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494M3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.77.77 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646M2.34 7.896a4.5 4.5 0 0 1 2.366-1.973V11.6a.77.77 0 0 0 .388.677l5.815 3.354-2.02 1.168a.08.08 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855-5.833-3.387L15.119 7.2a.08.08 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667m2.01-3.023-.141-.085-4.774-2.782a.78.78 0 0 0-.785 0L9.409 9.23V6.897a.07.07 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.8.8 0 0 0-.393.681zm1.097-2.365 2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5Z' },
    { label: 'Cursor', path: 'M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23' },
    { label: 'Gemini', path: 'M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81' },
    { label: 'GitHub', path: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12' },
    { label: 'Slack', path: 'M5.042 15.165a2.53 2.53 0 0 1-2.52 2.523A2.53 2.53 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52zm1.271 0a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.53 2.53 0 0 1 8.834 24a2.53 2.53 0 0 1-2.521-2.522zM8.834 5.042a2.53 2.53 0 0 1-2.521-2.52A2.53 2.53 0 0 1 8.834 0a2.53 2.53 0 0 1 2.521 2.522v2.52zm0 1.271a2.53 2.53 0 0 1 2.521 2.521 2.53 2.53 0 0 1-2.521 2.521H2.522A2.53 2.53 0 0 1 0 8.834a2.53 2.53 0 0 1 2.522-2.521zm10.122 2.521a2.53 2.53 0 0 1 2.522-2.521A2.53 2.53 0 0 1 24 8.834a2.53 2.53 0 0 1-2.522 2.521h-2.522zm-1.268 0a2.53 2.53 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.53 2.53 0 0 1 2.523 2.522zm-2.523 10.122a2.53 2.53 0 0 1 2.523 2.522A2.53 2.53 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522zm0-1.268a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.53 2.53 0 0 1-2.522 2.523z' },
    { label: 'Linear', path: 'M2.886 4.18A11.98 11.98 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556q-.787.496-1.65.866L.951 7.277q.371-.863.866-1.65ZM.322 9.163l14.515 14.515q-1.066.26-2.195.322L0 11.358a12 12 0 0 1 .322-2.195m-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z' },
    { label: 'MCP', path: 'M11.471 4.149c.691.161 1.169.652 1.422 1.299l.806 2.361c.162.434.365.834.655 1.198.378.474.863.86 1.41 1.12l.427.174 2.361.806c.254.099.413.17.626.341.862.692.967 2.045.24 2.873-.239.273-.532.441-.866.572-1.322.515-2.851.718-3.896 1.763a4 4 0 0 0-.783 1.108l-.174.428-.806 2.36c-.341.875-1.092 1.421-2.051 1.348-.825-.063-1.441-.595-1.735-1.348l-.806-2.36a4.3 4.3 0 0 0-.655-1.199 4 4 0 0 0-1.41-1.12l-.428-.174-2.36-.806c-.254-.099-.413-.17-.626-.341-.862-.692-.968-2.045-.24-2.873.239-.273.532-.441.866-.572 1.322-.514 2.851-.718 3.896-1.763.322-.321.588-.698.783-1.108l.174-.427.806-2.361c.252-.647.731-1.138 1.421-1.299.309-.073.635-.073.943 0' },
    { label: 'Gmail', path: 'M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457' }
  ];

  var BOX_W = 939, BOX_H = 540;
  var CX = 469, RING_CY = 40, RING_R = 391, SLOT_DEG = 25.58;
  var HUB_CY = 207, FOCUS_CY = 420.5, DISC_R = 36, BIG = 1.735;
  var HUB_R = 62.5, HALO_R = 69.5, PULL = 10.5, ICON = 32;
  var ROT_DUR = 14.53 / 30, ROT_LEAD = (66 - 50.93) / 30, SWITCH_AT = 0.518, SCALE_DUR = 9.5 / 30, COMET_LEN = 30;
  var INTERVAL = 2.2;
  var CHARS = '{}[]()<>/*@%&#:;+=01';
  var TRACKS = [
    [161.1, 64.72, 0.477, '000000000000001111111110111111111100000011111111111110010000000000'],
    [-152.9, 68.57, 0.305, '000000000000011111111111111110100011111111111111111111110000000000'],
    [62.5, 69.84, 0.387, '000000001000111111011011111111111111101111111011001110000000000000'],
    [10.2, 66.69, 0.281, '000000000000010110011110000001111111111111111111110000000000000000'],
    [-107.5, 64.17, 0.324, '000000000000000000000100010111111111111110001111111111101111110000'],
    [-56.8, 65.33, 0.334, '000000000000000000000001111111111111111111111111001111111111000000'],
    [114.4, 67.82, 0.097, '000000000000000000000000000000111111111101001111100000000000000000']
  ];

  var canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;';
  host.innerHTML = '';
  host.appendChild(canvas);

  var labelBadge = document.createElement('div');
  labelBadge.style.cssText = 'position:absolute;bottom:16px;left:50%;transform:translateX(-50%);padding:6px 14px;border-radius:9999px;background:#fff;border:1px solid #d9e5e2;font-size:13px;font-weight:600;color:#0f6e68;box-shadow:0 4px 12px rgba(15,110,104,0.08);pointer-events:none;';
  host.style.position = 'relative';
  host.appendChild(labelBadge);

  var paths = ITEMS.map(function (it) { return new Path2D(it.path); });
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
    h = host.clientHeight || 520;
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

      var sz = ICON * it.s * k;
      ctx.save();
      ctx.translate(x - sz / 2, y - sz / 2);
      ctx.scale(sz / 24, sz / 24);
      ctx.fillStyle = '#111817';
      ctx.fill(paths[mod(it.j, n)], 'evenodd');
      ctx.restore();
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
      var cf = (cycle / INTERVAL) * 66;
      var fi = Math.floor(cf);
      ctx.fillStyle = '#0f6e68';
      ctx.font = '500 ' + Math.max(8, 10 * k) + 'px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var stepNo = mod(Math.floor(T / INTERVAL), n);
      TRACKS.forEach(function (tr, ti) {
        if (tr[3][fi] !== '1') return;
        var rr = tr[1] + tr[2] * cf;
        var a = (tr[0] * Math.PI) / 180;
        var hsh = Math.imul(ti + 1, 73856093) ^ Math.imul(Math.floor(cf / 3) + 1 + stepNo * 31, 19349663);
        ctx.fillText(CHARS[(hsh >>> 0) % CHARS.length], X(CX + rr * Math.cos(a)), Y(FOCUS_CY + rr * Math.sin(a)));
      });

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
