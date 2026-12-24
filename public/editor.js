(() => {
  const dialog = $("editor"),
    levels = ["lowP", "mediumP", "highP"],
    say = (t) => put("stateP", t);
  let replacing = false,
    carry = null,
    pending = null;
  function mode(on) {
    replacing = on;
    $("regular").hidden = $("thresholdBlock").hidden = on;
    $("swapPanel").hidden = !on;
    put("replaceMode", on ? "Cancel replacement" : "Replace signer");
    if (on) {
      $("outgoing").onchange();
      $("newKey").value = "";
      $("newKey").focus();
    } else {
      $("newKey").value = "";
      $("newWeight").value = 1;
    }
  }
  $("replaceMode").onclick = () => mode(!replacing);
  $("outgoing").onchange = () => {
    const key = $("outgoing").value;
    put("oldAddress", key);
    $("newWeight").value = old.keys[key];
  };
  $("applyModel").onclick = () => {
    if (!$("applyModel").hidden && !busy) {
      carry = Number($("modelWeight").value);
      $("manage").click();
    }
  };
  $("copyProposal").onclick = async () => {
    try {
      await navigator.clipboard.writeText($("xdrP").value);
      say("Proposal copied. Share privately with a current signer.");
    } catch {
      $("xdrP").select();
      say("Select Copy to share the proposal privately.");
    }
  };
  let old,
    p,
    busy = false,
    votes = 0,
    rows = [],
    verified = false;
  const guard = (ok, msg) => {
    if (!ok) throw Error(msg);
  };
  function controls() {
    for (const id of [
      "dismissP",
      "reviewP",
      "editP",
      "signP",
      "importP",
      "checkP",
      "authorizeP",
    ])
      $(id).disabled =
        busy || (id !== "dismissP" && id !== "checkP" && !!p?.sent);
    $("fields").disabled = busy || !old || !!p;
    $("broadcast").disabled =
      busy || !p || p.sent || votes < p.need || !$("authorizeP").checked;
    $("checkP").hidden = !p?.sent || verified;
    put("checkP", p?.ledger ? "Refresh account" : "Check receipt");
  }
  function act(id, fn) {
    $(id).onclick = async () => {
      if (busy) return;
      busy = true;
      controls();
      say("Checking Testnet…");
      try {
        await fn();
      } catch (e) {
        say(
          (e.message || "Try again.") +
            (p?.sent
              ? " Check the receipt before starting another change."
              : ""),
        );
      } finally {
        busy = false;
        controls();
      }
    };
  }
  function clear() {
    $("ledgerReceipt").removeAttribute("href");
    p = null;
    votes = 0;
    verified = false;
    $("authorizeP").checked = false;
    $("proposal").hidden = true;
    $("fields").hidden = false;
    $("signedP").value = $("xdrP").value = "";
    say("");
  }
  dialog.oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  dialog.onclose = () => {
    old = null;
    clear();
    rows = [];
    $("existingP").replaceChildren();
  };
  $("dismissP").onclick = () => dialog.close();
  act("manage", async () => {
    const modeled = carry;
    carry = null;
    guard(!stale, "Refresh this account first.");
    guard(!drill, "End the drill first.");
    if (account.network !== "Testnet" || account.id === info.account) {
      if ($("lookup").hidden) $("open").click();
      $("net").value = "Testnet";
      if ($("addr").value === info.account) $("addr").value = "";
      put(
        "notice",
        "Load your own Testnet account to manage signing authority. The preset has no available keys.",
      );
      $("addr").focus();
      return;
    }
    clear();
    dialog.showModal();
    put("sourceP", account.id);
    say("Reading current signers…");
    const latest = await Policy.read(account.id);
    guard(
      Policy.matches(latest, {
        keys: Object.fromEntries(account.people.map((i) => [i.key, i.w])),
        levels: [account.low, account.medium, account.high],
      }),
      "Settings changed. Reload the account.",
    );
    old = latest;
    const external = Object.keys(old.keys).filter(
      (k) => k !== old.id && old.keys[k],
    );
    $("replaceMode").hidden = !external.length;
    $("outgoing").replaceChildren(
      ...external.map(
        (k) => new Option(short(k) + " · weight " + old.keys[k], k),
      ),
    );
    mode(false);
    $("newKey").value = "";
    $("newWeight").value = modeled || 1;
    rows = Object.entries({ ...{ [old.id]: 0 }, ...old.keys }).map(([k, w]) => {
      let label = el("label", "", "keyRow"),
        code = el("code", (k === old.id ? "Master · " : "") + k),
        field = document.createElement("input");
      field.type = "number";
      field.min = 0;
      field.max = 255;
      field.value = w;
      label.append(code, field);
      $("existingP").append(label);
      return [k, field];
    });
    levels.forEach((id, i) => ($(id).value = old.levels[i]));
    const weights = Object.values(old.keys),
      gap =
        Math.max(1, ...old.levels) -
        weights.reduce((a, b) => a + b, 0) +
        Math.max(...weights);
    const suggestion = Math.max(1, gap);
    put(
      "suggest",
      `To cover the loss of the largest current signer, the extra weight needed is ${Math.max(0, gap)}. ${suggestion >= Math.max(1, old.levels[2]) ? "A backup this strong could manage signers alone. Review your thresholds." : "Use a separately controlled key."}`,
    );
    $("adopt").textContent = "Use backup weight " + suggestion;
    $("adopt").onclick = () => {
      if (!replacing) {
        $("modelWeight").value = suggestion;
        backup = true;
        model();
      }
      $("newWeight").value = suggestion;
      $("newKey").focus();
    };
    if (modeled) {
      $("newKey").focus();
      say(
        "Modeled weight " +
          modeled +
          " applied. Enter an independent public key.",
      );
    } else say("");
  });
  function number(field) {
    guard(
      /^\d{1,3}$/.test(field.value) && +field.value <= 255,
      "Enter whole numbers between 0 and 255.",
    );
    return +field.value;
  }
  function update() {
    put("votes", `${votes} / ${p.need} current signing weight approved`);
    put(
      "signersP",
      Object.entries(p.old.keys)
        .filter(([, w]) => w > 0)
        .map(
          ([k, w]) =>
            (p.approved.has(k) ? "Approved" : "Waiting") +
            " · " +
            w +
            " · " +
            short(k),
        )
        .join("\n"),
    );
    put(
      "nextApproval",
      votes >= p.need
        ? "Enough weight. Review the keys and confirm below."
        : `Need ${p.need - votes} more weight. Sign here or copy the proposal for another current signer.`,
    );
    $("xdrP").value = p.unsigned;
    $("signedP").value = "";
    $("authorizeP").checked = false;
    say("");
  }
  act("reviewP", async () => {
    const keys = replacing
        ? { ...old.keys, [$("outgoing").value]: 0 }
        : Object.fromEntries(rows.map(([k, f]) => [k, number(f)])),
      key = $("newKey").value.trim();
    guard(!replacing || key, "Enter the replacement public key.");
    if (key) {
      guard(
        StellarBase.StrKey.isValidEd25519PublicKey(key) &&
          !(key in keys) &&
          key !== old.id,
        "Enter a different valid G address.",
      );
      keys[key] = number($("newWeight"));
      guard(keys[key] > 0, "New weight must be positive.");
    }
    const draft = {
      keys,
      levels: replacing ? old.levels : levels.map((id) => number($(id))),
      replace: replacing ? $("outgoing").value : null,
    };
    let next = Policy.plan(old, draft);
    const reserve = await Policy.fresh(next);
    p = next;
    p.unsigned = p.tx.toXDR();
    $("ledgerReceipt").href =
      "https://horizon-testnet.stellar.org/transactions/" +
      p.tx.hash().toString("hex");
    const total = Object.values(keys).reduce((a, b) => a + b, 0),
      high = Math.max(1, draft.levels[2]);
    put(
      "diffP",
      [
        ...(replacing
          ? ["Replace signer · Add new key, then remove old key atomically."]
          : []),
        ...p.changes.map((c) => `${c.key} : ${c.before} → ${c.weight}`),
        ...["Low", "Medium", "High"].map(
          (l, i) => l + ": " + old.levels[i] + " → " + draft.levels[i],
        ),
        `Final weight ${total} · Additional reserve ${reserve} XLM · Maximum fee ${p.tx.fee} stroops`,
        ...Object.entries(keys)
          .filter(([, w]) => w >= high)
          .map(([k]) => "Can change signers alone: " + k),
        ...(total - Math.max(...Object.values(keys)) < high
          ? ["Warning: losing the largest signer would block management."]
          : []),
        "Expires " +
          new Date(1000 * Number(p.tx.timeBounds.maxTime)).toLocaleTimeString(),
        "Hash " + p.tx.hash().toString("hex"),
      ].join("\n"),
    );
    $("proposal").hidden = false;
    $("fields").hidden = true;
    dialog.scrollTop = 0;
    update();
  });
  $("editP").onclick = () => {
    clear();
    controls();
    say(
      "Editing discards local approvals. Previously shared envelopes can still be submitted until expiry.",
    );
  };
  $("authorizeP").onchange = controls;
  async function timed(work) {
    let timer;
    try {
      return await Promise.race([
        work,
        new Promise((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                Error("Wallet timed out. Check your wallet before retrying."),
              ),
            90000,
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
  act("signP", async () => {
    const w = window.freighterApi;
    guard(
      w && (await timed(w.isConnected())).isConnected,
      "No wallet detected. Use signed XDR below.",
    );
    const { address } = await timed(w.requestAccess());
    guard(
      old.keys[address] && !p.approved.has(address),
      "Select an uncounted current signer.",
    );
    const networkPassphrase = StellarBase.Networks.TESTNET;
    guard(
      (await timed(w.getNetwork())).networkPassphrase === networkPassphrase,
      "Switch your wallet to Testnet.",
    );
    await Policy.fresh(p);
    say("Review the transaction in your wallet.");
    const r = await timed(
      w.signTransaction(p.tx.toXDR(), { address, networkPassphrase }),
    );
    guard(
      !r.error && r.signerAddress === address && r.signedTxXdr,
      "Wallet declined or returned a different signer.",
    );
    votes = Policy.merge(p, r.signedTxXdr, address);
    update();
  });
  act("importP", async () => {
    votes = Policy.merge(p, $("signedP").value.trim());
    update();
  });
  function lock(on) {
    stale = on;
    $("staleBar").hidden = !on;
    for (const id of [
      "manage",
      "save",
      "begin",
      "open",
      "demo",
      "testnet",
      "submit",
      "applyModel",
    ])
      $(id).disabled = on;
    document.querySelector(".deck").inert = on;
    document.querySelector(".stage").hidden = on;
  }
  async function receipt() {
    const proposal = p || pending;
    try {
      const exact = await Policy.confirm(proposal);
      guard(
        exact ||
          BigInt(proposal.snapshot.sequence) > BigInt(proposal.tx.sequence),
        "Account is still updating.",
      );
      installSnapshot(proposal.snapshot, proposal.old.id, "Testnet");
      lock(false);
      pending = null;
      verified = true;
      const note = exact
        ? "Confirmed on Testnet. Dashboard updated."
        : "Confirmed on Testnet. Showing newer account settings.";
      say(note);
      put("notice", note);
    } catch (err) {
      if (!proposal.ledger) throw err;
      pending = proposal;
      lock(true);
      const msg =
        "Confirmed on Testnet. Dashboard stale. Refresh the account, do not resubmit.";
      put("staleText", msg);
      say(msg);
    }
  }
  $("refreshAccount").onclick = async () => {
    if (!pending || busy) return;
    busy = true;
    $("refreshAccount").disabled = true;
    try {
      await receipt();
    } finally {
      busy = false;
      $("refreshAccount").disabled = false;
    }
  };
  act("broadcast", async () => {
    guard($("authorizeP").checked, "Confirm first.");
    say("Submitting once. Keep this tab open.");
    await Policy.send(p);
    await receipt();
  });
  act("checkP", receipt);
})();
window.editorReady = true;
