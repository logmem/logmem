/**
 * Kick-ass scroll reveal, parallax depth, pointer tilt, and interactive
 * state-sync motion for section.control ("PERMISSIONS AT A GLANCE").
 */
(function () {
  function boot() {
    var sec = document.querySelector("section.control");
    if (!sec || sec.dataset.motionReady === "1") return;
    sec.dataset.motionReady = "1";

    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var split = sec.querySelector(".split");
    var controlList = sec.querySelector(".control-list");
    var items = controlList ? [].slice.call(controlList.querySelectorAll(":scope > div")) : [];
    var agentsCard = sec.querySelector(".agents-card");
    var rows = agentsCard ? [].slice.call(agentsCard.querySelectorAll(".agent-row")) : [];
    var activity = agentsCard ? agentsCard.querySelector(".sample-activity") : null;
    var accessSwitch = document.getElementById("access-switch");

    items.forEach(function (el, i) {
      el.classList.add("ctrl-reveal-item");
      el.style.setProperty("--ctrl-delay", i * 110 + "ms");
    });

    rows.forEach(function (el, i) {
      el.classList.add("ctrl-agent-row");
      el.style.setProperty("--ctrl-delay", 160 + i * 95 + "ms");
      var state = el.querySelector(".agent-state");
      if (state && !state.querySelector(".ctrl-live-dot")) {
        var dot = document.createElement("i");
        dot.className = "ctrl-live-dot";
        dot.setAttribute("aria-hidden", "true");
        state.prepend(dot);
      }
    });

    if (activity && !activity.querySelector(".ctrl-activity-bar")) {
      var bar = document.createElement("span");
      bar.className = "ctrl-activity-bar";
      bar.setAttribute("aria-hidden", "true");
      activity.prepend(bar);
    }

    // Hovering left control items spotlights matching aspect on .agents-card
    items.forEach(function (item, idx) {
      item.addEventListener("mouseenter", function () {
        if (!agentsCard) return;
        agentsCard.dataset.spotlight = String(idx);
      });
      item.addEventListener("mouseleave", function () {
        if (!agentsCard) return;
        delete agentsCard.dataset.spotlight;
      });
    });

    // Sync paused state class on .agents-card
    function syncSwitchClass() {
      if (!agentsCard || !accessSwitch) return;
      var active = accessSwitch.getAttribute("aria-checked") === "true";
      agentsCard.classList.toggle("is-paused", !active);
    }
    if (accessSwitch) {
      accessSwitch.addEventListener("click", function () {
        setTimeout(syncSwitchClass, 0);
        if (activity && !reduced) {
          activity.classList.remove("ctrl-pulse");
          void activity.offsetWidth;
          activity.classList.add("ctrl-pulse");
        }
      });
      syncSwitchClass();
    }

    if (reduced) {
      sec.classList.add("is-inview");
      return;
    }

    // Scroll-triggered reveal
    if (typeof IntersectionObserver !== "undefined") {
      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (e) {
            if (e.isIntersecting) {
              sec.classList.add("is-inview");
              io.disconnect();
            }
          });
        },
        { threshold: 0.18 }
      );
      io.observe(split || sec);
    } else {
      sec.classList.add("is-inview");
    }

    // 3D pointer tilt + glare on .agents-card
    if (agentsCard) {
      agentsCard.addEventListener("pointermove", function (e) {
        var r = agentsCard.getBoundingClientRect();
        var fx = (e.clientX - r.left) / Math.max(1, r.width);
        var fy = (e.clientY - r.top) / Math.max(1, r.height);
        var rx = ((0.5 - fy) * 7).toFixed(2);
        var ry = ((fx - 0.5) * 9).toFixed(2);
        agentsCard.style.setProperty("--mx", (fx * 100).toFixed(1) + "%");
        agentsCard.style.setProperty("--my", (fy * 100).toFixed(1) + "%");
        agentsCard.style.transform =
          "perspective(950px) rotateX(" + rx + "deg) rotateY(" + ry + "deg) translateY(-3px)";
      });
      agentsCard.addEventListener("pointerleave", function () {
        agentsCard.style.transform = "";
      });
    }

    // Subtle scroll parallax between left list and right card
    var ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        if (!split || window.innerWidth < 900) return;
        var rect = split.getBoundingClientRect();
        var vh = window.innerHeight || 900;
        if (rect.bottom < 0 || rect.top > vh) return;
        var progress = (vh - rect.top) / (vh + rect.height) - 0.5;
        if (controlList) controlList.style.transform = "translateY(" + (progress * -14).toFixed(1) + "px)";
        if (agentsCard && !agentsCard.matches(":hover")) {
          agentsCard.style.transform = "translateY(" + (progress * 18).toFixed(1) + "px)";
        }
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
