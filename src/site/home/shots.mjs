// shots.mjs: the dashboard screenshots on the homepage.
//
// The files live in public/home-assets/screenshots/ and the logmem.si project
// serves them. To use new captures, replace a file in place (same name, 1280x720)
// and update provenance.json there. To add a view, add it here and to the views
// list in public/home.js, which swaps the image when a use-case tab changes.

export const SHOTS = [
  { id: "solo", title: "Solo business" },
  { id: "development", title: "Development team" },
  { id: "trades", title: "Trades and field service" },
  { id: "restaurant", title: "Restaurant operations" },
  { id: "sales", title: "Sales team" },
].map((s) => ({
  ...s,
  src: `/home-assets/screenshots/${s.id}.jpg`,
  width: 1280,
  height: 720,
  alt: `LogMem app with sample data: ${s.title}`,
}));

/** The view shown before a visitor picks a tab. */
export const DEFAULT_SHOT = SHOTS[0];
