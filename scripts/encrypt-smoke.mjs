// Network smoke test: real FHE encryption against the Zama testnet relayer
// for the deployed BlindInvoice contract on BSC testnet (chain 97), using a
// throwaway in-memory account. Sends NO transaction, spends nothing.
// Expect ~1-3 min (first run fetches the ~50 MB FHE public key).
// Verified 19 Dec 2026: handle + 230-byte input proof returned.
import { ZamaSDK } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/viem";
import { node } from "@zama-fhe/sdk/node";
import { bscTestnet } from "@zama-fhe/sdk/chains";
import { createPublicClient, createWalletClient, http, defineChain } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { CONTRACT, isHandle, isProof } from "../frontend/lib.js";

const chain = defineChain({
  id: 97, name: "BSC Testnet",
  nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: { default: { http: ["https://bsc-testnet-dataseed.bnbchain.org"] } },
});
const account = privateKeyToAccount(generatePrivateKey()); // throwaway, never stored
const config = createConfig({
  chains: [bscTestnet],
  publicClient: createPublicClient({ chain, transport: http() }),
  walletClient: createWalletClient({ chain, account, transport: http() }),
  relayers: { 97: node() },
});
const sdk = new ZamaSDK(config);
const t0 = Date.now();
const { encryptedValues, inputProof } = await sdk.encrypt({
  values: [{ value: 850000000n, type: "euint64" }],
  contractAddress: CONTRACT,
  userAddress: account.address,
});
console.log("encrypt ms:", Date.now() - t0);
console.log("handle:", encryptedValues[0], "valid:", isHandle(encryptedValues[0]));
console.log("inputProof bytes:", (inputProof.length - 2) / 2, "valid:", isProof(inputProof));
if (!isHandle(encryptedValues[0]) || !isProof(inputProof)) process.exit(1);
console.log("SMOKE OK (no tx sent)");
process.exit(0); // SDK keeps relayer handles open; exit explicitly
