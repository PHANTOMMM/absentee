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
assert not Path("proof.json").exists(), "Move existing evidence before rerunning"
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
        low_threshold=1, med_threshold=2, high_threshold=3
    ),
    [a],
)
run("payment", start().append_payment_op(p, Asset.native(), "1"), [a, b])
run("rotation", add(start(), d), [a, b])
run("recovered", add(start(), d), [a, b, c])
Path("proof.json").write_text(json.dumps(results, indent=2))
