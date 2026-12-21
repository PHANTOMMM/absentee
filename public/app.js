const standalone = document.documentElement.hasAttribute("data-standalone");
function assess(a, active) {
  const weight = a.people.reduce(
    (sum, p) => sum + (active.has(p.key) ? p.w : 0),
    0,
  );
  return {
    weight,
    pay: weight >= Math.max(1, a.pay),
    admin: weight >= Math.max(1, a.admin),
  };
}
// UI
("use strict");
const $ = (id) => document.getElementById(id),
  put = (id, val) => ($(id).textContent = val);
const info = JSON.parse(
  '{"account": "GAKDSUQU2VML6JQ4T4APUTLQMALGPPNZCETG7RCFTX3YRLS3S62YEW6A", "setup": "a35b8f1f70db0dd4523b563b7ebf5f39aa7862e4d964030468cef7abb8f15951", "payment": "31590e62b09b9b72b1bee452e01698927383c121ab63f2456888989a02572521", "rotation": "651d7f08b89916935e98beaef5256fd147db8c8f5a5f2c78d87a63bf79f16f3c", "recovered": "651d7f08b89916935e98beaef5256fd147db8c8f5a5f2c78d87a63bf79f16f3c"}',
);
const showError = (e) =>
  put("notice", e.message || "Unable to complete that action.");
