# Vcwallet PWA 1.0.0

This is the Progressive Web App build of Vcwallet.

## iPhone / iPad
1. Upload this folder to an HTTPS website.
2. Open the site in Safari.
3. Tap Share.
4. Tap Add to Home Screen.
5. Open Vcwallet from the Home Screen icon.

## Android
1. Upload this folder to an HTTPS website.
2. Open the site in Chrome.
3. Open the browser menu.
4. Choose Install app or Add to Home screen.

## Local testing
Service workers do not run from file:// URLs.
Run a local server in this folder, for example:
python -m http.server 8080

Then open:
http://localhost:8080

## Storage
- Persistent wallet/app data is stored in IndexedDB.
- The temporary five-minute unlock session uses browser sessionStorage.
- The existing Litecoin wallet/signing engine is unchanged in this PWA conversion.

## Important
A PWA installed on a phone has separate browser storage. It does not automatically inherit
keys from the Chrome extension on another device. Restore your wallet using your Vcwallet
recovery phrase or Litecoin WIF backup.

Never share recovery phrases, private keys, WIFs, or passwords.
