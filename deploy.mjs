// Deploy BlindInvoice to BSC testnet (chain 97). Needs tBNB on deployer.
// Key: DEPLOYER_KEY env or ../.deployer-key (testnet-only, never commit).
import fs from 'node:fs';
import solc from 'solc';
import { createWalletClient, createPublicClient, http, formatEther } from 'viem';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';

const keyPath = new URL('../.deployer-key', import.meta.url).pathname;
let key = process.env.DEPLOYER_KEY;
if (!key && fs.existsSync(keyPath)) key = fs.readFileSync(keyPath, 'utf8').trim();
if (!key) { key = generatePrivateKey(); fs.writeFileSync(keyPath, key, { mode: 0o600 }); console.log('generated testnet deployer key ->', keyPath); }
const account = privateKeyToAccount(key);
const rpc = process.env.BSC_TESTNET_RPC || 'https://bsc-testnet-dataseed.bnbchain.org';
const pub = createPublicClient({ chain: bscTestnet, transport: http(rpc) });
const bal = await pub.getBalance({ address: account.address });
console.log('deployer', account.address, 'balance tBNB', formatEther(bal));
if (bal === 0n) { console.log('NO tBNB: claim faucet first (official faucet needs 0.002 BNB mainnet balance, or Discord/Telegram bot, or thirdweb).'); process.exit(2); }

const src = fs.readFileSync('contracts/BlindInvoice.sol', 'utf8');
const input = { language: 'Solidity', sources: { 'BlindInvoice.sol': { content: src } },
  settings: { optimizer: { enabled: true, runs: 200 }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } };
const findImports = (p) => { try { return { contents: fs.readFileSync('node_modules/' + p, 'utf8') }; } catch { return { error: 'not found ' + p }; } };
const out = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));
const errs = (out.errors || []).filter(e => e.severity === 'error');
if (errs.length) { console.error(errs.map(e => e.formattedMessage).join('\n')); process.exit(1); }
const c = out.contracts['BlindInvoice.sol']['BlindInvoice'];
const wallet = createWalletClient({ account, chain: bscTestnet, transport: http(rpc) });
const hash = await wallet.deployContract({ abi: c.abi, bytecode: '0x' + c.evm.bytecode.object });
console.log('deploy tx', hash);
const receipt = await pub.waitForTransactionReceipt({ hash });
console.log('contract', receipt.contractAddress, 'status', receipt.status);
fs.writeFileSync('deployment.json', JSON.stringify({ chainId: 97, contract: receipt.contractAddress, tx: hash, deployer: account.address }, null, 2));
