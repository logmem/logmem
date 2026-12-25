(function () {
  'use strict';

  var W = 1440;
  var H = 1036;
  var STORY = 2600;

  var root = document.getElementById('floo-root');
  var pg = document.getElementById('floo-body');
  if (!root || !pg) return;

  function fit() {
    var vw = root.clientWidth || window.innerWidth;
    var z = Math.min(vw / W, 1) || 1;
    var vh = (window.innerHeight || H) / z;
    pg.style.zoom = String(z);
    pg.style.height = STORY + Math.max(vh, H) + 'px';
  }

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(fit).observe(root);
  }
  window.addEventListener('resize', fit);
  fit();

  var $ = function (id) { return root.querySelector('#' + id); };
  var all = function (q) { return [].slice.call(root.querySelectorAll(q)); };

  var hero = $('floo-hero');
  var scene = $('floo-scene');
  var badge = $('floo-badge');
  var h1El = $('floo-h1');
  var h1s = h1El ? [].slice.call(h1El.children) : [];
  var cta = $('floo-actions') || $('floo-cta');
  var sub = $('floo-sub');
  var owner = $('floo-owner');
  var hint = $('floo-hint');
  var crm = $('floo-crm');
  var cur = $('floo-cur');
  var spin = $('floo-spin');
  var foundEl = $('floo-found');
  var fps = foundEl ? [].slice.call(foundEl.children) : [];
  var h2 = $('floo-h2');
  var h2s = h2 ? [].slice.call(h2.children) : [];
  var panel = $('floo-panel');
  var tabs = $('floo-tabs');
  var tab0 = $('floo-tab0');
  var tab1 = $('floo-tab1');
  var bar0 = $('floo-bar0') && $('floo-bar0').firstElementChild;
  var bar1 = $('floo-bar1') && $('floo-bar1').firstElementChild;
  var copyA = $('floo-copyA');
  var copyB = $('floo-copyB');
  var pic = $('floo-pic');
  var rock = $('floo-rock');
  var rockfg = $('floo-rockfg');
  var glass = $('floo-glass');
  var gmsg = $('floo-gmsg');
  var glook = $('floo-glook');
  var spin2 = $('floo-spin2');
  var gfound = $('floo-gfound');
  var gfs = gfound ? [].slice.call(gfound.children) : [];
  var ints = all('.int');
  var wire = $('floo-wire');
  var ai = $('floo-ai');

  function cl(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function p(t, a, b) { return cl((t - a) / (b - a)); }
  function eo(x) { return 1 - Math.pow(1 - x, 3); }
  function eio(x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function blur(el, k, amt, dy, o) {
    if (!el) return;
    el.style.opacity = (o == null ? k : k * o).toFixed(3);
    el.style.filter = 'blur(' + ((1 - k) * (amt || 14)).toFixed(2) + 'px)';
    el.style.transform = 'translateY(' + ((1 - k) * 10 + (dy || 0)).toFixed(2) + 'px)';
  }
  function reveal(el, k) {
    if (!el) return;
    el.style.opacity = k.toFixed(3);
    el.style.maxHeight = (k * 40).toFixed(1) + 'px';
    el.style.marginTop = el.previousElementSibling ? (k * 12).toFixed(1) + 'px' : '0';
    el.style.filter = 'blur(' + ((1 - k) * 4).toFixed(2) + 'px)';
  }

  var INTRO = 2.6;
  var SPLIT = .74;

  function render(t, s) {
    var grow = eo(p(t, .1, .9));
    var collapse = eio(p(s, .2, .32));
    if (hero) hero.style.height = (1000 * grow - 636 * collapse).toFixed(1) + 'px';

    var out = 1 - eio(p(s, .015, .1));
    var lift = -110 * eio(p(s, 0, .12));
    blur(badge, eo(p(t, .95, 1.3)), 14, lift * 1.2, out);
    blur(h1s[0], eo(p(t, 1.1, 1.65)), 14, lift, out);
    blur(h1s[1], eo(p(t, 1.32, 1.87)), 14, lift * .9, out);
    blur(h1s[2], eo(p(t, 1.55, 2.1)), 14, lift * .8, out);
    blur(sub, eo(p(t, 1.6, 2.05)), 14, lift * .8, out);
    blur(cta, eo(p(t, 1.85, 2.25)), 14, lift * .7, out);
    blur(owner, eo(p(t, 2, 2.4)), 14, lift * .65, out);

    var up = eo(p(t, 1.3, 2.05));
    var climb = eio(p(s, .02, .13));
    var sink = eio(p(s, .17, .24));
    if (crm) {
      crm.style.transform = 'translateY(' + (150 * (1 - up) - 250 * climb + 330 * sink).toFixed(1) + 'px) scale(' + (1 + climb * .04).toFixed(4) + ')';
      crm.style.opacity = (up * (1 - p(s, .2, .25))).toFixed(3);
    }
    if (scene) scene.style.transform = 'scale(' + (1 + .045 * climb * (1 - collapse)).toFixed(4) + ')';
    reveal(fps[1], eo(p(s, .07, .1)));
    reveal(fps[2], eo(p(s, .1, .13)));
    if (spin) spin.style.transform = 'rotate(' + (s * 2400).toFixed(0) + 'deg)';
    var ck = eio(p(s, .05, .16));
    if (cur) {
      cur.style.opacity = (eo(p(s, .04, .07)) * (1 - p(s, .17, .2))).toFixed(3);
      cur.style.transform = 'translate(' + (612 - 92 * ck).toFixed(1) + 'px,' + (40 + 266 * ck).toFixed(1) + 'px)';
    }
    if (hint) hint.style.opacity = (p(t, 2.2, 2.6) * (1 - p(s, 0, .015))).toFixed(3);

    if (h2) h2.style.opacity = s > .27 ? '1' : '0';
    blur(h2s[0], eo(p(s, .28, .33)));
    blur(h2s[1], eo(p(s, .3, .35)));
    var pk = eo(p(s, .32, .4));
    if (pic) {
      pic.style.opacity = pk.toFixed(3);
      pic.style.filter = 'blur(' + ((1 - pk) * 10).toFixed(2) + 'px) brightness(' + (1 + (1 - pk) * .25).toFixed(3) + ')';
    }
    if (panel) panel.style.opacity = eo(p(s, .34, .4)).toFixed(3);
    if (tabs) tabs.style.opacity = eo(p(s, .36, .42)).toFixed(3);

    var sw = eio(p(s, SPLIT - .035, SPLIT + .035));
    var ak = eo(p(s, .38, .44));
    if (copyA) {
      copyA.style.opacity = (ak * (1 - sw)).toFixed(3);
      copyA.style.transform = 'translateY(' + ((1 - ak) * 10 - sw * 14).toFixed(1) + 'px)';
      copyA.style.filter = 'blur(' + ((1 - ak) * 6 + sw * 8).toFixed(2) + 'px)';
    }
    if (copyB) {
      copyB.style.opacity = sw.toFixed(3);
      copyB.style.transform = 'translateY(' + ((1 - sw) * 14).toFixed(1) + 'px)';
      copyB.style.filter = 'blur(' + ((1 - sw) * 8).toFixed(2) + 'px)';
    }
    if (tab0) tab0.classList.toggle('off', sw > .5);
    if (tab1) tab1.classList.toggle('off', sw <= .5);

    var gk = eo(p(s, .4, .47));
    var go = 1 - sw;
    if (glass) {
      glass.style.opacity = (gk * go).toFixed(3);
      glass.style.transform = 'translateY(' + ((1 - gk) * 16).toFixed(1) + 'px) scale(' + (.97 + gk * .03 - sw * .03).toFixed(4) + ')';
      glass.style.filter = 'blur(' + ((1 - gk) * 8 + sw * 8).toFixed(2) + 'px)';
    }
    blur(gmsg, eo(p(s, .45, .49)), 6, -2);
    blur(glook, eo(p(s, .5, .53)), 6, -4);
    var fk = eo(p(s, .54, .58));
    if (gfound) {
      gfound.style.opacity = fk.toFixed(3);
      gfound.style.transform = 'translateY(' + ((1 - fk) * 8).toFixed(1) + 'px)';
    }
    reveal(gfs[1], eo(p(s, .59, .63)));
    reveal(gfs[2], eo(p(s, .64, .68)));
    if (spin2) spin2.style.transform = 'rotate(' + (s * 2400).toFixed(0) + 'deg)';

    ints.forEach(function (el, i) {
      var k = eo(p(s, SPLIT + .02 + i * .022, SPLIT + .09 + i * .022));
      el.style.opacity = k.toFixed(3);
      el.style.transform = 'translateY(' + ((1 - k) * 14).toFixed(1) + 'px) scale(' + (.96 + k * .04).toFixed(4) + ')';
      el.style.filter = 'blur(' + ((1 - k) * 6).toFixed(2) + 'px)';
    });
    var wk = eo(p(s, .9, .94));
    if (wire) {
      wire.style.opacity = wk.toFixed(3);
      wire.style.transform = 'scaleY(' + wk.toFixed(3) + ')';
    }
    var mk = eo(p(s, .92, .98));
    if (ai) {
      ai.style.opacity = mk.toFixed(3);
      ai.style.transform = 'translateY(' + ((1 - mk) * 10).toFixed(1) + 'px)';
      ai.style.filter = 'blur(' + ((1 - mk) * 6).toFixed(2) + 'px)';
    }
    if (bar0) {
      bar0.style.width = (p(s, .4, SPLIT) * 100).toFixed(2) + '%';
      bar0.style.background = sw > .5 ? 'var(--olive)' : 'var(--olive-d)';
    }
    if (bar1) bar1.style.width = (p(s, SPLIT, 1) * 100).toFixed(2) + '%';

    var rz = 'scale(' + (1 + .04 * p(s, .4, 1)).toFixed(4) + ')';
    if (rock) rock.style.transform = rz;
    if (rockfg) rockfg.style.transform = rz;
  }

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.classList.add('still');
    render(9, 0);
    return;
  }

  var t0 = performance.now();
  var sT = 0;
  var sC = 0;
  var raf = 0;

  function scrollProgress() {
    var rect = root.getBoundingClientRect();
    var total = Math.max(1, root.offsetHeight - window.innerHeight);
    return cl(-rect.top / total);
  }

  function tick(now) {
    var t = (now - t0) / 1000;
    sT = scrollProgress();
    sC += (sT - sC) * .12;
    if (Math.abs(sT - sC) < .0003) sC = sT;
    render(t, sC);
    raf = (t < INTRO || sC !== sT) ? requestAnimationFrame(tick) : 0;
  }

  function wake() { if (!raf) raf = requestAnimationFrame(tick); }
  window.addEventListener('scroll', wake, { passive: true });
  window.addEventListener('resize', wake);

  function go(targetS) {
    var top = root.getBoundingClientRect().top + window.scrollY;
    var total = Math.max(1, root.offsetHeight - window.innerHeight);
    window.scrollTo({ top: top + targetS * total, behavior: 'smooth' });
  }
  if (tab0) tab0.onclick = function () { go(.66); };
  if (tab1) tab1.onclick = function () { go(1); };

  raf = requestAnimationFrame(tick);
})();
