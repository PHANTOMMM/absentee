# Absentee

**Finance is away. You can still pay a vendor. Can you add a replacement signer?**

Absentee lets a Stellar treasury rehearse losing a signer before someone loses a key. Start with a simulation, then ask the people on your account to prove which keys they can still use.

[Try the sample](https://absentee-drab.vercel.app/) · [Run a signed drill](docs/drills.md) · [Check the Testnet evidence](docs/verification.md)

## Try it in one minute

No wallet, account or funds needed. In **Sample**, Meridian has three signers, each with weight `1`. Payments require `2`. Adding a signer requires `3`.

| Action | What to look for |
| :--- | :--- |
| Open the sample with everyone present. | **Both thresholds met** (3/3). |
| Click **Finance** to mark it absent. | **Payments only** (2/3). Operations and Treasury can pay a vendor but cannot add a replacement. |
| Choose **Model a backup signer** and set its weight to `1`. | The projection says **Both thresholds would be met**. The current result stays **Payments only**. |
| Choose **Reset**. | Everyone is present again. No transaction was sent. |

![Meridian with Finance absent. The two remaining signers meet the payment threshold but fall one short of adding a signer.](shots/drill.png)

**Why the timing matters:** the backup must already be authorized when Finance goes missing. The two remaining signers cannot add it on their own.

## Who can sign today?

The ledger lists authorized keys. It can't tell you whether anyone can still use them.

Start a signed drill and send each signer a private invitation. Absentee counts the weight of keys that sign an attendance message within ten minutes. A missing reply means **unverified**, not lost. Export the report before the drill expires.

> Attendance never requires a transaction or a private key pasted into Absentee. Mainnet is read-only. Only the separate [Testnet editor](docs/drills.md#change-a-testnet-account) can submit account changes.

## Check the result

In a separate Stellar Testnet exercise, two signatures were enough to pay but not enough to add a signer. A third signature let the same proposal through. The [saved response](proof.json) captures the refusal. The ledger records the successful retry.

Inspect the successful transactions directly in Stellar Horizon: [setup](https://horizon-testnet.stellar.org/transactions/a35b8f1f70db0dd4523b563b7ebf5f39aa7862e4d964030468cef7abb8f15951) · [payment with two signatures](https://horizon-testnet.stellar.org/transactions/31590e62b09b9b72b1bee452e01698927383c121ab63f2456888989a02572521) · [signer addition with three signatures](https://horizon-testnet.stellar.org/transactions/651d7f08b89916935e98beaef5256fd147db8c8f5a5f2c78d87a63bf79f16f3c). Check `successful` and `signatures` in each response. The [verification guide](docs/verification.md) explains how to check the rejected attempt locally if you want to compare the two envelopes.

## Run the sample locally

If the hosted page is unavailable, clone this repository and serve the frontend with Python 3:

```sh
git clone https://github.com/PHANTOMMM/absentee.git
cd absentee
python3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

Open [the local sample](http://127.0.0.1:8000/) and follow the walkthrough above. This static server supports the sample, not remote invitations. Use the hosted app for shared drills.

## Run the tests

From the repository root with Node.js 22:

```sh
npm ci --ignore-scripts
npm test
```

To check the ledger records yourself, follow the [verification guide](docs/verification.md). It also covers browser tests and hosting.

## Read the code

| Question | Start here |
| :--- | :--- |
| What changes when a signer drops out? | [Simulation and drill UI](public/app.js) |
| What exactly does a signer sign? | [Attendance message and verification](logic.cjs) |
| How do replies reach the organizer? | [Drill API](api/drills.js) |
| Who can approve a Testnet change? | [Policy checks](public/policy.js) and [editor](public/editor.js) |

Absentee is a hackathon prototype for classic Ed25519 signers. It hasn't had an independent audit. A passing drill doesn't guarantee a transaction will succeed or that you can recover an account.

## License

Absentee is licensed under the [MIT License](LICENSE). Bundled third-party libraries and fonts retain their own licenses and notices.