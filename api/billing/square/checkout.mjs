// api/billing/square/checkout.mjs — POST /api/billing/square/checkout
import { customerIdentity } from "../../../src/http/customer-http.mjs";
import { customerRedis } from "../../../src/http/jail.mjs";
import { createSquareCheckoutLink } from "../../../src/http/square.mjs";

export const config = { runtime: "nodejs", maxDuration: 30 };

export function createHandler(deps = {}) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "POST") {
      return res.status(405).json({ error: "method_not_allowed" });
    }
    try {
      const { session, redis } = await customerIdentity(req, deps);
      const r = redis || customerRedis(deps.env);
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const host = req.headers?.host || "logmem.si";
      const proto = String(req.headers?.["x-forwarded-proto"] || "https").split(",")[0].trim();
      const out = await createSquareCheckoutLink(
        {
          workspaceId: body.workspaceId,
          userId: session?.userId,
          email: body.email || session?.email || null,
          plan: body.plan,
          interval: body.interval || "monthly",
          origin: `${proto}://${host}`,
          idempotencyKey: body.requestId,
        },
        { ...deps, redis: r },
      );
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
