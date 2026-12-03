/**
 * Vanilla 3D Tumble Deck Showcase for #examples (#examples-tumble-deck)
 * Stacked website screenshots standing on edge; scrolling/dragging/clicking
 * tips the front card forward onto the floor pile and brings the next up.
 */
(function () {
  var CARDS = [
    { file: "solo", src: "/home-assets/screenshots/solo.jpg", alt: "Solo operator workspace" },
    { file: "development", src: "/home-assets/screenshots/development.jpg", alt: "Developer handoff & review trail" },
    { file: "sales", src: "/home-assets/screenshots/sales.jpg", alt: "Sales follow-up & coordination" },
    { file: "restaurant", src: "/home-assets/screenshots/restaurant.jpg", alt: "Restaurant shift handoffs" },
    { file: "trades", src: "/home-assets/screenshots/trades.jpg", alt: "Trades & field services" },
  ];

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function initTumbleDeck(root) {
    if (!root || root.dataset.deckReady === "1") return;
    root.dataset.deckReady = "1";

    var count = CARDS.length;
    var depth = 4;
    var pileDepth = 2.4;
    var stepZ = 52;
    var stepY = 12;
    var scrollPerCard = 200;
    var poolSize = Math.max(depth + Math.ceil(pileDepth) + 3, 8);

    var stage = document.createElement("div");
    stage.className = "examples-deck-stage";

    var labelEl = document.createElement("div");
    labelEl.className = "examples-deck-pill";

    var slots = [];
    for (var i = 0; i < poolSize; i++) {
      var cardEl = document.createElement("div");
      cardEl.className = "examples-deck-card";
      var img = document.createElement("img");
      img.draggable = false;
      img.loading = "eager";
      var initialCard = CARDS[mod(i, count)];
      img.src = initialCard.src;
      img.alt = initialCard.alt;
      img.dataset.src = initialCard.src;
      cardEl.appendChild(img);
      cardEl.addEventListener("click", function () {
        target += 1;
      });
      stage.appendChild(cardEl);
      slots.push(cardEl);
    }

    root.appendChild(stage);
    root.appendChild(labelEl);

    var pos = 0;
    var target = 0;
    var lastActive = -1;
    var drag = { active: false, startY: 0, startTarget: 0 };

    function applyPos(p) {
      var baseK = Math.floor(p);
      var minK = baseK - Math.ceil(pileDepth) - 1;
      var maxK = baseK + depth + 1;

      for (var slot = 0; slot < poolSize; slot++) {
        var el = slots[slot];
        var offset = mod(slot - minK, poolSize);
        var k = minK + offset;

        if (k > maxK) {
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
          continue;
        }

        var rel = k - p;
        var card = CARDS[mod(k, count)];
        var img = el.querySelector("img");
        if (img && card && img.dataset.src !== card.src) {
          img.src = card.src;
          img.alt = card.alt;
          img.dataset.src = card.src;
        }

        var rotX = 0;
        var tz = 0;
        var ty = 0;
        var opacity = 1;
        var zIndex = 100 - Math.round(rel * 10);

        if (rel >= 0) {
          tz = -rel * stepZ;
          ty = -rel * stepY;
          rotX = -4;
          if (rel > depth) {
            opacity = Math.max(0, 1 - (rel - depth));
          }
        } else {
          var fall = Math.min(1, -rel);
          var eased = 1 - Math.pow(1 - fall, 2.2);
          rotX = -4 - eased * 86;
          var extra = Math.max(0, -rel - 1);
          tz = extra * 8;
          ty = extra * 4;
          zIndex = 200 + Math.round(rel * 10);
          if (extra > pileDepth - 1) {
            opacity = Math.max(0, 1 - (extra - (pileDepth - 1)));
          }
        }

        el.style.opacity = String(opacity);
        el.style.zIndex = String(zIndex);
        el.style.pointerEvents = opacity > 0.05 ? "auto" : "none";
        el.style.transform =
          "translate3d(-50%, 0, " + tz + "px) translateY(" + ty + "px) rotateX(" + rotX + "deg)";
      }

      var activeIdx = mod(Math.round(p), count);
      if (activeIdx !== lastActive) {
        lastActive = activeIdx;
        labelEl.textContent = CARDS[activeIdx].alt + "  ·  " + (activeIdx + 1) + "/" + count + " (scroll, drag, or click)";
      }
    }

    applyPos(pos);

    function tick() {
      var diff = target - pos;
      if (Math.abs(diff) > 0.0005) {
        pos += diff * 0.14;
        applyPos(pos);
      } else if (pos !== target) {
        pos = target;
        applyPos(pos);
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);

    root.addEventListener(
      "wheel",
      function (e) {
        if (Math.abs(e.deltaY) < 0.5 && Math.abs(e.deltaX) < 0.5) return;
        e.preventDefault();
        var delta = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) / scrollPerCard;
        target += delta;
      },
      { passive: false }
    );

    root.addEventListener("pointerdown", function (e) {
      drag.active = true;
      drag.startY = e.clientY;
      drag.startTarget = target;
      root.setPointerCapture(e.pointerId);
    });

    root.addEventListener("pointermove", function (e) {
      if (!drag.active) return;
      var dy = drag.startY - e.clientY;
      target = drag.startTarget + dy / (scrollPerCard * 0.7);
    });

    function endDrag() {
      if (!drag.active) return;
      drag.active = false;
      target = Math.round(target);
    }
    root.addEventListener("pointerup", endDrag);
    root.addEventListener("pointercancel", endDrag);

    window.setExamplesDeckFile = function (file) {
      var idx = -1;
      for (var i = 0; i < CARDS.length; i++) {
        if (CARDS[i].file === file) {
          idx = i;
          break;
        }
      }
      if (idx === -1) return;
      var curMod = mod(Math.round(target), count);
      var diff = idx - curMod;
      if (diff > count / 2) diff -= count;
      if (diff < -count / 2) diff += count;
      target = Math.round(target) + diff;
    };
  }

  function boot() {
    initTumbleDeck(document.getElementById("examples-tumble-deck"));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
