from playwright.sync_api import sync_playwright
from pathlib import Path
from stellar_sdk import Keypair, TransactionEnvelope, Network
import requests

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)[:110]))

    def serve(route):
        path = route.request.url.split("/")[-1] or "index.html"
        route.fulfill(path=Path("public", path))

    page.route("https://local.test/**", serve)
    page.goto("https://local.test/")
    assert page.locator("#manage").count() == 1
    assert page.is_visible("#welcome")
    page.click("#tourStart")
    page.click("#tourModel")
    page.fill("#modelWeight", "3")
    assert "weight 3" in page.inner_text("#plan")
    page.click("#tourDone")
    page.reload()
    assert not page.is_visible("#welcome")
    page.click("#manage")
    page.fill("#addr", "KEEP")
    page.click("#manage")
    assert page.input_value("#addr") == "KEEP"
    page.click("#open")
    a, b = Keypair.random(), Keypair.random()
    A = a.public_key
    requests.get(
        "https://friendbot.stellar.org/", params={"addr": A}, timeout=50
    ).raise_for_status()
    click = page.click
    wait = page.wait_for_selector
    fill = page.fill
    click("#open")
    fill("#addr", A)
    click("#submit")
    wait("#lookup", state="hidden")
    click("#backup")
    fill("#modelWeight", "3")
    click("#applyModel")
    wait("#fields:not([disabled])")
    assert page.input_value("#newWeight") == "3"
    page.context.set_offline(True)
    click("#adopt")
    fill("#newKey", b.public_key)
    fill("#mediumP", "2")
    fill("#highP", "2")
    click("#reviewP")
    wait("#fields:not([disabled])")
    assert page.input_value("#newKey") == b.public_key
    page.context.set_offline(False)
    click("#reviewP")
    wait("#proposal:visible")
    assert page.is_disabled("#broadcast")
    for w in [320, 844, 390]:
        page.set_viewport_size({"width": w, "height": 710})
        assert page.evaluate("editor.scrollWidth<=editor.clientWidth+1")
    click("#signP")
    wait('#stateP:has-text("wallet")')
    assert page.is_disabled("#broadcast")
    envelope = page.input_value("#xdrP")
    tx = TransactionEnvelope.from_xdr(envelope, Network.TESTNET_NETWORK_PASSPHRASE)
    assert tx.transaction.source.account_id == A
    tx.sign(a)
    page.evaluate(
        """([key,xdr,signed])=>window.addEventListener('message',({data:d})=>{if(d.source!=='FREIGHTER_EXTERNAL_MSG_REQUEST')return;window.postMessage({source:'FREIGHTER_EXTERNAL_MSG_RESPONSE',messagedId:d.messageId,isConnected:true,isAllowed:true,publicKey:key,signerAddress:key,signedTransaction:JSON.stringify(d).includes(xdr)?signed:null,networkDetails:{network:'TESTNET',networkPassphrase:'Test SDF Network ; September 2015'}},location.origin)})""",
        [A, envelope, tx.to_xdr()],
    )
    click("#signP")
    wait('#votes:has-text("1 / 1")')
    assert page.is_disabled("#broadcast")
    assert page.input_value("#xdrP") == envelope, "Shared proposal must remain unsigned"
    click("#proposal summary")
    fill("#signedP", envelope)
    click("#importP")
    wait('#stateP:has-text("unsigned")')
    fill("#signedP", tx.to_xdr())
    click("#importP")
    wait('#stateP:has-text("already counted")')
    click("#proposal summary")
    click("#authorizeP")
    posts = []

    def lose(route):
        posts.append(1)
        response = route.fetch()
        assert response.ok
        route.abort()

    page.route("https://horizon-testnet.stellar.org/transactions", lose)
    click("#broadcast")
    wait("#checkP:visible", timeout=45000)
    assert page.is_disabled("#broadcast")
    page.route(
        "https://horizon-testnet.stellar.org/accounts/" + A,
        lambda route: route.abort(),
        times=1,
    )
    click("#checkP")
    wait('#stateP:has-text("stale")')
    assert page.is_disabled("#broadcast")
    click("#dismissP")
    wait("#refreshAccount")
    assert page.is_disabled("#manage")
    click("#refreshAccount")
    wait("#staleBar", state="hidden")
    wait('#team:has-text("2 of 2")')
    click("#manage")
    wait("#fields:not([disabled])")
    click("#replaceMode")
    fill("#newKey", Keypair.random().public_key)
    click("#reviewP")
    wait("#proposal:visible")
    assert "Replace" in page.inner_text("#diffP")
    assert page.is_disabled("#broadcast")

    assert len(posts) == 1

    assert not errors, errors
    print(
        "Wallet bridge, Testnet submission, receipt, responsive review OK",
        tx.hash_hex(),
    )
    browser.close()
