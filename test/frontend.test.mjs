import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  CONTRACT, CHAIN_ID, parseMicroUsdt, isHandle, isProof, shortHex,
  BSC_TESTNET_PARAMS,
} from "../frontend/lib.js";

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
