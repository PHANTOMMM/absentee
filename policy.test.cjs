const test = require("node:test"),
  assert = require("node:assert/strict"),
  B = require("@stellar/stellar-base");
const [a, b, c] = Array.from({ length: 3 }, () => B.Keypair.random()),
  [A, D, C] = [a, b, c].map((k) => k.publicKey());
const old = {
    id: A,
    net: "Testnet",
    seq: "10",
    keys: { [A]: 1, [D]: 1 },
    levels: [1, 2, 2],
  },
  draft = { keys: { ...old.keys, [C]: 1 }, levels: [1, 2, 3] };
const core = require("./public/policy.js");
test("add backup and set thresholds atomically", () => {
  let p = core.plan(old, draft);
  assert.deepEqual(
    p.tx.operations.map((x) => x.type),
    ["setOptions", "setOptions"],
  );
  assert.equal(p.tx.operations[0].signer.ed25519PublicKey, C);
  assert.equal(p.tx.operations[1].highThreshold, 3);
  assert.equal(p.need, 2);
  assert.equal(p.tx.sequence, "11");
});
test("reject lockout, invalid thresholds, Mainnet, unchanged, too many changes", () => {
  for (let d of [
    old,
    { ...draft, levels: [1, 3, 2] },
    { ...draft, levels: [1, 2, 4] },
    { ...draft, keys: { [D]: 1, [C]: 1 } },
    { ...draft, keys: { [A]: 1, [D]: 1.5 } },
    { ...draft, keys: { [A]: 1, [D]: 2, [C]: 1 } },
  ])
    assert.throws(() => core.plan(old, d));
  assert.throws(() => core.plan({ ...old, net: "Mainnet" }, draft));
});
test("current quorum only; combine independent wallets, reject changed bodies and wrong keys", () => {
  let p = core.plan(old, draft);
  function signed(k, tx = p.tx) {
    let x = B.TransactionBuilder.fromXDR(tx.toXDR(), B.Networks.TESTNET);
    x.sign(k);
    return x.toXDR();
  }
  assert.throws(() => core.merge(p, signed(c)));
  assert.throws(() =>
    core.merge(
      p,
      signed(a, core.plan(old, { ...draft, levels: [1, 2, 2] }).tx),
    ),
  );
  let x = signed(a);
  assert.equal(core.merge(p, x), 1);
  assert.throws(() => core.merge(p, x));
  assert.equal(core.merge(p, signed(b)), 2);
  assert.equal(p.tx.signatures.length, 2);
});
