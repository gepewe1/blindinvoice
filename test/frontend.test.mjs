import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  CONTRACT, CHAIN_ID, parseMicroUsdt, isHandle, isProof, shortHex,
  BSC_TESTNET_PARAMS, ZERO_HANDLE, ZERO_ADDRESS, isZeroHandle, sameAddress,
  parseInvoiceId, formatMicroUsdt, normalizeInvoice, invoiceActions,
  interpretReveal,
} from "../frontend/lib.js";

const SME = "0x1111111111111111111111111111111111111111";
const FUNDER = "0x2222222222222222222222222222222222222222";
const HANDLE = "0x" + "ab".repeat(32);
function invoiceTuple(over = {}) {
  const t = [SME, HANDLE, HANDLE, HANDLE, HANDLE, 2, 2000n, false, false];
  for (const [i, v] of Object.entries(over)) t[i] = v;
  return t;
}

test("contract + chain constants match deployment", () => {
  const dep = JSON.parse(fs.readFileSync(new URL("../deployment.json", import.meta.url)));
  assert.equal(CONTRACT.toLowerCase(), dep.contract.toLowerCase());
  assert.equal(CHAIN_ID, dep.chainId);
  assert.equal(BSC_TESTNET_PARAMS.chainId, "0x61");
});

test("parseMicroUsdt accepts euint64 range, rejects junk", () => {
  assert.equal(parseMicroUsdt("850000000"), 850000000n);
  assert.equal(parseMicroUsdt("18446744073709551615"), 18446744073709551615n);
  for (const bad of ["", "0", "-1", "1.5", "abc", "18446744073709551616"]) {
    assert.throws(() => parseMicroUsdt(bad), undefined, bad);
  }
});

test("handle/proof shape checks", () => {
  assert.ok(isHandle("0x" + "ab".repeat(32)));
  assert.ok(!isHandle("0x1234"));
  assert.ok(isProof("0x0103" + "cd".repeat(100)));
  assert.ok(!isProof("0xzz"));
  assert.equal(shortHex("0x" + "a".repeat(64)).includes("…"), true);
});

test("index.html keeps labelled demo fallback + lazy live bundle", () => {
  const html = fs.readFileSync(new URL("../frontend/index.html", import.meta.url), "utf8");
  assert.match(html, /DEMO mode/);
  assert.match(html, /LIVE mode|Encrypt reserve/);
  assert.match(html, /import\('\.\/bundle\.js'\)/); // lazy, not a static script tag
  assert.ok(!/<script[^>]+src=/.test(html), "no eager external scripts");
  assert.match(html, /demo mode above still works/);
});

test("live.js wires bscTestnet preset + euint64 encrypt + contract calls", () => {
  const src = fs.readFileSync(new URL("../frontend/live.js", import.meta.url), "utf8");
  assert.match(src, /@zama-fhe\/sdk\/chains/);
  assert.match(src, /bscTestnet/);
  assert.match(src, /type: "euint64"/);
  assert.match(src, /listInvoice/);
  assert.match(src, /submitBid/);
  assert.match(src, /offloadEncrypt: false/);
});

test("parseInvoiceId + formatMicroUsdt + address/handle helpers", () => {
  assert.equal(parseInvoiceId("0"), 0n);
  assert.equal(parseInvoiceId(" 12 "), 12n);
  for (const bad of ["", "-1", "1.5", "abc"]) assert.throws(() => parseInvoiceId(bad));
  assert.equal(formatMicroUsdt(850000000n), "850.000000 USDT (850000000 micro-USDT)");
  assert.equal(formatMicroUsdt(1n), "0.000001 USDT (1 micro-USDT)");
  assert.ok(isZeroHandle(ZERO_HANDLE));
  assert.ok(!isZeroHandle(HANDLE));
  assert.ok(sameAddress(SME, SME.toUpperCase().replace("0X", "0x")));
  assert.ok(!sameAddress(SME, FUNDER));
  assert.ok(!sameAddress("junk", "junk"));
});

