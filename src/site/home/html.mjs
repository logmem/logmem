// html.mjs: a tiny tagged template for the server-rendered marketing pages.
//
// html`...` keeps the literal markup exactly as written (String.raw, so no escape
// sequences are processed) and escapes every interpolated value, unless the value
// is itself the result of html`` or raw(). Arrays are joined, and null, undefined
// and false render nothing. No dependencies, so Node tests, the self-host server
// and the Next.js route all render the same string.

const SAFE = Symbol("html.safe");

class Safe {
  constructor(value) {
    this.value = value;
    this[SAFE] = true;
  }
  toString() {
    return this.value;
  }
}

/** Mark trusted markup so html`` does not escape it. Never pass user input here. */
export function raw(value) {
  return new Safe(String(value));
}

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escape text for an HTML text node or a double-quoted attribute. */
export function escape(value) {
  return String(value).replace(/[&<>"']/g, (c) => ESC[c]);
}

function render(value) {
  if (value === null || value === undefined || value === false) return "";
  if (Array.isArray(value)) return value.map(render).join("");
  if (value && value[SAFE]) return value.value;
  return escape(value);
}

export function html(strings, ...values) {
  let out = strings.raw[0];
  for (let i = 0; i < values.length; i++) out += render(values[i]) + strings.raw[i + 1];
  return new Safe(out);
}
