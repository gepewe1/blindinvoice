// Pure helpers shared by the demo UI and the live FHE bundle. No imports,
// so these are unit-testable in Node without loading the Zama SDK/WASM.

export const CONTRACT = "0xe8897319c0f8f874756c6778dd9981c34ebd8956";
export const CHAIN_ID = 97; // BSC testnet
export const CHAIN_ID_HEX = "0x61";
export const EXPLORER = "https://testnet.bscscan.com";

/** Parse a micro-USDT amount input into a positive euint64-range BigInt. */
export function parseMicroUsdt(raw) {
  const s = String(raw ?? "").trim();
  if (!/^\d+$/.test(s)) throw new Error("amount must be a whole number of micro-USDT");
  const v = BigInt(s);
  if (v <= 0n) throw new Error("amount must be > 0");
  if (v > 18446744073709551615n) throw new Error("amount exceeds euint64 range");
  return v;
}

export function isHandle(x) {
  return typeof x === "string" && /^0x[0-9a-fA-F]{64}$/.test(x);
}

export function isProof(x) {
  return typeof x === "string" && /^0x([0-9a-fA-F]{2})+$/.test(x) && x.length > 10;
}

export function shortHex(x, head = 10, tail = 6) {
  if (typeof x !== "string" || x.length <= head + tail + 1) return String(x ?? "");
  return `${x.slice(0, head)}…${x.slice(-tail)}`;
}

/** EIP-3085 params for adding BSC testnet to a wallet. */
export const BSC_TESTNET_PARAMS = {
  chainId: CHAIN_ID_HEX,
  chainName: "BNB Smart Chain Testnet",
  nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: ["https://bsc-testnet-dataseed.bnbchain.org"],
  blockExplorerUrls: [EXPLORER],
};
