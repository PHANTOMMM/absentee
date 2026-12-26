[Absentee](../README.md) / Verification

# Check the Testnet evidence

Run commands from the repository root. Start with Python 3.12 and uv. This first check reads existing records and submits nothing.

```sh
uv venv --python 3.12
uv pip install stellar-sdk==17.0.2 requests playwright==1.64.0
.venv/bin/python check.py
```

[check.py](../check.py) looks up setup, payment and recovery on Stellar Testnet through Horizon. It decodes the rejected envelope and result from [proof.json](../proof.json) locally. Look for two signatures and `opBAD_AUTH` on the rejected operation. The successful retry has the same transaction body hash and a third signature. You won't find a second ledger entry for the refusal.

Testnet resets can erase historical records. To generate new evidence, run `.venv/bin/python exercise.py` in a disposable copy. It submits Testnet transactions and overwrites `proof.json`.

## Reproduce a live drill

These checks use disposable accounts on **Testnet**. They need Friendbot, Horizon and access to the hosted service. Install the Node dependencies as described in the [README](../README.md#check-the-result) first.

```sh
.venv/bin/python -m playwright install chromium
.venv/bin/python acceptance.py
```

[acceptance.py](../acceptance.py) funds a disposable account and runs one organizer and three isolated signer sessions on one machine. Watch the verified weight change:

| Weight | Send payments | Add a signer |
| :--- | :--- | :--- |
| 2/4 | No | No |
| 3/4 | Yes | No |
| 4/4 | Yes | Yes |

The test checks a wrong signer, report signatures, reload and revocation. One session simulates wallet extension messages. The signatures are real, but this doesn't test an installed wallet or separate physical devices.

## Exercise the editor

`node policy-live.cjs` submits disposable Testnet changes for signer addition, backup, weight, thresholds and removal. `.venv/bin/python policy_ui.py` uses local assets, a simulated wallet and live Testnet to test offline recovery and a lost acknowledgement. Neither test changes Mainnet.

For local checks without a live account, `npm test` covers attendance scope, expiry, encryption, signatures and policy checks. See [attendance tests](../test.cjs) and [policy tests](../policy.test.cjs).

## Host your own drills

Deploy the repository root to Vercel with Node.js 22, the supplied [routes](../vercel.json) and `public/` directory. Attach private Blob storage. Set `ABSENTEE_ROOM_KEY` as a sensitive server-only variable containing 32 random bytes encoded in hex. Never commit credentials. Static hosting alone cannot serve invitations.

The [API](../api/drills.js) reads Horizon independently. It encrypts room state with AES-256-GCM and uses conditional writes for concurrent replies. Rate limits apply per instance.

The service rejects access after ten minutes. Ending a drill requests immediate deletion. Otherwise the storage lifecycle is one day from the last write. Expiry doesn't guarantee physical deletion at ten minutes.

## Bundled software

`public/stellar.js` comes from the locked `@stellar/stellar-base` distribution ([license](../Stellar-Base-LICENSE.txt)). `public/wallet.js` is the unmodified browser build of `@stellar/varial-sdk` 7.0.0 ([notice](../Wallet-NOTICE.md)). See the [Plus Jakarta Sans license](../Jakarta-OFL.txt) for the bundled font.
