// home-film.js: report play, halfway and complete once each for the homepage film.
(function () {
  'use strict';
  document.querySelectorAll('video[data-film]').forEach(function (video) {
    var sent = {};
    function track(step) {
      if (sent[step]) return;
      sent[step] = true;
      if (typeof window.lmTrack === 'function') window.lmTrack('film_' + step, { film: video.dataset.film });
    }
    video.addEventListener('play', function () { track('play'); });
    video.addEventListener('ended', function () { track('complete'); });
    video.addEventListener('timeupdate', function () {
      if (video.duration && video.currentTime / video.duration >= 0.5) track('halfway');
    });
  });
})();
