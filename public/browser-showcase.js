/**
 * Interactive Browser Showcase for #examples (#dashboard-preview)
 * Mirrors the shadcn Browser component: tabs, back/forward history, refresh,
 * bookmarks bar, star toggle, and real LogMem workspace screenshots.
 */
(function () {
  var SPACES = {
    solo: { title: "Solo business", url: "https://app.logmem.si/brief?space=demo-solo" },
    development: { title: "Development", url: "https://app.logmem.si/brief?space=demo-development" },
    sales: { title: "Sales", url: "https://app.logmem.si/brief?space=demo-sales" },
    restaurant: { title: "Restaurants", url: "https://app.logmem.si/brief?space=demo-restaurant" },
    trades: { title: "Trades & field", url: "https://app.logmem.si/brief?space=demo-trades" },
  };

  function boot() {
    var root = document.getElementById("dashboard-preview");
    if (!root || root.dataset.browserReady === "1") return;
    root.dataset.browserReady = "1";

    var shot = document.getElementById("dashboard-shot");
    var urlInput = document.getElementById("lm-b-url");
    var statusEl = document.getElementById("lm-b-status");
    var starBtn = document.getElementById("lm-b-star");
    var backBtn = document.getElementById("lm-b-back");
    var fwdBtn = document.getElementById("lm-b-fwd");
    var refreshBtn = document.getElementById("lm-b-refresh");
    var homeBtn = document.getElementById("lm-b-home");
    var tabs = [].slice.call(root.querySelectorAll(".lm-btab"));
    var chips = [].slice.call(root.querySelectorAll(".lm-bm-chip"));

    var history = ["solo"];
    var histIdx = 0;
    var starred = {};

    function selectFile(file, pushHistory) {
      if (!SPACES[file]) return;
      var meta = SPACES[file];
      if (shot) {
        shot.src = "/home-assets/screenshots/" + file + ".jpg";
        shot.alt = "Real LogMem dashboard: " + meta.title;
      }
      if (urlInput) urlInput.value = meta.url;
      var capTitle = document.getElementById("dashboard-title");
      var capDetail = document.getElementById("dashboard-detail");
      if (capTitle && !capTitle.dataset.lockFor) capTitle.textContent = meta.title;
      if (capDetail) capDetail.textContent = "demo-" + file + " · Real jobs, handoffs, blockers, and a pending decision. Synthetic data.";
      tabs.forEach(function (t) {
        t.classList.toggle("active", t.dataset.file === file);
      });
      chips.forEach(function (c) {
        c.classList.toggle("active", c.dataset.file === file);
      });
      if (starBtn) {
        starBtn.textContent = starred[file] ? "★" : "☆";
        starBtn.classList.toggle("starred", !!starred[file]);
      }
      if (pushHistory && history[histIdx] !== file) {
        history = history.slice(0, histIdx + 1).concat([file]);
        histIdx = history.length - 1;
      }
      if (backBtn) backBtn.disabled = histIdx <= 0;
      if (fwdBtn) fwdBtn.disabled = histIdx >= history.length - 1;
    }

    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        selectFile(tab.dataset.file, true);
      });
    });

    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        selectFile(chip.dataset.file, true);
      });
    });

    if (backBtn) {
      backBtn.addEventListener("click", function () {
        if (histIdx > 0) {
          histIdx -= 1;
          selectFile(history[histIdx], false);
        }
      });
    }

    if (fwdBtn) {
      fwdBtn.addEventListener("click", function () {
        if (histIdx < history.length - 1) {
          histIdx += 1;
          selectFile(history[histIdx], false);
        }
      });
    }

    if (homeBtn) {
      homeBtn.addEventListener("click", function () {
        selectFile("solo", true);
      });
    }

    if (refreshBtn && statusEl) {
      refreshBtn.addEventListener("click", function () {
        refreshBtn.classList.add("spinning");
        statusEl.textContent = "Syncing space…";
        setTimeout(function () {
          refreshBtn.classList.remove("spinning");
          statusEl.textContent = "Ready · 🔒 Secure";
        }, 550);
      });
    }

    if (starBtn) {
      starBtn.addEventListener("click", function () {
        var cur = history[histIdx] || "solo";
        starred[cur] = !starred[cur];
        starBtn.textContent = starred[cur] ? "★" : "☆";
        starBtn.classList.toggle("starred", !!starred[cur]);
      });
    }

    selectFile("solo", false);
    window.setBrowserShowcaseFile = function (file) {
      selectFile(file, true);
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
