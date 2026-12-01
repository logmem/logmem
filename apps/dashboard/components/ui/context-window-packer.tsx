"use client";
import { useState } from "react";

type Kind = "system" | "history" | "chunk" | "user";
type Item = { id: number; kind: Kind; tokens: number };
type Props = { windows?: number[]; startWindow?: number };

const colors: Record<Kind, string> = {
  system: "var(--viz-2, #2453D6)",
  history: "var(--viz-3, #A86B12)",
  chunk: "var(--viz-1, #0E6863)",
  user: "var(--viz-4, #8248B8)",
};
const names: Record<Kind, string> = {
  system: "System",
  history: "History",
  chunk: "Chunk",
  user: "Question",
};

const startItems: Item[] = [
  { id: 1, kind: "system", tokens: 600 },
  { id: 2, kind: "history", tokens: 1800 },
  { id: 3, kind: "chunk", tokens: 900 },
  { id: 4, kind: "chunk", tokens: 900 },
  { id: 5, kind: "chunk", tokens: 900 },
  { id: 6, kind: "user", tokens: 150 },
];

const css = `
.cw {
  width: 100%; padding: var(--pad-panel, 20px);
  background: transparent; color: var(--text);
  font-family: var(--font-sans);
}
.cw * { box-sizing: border-box; }

.cw-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.cw-title { margin: 0; font-family: var(--font-display); font-size: 18px; font-weight: 600; letter-spacing: -.01em; color: var(--text); }
.cw-sub { margin: 4px 0 0; font-size: 13px; color: var(--text-muted); }
.cw-count { font-family: var(--font-mono); font-size: 13px; font-variant-numeric: tabular-nums; color: var(--text-muted); }
.cw-count b { color: var(--text); font-weight: 600; }

.cw-stage { position: relative; margin-top: 40px; }
.cw-track {
  position: relative; display: flex; height: 64px; border-radius: var(--radius-md, 8px); overflow: hidden;
  background: repeating-linear-gradient(90deg, var(--border) 0 2px, transparent 2px 10px);
  border: 1px solid var(--border);
}
.cw-block {
  flex: none; height: 100%; display: flex; flex-direction: column; justify-content: center;
  padding: 0 10px; overflow: hidden; white-space: nowrap; color: #ffffff;
  border-right: 2px solid var(--surface); transform-origin: left;
  transition: width .45s cubic-bezier(.2,.7,.2,1), opacity .3s ease;
  animation: cw-in .45s cubic-bezier(.2,.7,.2,1) both;
}
.cw-block b { font-size: 12.5px; font-weight: 600; }
.cw-block span { font-size: 11px; opacity: .88; font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
.cw-cut {
  position: absolute; top: 0; bottom: 0; right: 0; display: grid; place-items: center;
  background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--danger) 35%, transparent) 0 6px, color-mix(in srgb, var(--danger) 10%, transparent) 6px 12px);
  border-left: 2px solid var(--danger); pointer-events: none; transition: left .45s cubic-bezier(.2,.7,.2,1);
}
.cw-cut span { padding: 3px 8px; border-radius: 99px; background: var(--danger); color: var(--on-brand, #fff); font-family: var(--font-mono); font-size: 10px; font-weight: 600; letter-spacing: .08em; }
.cw-limit { position: absolute; top: -26px; bottom: -8px; width: 0; border-left: 2px solid var(--text); transition: left .45s cubic-bezier(.2,.7,.2,1); pointer-events: none; }
.cw-limit span { position: absolute; top: 0; right: 8px; font-family: var(--font-mono); font-size: 11px; font-weight: 600; white-space: nowrap; color: var(--text); }

.cw-status { margin: 16px 0 0; min-height: 24px; font-size: 14px; line-height: 1.45; }
.cw-status.bad { color: var(--danger); }
.cw-status.ok { color: var(--success); }

.cw-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 14px; }
.cw-lbl { font-size: 12px; color: var(--text-muted); margin-right: 4px; }
.cw-btn {
  all: unset; box-sizing: border-box; cursor: pointer; padding: 6px 12px; font-size: 12.5px; font-weight: 500;
  border: 1px solid var(--border); border-radius: 99px; background: var(--surface-sunken); color: var(--text);
  transition: border-color .15s ease, background .15s ease;
}
.cw-btn:hover { border-color: var(--border-strong); background: var(--surface-raised, var(--surface)); }
.cw-btn:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.cw-btn[aria-checked="true"], .cw-btn[aria-pressed="true"] { background: var(--brand); color: var(--on-brand); border-color: var(--brand); }
.cw-btn.dot::before { content: ""; display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 7px; background: var(--c); }

.cw-note { margin: 14px 0 0; font-size: 12px; color: var(--text-subtle, var(--text-muted)); }

@keyframes cw-in { from { transform: scaleX(.2); opacity: 0; } }
@media (max-width: 480px) { .cw { padding: 14px; } }
@media (prefers-reduced-motion: reduce) { .cw-block, .cw-cut, .cw-limit { transition: none; animation: none; } }
`;

