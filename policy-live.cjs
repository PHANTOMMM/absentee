// Only random, disposable Stellar Testnet keys. No user inputs.
const B = require("@stellar/stellar-base"),
  assert = require("node:assert/strict"),
  core = require("./public/policy.js");
(async () => {
  let [a, b, c] = Array.from({ length: 3 }, () => B.Keypair.random()),
    [A, D, C] = [a, b, c].map((k) => k.publicKey());
  let r = await fetch("https://friendbot.stellar.org/?addr=" + A, {
    signal: AbortSignal.timeout(45000),
  });
  assert.ok(r.ok);
  console.log("Friendbot OK");
  async function apply(keys, levels, signers, replace = null) {
    const old = await core.read(A);
    let p = core.plan(old, { keys, levels, replace });
    for (const signer of signers) {
      const copy = B.TransactionBuilder.fromXDR(
        p.tx.toXDR(),
        B.Networks.TESTNET,
      );
      copy.sign(signer);
      core.merge(p, copy.toXDR(), signer.publicKey());
    }
    await core.send(p);
    assert.ok(await core.confirm(p));
    console.log(
      "Ledger confirmed",
      p.tx.hash().toString("hex"),
      levels,
      signers.length,
    );
    await assert.rejects(() => core.send(p));
  }
  await apply({ [A]: 1, [D]: 1 }, [1, 2, 2], [a]);
  await apply({ [A]: 1, [D]: 1, [C]: 1 }, [1, 2, 2], [a, b]);
  await apply({ [A]: 2, [D]: 1, [C]: 1 }, [1, 2, 3], [b, c]);
  await apply({ [A]: 2, [C]: 1 }, [1, 2, 2], [a, b]);
  await apply({ [A]: 2, [C]: 0, [D]: 1 }, [1, 2, 2], [a], C);
})().catch((e) => {
  console.error(e.message.slice(0, 120));
  process.exitCode = 1;
});
