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
  local simulation until testnet deploy.
- Registered on HackQuest 19 Dec 2026 ($0, no fee/students/country restriction
  found live). Demo: https://gepewe1.github.io/blindinvoice/
- Remaining: tBNB faucet, BSC testnet deploy, in-browser encryption via
  `@fhevm/sdk`, 3-min video, X thread, submit by 15 Jan ~21:00 WIB.

## Run
`npm install && node compile.mjs` — compiles the contract with solc-js.
Open `frontend/index.html` for the demo.
