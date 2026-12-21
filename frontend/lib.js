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

export const ZERO_HANDLE =
  "0x0000000000000000000000000000000000000000000000000000000000000000";
export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

export function isZeroHandle(x) {
  return typeof x === "string" && x.toLowerCase() === ZERO_HANDLE;
}

export function sameAddress(a, b) {
  return (
    typeof a === "string" && typeof b === "string" &&
    /^0x[0-9a-fA-F]{40}$/.test(a) && a.toLowerCase() === b.toLowerCase()
  );
}

/** Parse an invoice id input into a non-negative BigInt. */
export function parseInvoiceId(raw) {
  const s = String(raw ?? "").trim();
  if (!/^\d+$/.test(s)) throw new Error("invoice id must be a non-negative whole number");
  return BigInt(s);
}

/** 850000000n micro-USDT -> "850.000000 USDT (850000000 micro-USDT)". */
export function formatMicroUsdt(v) {
  const micro = BigInt(v);
  const whole = micro / 1000000n;
  const frac = String(micro % 1000000n).padStart(6, "0");
  return `${whole}.${frac} USDT (${micro} micro-USDT)`;
}

/**
 * Normalise the public `invoices(id)` getter tuple (array from viem, or an
 * object with named fields) into a plain invoice record. Handles stay
 * ciphertext references; nothing here decrypts anything.
 */
export function normalizeInvoice(raw) {
  if (!raw || typeof raw !== "object") throw new Error("invoice not found on-chain");
  const get = (i, name) => (Array.isArray(raw) ? raw[i] : raw[name]);
  const inv = {
    sme: get(0, "sme"),
    invoiceHash: get(1, "invoiceHash"),
    reserveHandle: get(2, "reserve"),
    bestBidHandle: get(3, "bestBid"),
    bestFunderHandle: get(4, "bestFunder"),
    bidCount: Number(get(5, "bidCount")),
    deadline: BigInt(get(6, "deadline")),
    closed: Boolean(get(7, "closed")),
    // NOTE: the deployed contract emits hasWinner in InvoiceClosed but never
    // writes this struct field, so it stays false. Never gate UI on it;
    // bidCount + the decrypted values are the source of truth.
    hasWinnerField: Boolean(get(8, "hasWinner")),
  };
  if (!sameAddress(inv.sme, inv.sme) || inv.sme.toLowerCase() === ZERO_ADDRESS) {
    throw new Error("invoice not found on-chain (zero SME)");
  }
  return inv;
}

/**
 * What the connected account may do with this invoice right now.
 * Contract rules: close() needs deadline passed OR caller == SME, once.
 * Decrypt needs closed (close() is what grants the SME ACL on
 * bestBid/bestFunder) AND caller == SME.
 */
export function invoiceActions(inv, account, nowSeconds) {
  const isSme = sameAddress(account, inv.sme);
  const deadlinePassed = BigInt(nowSeconds) >= inv.deadline;
  let closeReason = null;
  if (inv.closed) closeReason = "already closed";
  else if (!isSme && !deadlinePassed) {
    closeReason = "only the SME can close before the deadline";
  }
  let revealReason = null;
  if (!inv.closed) revealReason = "close the invoice first (close grants the SME decrypt ACL)";
  else if (!isSme) revealReason = "only the SME wallet can decrypt the winner (ACL)";
  return {
    isSme,
    deadlinePassed,
    canClose: closeReason === null,
    closeReason,
    canReveal: revealReason === null,
    revealReason,
  };
}

/**
 * Interpret decrypted clear values. bestBid 0 / funder zero-address means no
 * bid cleared the encrypted reserve (or no bids at all) — that is a normal
 * outcome, not an error. Losing bids are never decrypted either way.
 */
export function interpretReveal({ bidCount, bestBidClear, bestFunderClear }) {
  const amount = bestBidClear === undefined || bestBidClear === null
    ? 0n : BigInt(bestBidClear);
  const funder = typeof bestFunderClear === "string" &&
    /^0x[0-9a-fA-F]{40}$/.test(bestFunderClear)
    ? bestFunderClear : ZERO_ADDRESS;
  const hasWinner = amount > 0n && funder.toLowerCase() !== ZERO_ADDRESS;
  return {
    hasWinner,
    amountMicro: amount,
    funder: hasWinner ? funder : null,
    summary: hasWinner
      ? `winning advance ${formatMicroUsdt(amount)} from funder ${funder}`
      : bidCount > 0
        ? "no bid cleared the encrypted reserve — no winner (losing bids stay encrypted)"
        : "no bids were submitted — no winner",
  };
}

/** EIP-3085 params for adding BSC testnet to a wallet. */
export const BSC_TESTNET_PARAMS = {
  chainId: CHAIN_ID_HEX,
  chainName: "BNB Smart Chain Testnet",
  nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: ["https://bsc-testnet-dataseed.bnbchain.org"],
  blockExplorerUrls: [EXPLORER],
};
