Reown AppKit 1.8.24 (core, no adapters), Apache-2.0 / MIT parts, see walletconnect.bundle.js.LEGAL.txt.
Built from /workspace/alienonape/release_gochain/wc_build/entry.js with esbuild (ESM, minified). READ-ONLY config:
address only; no SIWE/SIWX, no signatures, no transactions, no chain switching; email/social/swaps/onramp/send/analytics off.
Loaded lazily by js/gochain.js on the first WalletConnect tap.
[2026-11-01] Patched in place (2 exports added to the object initWalletConnect returns, nothing else changed):
pairWc() = AppKit's ConnectionController.connectWalletConnect({cache:'never'}) after appKit.ready(), without opening the modal, and
wcUri() = the current pairing uri. Used by js/wallet.js connectMetaMaskWc (phone "MetaMask" option -> metamask://wc?uri=<pairing>).
Source equivalent: release_gochain/wc_build/entry.js + `pairWc: async () => { await appKit.ready?.(); return ConnectionController.connectWalletConnect({ cache: 'never' }) }, wcUri: () => ConnectionController.state.wcUri || null,`
(a fresh esbuild of that entry is not byte-identical to this file, so the bundle was patched rather than rebuilt; Mud Run's entry.src.js has the same two exports.)
