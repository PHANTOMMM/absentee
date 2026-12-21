import json
import urllib.request
from pathlib import Path

f = Path("proof.json")
assert f.exists(), "No testnet exercise yet"
r = json.loads(f.read_text())
for name, expected in [
    ("setup", True),
    ("payment", True),
    ("rotation", False),
    ("recovered", True),
]:
    if not expected:
        from stellar_sdk import Network, TransactionEnvelope, xdr

        tx = TransactionEnvelope.from_xdr(
            r["refusal"]["envelope"], Network.TESTNET_NETWORK_PASSPHRASE
        )
        assert (
            tx.hash_hex() == r[name]
            and tx.transaction.source.account_id == r["account"]
            and len(tx.signatures) == 2
        )
        result = xdr.TransactionResult.from_xdr(r["refusal"]["result"])
        assert result.result.results[0].code == xdr.OperationResultCode.opBAD_AUTH
        print(name, "operation rejected (saved Horizon result, not ledger lookup)")
        continue
    t = json.load(
        urllib.request.urlopen(
            "https://horizon-testnet.stellar.org/transactions/" + r[name], timeout=18
        )
    )
    assert t["source_account"] == r["account"] and t["successful"] == expected
    print(name, t["successful"])