const bytes = (s) => new TextEncoder().encode(s),
  encode = (b) => btoa(String.fromCharCode(...new Uint8Array(b))),
  decode = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function address(raw) {
  const data = new Uint8Array(35);
  data[0] = 48;
  data.set(raw, 1);
  let crc = 0;
  for (const c of data.slice(0, 33)) {
    crc ^= c << 8;
    for (let i = 0; i < 8; i++)
      crc = ((crc << 1) ^ (crc & 32768 ? 4129 : 0)) & 65535;
  }
  data[33] = crc & 255;
  data[34] = crc >> 8;
  return [...data]
    .map((c) => c.toString(2).padStart(8, "0"))
    .join("")
    .match(/.{5}/g)
    .map((b) => alphabet[parseInt(b, 2)])
    .join("");
}
function unpack(s) {
  if (!/^G[A-Z2-7]{55}$/.test(s))
    throw Error("Use a 56 character public G address only.");
  const b = Uint8Array.from(
    [...s]
      .map((c) => alphabet.indexOf(c).toString(2).padStart(5, "0"))
      .join("")
      .match(/.{8}/g),
    (n) => parseInt(n, 2),
  ).slice(1, 33);
  if (address(b) !== s)
    throw Error("Address checksum failed. Check the original address.");
  return b;
}
function el(tag, text, cls) {
  let n = document.createElement(tag);
  n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
const short = (k) => k.slice(0, 6) + "…" + k.slice(-6);
let stale = false,
  tour = 0;
try {
  if (localStorage.getItem("abs-guide") === "done") tour = -1;
} catch {}
function showTour() {
  const sample = account.network === "Sample";
  $("welcome").hidden = !sample || !!drill || tour < 0;
  $("guideAgain").hidden = !sample || !!drill || tour >= 0;
  $("tourStart").hidden = tour !== 0;
  $("tourModel").hidden = tour !== 1;
  put("tourDone", tour === 2 ? "Finish guide" : "Skip guide");
  if (tour < 0) return;
  put(
    "tourTitle",
    [
      "1 / 3 · Try a missing signer",
      "2 / 3 · Check the permissions",
      "3 / 3 · Model a recovery",
    ][tour],
  );
  put(
    "tourText",
    [
      "Simulate losing Finance in the sample treasury. No wallet required.",
      "With Finance absent, payments still work but adding a signer does not. Try a backup to compare.",
      "Adjust the backup weight under Permissions. To make real Testnet changes, load your own funded account and choose Manage signers.",
    ][tour],
  );
}
$("tourStart").onclick = () => {
  tour = 1;
  active = new Set(["Operations", "Treasury"]);
  backup = false;
  render();
};
$("tourModel").onclick = () => {
  tour = 2;
  backup = true;
  $("modelWeight").value = 1;
  render();
  $("modelWeight").focus();
};
$("tourDone").onclick = () => {
  tour = -1;
  try {
    localStorage.setItem("abs-guide", "done");
  } catch {}
  showTour();
};
$("guideAgain").onclick = () => {
  tour = 0;
  sample();
  $("tourStart").focus();
};
let account,
  active,
  backup = false,
  drill = null,
  selected = null,
  request = 0;
const keyring = new Map();
function sample() {
  request++;
  $("submit").disabled = false;
  keyring.clear();
  $("lookup").hidden = true;
  account = {
    network: "Sample",
    id: "Meridian",
    low: 1,
    pay: 2,
    admin: 3,
    people: ["Finance", "Operations", "Treasury"].map((name) => ({
      name,
      key: name,
      w: 1,
    })),
  };
  reset();
}
function reset() {
  if (drill?.owner) remember(null);
  if (drill?.owner)
    api("close", { owner: drill.owner }).catch(() =>
      put("notice", "Close not confirmed. Links expire automatically."),
    );
  drill = null;
  selected = null;
  backup = false;
  $("modelWeight").value = 1;
  active = new Set(account.people.map((p) => p.key));
  $("invite").hidden = true;
  $("sig").value = "";
  put("notice", "");
  render();
}
function measure() {
  let a = assess(account, active);
  return a;
}
function render() {
  showTour();
  $("manage").disabled = !!drill || stale;
  $("begin").disabled = stale;
  $("save").disabled = stale;
  const demo = account.network === "Sample",
    r = measure();
  put(
    "source",
    demo
      ? "Sample treasury"
      : account.network +
          " / " +
          short(account.id) +
          " / snapshot " +
          account.at,
  );
  put("dial", r.weight + " / " + totalWeight());

  $("begin").classList.toggle("end", !!drill);
  $("demo").classList.toggle("current", demo);
  $("testnet").classList.toggle(
    "current",
    account.network === "Testnet" && account.id === info.account,
  );
  put("begin", drill ? "End drill" : "Start signed drill");
  for (const id of ["demo", "testnet", "open"]) $(id).disabled = !!drill?.owner;
  put("reset", drill ? "Exit & reset" : "Reset");
  put(
    "hint",
    drill
      ? demo
        ? "Practice drill. Click a role to sign with a temporary key on this device."
        : "Select a signer and share their private link. Verified replies appear here automatically."
      : "Select a signer to simulate their absence.",
  );
  put(
    "sessionState",
    drill
      ? demo
        ? "Practice drill in progress"
        : standalone
          ? "Manual check-in · this browser"
          : "Signed drill in progress"
      : " ",
  );
  put("label", drill ? "Signed check-ins" : "Availability simulation");
  put(
    "team",
    `${active.size} of ${account.people.length} ${drill ? "verified" : "present"}`,
  );
  $("roster").replaceChildren();
  $("meter").replaceChildren();
  $("keys").replaceChildren(
    el("p", account.id),
    el(
      "p",
      `Low ${account.low} / Medium ${account.medium ?? 2} / High ${account.high ?? 3}`,
    ),
  );
  const critical = [];
  for (const [i, p] of account.people.entries()) {
    const on = active.has(p.key),
      b = el(
        "button",
        "",
        `person ${on ? "" : "out"} ${drill && !on ? "prove" : ""}`,
      );
    const line = el("span", p.name);
    line.append(el("br", ""), el("small", "Weight " + p.w));
    b.append(
      el("i", demo ? p.name[0] : String(i + 1)),
      line,
      el(
        "b",
        drill
          ? on
            ? "Verified"
            : demo
              ? "Sign locally"
              : "Get challenge"
          : on
            ? "Present"
            : "Absent",
      ),
    );
    if (drill && on) b.disabled = true;
    else if (!drill) b.setAttribute("aria-pressed", String(on));
    b.onclick = async () => {
      if (drill) {
        try {
          await choose(p);
        } catch (e) {
          showError(e);
        }
        return;
      }
      on ? active.delete(p.key) : active.add(p.key);
      render();
      $("roster").children[i].focus({ preventScroll: true });
    };
    $("roster").append(b);
    const s = el("span", "", on ? "" : "gone");
    s.style.flex = p.w;
    $("meter").append(s);
    $("keys").append(el("p", `${p.name} / ${p.w}: ${p.key}`));
    const all = new Set(account.people.map((q) => q.key)),
      full = assess(account, all);
    all.delete(p.key);
    const without = assess(account, all);
    const lost = [
      full.pay && !without.pay ? "payments" : "",
      full.admin && !without.admin ? "signer changes" : "",
    ].filter(Boolean);
    if (lost.length) critical.push(`${p.name}: ${lost.join(" and ")}`);
  }
  put(
    "critical",
    critical.length
      ? "With everyone else present, losing any listed key blocks the following: " +
          critical.join("; ") +
          "."
      : "No individual absence removes a currently achievable permission from the full team.",
  );
  put("weight", (drill ? "verified" : "available") + " signing weight");
  put(
    "result",
    drill && !active.size
      ? "Waiting for signers"
      : r.pay
        ? r.admin
          ? "Both thresholds met"
          : "Payments only"
        : r.admin
          ? "Signer changes only"
          : "Neither threshold met",
  );
  $("outcomes").replaceChildren();
  for (const [title, op] of [
    ["Send payments", "pay"],
    ["Add a signer", "admin"],
  ]) {
    const div = el("div", "", "status");
    div.append(
      el("span", title),
      el("small", "Needs " + account[op]),
      el(
        "b",
        r[op] ? "Met" : "Short " + (account[op] - r.weight),
        r[op] ? "" : "bad",
      ),
    );
    $("outcomes").append(div);
  }
  orbit();
  let gap = Math.max(0, account.pay - r.weight, account.admin - r.weight);
  put(
    "guide",
    drill && !active.size
      ? demo
        ? "Select a role below to sign a practice check-in on this device."
        : account.id === info.account
          ? "This example has no available private keys. Load a Stellar account you control to complete a check-in."
          : "Choose a signer below to get their unique check-in message."
      : gap
        ? `You need ${gap} more weight to cover both actions. ` +
          (drill
            ? "Unverified does not mean unavailable."
            : "Restore a signer or test a contingency plan.")
        : "These keys meet the signing requirements for payments and adding a signer.",
  );
  $("backup").setAttribute("aria-pressed", String(backup));
  put("backup", backup ? "Close backup model" : "Model a backup signer");
  model();
  tick();
}
function expired(d) {
  return Date.now() >= d.end || performance.now() >= d.until;
}
function tick() {
  if (!drill) {
    put("timer", "");
    return;
  }
  if (expired(drill)) {
    reset();
    put("notice", "Drill expired. Proofs cleared. Start a new signed drill.");
    return;
  }
  put(
    "timer",
    "Check-in closes in " +
      Math.ceil((drill.end - Date.now()) / 1000) +
      "s. Export before expiry.",
  );
}
setInterval(tick, 1000);
async function begin() {
  if (drill) {
    reset();
    return;
  }
  const target = account;
  if (!globalThis.crypto?.subtle)
    throw Error("Use localhost or HTTPS in a browser with Web Crypto.");
  if (account.network === "Sample") {
    const team = await Promise.all(
      account.people.map(async (p) => {
        const pair = await crypto.subtle.generateKey("Ed25519", false, [
          "sign",
          "verify",
        ]);
        const key = address(
          new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)),
        );
        return [{ ...p, key }, pair.privateKey];
      }),
    );
    if (target !== account) return;
    keyring.clear();
    account.people = team.map(([p, k]) => {
      keyring.set(p.key, k);
      return p;
    });
  }
  let room = null;
  if (!standalone && target.network !== "Sample") {
    $("lookup").hidden = true;
    request++;
    $("submit").disabled = false;
    room = await api("start", { network: target.network, account: target.id });
    const snap = room.snapshot;
    if (
      target !== account ||
      ["low", "medium", "high"].some((k) => snap[k] !== target[k]) ||
      snap.people.length !== target.people.length ||
      snap.people.some(
        (q) => !target.people.some((p) => p.key === q.key && p.w === q.w),
      )
    ) {
      await api("close", { owner: room.owner });
      throw Error("Settings changed. Reload this account before continuing.");
    }
  }
  reset();
  active.clear();
  drill = room
    ? {
        ...room,
        proofs: [],
        end: room.expires * 1000,
        until: performance.now() + 600000,
      }
    : {
        id: crypto.randomUUID(),
        end: Date.now() + 600000,
        until: performance.now() + 600000,
        proofs: [],
      };
  render();
  if (room) remember(room.owner);
}
const digest = (m) =>
  crypto.subtle.digest("SHA-256", bytes("Stellar Signed Message:\n" + m));
