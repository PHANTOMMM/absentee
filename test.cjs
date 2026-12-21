const test = require("node:test"),
  assert = require("node:assert/strict");
const { newRoom, check, resolve, seal, open } = require("./logic.cjs");
const { Keypair } = require("@stellar/stellar-base");
const crypto = require("node:crypto");
process.env.ABSENTEE_ROOM_KEY = crypto.randomBytes(32).toString("hex");
test("scope, expiry, encryption and independent signature", () => {
  let k = Keypair.random(),
    key = k.publicKey(),
    r = newRoom({ id: key, network: "Testnet", people: [{ key, w: 1 }] });
  let seat = resolve(r, r.links[key], false);
  assert.throws(() => resolve(r, r.links[key], true));
  assert.throws(() => resolve(r, r.owner, false));
  let sig = k
    .sign(
      crypto
        .createHash("sha256")
        .update("Stellar Signed Message:\n" + seat.message)
        .digest(),
    )
    .toString("base64");
  check(seat, sig);
  assert.throws(() => check({ ...seat, message: seat.message + "?" }, sig));
  let x = seal(r);
  assert(!x.includes(key));
  assert.deepEqual(open(x), r);
  assert.throws(() => resolve({ ...r, expires: 0 }, r.owner, true));
});
