// api/billing/square/webhook.mjs — POST /api/billing/square/webhook
import { customerRedis } from "../../../src/http/jail.mjs";
import { getSecret } from "../../../src/lib/secrets.mjs";
import { verifySquareWebhookSignature, applySquareWebhookEvent } from "../../../src/http/square.mjs";

export const config = { runtime: "nodejs", maxDuration: 30 };

async function readRawBody(req) {
  if (typeof req.rawBody === "string") return req.rawBody;
  if (typeof req.body === "string") return req.body;
  if (req.body && typeof req.body === "object" && !req.readable) {
    return JSON.stringify(req.body);
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function createHandler(deps = {}) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "POST") {
      return res.status(405).json({ error: "method_not_allowed" });
    }
    const env = deps.env || process.env;
    const signatureKey = String(getSecret("SQUARE_WEBHOOK_SIGNATURE_KEY", env) || "").trim();
    if (!signatureKey) {
      return res.status(503).json({ error: "square_webhook_unconfigured" });
    }

    const rawBody = await readRawBody(req);
    const sig = req.headers?.["x-square-hmacsha256-signature"];
    const host = req.headers?.host || "logmem.si";
    const proto = String(req.headers?.["x-forwarded-proto"] || "https").split(",")[0].trim();
    const notificationUrl =
      String(env.SQUARE_WEBHOOK_URL || "").trim() || `${proto}://${host}/api/billing/square/webhook`;

    if (
      !verifySquareWebhookSignature({
        rawBody,
        signatureHeader: sig,
        notificationUrl,
        signatureKey,
      })
    ) {
      return res.status(401).json({ error: "invalid_signature" });
    }

    let event;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return res.status(400).json({ error: "invalid_json" });
    }

    try {
      const r = deps.redis || customerRedis(env);
      const out = await applySquareWebhookEvent(event, { ...deps, redis: r, env });
      return res.status(200).json(out);
    } catch (e) {
      if (Number.isInteger(e?.status) && typeof e?.code === "string") {
        return res.status(e.status).json({ error: e.code, message: e.message });
      }
      return res.status(500).json({ error: "internal_error" });
    }
  };
}

export default createHandler();
