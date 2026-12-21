# BlindInvoice — sealed-bid invoice financing (Zama FHE, BSC testnet)

BNB Chain Privacy Hackathon, Zama track (Confidential Onchain Finance,
10,000 cUSDT, up to 5 winners). Deadline 16 Jan 2027 06:59 WIB.

## Why confidentiality is the product
An SME that publicly auctions its receivable broadcasts distress; funders
with public bids collude and copy. BlindInvoice keeps the reserve and every
advance bid FHE-encrypted. The contract homomorphically tracks the best bid
that clears the reserve (`FHE.ge` + `FHE.gt` + `FHE.select`, branchless so
observers cannot tell whether a bid cleared). Losing bids are never
decrypted. Only the SME may decrypt the winning advance and funder.

## Status (21 Dec 2026, pulled forward from 8 Jan)
- Spike GO: `contracts/BlindInvoice.sol` compiles clean against
  `@fhevm/solidity@0.14.9` (`ZamaBscConfig`, chain 97), bytecode 4,996 B.
- Frontend: static three-role page (SME / funder / public observer).
  **Demo mode** (default, clearly labelled) is a local simulation.
  **Live mode** (19 Dec 2026): real in-browser FHE encryption via
  `@zama-fhe/sdk@3.9.2` (`bscTestnet` preset, chain 97, shared Zama
  testnet relayer, no API key) — connect a wallet, the reserve/bid is
  encrypted as `euint64` in the browser (`sdk.encrypt`) and sent to
  `listInvoice`/`submitBid` on the deployed contract. **Close + SME
  reveal (21 Dec 2026):** read public invoice state (no wallet), `close()`
  the auction (SME any time, anyone after deadline), then the SME signs an
  EIP-712 decryption permit (`sdk.permits.grantPermit`, no gas) and
  user-decrypts the winning advance + funder (`sdk.decryption
  .decryptValues`); pre-flight checks mirror the contract's deadline/ACL
  rules and a zero result is reported as "no bid cleared the reserve".
  Settlement/escrow is **not** on-chain yet — reveal is the end of the
  current flow. The SDK bundle
  (`frontend/bundle.js`, ~6 MB, built by `npm run build:frontend`) is
  lazy-loaded only on first live use; any wallet/relayer failure falls
  back to demo with the error shown. First live encryption fetches the
  ~50 MB FHE public key + WASM and can take minutes.
  Verified 19 Dec: Node smoke (`npm run smoke:encrypt`, throwaway
  account, no tx) returned a valid handle + 230-byte input proof from
  the BSC-testnet relayer in ~69 s; unit tests 11/11 (21 Dec, incl.
  close/ACL rules + reveal interpretation); local serve OK.
  Not yet verified: a full in-browser wallet tx — list → bid → close →
  decrypt (needs a human wallet with tBNB) — that is the remaining
  live check.
- Registered on HackQuest 19 Dec 2026 ($0, no fee/students/country restriction
  found live). Demo: https://gepewe1.github.io/blindinvoice/
- **Deployed BSC testnet (chain 97), 19 Dec 2026:**
  contract `0xe8897319c0f8f874756c6778dd9981c34ebd8956`,
  tx `0x29ba02f8c24d98b3e032c969d23425cfaabb642a8b57638d5ebc0ba35524c0e1`,
  block 149398586, verified on-chain (4,353 B runtime code).
  Explorer: https://testnet.bscscan.com/address/0xe8897319c0f8f874756c6778dd9981c34ebd8956
- Demo video (76s): https://youtu.be/NPPrOaV0Aq4
- Pitch video (72s): https://youtu.be/6Yd6_O9T6u0
- X post: https://x.com/nihilisrealis/status/2134298652034388123
- Remaining: human-wallet live tx check, submit by 15 Jan ~21:00 WIB.

## Run
`npm install && node compile.mjs` — compiles the contract with solc-js.
`npm run build:frontend` — rebuild `frontend/bundle.js` (Zama SDK live mode).
`npm test` — unit tests. `npm run smoke:encrypt` — real relayer encryption
smoke test (no tx, no spend). Serve the repo root statically and open
`frontend/` for demo + live modes.