function message(p, d) {
  if (d.owner)
    return `Absentee attendance only | ${account.network} | Account ${account.id} | Signer ${p.key} | Drill ${d.nonce} | Expires UTC epoch ${d.expires} | No transaction or login.`;
  return `Absentee attendance only | ${account.network} | Account ${account.id} | Signer ${p.key} | Drill ${d.id} | Expires ${new Date(d.end).toISOString()} | No transaction or login.`;
}
async function choose(p) {
  const d = drill,
    m = message(p, d);
  if (account.network === "Sample")
    return verify(
      p,
      d,
      m,
      encode(
        await crypto.subtle.sign(
          "Ed25519",
          keyring.get(p.key),
          await digest(m),
        ),
      ),
    );
  selected = p;
  if (!standalone)
    $("link").value = location.origin + "/#join=" + d.links[p.key];
  put("copied", "");
  $("invite").hidden = false;
  $("msg").value = m;
  $("sig").value = "";
  put("feedback", "");
  put(
    "challengeTitle",
    standalone ? "Check in " + p.name : "Invite this signer",
  );
  const field = standalone ? $("msg") : $("link");
  field.focus();
  field.select();
}
async function verify(p, d, m, s, remote = false) {
  if (!d || d !== drill || expired(d) || m !== message(p, d))
    throw Error("Start a fresh challenge.");
  const k = await crypto.subtle.importKey(
    "raw",
    unpack(p.key),
    "Ed25519",
    false,
    ["verify"],
  );
  if (
    !/^[A-Za-z0-9+/]{86}==$/.test(s) ||
    !(await crypto.subtle.verify("Ed25519", k, decode(s), await digest(m)))
  )
    throw Error(
      "Not verified. Check the signer, message and Base64 signature.",
    );
  if (drill !== d || expired(d) || active.has(p.key)) return;
  if (d.owner && !remote) {
    await api("answer", { ticket: d.links[p.key], signature: s });
    if (d !== drill || expired(d) || active.has(p.key)) return;
  }
  d.proofs.push({ key: p.key, message: m, signature: s });
  active.add(p.key);
  if (selected === p) {
    $("invite").hidden = true;
    $("sig").value = "";
  }
  render();
}
$("verify").onclick = () =>
  verify(selected, drill, $("msg").value, $("sig").value.trim()).catch((e) =>
    put("feedback", e.message),
  );
