# Absentee

[Open the live rehearsal](https://absentee-drab.vercel.app/)

Can your treasury still pay its vendors but no longer replace a signer? Absentee lets a Stellar account administrator rehearse that failure before an emergency. A public account shows who *could* sign. A timed attendance message checks which keys actually respond. The website never asks for a seed phrase, submits a transaction or changes your account.

![Completed three-signer Testnet rehearsal](shots/drill.png)

## Judge walkthrough

1. In the sample, toggle Finance. Payments remain possible but adding a signer does not. Model a backup. Only the projection changes. Sample signatures use temporary keys on one device.
2. Choose Testnet to inspect a real account. Toggle two of the four signers off. The preset's temporary keys were discarded, so it is for simulation only.
3. For live attendance, load a Testnet account whose signer keys you control. Start a signed drill. Select each signer and send that private link to the corresponding participant. Keep the organizer tab. Each invitee should check the network, account, signer and expiry before signing the exact attendance message. Use a compatible wallet or paste a padded Base64 SEP-53 signature. Never approve a transaction for attendance.
4. Watch the organizer update automatically. Refresh that same tab to restore the drill. Export the report before ten minutes elapse, then end the drill and reopen an invitation to confirm revocation.

## Reproduce the live workflow without a wallet

Use Python 3.12 and uv, from this directory:

```sh
uv venv --python 3.12
uv pip install stellar-sdk==17.0.2 requests playwright==1.64.0
.venv/bin/python -m playwright install chromium
.venv/bin/python acceptance.py
.venv/bin/python check.py
```

`acceptance.py` creates a disposable Friendbot-funded account, configures it on **Testnet only**, and runs against the public service. One organizer and three isolated browser contexts use real signatures. One context simulates wallet extension messages, not an installed wallet. Expected verified weight: 2/4 neither, 3/4 payments only, 4/4 both. The test checks a wrong signer, report signatures, reload and revocation. These are isolated sessions on one machine, not a physical device test. The browser test requires working Friendbot, Horizon and public site access.

`check.py` reads `proof.json` from a separate exercise. It verifies successful setup, payment and recovery against Horizon and decodes the saved two-signature refusal locally. The failed and successful signer additions have the same transaction body hash. The ledger lookup shows the successful retry with three signatures, not a second failed ledger entry. Testnet resets can remove historical records. To regenerate the evidence in a disposable copy, run `exercise.py` (writes proof.json, Testnet only).

## Service

Node 22, `npm ci --ignore-scripts` then `npm test` for local scope, expiry, encryption and signature checks. Deploy the repository root as a Vercel project using the supplied routing and public directory. Attach private Blob storage and set ABSENTEE_ROOM_KEY as a sensitive server-only random 32-byte value encoded in hex. Never commit deployment credentials. The frontend alone cannot serve invitations. `public/wallet.js` is the unmodified browser build from @stellar/varial-sdk 7.0.0. See Wallet-NOTICE.md and the font notices.

The API reads Horizon independently. It encrypts room state with AES-256-GCM and uses conditional updates for concurrent replies. Expiry is enforced on access at ten minutes. Ending a drill requests deletion immediately. Otherwise storage has a one-day lifecycle from the last write, not a ten-minute physical deletion guarantee. Treat invitations, organizer session storage and exports as private. Reports include public identifiers and signatures, not a signed attestation of the whole report. Closing the tab may lose organizer access.

## Limits

Classic Ed25519 signers, same transaction and operation source. Payment needs low and medium thresholds; adding a signer needs low and high. This is a snapshot, not a guarantee of transaction success, balances, reserves, future access or human identity. Anyone can start a drill for a public account. No response means unverified, not lost. Rate limits are instance-local. This is a hackathon release, not an independently audited custody or recovery service.
