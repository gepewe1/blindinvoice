// BlindInvoice live mode: real in-browser FHE encryption via the Zama SDK
// (@zama-fhe/sdk, bscTestnet preset, chain 97) + wallet transactions against
// the deployed BlindInvoice contract. Bundled to bundle.js by
// `npm run build:frontend` (esbuild) and lazy-loaded by index.html only when
// the user chooses live mode, so the demo page stays instant and dependency
// free. If anything here fails (no wallet, relayer/WASM blocked), index.html
// catches it and the clearly-labelled demo mode remains available.
import { ZamaSDK } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/viem";
import { web } from "@zama-fhe/sdk/web";
import { bscTestnet } from "@zama-fhe/sdk/chains";
import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  defineChain,
  keccak256,
  toBytes,
} from "viem";
import {
  CONTRACT, CHAIN_ID, CHAIN_ID_HEX, BSC_TESTNET_PARAMS, isHandle, isProof,
  isZeroHandle, normalizeInvoice, invoiceActions, interpretReveal,
} from "./lib.js";

const chain = defineChain({
  id: CHAIN_ID,
  name: "BNB Smart Chain Testnet",
  nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: { default: { http: ["https://bsc-testnet-dataseed.bnbchain.org"] } },
  blockExplorers: { default: { name: "BscScan", url: "https://testnet.bscscan.com" } },
});

const ABI = [
  {
    type: "function", name: "listInvoice", stateMutability: "nonpayable",
    inputs: [
      { name: "invoiceHash", type: "bytes32" },
      { name: "encryptedReserve", type: "bytes32" },
      { name: "inputProof", type: "bytes" },
      { name: "biddingSeconds", type: "uint64" },
    ],
    outputs: [{ name: "id", type: "uint256" }],
  },
  {
    type: "function", name: "submitBid", stateMutability: "nonpayable",
    inputs: [
      { name: "id", type: "uint256" },
      { name: "encryptedAdvance", type: "bytes32" },
      { name: "inputProof", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function", name: "invoiceCount", stateMutability: "view",
    inputs: [], outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function", name: "close", stateMutability: "nonpayable",
    inputs: [{ name: "id", type: "uint256" }],
    outputs: [],
  },
  {
    // Public getter: sme/deadline/bidCount/closed are plaintext, reserve /
    // bestBid / bestFunder come back as ciphertext handles (bytes32).
    type: "function", name: "invoices", stateMutability: "view",
    inputs: [{ name: "", type: "uint256" }],
    outputs: [
      { name: "sme", type: "address" },
      { name: "invoiceHash", type: "bytes32" },
      { name: "reserve", type: "bytes32" },
      { name: "bestBid", type: "bytes32" },
      { name: "bestFunder", type: "bytes32" },
      { name: "bidCount", type: "uint8" },
      { name: "deadline", type: "uint64" },
      { name: "closed", type: "bool" },
      { name: "hasWinner", type: "bool" },
    ],
  },
];

let sdk = null;
let walletClient = null;
let publicClient = null;
let account = null;

export async function connectWallet() {
  if (!window.ethereum) throw new Error("no injected wallet found (install MetaMask/Rabby)");
  const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
  account = accounts[0];
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: CHAIN_ID_HEX }],
    });
  } catch (e) {
    if (e && e.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [BSC_TESTNET_PARAMS],
      });
    } else throw e;
  }
  publicClient = createPublicClient({ chain, transport: http() });
  walletClient = createWalletClient({ chain, account, transport: custom(window.ethereum) });
  // bscTestnet preset carries the Zama ACL/KMS/input-verifier addresses and
  // the shared testnet relayer (no API key). offloadEncrypt:false keeps
  // encryption on the main thread: GitHub Pages cannot serve the worker/CSP
  // setup the offload path wants, and the SDK falls back the same way.
  const config = createConfig({
    chains: [bscTestnet],
    publicClient,
    walletClient,
    relayers: { [CHAIN_ID]: web({ offloadEncrypt: false, timeout: 10 * 60_000 }) },
  });
  sdk = new ZamaSDK(config);
  return account;
}

function requireReady() {
  if (!sdk || !account) throw new Error("connect a wallet on BSC testnet first");
}

/**
 * Encrypt one micro-USDT amount as euint64 bound to (contract, user).
 * First call downloads the FHE public key (~50 MB) + WASM from the Zama
 * testnet relayer and generates a ZK input proof: expect tens of seconds
 * to a few minutes. Returns ABI-ready { handle, inputProof } hex.
 */
export async function encryptAmount(value /* BigInt */) {
  requireReady();
  const { encryptedValues, inputProof } = await sdk.encrypt({
    values: [{ value, type: "euint64" }],
    contractAddress: CONTRACT,
    userAddress: account,
  });
  const handle = encryptedValues[0];
  if (!isHandle(handle) || !isProof(inputProof)) {
    throw new Error("relayer returned a malformed handle/proof");
  }
  return { handle, inputProof };
}