test("normalizeInvoice reads the invoices() tuple, rejects zero SME", () => {
  const inv = normalizeInvoice(invoiceTuple());
  assert.equal(inv.sme, SME);
  assert.equal(inv.bestBidHandle, HANDLE);
  assert.equal(inv.bestFunderHandle, HANDLE);
  assert.equal(inv.bidCount, 2);
  assert.equal(inv.deadline, 2000n);
  assert.equal(inv.closed, false);
  assert.throws(() => normalizeInvoice(invoiceTuple({ 0: ZERO_ADDRESS })), /not found/);
  assert.throws(() => normalizeInvoice(null), /not found/);
});

test("invoiceActions mirrors contract close/ACL rules", () => {
  const open = normalizeInvoice(invoiceTuple()); // deadline 2000
  // SME may close early; a stranger may not; anyone may after deadline.
  assert.equal(invoiceActions(open, SME, 1000).canClose, true);
  assert.equal(invoiceActions(open, FUNDER, 1000).canClose, false);
  assert.equal(invoiceActions(open, FUNDER, 2000).canClose, true);
  // Reveal needs closed + SME, in that order.
  assert.match(invoiceActions(open, SME, 3000).revealReason, /close the invoice first/);
  const closed = normalizeInvoice(invoiceTuple({ 7: true }));
  assert.equal(invoiceActions(closed, SME, 3000).canReveal, true);
  assert.equal(invoiceActions(closed, FUNDER, 3000).canReveal, false);
  assert.match(invoiceActions(closed, FUNDER, 3000).revealReason, /only the SME/);
  assert.equal(invoiceActions(closed, SME, 3000).canClose, false);
});

test("interpretReveal: winner, no-clear, and no-bids outcomes", () => {
  const win = interpretReveal({ bidCount: 2, bestBidClear: 850000000n, bestFunderClear: FUNDER });
  assert.equal(win.hasWinner, true);
  assert.equal(win.funder, FUNDER);
  assert.match(win.summary, /850\.000000 USDT/);
  const noClear = interpretReveal({ bidCount: 2, bestBidClear: 0n, bestFunderClear: ZERO_ADDRESS });
  assert.equal(noClear.hasWinner, false);
  assert.match(noClear.summary, /no bid cleared/);
  const noBids = interpretReveal({ bidCount: 0, bestBidClear: undefined, bestFunderClear: undefined });
  assert.equal(noBids.hasWinner, false);
  assert.match(noBids.summary, /no bids/);
});

test("index.html has Close + SME reveal UI, demo labelled simulation", () => {
  const html = fs.readFileSync(new URL("../frontend/index.html", import.meta.url), "utf8");
  assert.match(html, /close bidding &amp; reveal winner/);
  assert.match(html, /Close invoice \(live\)/);
  assert.match(html, /Decrypt winner — SME only \(live\)/);
  assert.match(html, /Read invoice status \(live, no wallet\)/);
  assert.match(html, /Close &amp; reveal \(demo\)/);
  assert.match(html, /simulation only/);
  assert.match(html, /Settlement is not on-chain/); // no overclaim
  assert.match(html, /live\.closeInvoiceLive/);
  assert.match(html, /live\.revealWinnerLive/);
  assert.match(html, /live\.readInvoiceLive/);
});

test("live.js wires close + invoices getter + permit + user-decrypt", () => {
  const src = fs.readFileSync(new URL("../frontend/live.js", import.meta.url), "utf8");
  assert.match(src, /name: "close"/);
  assert.match(src, /name: "invoices"/);
  assert.match(src, /export async function closeInvoiceLive/);
  assert.match(src, /export async function revealWinnerLive/);
  assert.match(src, /export async function readInvoiceLive/);
  assert.match(src, /sdk\.permits\.grantPermit\(\[CONTRACT\]\)/);
  assert.match(src, /sdk\.decryption\.decryptValues\(inputs\)/);
  assert.match(src, /invoiceActions\(inv, account/); // pre-flight ACL/deadline checks
  assert.ok(!/privateKey|PRIVATE_KEY|mnemonic/i.test(src), "no key material in frontend");
});
