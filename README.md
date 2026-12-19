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

## Status (19 Dec 2026, pulled forward from 8 Jan)
- Spike GO: `contracts/BlindInvoice.sol` compiles clean against
  `@fhevm/solidity@0.14.9` (`ZamaBscConfig`, chain 97), bytecode 4,996 B.
- Frontend: static three-role demo (SME / funder / public observer),
  local simulation; live contract deployed (below).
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
- Remaining: in-browser encryption via `@fhevm/sdk`,
  submit by 15 Jan ~21:00 WIB.

## Run
`npm install && node compile.mjs` — compiles the contract with solc-js.
Open `frontend/index.html` for the demo.
