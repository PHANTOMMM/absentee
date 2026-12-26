# Absentee

**Finance is away. You can still pay a vendor. Can you add a replacement signer?**

Absentee lets a Stellar treasury rehearse losing a signer before someone loses a key. Start with a simulation, then ask the people on your account to prove which keys they can still use.

[Try the sample](https://absentee-drab.vercel.app/) · [Run a signed drill](docs/drills.md) · [Check the Testnet evidence](docs/verification.md)

## Take Finance out of the room

Open **Sample** and switch **Finance** to **Absent**. You don't need a wallet. Meridian has three signers with one vote each. Operations and Treasury can still sign, so the screen reads **Payments only**.

![Meridian with Finance absent. The two remaining signers meet the payment threshold but fall one short of adding a signer.](shots/drill.png)

The payment needs two votes. Adding a signer needs all three. If Finance loses its key now, the other two can't vote in a replacement.

Choose **Model a backup signer** and set the weight to `1`. Both thresholds are now within reach in the projection. The backup would have to be in place *before* Finance went missing. The simulation changes nothing on the account.

## Who can sign today?

The ledger lists authorized keys. It can't tell you whether anyone can still use them.

Start a signed drill and send each signer a private invitation. Absentee counts the weight of keys that sign an attendance message within ten minutes. A missing reply means **unverified**, not lost. Export the report before the drill expires.

> Attendance never requires a transaction or a private key pasted into Absentee. Mainnet is read-only. Only the separate [Testnet editor](docs/drills.md#change-a-testnet-account) can submit account changes.

## Check the result

In a separate Stellar Testnet exercise, two signatures were enough to pay but not enough to add a signer. A third signature let the same proposal through. The [saved response](proof.json) captures the refusal. The ledger records the successful retry.

Run the local tests with Node.js 22 from the repository root:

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