$("begin").onclick = async () => {
  if (drill?.owner) {
    const current = drill;
    $("begin").disabled = true;
    put("begin", "Closing…");
    try {
      await api("close", { owner: current.owner });
    } catch (e) {
      if (e.status !== 410) {
        showError(e);
        put("begin", "End drill");
        $("begin").disabled = false;
        return;
      }
    }
    $("begin").disabled = false;
    if (drill === current) {
      remember(null);
      drill = null;
      reset();
      put("notice", "Drill closed. All invitations revoked.");
    }
    return;
  }
  $("begin").disabled = true;
  try {
    put("notice", "");
    put("begin", drill ? "Ending…" : "Starting…");
    await begin();
    if (drill) {
      $("roster").querySelector(".prove")?.focus({ preventScroll: true });
      $("members").scrollIntoView({ block: "center" });
    } else $("result").scrollIntoView({ block: "center" });
  } catch (e) {
    put("begin", "Start signed drill");
    showError(e);
    $("notice").scrollIntoView({ block: "center" });
  } finally {
    $("begin").disabled = false;
  }
};
function model() {
  const weight = Number($("modelWeight").value),
    r = measure(),
    max = Math.max(...account.people.map((p) => p.w)),
    gap = Math.max(account.pay, account.admin) - r.weight,
    needed = Math.max(
      0,
      gap + (active.size === account.people.length ? max : 0),
    ),
    valid = Number.isInteger(weight) && weight >= 1 && weight <= 255;
  $("modelTools").hidden = !backup;
  $("useModel").disabled = !needed;
  put(
    "useModel",
    needed
      ? "Use " +
          needed +
          (active.size === account.people.length
            ? " for largest loss"
            : " for this gap")
      : "No gap to cover",
  );
  $("applyModel").hidden =
    !backup ||
    !valid ||
    !!drill ||
    stale ||
    account.network !== "Testnet" ||
    account.id === info.account;
  put(
    "plan",
    !backup
      ? ""
      : !valid
        ? "Choose a whole weight from 1 to 255."
        : `Backup weight ${weight} would bring available weight to ${r.weight + weight}. ${gap <= weight ? "Both thresholds would be met." : `Still short by ${gap - weight}.`} ${weight >= account.admin ? "This key could manage signers alone. " : ""}${r.admin ? "" : "These keys cannot add it now."}`,
  );
}
$("modelWeight").oninput = model;
$("useModel").onclick = () => {
  const gap = Math.max(account.pay, account.admin) - measure().weight;
  $("modelWeight").value = Math.max(
    1,
    gap +
      (active.size === account.people.length
        ? Math.max(...account.people.map((p) => p.w))
        : 0),
  );
  model();
};
$("backup").onclick = () => {
  backup = !backup;
  render();
};
$("demo").onclick = sample;
$("reset").onclick = () => (drill?.owner ? $("begin").click() : reset());
$("open").onclick = () => {
  if (!$("lookup").hidden) return hideLookup();
  $("lookup").hidden = false;
  $("addr").focus();
};
function installSnapshot(data, id, network) {
  const {
    low_threshold: low,
    med_threshold: medium,
    high_threshold: high,
  } = data.thresholds;
  const valid = (w) => Number.isInteger(w) && w >= 0 && w <= 255;
  if (
    data.account_id !== id ||
    ![low, medium, high].every(valid) ||
    !Array.isArray(data.signers) ||
    data.signers.length > 21
  )
    throw Error("Invalid account snapshot.");
  const people = data.signers
    .map((s) => {
      if (!valid(s.weight) || s.type !== "ed25519_public_key")
        throw Error(
          "Unsupported signer. Only classic Ed25519 keys are supported.",
        );
      unpack(s.key);
      return { key: s.key, w: s.weight, name: short(s.key) };
    })
    .filter((p) => p.w);
  if (
    !people.length ||
    new Set(people.map((p) => p.key)).size !== people.length
  )
    throw Error("No usable signer set.");
  account = {
    network,
    id,
    people,
    low,
    medium,
    high,
    pay: Math.max(1, medium, low),
    admin: Math.max(1, high, low),
    at: new Date().toISOString(),
  };
  keyring.clear();
  $("lookup").hidden = true;
  reset();
}
$("load").onsubmit = async (e) => {
  e.preventDefault();
  const n = ++request,
    id = $("addr").value.trim(),
    network = $("net").value;
  put("notice", "");
  $("submit").disabled = true;
  try {
    unpack(id);
    const res = await fetch(
      "https://horizon" +
        (network === "Testnet" ? "-testnet" : "") +
        ".stellar.org/accounts/" +
        id,
      {
        signal: AbortSignal.timeout(12000),
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
      },
    );
    if (!res.ok)
      throw Error(
        res.status === 404
          ? "No account on that network. Check the address."
          : "Horizon unavailable. Try again.",
      );
    const data = await res.json();
    if (n !== request) return;
    installSnapshot(data, id, network);
  } catch (err) {
    if (n === request)
      put(
        "notice",
        (err instanceof TypeError || err.name === "TimeoutError"
          ? "Lookup unavailable. Check your connection and retry."
          : err.message) + " Current workspace unchanged.",
      );
  } finally {
    if (n === request) $("submit").disabled = false;
  }
};
$("save").onclick = () => {
  if (drill && expired(drill)) {
    tick();
    return;
  }
  const report = {
    at: new Date().toISOString(),
    account,
    mode: drill ? "signed" : "simulation",
    active: [...active],
    result: measure(),
    dependencies: $("critical").textContent,
    scenario: $("plan").textContent,
    proofs: drill?.proofs || [],
    expires: drill ? new Date(drill.end).toISOString() : null,
    scope:
      "Authorization snapshot only. Sample keys are controlled by one device. Unsigned report; independently verify signatures and account settings.",
  };
  const a = el("a", "");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
  );
  a.download = "Absentee-" + account.network + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};