export async function listInvoiceLive({ reserve, invoiceRef, biddingSeconds, onStage }) {
  requireReady();
  onStage?.("encrypting reserve in your browser (first run fetches the ~50 MB FHE key)…");
  const { handle, inputProof } = await encryptAmount(reserve);
  onStage?.(`reserve encrypted: handle ${handle} · proof ${(inputProof.length - 2) / 2} B — confirm the tx in your wallet…`);
  const invoiceHash = keccak256(toBytes(String(invoiceRef || "invoice")));
  const hash = await walletClient.writeContract({
    address: CONTRACT, abi: ABI, functionName: "listInvoice",
    args: [invoiceHash, handle, inputProof, BigInt(biddingSeconds)],
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  return { handle, inputProof, hash, status: receipt.status };
}

export async function submitBidLive({ invoiceId, bid, onStage }) {
  requireReady();
  onStage?.("encrypting bid in your browser (first run fetches the ~50 MB FHE key)…");
  const { handle, inputProof } = await encryptAmount(bid);
  onStage?.(`bid encrypted: handle ${handle} · proof ${(inputProof.length - 2) / 2} B — confirm the tx in your wallet…`);
  const hash = await walletClient.writeContract({
    address: CONTRACT, abi: ABI, functionName: "submitBid",
    args: [BigInt(invoiceId), handle, inputProof],
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  return { handle, inputProof, hash, status: receipt.status };
}

function ensurePublicClient() {
  if (!publicClient) publicClient = createPublicClient({ chain, transport: http() });
  return publicClient;
}

export async function invoiceCountLive() {
  return ensurePublicClient().readContract({
    address: CONTRACT, abi: ABI, functionName: "invoiceCount",
  });
}

/**
 * Read one invoice's public state. No wallet needed: amounts stay ciphertext
 * handles, only sme/bidCount/deadline/closed are plaintext on-chain.
 * Throws "invoice not found" for ids >= invoiceCount (the getter would
 * revert on-chain; the count check gives a clearer message).
 */
export async function readInvoiceLive(invoiceId) {
  const id = BigInt(invoiceId);
  const count = await invoiceCountLive();
  if (id >= count) {
    throw new Error(`invoice ${id} not found on-chain (${count} invoice(s) listed)`);
  }
  const raw = await ensurePublicClient().readContract({
    address: CONTRACT, abi: ABI, functionName: "invoices", args: [id],
  });
  return { id, ...normalizeInvoice(raw) };
}

/**
 * Close bidding. Contract: anyone after the deadline, the SME any time,
 * exactly once. close() is also what grants the SME ACL to decrypt
 * bestBid/bestFunder, so reveal only works after this tx confirms.
 */
export async function closeInvoiceLive({ invoiceId, onStage }) {
  requireReady();
  const inv = await readInvoiceLive(invoiceId);
  const now = Math.floor(Date.now() / 1000);
  const actions = invoiceActions(inv, account, now);
  if (!actions.canClose) throw new Error(`cannot close invoice ${inv.id}: ${actions.closeReason}`);
  onStage?.(
    `closing invoice ${inv.id} (${inv.bidCount} encrypted bid(s)) — confirm the tx in your wallet…`,
  );
  const hash = await walletClient.writeContract({
    address: CONTRACT, abi: ABI, functionName: "close", args: [inv.id],
  });
  onStage?.(`close tx sent: ${hash} — waiting for confirmation…`);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`close tx reverted: ${hash}`);
  const after = await readInvoiceLive(inv.id);
  return { hash, status: receipt.status, invoice: after };
}

/**
 * SME-only reveal: user-decrypt the winning advance (euint64) and funder
 * (eaddress) via the Zama SDK. Flow: read handles -> check closed + caller
 * is the SME (the only ACL holder) -> sign the EIP-712 decryption permit
 * (sdk.permits.grantPermit, no gas, idempotent) -> sdk.decryption
 * .decryptValues through the testnet relayer. Losing bids and the reserve
 * are never decrypted. A zero amount / zero funder means no bid cleared
 * the reserve — reported as such, not as an error.
 */
export async function revealWinnerLive({ invoiceId, onStage }) {
  requireReady();
  const inv = await readInvoiceLive(invoiceId);
  const now = Math.floor(Date.now() / 1000);
  const actions = invoiceActions(inv, account, now);
  if (!actions.canReveal) {
    throw new Error(`cannot reveal invoice ${inv.id}: ${actions.revealReason}`);
  }
  const inputs = [];
  if (!isZeroHandle(inv.bestBidHandle)) {
    inputs.push({ encryptedValue: inv.bestBidHandle, contractAddress: CONTRACT });
  }
  if (!isZeroHandle(inv.bestFunderHandle)) {
    inputs.push({ encryptedValue: inv.bestFunderHandle, contractAddress: CONTRACT });
  }
  let clear = {};
  if (inputs.length > 0) {
    onStage?.("sign the EIP-712 decryption permit in your wallet (no gas, SME only)…");
    await sdk.permits.grantPermit([CONTRACT]);
    onStage?.("permit signed — user-decrypting winning advance + funder via the Zama relayer…");
    clear = await sdk.decryption.decryptValues(inputs);
  }
  const result = interpretReveal({
    bidCount: inv.bidCount,
    bestBidClear: clear[inv.bestBidHandle],
    bestFunderClear: clear[inv.bestFunderHandle],
  });
  return { invoice: inv, ...result };
}
