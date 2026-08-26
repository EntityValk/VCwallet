# Vcwallet

Self-custody test build with Solana Devnet and Litecoin mainnet support.

## Litecoin mainnet
- The LTC private key is generated locally and encrypted in Chrome storage with the wallet password.
- The public Litecoin address and on-chain balance are read from LitecoinSpace.
- Sending signs the transaction locally and broadcasts the signed transaction.
- Only legacy L/M Litecoin addresses and native SegWit v0 `ltc1...` recipients are supported in this build.

## Important
This is experimental wallet software. Do not use it for meaningful funds. Back up the wallet before testing because clearing extension storage can make locally stored keys unrecoverable.

## Install
1. Unzip this folder.
2. Open chrome://extensions.
3. Enable Developer mode.
4. Click Load unpacked and choose this folder.


Mainnet-only cleanup:
- Litecoin send/receive is locked to Litecoin Mainnet.
- Network switching has been removed.
- Solana Devnet wallet integration has been removed.
- BTC, SOL, and other listed coins are mainnet market listings only until their real transaction engines are implemented.
- Portfolio value reflects real on-chain Litecoin holdings only.