for (const [id, title] of [
  ["setup", "Create the 2 / 3 threshold setup"],
  ["payment", "Two signatures: 1 test XLM self-payment approved"],
  [
    "rotation",
    "Two signatures: add signer rejected (op_bad_auth). Saved Horizon result in proof.json.",
  ],
  ["recovered", "Three signatures: add signer approved"],
]) {
  const p = el("p", ""),
    item = el(id === "rotation" ? "span" : "a", title);
  if (id !== "rotation") {
    item.href = "https://horizon-testnet.stellar.org/transactions/" + info[id];
    item.target = "_blank";
    item.rel = "noopener noreferrer";
  }
  p.append(item, el("br", ""), el("code", info[id]));
  $("proof").append(p);
}

async function api(action, body) {
  let r;
  try {
    r = await fetch("/api/" + action, {
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw Error("No response from the drill server. Retry when connected.");
  }
  const data = await r
    .json()
    .catch(() => ({ detail: "Service unavailable. Retry." }));
  if (!r.ok) {
    const e = Error(data.detail || "Request refused");
    e.status = r.status;
    throw e;
  }
  return data;
}
async function poll() {
  const d = drill;
  if (!d?.owner || d.syncing || expired(d)) return;
  d.syncing = true;
  try {
    const data = await api("status", { owner: d.owner });
    if (d !== drill) return;
    for (const row of data.proofs) {
      const p = account.people.find((i) => i.key === row.key);
      if (p && !active.has(p.key))
        await verify(p, d, row.message, row.signature, true);
    }
    if (d.failed && d === drill) {
      d.failed = false;
      put("notice", "");
    }
  } catch (e) {
    if (d !== drill) return;
    if (e.status === 410) {
      reset();
      showError(e);
      return;
    }
    d.failed = true;
    put("notice", "Sync paused. Showing last verified responses. Retrying…");
  } finally {
    d.syncing = false;
  }
}
setInterval(poll, 3000);
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("link").value);
    put("copied", "Invitation copied.");
  } catch {
    $("link").select();
    put("copied", "Copy the selected link manually.");
  }
};
$("testnet").onclick = () => {
  $("lookup").hidden = false;
  $("net").value = "Testnet";
  $("addr").value = info.account;
  $("load").requestSubmit();
};
async function wallet(key, network, m) {
  const sdk = window.freighterApi;
  if (!sdk || !(await sdk.isConnected()).isConnected)
    throw Error("Varial not detected. Use a SEP-53 signer below.");
  const access = await sdk.requestAccess();
  if (access.error || access.address !== key)
    throw Error("Connect the invited signer in Varial.");
  const pass =
    network === "Testnet"
      ? "Test SDF Network ; September 2015"
      : "Public Global Stellar Network ; September 2015";
  const n = await sdk.getNetwork();
  if (n.networkPassphrase !== pass)
    throw Error("Switch Varial to " + network + " and retry.");
  const signed = await sdk.signMessage(m, {
    address: key,
    networkPassphrase: pass,
  });
  if (signed.error || !signed.signedMessage || signed.signerAddress !== key)
    throw Error("No matching signature returned.");
  return typeof signed.signedMessage === "string"
    ? signed.signedMessage
    : encode(signed.signedMessage);
}
async function action(btn, err, fn) {
  if (btn.disabled) return;
  btn.disabled = true;
  put(err, "");
  let timer;
  try {
    await Promise.race([
      fn(),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(Error("Request timed out. Check status and retry.")),
          90000,
        );
      }),
    ]);
  } catch (e) {
    put(err, e.message || "Unable to sign.");
  } finally {
    clearTimeout(timer);
    btn.disabled = false;
  }
}
$("wallet").onclick = () =>
  action($("wallet"), "feedback", async () => {
    const p = selected,
      d = drill,
      m = message(p, d);
    await verify(p, d, m, await wallet(p.key, account.network, m));
  });
