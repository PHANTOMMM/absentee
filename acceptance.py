"""Disposable keys only. Never accepts an address, secret or network parameter."""

import json
import time
from pathlib import Path

import requests
from stellar_sdk import Asset, Keypair, Network, Server, Signer, TransactionBuilder
from stellar_sdk.exceptions import BadRequestError

server = Server("https://horizon-testnet.stellar.org")
a, b, c, d = [Keypair.random() for _ in range(4)]
p = a.public_key
results = {"account": p}

r = requests.get("https://friendbot.stellar.org/", params={"addr": p}, timeout=35)
print("Friendbot", r.status_code, flush=True)
r.raise_for_status()


def start():
    return TransactionBuilder(
        server.load_account(p), Network.TESTNET_NETWORK_PASSPHRASE, 1000
    )


def run(label, builder, keys):
    tx = builder.set_timeout(150).build()
    for k in keys:
        tx.sign(k)
    try:
        server.submit_transaction(tx)
    except BadRequestError as err:
        codes = err.extras.get("result_codes", {})
        print(codes)
        if label != "rotation" or codes.get("operations") != ["op_bad_auth"]:
            raise SystemExit("Unexpected network rejection")
        results[label] = tx.hash_hex()
        results["refusal"] = {
            "envelope": tx.to_xdr(),
            "result": err.extras["result_xdr"],
            "codes": codes,
        }
        return
    h = tx.hash_hex()
    for _ in range(8):
        r = requests.get(
            server.horizon_url.rstrip("/") + "/transactions/" + h, timeout=12
        )
        if r.ok:
            break
        time.sleep(2)
    r.raise_for_status()
    assert r.json()["successful"] == (label != "rotation")
    results[label] = h
    print(label, h, flush=True)


def add(tb, k):
    return tb.append_set_options_op(signer=Signer.ed25519_public_key(k.public_key, 1))


run(
    "setup",
    add(add(start(), b), c).append_set_options_op(
        master_weight=2, low_threshold=1, med_threshold=3, high_threshold=4
    ),
    [a],
)

from playwright.sync_api import sync_playwright
import base64

url = "https://absentee-drab.vercel.app/?v=drill"
keys = {i.public_key: i for i in [a, b, c]}
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--no-sandbox"])
    page = browser.new_page()
    page.set_default_timeout(16000)
    errors = []
    writes = []
    page.on("pageerror", lambda e: errors.append(type(e).__name__))
    page.on("request", lambda r: writes.append(r.method) if r.method != "GET" else None)
    assert page.goto(url).status == 200
    click = page.click
    txt = page.inner_text
    wait = page.wait_for_selector

    def export():
        with page.expect_download() as ev:
            click("#save")
        return json.loads(ev.value.path().read_text())

    click("#open")
    page.fill("#addr", p)
    click("#submit")
    wait("#lookup", state="hidden")
    print("loaded", txt("#dial"))
    assert txt("#dial") == "4 / 4"
    rows = export()["account"]["people"]
    order = sorted(range(3), key=lambda i: -rows[i]["w"])
    assert [rows[i]["w"] for i in order] == [2, 1, 1]

    def pick(i):
        page.locator(".person").nth(order[i]).click()

    pick(0)
    assert page.locator("#outcomes .bad").count() == 2
    click("#reset")
    pick(2)
    assert txt("#result") == "Payments only"
    click("#backup")
    assert "Both" in txt("#plan") and txt("#result") == "Payments only"
    print("weighted simulation, backup and dependencies", len(export()["dependencies"]))
    click("#begin")
    wait(".prove")
    links = []
    guests = []
    for i in range(3):
        pick(i)
        link = page.input_value("#link")
        assert link.startswith("https://absentee-drab.vercel.app/#join=")
        links.append(link)
        guest = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True)
        guest.set_default_timeout(12000)
        guest.goto(link)
        guest.wait_for_selector("#signHere")
        guests.append(guest)
    assert len(set(links)) == 3
    for i, guest in enumerate(guests):
        msg = guest.input_value("#challenge")
        k = keys[rows[order[i]]["key"]]
        pub = k.public_key
        assert pub in msg
        s = base64.b64encode(k.sign_message(msg)).decode()
        if i == 0:
            guest.click("#connect")
            guest.wait_for_selector('#signError:has-text("not detected")')
            guest.fill("#reply", base64.b64encode(c.sign_message(msg)).decode())
            guest.click("#returnProof")
            guest.wait_for_selector('#signError:has-text("Signature")')
            print("absent wallet fallback and wrong signer rejection")
        if i == 1:
            guest.evaluate(
                """([key,sig,challenge])=>{window.calls=[];window.addEventListener('message',({data:d})=>{
             if(d.source!=='FREIGHTER_EXTERNAL_MSG_REQUEST')return;
             window.calls.push(d.type);
             window.postMessage({source:'FREIGHTER_EXTERNAL_MSG_RESPONSE',messagedId:d.messageId,isConnected:true,isAllowed:true,publicKey:key,signerAddress:key,signedBlob:d.blob===challenge?sig:null,networkDetails:{network:'TESTNET',networkPassphrase:'Test SDF Network ; September 2015'}},location.origin)
            })}""",
                [pub, s, msg],
            )
            guest.click("#connect")
        else:
            guest.fill("#reply", s)
            guest.click("#returnProof")
        try:
            guest.wait_for_selector('#signed:has-text("Verified")')
        except Exception:
            print("guest", guest.inner_text("#signError")[:80])
            raise
        wait('#team:has-text("%s of 3 verified")' % (i + 1))
        print(txt("#team"), txt("#dial"), txt("#result"))
        assert page.locator("#outcomes .bad").count() == 2 - i
        page.reload()
        wait('#team:has-text("%s of 3 verified")' % (i + 1))
        report = export()
        assert len(report["proofs"]) == i + 1 and all(
            link.split("=")[1] not in json.dumps(report) for link in links
        )
        for row in report["proofs"]:
            Keypair.from_public_key(row["key"]).verify_message(
                row["message"], base64.b64decode(row["signature"])
            )
        print("restored and report verified", i + 1)
    page.screenshot(path="checked.png")
    click("#begin")
    wait('#notice:has-text("revoked")')
    assert page.evaluate('sessionStorage.getItem("absentee.active.v1")===null')
    for guest in guests:
        guest.reload()
        guest.wait_for_selector('#signError:has-text("closed")')
    print("all links revoked", errors)
    browser.close()
