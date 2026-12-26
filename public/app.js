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
  put = (id, val, tone = "error") => {
    const node = $(id);
    if (id === "notice") {
      node.dataset.tone = tone;
      node.setAttribute("role", tone === "error" ? "alert" : "status");
    }
    return (node.textContent = val);
  };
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
let lastSim = null;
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
  $("welcome").style.setProperty("--progress", (tour + 1) / 3);
  put(
    "tourTitle",
    [
      "1 of 3   /   What if Finance is away?",
      "2 of 3   /   Check the permissions",
      "3 of 3   /   Model a recovery",
    ][tour],
  );
  put(
    "tourText",
    [
      "Try a practice run with this sample team. No wallet needed.",
      "With Finance absent, payments still work but adding a signer does not. Try a backup to compare.",
      "Adjust the backup weight under Permissions. To make real Testnet changes, load your own funded account and choose Manage signers.",
    ][tour],
  );
}
$("tourStart").onclick = () => {
  lastSim = null;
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
  lastSim = null;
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
function simulate(i, solo = false) {
  if (drill || stale) return;
  const p = account.people[i];
  lastSim = { before: new Set(active), i };
  if (tour > 0) tour = 0;
  if (solo) active = new Set(account.people.map((q) => q.key));
  if (active.has(p.key)) active.delete(p.key);
  else active.add(p.key);
  lastSim.message = solo
    ? `Only ${p.name} is absent.`
    : `${p.name} marked ${active.has(p.key) ? "present" : "absent"}.`;
  render();
  const target = $("roster").children[i];
  target.focus({ preventScroll: true });
  if (solo) $("result").scrollIntoView({ block: "start" });
}
$("undoSim").onclick = () => {
  if (drill || stale || !lastSim) return;
  const { before, i } = lastSim;
  active = before;
  lastSim = null;
  render();
  $("roster").children[i].focus();
};
function render() {
  if (drill || stale) lastSim = null;
  $("undoSim").hidden = !lastSim;
  put(
    "accountTitle",
    account.network === "Sample" ? "Meridian" : short(account.id),
  );
  $("roster").classList.toggle("many", account.people.length > 3);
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
          " • Snapshot " +
          new Date(account.at).toLocaleTimeString(),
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
      : (lastSim?.message ?? "Toggle a signer to simulate an absence."),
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
  put("label", drill ? "Signed check-ins" : "Access simulation");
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
              ? "Check in"
              : "Invite"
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
      simulate(i);
    };
    b.dataset.slot = i;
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
    if (lost.length)
      critical.push({
        i,
        name: p.name,
        lost: lost.join(" and "),
        remaining: without.weight,
      });
  }
  const list = $("critical");
  list.replaceChildren(
    el(
      "p",
      critical.length
        ? "If only this signer is absent, the following actions are blocked."
        : "No single absence blocks an action the full team can take.",
    ),
  );
  for (const item of critical) {
    const row = el(drill || stale ? "div" : "button", "", "impact");
    const label = el("span", "");
    label.append(
      el("strong", item.name),
      el("small", `Blocks ${item.lost} · Weight left: ${item.remaining}`),
    );
    row.append(label);
    if (!drill && !stale) {
      row.append(el("span", "Test absence →"));
      row.onclick = () => simulate(item.i, true);
    }
    list.append(row);
  }
  put("weight", (drill ? "Verified" : "Available") + " signing weight");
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
    div.classList.toggle("miss", !r[op]);
    $("outcomes").append(div);
  }
  drawFlow();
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
        : "Enough weight to pay and add a signer.",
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
      put("notice", "Drill closed. All invitations revoked.", "success");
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
function addressHint(validate = false) {
  const field = $("addr"),
    value = field.value.trim();
  let error = "";
  if (validate || value.length >= 56) {
    try {
      unpack(value);
    } catch (e) {
      error = e.message;
    }
  }
  field.setAttribute("aria-invalid", String(!!error));
  put(
    "addrHelp",
    error ||
      (value.length === 56
        ? "Valid address format"
        : `Starts with G · ${value.length} / 56 characters`),
  );
  return error;
}
$("addr").oninput = () => {
  addressHint();
  if ($("notice").dataset.address) {
    put("notice", "");
    delete $("notice").dataset.address;
  }
};
$("addr").onfocus = () => addressHint();
$("load").onsubmit = async (e) => {
  e.preventDefault();
  const n = ++request,
    id = $("addr").value.trim(),
    network = $("net").value;
  put("notice", "");
  $("submit").disabled = true;
  try {
    if (addressHint(true)) {
      $("addr").focus();
      addressHint(true);
      $("notice").dataset.address = "true";
      put("notice", "Account not loaded. Check the highlighted field.");
      return;
    }
    delete $("notice").dataset.address;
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
    dependencies: [...$("critical").querySelectorAll("p,strong,small")]
      .map((n) => n.textContent)
      .join(" / "),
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
// Layout the connections from the actual control positions, including wrapped labels.
const chart = document.querySelector(".chart");
function drawFlow() {
  const svg = $("flow"),
    box = svg.getBoundingClientRect();
  if (!box.width || !account) return;
  const vertical = matchMedia("(max-width:760px)").matches;

  const rect = (n) => {
    const r = n.getBoundingClientRect();
    return vertical
      ? [r.top - box.top, r.left - box.left, r.height, r.width]
      : [r.left - box.left, r.top - box.top, r.width, r.height];
  };
  const [x, y, w, height] = rect(document.querySelector(".hub"));
  const xy = (u, v) => (vertical ? `${v} ${u}` : `${u} ${v}`);
  function make(type, attrs, parent = svg) {
    const n = document.createElementNS("http://www.w3.org/2000/svg", type);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    parent.append(n);
    return n;
  }
  svg.replaceChildren();
  let defs = make("defs", {});
  function ribbon(left, i, n, u, v, to, target, size, col, on) {
    const path = (a, b) =>
      `M${xy(u, v + a)} C${xy(u + (to - u) * 0.48, v + a)} ${xy(u + (to - u) * 0.52, target + b)} ${xy(to, target + b)}`;
    const g = make("g", left ? { "data-slot": i } : {});
    if (!on) {
      make(
        "path",
        {
          d: path(0, 0),
          fill: "none",
          stroke: "#797989",
          "stroke-dasharray": "4 5",
          "stroke-width": 1.6,
        },
        g,
      );
      return;
    }
    const grad = make(
      "linearGradient",
      {
        id: "ink" + left + i,
        gradientUnits: "userSpaceOnUse",
        x1: vertical ? 0 : u,
        y1: vertical ? u : 0,
        x2: vertical ? 0 : to,
        y2: vertical ? to : 0,
      },
      defs,
    );
    (left ? [col, "#7455ed"] : ["#7455ed", col]).forEach((color, j) =>
      make("stop", { offset: j * 100 + "%", "stop-color": color }, grad),
    );
    const lines = Math.ceil(size / 2.2);
    for (let j = 0; j <= lines; j++) {
      const a = (j / lines - 0.5) * size,
        b = a * 0.82;
      make(
        "path",
        {
          d: left ? path(a, b) : path(b, a),
          fill: "none",
          stroke: `url(#${grad.id}) ${col}`,
          "stroke-width": j === 0 || j === lines ? 1.4 : 1,
          opacity: 0.55 + (0.44 * j) / lines,
        },
        g,
      );
    }
  }
  const colors = ["#5252eb", "#9f60ea", "#1487b5", "#d44893", "#3e65a8"];
  for (const left of [true, false]) {
    const list = [...(left ? $("roster") : $("outcomes")).children],
      n = list.length;
    const weights = left ? account.people.map((p) => p.w) : [1, 1],
      sum = weights.reduce((v, k) => v + k, 0);
    const spread = height * 0.84;
    let cursor = y + (height - spread) / 2;
    list.forEach((elem, i) => {
      const [sx, sy, sw, sh] = rect(elem),
        band = spread * (0.32 / n + (0.68 * weights[i]) / sum),
        mid = cursor + band / 2;
      cursor += band;
      const color = left ? colors[i % colors.length] : "#7752df";
      elem.style.setProperty("--tone", color);
      const size = Math.max(
        2,
        Math.min(sh * 0.65, band * 0.96, vertical ? 34 : 48),
      );
      if (left)
        ribbon(
          true,
          i,
          n,
          sx + sw,
          sy + sh / 2,
          x,
          mid,
          size,
          color,
          !elem.classList.contains("out"),
        );
      else
        ribbon(
          false,
          i,
          n,
          x + w,
          mid,
          sx,
          sy + sh / 2,
          size,
          "#335acf",
          !elem.querySelector(".bad"),
        );
    });
  }
}
new ResizeObserver(drawFlow).observe(chart);
window.addEventListener("resize", drawFlow);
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
  put("notice", "Restoring signed drill…", "info");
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
    put("notice", "Drill restored. Verified check-ins are up to date.", "success");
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

function installAppearance() {
  const root = document.documentElement,
    theme = $("theme"),
    nav = document.querySelector("nav"),
    lens = nav.querySelector(".lens");
  function paint(dark) {
    root.toggleAttribute("data-night", dark);
    theme.setAttribute("aria-pressed", String(dark));
    theme.title = dark ? "Day mode" : "Night mode";
  }
  try {
    paint(localStorage.getItem("abs-night") === "yes");
  } catch {}
  theme.onclick = () => {
    const night = !root.hasAttribute("data-night"),
      r = theme.getBoundingClientRect(),
      x = r.left + r.width / 2,
      y = r.top + r.height / 2;
    try {
      localStorage.setItem("abs-night", night ? "yes" : "no");
    } catch {}
    if (
      !document.startViewTransition ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return paint(night);
    const t = document.startViewTransition(() => paint(night));
    t.ready
      .then(() =>
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${Math.hypot(innerWidth, innerHeight)}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 395,
            easing: "ease-out",
            pseudoElement: "::view-transition-new(root)",
          },
        ),
      )
      .catch(() => {});
  };
  let start = null,
    drag = false;
  function position(btn = nav.querySelector(".current")) {
    lens.style.opacity = btn ? "1" : "0";
    if (btn) {
      lens.style.width = btn.offsetWidth + "px";
      lens.style.transform = `translateX(${btn.offsetLeft}px)`;
    }
  }
  const refresh = () => {
    if (!drag) position();
    for (const b of nav.querySelectorAll("button"))
      b.setAttribute("aria-pressed", String(b.classList.contains("current")));
  };
  new ResizeObserver(refresh).observe(nav);
  new MutationObserver(refresh).observe(nav, {
    subtree: true,
    attributes: true,
    attributeFilter: ["class"],
  });
  refresh();
  const target = (x) =>
    x < $("testnet").getBoundingClientRect().left ? $("demo") : $("testnet");
  nav.onpointerdown = (e) => {
    if (
      e.isPrimary &&
      e.button === 0 &&
      !drill &&
      !$("submit").disabled &&
      e.target.closest("button.current")
    )
      start = e.clientX;
  };
  nav.onpointermove = (e) => {
    if (
      !e.isPrimary ||
      start === null ||
      (!drag && Math.abs(start - e.clientX) < 7)
    )
      return;
    drag = true;
    nav.setPointerCapture(e.pointerId);
    position(target(e.clientX));
  };
  nav.onpointerleave = () => {
    if (!drag) start = null;
  };
  nav.onpointercancel = () => {
    start = null;
    drag = false;
    refresh();
  };
  nav.onpointerup = (e) => {
    if (!e.isPrimary) return;
    const go =
      drag && nav.contains(document.elementFromPoint(e.clientX, e.clientY));
    nav.onpointercancel();
    const b = target(e.clientX);
    if (
      go &&
      !drill &&
      !$("submit").disabled &&
      !b.classList.contains("current")
    )
      b.click();
  };
}
installAppearance();
if (location.hash.startsWith("#join="))
  window.workspaceReady = guest(location.hash.slice(6)).catch((e) => {
    put("signed", "Invitation unavailable");
    put("signError", e.message);
  });
else window.workspaceReady = restore();
