(function (B) {
  function requireThat(ok, msg) {
    if (!ok) throw Error(msg);
  }
  function plan(old, draft) {
    const { keys, levels } = draft,
      [lowThreshold, medThreshold, highThreshold] = levels;
    const byte = (n) => Number.isInteger(n) && n >= 0 && n <= 255;
    requireThat(
      old.net === "Testnet",
      "Only Stellar Testnet changes are enabled.",
    );
    requireThat(
      levels.length === 3 &&
        levels.every(byte) &&
        lowThreshold <= medThreshold &&
        medThreshold <= highThreshold,
      "Use whole thresholds from 0 to 255, low ≤ medium ≤ high.",
    );
    requireThat(
      Object.entries(keys).every(
        ([k, n]) => B.StrKey.isValidEd25519PublicKey(k) && byte(n),
      ),
      "Invalid public key or weight.",
    );
    requireThat(
      !old.keys[old.id] || keys[old.id] > 0,
      "Disabling the master key is not supported.",
    );
    requireThat(
      Object.keys(keys).filter((k) => k !== old.id && keys[k]).length <= 20,
      "Signer limit reached.",
    );
    const total = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);
    const outgoing = draft.replace,
      issues = [];
    const changed = [
      ...new Set([...Object.keys(old.keys), ...Object.keys(keys)]),
    ].filter((k) => k !== old.id && (old.keys[k] || 0) !== (keys[k] || 0));
    if (outgoing) {
      const incoming = changed.find((k) => !old.keys[k] && keys[k] > 0);
      if (
        !incoming ||
        !old.keys[outgoing] ||
        outgoing === old.id ||
        keys[outgoing] !== 0 ||
        changed.length !== 2 ||
        keys[old.id] !== old.keys[old.id] ||
        String(levels) !== String(old.levels)
      )
        issues.push(
          "Choose one existing signer and a new replacement key. Leave other weights and thresholds unchanged.",
        );
      if (
        Object.keys(old.keys).filter((k) => k !== old.id && old.keys[k])
          .length >= 20
      )
        issues.push(
          "No spare signer slot. Replacement requires adding the new key first.",
        );
    } else if (changed.length > 1)
      issues.push(
        "Change one external signer at a time, or use Replace signer.",
      );
    if (
      total(keys) < Math.max(1, highThreshold) ||
      total(old.keys) < Math.max(1, old.levels[0], old.levels[2])
    )
      issues.push(
        "Insufficient signing power. This would create or preserve a lockout.",
      );
    requireThat(!issues.length, issues.join(" "));
    const builder = new B.TransactionBuilder(new B.Account(old.id, old.seq), {
      fee: "1000",
      networkPassphrase: B.Networks.TESTNET,
    });
    const changes = [],
      options = {};
    for (const key of new Set([
      ...Object.keys(keys).filter((k) => !old.keys[k]),
      ...Object.keys(old.keys),
      ...Object.keys(keys),
    ])) {
      const before = old.keys[key] || 0,
        weight = keys[key] || 0;
      if (before === weight) continue;
      changes.push({ key, before, weight });
      if (key === old.id) options.masterWeight = weight;
      else
        builder.addOperation(
          B.Operation.setOptions({ signer: { ed25519PublicKey: key, weight } }),
        );
    }
    if (levels.some((v, i) => v !== old.levels[i]))
      Object.assign(options, { lowThreshold, medThreshold, highThreshold });
    if (Object.keys(options).length)
      builder.addOperation(B.Operation.setOptions(options));
    requireThat(
      changes.length || Object.keys(options).length,
      "No changes to review.",
    );
    const tx = builder.setTimeout(600).build();
    return {
      approved: new Set(),
      tx,
      changes,
      need: Math.max(1, old.levels[0], old.levels[2]),
      old,
      draft,
    };
  }
  function merge(p, xdr, expected) {
    requireThat(
      typeof xdr === "string" && xdr.length < 12000,
      "Invalid signed envelope.",
    );
    let tx;
    try {
      tx = B.TransactionBuilder.fromXDR(xdr, B.Networks.TESTNET);
    } catch {
      throw Error("Paste the complete signed XDR returned by the wallet.");
    }
    const hash = p.tx.hash();
    requireThat(
      tx instanceof B.Transaction && tx.hash().equals(hash),
      "Transaction differs from the reviewed proposal.",
    );
    requireThat(
      tx.signatures.length,
      "This proposal is unsigned. Sign it first, then paste the wallet result.",
    );
    const added = new Map();
    for (const sig of tx.signatures) {
      const key = Object.keys(p.old.keys).find((k) => {
        const pair = B.Keypair.fromPublicKey(k);
        return (
          p.old.keys[k] &&
          pair.signatureHint().equals(sig.hint()) &&
          pair.verify(hash, sig.signature())
        );
      });
      requireThat(key, "Not a valid current signer.");
      if (!p.approved.has(key)) added.set(key, sig);
    }
    requireThat(
      added.size && (!expected || added.has(expected)),
      added.size
        ? "Wrong wallet. Select the requested signing key."
        : "These approvals were already counted. Ask a different current signer.",
    );
    requireThat(added.size + p.approved.size <= 20, "Too many signatures.");
    for (const [key, sig] of added) {
      p.tx.addDecoratedSignature(sig);
      p.approved.add(key);
    }
    return [...p.approved].reduce((n, k) => n + p.old.keys[k], 0);
  }
  const host = "https://horizon-testnet.stellar.org/";
  async function request(path, opts = {}) {
    const res = await fetch(host + path, {
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(25000),
      ...opts,
    });
    const data = await res.json();
    if (!res.ok) {
      const rc = data.extras?.result_codes;
      throw Error(
        rc
          ? "Stellar refused: " +
              [rc.transaction, ...(rc.operations || [])].join(", ")
          : "Horizon did not confirm the request. Check the transaction hash.",
      );
    }
    return data;
  }
  async function read(id) {
    requireThat(B.StrKey.isValidEd25519PublicKey(id), "Invalid account.");
    const a = await request("accounts/" + id),
      t = a.thresholds;
    requireThat(
      a.account_id === id &&
        a.signers.every(
          (s) =>
            s.type === "ed25519_public_key" &&
            B.StrKey.isValidEd25519PublicKey(s.key),
        ),
      "Unsupported account.",
    );
    return {
      id,
      net: "Testnet",
      seq: a.sequence,
      keys: Object.fromEntries(a.signers.map((s) => [s.key, s.weight]).sort()),
      levels: [t.low_threshold, t.med_threshold, t.high_threshold],
      account: a,
    };
  }
  const norm = (keys) =>
    JSON.stringify(
      Object.entries(keys)
        .filter(([, w]) => w)
        .sort(),
    );
  const matches = (actual, desired) =>
    norm(actual.keys) === norm(desired.keys) &&
    String(actual.levels) === String(desired.levels);
  async function fresh(p) {
    requireThat(
      Number(p.tx.timeBounds.maxTime) > Date.now() / 1000,
      "Proposal expired. Review again.",
    );
    const latest = await read(p.old.id);
    requireThat(
      latest.seq === p.old.seq && matches(latest, p.old),
      "Account changed. Close and reopen the editor.",
    );
    const native = latest.account.balances.find(
      (b) => b.asset_type === "native",
    );
    const stroops = (s) => BigInt(s.replace(".", ""));
    const ledger = (await request("ledgers?order=desc&limit=1"))._embedded
      .records[0];
    const base = BigInt(ledger.base_reserve_in_stroops);
    const extra = p.changes.some(
      (c) => !c.before && c.key !== latest.id && c.weight,
    )
      ? 1
      : 0;
    const units =
      2 +
      latest.account.subentry_count +
      latest.account.num_sponsoring -
      latest.account.num_sponsored +
      extra;
    requireThat(
      stroops(native.balance) - stroops(native.selling_liabilities) >=
        BigInt(units) * base + BigInt(p.tx.fee),
      "Insufficient XLM for reserves and fee.",
    );
    return (Number(base) * extra) / 1e7;
  }
  async function send(p) {
    requireThat(!p.sent, "Already submitted. Check the receipt.");
    requireThat(
      [...p.approved].reduce((n, k) => n + p.old.keys[k], 0) >= p.need,
      "More current approvals required.",
    );
    await fresh(p);
    requireThat(!p.sent, "Already submitted.");
    p.sent = true;
    const r = await request("transactions", {
      method: "POST",
      body: new URLSearchParams({ tx: p.tx.toXDR() }),
    });
    requireThat(
      r.successful && r.hash === p.tx.hash().toString("hex"),
      "Check the transaction receipt.",
    );
  }
  async function confirm(p) {
    const hash = p.tx.hash().toString("hex");
    const r = await request("transactions/" + hash);
    requireThat(
      r.hash === hash && r.successful && r.source_account === p.old.id,
      "Receipt not confirmed.",
    );
    p.ledger = true;
    const current = await read(p.old.id);
    requireThat(
      BigInt(current.seq) >= BigInt(p.tx.sequence),
      "Account has not caught up yet.",
    );
    p.snapshot = current.account;
    return matches(current, p.draft);
  }
  const api = { plan, merge, read, send, confirm, fresh, matches };
  if (typeof module !== "undefined") module.exports = api;
  else window.Policy = api;
})(
  typeof module !== "undefined"
    ? require("@stellar/stellar-base")
    : window.StellarBase,
);
