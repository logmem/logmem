// The homepage film. landscape.js runs the Play and sound buttons, and
// home-film.js reports plays with sound. To show another LogMem film, change FILM.
import { html } from "../html.mjs";

export const FILM = {
  id: "say-it-once",
  src: "/home-assets/film/logmem-say-it-once-16x9.mp4",
  poster: "/home-assets/film/logmem-say-it-once-poster.jpg",
  captions: "/home-assets/film/logmem-say-it-once.en.vtt",
  label: "LogMem film, 25 seconds, with narration and captions",
  note: "25 seconds. The screens are illustrations with sample data.",
  width: 1280,
  height: 720,
};

export function film(f = FILM) {
  return html`      <section class="ls-film" id="film" aria-labelledby="film-title">
        <div class="ls-stage">
          <div class="ls-film-head"><h2 id="film-title">Say it once.<br /><span>Every agent knows.</span></h2></div>
          <div class="ls-screen">
            <video id="ls-video" data-film="${f.id}" controls playsinline preload="metadata" width="${f.width}" height="${f.height}"
              poster="${f.poster}" aria-label="${f.label}">
              <source src="${f.src}" type="video/mp4">
              <track kind="captions" srclang="en" label="English" src="${f.captions}" default>
            </video>
          </div>
          <div class="ls-film-bar">
            <button type="button" id="ls-play">Play</button>
            <button type="button" id="ls-sound">Play with sound</button>
            <span>${f.note}</span>
          </div>
        </div>
      </section>`;
}