async function guest(ticket) {
  $("mainWrap").hidden = true;
  $("guest").hidden = false;
  const invite = await api("join", { ticket });
  const { message: m, network, key, account: id, expires } = invite;
  unpack(key);
  unpack(id);
  const nonce = m.split(" | ")[4];
  if (
    !/^Drill [0-9a-f]{32}$/.test(nonce) ||
    !["Testnet", "Mainnet"].includes(network) ||
    !Number.isSafeInteger(expires) ||
    m !==
      `Absentee attendance only | ${network} | Account ${id} | Signer ${key} | ${nonce} | Expires UTC epoch ${expires} | No transaction or login.`
  )
    throw Error("Invalid invitation.");
  function done() {
    put(
      "signed",
      "Verified. Your check-in is recorded. You can close this tab.",
    );
    $("signHere").hidden = true;
    put("signError", "");
  }
  if (invite.done) return done();
  put(
    "signed",
    network +
      " / " +
      short(key) +
      " / expires " +
      new Date(expires * 1000).toLocaleTimeString(),
  );
  $("challenge").value = m;
  $("signHere").hidden = false;
  async function reply(signature) {
    await api("answer", { ticket, signature });
    done();
  }
  $("returnProof").onclick = () =>
    action($("returnProof"), "signError", () => reply($("reply").value.trim()));
  $("connect").onclick = () =>
    action($("connect"), "signError", async () =>
      reply(await wallet(key, network, m)),
    );
}
function totalWeight() {
  return account.people.reduce((sum, p) => sum + p.w, 0);
}
function orbit() {
  const count = account.people.length,
    ratio = measure().weight / totalWeight();
  $("sun").style.filter =
    `brightness(${0.32 + 0.68 * ratio}) saturate(${0.17 + ratio * 0.83})`;
  $("skyView").classList.toggle("dense", count > 8);
  $("dial").style.fontSize = totalWeight() > 99 ? "clamp(19px,2.4vw,36px)" : "";
  const oldIndex = [...$("map").children].indexOf(document.activeElement);
  $("map").replaceChildren();
  account.people.forEach((p, i) => {
    const t = (i / count - 0.19) * Math.PI * 2;
    const node = el(
      "button",
      account.network === "Sample" ? p.name[0] : String(i + 1),
      "star" + (active.has(p.key) ? "" : " out"),
    );
    node.style.left = 50 + 39 * Math.cos(t) + "%";
    node.style.top = 50 + 39 * Math.sin(t) + "%";
    node.append(
      el(
        "span",
        p.name,
        account.network !== "Sample" && p.name.length > 6 ? "long" : "",
      ),
    );
    node.dataset.slot = i;
    const control = $("roster").children[i];
    control.dataset.slot = i;
    node.disabled = control.disabled;
    node.setAttribute(
      "aria-label",
      p.name + ", " + control.querySelector("b").textContent,
    );
    if (!drill) node.setAttribute("aria-pressed", String(active.has(p.key)));
    node.onclick = () => {
      control.click();
      if (!drill) $("map").children[i]?.focus({ preventScroll: true });
    };
    $("map").append(node);
  });
  if (oldIndex >= 0)
    $("map").children[oldIndex]?.focus({ preventScroll: true });
}
function highlight(btn) {
  for (const el of document.querySelectorAll("[data-slot]"))
    el.classList.toggle("lit", !!btn && el.dataset.slot === btn.dataset.slot);
}
document.addEventListener("focusin", (e) =>
  highlight(e.target.closest("[data-slot]")),
);
document.addEventListener("focusout", () => highlight(null));
document.addEventListener("pointerover", (e) =>
  highlight(e.target.closest("[data-slot]")),
);
function hideLookup() {
  request++;
  $("submit").disabled = false;
  $("lookup").hidden = true;
  put("notice", "");
  $("open").focus();
}
$("dismiss").onclick = hideLookup;
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("lookup").hidden) hideLookup();
});
$("help").onclick = () => {
  $("explain").open = true;
  $("explain").querySelector("summary").focus();
  $("explain").scrollIntoView();
};
const roomKey = "absentee.active.v1";
function remember(owner) {
  try {
    if (owner) sessionStorage.setItem(roomKey, owner);
    else sessionStorage.removeItem(roomKey);
  } catch {
    if (owner)
      put("notice", "Tab storage unavailable. Export before reloading.");
  }
}
async function restore() {
  let owner;
  try {
    owner = sessionStorage.getItem(roomKey);
  } catch {}
  if (!owner || standalone) return sample();
  $("mainWrap").inert = true;
  put("notice", "Restoring signed drill…");
  try {
    const room = await api("resume", { owner });
    if (
      room.owner !== owner ||
      !Number.isSafeInteger(room.expires) ||
      room.expires * 1000 <= Date.now()
    )
      throw Object.assign(Error("Expired"), { status: 410 });
    account = room.snapshot;
    active = new Set();
    keyring.clear();
    backup = false;
    selected = null;
    drill = {
      ...room,
      proofs: [],
      end: room.expires * 1000,
      until:
        performance.now() + Math.min(600000, room.expires * 1000 - Date.now()),
    };
    for (const row of room.proofs) {
      const p = account.people.find((i) => i.key === row.key);
      if (!p) throw Error("Unknown signer");
      await verify(p, drill, row.message, row.signature, true);
    }
    render();
    put("notice", "Drill restored. Verified check-ins are up to date.");
    setTimeout(() => {
      if ($("notice").textContent.startsWith("Drill restored"))
        put("notice", "");
    }, 3500);
  } catch (e) {
    if (e.status === 410) {
      remember(null);
      drill = null;
      sample();
      put("notice", "That drill has expired or was closed.");
    } else {
      document.querySelector(".stage").hidden = true;
      document.querySelector(".deck").hidden = true;
      put("notice", "Could not restore your drill. Reload this tab to retry.");
      $("notice").append(el("button", "Retry"));
      $("notice").lastChild.onclick = () => location.reload();
      $("notice").append(el("button", "Forget this tab"));
      $("notice").lastChild.onclick = () => {
        remember(null);
        location.reload();
      };
      document.querySelector("header").hidden = true;
    }
  } finally {
    $("mainWrap").inert = false;
  }
}
if (location.hash.startsWith("#join="))
  guest(location.hash.slice(6)).catch((e) => {
    put("signed", "Invitation unavailable");
    put("signError", e.message);
  });
else restore();
