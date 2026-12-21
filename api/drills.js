const { head, get, put, del, BlobPreconditionFailedError } = require("@vercel/blob");
const {
  open,
  seal,
  check,
  resolve,
  lookup,
  newRoom,
  fail,
} = require("../logic.cjs");
const counts = new Map(),
  options = {
    access: "private",
    addRandomSuffix: false,
    ttlDays: 1,
    contentType: "application/octet-stream",
  };
function limit(req, action) {
  const now = Math.floor(Date.now() / 60000),
    k =
      (req.headers["x-real-ip"] || "unknown") +
      (action === "start" ? "s" : "o");
  if (counts.size > 5000)
    for (const [ip, b] of counts) if (b.now !== now) counts.delete(ip);
  let row = counts.get(k);
  if (!row || row.now !== now) counts.set(k, (row = { now, n: 0 }));
  if (++row.n > (action === "start" ? 10 : 200))
    fail(429, "Too many requests. Retry in a minute.");
}
const path = (cap) => "rooms/" + cap.slice(0, 32) + ".bin";
async function handle(req) {
  if (
    req.method !== "POST" ||
    !req.headers["content-type"]?.startsWith("application/json") ||
    !["same-origin", "none", undefined].includes(req.headers["sec-fetch-site"])
  )
    fail(403, "Request refused");
  const body = req.body,
    action = req.query.op;
  if (
    !body ||
    typeof body !== "object" ||
    JSON.stringify(body).length > 2048 ||
    !["start", "join", "status", "resume", "answer", "close"].includes(action)
  )
    fail(400, "Invalid request");
  limit(req, action);
  if (action === "start") {
    const r = newRoom(await lookup(body));
    await put(path(r.owner), seal(r), options);
    return r;
  }
  const admin = ["status", "resume", "close"].includes(action),
    cap = admin ? body.owner : body.ticket;
  if (typeof cap !== "string" || !/^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(cap))
    fail(410, "Drill expired or closed");
  const key = path(cap);
  for (let tries = 0; tries < 5; tries++) {
    const prior=action==='answer'?await head(key).catch(err=>{if(err.name==='BlobNotFoundError')fail(410,'Drill expired or closed');throw err}):null;
    const result = await get(key, { access: "private", useCache: false });
    if (!result) fail(410, "Drill expired or closed");
    const r = open(await new Response(result.stream).text());
    const seat = resolve(r, cap, admin);
    if (action === "resume" || action === "join") return seat;
    if (action === "status") return { proofs: r.proofs };
    if (action === "close") {
      await del(key);
      return { closed: true };
    }
    check(seat, body.signature);
    if (seat.done) return { verified: true };
    r.proofs.push({
      message: seat.message,
      key: seat.key,
      signature: body.signature,
    });
    if (!prior.etag) fail(503, "Retry check-in");
    try {
      await put(key, seal(r), { ...options, allowOverwrite:true, ifMatch: prior.etag });
      return { verified: true };
    } catch (err) {
      if (!(err instanceof BlobPreconditionFailedError)) throw err;
    }
  }
  fail(409, "Another signer just checked in. Retry.");
}
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    res.status(200).json(await handle(req));
  } catch (e) {
    if (!e.detail) console.error("Storage or read error", e.constructor.name);
    res
      .status(e.detail ? e.status : 503)
      .json({ detail: e.detail || "Drill service unavailable. Please retry." });
  }
};
