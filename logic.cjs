const crypto = require("node:crypto");
const { Keypair, StrKey } = require("@stellar/stellar-base");
function fail(status, detail) {
  throw Object.assign(new Error(detail), { status, detail });
}
const rand = (n) => crypto.randomBytes(n).toString("hex"),
  secret = () => Buffer.from(process.env.ABSENTEE_ROOM_KEY.trim(), "hex");
function seal(r) {
  const iv = crypto.randomBytes(12),
    c = crypto.createCipheriv("aes-256-gcm", secret(), iv);
  return Buffer.concat([
    iv,
    c.update(JSON.stringify(r)),
    c.final(),
    c.getAuthTag(),
  ]).toString("base64");
}
function open(text) {
  const b = Buffer.from(text, "base64"),
    d = crypto.createDecipheriv("aes-256-gcm", secret(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(-16));
  return JSON.parse(
    Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString(),
  );
}
function newRoom(snapshot) {
  const id = rand(16),
    cap = () => id + "." + rand(32);
  return {
    owner: cap(),
    snapshot,
    expires: Math.floor(Date.now() / 1000) + 600,
    nonce: rand(16),
    links: Object.fromEntries(snapshot.people.map((p) => [p.key, cap()])),
    proofs: [],
  };
}
function resolve(r, cap, admin) {
  if (!r || Date.now() >= r.expires * 1000)
    fail(410, "Drill expired or closed");
  if (admin && r.owner === cap) return r;
  if (!admin) {
    const key = Object.keys(r.links).find((k) => r.links[k] === cap);
    if (key) {
      const { network, id: account } = r.snapshot;
      return {
        network,
        account,
        key,
        expires: r.expires,
        done: r.proofs.some((p) => p.key === key),
        message: `Absentee attendance only | ${network} | Account ${account} | Signer ${key} | Drill ${r.nonce} | Expires UTC epoch ${r.expires} | No transaction or login.`,
      };
    }
  }
  fail(410, "Drill expired or closed");
}
function check({ key, message }, sig) {
  if (
    typeof sig !== "string" ||
    !/^[A-Za-z0-9+/]{86}==$/.test(sig) ||
    !Keypair.fromPublicKey(key).verify(
      crypto
        .createHash("sha256")
        .update("Stellar Signed Message:\n" + message)
        .digest(),
      Buffer.from(sig, "base64"),
    )
  )
    fail(422, "Signature does not match this invitation");
}
async function lookup({ network, account: id }) {
  if (
    !["Testnet", "Mainnet"].includes(network) ||
    typeof id !== "string" ||
    !StrKey.isValidEd25519PublicKey(id)
  )
    fail(422, "Invalid public account");
  const res = await fetch(
    `https://horizon${network === "Testnet" ? "-testnet" : ""}.stellar.org/accounts/${id}`,
    { signal: AbortSignal.timeout(8500), redirect: "error", cache: "no-store" },
  );
  if (!res.ok) fail(503, "Cannot confirm account. Retry.");
  const data = await res.json(),
    {
      low_threshold: low,
      med_threshold: medium,
      high_threshold: high,
    } = data.thresholds,
    valid = (n) => Number.isInteger(n) && n >= 0 && n <= 255;
  if (
    data.account_id !== id ||
    ![low, medium, high].every(valid) ||
    !data.signers.length ||
    data.signers.length > 21
  )
    fail(422, "Invalid account");
  const people = data.signers
    .map(({ key, type, weight: w }) => {
      if (
        !valid(w) ||
        type !== "ed25519_public_key" ||
        !StrKey.isValidEd25519PublicKey(key)
      )
        fail(422, "Unsupported signer");
      return { key, w, name: key.slice(0, 6) + "…" + key.slice(-6) };
    })
    .filter((p) => p.w);
  if (!people.length) fail(422, "No active signers");
  return {
    id,
    network,
    low,
    medium,
    high,
    people,
    pay: Math.max(low, medium, 1),
    admin: Math.max(low, high, 1),
    at: new Date().toISOString(),
  };
}
module.exports = { open, seal, check, resolve, lookup, newRoom, fail };
