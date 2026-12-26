[Absentee](../README.md) / Field guide

# Run a signed drill

Use **Sample** to practice on one device with temporary keys. The **Testnet preset** lets you simulate losing two of four signers, but nobody kept the preset keys. For a live drill, load an account whose signers can participate.

## Organizer

1. Choose **Load account**, check the network and public account ID, then select **Start signed drill**. Keep the organizer tab open.
2. Select each signer and send their invitation privately. Each link belongs to one signer.
3. Watch verified weight update as replies arrive. If you need to reload, refresh the same tab. Closing it can lose organizer access.
4. **Export report** before the ten minutes are up. End the drill and reopen an invitation to check that it no longer works.

## Signer

Anyone can start a drill for a public account. Confirm the request with the organizer. Check the network, account, signer, drill and expiry in the message. Sign only the exact attendance message in a compatible wallet, or paste its padded Base64 SEP-53 signature. Never paste a secret key. If the wallet asks you to approve a transaction for attendance, stop.

## Read the report

Each reply proves a key signed that message. It doesn't establish who held the key or whether that person will be available later. Reports contain public identifiers and signatures. The signatures cover individual messages, not the report as a whole. Keep reports, invitations and organizer session data private.

Absentee models classic Ed25519 signers with the same account as transaction and operation source. Available weight must meet both the low and medium thresholds for a payment, or both the low and high thresholds to add a signer. The drill doesn't check whether you have enough funds or reserves to complete the operation.

## Change a Testnet account

**This is a separate transaction, not part of attendance.** Mainnet is read-only. Use your own funded Testnet account, not the preset.

1. Under **Permissions**, model a backup weight from 1 to 255. The suggestion assumes the largest signer disappears and thresholds stay fixed. It cannot tell whether the backup is independent or who controls it.
2. Open **Manage signers · Testnet**. Carry over the modeled weight or edit one external signer (zero removes it). You can also change the master weight without disabling it, or set ordered low, medium and high thresholds. **Replace signer** adds the new signer before removing the old one in one transaction. It requires a spare slot.
3. Confirm each key with its owner. Review the Set Options operations, reserves, fee, hash, warnings and ten-minute expiry. Save the hash. Changes can be irreversible.
4. Sign in a compatible wallet. **Copy proposal** shares only the unsigned transaction (XDR). Send it privately to any additional approvers. Each must review and sign the same proposal in a trusted wallet. Import their signed XDR. The current signers must meet the current thresholds. Attendance signatures never count.
5. Confirm and submit once. Anyone holding enough signatures can broadcast the transaction until expiry, even if you close the editor.

If the response disappears, use **Check receipt** with the saved hash before trying again. **Refresh account** only reads the ledger. Absentee keeps no persistent transaction history. Verify the resulting settings and repeat the drill.
