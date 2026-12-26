// AoA Studio · holder check: READ-ONLY Glyph (Yuga Labs) wallet connect. Glyph's official SDK (@use-glyph/sdk-react 2.x)
// connects through Privy's cross-app wallet connector with Glyph's Privy app id; this is the same official Privy package
// (@privy-io/cross-app-connect) without React/wagmi. Only eth_requestAccounts is used: address only, no signatures,
// no transactions, no chain switching. Lazy-loaded by js/holder_wallets.js on the first Glyph tap.
import { toPrivyWalletProvider } from '@privy-io/cross-app-connect'
import { apeChain } from 'viem/chains'
export const GLYPH_PRIVY_APP_ID = 'cly38x0w10ac945q9yg9sm71i'   // production "Glyph" app (privy.useglyph.io) from @use-glyph/sdk-react 2.1.12; clxt9p8e… is "Glyph (Dev)"
// smartWalletMode: false = the Glyph account's EVM address (Privy EOA, what Glyph's own wagmi connector returns);
// true = the Glyph smart wallet address, for users whose assets sit there.
export function glyphProvider({ smartWalletMode = false } = {}) {
  return toPrivyWalletProvider({ providerAppId: GLYPH_PRIVY_APP_ID, chains: [apeChain], smartWalletMode, communicationMode: 'message' })
}
