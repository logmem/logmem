// read-only.mjs — wrap a Redis runner so only read commands get through.
// Used by the migration dry run and the scorecard endpoint (which holds
// read-write creds but must never write).

export const READ_COMMANDS = new Set(["PING", "DBSIZE", "SCAN", "TYPE", "GET", "HGET", "HGETALL", "SMEMBERS", "LRANGE", "ZRANGE", "ZREVRANGE", "ZRANGEBYSCORE", "ZREVRANGEBYSCORE", "ZCARD", "EXISTS", "TTL"]);

// These answers stay the same however often one asks: a slot of another type, a command that the jail
// refuses, or a space that this person can no longer read. A wait would only delay the answer.
const isFinal = (e) => /WRONGTYPE/.test(String(e?.message)) || e?.name === "JailError" || (e?.code === "not_found" && e?.status === 404);

export function readOnly(redis, { retries = 4 } = {}) {
  return async (cmd, ...args) => {
    const c = String(cmd).toUpperCase();
    if (!READ_COMMANDS.has(c)) throw new Error(`read-only guard: ${c} is not a read command`);
    for (let attempt = 0; ; attempt++) {
      try {
        return await redis(c, ...args);
      } catch (e) {
        if (attempt >= retries || isFinal(e)) throw e;
        await new Promise((ok) => setTimeout(ok, 500 * 2 ** attempt));
      }
    }
  };
}
