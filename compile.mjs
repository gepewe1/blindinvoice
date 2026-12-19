import solc from 'solc';
import fs from 'node:fs';
const src = fs.readFileSync('contracts/BlindInvoice.sol','utf8');
const input = {language:'Solidity',sources:{'BlindInvoice.sol':{content:src}},
 settings:{optimizer:{enabled:true,runs:200},outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}}};
const findImports = (p)=>{ try{ return {contents: fs.readFileSync('node_modules/'+p,'utf8')}; }catch(e){ return {error:'not found '+p}; } };
const out = JSON.parse(solc.compile(JSON.stringify(input), {import: findImports}));
const errs = (out.errors||[]).filter(e=>e.severity==='error');
for (const e of out.errors||[]) console.log(e.severity, e.formattedMessage.split('\n')[0]);
if (errs.length) process.exit(1);
const c = out.contracts['BlindInvoice.sol']['BlindInvoice'];
console.log('COMPILE OK bytecode bytes:', c.evm.bytecode.object.length/2);
console.log('functions:', c.abi.filter(x=>x.type==='function').map(x=>x.name).join(','));
fs.writeFileSync('BlindInvoice.abi.json', JSON.stringify(c.abi,null,2));
