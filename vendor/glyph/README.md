Glyph (Yuga Labs) wallet, READ-ONLY connect for the holder check. Built from site_audit_2026-10-24/glyph_build/entry.js
(copy: entry.src.js) with esbuild 0.24 (ESM, minified, Buffer polyfill injected).
Official packages only: @privy-io/cross-app-connect 0.7.5 (Apache-2.0, the Privy cross-app wallet connector that
@use-glyph/sdk-react 2.1.12 builds its glyphWalletConnector on) + viem 2.57.8 (apeChain). Glyph Privy app id
cly38x0w10ac945q9yg9sm71i (production "Glyph", privy.useglyph.io) taken from @use-glyph/sdk-react 2.1.12.
Only eth_requestAccounts: address only, no signatures, no transactions. Loaded by js/wallet.js when the wallet chooser opens.