export function Component({ windows = [4000, 8000, 16000, 32000], startWindow = 0 }: Props) {
  const [items, setItems] = useState<Item[]>(startItems);
  const [wi, setWi] = useState(startWindow);
  const [attn, setAttn] = useState(true);

  const limit = windows[wi] ?? windows[0];
  const total = items.reduce((a, b) => a + b.tokens, 0);
  const scale = Math.max(total, limit);
  const over = Math.max(0, total - limit);
  const pct = (n: number) => `${(n / scale) * 100}%`;

  const addChunk = () =>
    setItems((it) => {
      const id = Math.max(0, ...it.map((i) => i.id)) + 1;
      const copy = [...it];
      copy.splice(copy.length - 1, 0, { id, kind: "chunk", tokens: 900 });
      return copy;
    });

  const addTurn = () =>
    setItems((it) => {
      const id = Math.max(0, ...it.map((i) => i.id)) + 1;
      const copy = [...it];
      const at = copy.findIndex((x) => x.kind === "chunk");
      copy.splice(at < 0 ? copy.length - 1 : at, 0, { id, kind: "history", tokens: 700 });
      return copy;
    });

  const removeLast = () =>
    setItems((it) => {
      const removable = it.filter((x) => x.kind === "history" || x.kind === "chunk");
      if (removable.length === 0) return it;
      const maxId = Math.max(...removable.map((x) => x.id));
      return it.filter((x) => x.id !== maxId);
    });

  let acc = 0;
  const blocks = items.map((it) => {
    const s = acc;
    acc += it.tokens;
    return { ...it, s };
  });
  const last = blocks[blocks.length - 1];
  const questionCut = last.kind === "user" && last.s + last.tokens > limit;

  const fade = (s: number, tokens: number) => {
    if (!attn) return 1;
    const c = (s + tokens / 2) / limit;
    if (c >= 1) return 1;
    return 1 - 0.5 * (1 - Math.abs(2 * c - 1));
  };

  return (
    <div className="cw">
      <style>{css}</style>

      <div className="cw-head">
        <div>
          <h3 className="cw-title">Context Window Packer</h3>
          <p className="cw-sub">Everything you send competes for the same space.</p>
        </div>
        <div className="cw-count">
          <b>{total.toLocaleString("en-US")}</b> / {limit.toLocaleString("en-US")} tokens
        </div>
      </div>

      <div className="cw-stage">
        <div className="cw-limit" style={{ left: pct(limit) }}>
          <span>{limit / 1000}K window</span>
        </div>
        <div className="cw-track">
          {blocks.map((b) => {
            const w = (b.tokens / scale) * 100;
            return (
              <div
                key={b.id}
                className="cw-block"
                title={`${names[b.kind]}: ${b.tokens} tokens`}
                style={{
                  width: `${w}%`,
                  background: colors[b.kind],
                  opacity: fade(b.s, b.tokens),
                }}
              >
                {w > 11 && <b>{names[b.kind]}</b>}
                {w > 18 && <span>{b.tokens.toLocaleString("en-US")}</span>}
              </div>
            );
          })}
          {over > 0 && (
            <div className="cw-cut" style={{ left: pct(limit) }}>
              <span>CUT OFF</span>
            </div>
          )}
        </div>
      </div>

      <p className={`cw-status ${over > 0 ? "bad" : "ok"}`} aria-live="polite">
        {over > 0
          ? `${over.toLocaleString("en-US")} tokens do not fit. The model never sees them.${
              questionCut ? " That includes the user's question." : ""
            }`
          : "Everything fits. Add more context and watch what happens."}
      </p>

      <div className="cw-row">
        <button type="button" className="cw-btn dot" style={{ ["--c" as string]: colors.chunk }} onClick={addChunk}>
          Add retrieved chunk
        </button>
        <button type="button" className="cw-btn dot" style={{ ["--c" as string]: colors.history }} onClick={addTurn}>
          Add chat turn
        </button>
        <button type="button" className="cw-btn" onClick={removeLast}>
          Remove last
        </button>
        <button type="button" className="cw-btn" onClick={() => setItems(startItems)}>
          Reset
        </button>
      </div>

      <div className="cw-row" role="radiogroup" aria-label="Window size">
        <span className="cw-lbl">Window</span>
        {windows.map((w, i) => (
          <button
            key={w}
            type="button"
            role="radio"
            aria-checked={i === wi}
            className="cw-btn"
            onClick={() => setWi(i)}
          >
            {w / 1000}K
          </button>
        ))}
        <button
          type="button"
          className="cw-btn"
          aria-pressed={attn}
          onClick={() => setAttn((a) => !a)}
        >
          Attention fade
        </button>
      </div>

      <p className="cw-note">
        Demo sizes are illustrative. Attention fade dims the middle of the window, where long
        prompts tend to be used least.
      </p>
    </div>
  );
}

export default Component;
